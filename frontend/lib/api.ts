import { demoHealth, demoModels, demoPrediction, demoSimulation, DEMO_CATALOG } from "./demo-data";

export type DeviceType = "HDD" | "SSD" | "NVMe SSD" | "USB Drive";
export type ComplianceLevel = "Basic" | "Standard" | "High";
export type FleetProfile = "balanced" | "enterprise" | "flash" | "removable";
export type ComplianceProfile = "mixed" | "basic" | "standard" | "high";
export type Lifecycle = "Reuse" | "Refurbish" | "Recycle" | "Quarantine";

export const API_BASE =
  (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000").replace(/\/$/, "");

// This is a sample app: by default every screen is driven by the bundled,
// deterministic dataset in `lib/demo-data.ts`. Set NEXT_PUBLIC_LIVE_API=true to
// call the FastAPI service instead.
const USE_LIVE_API = process.env.NEXT_PUBLIC_LIVE_API === "true";
export const SAMPLE_MODE = !USE_LIVE_API;

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
      cache: "no-store",
    });
  } catch {
    throw new ApiError(
      `Cannot reach the SecureCycle API at ${API_BASE}. Start the FastAPI server on port 8000.`,
      0,
    );
  }

  const text = await response.text();
  let payload: unknown = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = text;
  }

  if (!response.ok) {
    const detail =
      payload && typeof payload === "object" && "detail" in payload
        ? String((payload as { detail: unknown }).detail)
        : `API request failed with status ${response.status}.`;
    throw new ApiError(detail, response.status);
  }

  return payload as T;
}

export interface HealthStatus {
  status: string;
  service: string;
  version: string;
  models_loaded: boolean;
  model_dir: string;
  load_seconds: number | null;
  loaded_at: string | null;
  load_error: string | null;
  uptime_seconds: number;
  timestamp: string;
  demo?: boolean;
}

export interface SimulationRequest {
  device_count: number;
  seed: number;
  parallel_lanes: number;
  fleet_profile: FleetProfile;
  compliance_profile: ComplianceProfile;
  encryption_rate: number;
  reuse_threshold: number;
  risk_threshold: number;
  device_limit: number;
}

export interface SimulationSummary {
  device_count: number;
  total_capacity_tb: number;
  sanitized_capacity_tb: number;
  verified_count: number;
  failed_count: number;
  verification_pass_rate: number;
  reuse_count: number;
  refurbish_count: number;
  recycle_count: number;
  quarantine_count: number;
  reuse_rate: number;
  avg_health_score: number;
  avg_failure_probability: number;
  high_risk_count: number;
  critical_risk_count: number;
  avg_wipe_time_minutes: number;
  total_wipe_minutes: number;
  total_lab_minutes: number;
  total_lab_hours: number;
  makespan_minutes: number;
  makespan_hours: number;
  throughput_devices_per_hour: number;
  parallel_lanes: number;
  lane_utilization: number;
  asset_value_recovered_usd: number;
  ewaste_diverted_kg: number;
  encrypted_share: number;
}

export interface DeviceRecord {
  id: string;
  device_type: DeviceType;
  capacity_gb: number;
  write_speed_mbps: number;
  age_years: number;
  power_on_hours: number;
  temperature_c: number;
  bad_sectors: number;
  smart_errors: number;
  encryption: boolean;
  compliance_level: ComplianceLevel;
  health_score: number;
  failure_probability: number;
  high_failure_risk: boolean;
  risk_bucket: string;
  recommended_algorithm: string;
  algorithm_confidence: number;
  algorithm_grade: number | null;
  wipe_time_minutes: number;
  verification_pass_probability: number;
  verification_status: "Pass" | "Fail";
  retry_used: boolean;
  retry_minutes: number;
  duration_minutes: number;
  lifecycle: Lifecycle;
  capacity_tb: number;
  weight_kg: number;
  asset_value_usd: number;
  lane: number;
  start_minute: number;
  end_minute: number;
}

export interface TimelineEntry {
  lane: number;
  device_id: string;
  device_type: DeviceType;
  algorithm: string;
  start_minute: number;
  end_minute: number;
  duration_minutes: number;
  lifecycle: Lifecycle;
  verification: "Pass" | "Fail";
}

export interface DeviceTypeStat {
  device_type: DeviceType;
  label: string;
  accent: string;
  count: number;
  share: number;
  avg_health: number;
  pass_rate: number;
  capacity_tb: number;
}

export interface AlgorithmStat {
  algorithm: string;
  count: number;
  share: number;
  grade: number | null;
  accent: string;
  standard: string;
  avg_wipe_minutes: number;
}

export interface SimulationDistribution {
  device_types: DeviceTypeStat[];
  algorithms: AlgorithmStat[];
  risk: { bucket: string; count: number; share: number }[];
  lifecycle: { lifecycle: Lifecycle; count: number; share: number }[];
  compliance: { level: ComplianceLevel; count: number }[];
  verification_by_type: { device_type: DeviceType; label: string; pass: number; fail: number }[];
  health_histogram: { bucket: string; count: number }[];
  wipe_time_histogram: { bucket: string; count: number }[];
}

export interface LaneSummary {
  lane: number;
  devices: number;
  busy_minutes: number;
  utilization: number;
}

