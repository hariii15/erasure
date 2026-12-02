"""Fleet simulation engine: synthesise devices, run every model, schedule work."""

from __future__ import annotations

import heapq
import math
import uuid
from collections import Counter, defaultdict
from datetime import datetime, timezone
from typing import Any

import numpy as np

from .catalog import (
    ALGORITHM_CATALOG,
    COMPLIANCE_PROFILES,
    DEVICE_CATALOG,
    DEVICE_TYPES,
    FLEET_PROFILES,
    OPERATIONAL_ASSUMPTIONS,
    RISK_BUCKETS,
    risk_bucket,
)
from .model_registry import SecureCycleModels
from .schemas import SimulationRequest

HANDLING_MINUTES = 2.0
RETRY_FACTOR = 0.5
RETRY_PASS_BOOST = 0.08


def _weighted_choice(rng: np.random.Generator, options: list[str], weights: dict[str, float]) -> str:
    probabilities = np.array([weights[option] for option in options], dtype=float)
    probabilities = probabilities / probabilities.sum()
    return str(rng.choice(options, p=probabilities))


def _device_capacity(rng: np.random.Generator, device_type: str) -> int:
    capacities = DEVICE_CATALOG[device_type]["capacities_gb"]
    # Bias toward mid-range capacities while keeping every class represented.
    if len(capacities) == 5:
        probabilities = np.array([0.14, 0.24, 0.30, 0.22, 0.10])
    else:
        probabilities = np.full(len(capacities), 1 / len(capacities))
    return int(rng.choice(capacities, p=probabilities / probabilities.sum()))


def _device_write_speed(rng: np.random.Generator, device_type: str, capacity_gb: int) -> float:
    low, high = DEVICE_CATALOG[device_type]["write_speed_mbps"]
    # Larger drives in the same class tend to use newer, faster controllers.
    capacity_bonus = min(0.25, capacity_gb / 20000)
    return round(float(rng.uniform(low, high) * (1 + capacity_bonus)), 1)


def generate_fleet(request: SimulationRequest) -> list[dict[str, Any]]:
    """Build a reproducible, wear-aware synthetic fleet."""
    rng = np.random.default_rng(request.seed)
    device_weights = FLEET_PROFILES[request.fleet_profile]
    compliance_weights = COMPLIANCE_PROFILES[request.compliance_profile]

    type_factor = {"HDD": 1.18, "SSD": 1.0, "NVMe SSD": 0.82, "USB Drive": 1.12}
    devices: list[dict[str, Any]] = []
    width = max(4, len(str(request.device_count)))

    for index in range(request.device_count):
        device_type = _weighted_choice(rng, DEVICE_TYPES, device_weights)
        compliance_level = _weighted_choice(rng, list(COMPLIANCE_PROFILES["mixed"]), compliance_weights)

        # Age is right-skewed: most assets are 1–6 years old, with a small tail.
        age_years = float(np.clip(rng.gamma(shape=2.15, scale=1.75), 0.0, 10.0))
        utilization = float(np.clip(rng.beta(2.0, 2.2), 0.08, 0.95))
        wear = (age_years / 10.0) * type_factor[device_type]
        distressed = rng.random() < 0.12

        power_on_hours = float(
            min(200000.0, age_years * 8760.0 * utilization * rng.uniform(0.75, 1.2))
        )
        temperature_c = float(
            np.clip(
                29.0
                + 18.0 * wear
                + 4.0 * utilization
                + (9.0 if distressed else 0.0)
                + rng.normal(0.0, 3.0),
                18.0,
                78.0,
            )
        )
        bad_lambda = max(0.05, (wear**2) * 28.0 + (18.0 if distressed else 0.0))
        smart_lambda = max(0.1, (wear**2) * 36.0 * (0.5 + utilization) + (30.0 if distressed else 0.0))
        bad_sectors = int(min(10000, rng.poisson(bad_lambda)))
        smart_errors = int(min(100000, rng.poisson(smart_lambda)))

        capacity_gb = _device_capacity(rng, device_type)
        write_speed_mbps = _device_write_speed(rng, device_type, capacity_gb)
        encryption = bool(rng.random() < request.encryption_rate)

        devices.append(
            {
                "id": f"SC-{index + 1:0{width}d}",
                "device_type": device_type,
                "capacity_gb": capacity_gb,
                "write_speed_mbps": write_speed_mbps,
                "age_years": round(age_years, 1),
                "power_on_hours": round(power_on_hours, 0),
                "temperature_c": round(temperature_c, 1),
                "bad_sectors": bad_sectors,
                "smart_errors": smart_errors,
                "encryption": encryption,
                "compliance_level": compliance_level,
            }
        )
    return devices


