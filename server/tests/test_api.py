"""Integration checks against a running service: python -m unittest discover -s server/tests -v."""
import json
import os
from pathlib import Path
import unittest
from urllib.error import HTTPError
from urllib.request import Request, urlopen

BASE = os.getenv("TEST_API_URL", "http://127.0.0.1:8000")
REPORTS = Path(__file__).resolve().parents[2] / "reports"


def request(path, payload=None):
    data = None if payload is None else json.dumps(payload).encode()
    req = Request(BASE + path, data=data, headers={"Content-Type": "application/json"})
    return urlopen(req, timeout=60)


def read_json(path, payload=None):
    with request(path, payload) as response:
        return json.load(response)


class APIIntegrationTests(unittest.TestCase):
    def test_service_and_models(self):
        self.assertTrue(read_json("/api/health")["models_loaded"])
        models = read_json("/api/models")["models"]
        self.assertEqual(len(models), 5)
        for model in models:
            self.assertIsInstance(model["features"], list)
            self.assertIsInstance(model["feature_importance"], list)
        self.assertEqual(len(read_json("/api/catalog")["device_types"]), 4)

    def test_all_prediction_endpoints(self):
        for name, key in [("health", "health_score"), ("failure", "failure_probability"),
                          ("algorithm", "recommended_algorithm"), ("wipe-time", "wipe_time_minutes"),
                          ("verification", "pass_probability"), ("device", "predictions")]:
            with self.subTest(endpoint=name):
                self.assertIn(key, read_json("/api/predict/" + name, {}))

    def test_validation(self):
        for path, payload in [("device", {"device_type": "unknown"}),
                              ("wipe-time", {"write_speed_mbps": 0}),
                              ("health", {"age_years": -1}),
                              ("device", {"unrecognized": True})]:
            with self.subTest(endpoint=path), self.assertRaises(HTTPError) as caught:
                request("/api/predict/" + path, payload)
            self.assertEqual(caught.exception.code, 422)

    def test_fleet_invariants_and_determinism(self):
        payload = {"device_count": 40, "seed": 2026, "parallel_lanes": 3}
        first = read_json("/api/simulate", payload)
        second = read_json("/api/simulate", payload)
        self.assertEqual(first["summary"], second["summary"])
        self.assertEqual(first["devices"], second["devices"])
        devices, summary = first["devices"], first["summary"]
        self.assertEqual(len(devices), 40)
        self.assertEqual(summary["verified_count"] + summary["failed_count"], 40)
        self.assertEqual(sum(summary[k + "_count"] for k in ["reuse", "refurbish", "recycle", "quarantine"]), 40)
        verified_capacity = sum(d["capacity_gb"] / 1024 for d in devices if d["verification_status"] == "Pass")
        self.assertEqual(summary["sanitized_capacity_tb"], round(verified_capacity, 2))
        for lane in first["lanes"]:
            jobs = sorted((d for d in devices if d["lane"] == lane["lane"]), key=lambda d: d["start_minute"])
            for previous, current in zip(jobs, jobs[1:]):
                self.assertGreaterEqual(current["start_minute"], previous["end_minute"] - .02)
        self.assertEqual(len(read_json("/api/simulate", {**payload, "device_limit": 3})["devices"]), 3)

    def test_pdf_exports(self):
        REPORTS.mkdir(exist_ok=True)
        for kind, payload in [("device", {}), ("fleet", {"device_count": 10})]:
            with self.subTest(kind=kind), request("/api/certificates/" + kind, payload) as response:
                self.assertEqual(response.headers.get_content_type(), "application/pdf")
                self.assertIn("attachment", response.headers["Content-Disposition"])
                data = response.read()
                self.assertTrue(data.startswith(b"%PDF-"))
                (REPORTS / (kind + "-assessment.pdf")).write_bytes(data)

    def test_cors_preflight(self):
        req = Request(BASE + "/api/predict/device", method="OPTIONS", headers={
            "Origin": "http://127.0.0.1:3000", "Access-Control-Request-Method": "POST"})
        with urlopen(req, timeout=10) as response:
            self.assertEqual(response.headers["Access-Control-Allow-Origin"], "http://127.0.0.1:3000")


if __name__ == "__main__":
    unittest.main()
