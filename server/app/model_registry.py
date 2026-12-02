"""Load and serve the five trained SecureCycle model artifacts."""

from __future__ import annotations

import logging
import os
import threading
import time
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd

from .catalog import ALGORITHM_CATALOG, risk_bucket

logger = logging.getLogger("securecycle.models")

HEALTH_FEATURES = ["AgeYears", "PowerOnHours", "TemperatureC", "BadSectors", "SmartErrors"]
FAILURE_FEATURES = ["HealthScore", "TemperatureC", "SmartErrors", "BadSectors", "AgeYears"]
VERIFICATION_FEATURES = ["HealthScore", "BadSectors", "SmartErrors", "TemperatureC"]


def _default_model_dir() -> Path:
    env = os.getenv("SECURECYCLE_MODEL_DIR")
    if env:
        return Path(env).expanduser().resolve()
    return (Path(__file__).resolve().parents[2] / "SecureCycle-Models").resolve()


def _rounded(value: float, digits: int = 4) -> float:
    return round(float(value), digits)


class SecureCycleModels:
    """Thread-safe, lazily-loaded registry for the SecureCycle model stack."""

    def __init__(self, model_dir: Path | None = None) -> None:
        self.model_dir = model_dir or _default_model_dir()
        self._lock = threading.RLock()
        self._loaded = False
        self.load_error: str | None = None
        self.loaded_at: str | None = None
        self.load_seconds: float | None = None
        self.m1: Any = None
        self.m2: Any = None
        self.m2_scaler: Any = None
        self.m3: Any = None
        self.m3_encoder: Any = None
        self.m3_columns: list[str] = []
        self.m4: Any = None
        self.m5: Any = None

    # ------------------------------------------------------------------
    # Lifecycle
    # ------------------------------------------------------------------
    def load(self) -> None:
        with self._lock:
            if self._loaded:
                return
            started = time.perf_counter()
            required = {
                "model_1_health_score_rf.pkl": "m1",
                "model_2_failure_risk_rf.pkl": "m2",
                "model_2_scaler.pkl": "m2_scaler",
                "model_3_algorithm_recommendation_dt.pkl": "m3",
                "model_3_label_encoder.pkl": "m3_encoder",
                "model_3_feature_columns.pkl": "m3_columns",
                "model_4_wipe_time_linreg.pkl": "m4",
                "model_5_verification_gbc.pkl": "m5",
            }
            missing = [name for name in required if not (self.model_dir / name).is_file()]
            if missing:
                self.load_error = (
                    f"Missing model artifacts in {self.model_dir}: {', '.join(missing)}. "
                    "Set SECURECYCLE_MODEL_DIR to the folder containing the .pkl files."
                )
                raise RuntimeError(self.load_error)

            logger.info("Loading SecureCycle models from %s", self.model_dir)
            for filename, attribute in required.items():
                path = self.model_dir / filename
                logger.info("  loading %s (%.1f MB)", filename, path.stat().st_size / 1024 / 1024)
                value = joblib.load(path)
                setattr(self, attribute, value)

            self.m3_columns = list(self.m3_columns)
            self._loaded = True
            self.load_seconds = round(time.perf_counter() - started, 2)
            self.loaded_at = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
            self.load_error = None
            logger.info("Models ready in %.2fs", self.load_seconds)

    @property
    def loaded(self) -> bool:
        return self._loaded

    def require_loaded(self) -> None:
        if not self._loaded:
            raise RuntimeError(self.load_error or "Models are not loaded yet")

    # ------------------------------------------------------------------
    # Metadata
    # ------------------------------------------------------------------
    def model_metadata(self) -> dict[str, Any]:
        self.require_loaded()

        def importance(model: Any, names: list[str]) -> list[dict[str, Any]]:
            values = getattr(model, "feature_importances_", None)
            if values is None:
                return []
            pairs = sorted(zip(names, values), key=lambda item: float(item[1]), reverse=True)
            return [{"feature": name, "importance": _rounded(value)} for name, value in pairs]

        algorithm_classes = list(self.m3_encoder.classes_)
        return {
            "model_dir": str(self.model_dir),
            "loaded_at": self.loaded_at,
            "load_seconds": self.load_seconds,
            "models": [
                {
                    "id": "health",
                    "name": "Health Score",
                    "filename": "model_1_health_score_rf.pkl",
                    "task": "regression",
                    "estimator": type(self.m1).__name__,
                    "target": "HealthScore (0–100)",
                    "features": HEALTH_FEATURES,
                    "n_estimators": getattr(self.m1, "n_estimators", None),
                    "feature_importance": importance(self.m1, HEALTH_FEATURES),
                    "endpoint": "/api/predict/health",
                },
                {
                    "id": "failure",
                    "name": "Failure Risk",
                    "filename": "model_2_failure_risk_rf.pkl",
                    "task": "binary classification",
                    "estimator": type(self.m2).__name__,
                    "target": "High failure risk (probability)",
                    "features": list(getattr(self.m2_scaler, "feature_names_in_", FAILURE_FEATURES)),
                    "n_estimators": getattr(self.m2, "n_estimators", None),
                    "classes": [int(c) for c in self.m2.classes_],
                    "feature_importance": importance(self.m2, FAILURE_FEATURES),
                    "endpoint": "/api/predict/failure",
                },
                {
                    "id": "algorithm",
                    "name": "Sanitization Algorithm",
                    "filename": "model_3_algorithm_recommendation_dt.pkl",
                    "task": "multiclass classification",
                    "estimator": type(self.m3).__name__,
                    "target": "RecommendedAlgorithm",
                    "features": self.m3_columns,
                    "classes": algorithm_classes,
                    "max_depth": getattr(self.m3, "max_depth", None),
                    "feature_importance": importance(self.m3, self.m3_columns),
                    "endpoint": "/api/predict/algorithm",
                },
                {
                    "id": "wipe_time",
                    "name": "Wipe Time",
                    "filename": "model_4_wipe_time_linreg.pkl",
                    "task": "regression",
                    "estimator": type(self.m4).__name__,
                    "target": "EstimatedWipeTimeMinutes",
                    "features": list(getattr(self.m4, "feature_names_in_", ["CapacityGB", "WriteSpeedMBps"])),
                    "coefficients": [float(v) for v in self.m4.coef_],
                    "feature_importance": [],
                    "intercept": float(self.m4.intercept_),
                    "endpoint": "/api/predict/wipe-time",
                },
                {
                    "id": "verification",
                    "name": "Verification Outcome",
                    "filename": "model_5_verification_gbc.pkl",
                    "task": "binary classification",
                    "estimator": type(self.m5).__name__,
                    "target": "VerificationStatus",
                    "features": VERIFICATION_FEATURES,
                    "n_estimators": getattr(self.m5, "n_estimators", None),
                    "classes": [int(c) for c in self.m5.classes_],
                    "feature_importance": importance(self.m5, VERIFICATION_FEATURES),
                    "endpoint": "/api/predict/verification",
                },
            ],
            "algorithm_catalog": ALGORITHM_CATALOG,
        }

    # ------------------------------------------------------------------
    # Single-model inference
    # ------------------------------------------------------------------
    def predict_health(
        self,
        age_years: float,
        power_on_hours: float,
        temperature_c: float,
        bad_sectors: int,
        smart_errors: int,
    ) -> float:
        self.require_loaded()
        frame = pd.DataFrame(
            [[age_years, power_on_hours, temperature_c, bad_sectors, smart_errors]],
            columns=HEALTH_FEATURES,
        )
        value = float(self.m1.predict(frame)[0])
        return _rounded(min(100.0, max(0.0, value)), 2)

    def _failure_frame(self, rows: list[list[float]]) -> pd.DataFrame:
        columns = list(getattr(self.m2_scaler, "feature_names_in_", FAILURE_FEATURES))
        return pd.DataFrame(rows, columns=columns)

    def predict_failure(
        self,
        health_score: float,
        temperature_c: float,
        smart_errors: int,
        bad_sectors: int,
        age_years: float,
    ) -> float:
        self.require_loaded()
        frame = self._failure_frame([[health_score, temperature_c, smart_errors, bad_sectors, age_years]])
        scaled = self.m2_scaler.transform(frame)
        probability = float(self.m2.predict_proba(scaled)[0][1])
        return _rounded(min(1.0, max(0.0, probability)), 4)

    def algorithm_row(
        self,
        device_type: str,
        encryption: bool,
        compliance_level: str,
        bad_sectors: int,
    ) -> dict[str, int]:
        row = {column: 0 for column in self.m3_columns}
        row["BadSectors"] = int(bad_sectors)
        for column in (f"DeviceType_{device_type}", f"ComplianceLevel_{compliance_level}"):
            if column in row:
                row[column] = 1
        encryption_column = f"Encryption_{1 if encryption else 0}"
        if encryption_column in row:
            row[encryption_column] = 1
        return row

    def predict_algorithm(
        self,
        device_type: str,
        encryption: bool,
        compliance_level: str,
        bad_sectors: int,
    ) -> dict[str, Any]:
        self.require_loaded()
        row = self.algorithm_row(device_type, encryption, compliance_level, bad_sectors)
        frame = pd.DataFrame([row], columns=self.m3_columns)
        encoded = int(self.m3.predict(frame)[0])
        probabilities = self.m3.predict_proba(frame)[0]
        labels = [str(v) for v in self.m3_encoder.inverse_transform(self.m3.classes_)]
        ranked = sorted(
            [
                {
                    "algorithm": label,
                    "probability": _rounded(probability),
                    "grade": ALGORITHM_CATALOG.get(label, {}).get("grade"),
                }
                for label, probability in zip(labels, probabilities)
            ],
            key=lambda item: item["probability"],
            reverse=True,
        )
        chosen = str(self.m3_encoder.inverse_transform([encoded])[0])
        confidence = next((item["probability"] for item in ranked if item["algorithm"] == chosen), 0.0)
        return {"algorithm": chosen, "confidence": confidence, "alternatives": ranked}

    def predict_wipe_time(self, capacity_gb: float, write_speed_mbps: float) -> float:
        self.require_loaded()
        frame = pd.DataFrame([[capacity_gb, write_speed_mbps]], columns=["CapacityGB", "WriteSpeedMBps"])
        value = float(self.m4.predict(frame)[0])
        # A physical sanitization job cannot complete in zero minutes.
        return _rounded(max(0.5, value), 1)

    def predict_verification(
        self,
        health_score: float,
        bad_sectors: int,
        smart_errors: int,
        temperature_c: float,
    ) -> float:
        self.require_loaded()
        frame = pd.DataFrame(
            [[health_score, bad_sectors, smart_errors, temperature_c]],
            columns=VERIFICATION_FEATURES,
        )
        probability = float(self.m5.predict_proba(frame)[0][1])
        return _rounded(min(1.0, max(0.0, probability)), 4)

    # ------------------------------------------------------------------
    # Multi-model / batch inference
    # ------------------------------------------------------------------
    def predict_device(
        self,
        *,
        device_type: str,
        capacity_gb: float,
        write_speed_mbps: float,
        age_years: float,
        power_on_hours: float,
        temperature_c: float,
        bad_sectors: int,
        smart_errors: int,
        encryption: bool,
        compliance_level: str,
        reuse_threshold: float = 75.0,
        risk_threshold: float = 0.55,
    ) -> dict[str, Any]:
        health = self.predict_health(
            age_years, power_on_hours, temperature_c, bad_sectors, smart_errors
        )
        failure = self.predict_failure(health, temperature_c, smart_errors, bad_sectors, age_years)
        algorithm = self.predict_algorithm(device_type, encryption, compliance_level, bad_sectors)
        wipe_time = self.predict_wipe_time(capacity_gb, write_speed_mbps)
        verification = self.predict_verification(health, bad_sectors, smart_errors, temperature_c)

        decision, reasons = decide_lifecycle(
            health=health,
            failure_probability=failure,
            verification_probability=verification,
            reuse_threshold=reuse_threshold,
            risk_threshold=risk_threshold,
            verified=True,
        )
        return {
            "device": {
                "device_type": device_type,
                "capacity_gb": capacity_gb,
                "write_speed_mbps": write_speed_mbps,
                "age_years": age_years,
                "power_on_hours": power_on_hours,
                "temperature_c": temperature_c,
                "bad_sectors": bad_sectors,
                "smart_errors": smart_errors,
                "encryption": encryption,
                "compliance_level": compliance_level,
            },
            "predictions": {
                "health_score": health,
                "failure_probability": failure,
                "high_failure_risk": failure >= 0.5,
                "risk_bucket": risk_bucket(failure),
                "recommended_algorithm": algorithm["algorithm"],
                "algorithm_confidence": algorithm["confidence"],
                "algorithm_alternatives": algorithm["alternatives"],
                "wipe_time_minutes": wipe_time,
                "verification_pass_probability": verification,
                "verification_fail_probability": _rounded(1.0 - verification),
                "predicted_verification": "Pass" if verification >= 0.5 else "Fail",
            },
            "decision": {
                "lifecycle": decision,
                "reasons": reasons,
                "reuse_threshold": reuse_threshold,
                "risk_threshold": risk_threshold,
            },
            "thresholds": {
                "reuse_health": reuse_threshold,
                "max_reuse_risk": risk_threshold,
            },
        }

    def predict_fleet(self, devices: list[dict[str, Any]]) -> dict[str, np.ndarray]:
        """Vectorised inference for the simulation engine.

        Returns numpy arrays aligned with the input device list.
        """
        self.require_loaded()
        health_frame = pd.DataFrame(
            [[d["age_years"], d["power_on_hours"], d["temperature_c"], d["bad_sectors"], d["smart_errors"]] for d in devices],
            columns=HEALTH_FEATURES,
        )
        health = np.clip(self.m1.predict(health_frame).astype(float), 0.0, 100.0)

        failure_frame = self._failure_frame(
            [[float(h), d["temperature_c"], d["smart_errors"], d["bad_sectors"], d["age_years"]] for h, d in zip(health, devices)]
        )
        failure = np.clip(self.m2.predict_proba(self.m2_scaler.transform(failure_frame))[:, 1].astype(float), 0.0, 1.0)

        algorithm_rows = [
            self.algorithm_row(d["device_type"], d["encryption"], d["compliance_level"], d["bad_sectors"])
            for d in devices
        ]
        algorithm_frame = pd.DataFrame(algorithm_rows, columns=self.m3_columns)
        encoded = self.m3.predict(algorithm_frame)
        algorithm_labels = self.m3_encoder.inverse_transform(encoded)
        algorithm_confidence = self.m3.predict_proba(algorithm_frame).max(axis=1)

        wipe_frame = pd.DataFrame(
            [[d["capacity_gb"], d["write_speed_mbps"]] for d in devices],
            columns=["CapacityGB", "WriteSpeedMBps"],
        )
        wipe_time = np.maximum(0.5, self.m4.predict(wipe_frame).astype(float))

        verification_frame = pd.DataFrame(
            [[float(h), d["bad_sectors"], d["smart_errors"], d["temperature_c"]] for h, d in zip(health, devices)],
            columns=VERIFICATION_FEATURES,
        )
        verification = np.clip(self.m5.predict_proba(verification_frame)[:, 1].astype(float), 0.0, 1.0)

        return {
            "health": health,
            "failure": failure,
            "algorithm": np.asarray(algorithm_labels, dtype=object),
            "algorithm_confidence": np.asarray(algorithm_confidence, dtype=float),
            "wipe_time": wipe_time,
            "verification": verification,
        }


def decide_lifecycle(
    *,
    health: float,
    failure_probability: float,
    verification_probability: float,
    reuse_threshold: float,
    risk_threshold: float,
    verified: bool,
) -> tuple[str, list[str]]:
    """Apply the same lifecycle rules used by the simulation engine."""
    reasons: list[str] = []
    if not verified:
        reasons.append("Verification failed after a re-wipe; device is quarantined.")
        return "Quarantine", reasons

    if failure_probability > risk_threshold:
        reasons.append(
            f"Failure probability {failure_probability:.0%} exceeds the {risk_threshold:.0%} reuse risk ceiling."
        )
        return "Recycle", reasons

    if health >= reuse_threshold:
        reasons.append(
            f"Health {health:.0f} meets the {reuse_threshold:.0f} reuse threshold and verification passed."
        )
        return "Reuse", reasons

    reasons.append(
        f"Health {health:.0f} is below the {reuse_threshold:.0f} reuse threshold; refurbish before remarketing."
    )
    return "Refurbish", reasons


MODELS = SecureCycleModels()
