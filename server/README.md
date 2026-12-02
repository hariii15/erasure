# SecureCycle AI — inference server

FastAPI service that wraps the five trained SecureCycle models and exposes a seeded fleet-simulation API.

## Model stack

| Model | Artifact | Task | Target |
| --- | --- | --- | --- |
| 1 | `model_1_health_score_rf.pkl` | Random Forest regression | `HealthScore` (0–100) |
| 2 | `model_2_failure_risk_rf.pkl` + `model_2_scaler.pkl` | Random Forest classification | high failure-risk probability |
| 3 | `model_3_algorithm_recommendation_dt.pkl` + encoder/columns | Decision Tree classification | recommended sanitization algorithm |
| 4 | `model_4_wipe_time_linreg.pkl` | Linear regression | `EstimatedWipeTimeMinutes` |
| 5 | `model_5_verification_gbc.pkl` | Gradient Boosting classification | verification pass probability |

The `.pkl` files live in `../SecureCycle-Models` by default and are stored with Git LFS. If they are missing, run `git lfs pull` inside that repository or point `SECURECYCLE_MODEL_DIR` at the folder that contains them.

## Run

From the repository root:

```bash
python3 -m venv .venv
.venv/bin/pip install -r server/requirements.txt
.venv/bin/uvicorn app.main:app --app-dir server --host 0.0.0.0 --port 8000
```

Then open <http://localhost:8000/docs> for interactive OpenAPI docs.

For development with auto-reload (models are loaded once per worker):

```bash
.venv/bin/uvicorn app.main:app --app-dir server --reload --port 8000
```

> Use **one worker**. Model 1 is a ~714 MB Random Forest and loading it in multiple workers duplicates memory.

## Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Service + model loading status |
| GET | `/api/models` | Model metadata, features, importances |
| GET | `/api/catalog` | Device types, algorithms, fleet/compliance presets |
| POST | `/api/predict/health` | Health score |
| POST | `/api/predict/failure` | Failure probability / risk bucket |
| POST | `/api/predict/algorithm` | Sanitization algorithm + confidence |
| POST | `/api/predict/wipe-time` | Wipe-time estimate |
| POST | `/api/predict/verification` | Verification pass probability |
| POST | `/api/predict/device` | All five models + lifecycle decision |
| POST | `/api/simulate` | Full seeded fleet simulation |

### Example

```bash
curl -s http://localhost:8000/api/predict/device \
  -H 'Content-Type: application/json' \
  -d '{
    "device_type": "NVMe SSD",
    "capacity_gb": 2048,
    "write_speed_mbps": 2600,
    "age_years": 3.1,
    "power_on_hours": 14000,
    "temperature_c": 38,
    "bad_sectors": 0,
    "smart_errors": 2,
    "encryption": true,
    "compliance_level": "High",
    "reuse_threshold": 75,
    "risk_threshold": 0.55
  }'
```

## Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `SECURECYCLE_MODEL_DIR` | `../SecureCycle-Models` | Directory containing the `.pkl` artifacts |
| `CORS_ORIGINS` | localhost:3000/3001 | Comma-separated allowed frontend origins |
| `CORS_ORIGIN_REGEX` | unset | Optional regex for additional origins |
| `LOG_LEVEL` | `INFO` | Python log level |
