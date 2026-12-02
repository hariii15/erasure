"""SecureCycle AI FastAPI inference and simulation server."""

from __future__ import annotations

import logging
import os
import time
from contextlib import asynccontextmanager
from datetime import datetime, timezone

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response

from . import __version__
from .catalog import device_catalog_public, risk_bucket
from .model_registry import MODELS, decide_lifecycle
from .schemas import (
    AlgorithmInput,
    DeviceInput,
    FailureInput,
    HealthInput,
    SimulationRequest,
    VerificationInput,
    WipeTimeInput,
)
from .simulation import run_simulation
from .certificates import device_report, fleet_report

logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s %(levelname)-8s %(name)s · %(message)s",
)
logger = logging.getLogger("securecycle.api")

STARTED_AT = time.time()


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        MODELS.load()
    except Exception:  # pragma: no cover - surfaced through /api/health
        logger.exception("SecureCycle models failed to load. API will report degraded status.")
    yield


app = FastAPI(
    title="SecureCycle AI",
    description=(
        "Inference API for the SecureCycle device lifecycle models: health scoring, failure risk, "
        "sanitization algorithm recommendation, wipe-time estimation and verification prediction. "
        "The `/api/simulate` endpoint runs a full, seeded fleet simulation."
    ),
    version=__version__,
    lifespan=lifespan,
    contact={"name": "SecureCycle AI"},
)

origins = [origin.strip() for origin in os.getenv("CORS_ORIGINS", "").split(",") if origin.strip()]
if not origins:
    origins = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:3001",
        "http://127.0.0.1:3001",
    ]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_origin_regex=os.getenv("CORS_ORIGIN_REGEX") or None,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _ensure_models() -> None:
    if not MODELS.loaded:
        raise HTTPException(
            status_code=503,
            detail=MODELS.load_error or "Models are not loaded yet. Check server logs and SECURECYCLE_MODEL_DIR.",
        )


@app.exception_handler(RuntimeError)
async def runtime_error_handler(_, exc: RuntimeError):
    return JSONResponse(status_code=503, content={"detail": str(exc)})


@app.get("/", tags=["service"])
def root():
    return {
        "service": "SecureCycle AI",
        "version": __version__,
        "docs": "/docs",
        "health": "/api/health",
        "models": "/api/models",
        "simulation": "/api/simulate",
    }