def _schedule(
    devices: list[dict[str, Any]], lanes: int
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], float]:
    """Assign jobs to parallel lanes using longest-processing-time-first scheduling."""
    heap: list[tuple[float, int]] = [(0.0, lane) for lane in range(lanes)]
    heapq.heapify(heap)
    lane_busy = [0.0 for _ in range(lanes)]
    lane_jobs = [0 for _ in range(lanes)]

    # LPT keeps the makespan low and is a realistic batch scheduler.
    ordered = sorted(devices, key=lambda item: item["duration_minutes"], reverse=True)
    for device in ordered:
        available, lane = heapq.heappop(heap)
        start = available
        end = start + device["duration_minutes"]
        device["lane"] = lane + 1
        device["start_minute"] = round(start, 1)
        device["end_minute"] = round(end, 1)
        lane_busy[lane] += device["duration_minutes"]
        lane_jobs[lane] += 1
        heapq.heappush(heap, (end, lane))

    makespan = max((device["end_minute"] for device in devices), default=0.0)
    lane_summary = [
        {
            "lane": lane + 1,
            "devices": lane_jobs[lane],
            "busy_minutes": round(lane_busy[lane], 1),
            "utilization": round(lane_busy[lane] / makespan, 4) if makespan else 0.0,
        }
        for lane in range(lanes)
    ]
    timeline = sorted(
        (
            {
                "lane": device["lane"],
                "device_id": device["id"],
                "device_type": device["device_type"],
                "algorithm": device["recommended_algorithm"],
                "start_minute": device["start_minute"],
                "end_minute": device["end_minute"],
                "duration_minutes": device["duration_minutes"],
                "lifecycle": device["lifecycle"],
                "verification": device["verification_status"],
            }
            for device in devices
        ),
        key=lambda item: (item["start_minute"], item["lane"]),
    )
    return lane_summary, timeline, makespan


def _histogram(values: list[float], buckets: list[tuple[str, float, float]]) -> list[dict[str, Any]]:
    counts = []
    for label, low, high in buckets:
        count = sum(1 for value in values if low <= value < high)
        counts.append({"bucket": label, "count": count})
    return counts


def _health_histogram(values: list[float]) -> list[dict[str, Any]]:
    buckets = [(f"{low}–{low + 9}", float(low), float(low + 10)) for low in range(0, 100, 10)]
    return _histogram(values, buckets)


def _wipe_histogram(values: list[float]) -> list[dict[str, Any]]:
    if not values:
        return []
    maximum = max(values)
    step = max(1.0, math.ceil(maximum / 6 / 30) * 30)
    edges = [i * step for i in range(int(math.ceil(maximum / step)) + 1)]
    if len(edges) < 2:
        edges = [0.0, max(1.0, maximum)]
    buckets = [
        (f"{int(edges[i])}–{int(edges[i + 1])}m", edges[i], edges[i + 1])
        for i in range(len(edges) - 1)
    ]
    return _histogram(values, buckets)


