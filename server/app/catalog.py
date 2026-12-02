"""Static catalog data shared by the API and the simulation engine.

The values below describe operational assumptions used by the demo
simulation. Model outputs always come from the trained .pkl artifacts; the
catalog only supplies realistic device envelopes, fleet mixes and the
sustainability/value estimates shown in the dashboard.
"""

from __future__ import annotations

from typing import Any, Final

DEVICE_TYPES: Final[list[str]] = ["HDD", "SSD", "NVMe SSD", "USB Drive"]
COMPLIANCE_LEVELS: Final[list[str]] = ["Basic", "Standard", "High"]

DEVICE_CATALOG: Final[dict[str, dict[str, Any]]] = {
    "HDD": {
        "label": "Hard Disk Drive",
        "short": "HDD",
        "capacities_gb": [500, 1000, 2000, 4000, 8000],
        "write_speed_mbps": [80, 180],
        "weight_kg": 0.45,
        "value_per_tb_usd": 28.0,
        "accent": "#ce9178",
        "description": "Spinning media. Sensitive to bad sectors and physical wear.",
    },
    "SSD": {
        "label": "SATA SSD",
        "short": "SSD",
        "capacities_gb": [128, 256, 512, 1024, 2048],
        "write_speed_mbps": [300, 550],
        "weight_kg": 0.06,
        "value_per_tb_usd": 65.0,
        "accent": "#75beff",
        "description": "SATA flash media. Fast logical erase on healthy controllers.",
    },
    "NVMe SSD": {
        "label": "NVMe SSD",
        "short": "NVMe",
        "capacities_gb": [256, 512, 1024, 2048, 4096],
        "write_speed_mbps": [1200, 3500],
        "weight_kg": 0.01,
        "value_per_tb_usd": 120.0,
        "accent": "#b180d7",
        "description": "PCIe flash media. Native sanitize support and highest throughput.",
    },
    "USB Drive": {
        "label": "USB Flash Drive",
        "short": "USB",
        "capacities_gb": [16, 32, 64, 128, 256],
        "write_speed_mbps": [25, 120],
        "weight_kg": 0.015,
        "value_per_tb_usd": 180.0,
        "accent": "#89d185",
        "description": "Removable flash media. Often lacks controller-level erase support.",
    },
}

ALGORITHM_CATALOG: Final[dict[str, dict[str, Any]]] = {
    "ATA Secure Erase": {
        "grade": 3,
        "standard": "ATA Security Feature Set",
        "description": "Controller-level secure erase using the drive's native ATA command.",
        "accent": "#75beff",
    },
    "Block Erase": {
        "grade": 2,
        "standard": "NIST SP 800-88 Rev. 1 (Clear)",
        "description": "Flash block erase for removable media without native secure erase.",
        "accent": "#89d185",
    },
    "Crypto Erase": {
        "grade": 4,
        "standard": "NIST SP 800-88 Rev. 1 (Purge)",
        "description": "Destroys the self-encrypting drive key, rendering ciphertext unrecoverable.",
        "accent": "#c586c0",
    },
    "NIST Purge": {
        "grade": 4,
        "standard": "NIST SP 800-88 Rev. 1 (Purge)",
        "description": "Highest-assurance purge workflow for high-compliance assets.",
        "accent": "#b180d7",
    },
    "NVMe Sanitize": {
        "grade": 4,
        "standard": "NVMe Sanitize / NIST Purge",
        "description": "Native NVMe sanitize operation with cryptographic erase support.",
        "accent": "#b180d7",
    },
    "Overwrite": {
        "grade": 2,
        "standard": "NIST SP 800-88 Rev. 1 (Clear)",
        "description": "Full-media overwrite for drives without native erase support.",
        "accent": "#d7ba7d",
    },
    "Overwrite + Bad Sector Remap": {
        "grade": 3,
        "standard": "NIST SP 800-88 Rev. 1 (Clear) + remap",
        "description": "Overwrite plus bad-sector remapping for aging or unstable media.",
        "accent": "#f48771",
    },
}

FLEET_PROFILES: Final[dict[str, dict[str, float]]] = {
    "balanced": {"HDD": 0.30, "SSD": 0.30, "NVMe SSD": 0.25, "USB Drive": 0.15},
    "enterprise": {"HDD": 0.55, "SSD": 0.25, "NVMe SSD": 0.18, "USB Drive": 0.02},
    "flash": {"HDD": 0.10, "SSD": 0.35, "NVMe SSD": 0.50, "USB Drive": 0.05},
    "removable": {"HDD": 0.10, "SSD": 0.15, "NVMe SSD": 0.10, "USB Drive": 0.65},
}

COMPLIANCE_PROFILES: Final[dict[str, dict[str, float]]] = {
    "mixed": {"Basic": 0.35, "Standard": 0.40, "High": 0.25},
    "basic": {"Basic": 0.80, "Standard": 0.15, "High": 0.05},
    "standard": {"Basic": 0.10, "Standard": 0.75, "High": 0.15},
    "high": {"Basic": 0.05, "Standard": 0.20, "High": 0.75},
}

RISK_BUCKETS: Final[list[tuple[str, float, float]]] = [
    ("Low", 0.0, 0.20),
    ("Medium", 0.20, 0.40),
    ("High", 0.40, 0.60),
    ("Critical", 0.60, 1.0001),
]

OPERATIONAL_ASSUMPTIONS: Final[list[str]] = [
    "Fleet attributes are generated with a seeded, wear-aware synthetic profile.",
    "HealthScore, failure probability, sanitization algorithm, wipe time and verification probability are produced by the trained SecureCycle models.",
    "Verification is sampled from the model's pass probability. A failed device is re-wiped once and re-verified; a second failure is quarantined.",
    "A device is marked Reuse when it is verified, below the risk threshold and at or above the reuse health threshold. Verified devices below that threshold are Refurbished or Recycled.",
    "Wipe time is the model estimate in minutes. Scheduling adds a fixed 2 minute intake/handling allowance per device.",
    "Asset value and e-waste figures are demo estimates based on device class, not financial advice.",
]


def risk_bucket(probability: float) -> str:
    for label, low, high in RISK_BUCKETS:
        if low <= probability < high:
            return label
    return "Critical"


def device_catalog_public() -> dict[str, Any]:
    return {
        "device_types": DEVICE_TYPES,
        "compliance_levels": COMPLIANCE_LEVELS,
        "devices": DEVICE_CATALOG,
        "algorithms": ALGORITHM_CATALOG,
        "fleet_profiles": FLEET_PROFILES,
        "compliance_profiles": COMPLIANCE_PROFILES,
        "risk_buckets": [{"label": label, "min": low, "max": high} for label, low, high in RISK_BUCKETS],
        "operational_assumptions": OPERATIONAL_ASSUMPTIONS,
    }