@app.get("/api/health", tags=["service"])
def health():
    return {
        "status": "ok" if MODELS.loaded else "degraded",
        "service": "securecycle-api",
        "version": __version__,
        "models_loaded": MODELS.loaded,
        "model_dir": str(MODELS.model_dir),
        "load_seconds": MODELS.load_seconds,
        "loaded_at": MODELS.loaded_at,
        "load_error": MODELS.load_error,
        "uptime_seconds": round(time.time() - STARTED_AT, 1),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@app.get("/api/models", tags=["models"])
def models():
    _ensure_models()
    return MODELS.model_metadata()


@app.get("/api/catalog", tags=["models"])
def catalog():
    return device_catalog_public()


@app.post("/api/predict/health", tags=["predict"])
def predict_health(payload: HealthInput):
    _ensure_models()
    score = MODELS.predict_health(
        payload.age_years,
        payload.power_on_hours,
        payload.temperature_c,
        payload.bad_sectors,
        payload.smart_errors,
    )
    band = "Excellent" if score >= 85 else "Good" if score >= 70 else "Fair" if score >= 50 else "Poor"
    return {
        "model": "model_1_health_score_rf",
        "health_score": score,
        "health_band": band,
        "inputs": payload.model_dump(),
    }


@app.post("/api/predict/failure", tags=["predict"])
def predict_failure(payload: FailureInput):
    _ensure_models()
    probability = MODELS.predict_failure(
        payload.health_score,
        payload.temperature_c,
        payload.smart_errors,
        payload.bad_sectors,
        payload.age_years,
    )
    return {
        "model": "model_2_failure_risk_rf",
        "failure_probability": probability,
        "failure_probability_pct": round(probability * 100, 2),
        "high_failure_risk": probability >= 0.5,
        "risk_bucket": risk_bucket(probability),
        "inputs": payload.model_dump(),
    }


@app.post("/api/predict/algorithm", tags=["predict"])
def predict_algorithm(payload: AlgorithmInput):
    _ensure_models()
    result = MODELS.predict_algorithm(
        payload.device_type,
        payload.encryption,
        payload.compliance_level,
        payload.bad_sectors,
    )
    return {
        "model": "model_3_algorithm_recommendation_dt",
        "recommended_algorithm": result["algorithm"],
        "confidence": result["confidence"],
        "alternatives": result["alternatives"],
        "inputs": payload.model_dump(),
    }


@app.post("/api/predict/wipe-time", tags=["predict"])
def predict_wipe_time(payload: WipeTimeInput):
    _ensure_models()
    minutes = MODELS.predict_wipe_time(payload.capacity_gb, payload.write_speed_mbps)
    return {
        "model": "model_4_wipe_time_linreg",
        "wipe_time_minutes": minutes,
        "wipe_time_hours": round(minutes / 60, 2),
        "inputs": payload.model_dump(),
    }


@app.post("/api/predict/verification", tags=["predict"])
def predict_verification(payload: VerificationInput):
    _ensure_models()
    probability = MODELS.predict_verification(
        payload.health_score,
        payload.bad_sectors,
        payload.smart_errors,
        payload.temperature_c,
    )
    return {
        "model": "model_5_verification_gbc",
        "pass_probability": probability,
        "fail_probability": round(1 - probability, 4),
        "predicted_status": "Pass" if probability >= 0.5 else "Fail",
        "inputs": payload.model_dump(),
    }


@app.post("/api/predict/device", tags=["predict"])
def predict_device(payload: DeviceInput):
    """Run all five models and return a complete lifecycle decision."""
    _ensure_models()
    result = MODELS.predict_device(
        device_type=payload.device_type,
        capacity_gb=payload.capacity_gb,
        write_speed_mbps=payload.write_speed_mbps,
        age_years=payload.age_years,
        power_on_hours=payload.power_on_hours,
        temperature_c=payload.temperature_c,
        bad_sectors=payload.bad_sectors,
        smart_errors=payload.smart_errors,
        encryption=payload.encryption,
        compliance_level=payload.compliance_level,
        reuse_threshold=payload.reuse_threshold,
        risk_threshold=payload.risk_threshold,
    )
    predictions = result["predictions"]
    decision, reasons = decide_lifecycle(
        health=predictions["health_score"],
        failure_probability=predictions["failure_probability"],
        verification_probability=predictions["verification_pass_probability"],
        reuse_threshold=payload.reuse_threshold,
        risk_threshold=payload.risk_threshold,
        verified=predictions["predicted_verification"] == "Pass",
    )
    result["decision"] = {
        "lifecycle": decision,
        "reasons": reasons,
        "reuse_threshold": payload.reuse_threshold,
        "risk_threshold": payload.risk_threshold,
    }
    result["model_stack"] = [
        "model_1_health_score_rf",
        "model_2_failure_risk_rf + model_2_scaler",
        "model_3_algorithm_recommendation_dt + encoders",
        "model_4_wipe_time_linreg",
        "model_5_verification_gbc",
    ]
    return result


@app.post("/api/simulate", tags=["simulation"])
def simulate(payload: SimulationRequest):
    """Run a seeded, end-to-end fleet sanitization simulation."""
    _ensure_models()
    started = time.perf_counter()
    result = run_simulation(MODELS, payload)
    result["compute_seconds"] = round(time.perf_counter() - started, 2)
    return result


@app.post("/api/certificates/device", tags=["reports"])
def device_pdf(payload: DeviceInput):
    return Response(device_report(predict_device(payload)), media_type="application/pdf",
                    headers={"Content-Disposition": 'attachment; filename="SecureCycle-device.pdf"'})


@app.post("/api/certificates/fleet", tags=["reports"])
def fleet_pdf(payload: SimulationRequest):
    return Response(fleet_report(simulate(payload)), media_type="application/pdf",
                    headers={"Content-Disposition": 'attachment; filename="SecureCycle-fleet.pdf"'})
