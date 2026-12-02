"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  Gauge,
  HardDrive,
  KeyRound,
  LockKeyhole,
  Recycle,
  ShieldCheck,
  Sparkles,
  Thermometer,
  Wrench,
  XCircle,
} from "lucide-react";
import {
  DEFAULT_DEVICE,
  downloadReport,
  SAMPLE_MODE,
  predictDevice,
  type CatalogResponse,
  type ComplianceLevel,
  type DevicePrediction,
  type DevicePredictionRequest,
  type DeviceType,
  type Lifecycle,
} from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatMinutes, formatNumber, formatPercent } from "@/lib/format";
import { RadialGauge, BarList } from "@/components/charts";
import {
  Badge,
  NumberField,
  Panel,
  Segmented,
  SliderField,
  Spinner,
} from "@/components/ui";

const DEVICE_TYPES: DeviceType[] = ["HDD", "SSD", "NVMe SSD", "USB Drive"];
const COMPLIANCE_LEVELS: ComplianceLevel[] = ["Basic", "Standard", "High"];

const lifecycles: Record<
  Lifecycle,
  { accent: string; text: string; bg: string; border: string; icon: typeof Recycle; blurb: string }
> = {
  Reuse: {
    accent: "#89d185",
    text: "text-[#89d185]",
    bg: "bg-[#89d185]/10",
    border: "border-[#89d185]/40",
    icon: Recycle,
    blurb: "Verified and healthy enough to return to service.",
  },
  Refurbish: {
    accent: "#75beff",
    text: "text-[#75beff]",
    bg: "bg-[#75beff]/10",
    border: "border-[#75beff]/40",
    icon: Wrench,
    blurb: "Sanitized and verified; refurbish before remarketing.",
  },
  Recycle: {
    accent: "#d7ba7d",
    text: "text-[#d7ba7d]",
    bg: "bg-[#d7ba7d]/10",
    border: "border-[#d7ba7d]/40",
    icon: Recycle,
    blurb: "Sanitized but risk is too high for reuse; recover materials.",
  },
  Quarantine: {
    accent: "#f48771",
    text: "text-[#f48771]",
    bg: "bg-[#f48771]/10",
    border: "border-[#f48771]/40",
    icon: AlertTriangle,
    blurb: "Predicted verification failure; isolate for assessment.",
  },
};

const presets: { name: string; description: string; values: DevicePredictionRequest }[] = [
  {
    name: "Healthy NVMe",
    description: "3-year-old enterprise flash, encrypted, high compliance",
    values: DEFAULT_DEVICE,
  },
  {
    name: "Aging HDD",
    description: "8-year-old spinning disk with rising bad sectors",
    values: {
      device_type: "HDD",
      capacity_gb: 2000,
      write_speed_mbps: 120,
      age_years: 8.4,
      power_on_hours: 52000,
      temperature_c: 52,
      bad_sectors: 64,
      smart_errors: 140,
      encryption: false,
      compliance_level: "Standard",
      reuse_threshold: 75,
      risk_threshold: 0.55,
    },
  },
  {
    name: "Failing SSD",
    description: "Worn SATA flash with high temperature and SMART errors",
    values: {
      device_type: "SSD",
      capacity_gb: 512,
      write_speed_mbps: 380,
      age_years: 6.8,
      power_on_hours: 42000,
      temperature_c: 58,
      bad_sectors: 120,
      smart_errors: 210,
      encryption: false,
      compliance_level: "High",
      reuse_threshold: 75,
      risk_threshold: 0.55,
    },
  },
  {
    name: "Removable USB",
    description: "Small encrypted USB drive with basic compliance",
    values: {
      device_type: "USB Drive",
      capacity_gb: 64,
      write_speed_mbps: 45,
      age_years: 2.2,
      power_on_hours: 4000,
      temperature_c: 36,
      bad_sectors: 0,
      smart_errors: 3,
      encryption: true,
      compliance_level: "Basic",
      reuse_threshold: 75,
      risk_threshold: 0.55,
    },
  },
];

