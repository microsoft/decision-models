import base64
import hashlib
from time import perf_counter
from typing import Literal
from urllib.parse import urlsplit

from pydantic import ValidationError

from decision_playgrounds.core.errors import ServiceError
from decision_playgrounds.core.foundry import ChoiceAnswer, Foundry, validate_distribution
from decision_playgrounds.core.spec import parse_numeric_answer
from playgrounds.image_classifier.backend.food_profiler.benchmarks import (
    benchmarks,
    sample_for,
    sample_image,
)
from playgrounds.image_classifier.backend.food_profiler.questions import (
    PORTIONS,
    VERSION,
    portion_packet,
    presence_packet,
)
from playgrounds.image_classifier.backend.food_profiler.schemas import (
    CallTrace,
    Evaluation,
    IngredientPrediction,
    Nutrients,
    NutritionEstimate,
    Prediction,
    PredictRequest,
    Quantity,
    Reference,
)


def nutrition(per_gram: Nutrients, grams: Quantity) -> NutritionEstimate:
    return NutritionEstimate(
        **{
            bound: Nutrients(
                **{
                    key: value * getattr(grams, bound)
                    for key, value in per_gram.model_dump().items()
                }
            )
            for bound in ("low", "estimate", "high")
        }
    )


def total_nutrition(items: list[IngredientPrediction]) -> NutritionEstimate | None:
    known = [item.nutrients for item in items if item.nutrients is not None]
    if not known:
        return None
    return NutritionEstimate(
        **{
            bound: Nutrients(
                **{
                    key: sum(getattr(getattr(item, bound), key) for item in known)
                    for key in Nutrients.model_fields
                }
            )
            for bound in ("low", "estimate", "high")
        }
    )


def evaluate(
    items: list[IngredientPrediction],
    totals: NutritionEstimate | None,
    status: str,
    reference: Reference,
) -> Evaluation:
    predicted = {item.id for item in items if item.presence == "present"}
    expected = {item.id: item for item in reference.ingredients}
    tp = len(predicted & expected.keys())
    portion_errors = [
        abs(item.grams.estimate - expected[item.id].grams)
        for item in items
        if item.grams is not None and item.id in expected
    ]
    comparable = totals is not None and status == "estimated"
    return Evaluation(
        reference=reference,
        true_positives=tp,
        false_positives=len(predicted - expected.keys()),
        false_negatives=len(expected.keys() - predicted),
        ingredient_precision=tp / len(predicted) if predicted else None,
        ingredient_recall=tp / len(expected),
        portion_mae_g=sum(portion_errors) / len(portion_errors) if portion_errors else None,
        portion_scored=len(portion_errors),
        portion_expected=len(expected),
        macro_absolute_error=Nutrients(
            **{
                key: abs(getattr(totals.estimate, key) - getattr(reference.nutrients, key))
                for key in Nutrients.model_fields
            }
        )
        if comparable
        else None,
        macro_range_contains_reference={
            key: getattr(totals.low, key)
            <= getattr(reference.nutrients, key)
            <= getattr(totals.high, key)
            for key in Nutrients.model_fields
        }
        if comparable
        else None,
    )


def token_total(calls: list[CallTrace], key: str, alternate: str) -> int | None:
    values = [call.usage.get(key, call.usage.get(alternate)) for call in calls]
    if any(type(value) is not int or value < 0 for value in values):
        return None
    return sum(values)


async def predict(payload: PredictRequest, system_one: Foundry) -> Prediction:
    started = perf_counter()
    corpus = benchmarks()
    sample = sample_for(payload.sample_id) if payload.sample_id else None
    image = sample_image(sample) if sample else payload.image
    if image is None:
        raise ServiceError(422, "Provide a benchmark sample or a food image.")
    image_hash = hashlib.sha256(base64.b64decode(image.split(",", 1)[1])).hexdigest()
    calls: list[CallTrace] = []

    async def call(phase: Literal["presence", "portions"], state: dict, questions: dict) -> dict:
        combined = {}
        entries = list(questions.items())
        for offset in range(0, len(entries), 8):
            batch = dict(entries[offset : offset + 8])
            before = perf_counter()
            answers, usage = await system_one.ask_multimodal(state, [image], batch)
            calls.append(
                CallTrace(
                    phase=phase,
                    state=state,
                    questions=batch,
                    answers=answers,
                    usage=usage,
                    elapsed_ms=(perf_counter() - before) * 1000,
                )
            )
            combined.update(answers)
        return combined

    state, questions = presence_packet(corpus.catalog)
    answers = await call("presence", state, questions)
    probabilities = {
        key: parse_numeric_answer(answers.get(key, {}), question, key)["value"]
        for key, question in questions.items()
    }
    threshold = payload.policy.presence_threshold
    items = [
        IngredientPrediction(
            id=item.id,
            name=item.name,
            presence_probability=probabilities[item.id],
            presence=(
                "present"
                if probabilities[item.id] >= threshold
                else "absent"
                if probabilities[item.id] <= 1 - threshold
                else "uncertain"
            ),
        )
        for item in corpus.catalog
    ]
    selected = [
        {"id": item.id, "name": item.name, "presence_probability": item.presence_probability}
        for item in items
        if item.presence == "present"
    ]
    if selected:
        state, questions = portion_packet(selected)
        answers = await call("portions", state, questions)
        catalog = {item.id: item for item in corpus.catalog}
        for item in items:
            if item.presence != "present":
                continue
            try:
                answer = ChoiceAnswer.model_validate(answers.get(item.id, {}))
            except ValidationError as exc:
                raise ServiceError(
                    502, "Multimodal Pi returned an invalid portion answer."
                ) from exc
            validate_distribution(answer.probabilities, set(questions[item.id]["criteria"]))
            if answer.choice not in answer.probabilities:
                raise ServiceError(502, "Multimodal Pi selected an unsupported portion.")
            item.portion_label = answer.choice
            item.portion_probability = answer.probabilities[answer.choice]
            item.portion_probabilities = answer.probabilities
            if answer.choice == "unknown" or (
                item.portion_probability < payload.policy.portion_threshold
            ):
                continue
            low, high = PORTIONS[answer.choice]
            item.grams = Quantity(low=low, estimate=(low + high) / 2, high=high)
            item.nutrients = nutrition(catalog[item.id].per_gram, item.grams)
    issues = []
    if any(item.presence == "uncertain" for item in items):
        issues.append("Some ingredient identities are uncertain.")
    if probabilities["unmapped"] > 1 - threshold:
        issues.append("Visible food may be outside the supported ingredient catalog.")
    if any(item.presence == "present" and item.grams is None for item in items):
        issues.append("Some recognized foods could not be quantified.")
    totals = total_nutrition(items)
    if totals is None:
        issues.append(
            "No supported ingredient portions were available; no macro total was invented."
        )
    status = "abstained" if totals is None else "partial" if issues else "estimated"
    return Prediction(
        version=VERSION,
        benchmark_version=corpus.version,
        model=system_one.settings.foundry_deployment,
        endpoint_host=urlsplit(system_one.settings.foundry_endpoint).hostname,
        image_sha256=image_hash,
        policy=payload.policy,
        status=status,
        ingredients=items,
        unmapped_probability=probabilities["unmapped"],
        totals=totals,
        issues=issues,
        calls=calls,
        input_tokens=token_total(calls, "input_tokens", "prompt_tokens"),
        output_tokens=token_total(calls, "output_tokens", "completion_tokens"),
        elapsed_ms=(perf_counter() - started) * 1000,
        evaluation=evaluate(items, totals, status, sample.reference) if sample else None,
    )
