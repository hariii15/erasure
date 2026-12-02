# SecureCycle AI — recovered and repaired

Five trained ML models, a FastAPI inference/simulation API, and a Next.js dashboard.

## Start locally

From this folder, start the backend in one terminal:

```bash
.venv/bin/python -m uvicorn app.main:app --app-dir server --host 127.0.0.1 --port 8000
```

Start the production frontend in another terminal:

```bash
cd frontend
npm start -- --hostname 127.0.0.1 --port 3000
```

Dashboard: http://127.0.0.1:3000 · API documentation: http://127.0.0.1:8000/docs

Copy `frontend/.env.example` to `frontend/.env.local` to enable live inference. For development use `npm run dev` instead of `npm start`, after stopping the production server. After source changes run `npm run build` with the frontend stopped, then restart it.

## Reinstall dependencies

```bash
git lfs install
git lfs pull
python3 -m venv .venv
.venv/bin/python -m pip install -r server/requirements.txt
cp frontend/.env.example frontend/.env.local
cd frontend
npm ci
npm run build
```

Use the pinned scikit-learn and NumPy versions for the recovered model artifacts. The frontend lockfile includes the Babel dependency fix. Next.js and eslint-config-next are updated to 16.5.0.

## Verification

With FastAPI running, from the project root:

```bash
.venv/bin/python -m unittest discover -s server/tests -v
```

From `frontend/`: `npm test` (Node 22.6+), `npm run lint`, `npx --no-install tsc --noEmit`, `npm run build`, and `npm audit`.

Device and fleet PDF exports are available through the dashboard and POST `/api/certificates/device` and `/api/certificates/fleet`. Exports use the selected prediction inputs or the completed simulation's configuration, rather than unsaved form edits. Fleet exports rerun the same seeded configuration, assigning a new run ID.

## Scope and recovery

This application predicts and simulates outcomes. It does not erase disks, inspect real hardware, or physically verify sanitization. Models were trained on synthetic data; outputs require real-world validation before operational use. Generated PDFs explicitly state this scope.

See `RECOVERY.md` for source and model provenance, and `reports/verification.json` for the verified behavior and remaining limitations. The eight original model/preprocessing files are included through Git LFS; install Git LFS before pulling them.
