"""Pydantic request/response contracts for the SecureCycle API."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

DeviceType = Literal["HDD", "SSD", "NVMe SSD", "USB Drive"]
ComplianceLevel = Literal["Basic", "Standard", "High"]
FleetProfile = Literal["balanced", "enterprise", "flash", "removable"]
ComplianceProfile = Literal["mixed", "basic", "standard", "high"]


class APIModel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class HealthInput(APIModel):
    age_years: float = Field(4.0, ge=0, le=20, description="Device age in years")
    power_on_hours: float = Field(18000, ge=0, le=200000, description="Total power-on hours")
    temperature_c: float = Field(40.0, ge=0, le=100, description="Operating temperature in Celsius")
    bad_sectors: int = Field(4, ge=0, le=10000, description="Number of reallocated / bad sectors")
    smart_errors: int = Field(6, ge=0, le=100000, description="Cumulative SMART error count")

    model_config = ConfigDict(
        extra="forbid",
        json_schema_extra={
            "example": {
                "age_years": 4.2,
                "power_on_hours": 21000,
                "temperature_c": 41.5,
                "bad_sectors": 8,
                "smart_errors": 14,
            }
        },
    )


class FailureInput(APIModel):
    health_score: float = Field(72.0, ge=0, le=100)
    temperature_c: float = Field(40.0, ge=0, le=100)
    smart_errors: int = Field(6, ge=0, le=100000)
    bad_sectors: int = Field(4, ge=0, le=10000)
    age_years: float = Field(4.0, ge=0, le=20)


class AlgorithmInput(APIModel):
    device_type: DeviceType = "SSD"
    encryption: bool = False
    compliance_level: ComplianceLevel = "Standard"
    bad_sectors: int = Field(4, ge=0, le=10000)

    model_config = ConfigDict(
        extra="forbid",
        json_schema_extra={
            "example": {
                "device_type": "NVMe SSD",
                "encryption": True,
                "compliance_level": "High",
                "bad_sectors": 0,
            }
        },
    )


class WipeTimeInput(APIModel):
    capacity_gb: float = Field(1024, gt=0, le=100000)
    write_speed_mbps: float = Field(500, gt=0, le=20000)

    model_config = ConfigDict(
        extra="forbid",
        json_schema_extra={"example": {"capacity_gb": 2048, "write_speed_mbps": 1800}},
    )


class VerificationInput(APIModel):
    health_score: float = Field(72.0, ge=0, le=100)
    bad_sectors: int = Field(4, ge=0, le=10000)
    smart_errors: int = Field(6, ge=0, le=100000)
    temperature_c: float = Field(40.0, ge=0, le=100)


class DeviceInput(APIModel):
    """A complete physical device profile used by the multi-model endpoint."""

    device_type: DeviceType = "SSD"
    capacity_gb: float = Field(1024, gt=0, le=100000)
    write_speed_mbps: float = Field(500, gt=0, le=20000)
    age_years: float = Field(4.0, ge=0, le=20)
    power_on_hours: float = Field(18000, ge=0, le=200000)
    temperature_c: float = Field(40.0, ge=0, le=100)
    bad_sectors: int = Field(4, ge=0, le=10000)
    smart_errors: int = Field(6, ge=0, le=100000)
    encryption: bool = False
    compliance_level: ComplianceLevel = "Standard"
    reuse_threshold: float = Field(75.0, ge=0, le=100)
    risk_threshold: float = Field(0.55, ge=0, le=1)

    model_config = ConfigDict(
        extra="forbid",
        json_schema_extra={
            "example": {
                "device_type": "NVMe SSD",
                "capacity_gb": 2048,
                "write_speed_mbps": 2600,
                "age_years": 3.1,
                "power_on_hours": 14000,
                "temperature_c": 38,
                "bad_sectors": 0,
                "smart_errors": 2,
                "encryption": True,
                "compliance_level": "High",
                "reuse_threshold": 75,
                "risk_threshold": 0.55,
            }
        },
    )


class SimulationRequest(APIModel):
    device_count: int = Field(240, ge=10, le=5000, description="Number of devices in the simulated fleet")
    seed: int = Field(2026, ge=0, le=2_147_483_647)
    parallel_lanes: int = Field(6, ge=1, le=32, description="Parallel sanitization lanes / workstations")
    fleet_profile: FleetProfile = "balanced"
    compliance_profile: ComplianceProfile = "mixed"
    encryption_rate: float = Field(0.65, ge=0, le=1, description="Share of self-encrypting devices")
    reuse_threshold: float = Field(75.0, ge=0, le=100, description="Minimum health score for reuse")
    risk_threshold: float = Field(0.55, ge=0, le=1, description="Maximum failure probability for reuse")
    device_limit: int = Field(1200, ge=0, le=5000, description="Maximum device records returned")

    model_config = ConfigDict(
        extra="forbid",
        json_schema_extra={
            "example": {
                "device_count": 240,
                "seed": 2026,
                "parallel_lanes": 6,
                "fleet_profile": "balanced",
                "compliance_profile": "mixed",
                "encryption_rate": 0.65,
                "reuse_threshold": 75,
                "risk_threshold": 0.55,
                "device_limit": 1200,
            }
        },
    )

    @field_validator("device_limit")
    @classmethod
    def limit_must_not_exceed_fleet(cls, value: int, info):
        # `device_count` is validated before this field because of declaration order.
        count = info.data.get("device_count")
        if count is not None and value > count:
            return count
        return value

    @model_validator(mode="after")
    def warn_when_limit_above_count(self):
        if self.device_limit > self.device_count:
            object.__setattr__(self, "device_limit", self.device_count)
        return self