def run_simulation(models: SecureCycleModels, request: SimulationRequest) -> dict[str, Any]:
    """Run the complete SecureCycle pipeline and return dashboard-ready data."""
    models.require_loaded()
    devices = generate_fleet(request)
    inference = models.predict_fleet(devices)
    rng = np.random.default_rng(request.seed + 17)

    initial_pass = rng.random(len(devices)) < inference["verification"]
    second_pass = rng.random(len(devices)) < np.clip(inference["verification"] + RETRY_PASS_BOOST, 0, 0.99)

    algorithm_meta = ALGORITHM_CATALOG
    for index, device in enumerate(devices):
        health = round(float(inference["health"][index]), 1)
        failure = round(float(inference["failure"][index]), 4)
        algorithm = str(inference["algorithm"][index])
        confidence = round(float(inference["algorithm_confidence"][index]), 4)
        wipe_time = round(float(inference["wipe_time"][index]), 1)
        verification_probability = round(float(inference["verification"][index]), 4)

        verified = bool(initial_pass[index])
        retry_used = False
        retry_minutes = 0.0
        if not verified:
            retry_used = True
            retry_minutes = round(wipe_time * RETRY_FACTOR, 1)
            verified = bool(second_pass[index])

        verification_status = "Pass" if verified else "Fail"
        duration = round(wipe_time + retry_minutes + HANDLING_MINUTES, 1)

        if not verified:
            lifecycle = "Quarantine"
        elif failure > request.risk_threshold:
            lifecycle = "Recycle"
        elif health >= request.reuse_threshold:
            lifecycle = "Reuse"
        else:
            lifecycle = "Refurbish"

        catalog = DEVICE_CATALOG[device["device_type"]]
        capacity_tb = device["capacity_gb"] / 1024.0
        value_factor = {"Reuse": 1.0, "Refurbish": 0.55, "Recycle": 0.08, "Quarantine": 0.0}[lifecycle]
        asset_value = capacity_tb * catalog["value_per_tb_usd"] * value_factor

        device.update(
            {
                "health_score": health,
                "failure_probability": failure,
                "high_failure_risk": failure >= 0.5,
                "risk_bucket": risk_bucket(failure),
                "recommended_algorithm": algorithm,
                "algorithm_confidence": confidence,
                "algorithm_grade": algorithm_meta.get(algorithm, {}).get("grade"),
                "wipe_time_minutes": wipe_time,
                "verification_pass_probability": verification_probability,
                "verification_status": verification_status,
                "retry_used": retry_used,
                "retry_minutes": retry_minutes,
                "duration_minutes": duration,
                "lifecycle": lifecycle,
                "capacity_tb": round(capacity_tb, 3),
                "weight_kg": catalog["weight_kg"],
                "asset_value_usd": round(asset_value, 2),
            }
        )

    lane_summary, timeline, makespan = _schedule(devices, request.parallel_lanes)

    count = len(devices)
    health_values = [device["health_score"] for device in devices]
    risk_values = [device["failure_probability"] for device in devices]
    wipe_values = [device["wipe_time_minutes"] for device in devices]
    verified_count = sum(1 for device in devices if device["verification_status"] == "Pass")
    total_capacity_tb = sum(device["capacity_tb"] for device in devices)
    total_lab_minutes = sum(device["duration_minutes"] for device in devices)

    lifecycle_counts = Counter(device["lifecycle"] for device in devices)
    algorithm_counts = Counter(device["recommended_algorithm"] for device in devices)
    type_counts = Counter(device["device_type"] for device in devices)
    compliance_counts = Counter(device["compliance_level"] for device in devices)
    risk_counts = Counter(device["risk_bucket"] for device in devices)

    verification_by_type: dict[str, dict[str, int]] = defaultdict(lambda: {"pass": 0, "fail": 0})
    for device in devices:
        result = "pass" if device["verification_status"] == "Pass" else "fail"
        verification_by_type[device["device_type"]][result] += 1

    type_stats = []
    for device_type in DEVICE_TYPES:
        subset = [device for device in devices if device["device_type"] == device_type]
        type_stats.append(
            {
                "device_type": device_type,
                "label": DEVICE_CATALOG[device_type]["label"],
                "accent": DEVICE_CATALOG[device_type]["accent"],
                "count": len(subset),
                "share": round(len(subset) / count, 4) if count else 0.0,
                "avg_health": round(float(np.mean([d["health_score"] for d in subset])), 1) if subset else 0.0,
                "pass_rate": round(
                    sum(1 for d in subset if d["verification_status"] == "Pass") / len(subset), 4
                )
                if subset
                else 0.0,
                "capacity_tb": round(sum(d["capacity_tb"] for d in subset), 2),
            }
        )

    algorithm_stats = []
    for algorithm, algorithm_count in algorithm_counts.most_common():
        subset = [device for device in devices if device["recommended_algorithm"] == algorithm]
        meta = algorithm_meta.get(algorithm, {})
        algorithm_stats.append(
            {
                "algorithm": algorithm,
                "count": algorithm_count,
                "share": round(algorithm_count / count, 4) if count else 0.0,
                "grade": meta.get("grade"),
                "accent": meta.get("accent", "#858585"),
                "standard": meta.get("standard", ""),
                "avg_wipe_minutes": round(float(np.mean([d["wipe_time_minutes"] for d in subset])), 1)
                if subset
                else 0.0,
            }
        )

    risk_stats = [
        {
            "bucket": label,
            "count": risk_counts.get(label, 0),
            "share": round(risk_counts.get(label, 0) / count, 4) if count else 0.0,
        }
        for label, _, _ in RISK_BUCKETS
    ]

    lifecycle_stats = [
        {
            "lifecycle": lifecycle,
            "count": lifecycle_counts.get(lifecycle, 0),
            "share": round(lifecycle_counts.get(lifecycle, 0) / count, 4) if count else 0.0,
        }
        for lifecycle in ["Reuse", "Refurbish", "Recycle", "Quarantine"]
    ]

    summary = {
        "device_count": count,
        "total_capacity_tb": round(total_capacity_tb, 2),
        "sanitized_capacity_tb": round(sum(d["capacity_gb"] / 1024 for d in devices if d["verification_status"] == "Pass"), 2),
        "verified_count": verified_count,
        "failed_count": count - verified_count,
        "verification_pass_rate": round(verified_count / count, 4) if count else 0.0,
        "reuse_count": lifecycle_counts.get("Reuse", 0),
        "refurbish_count": lifecycle_counts.get("Refurbish", 0),
        "recycle_count": lifecycle_counts.get("Recycle", 0),
        "quarantine_count": lifecycle_counts.get("Quarantine", 0),
        "reuse_rate": round(lifecycle_counts.get("Reuse", 0) / count, 4) if count else 0.0,
        "avg_health_score": round(float(np.mean(health_values)), 1) if health_values else 0.0,
        "avg_failure_probability": round(float(np.mean(risk_values)), 4) if risk_values else 0.0,
        "high_risk_count": sum(1 for device in devices if device["high_failure_risk"]),
        "critical_risk_count": risk_counts.get("Critical", 0),
        "avg_wipe_time_minutes": round(float(np.mean(wipe_values)), 1) if wipe_values else 0.0,
        "total_wipe_minutes": round(sum(wipe_values), 1),
        "total_lab_minutes": round(total_lab_minutes, 1),
        "total_lab_hours": round(total_lab_minutes / 60, 1),
        "makespan_minutes": round(makespan, 1),
        "makespan_hours": round(makespan / 60, 1),
        "throughput_devices_per_hour": round(count / (makespan / 60), 1) if makespan else 0.0,
        "parallel_lanes": request.parallel_lanes,
        "lane_utilization": round(float(np.mean([lane["utilization"] for lane in lane_summary])), 4)
        if lane_summary
        else 0.0,
        "asset_value_recovered_usd": round(sum(device["asset_value_usd"] for device in devices), 2),
        "ewaste_diverted_kg": round(
            sum(device["weight_kg"] for device in devices if device["lifecycle"] != "Quarantine"), 2
        ),
        "encrypted_share": round(
            sum(1 for device in devices if device["encryption"]) / count, 4
        )
        if count
        else 0.0,
    }

    device_records = sorted(devices, key=lambda device: device["id"])
    returned_devices = device_records[: request.device_limit]
    if request.device_limit == 0:
        returned_devices = []

    return {
        "run_id": f"RUN-{uuid.uuid4().hex[:10].upper()}",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "seed": request.seed,
        "config": {
            "device_count": request.device_count,
            "parallel_lanes": request.parallel_lanes,
            "fleet_profile": request.fleet_profile,
            "compliance_profile": request.compliance_profile,
            "encryption_rate": request.encryption_rate,
            "reuse_threshold": request.reuse_threshold,
            "risk_threshold": request.risk_threshold,
            "device_limit": request.device_limit,
        },
        "summary": summary,
        "distribution": {
            "device_types": type_stats,
            "algorithms": algorithm_stats,
            "risk": risk_stats,
            "lifecycle": lifecycle_stats,
            "compliance": [
                {"level": level, "count": compliance_counts.get(level, 0)}
                for level in ["Basic", "Standard", "High"]
            ],
            "verification_by_type": [
                {
                    "device_type": device_type,
                    "label": DEVICE_CATALOG[device_type]["label"],
                    "pass": verification_by_type[device_type]["pass"],
                    "fail": verification_by_type[device_type]["fail"],
                }
                for device_type in DEVICE_TYPES
            ],
            "health_histogram": _health_histogram(health_values),
            "wipe_time_histogram": _wipe_histogram(wipe_values),
        },
        "lanes": lane_summary,
        "timeline": timeline,
        "devices": returned_devices,
        "devices_truncated": len(returned_devices) < count,
        "assumptions": OPERATIONAL_ASSUMPTIONS,
    }
