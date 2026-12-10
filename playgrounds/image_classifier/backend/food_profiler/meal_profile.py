import base64
import hashlib
import json
from time import perf_counter
from urllib.parse import urlsplit

from pydantic import ValidationError

from decision_playgrounds.core.errors import ServiceError
from decision_playgrounds.core.foundry import ChoiceAnswer, Foundry, validate_distribution
from decision_playgrounds.core.spec import question_dict
from playgrounds.image_classifier.backend.food_profiler.benchmarks import sample_for, sample_image
from playgrounds.image_classifier.backend.food_profiler.schemas import (
    CallTrace,
    Classification,
    ClassifyRequest,
    MealAssessments,
    MealPrediction,
)
from playgrounds.image_classifier.backend.food_profiler.service import token_total

VERSION = "meal-profile-v3"
TITLES = {
    "content": "Food or drink",
    "portion": "Apparent portion",
    "protein": "Protein profile",
    "carbs": "Carbohydrate profile",
    "fat": "Fat profile",
    "vegetarian": "Vegetarian appearance",
    "vegan": "Vegan appearance",
    "keto_style": "Keto-style appearance",
}
WARNINGS = [
    "Visual profiles are approximate, not measured nutrients or grams per serving.",
    "Dietary appearance is not certification: "
    "hidden oils, stock, dairy and sugar may be invisible.",
    "Keto suitability and net carbohydrates cannot be confirmed from a photo. Not medical advice.",
]


