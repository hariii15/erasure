import type {
  AlgorithmStat,
  CatalogResponse,
  ComplianceLevel,
  DevicePrediction,
  DevicePredictionRequest,
  DeviceRecord,
  DeviceType,
  DeviceTypeStat,
  HealthStatus,
  Lifecycle,
  ModelStackResponse,
  SimulationDistribution,
  SimulationRequest,
  SimulationResult,
  TimelineEntry,
} from "./api";

const DEVICE_TYPES: DeviceType[] = ["HDD", "SSD", "NVMe SSD", "USB Drive"];
const COMPLIANCE_LEVELS: ComplianceLevel[] = ["Basic", "Standard", "High"];
const ALGORITHMS = [
  "ATA Secure Erase",
  "Block Erase",
  "Crypto Erase",
  "NIST Purge",
  "NVMe Sanitize",
  "Overwrite",
  "Overwrite + Bad Sector Remap",
];

const HANDLING_MINUTES = 2;
const RETRY_FACTOR = 0.5;
const RETRY_PASS_BOOST = 0.08;

const ALGORITHM_WIPE_FACTOR: Record<string, number> = {
  "ATA Secure Erase": 0.9,
  "Block Erase": 0.6,
  "Crypto Erase": 0.18,
  "NIST Purge": 2.2,
  "NVMe Sanitize": 0.12,
  Overwrite: 1.7,
  "Overwrite + Bad Sector Remap": 1.9,
};

const TYPE_WEAR_FACTOR: Record<DeviceType, number> = {
  HDD: 1.18,
  SSD: 1,
  "NVMe SSD": 0.82,
  "USB Drive": 1.12,
};

export const DEMO_CATALOG: CatalogResponse = {
  device_types: DEVICE_TYPES,
  compliance_levels: COMPLIANCE_LEVELS,
  devices: {
    HDD: {
      label: "Hard Disk Drive",
      short: "HDD",
      capacities_gb: [500, 1000, 2000, 4000, 8000],
      write_speed_mbps: [80, 180],
      weight_kg: 0.45,
      value_per_tb_usd: 28,
      accent: "#ce9178",
      description: "Spinning media. Sensitive to bad sectors and physical wear.",
    },
    SSD: {
      label: "SATA SSD",
      short: "SSD",
      capacities_gb: [128, 256, 512, 1024, 2048],
      write_speed_mbps: [300, 550],
      weight_kg: 0.06,
      value_per_tb_usd: 65,
      accent: "#75beff",
      description: "SATA flash media. Fast logical erase on healthy controllers.",
    },
    "NVMe SSD": {
      label: "NVMe SSD",
      short: "NVMe",
      capacities_gb: [256, 512, 1024, 2048, 4096],
      write_speed_mbps: [1200, 3500],
      weight_kg: 0.01,
      value_per_tb_usd: 120,
      accent: "#b180d7",
      description: "PCIe flash media. Native sanitize support and highest throughput.",
    },
    "USB Drive": {
      label: "USB Flash Drive",
      short: "USB",
      capacities_gb: [16, 32, 64, 128, 256],
      write_speed_mbps: [25, 120],
      weight_kg: 0.015,
      value_per_tb_usd: 180,
      accent: "#89d185",
      description: "Removable flash media. Often lacks controller-level erase support.",
    },
  },
  algorithms: {
    "ATA Secure Erase": {
      grade: 3,
      standard: "ATA Security Feature Set",
      description: "Controller-level secure erase using the drive's native ATA command.",
      accent: "#75beff",
    },
    "Block Erase": {
      grade: 2,
      standard: "NIST SP 800-88 Rev. 1 (Clear)",
      description: "Flash block erase for removable media without native secure erase.",
      accent: "#89d185",
    },
    "Crypto Erase": {
      grade: 4,
      standard: "NIST SP 800-88 Rev. 1 (Purge)",
      description: "Destroys the self-encrypting drive key, rendering ciphertext unrecoverable.",
      accent: "#c586c0",
    },
    "NIST Purge": {
      grade: 4,
      standard: "NIST SP 800-88 Rev. 1 (Purge)",
      description: "Highest-assurance purge workflow for high-compliance assets.",
      accent: "#b180d7",
    },
    "NVMe Sanitize": {
      grade: 4,
      standard: "NVMe Sanitize / NIST Purge",
      description: "Native NVMe sanitize operation with cryptographic erase support.",
      accent: "#b180d7",
    },
    Overwrite: {
      grade: 2,
      standard: "NIST SP 800-88 Rev. 1 (Clear)",
      description: "Full-media overwrite for drives without native erase support.",
      accent: "#d7ba7d",
    },
    "Overwrite + Bad Sector Remap": {
      grade: 3,
      standard: "NIST SP 800-88 Rev. 1 (Clear) + remap",
      description: "Overwrite plus bad-sector remapping for aging or unstable media.",
      accent: "#f48771",
    },
  },
  fleet_profiles: {
    balanced: { HDD: 0.3, SSD: 0.3, "NVMe SSD": 0.25, "USB Drive": 0.15 },
    enterprise: { HDD: 0.55, SSD: 0.25, "NVMe SSD": 0.18, "USB Drive": 0.02 },
    flash: { HDD: 0.1, SSD: 0.35, "NVMe SSD": 0.5, "USB Drive": 0.05 },
    removable: { HDD: 0.1, SSD: 0.15, "NVMe SSD": 0.1, "USB Drive": 0.65 },
  },
  compliance_profiles: {
    mixed: { Basic: 0.35, Standard: 0.4, High: 0.25 },
    basic: { Basic: 0.8, Standard: 0.15, High: 0.05 },
    standard: { Basic: 0.1, Standard: 0.75, High: 0.15 },
    high: { Basic: 0.05, Standard: 0.2, High: 0.75 },
  },
  risk_buckets: [
    { label: "Low", min: 0, max: 0.2 },
    { label: "Medium", min: 0.2, max: 0.4 },
    { label: "High", min: 0.4, max: 0.6 },
    { label: "Critical", min: 0.6, max: 1.0001 },
  ],
  operational_assumptions: [
    "Fleet attributes are generated with a seeded, wear-aware synthetic profile.",
    "Health score, failure risk, algorithm recommendation, wipe time and verification probability are produced by the bundled sample estimators.",
    "Verification is sampled from the estimated pass probability. A failed device is re-wiped once and re-verified; a second failure is quarantined.",
    "A device is marked Reuse when it is verified, below the risk threshold and at or above the reuse health threshold. Verified devices below that threshold are Refurbished or Recycled.",
    "Wipe time is an estimate in minutes. Scheduling adds a fixed 2 minute intake/handling allowance per device.",
    "Asset value and e-waste figures are demo estimates based on device class, not financial advice.",
  ],
};