export function DeviceInspector({ catalog }: { catalog: CatalogResponse | null }) {
  const [form, setForm] = useState<DevicePredictionRequest>(DEFAULT_DEVICE);
  const [activePreset, setActivePreset] = useState("Healthy NVMe");
  const [result, setResult] = useState<DevicePrediction | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const exportPdf = async () => {
    if (!result) return;
    setExporting(true);
    setError(null);
    try {
      await downloadReport("device", { ...result.device, reuse_threshold: result.decision.reuse_threshold, risk_threshold: result.decision.risk_threshold });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "PDF export failed.");
    } finally { setExporting(false); }
  };

  const update = <K extends keyof DevicePredictionRequest>(
    key: K,
    value: DevicePredictionRequest[K],
  ) => {
    setForm((current) => ({ ...current, [key]: value }));
    setActivePreset("");
  };

  const run = useCallback(async (payload: DevicePredictionRequest) => {
    setLoading(true);
    setError(null);
    try {
      const next = await predictDevice(payload);
      setResult(next);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Prediction failed.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Fetch the default device once on mount. This is intentional
    // synchronization with the external inference API.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void run(form);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const deviceMeta = catalog?.devices?.[form.device_type];
  const capacities = deviceMeta?.capacities_gb ?? [256, 512, 1024, 2048, 4096];

  const changeType = (deviceType: DeviceType) => {
    const meta = catalog?.devices?.[deviceType];
    const capacity = meta?.capacities_gb[Math.floor(meta.capacities_gb.length / 2)] ?? form.capacity_gb;
    const speed = meta ? Math.round((meta.write_speed_mbps[0] + meta.write_speed_mbps[1]) / 2) : form.write_speed_mbps;
    setForm((current) => ({
      ...current,
      device_type: deviceType,
      capacity_gb: capacity,
      write_speed_mbps: speed,
    }));
    setActivePreset("");
  };

  const applyPreset = (preset: (typeof presets)[number]) => {
    setActivePreset(preset.name);
    setForm(preset.values);
    void run(preset.values);
  };

  const lifecycle = result ? lifecycles[result.decision.lifecycle] : null;
  const LifecycleIcon = lifecycle?.icon ?? Recycle;

  const riskColor =
    (result?.predictions.failure_probability ?? 0) >= 0.6
      ? "#f48771"
      : (result?.predictions.failure_probability ?? 0) >= 0.4
        ? "#ce9178"
        : "#89d185";
  const verificationColor =
    (result?.predictions.verification_pass_probability ?? 0) >= 0.8
      ? "#89d185"
      : (result?.predictions.verification_pass_probability ?? 0) >= 0.55
        ? "#75beff"
        : "#f48771";

  const alternatives = useMemo(
    () => (result?.predictions.algorithm_alternatives ?? []).slice(0, 4),
    [result],
  );

  const certificate = useMemo(() => {
    if (!result) return null;
    const fingerprint = JSON.stringify({
      device: result.device,
      predictions: result.predictions,
      lifecycle: result.decision.lifecycle,
    });
    let hash = 2166136261;
    for (let index = 0; index < fingerprint.length; index += 1) {
      hash ^= fingerprint.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    const certified =
      result.predictions.predicted_verification === "Pass" &&
      result.decision.lifecycle !== "Quarantine";
    const status = !certified
      ? "Quarantined"
      : result.decision.lifecycle === "Recycle"
        ? "Sanitized · material recovery"
        : result.decision.lifecycle === "Refurbish"
          ? "Certified for refurbishment"
          : `Certified for ${result.decision.lifecycle.toLowerCase()}`;
    const deviceLabel =
      catalog?.devices?.[result.device.device_type]?.label ?? result.device.device_type;
    const standard =
      catalog?.algorithms?.[result.predictions.recommended_algorithm]?.standard ??
      "NIST SP 800-88 Rev. 1";
    const fields: [string, string][] = [
      ["Asset class", deviceLabel],
      ["Capacity", `${formatNumber(result.device.capacity_gb)} GB`],
      ["Compliance", result.device.compliance_level],
      ["Encryption", result.device.encryption ? "Self-encrypting" : "Unencrypted"],
      ["Method", result.predictions.recommended_algorithm],
      ["Method grade", `Grade ${result.predictions.algorithm_alternatives[0]?.grade ?? "—"}`],
      [
        "Verification",
        `${result.predictions.predicted_verification} · ${formatPercent(result.predictions.verification_pass_probability, 1)}`,
      ],
      ["Lifecycle", result.decision.lifecycle],
    ];
    return {
      id: `SC-${(hash >>> 0).toString(16).toUpperCase().padStart(8, "0")}`,
      issuedAt: new Date(),
      certified,
      status,
      standard,
      fields,
    };
  }, [result, catalog]);

  return (
    <div className="grid gap-5 xl:grid-cols-[380px_minmax(0,1fr)]">
      <div className="space-y-5">
        <Panel
          title="Device Profile"
          subtitle="Feed a physical asset through all five models"
          icon={<HardDrive size={15} />}
          bodyClassName="space-y-5"
        >
          <div>
            <span className="mb-2 block text-[11px] font-medium text-[#9d9d9d]">Device class</span>
            <Segmented
              options={DEVICE_TYPES.map((type) => ({ value: type, label: type === "NVMe SSD" ? "NVMe" : type }))}
              value={form.device_type}
              onChange={changeType}
              columns={4}
            />
          </div>

          <div>
            <span className="mb-2 block text-[11px] font-medium text-[#9d9d9d]">Compliance regime</span>
            <Segmented
              options={COMPLIANCE_LEVELS.map((level) => ({ value: level, label: level }))}
              value={form.compliance_level}
              onChange={(level) => update("compliance_level", level)}
              columns={3}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1.5 block text-[11px] font-medium text-[#9d9d9d]">Capacity</span>
              <select
                value={form.capacity_gb}
                onChange={(event) => update("capacity_gb", Number(event.target.value))}
                className="h-10 w-full rounded-lg border border-[#3c3c3c] bg-[#1e1e1e] px-3 font-mono text-sm text-[#cccccc] outline-none transition focus:border-[#3794ff]"
              >
                {capacities.map((capacity) => (
                  <option key={capacity} value={capacity} className="bg-[#1e1e1e]">
                    {capacity >= 1000 ? `${capacity / 1000} TB` : `${capacity} GB`}
                  </option>
                ))}
              </select>
            </label>
            <NumberField
              label="Write speed"
              value={form.write_speed_mbps}
              min={10}
              max={20000}
              step={10}
              suffix="MB/s"
              onChange={(value) => update("write_speed_mbps", value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <NumberField
              label="Age"
              value={form.age_years}
              min={0}
              max={20}
              step={0.1}
              suffix="yrs"
              onChange={(value) => update("age_years", value)}
            />
            <NumberField
              label="Power-on"
              value={form.power_on_hours}
              min={0}
              max={200000}
              step={100}
              suffix="hrs"
              onChange={(value) => update("power_on_hours", value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <NumberField
              label="Temperature"
              value={form.temperature_c}
              min={0}
              max={100}
              step={0.5}
              suffix="°C"
              onChange={(value) => update("temperature_c", value)}
            />
            <NumberField
              label="Bad sectors"
              value={form.bad_sectors}
              min={0}
              max={10000}
              step={1}
              onChange={(value) => update("bad_sectors", value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <NumberField
              label="SMART errors"
              value={form.smart_errors}
              min={0}
              max={100000}
              step={1}
              onChange={(value) => update("smart_errors", value)}
            />
            <div>
              <span className="mb-1.5 block text-[11px] font-medium text-[#9d9d9d]">Encryption</span>
              <button
                type="button"
                onClick={() => update("encryption", !form.encryption)}
                className={cn(
                  "flex h-10 w-full items-center justify-between rounded-lg border px-3 text-xs font-medium transition",
                  form.encryption
                    ? "border-[#3794ff]/50 bg-[#3794ff]/10 text-[#75beff]"
                    : "border-[#3c3c3c] bg-[#1e1e1e] text-[#858585] hover:text-[#c8c8c8]",
                )}
              >
                <span className="flex items-center gap-2">
                  <LockKeyhole size={13} />
                  {form.encryption ? "Encrypted" : "Unencrypted"}
                </span>
                <span
                  className={cn(
                    "relative h-4 w-7 rounded-full transition",
                    form.encryption ? "bg-[#3794ff]" : "bg-[#3c3c3c]",
                  )}
                >
                  <span
                    className={cn(
                      "absolute top-0.5 h-3 w-3 rounded-full bg-[#e0e0e0] transition-all",
                      form.encryption ? "left-3.5" : "left-0.5",
                    )}
                  />
                </span>
              </button>
            </div>
          </div>

          <div className="space-y-4 rounded-md border border-[#333333] bg-[#1e1e1e] p-3.5">
            <SliderField
              label="Reuse health threshold"
              value={form.reuse_threshold}
              display={`${form.reuse_threshold}`}
              min={40}
              max={95}
              step={1}
              onChange={(value) => update("reuse_threshold", value)}
            />
            <SliderField
              label="Risk ceiling"
              value={form.risk_threshold}
              display={formatPercent(form.risk_threshold)}
              min={0.1}
              max={0.95}
              step={0.05}
              onChange={(value) => update("risk_threshold", value)}
            />
          </div>

          <button
            type="button"
            onClick={() => void run(form)}
            disabled={loading}
            className="group flex h-11 w-full items-center justify-center gap-2 rounded-md bg-[#0e639c] text-sm font-semibold text-white transition-colors hover:bg-[#1177bb] disabled:cursor-wait disabled:opacity-70"
          >
            {loading ? <Spinner /> : <Sparkles size={16} />}
            {loading ? "Running inference…" : "Run all 5 models"}
            {!loading ? <ArrowRight size={15} className="transition group-hover:translate-x-0.5" /> : null}
          </button>
        </Panel>

        <Panel title="Presets" subtitle="Load a real-world device archetype" icon={<Database size={15} />}>
          <div className="grid gap-2">
            {presets.map((preset) => (
              <button
                key={preset.name}
                type="button"
                onClick={() => applyPreset(preset)}
                className={cn(
                  "group rounded-md border px-3.5 py-2.5 text-left transition",
                  activePreset === preset.name
                    ? "border-[#3794ff]/50 bg-[#3794ff]/10"
                    : "border-[#333333] bg-[#252526] hover:border-[#4a4a4a] hover:bg-[#2d2d2d]",
                )}
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-[#cccccc]">{preset.name}</span>
                  <ArrowRight
                    size={12}
                    className="text-[#6e6e6e] transition group-hover:translate-x-0.5 group-hover:text-[#75beff]"
                  />
                </div>
                <p className="mt-0.5 text-[10px] leading-relaxed text-[#858585]">{preset.description}</p>
              </button>
            ))}
          </div>
        </Panel>
      </div>

      <div className="min-w-0 space-y-5">
        {error ? (
          <div className="flex items-start gap-3 rounded-lg border border-[#f48771]/30 bg-[#f48771]/10 p-4 text-sm text-[#f48771]">
            <AlertTriangle size={18} className="mt-0.5 shrink-0" />
            <div>
              <p className="font-medium">Inference request failed</p>
              <p className="mt-1 text-xs leading-relaxed text-[#f48771]/80">{error}</p>
            </div>
          </div>
        ) : null}

        {result && lifecycle ? (
          <>
            <div
              className={cn(
                "relative overflow-hidden rounded-lg border p-5",
                lifecycle.border,
                lifecycle.bg,
              )}
            >
              <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-4">
                  <div
                    className="grid h-14 w-14 shrink-0 place-items-center rounded-lg border"
                    style={{
                      borderColor: `${lifecycle.accent}44`,
                      backgroundColor: `${lifecycle.accent}14`,
                      color: lifecycle.accent,
                    }}
                  >
                    <LifecycleIcon size={26} />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#9d9d9d]">
                        Lifecycle decision
                      </span>
                      <Badge tone={result.decision.lifecycle === "Reuse" ? "green" : result.decision.lifecycle === "Refurbish" ? "cyan" : result.decision.lifecycle === "Recycle" ? "amber" : "rose"}>
                        {result.decision.lifecycle}
                      </Badge>
                    </div>
                    <h2 className={cn("mt-1.5 text-3xl font-semibold tracking-tight", lifecycle.text)}>
                      {result.decision.lifecycle}
                    </h2>
                    <p className="mt-1 max-w-xl text-xs leading-relaxed text-[#9d9d9d]">{lifecycle.blurb}</p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4 sm:text-right">
                  <div>
                    <div className="text-[9px] font-semibold uppercase tracking-[0.16em] text-[#858585]">Health</div>
                    <div className="font-mono text-lg text-[#e0e0e0]">{result.predictions.health_score.toFixed(0)}</div>
                  </div>
                  <div>
                    <div className="text-[9px] font-semibold uppercase tracking-[0.16em] text-[#858585]">Risk</div>
                    <div className="font-mono text-lg" style={{ color: riskColor }}>
                      {formatPercent(result.predictions.failure_probability, 1)}
                    </div>
                  </div>
                </div>
              </div>
              <div className="relative mt-4 flex flex-wrap gap-x-6 gap-y-2 border-t border-[#333333] pt-3 text-[11px] text-[#9d9d9d]">
                {result.decision.reasons.map((reason) => (
                  <span key={reason} className="flex items-start gap-1.5">
                    <CheckCircle2 size={12} className="mt-0.5 shrink-0 text-[#858585]" />
                    {reason}
                  </span>
                ))}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <Panel title="Health Score" icon={<Activity size={15} />} bodyClassName="flex flex-col items-center gap-2 pt-4">
                <RadialGauge
                  value={result.predictions.health_score}
                  label={`${result.predictions.health_score.toFixed(1)}`}
                  sublabel="out of 100"
                  color={result.predictions.health_score >= 75 ? "#89d185" : result.predictions.health_score >= 50 ? "#d7ba7d" : "#f48771"}
                  size={150}
                />
                <p className="text-center text-[10px] leading-relaxed text-[#858585]">
                  Predicted from age, power-on hours, temperature, bad sectors and SMART errors.
                </p>
              </Panel>

              <Panel title="Failure Risk" icon={<AlertTriangle size={15} />} bodyClassName="flex flex-col items-center gap-2 pt-4">
                <RadialGauge
                  value={result.predictions.failure_probability * 100}
                  label={formatPercent(result.predictions.failure_probability, 1)}
                  sublabel="failure probability"
                  color={riskColor}
                  size={150}
                />
                <p className="text-center text-[10px] leading-relaxed text-[#858585]">
                  Risk bucket: <span className="font-semibold text-[#c8c8c8]">{result.predictions.risk_bucket}</span>
                  {" · "}
                  {result.predictions.high_failure_risk ? "above" : "below"} 50% alert line.
                </p>
              </Panel>

              <Panel title="Verification" icon={<ShieldCheck size={15} />} bodyClassName="flex flex-col items-center gap-2 pt-4">
                <RadialGauge
                  value={result.predictions.verification_pass_probability * 100}
                  label={formatPercent(result.predictions.verification_pass_probability, 1)}
                  sublabel="pass probability"
                  color={verificationColor}
                  size={150}
                />
                <p className="text-center text-[10px] leading-relaxed text-[#858585]">
                  Predicted status:{" "}
                  <span className={result.predictions.predicted_verification === "Pass" ? "text-[#89d185]" : "text-[#f48771]"}>
                    {result.predictions.predicted_verification}
                  </span>
                </p>
              </Panel>

              <Panel title="Sanitization Algorithm" icon={<Cpu size={15} />} className="sm:col-span-2 xl:col-span-1">
                <div className="mb-4">
                  <div className="flex items-center gap-2">
                    <KeyRound size={14} className="text-[#c586c0]" />
                    <span className="text-sm font-semibold text-[#e0e0e0]">{result.predictions.recommended_algorithm}</span>
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-[10px] text-[#858585]">
                    <span className="font-mono text-[#c586c0]">{formatPercent(result.predictions.algorithm_confidence, 1)} confidence</span>
                    <span>·</span>
                    <span>Grade {result.predictions.algorithm_alternatives[0]?.grade ?? "—"}</span>
                  </div>
                </div>
                <BarList
                  data={alternatives.map((alternative) => ({
                    label: alternative.algorithm,
                    value: alternative.probability * 100,
                    accent: alternative.algorithm === result.predictions.recommended_algorithm ? "#b180d7" : "#3c3c3c",
                    meta: "%",
                  }))}
                  valueLabel=""
                />
              </Panel>

              <Panel title="Wipe Time" icon={<Clock size={15} />} className="sm:col-span-2 xl:col-span-2">
                <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-4xl font-semibold tracking-tight text-[#e0e0e0]">
                        {formatNumber(result.predictions.wipe_time_minutes, 1)}
                      </span>
                      <span className="text-sm text-[#858585]">minutes</span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#858585]">
                      ≈ {formatMinutes(result.predictions.wipe_time_minutes)} at {formatNumber(form.capacity_gb)} GB /{" "}
                      {formatNumber(form.write_speed_mbps)} MB/s
                    </p>
                  </div>
                  <div className="grid grid-cols-3 gap-4 text-center">
                    <div>
                      <div className="text-[9px] uppercase tracking-wider text-[#6e6e6e]">Algorithm</div>
                      <div className="mt-1 text-xs font-medium text-[#c8c8c8]">{result.predictions.recommended_algorithm.split(" ")[0]}</div>
                    </div>
                    <div>
                      <div className="text-[9px] uppercase tracking-wider text-[#6e6e6e]">Capacity</div>
                      <div className="mt-1 font-mono text-xs text-[#c8c8c8]">{(form.capacity_gb / 1000).toFixed(2)} TB</div>
                    </div>
                    <div>
                      <div className="text-[9px] uppercase tracking-wider text-[#6e6e6e]">Encryption</div>
                      <div className="mt-1 text-xs font-medium text-[#c8c8c8]">{form.encryption ? "Yes" : "No"}</div>
                    </div>
                  </div>
                </div>
                <div className="mt-5 grid grid-cols-5 gap-1.5">
                  {["Intake", "Analyze", "Sanitize", "Verify", "Release"].map((stage, index) => (
                    <div key={stage} className="rounded-lg border border-[#333333] bg-[#1e1e1e] px-1 py-2 text-center">
                      <div className={cn("mx-auto mb-1.5 h-1 w-1 rounded-full", index < 4 ? "bg-[#3794ff]" : "bg-[#89d185]")} />
                      <span className="text-[9px] font-medium text-[#858585]">{stage}</span>
                    </div>
                  ))}
                </div>
              </Panel>
            </div>

            <Panel title="Model Stack" subtitle="Five-model inference pipeline" icon={<Database size={15} />}>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  ["Health", "Random Forest Regressor", "0–100 score"],
                  ["Failure", "Random Forest Classifier", "scaled · 150 trees"],
                  ["Algorithm", "Decision Tree Classifier", "one-hot features"],
                  ["Wipe time", "Linear Regression", "capacity + write speed"],
                  ["Verification", "Gradient Boosting", "150 estimators"],
                ].map(([name, estimator, meta]) => (
                  <div key={name} className="rounded-md border border-[#333333] bg-[#252526] p-3">
                    <div className="flex items-center gap-2 text-[11px] font-semibold text-[#cccccc]">
                      <Gauge size={12} className="text-[#75beff]" /> {name}
                    </div>
                    <div className="mt-1 text-[10px] text-[#858585]">{estimator}</div>
                    <div className="mt-0.5 font-mono text-[9px] text-[#6e6e6e]">{meta}</div>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-[10px] leading-relaxed text-[#6e6e6e]">
                The inspector evaluates the full device profile through the five-model pipeline and applies the lifecycle
                policy to the predicted health, risk and verification outputs.
              </p>
            </Panel>

            {certificate ? (
              <Panel
                title="Certificate of Sanitization"
                subtitle="Demo compliance record generated from this device profile"
                icon={<ShieldCheck size={15} />}
                action={<div className="flex items-center gap-3"><Badge tone={certificate.certified ? "green" : "rose"}>{certificate.status}</Badge><button type="button" onClick={() => void exportPdf()} disabled={exporting || loading || SAMPLE_MODE} className="rounded border border-[#3c3c3c] px-3 py-1 text-xs text-[#75beff] disabled:opacity-40">{exporting ? "Exporting…" : "Download device PDF"}</button></div>}
              >
                <div className="relative overflow-hidden rounded-md border border-[#3c3c3c] bg-[#1e1e1e] p-5 sm:p-6">
                  <div className="relative flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 text-[9px] font-semibold uppercase tracking-[0.24em] text-[#858585]">
                        <ShieldCheck size={12} /> SecureCycle AI
                      </div>
                      <h3 className="mt-2 text-xl font-semibold tracking-tight text-[#e0e0e0]">
                        Certificate of Sanitization
                      </h3>
                      <p className="mt-1 text-[9px] uppercase tracking-[0.18em] text-[#858585]">
                        Demo record · {certificate.standard}
                      </p>
                    </div>
                    <div
                      className={cn(
                        "grid h-16 w-16 shrink-0 place-items-center rounded-full border text-center",
                        certificate.certified
                          ? "border-[#89d185]/60 bg-[#89d185]/10 text-[#89d185]"
                          : "border-[#f48771]/60 bg-[#f48771]/10 text-[#f48771]",
                      )}
                    >
                      <div>
                        {certificate.certified ? (
                          <CheckCircle2 size={18} className="mx-auto" />
                        ) : (
                          <XCircle size={18} className="mx-auto" />
                        )}
                        <div className="mt-0.5 text-[7px] font-bold uppercase tracking-[0.12em]">
                          {certificate.certified ? "Verified" : "Quarantine"}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="relative mt-5 grid gap-x-6 gap-y-3 border-t border-[#3c3c3c] pt-4 sm:grid-cols-2 lg:grid-cols-4">
                    {certificate.fields.map(([label, value]) => (
                      <div key={label}>
                        <div className="text-[8px] font-semibold uppercase tracking-[0.16em] text-[#6e6e6e]">
                          {label}
                        </div>
                        <div className="mt-1 truncate text-[11px] font-medium text-[#c8c8c8]">{value}</div>
                      </div>
                    ))}
                  </div>

                  <p className="relative mt-4 border-t border-[#3c3c3c] pt-3 text-[10px] leading-relaxed text-[#858585]">
                    {certificate.certified
                      ? "This demo record documents the sanitization method and estimated verification outcome for the asset profile above. It is generated from the SecureCycle sample model stack and is not a physical audit."
                      : "Verification is predicted to fail for this asset profile. The record is retained for quarantine and escalation and is not a certification of sanitization."}
                  </p>

                  <div className="relative mt-4 flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold tracking-wide text-[#c8c8c8]">SecureCycle AI</div>
                      <div className="text-[8px] uppercase tracking-[0.16em] text-[#6e6e6e]">
                        Authorized sanitization engine
                      </div>
                    </div>
                    <div className="text-right text-[9px] text-[#6e6e6e]">
                      <div className="font-mono text-[#9d9d9d]">{certificate.id}</div>
                      <div>
                        {certificate.issuedAt.toLocaleString("en-US", {
                          year: "numeric",
                          month: "short",
                          day: "2-digit",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              </Panel>
            ) : null}
          </>
        ) : loading ? (
          <div className="flex min-h-[420px] flex-col items-center justify-center gap-3 rounded-lg border border-[#333333] bg-[#252526]">
            <Spinner className="h-7 w-7 text-[#75beff]" />
            <p className="text-xs text-[#858585]">Running the model stack…</p>
          </div>
        ) : (
          <div className="flex min-h-[420px] flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-[#3c3c3c] bg-[#252526] text-center">
            <Cpu size={28} className="text-[#6e6e6e]" />
            <p className="text-sm text-[#9d9d9d]">Configure a device and run the model stack.</p>
          </div>
        )}

        {result ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#333333] bg-[#252526] px-4 py-3 text-[10px] text-[#858585]">
            <span className="flex items-center gap-2">
              <Thermometer size={12} /> {result.device.temperature_c}°C at inference
            </span>
            <span className="flex items-center gap-2">
              <Activity size={12} /> {result.device.smart_errors} SMART errors · {result.device.bad_sectors} bad sectors
            </span>
            <span className="flex items-center gap-2">
              {result.decision.lifecycle === "Quarantine" ? <XCircle size={12} /> : <CheckCircle2 size={12} />}
              Policy: health ≥ {result.thresholds.reuse_health} · risk ≤ {formatPercent(result.thresholds.max_reuse_risk)}
            </span>
          </div>
        ) : null}
      </div>
    </div>
  );
}