export interface SimulationResult {
  run_id: string;
  generated_at: string;
  seed: number;
  config: SimulationRequest;
  summary: SimulationSummary;
  distribution: SimulationDistribution;
  lanes: LaneSummary[];
  timeline: TimelineEntry[];
  devices: DeviceRecord[];
  devices_truncated: boolean;
  assumptions: string[];
  compute_seconds: number;
}

export interface DevicePredictionRequest {
  device_type: DeviceType;
  capacity_gb: number;
  write_speed_mbps: number;
  age_years: number;
  power_on_hours: number;
  temperature_c: number;
  bad_sectors: number;
  smart_errors: number;
  encryption: boolean;
  compliance_level: ComplianceLevel;
  reuse_threshold: number;
  risk_threshold: number;
}

export interface DevicePrediction {
  device: {
    device_type: DeviceType;
    capacity_gb: number;
    write_speed_mbps: number;
    age_years: number;
    power_on_hours: number;
    temperature_c: number;
    bad_sectors: number;
    smart_errors: number;
    encryption: boolean;
    compliance_level: ComplianceLevel;
  };
  predictions: {
    health_score: number;
    failure_probability: number;
    high_failure_risk: boolean;
    risk_bucket: string;
    recommended_algorithm: string;
    algorithm_confidence: number;
    algorithm_alternatives: { algorithm: string; probability: number; grade: number | null }[];
    wipe_time_minutes: number;
    verification_pass_probability: number;
    verification_fail_probability: number;
    predicted_verification: "Pass" | "Fail";
  };
  decision: {
    lifecycle: Lifecycle;
    reasons: string[];
    reuse_threshold: number;
    risk_threshold: number;
  };
  thresholds: { reuse_health: number; max_reuse_risk: number };
  model_stack: string[];
}

export interface ModelFeatureImportance {
  feature: string;
  importance: number;
}

export interface ModelMetadata {
  id: string;
  name: string;
  filename: string;
  task: string;
  estimator: string;
  target: string;
  features: string[];
  n_estimators?: number | null;
  classes?: (number | string)[];
  max_depth?: number | null;
  coefficients?: number[];
  intercept?: number;
  feature_importance: ModelFeatureImportance[];
  endpoint: string;
}

export interface ModelStackResponse {
  model_dir: string;
  loaded_at: string;
  load_seconds: number;
  models: ModelMetadata[];
  algorithm_catalog: Record<
    string,
    { grade: number; standard: string; description: string; accent: string }
  >;
}

export interface CatalogResponse {
  device_types: DeviceType[];
  compliance_levels: ComplianceLevel[];
  devices: Record<
    DeviceType,
    {
      label: string;
      short: string;
      capacities_gb: number[];
      write_speed_mbps: [number, number];
      weight_kg: number;
      value_per_tb_usd: number;
      accent: string;
      description: string;
    }
  >;
  algorithms: Record<
    string,
    { grade: number; standard: string; description: string; accent: string }
  >;
  fleet_profiles: Record<FleetProfile, Record<DeviceType, number>>;
  compliance_profiles: Record<ComplianceProfile, Record<ComplianceLevel, number>>;
  risk_buckets: { label: string; min: number; max: number }[];
  operational_assumptions: string[];
}

export function getHealth(): Promise<HealthStatus> {
  if (!USE_LIVE_API) return Promise.resolve(demoHealth());
  return apiFetch<HealthStatus>("/api/health");
}

export function getModels(): Promise<ModelStackResponse> {
  if (!USE_LIVE_API) return Promise.resolve(demoModels());
  return apiFetch<ModelStackResponse>("/api/models");
}

export function getCatalog(): Promise<CatalogResponse> {
  if (!USE_LIVE_API) return Promise.resolve(DEMO_CATALOG);
  return apiFetch<CatalogResponse>("/api/catalog");
}

export function runSimulation(request: SimulationRequest): Promise<SimulationResult> {
  if (!USE_LIVE_API) return Promise.resolve(demoSimulation(request));
  return apiFetch<SimulationResult>("/api/simulate", {
    method: "POST",
    body: JSON.stringify(request),
  });
}

export function predictDevice(request: DevicePredictionRequest): Promise<DevicePrediction> {
  if (!USE_LIVE_API) return Promise.resolve(demoPrediction(request));
  return apiFetch<DevicePrediction>("/api/predict/device", {
    method: "POST",
    body: JSON.stringify(request),
  });
}

export async function downloadReport(kind: "device" | "fleet", request: DevicePredictionRequest | SimulationRequest): Promise<void> {
  if (!USE_LIVE_API) throw new Error("PDF export requires live API mode.");
  const response = await fetch(`${API_BASE}/api/certificates/${kind}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(request),
  });
  if (!response.ok) throw new Error(`PDF export failed (${response.status}).`);
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = `SecureCycle-${kind}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const DEFAULT_SIMULATION: SimulationRequest = {
  device_count: 240,
  seed: 2026,
  parallel_lanes: 6,
  fleet_profile: "balanced",
  compliance_profile: "mixed",
  encryption_rate: 0.65,
  reuse_threshold: 75,
  risk_threshold: 0.55,
  device_limit: 1000,
};

export const DEFAULT_DEVICE: DevicePredictionRequest = {
  device_type: "NVMe SSD",
  capacity_gb: 2048,
  write_speed_mbps: 2600,
  age_years: 3.1,
  power_on_hours: 14000,
  temperature_c: 38,
  bad_sectors: 0,
  smart_errors: 2,
  encryption: true,
  compliance_level: "High",
  reuse_threshold: 75,
  risk_threshold: 0.55,
};