def profile_packet() -> tuple[dict, dict]:
    state = {
        "task": (
            "Assess only the supplied photo. Classify its overall visible food/drink profile, "
            "not an ingredient inventory, recipe or measured nutrient total. "
            "Each question is independent. Use unknown when visual evidence is insufficient. "
            "No physical scale, recipe, ingredient label or preparation details are supplied."
        ),
        "scope": (
            "Low/medium/high describe the apparent prominence of nutrient-bearing food "
            "classes, NOT grams, percentage energy, regulated nutrition claims or daily intake. "
            "Portion size is a separate rough visual judgment. Dietary labels describe only "
            "visible compatibility, never verified suitability."
        ),
    }
    unavailable = {
        "unknown": "The photo does not support this judgment; retain uncertainty.",
        "not_applicable": "There is no recognizable food or drink to assess.",
    }
    questions = {
        "content": {
            "type": "choice",
            "instructions": (
                "What recognizable edible or drinkable content is visible in the photo?"
            ),
            "criteria": {
                "food": "Recognizable food is visible, with no separate drink.",
                "drink": "A recognizable beverage is visible, with no separate food.",
                "both": "Recognizable food and a separate beverage are both visible.",
                "neither": "The photo clearly contains neither recognizable food nor a drink.",
                "unknown": (
                    "The content cannot be determined, for example an opaque unlabeled container."
                ),
            },
        },
        "portion": {
            "type": "choice",
            "instructions": (
                "How substantial does the complete visible serving appear relative to an "
                "ordinary individual meal or drink? Judge food amount, not plate diameter. "
                "Distinguish a modest plated main from a snack by meal structure, not "
                "empty plate area. Do not estimate grams or assume a known physical scale."
            ),
            "criteria": {
                "small": (
                    "A light snack or side, such as fruit with a modest nut accompaniment, "
                    "a few fruit/vegetable pieces, or a small drink; no plated main."
                ),
                "medium": (
                    "An individual plated main or regular drink. A modest protein main "
                    "with vegetables, or a substantial nut/legume main with vegetables, "
                    "is medium even if some plate area is empty."
                ),
                "large": "An apparently substantial, oversized or multi-serving amount.",
                **unavailable,
            },
        },
        "protein": {
            "type": "choice",
            "instructions": (
                "How prominent are visibly protein-rich food classes in the whole serving?"
            ),
            "criteria": {
                "low": (
                    "Little obvious protein-rich food; mainly fruit, vegetables, "
                    "starch or a plain drink."
                ),
                "medium": (
                    "Some protein-bearing food is present, but no major protein-forward "
                    "serving. Nuts and seeds alone belong here rather than high."
                ),
                "high": (
                    "Protein-rich food is a major visible component, such as meat, fish, "
                    "eggs, tofu, legumes or visibly protein-rich dairy. Nuts/seeds alone "
                    "do not establish high in this visual rubric. Not a grams claim."
                ),
                **unavailable,
            },
        },
        "carbs": {
            "type": "choice",
            "instructions": (
                "How prominent are visibly starchy or sugary food classes in the serving?"
            ),
            "criteria": {
                "low": (
                    "Little visible starch or sugar; mainly non-starchy vegetables "
                    "or protein/fat-rich foods."
                ),
                "medium": (
                    "Fresh fruit or a moderate starch/sweet component is noticeable. "
                    "Fresh fruit alone is medium in this visual rubric, not high."
                ),
                "high": (
                    "Starchy or sugary foods dominate, such as bread, rice, pasta, "
                    "potatoes, dessert or an identifiable sugary drink."
                ),
                **unavailable,
            },
        },
        "fat": {
            "type": "choice",
            "instructions": (
                "How prominent are visibly fat-rich food classes or preparations in the serving? "
                "Classify food type, not visible grease alone. A nut serving is concentrated "
                "fat even when dry. Do not invent invisible oil, butter or dressing."
            ),
            "criteria": {
                "low": (
                    "Mainly fruit, non-starchy vegetables or lean poultry, with little "
                    "visible fat-bearing food. Red meat or eggs are not the low category."
                ),
                "medium": (
                    "Ordinary mixed-meal fat, such as eggs or red meat without a rich/fried "
                    "preparation. A few nut pieces as garnish can be medium, but a separate "
                    "nut serving belongs to high."
                ),
                "high": (
                    "Fat-rich foods or preparations are major visible components, such as "
                    "a separate serving of nuts/seeds, fatty meat, cheese, cream or deep-fried "
                    "food. A real nut serving is high even beside fruit or vegetables; "
                    "it need not cover most of the plate."
                ),
                **unavailable,
            },
        },
    }
    for key, instructions, compatible, contradiction in (
        (
            "vegetarian",
            "Does the visible serving appear vegetarian-compatible?",
            "No meat, fish or seafood is visible. "
            "Eggs and dairy do not contradict vegetarian appearance.",
            "Meat, poultry, fish or seafood is visibly present.",
        ),
        (
            "vegan",
            "Does the visible serving appear vegan-compatible?",
            "Visible foods appear plant-based, with no visible animal-derived component.",
            "An animal-derived food is visible, such as meat, fish, eggs, "
            "dairy or identifiable honey.",
        ),
    ):
        questions[key] = {
            "type": "choice",
            "instructions": (
                f"{instructions} Assess visible compatibility only, not certification. "
                "Hidden ingredients cannot be ruled out; use unknown for ambiguous mixed "
                "foods, sauces or beverages when composition is not visually supported."
            ),
            "criteria": {
                "compatible": compatible,
                "contradiction": contradiction,
                **unavailable,
            },
        }
    questions["keto_style"] = {
        "type": "choice",
        "instructions": (
            "Does the VISIBLE meal resemble a low-carbohydrate keto-style composition? "
            "First check for a conspicuous starch/sugar source; that contradiction takes "
            "precedence over fat-rich foods. Otherwise distinguish a fat-bearing main "
            "from a light side or lean white poultry alone. Judge appearance, not verified "
            "net carbs, ketosis or hidden ingredients. Inability to certify a diet is "
            "not itself a reason to withhold an otherwise clear visual-style judgment."
        ),
        "criteria": {
            "compatible": (
                "A fat-bearing main such as red meat, eggs, cheese or a real nut serving "
                "with non-starchy foods, and no conspicuous starch/sugar source. "
                "Ordinary red meat counts as fat-bearing without visible grease; "
                "do not demand proven net carbs. Lean white poultry alone is insufficient."
            ),
            "contradiction": (
                "A conspicuous starchy or sugary component: bread, grains, pasta, "
                "potatoes or roasted starchy root chunks, sweets, or whole non-berry fruit. "
                "Cooked orange/pale yam or sweet-potato chunks still count as starch, "
                "not non-starchy vegetables. This takes precedence over eggs/meat/nuts "
                "elsewhere in the meal. A small berry side alone is not this contradiction."
            ),
            "unknown": (
                "Neither a conspicuous starch/sugar contradiction nor a supported "
                "fat-bearing main: a light berry/vegetable side without starchy roots "
                "or a main, lean white poultry alone, or visually ambiguous preparation. "
                "High protein or low starch alone does not establish keto style."
            ),
            "not_applicable": unavailable["not_applicable"],
        },
    }
    return state, questions