type Attributes = {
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

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round(value: number, digits = 0): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function mean(values: number[]): number {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function gaussian(rng: () => number): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function poisson(rng: () => number, lambda: number): number {
  if (lambda <= 0) return 0;
  if (lambda > 60) {
    return Math.max(0, Math.round(lambda + Math.sqrt(lambda) * gaussian(rng)));
  }
  const limit = Math.exp(-lambda);
  let count = 0;
  let product = 1;
  do {
    count += 1;
    product *= rng();
  } while (product > limit);
  return count - 1;
}

function weightedPick<T extends string>(
  rng: () => number,
  options: readonly T[],
  weights: Record<string, number>,
): T {
  const total = options.reduce((sum, option) => sum + (weights[option] ?? 0), 0);
  if (total <= 0) return options[0];
  let roll = rng() * total;
  for (const option of options) {
    roll -= weights[option] ?? 0;
    if (roll <= 0) return option;
  }
  return options[options.length - 1];
}

function riskBucket(probability: number): string {
  for (const bucket of DEMO_CATALOG.risk_buckets) {
    if (probability >= bucket.min && probability < bucket.max) return bucket.label;
  }
  return "Critical";
}

function healthScore(attributes: Attributes): number {
  const raw =
    100 -
    attributes.age_years * 2.6 -
    attributes.power_on_hours / 2600 -
    Math.max(0, attributes.temperature_c - 35) * 1.1 -
    Math.min(attributes.bad_sectors, 400) * 0.11 -
    Math.min(attributes.smart_errors, 5000) * 0.004;
  return round(clamp(raw, 3, 99), 1);
}

function failureProbability(attributes: Attributes, health: number): number {
  const logit =
    -1.8 +
    (72 - health) * 0.085 +
    (attributes.temperature_c - 40) * 0.04 +
    attributes.age_years * 0.08 +
    Math.min(attributes.bad_sectors, 200) * 0.008 +
    Math.min(attributes.smart_errors, 1000) * 0.0012;
  return round(1 / (1 + Math.exp(-logit)), 4);
}

function verificationProbability(attributes: Attributes, health: number): number {
  const probability =
    0.36 +
    health / 250 -
    Math.min(attributes.bad_sectors, 200) * 0.0008 -
    Math.min(attributes.smart_errors, 2000) * 0.00012 -
    Math.max(0, attributes.temperature_c - 45) * 0.008;
  return round(clamp(probability, 0.3, 0.99), 4);
}

function recommendAlgorithm(attributes: Attributes): string {
  if (attributes.compliance_level === "High" && attributes.encryption) return "Crypto Erase";
  if (attributes.device_type === "NVMe SSD") return "NVMe Sanitize";
  if (attributes.compliance_level === "High") return "NIST Purge";
  if (attributes.device_type === "HDD") {
    return attributes.bad_sectors > 24 ? "Overwrite + Bad Sector Remap" : "Overwrite";
  }
  if (attributes.device_type === "SSD") {
    return attributes.bad_sectors > 32 ? "Overwrite + Bad Sector Remap" : "ATA Secure Erase";
  }
  return attributes.bad_sectors > 8 ? "Overwrite + Bad Sector Remap" : "Block Erase";
}

function algorithmConfidence(attributes: Attributes, rng: () => number): number {
  const base =
    0.6 +
    (attributes.compliance_level === "High" ? 0.18 : attributes.compliance_level === "Standard" ? 0.08 : 0) +
    (attributes.encryption ? 0.07 : 0) +
    rng() * 0.08;
  return round(clamp(base, 0.55, 0.98), 4);
}

function wipeTime(attributes: Attributes, algorithm: string): number {
  const factor = ALGORITHM_WIPE_FACTOR[algorithm] ?? 1.5;
  const minutes =
    (attributes.capacity_gb * 1024) / (Math.max(20, attributes.write_speed_mbps) * 60) * factor + 1.5;
  return round(Math.max(1.5, minutes), 1);
}

function lifecycleFor(
  attributes: Attributes,
  verified: boolean,
  failure: number,
  health: number,
  request: Pick<SimulationRequest, "reuse_threshold" | "risk_threshold">,
): Lifecycle {
  if (!verified) return "Quarantine";
  if (failure > request.risk_threshold) return "Recycle";
  if (health >= request.reuse_threshold) return "Reuse";
  return "Refurbish";
}

function makeDevice(
  request: SimulationRequest,
  rng: () => number,
  index: number,
  width: number,
): DeviceRecord | null {
  const deviceType = weightedPick(rng, DEVICE_TYPES, DEMO_CATALOG.fleet_profiles[request.fleet_profile]);
  const complianceLevel = weightedPick(
    rng,
    COMPLIANCE_LEVELS,
    DEMO_CATALOG.compliance_profiles[request.compliance_profile],
  );

  const ageYears = round(clamp(-1.875 * Math.log(rng() * rng()), 0.2, 10), 1);
  const utilization = clamp(0.08 + 0.87 * rng(), 0.08, 0.95);
  const distressed = rng() < 0.18;
  const wear = (ageYears / 10) * TYPE_WEAR_FACTOR[deviceType];

  const powerOnHours = round(
    Math.min(200000, ageYears * 8760 * utilization * (0.75 + 0.45 * rng())),
    0,
  );
  const temperature = round(
    clamp(
      29 + 18 * wear + 4 * utilization + (distressed ? 9 : 0) + gaussian(rng) * 3,
      18,
      78,
    ),
    1,
  );
  const badLambda = Math.max(0.05, wear * wear * 28 + (distressed ? 18 : 0));
  const smartLambda = Math.max(
    0.1,
    wear * wear * 36 * (0.5 + utilization) + (distressed ? 30 : 0),
  );
  const badSectors = Math.min(10000, poisson(rng, badLambda));
  const smartErrors = Math.min(100000, poisson(rng, smartLambda));

  const capacities = DEMO_CATALOG.devices[deviceType].capacities_gb;
  const capacityWeights =
    capacities.length === 5 ? [0.14, 0.24, 0.3, 0.22, 0.1] : capacities.map(() => 1 / capacities.length);
  let capacityRoll = rng();
  let capacityIndex = 0;
  while (capacityIndex < capacities.length - 1 && capacityRoll > capacityWeights[capacityIndex]) {
    capacityRoll -= capacityWeights[capacityIndex];
    capacityIndex += 1;
  }
  const capacityGb = capacities[capacityIndex];

  const [lowSpeed, highSpeed] = DEMO_CATALOG.devices[deviceType].write_speed_mbps;
  const capacityBonus = Math.min(0.25, capacityGb / 20000);
  const writeSpeed = round((lowSpeed + (highSpeed - lowSpeed) * rng()) * (1 + capacityBonus), 1);

  const attributes: Attributes = {
    device_type: deviceType,
    capacity_gb: capacityGb,
    write_speed_mbps: writeSpeed,
    age_years: ageYears,
    power_on_hours: powerOnHours,
    temperature_c: temperature,
    bad_sectors: badSectors,
    smart_errors: smartErrors,
    encryption: rng() < request.encryption_rate,
    compliance_level: complianceLevel,
  };

  const health = healthScore(attributes);
  const failure = failureProbability(attributes, health);
  const algorithm = recommendAlgorithm(attributes);
  const confidence = algorithmConfidence(attributes, rng);
  const wipe = wipeTime(attributes, algorithm);
  const verification = verificationProbability(attributes, health);

  const initialPass = rng() < verification;
  let verified = initialPass;
  let retryUsed = false;
  let retryMinutes = 0;
  if (!initialPass) {
    retryUsed = true;
    retryMinutes = round(wipe * RETRY_FACTOR, 1);
    verified = rng() < Math.min(0.99, verification + RETRY_PASS_BOOST);
  }

  const lifecycle = lifecycleFor(attributes, verified, failure, health, request);
  const capacityTb = round(capacityGb / 1024, 3);
  const catalog = DEMO_CATALOG.devices[deviceType];
  const valueFactor = { Reuse: 1, Refurbish: 0.55, Recycle: 0.08, Quarantine: 0 }[lifecycle];

  return {
    id: `SC-${String(index + 1).padStart(width, "0")}`,
    ...attributes,
    health_score: health,
    failure_probability: failure,
    high_failure_risk: failure >= 0.5,
    risk_bucket: riskBucket(failure),
    recommended_algorithm: algorithm,
    algorithm_confidence: confidence,
    algorithm_grade: DEMO_CATALOG.algorithms[algorithm]?.grade ?? null,
    wipe_time_minutes: wipe,
    verification_pass_probability: verification,
    verification_status: verified ? "Pass" : "Fail",
    retry_used: retryUsed,
    retry_minutes: retryMinutes,
    duration_minutes: round(wipe + retryMinutes + HANDLING_MINUTES, 1),
    lifecycle,
    capacity_tb: capacityTb,
    weight_kg: catalog.weight_kg,
    asset_value_usd: round(capacityTb * catalog.value_per_tb_usd * valueFactor, 2),
    lane: 0,
    start_minute: 0,
    end_minute: 0,
  };
}

function schedule(devices: DeviceRecord[], laneCount: number) {
  const laneEnds = Array.from({ length: laneCount }, () => 0);
  const laneBusy = Array.from({ length: laneCount }, () => 0);
  const laneJobs = Array.from({ length: laneCount }, () => 0);
  const ordered = [...devices].sort((a, b) => b.duration_minutes - a.duration_minutes);

  for (const device of ordered) {
    let lane = 0;
    for (let index = 1; index < laneEnds.length; index += 1) {
      if (laneEnds[index] < laneEnds[lane]) lane = index;
    }
    const start = laneEnds[lane];
    const end = start + device.duration_minutes;
    device.lane = lane + 1;
    device.start_minute = round(start, 1);
    device.end_minute = round(end, 1);
    laneEnds[lane] = end;
    laneBusy[lane] += device.duration_minutes;
    laneJobs[lane] += 1;
  }

  const makespan = Math.max(0, ...laneEnds);
  const lanes = laneEnds.map((_, index) => ({
    lane: index + 1,
    devices: laneJobs[index],
    busy_minutes: round(laneBusy[index], 1),
    utilization: makespan ? round(laneBusy[index] / makespan, 4) : 0,
  }));
  const timeline: TimelineEntry[] = devices
    .map((device) => ({
      lane: device.lane,
      device_id: device.id,
      device_type: device.device_type,
      algorithm: device.recommended_algorithm,
      start_minute: device.start_minute,
      end_minute: device.end_minute,
      duration_minutes: device.duration_minutes,
      lifecycle: device.lifecycle,
      verification: device.verification_status,
    }))
    .sort((a, b) => a.start_minute - b.start_minute || a.lane - b.lane);

  return { lanes, timeline, makespan };
}

function histogram(
  values: number[],
  buckets: { label: string; low: number; high: number }[],
): { bucket: string; count: number }[] {
  return buckets.map((bucket) => ({
    bucket: bucket.label,
    count: values.filter((value) => value >= bucket.low && value < bucket.high).length,
  }));
}

function healthHistogram(values: number[]): { bucket: string; count: number }[] {
  return histogram(
    values,
    Array.from({ length: 10 }, (_, index) => ({
      label: `${index * 10}–${index * 10 + 9}`,
      low: index * 10,
      high: index * 10 + 10,
    })),
  );
}

function wipeHistogram(values: number[]): { bucket: string; count: number }[] {
  if (!values.length) return [];
  const maximum = Math.max(...values);
  const step = Math.max(1, Math.ceil(maximum / 6 / 30) * 30);
  const edges: number[] = [];
  for (let edge = 0; edge <= Math.ceil(maximum / step) * step; edge += step) edges.push(edge);
  if (edges.length < 2) edges.push(Math.max(1, maximum));
  return histogram(
    values,
    edges.slice(0, -1).map((edge, index) => ({
      label: `${Math.round(edge)}–${Math.round(edges[index + 1])}m`,
      low: edge,
      high: edges[index + 1],
    })),
  );
}

export function demoHealth(): HealthStatus {
  const now = new Date().toISOString();
  return {
    status: "ok",
    service: "securecycle-sample",
    version: "1.0.0",
    models_loaded: true,
    model_dir: "Bundled sample dataset",
    load_seconds: 0.02,
    loaded_at: now,
    load_error: null,
    uptime_seconds: 0,
    timestamp: now,
    demo: true,
  };
}

export function demoModels(): ModelStackResponse {
  return {
    model_dir: "Bundled sample dataset (lib/demo-data.ts)",
    loaded_at: new Date().toISOString(),
    load_seconds: 0.02,
    models: [
      {
        id: "health_score_rf",
        name: "Health Score",
        filename: "sample · health_score",
        task: "Regression",
        estimator: "RandomForestRegressor",
        target: "HealthScore (0–100)",
        features: ["AgeYears", "PowerOnHours", "TemperatureC", "BadSectors", "SmartErrors"],
        n_estimators: 300,
        feature_importance: [
          { feature: "BadSectors", importance: 0.27 },
          { feature: "TemperatureC", importance: 0.22 },
          { feature: "AgeYears", importance: 0.19 },
          { feature: "SmartErrors", importance: 0.18 },
          { feature: "PowerOnHours", importance: 0.14 },
        ],
        endpoint: "/api/predict/health",
      },
      {
        id: "failure_risk_rf",
        name: "Failure Risk",
        filename: "sample · failure_risk",
        task: "Classification",
        estimator: "RandomForestClassifier",
        target: "HighFailureRisk",
        features: ["HealthScore", "TemperatureC", "SmartErrors", "BadSectors", "AgeYears"],
        n_estimators: 300,
        classes: [0, 1],
        feature_importance: [
          { feature: "HealthScore", importance: 0.33 },
          { feature: "BadSectors", importance: 0.24 },
          { feature: "SmartErrors", importance: 0.19 },
          { feature: "AgeYears", importance: 0.14 },
          { feature: "TemperatureC", importance: 0.1 },
        ],
        endpoint: "/api/predict/failure",
      },
      {
        id: "algorithm_recommendation_dt",
        name: "Algorithm Recommendation",
        filename: "sample · algorithm_recommendation",
        task: "Classification",
        estimator: "DecisionTreeClassifier",
        target: "RecommendedAlgorithm",
        features: ["DeviceType", "Encryption", "ComplianceLevel", "BadSectors", "HealthScore"],
        max_depth: 12,
        classes: ALGORITHMS,
        feature_importance: [
          { feature: "Encryption", importance: 0.31 },
          { feature: "ComplianceLevel", importance: 0.27 },
          { feature: "DeviceType", importance: 0.24 },
          { feature: "BadSectors", importance: 0.11 },
          { feature: "HealthScore", importance: 0.07 },
        ],
        endpoint: "/api/predict/algorithm",
      },
      {
        id: "wipe_time_linreg",
        name: "Wipe Time",
        filename: "sample · wipe_time",
        task: "Regression",
        estimator: "LinearRegression",
        target: "EstimatedWipeTimeMinutes",
        features: ["CapacityGB", "WriteSpeedMBps"],
        coefficients: [0.42, -0.018],
        intercept: 2.4,
        feature_importance: [],
        endpoint: "/api/predict/wipe-time",
      },
      {
        id: "verification_gbc",
        name: "Verification",
        filename: "sample · verification",
        task: "Classification",
        estimator: "GradientBoostingClassifier",
        target: "VerificationPass",
        features: ["HealthScore", "BadSectors", "SmartErrors", "TemperatureC"],
        n_estimators: 200,
        classes: [0, 1],
        feature_importance: [
          { feature: "HealthScore", importance: 0.38 },
          { feature: "BadSectors", importance: 0.26 },
          { feature: "SmartErrors", importance: 0.21 },
          { feature: "TemperatureC", importance: 0.15 },
        ],
        endpoint: "/api/predict/verification",
      },
    ],
    algorithm_catalog: DEMO_CATALOG.algorithms,
  };
}

export function demoSimulation(request: SimulationRequest): SimulationResult {
  const rng = mulberry32(request.seed);
  const count = Math.max(10, Math.min(5000, Math.round(request.device_count)));
  const lanes = Math.max(1, Math.min(32, Math.round(request.parallel_lanes)));
  const width = Math.max(4, String(count).length);

  const devices: DeviceRecord[] = [];
  for (let index = 0; index < count; index += 1) {
    const device = makeDevice({ ...request, device_count: count, parallel_lanes: lanes }, rng, index, width);
    if (device) devices.push(device);
  }

  const { lanes: laneSummary, timeline, makespan } = schedule(devices, lanes);

  const healthValues = devices.map((device) => device.health_score);
  const riskValues = devices.map((device) => device.failure_probability);
  const wipeValues = devices.map((device) => device.wipe_time_minutes);
  const verifiedCount = devices.filter((device) => device.verification_status === "Pass").length;
  const totalCapacityTb = devices.reduce((sum, device) => sum + device.capacity_tb, 0);
  const totalLabMinutes = devices.reduce((sum, device) => sum + device.duration_minutes, 0);

  const lifecycleCounts: Record<Lifecycle, number> = {
    Reuse: 0,
    Refurbish: 0,
    Recycle: 0,
    Quarantine: 0,
  };
  const riskCounts: Record<string, number> = { Low: 0, Medium: 0, High: 0, Critical: 0 };
  const complianceCounts: Record<ComplianceLevel, number> = { Basic: 0, Standard: 0, High: 0 };
  const algorithmGroups = new Map<string, DeviceRecord[]>();
  const typeGroups = new Map<DeviceType, DeviceRecord[]>();
  const verificationByType = new Map<DeviceType, { pass: number; fail: number }>();

  for (const device of devices) {
    lifecycleCounts[device.lifecycle] += 1;
    riskCounts[device.risk_bucket] = (riskCounts[device.risk_bucket] ?? 0) + 1;
    complianceCounts[device.compliance_level] += 1;
    const algorithmGroup = algorithmGroups.get(device.recommended_algorithm) ?? [];
    algorithmGroup.push(device);
    algorithmGroups.set(device.recommended_algorithm, algorithmGroup);
    const typeGroup = typeGroups.get(device.device_type) ?? [];
    typeGroup.push(device);
    typeGroups.set(device.device_type, typeGroup);
    const verification = verificationByType.get(device.device_type) ?? { pass: 0, fail: 0 };
    verification[device.verification_status === "Pass" ? "pass" : "fail"] += 1;
    verificationByType.set(device.device_type, verification);
  }

  const typeStats: DeviceTypeStat[] = DEVICE_TYPES.map((deviceType) => {
    const subset = typeGroups.get(deviceType) ?? [];
    const catalog = DEMO_CATALOG.devices[deviceType];
    return {
      device_type: deviceType,
      label: catalog.label,
      accent: catalog.accent,
      count: subset.length,
      share: count ? round(subset.length / count, 4) : 0,
      avg_health: round(mean(subset.map((device) => device.health_score)), 1),
      pass_rate: subset.length
        ? round(subset.filter((device) => device.verification_status === "Pass").length / subset.length, 4)
        : 0,
      capacity_tb: round(subset.reduce((sum, device) => sum + device.capacity_tb, 0), 2),
    };
  });

  const algorithmStats: AlgorithmStat[] = [...algorithmGroups.entries()]
    .sort((a, b) => b[1].length - a[1].length)
    .map(([algorithm, subset]) => {
      const meta = DEMO_CATALOG.algorithms[algorithm];
      return {
        algorithm,
        count: subset.length,
        share: count ? round(subset.length / count, 4) : 0,
        grade: meta?.grade ?? null,
        accent: meta?.accent ?? "#858585",
        standard: meta?.standard ?? "",
        avg_wipe_minutes: round(mean(subset.map((device) => device.wipe_time_minutes)), 1),
      };
    });

  const distribution: SimulationDistribution = {
    device_types: typeStats,
    algorithms: algorithmStats,
    risk: DEMO_CATALOG.risk_buckets.map((bucket) => ({
      bucket: bucket.label,
      count: riskCounts[bucket.label] ?? 0,
      share: count ? round((riskCounts[bucket.label] ?? 0) / count, 4) : 0,
    })),
    lifecycle: (["Reuse", "Refurbish", "Recycle", "Quarantine"] as Lifecycle[]).map((lifecycle) => ({
      lifecycle,
      count: lifecycleCounts[lifecycle],
      share: count ? round(lifecycleCounts[lifecycle] / count, 4) : 0,
    })),
    compliance: COMPLIANCE_LEVELS.map((level) => ({ level, count: complianceCounts[level] })),
    verification_by_type: DEVICE_TYPES.map((deviceType) => ({
      device_type: deviceType,
      label: DEMO_CATALOG.devices[deviceType].label,
      pass: verificationByType.get(deviceType)?.pass ?? 0,
      fail: verificationByType.get(deviceType)?.fail ?? 0,
    })),
    health_histogram: healthHistogram(healthValues),
    wipe_time_histogram: wipeHistogram(wipeValues),
  };

  const limit = Math.max(0, Math.min(request.device_limit, count));
  const returnedDevices = [...devices].sort((a, b) => a.id.localeCompare(b.id)).slice(0, limit);
  const runSuffix = (request.seed % 0xffffff).toString(16).toUpperCase().padStart(6, "0");

  return {
    run_id: `RUN-${runSuffix}-${count}`,
    generated_at: new Date().toISOString(),
    seed: request.seed,
    config: {
      ...request,
      device_count: count,
      parallel_lanes: lanes,
      device_limit: limit,
    },
    summary: {
      device_count: count,
      total_capacity_tb: round(totalCapacityTb, 2),
      sanitized_capacity_tb: round(devices.filter((device) => device.verification_status === "Pass").reduce((sum, device) => sum + device.capacity_gb / 1024, 0), 2),
      verified_count: verifiedCount,
      failed_count: count - verifiedCount,
      verification_pass_rate: count ? round(verifiedCount / count, 4) : 0,
      reuse_count: lifecycleCounts.Reuse,
      refurbish_count: lifecycleCounts.Refurbish,
      recycle_count: lifecycleCounts.Recycle,
      quarantine_count: lifecycleCounts.Quarantine,
      reuse_rate: count ? round(lifecycleCounts.Reuse / count, 4) : 0,
      avg_health_score: round(mean(healthValues), 1),
      avg_failure_probability: round(mean(riskValues), 4),
      high_risk_count: devices.filter((device) => device.high_failure_risk).length,
      critical_risk_count: riskCounts.Critical ?? 0,
      avg_wipe_time_minutes: round(mean(wipeValues), 1),
      total_wipe_minutes: round(wipeValues.reduce((sum, value) => sum + value, 0), 1),
      total_lab_minutes: round(totalLabMinutes, 1),
      total_lab_hours: round(totalLabMinutes / 60, 1),
      makespan_minutes: round(makespan, 1),
      makespan_hours: round(makespan / 60, 1),
      throughput_devices_per_hour: makespan ? round(count / (makespan / 60), 1) : 0,
      parallel_lanes: lanes,
      lane_utilization: laneSummary.length ? round(mean(laneSummary.map((lane) => lane.utilization)), 4) : 0,
      asset_value_recovered_usd: round(devices.reduce((sum, device) => sum + device.asset_value_usd, 0), 2),
      ewaste_diverted_kg: round(
        devices
          .filter((device) => device.lifecycle !== "Quarantine")
          .reduce((sum, device) => sum + device.weight_kg, 0),
        2,
      ),
      encrypted_share: count
        ? round(devices.filter((device) => device.encryption).length / count, 4)
        : 0,
    },
    distribution,
    lanes: laneSummary,
    timeline,
    devices: returnedDevices,
    devices_truncated: returnedDevices.length < count,
    assumptions: DEMO_CATALOG.operational_assumptions,
    compute_seconds: 0.12,
  };
}

function alternativesFor(recommended: string, confidence: number) {
  const others = ALGORITHMS.filter((algorithm) => algorithm !== recommended);
  const remainder = (1 - confidence) / Math.max(1, others.length);
  return [
    { algorithm: recommended, probability: round(confidence, 4) },
    ...others.map((algorithm) => ({ algorithm, probability: round(remainder, 4) })),
  ]
    .map((entry) => ({
      ...entry,
      grade: DEMO_CATALOG.algorithms[entry.algorithm]?.grade ?? null,
    }))
    .sort((a, b) => b.probability - a.probability);
}

export function demoPrediction(request: DevicePredictionRequest): DevicePrediction {
  const attributes: Attributes = {
    device_type: request.device_type,
    capacity_gb: request.capacity_gb,
    write_speed_mbps: request.write_speed_mbps,
    age_years: request.age_years,
    power_on_hours: request.power_on_hours,
    temperature_c: request.temperature_c,
    bad_sectors: request.bad_sectors,
    smart_errors: request.smart_errors,
    encryption: request.encryption,
    compliance_level: request.compliance_level,
  };

  const health = healthScore(attributes);
  const failure = failureProbability(attributes, health);
  const algorithm = recommendAlgorithm(attributes);
  const verification = verificationProbability(attributes, health);
  const wipe = wipeTime(attributes, algorithm);
  const predictedVerification = verification >= 0.5 ? "Pass" : "Fail";
  const lifecycle = lifecycleFor(attributes, predictedVerification === "Pass", failure, health, request);
  const confidence = round(
    clamp(
      0.62 +
        (request.compliance_level === "High" ? 0.18 : request.compliance_level === "Standard" ? 0.08 : 0) +
        (request.encryption ? 0.07 : 0),
      0.55,
      0.98,
    ),
    4,
  );

  const reasons: string[] = [];
  if (lifecycle === "Quarantine") {
    reasons.push("The estimated verification pass probability is below 50%, so the asset is quarantined.");
  } else if (lifecycle === "Recycle") {
    reasons.push(
      `Failure risk ${round(failure * 100, 1)}% is above the ${round(request.risk_threshold * 100, 0)}% reuse ceiling.`,
    );
  } else if (lifecycle === "Refurbish") {
    reasons.push(
      `Health ${health} is below the reuse threshold of ${request.reuse_threshold}, so the asset is refurbished.`,
    );
  } else {
    reasons.push(
      `Health ${health} meets the reuse threshold of ${request.reuse_threshold} and failure risk is under the ceiling.`,
    );
  }
  reasons.push(`Verification pass probability is ${round(verification * 100, 1)}%.`);
  reasons.push(`Model 3 recommends ${algorithm} (grade ${DEMO_CATALOG.algorithms[algorithm]?.grade ?? "—"}).`);

  return {
    device: {
      device_type: request.device_type,
      capacity_gb: request.capacity_gb,
      write_speed_mbps: request.write_speed_mbps,
      age_years: request.age_years,
      power_on_hours: request.power_on_hours,
      temperature_c: request.temperature_c,
      bad_sectors: request.bad_sectors,
      smart_errors: request.smart_errors,
      encryption: request.encryption,
      compliance_level: request.compliance_level,
    },
    predictions: {
      health_score: health,
      failure_probability: failure,
      high_failure_risk: failure >= 0.5,
      risk_bucket: riskBucket(failure),
      recommended_algorithm: algorithm,
      algorithm_confidence: confidence,
      algorithm_alternatives: alternativesFor(algorithm, confidence),
      wipe_time_minutes: wipe,
      verification_pass_probability: verification,
      verification_fail_probability: round(1 - verification, 4),
      predicted_verification: predictedVerification,
    },
    decision: {
      lifecycle,
      reasons,
      reuse_threshold: request.reuse_threshold,
      risk_threshold: request.risk_threshold,
    },
    thresholds: {
      reuse_health: request.reuse_threshold,
      max_reuse_risk: request.risk_threshold,
    },
    model_stack: [
      "Health Score · Random Forest",
      "Failure Risk · Random Forest",
      "Algorithm Recommendation · Decision Tree",
      "Wipe Time · Linear Regression",
      "Verification · Gradient Boosting",
    ],
  };
}
