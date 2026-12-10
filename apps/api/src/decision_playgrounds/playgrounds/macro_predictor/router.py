from fastapi import APIRouter, Request

from decision_playgrounds.playgrounds.macro_predictor.benchmarks import (
    benchmarks,
    sample_for,
    sample_image,
    sample_thumbnail,
)
from decision_playgrounds.playgrounds.macro_predictor.meal_profile import (
    TITLES,
    VERSION,
    classify,
    profile_packet,
)
from decision_playgrounds.playgrounds.macro_predictor.schemas import (
    ClassifyRequest,
    MealPrediction,
    Prediction,
    PredictRequest,
    ProfilePolicy,
    SampleRequest,
)
from decision_playgrounds.playgrounds.macro_predictor.service import predict

router = APIRouter(prefix="/macro-predictor", tags=["macro-predictor"])


@router.get("/profile")
def profile(request: Request):
    corpus = benchmarks()
    _, questions = profile_packet()
    settings = request.app.state.system_one.settings
    return {
        "version": VERSION,
        "benchmark_version": corpus.version,
        "source": corpus.source,
        "policy": ProfilePolicy(),
        "dimensions": [
            {"id": key, "title": title, **questions[key]} for key, title in TITLES.items()
        ],
        "model": settings.foundry_deployment,
        "configured": settings.configured,
        "samples": [
            {
                **sample.model_dump(exclude={"reference", "source_group", "label_sha256"}),
                "thumbnail": sample_thumbnail(sample.id),
            }
            for sample in corpus.samples
        ],
    }


@router.post("/sample")
def sample(payload: SampleRequest):
    selected = sample_for(payload.sample_id)
    return {"id": selected.id, "image": sample_image(selected)}


@router.post("/reference")
def reference(payload: SampleRequest):
    selected = sample_for(payload.sample_id)
    return {"id": selected.id, "reference": selected.reference}


@router.post("/classify", response_model=MealPrediction)
async def classification(payload: ClassifyRequest, request: Request) -> MealPrediction:
    return await classify(payload, request.app.state.system_one)


@router.post("/predict", response_model=Prediction, deprecated=True)
async def prediction(payload: PredictRequest, request: Request) -> Prediction:
    return await predict(payload, request.app.state.system_one)
