from math import floor

from playgrounds.image_classifier.backend.food_profiler.schemas import Prediction, Sample

ALIGNMENT_VERSION = "macro-alignment-v1"
TOLERANCES = (10, 20, 30)
BUCKET_WIDTHS = {"calories": 100, "protein_g": 5, "carbs_g": 5, "fat_g": 5}


def alignment_protocol() -> dict:
    return {
        "version": ALIGNMENT_VERSION,
        "error_tolerances_percent": list(TOLERANCES),
        "value_bucket_widths": BUCKET_WIDTHS,
        "value_bucket_rule": "Lower-inclusive, upper-exclusive, starting at zero.",
        "tolerance_rule": "Absolute error <= tolerance percent of the reference value.",
        "zero_reference_rule": "Only an exact zero matches; nonzero relative error is undefined.",
        "denominator": "All requested cases; partials, abstentions and failures are not successes.",
        "numeric_only_diagnostic": (
            "Also compare available numeric estimates, including partial subtotals. "
            "This is not whole-plate accuracy or an acceptance decision."
        ),
    }


def value_bucket(value: float, width: int) -> dict:
    low = floor(value / width) * width
    return {"low": low, "high_exclusive": low + width}


def alignment_report(samples: list[Sample], predictions: list[Prediction]) -> dict:
    if not samples:
        raise ValueError("Alignment requires at least one reference case")
    expected = {sample.image_sha256 for sample in samples}
    by_image = {item.image_sha256: item for item in predictions}
    if len(expected) != len(samples) or len(by_image) != len(predictions):
        raise ValueError("Alignment requires distinct cases and one prediction per image")
    if by_image.keys() - expected:
        raise ValueError("Alignment received a prediction outside the frozen cases")
    cases = []
    for sample in samples:
        prediction = by_image.get(sample.image_sha256)
        eligible = (
            prediction is not None
            and prediction.status == "estimated"
            and prediction.totals is not None
        )
        metrics = {}
        for key, width in BUCKET_WIDTHS.items():
            reference = getattr(sample.reference.nutrients, key)
            value = (
                getattr(prediction.totals.estimate, key)
                if prediction is not None and prediction.totals is not None
                else None
            )
            error = abs(value - reference) if value is not None else None
            metrics[key] = {
                "reference": reference,
                "predicted": value,
                "absolute_error": error,
                "relative_error_percent": (
                    100 * error / reference if reference > 0 else 0 if error == 0 else None
                )
                if error is not None
                else None,
                "within_tolerance": {
                    str(tolerance): error is not None and error * 100 <= tolerance * reference
                    for tolerance in TOLERANCES
                },
                "reference_bucket": value_bucket(reference, width),
                "predicted_bucket": value_bucket(value, width) if value is not None else None,
                "same_value_bucket": value is not None
                and floor(value / width) == floor(reference / width),
            }
        cases.append(
            {
                "sample_id": sample.id,
                "split": sample.split,
                "image_sha256": sample.image_sha256,
                "status": prediction.status if prediction is not None else "failed",
                "whole_plate_eligible": eligible,
                "metrics": metrics,
            }
        )
    requested = len(samples)
    scored = sum(case["whole_plate_eligible"] for case in cases)
    summaries = {}
    for key in BUCKET_WIDTHS:
        numeric = [
            case["metrics"][key] for case in cases if case["metrics"][key]["predicted"] is not None
        ]
        complete = [case["metrics"][key] for case in cases if case["whole_plate_eligible"]]
        percentage = [
            item["relative_error_percent"]
            for item in numeric
            if item["relative_error_percent"] is not None
        ]
        summaries[key] = {
            "whole_plate_scored": len(complete),
            "whole_plate_mae": sum(item["absolute_error"] for item in complete) / len(complete)
            if complete
            else None,
            "numeric_only_scored": len(numeric),
            "numeric_only_mae": sum(item["absolute_error"] for item in numeric) / len(numeric)
            if numeric
            else None,
            "numeric_only_mape_percent": sum(percentage) / len(percentage) if percentage else None,
            "relative_error_scored": len(percentage),
            "error_buckets": {
                str(tolerance): {
                    "whole_plate_matches": sum(
                        item["within_tolerance"][str(tolerance)] for item in complete
                    ),
                    "whole_plate_alignment": sum(
                        item["within_tolerance"][str(tolerance)] for item in complete
                    )
                    / requested,
                    "numeric_only_matches": sum(
                        item["within_tolerance"][str(tolerance)] for item in numeric
                    ),
                    "numeric_only_alignment": sum(
                        item["within_tolerance"][str(tolerance)] for item in numeric
                    )
                    / requested,
                }
                for tolerance in TOLERANCES
            },
            "value_bucket_matches": sum(item["same_value_bucket"] for item in complete),
            "value_bucket_alignment": sum(item["same_value_bucket"] for item in complete)
            / requested,
            "numeric_only_value_bucket_matches": sum(item["same_value_bucket"] for item in numeric),
        }
    return {
        "protocol": alignment_protocol(),
        "requested": requested,
        "whole_plate_scored": scored,
        "whole_plate_coverage": scored / requested,
        "metrics": summaries,
        "all_four_error_buckets": {
            str(tolerance): {
                "whole_plate_matches": sum(
                    case["whole_plate_eligible"]
                    and all(
                        item["within_tolerance"][str(tolerance)]
                        for item in case["metrics"].values()
                    )
                    for case in cases
                ),
                "numeric_only_matches": sum(
                    all(
                        item["within_tolerance"][str(tolerance)]
                        for item in case["metrics"].values()
                    )
                    for case in cases
                ),
                "denominator": requested,
            }
            for tolerance in TOLERANCES
        },
        "cases": cases,
    }