async def classify(payload: ClassifyRequest, system_one: Foundry) -> MealPrediction:
    started = perf_counter()
    state, questions = profile_packet()
    version = VERSION
    warnings = list(WARNINGS)
    if payload.questions is not None:
        custom = question_dict(payload.questions)
        if set(custom) != set(questions) or any(
            custom[key]["type"] != "choice"
            or set(custom[key]["criteria"]) != set(question["criteria"])
            for key, question in questions.items()
        ):
            raise ServiceError(
                422, "Food question IDs, Choice types and option labels must stay fixed."
            )
        if custom != questions:
            questions = custom
            fingerprint = hashlib.sha256(json.dumps(questions).encode()).hexdigest()[:12]
            version = f"{VERSION}-custom-{fingerprint}"
            warnings.append(
                "Custom food questions are not covered by the default calibration results."
            )
    image = sample_image(sample_for(payload.sample_id)) if payload.sample_id else payload.image
    if image is None:
        raise ServiceError(422, "Provide a sample or a food/drink image.")
    before = perf_counter()
    answers, usage = await system_one.ask_multimodal(state, [image], questions)
    call = CallTrace(
        phase="profile",
        state=state,
        questions=questions,
        answers=answers,
        usage=usage,
        elapsed_ms=(perf_counter() - before) * 1000,
    )
    if set(answers) != set(questions):
        raise ServiceError(502, "Multimodal Pi returned incomplete meal-profile answers.")
    judgments = {}
    for key, question in questions.items():
        try:
            answer = ChoiceAnswer.model_validate(answers[key])
        except ValidationError as exc:
            raise ServiceError(
                502, "Multimodal Pi returned an invalid meal-profile answer."
            ) from exc
        validate_distribution(answer.probabilities, set(question["criteria"]))
        if answer.choice not in answer.probabilities:
            raise ServiceError(502, "Multimodal Pi selected an unsupported meal-profile option.")
        probability = answer.probabilities[answer.choice]
        low = probability < payload.policy.classification_threshold
        judgments[key] = Classification(
            label="unknown" if low else answer.choice,
            selected_label=answer.choice,
            selected_probability=probability,
            probabilities=answer.probabilities,
            reason="low_probability"
            if low
            else "model_unclear"
            if answer.choice == "unknown"
            else None,
        )
    content = judgments["content"].label
    for key, judgment in judgments.items():
        if key == "content":
            continue
        if content == "neither":
            judgment.label, judgment.reason = "not_applicable", "not_food"
        elif content == "unknown":
            judgment.label, judgment.reason = "unknown", "content_unclear"
        elif judgment.label == "not_applicable":
            judgment.label, judgment.reason = "unknown", "conflicting_judgments"
    if (
        judgments["vegetarian"].label == "contradiction"
        and judgments["vegan"].label == "compatible"
    ):
        judgments["vegan"].label, judgments["vegan"].reason = "unknown", "conflicting_judgments"
    if judgments["carbs"].label == "high" and judgments["keto_style"].label == "compatible":
        judgments["keto_style"].label, judgments["keto_style"].reason = (
            "unknown",
            "conflicting_judgments",
        )
    unknown = sum(judgment.label == "unknown" for judgment in judgments.values())
    return MealPrediction(
        version=version,
        model=system_one.settings.foundry_deployment,
        endpoint_host=urlsplit(system_one.settings.foundry_endpoint).hostname,
        image_sha256=hashlib.sha256(base64.b64decode(image.split(",", 1)[1])).hexdigest(),
        policy=payload.policy,
        status="not_food"
        if content == "neither"
        else "abstained"
        if content == "unknown"
        else "partial"
        if unknown
        else "profiled",
        assessments=MealAssessments.model_validate(judgments),
        warnings=warnings,
        calls=[call],
        input_tokens=token_total([call], "input_tokens", "prompt_tokens"),
        output_tokens=token_total([call], "output_tokens", "completion_tokens"),
        elapsed_ms=(perf_counter() - started) * 1000,
    )
