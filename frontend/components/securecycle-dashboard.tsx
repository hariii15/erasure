"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Clock,
  Cpu,
  Database,
  Gauge,
  HardDrive,
  Layers,
  RefreshCw,
  Recycle,
  Rocket,
  Search,
  ShieldCheck,
  Sparkles,
  Terminal,
  TrendingUp,
  X,
  Zap,
} from "lucide-react";
import {
  DEFAULT_SIMULATION,
  downloadReport,
  SAMPLE_MODE,
  getCatalog,
  getHealth,
  getModels,
  runSimulation,
  type CatalogResponse,
  type ComplianceProfile,
  type DeviceRecord,
  type DeviceType,
  type FleetProfile,
  type HealthStatus,
  type Lifecycle,
  type ModelStackResponse,
  type SimulationRequest,
  type SimulationResult,
  type TimelineEntry,
} from "@/lib/api";
import { cn } from "@/lib/cn";
import { completedCount } from "@/lib/timeline";
import {
  formatClock,
  formatCompact,
  formatCurrency,
  formatMinutes,
  formatNumber,
  formatPercent,
} from "@/lib/format";
import {
  BarList,
  DonutChart,
  Histogram,
  LaneBars,
  RiskBars,
  StackedPassFail,
} from "@/components/charts";
import { DeviceInspector } from "@/components/device-inspector";
import {
  Badge,
  EmptyState,
  LifecycleBadge,
  NumberField,
  Panel,
  RiskBadge,
  Segmented,
  SliderField,
  Spinner,
  StatCard,
} from "@/components/ui";

type Tab = "simulation" | "inspector" | "models";
type LifecycleFilter = "all" | Lifecycle;
type TypeFilter = "all" | DeviceType;

const PAGE_SIZE = 12;

const DEVICE_ACCENTS: Record<DeviceType, string> = {
  HDD: "#ce9178",
  SSD: "#75beff",
  "NVMe SSD": "#c586c0",
  "USB Drive": "#89d185",
};

const ALGORITHM_ACCENTS: Record<string, string> = {
  "ATA Secure Erase": "#75beff",
  "Block Erase": "#89d185",
  "Crypto Erase": "#c586c0",
  "NIST Purge": "#b180d7",
  "NVMe Sanitize": "#b180d7",
  Overwrite: "#d7ba7d",
  "Overwrite + Bad Sector Remap": "#f48771",
};

const MODEL_ACCENTS = ["#75beff", "#f48771", "#c586c0", "#d7ba7d", "#89d185"];

const fleetOptions: { value: FleetProfile; label: string; hint: string }[] = [
  { value: "balanced", label: "Balanced", hint: "30% HDD · 30% SSD · 25% NVMe · 15% USB" },
  { value: "enterprise", label: "Enterprise", hint: "HDD-heavy data center decommission" },
  { value: "flash", label: "Flash", hint: "NVMe and SSD refresh program" },
  { value: "removable", label: "Removable", hint: "USB and small media return" },
];

const complianceOptions: { value: ComplianceProfile; label: string; hint: string }[] = [
  { value: "mixed", label: "Mixed", hint: "Balanced compliance mix" },
  { value: "basic", label: "Basic", hint: "Low-assurance commercial fleet" },
  { value: "standard", label: "Standard", hint: "Standard enterprise policy" },
  { value: "high", label: "High", hint: "Regulated / high-assurance fleet" },
];

function activeEntry(entries: TimelineEntry[], minute: number): TimelineEntry | null {
  let low = 0;
  let high = entries.length - 1;
  let candidate = -1;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    if (entries[mid].start_minute <= minute) {
      candidate = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  if (candidate >= 0 && entries[candidate].end_minute > minute) return entries[candidate];
  return null;
}

function Logo() {
  return (
    <div className="grid h-10 w-10 shrink-0 place-items-center rounded-md border border-[#3c3c3c] bg-[#2d2d2d]">
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" aria-hidden>
        <path
          d="M12 3.2 19.5 7.5v9L12 20.8 4.5 16.5v-9L12 3.2Z"
          stroke="#75beff"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <path
          d="M8.4 10.1a3.7 3.7 0 0 1 6.3-1.2l1.2 1.3M15.6 13.9a3.7 3.7 0 0 1-6.3 1.2l-1.2-1.3"
          stroke="#75beff"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <path d="m15.9 7.4v2.8h-2.8M8.1 16.6v-2.8h2.8" stroke="#75beff" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

export function SecureCycleDashboard() {
  const [tab, setTab] = useState<Tab>("simulation");
  const [config, setConfig] = useState<SimulationRequest>(DEFAULT_SIMULATION);
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const exportFleet = async () => {
    if (!result) return;
    setExporting(true);
    setError(null);
    try { await downloadReport("fleet", result.config); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "PDF export failed."); }
    finally { setExporting(false); }
  };
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [catalog, setCatalog] = useState<CatalogResponse | null>(null);
  const [models, setModels] = useState<ModelStackResponse | null>(null);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [modelsError, setModelsError] = useState<string | null>(null);

  const [simMinutes, setSimMinutes] = useState(0);
  const [animationKey, setAnimationKey] = useState(0);
  const lastFrame = useRef(0);

  const [search, setSearch] = useState("");
  const [lifecycleFilter, setLifecycleFilter] = useState<LifecycleFilter>("all");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [page, setPage] = useState(1);
  const [selectedDevice, setSelectedDevice] = useState<DeviceRecord | null>(null);

  const execute = useCallback(async (nextConfig: SimulationRequest) => {
    setLoading(true);
    setError(null);
    try {
      const next = await runSimulation(nextConfig);
      setResult(next);
      setConfig(nextConfig);
      setSimMinutes(0);
      setSelectedDevice(null);
      setPage(1);
      setAnimationKey((key) => key + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Simulation failed.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [healthResult, catalogResult] = await Promise.allSettled([getHealth(), getCatalog()]);
      if (cancelled) return;
      if (healthResult.status === "fulfilled") setHealth(healthResult.value);
      if (catalogResult.status === "fulfilled") setCatalog(catalogResult.value);
      if (healthResult.status === "rejected") {
        setError(healthResult.reason instanceof Error ? healthResult.reason.message : "API unavailable.");
      }
      await execute(DEFAULT_SIMULATION);
    })();
    return () => {
      cancelled = true;
    };
  }, [execute]);

  const loadModels = useCallback(async () => {
    setModelsLoading(true);
    setModelsError(null);
    try {
      setModels(await getModels());
    } catch (cause) {
      setModelsError(cause instanceof Error ? cause.message : "Could not load model metadata.");
    } finally {
      setModelsLoading(false);
    }
  }, []);

  // Run the facility playback whenever a new simulation lands.
  useEffect(() => {
    if (!result) return;
    const total = Math.max(1, result.summary.makespan_minutes);
    const playbackMs = 9000;
    const started = performance.now();
    lastFrame.current = 0;
    let frame = 0;

    const tick = (now: number) => {
      if (now - lastFrame.current < 55) {
        frame = requestAnimationFrame(tick);
        return;
      }
      lastFrame.current = now;
      const ratio = Math.min(1, (now - started) / playbackMs);
      setSimMinutes(total * ratio);
      if (ratio < 1) {
        frame = requestAnimationFrame(tick);
      } else {
        setSimMinutes(total);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [result, animationKey]);

  const timelineByLane = useMemo(() => {
    const map = new Map<number, TimelineEntry[]>();
    for (const entry of result?.timeline ?? []) {
      const list = map.get(entry.lane) ?? [];
      list.push(entry);
      map.set(entry.lane, list);
    }
    return map;
  }, [result]);

  const sortedEnds = useMemo(
    () => (result?.timeline ?? []).map((entry) => entry.end_minute).sort((a, b) => a - b),
    [result],
  );

  const processed = useMemo(() => completedCount(sortedEnds, simMinutes), [sortedEnds, simMinutes]);
  const makespan = result?.summary.makespan_minutes ?? 0;
  const playing = Boolean(result) && simMinutes < makespan;
  const progress = makespan > 0 ? Math.min(1, simMinutes / makespan) : 0;
  const activeLanes = useMemo(() => {
    if (!result) return 0;
    let count = 0;
    for (const lane of result.lanes) {
      if (activeEntry(timelineByLane.get(lane.lane) ?? [], simMinutes)) count += 1;
    }
    return count;
  }, [result, timelineByLane, simMinutes]);

  const displayedLanes = useMemo(() => {
    if (!result) return [];
    return result.lanes.slice(0, 8).map((lane) => {
      const active = activeEntry(timelineByLane.get(lane.lane) ?? [], simMinutes);
      const laneProgress = active
        ? (simMinutes - active.start_minute) / Math.max(1, active.end_minute - active.start_minute)
        : 0;
      return { ...lane, active, laneProgress: Math.min(1, Math.max(0, laneProgress)) };
    });
  }, [result, timelineByLane, simMinutes]);

  const filteredDevices = useMemo(() => {
    const query = search.trim().toLowerCase();
    return (result?.devices ?? []).filter((device) => {
      if (lifecycleFilter !== "all" && device.lifecycle !== lifecycleFilter) return false;
      if (typeFilter !== "all" && device.device_type !== typeFilter) return false;
      if (!query) return true;
      return (
        device.id.toLowerCase().includes(query) ||
        device.device_type.toLowerCase().includes(query) ||
        device.recommended_algorithm.toLowerCase().includes(query) ||
        device.compliance_level.toLowerCase().includes(query)
      );
    });
  }, [result, search, lifecycleFilter, typeFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredDevices.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageDevices = filteredDevices.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const summary = result?.summary;
  const configChanged = result
    ? result.seed !== config.seed ||
      result.config.device_count !== config.device_count ||
      result.config.parallel_lanes !== config.parallel_lanes ||
      result.config.fleet_profile !== config.fleet_profile ||
      result.config.compliance_profile !== config.compliance_profile ||
      result.config.encryption_rate !== config.encryption_rate ||
      result.config.reuse_threshold !== config.reuse_threshold ||
      result.config.risk_threshold !== config.risk_threshold
    : false;
  const apiOnline = health?.models_loaded ?? Boolean(result);
  const sampleMode = SAMPLE_MODE;

  const distribution = result?.distribution;
  const donutData = (distribution?.device_types ?? []).map((item) => ({
    label: item.label,
    value: item.count,
    accent: DEVICE_ACCENTS[item.device_type] ?? "#75beff",
  }));

  const algorithmData = (distribution?.algorithms ?? []).map((item) => ({
    label: item.algorithm,
    value: item.count,
    accent: ALGORITHM_ACCENTS[item.algorithm] ?? "#75beff",
    meta: `${formatNumber(item.avg_wipe_minutes, 1)}m`,
  }));

  const setField = <K extends keyof SimulationRequest>(key: K, value: SimulationRequest[K]) => {
    setConfig((current) => ({ ...current, [key]: value }));
  };

  const randomizeSeed = () => {
    setField("seed", Math.floor(Math.random() * 2_000_000_000));
  };

  const replay = () => {
    setAnimationKey((key) => key + 1);
  };

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#1e1e1e] text-[#cccccc]">
      <header className="sticky top-0 z-40 border-b border-[#333333] bg-[#1e1e1e]">
        <div className="mx-auto flex max-w-[1600px] flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3">
            <Logo />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-[15px] font-semibold tracking-[0.16em] text-[#e0e0e0]">SECURECYCLE AI</h1>
                <span className="rounded border border-[#3c3c3c] bg-[#2d2d2d] px-1.5 py-0.5 font-mono text-[9px] text-[#858585]">
                  v{health?.version ?? "1.0.0"}
                </span>
              </div>
              <p className="text-[10px] uppercase tracking-[0.18em] text-[#858585]">
                Autonomous data sanitization command center
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button type="button" onClick={() => void exportFleet()} disabled={!result || loading || exporting || SAMPLE_MODE} className="rounded border border-[#3c3c3c] px-3 py-1 text-xs text-[#75beff] disabled:opacity-40">{exporting ? "Exporting…" : "Download fleet PDF"}</button>
            <span className="inline-flex items-center gap-2 rounded border border-[#3c3c3c] bg-[#2d2d2d] px-2.5 py-1 text-[10px] font-medium text-[#9d9d9d]">
              <span
                className={cn(
                  "h-2 w-2 rounded-full",
                  apiOnline ? (sampleMode ? "bg-[#3794ff]" : "bg-[#89d185]") : "bg-[#f48771]",
                )}
              />
              {apiOnline ? (sampleMode ? "SAMPLE DATA" : "MODEL STACK ONLINE") : "API OFFLINE"}
            </span>
            <span className="hidden items-center gap-1.5 rounded border border-[#3c3c3c] bg-[#2d2d2d] px-2.5 py-1 text-[10px] text-[#858585] sm:inline-flex">
              <Cpu size={11} /> {sampleMode ? "5 SAMPLE MODELS · 7 ALGORITHMS" : "5 MODELS · 8 ARTIFACTS"}
            </span>
            <span className="hidden items-center gap-1.5 rounded border border-[#3c3c3c] bg-[#2d2d2d] px-2.5 py-1 text-[10px] text-[#858585] md:inline-flex">
              <ShieldCheck size={11} /> NIST 800-88 READY
            </span>
          </div>
        </div>

        <div className="mx-auto flex max-w-[1600px] items-center gap-1 overflow-x-auto px-3 pb-2 sm:px-5">
          {[
            { id: "simulation" as Tab, label: "Fleet Simulation", icon: Rocket },
            { id: "inspector" as Tab, label: "Device Inspector", icon: HardDrive },
            { id: "models" as Tab, label: "Model Stack", icon: Database },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  if (item.id === "models" && !models && !modelsLoading) void loadModels();
                }}
                className={cn(
                  "flex shrink-0 items-center gap-2 rounded border border-transparent px-3 py-1.5 text-[11px] font-medium transition-colors",
                  active
                    ? "border-[#3c3c3c] bg-[#2d2d2d] text-[#e0e0e0]"
                    : "text-[#858585] hover:bg-[#2a2a2a] hover:text-[#c8c8c8]",
                )}
              >
                <Icon size={13} className={active ? "text-[#75beff]" : ""} />
                {item.label}
              </button>
            );
          })}
          <div className="ml-auto hidden items-center gap-2 text-[10px] text-[#6e6e6e] sm:flex">
            <span className="h-1 w-1 rounded-full bg-[#5a5a5a]" />
            <span>Session secure</span>
            <span className="h-1 w-1 rounded-full bg-[#5a5a5a]" />
            <span className="font-mono">{result?.run_id ?? "no active run"}</span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] px-4 py-5 sm:px-6">
        {error ? (
          <div className="mb-5 flex flex-col gap-3 rounded-lg border border-[#f48771]/30 bg-[#f48771]/10 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <AlertTriangle size={18} className="mt-0.5 shrink-0 text-[#f48771]" />
              <div>
                <p className="text-sm font-medium text-[#f48771]">The simulation API is not responding</p>
                <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#f48771]/80">{error}</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <code className="rounded-lg border border-[#3c3c3c] bg-[#1e1e1e] px-3 py-1.5 font-mono text-[10px] text-[#9d9d9d]">
                .venv/bin/uvicorn app.main:app --app-dir server --port 8000
              </code>
              <button
                type="button"
                onClick={() => {
                  void getHealth().then(setHealth).catch(() => undefined);
                  void execute(config);
                }}
                className="rounded-md border border-[#3c3c3c] bg-[#2d2d2d] px-3 py-1.5 text-[10px] font-medium text-[#c8c8c8] transition-colors hover:bg-[#3c3c3c]"
              >
                Retry
              </button>
            </div>
          </div>
        ) : null}

        {tab === "simulation" ? (
          <div className="grid gap-5 xl:grid-cols-[340px_minmax(0,1fr)]">
            <aside className="space-y-5 xl:sticky xl:top-[118px] xl:self-start">
              <Panel
                title="Mission Parameters"
                subtitle="Seeded fleet generator + live model inference"
                icon={<Gauge size={15} />}
                bodyClassName="space-y-5"
              >
                <SliderField
                  label="Fleet size"
                  value={config.device_count}
                  display={`${config.device_count} assets`}
                  min={40}
                  max={1200}
                  step={20}
                  onChange={(value) => setField("device_count", value)}
                  hint="More devices produce richer distributions but take longer to infer."
                />
                <SliderField
                  label="Parallel lanes"
                  value={config.parallel_lanes}
                  display={`${config.parallel_lanes} lanes`}
                  min={1}
                  max={24}
                  step={1}
                  onChange={(value) => setField("parallel_lanes", value)}
                  hint="Sanitization workstations running simultaneously."
                />

                <div>
                  <span className="mb-2 block text-[11px] font-medium text-[#9d9d9d]">Fleet profile</span>
                  <Segmented options={fleetOptions} value={config.fleet_profile} onChange={(value) => setField("fleet_profile", value)} columns={2} />
                </div>

                <div>
                  <span className="mb-2 block text-[11px] font-medium text-[#9d9d9d]">Compliance regime</span>
                  <Segmented options={complianceOptions} value={config.compliance_profile} onChange={(value) => setField("compliance_profile", value)} columns={2} />
                </div>

                <div className="space-y-4 rounded-md border border-[#333333] bg-[#1e1e1e] p-3.5">
                  <SliderField
                    label="Encryption coverage"
                    value={config.encryption_rate}
                    display={formatPercent(config.encryption_rate)}
                    min={0}
                    max={1}
                    step={0.05}
                    onChange={(value) => setField("encryption_rate", value)}
                    hint="Self-encrypting drives unlock cryptographic erase."
                  />
                  <SliderField
                    label="Reuse health threshold"
                    value={config.reuse_threshold}
                    display={`${config.reuse_threshold}`}
                    min={50}
                    max={95}
                    step={1}
                    onChange={(value) => setField("reuse_threshold", value)}
                  />
                  <SliderField
                    label="Risk ceiling"
                    value={config.risk_threshold}
                    display={formatPercent(config.risk_threshold)}
                    min={0.2}
                    max={0.9}
                    step={0.05}
                    onChange={(value) => setField("risk_threshold", value)}
                  />
                </div>

                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <NumberField
                      label="Random seed"
                      value={config.seed}
                      min={0}
                      max={2_147_483_647}
                      step={1}
                      onChange={(value) => setField("seed", Math.floor(value))}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={randomizeSeed}
                    title="Randomize seed"
                    className="grid h-10 w-10 place-items-center rounded-md border border-[#3c3c3c] bg-[#2d2d2d] text-[#9d9d9d] transition-colors hover:border-[#3794ff] hover:text-[#75beff]"
                  >
                    <RefreshCw size={14} />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => void execute(config)}
                  disabled={loading}
                  className="group relative flex h-11 w-full items-center justify-center gap-2 overflow-hidden rounded-md bg-[#0e639c] text-sm font-semibold text-white transition-colors hover:bg-[#1177bb] disabled:cursor-wait disabled:opacity-70"
                >
                  {loading ? <Spinner /> : <Zap size={17} />}
                  {loading ? "Running fleet inference…" : "Launch Simulation"}
                  {!loading ? <ArrowRight size={16} className="transition group-hover:translate-x-0.5" /> : null}
                </button>

                <div className="flex items-center justify-between text-[10px] text-[#6e6e6e]">
                  <span className="flex items-center gap-1.5">
                    <Activity size={10} /> Auto-runs on load
                  </span>
                  {configChanged ? (
                    <span className="text-[#d7ba7d]">Parameters changed</span>
                  ) : (
                    <span className="text-[#89d185]/80">Run in sync</span>
                  )}
                </div>
              </Panel>

              <Panel title="Pipeline" subtitle="What the simulation executes" icon={<Layers size={15} />} bodyClassName="space-y-0 p-0">
                {[
                  ["01", "Synthetic intake", "Wear-aware device attributes"],
                  ["02", "Health + risk", "Model 1 and scaled model 2"],
                  ["03", "Sanitization plan", "Model 3 algorithm + model 4 time"],
                  ["04", "Verification", "Model 5 pass probability"],
                  ["05", "Lifecycle routing", "Reuse · Refurbish · Recycle"],
                ].map(([step, title, detail], index) => (
                  <div key={step} className="relative flex gap-3 px-5 py-3">
                    {index < 4 ? <span className="absolute left-[30px] top-9 h-[calc(100%-18px)] w-px bg-[#333333]" /> : null}
                    <span className="z-10 grid h-6 w-6 shrink-0 place-items-center rounded-full border border-[#3c3c3c] bg-[#2d2d2d] font-mono text-[9px] text-[#75beff]">
                      {step}
                    </span>
                    <div>
                      <div className="text-[11px] font-medium text-[#c8c8c8]">{title}</div>
                      <div className="text-[10px] text-[#6e6e6e]">{detail}</div>
                    </div>
                  </div>
                ))}
              </Panel>
            </aside>

            <div className="min-w-0 space-y-5">
              {loading && !result ? (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {Array.from({ length: 6 }).map((_, index) => (
                    <div key={index} className="h-[112px] rounded-lg border border-[#333333] bg-[#252526]" />
                  ))}
                </div>
              ) : summary ? (
                <>
                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    <StatCard
                      label="Devices processed"
                      value={formatNumber(processed)}
                      unit={`/ ${formatNumber(summary.device_count)}`}
                      sub={`${summary.reuse_count} reuse · ${summary.recycle_count} recycle`}
                      icon={<HardDrive size={17} />}
                      accent="#75beff"
                    />
                    <StatCard
                      label="Data sanitized"
                      value={formatNumber(summary.sanitized_capacity_tb, 1)}
                      unit="TB"
                      sub={`${summary.encrypted_share ? formatPercent(summary.encrypted_share) : "0%"} encrypted fleet`}
                      icon={<Database size={17} />}
                      accent="#c586c0"
                    />
                    <StatCard
                      label="Verification pass"
                      value={formatPercent(summary.verification_pass_rate, 1)}
                      unit=""
                      sub={`${summary.failed_count} failed · ${summary.quarantine_count} quarantined`}
                      icon={<ShieldCheck size={17} />}
                      accent="#89d185"
                    />
                    <StatCard
                      label="Reuse rate"
                      value={formatPercent(summary.reuse_rate)}
                      unit=""
                      sub={`${summary.refurbish_count} refurbished · ${summary.recycle_count} recycled`}
                      icon={<Recycle size={17} />}
                      accent="#75beff"
                    />
                    <StatCard
                      label="Lab makespan"
                      value={formatNumber(summary.makespan_hours, 1)}
                      unit="hours"
                      sub={`${summary.parallel_lanes} lanes · ${formatNumber(summary.throughput_devices_per_hour, 1)} assets/hr`}
                      icon={<Clock size={17} />}
                      accent="#d7ba7d"
                    />
                    <StatCard
                      label="Asset value recovered"
                      value={formatCurrency(summary.asset_value_recovered_usd)}
                      unit=""
                      sub={`${formatNumber(summary.ewaste_diverted_kg, 1)} kg e-waste diverted`}
                      icon={<CircleDollarSign size={17} />}
                      accent="#ce9178"
                    />
                  </div>

                  <Panel
                    title="Live Sanitization Floor"
                    subtitle={`${result?.run_id ?? "—"} · seed ${result?.seed ?? "—"} · ${result?.compute_seconds ?? 0}s inference`}
                    icon={<Activity size={15} />}
                    action={
                      <div className="flex items-center gap-2">
                        <Badge tone={playing ? "cyan" : "green"}>
                          {playing ? <span className="h-1.5 w-1.5 rounded-full bg-[#75beff]" /> : <CheckCircle2 size={11} />}
                          {playing ? "Simulating" : "Complete"}
                        </Badge>
                        <button
                          type="button"
                          onClick={replay}
                          title="Replay facility animation"
                          className="grid h-7 w-7 place-items-center rounded-md border border-[#3c3c3c] bg-[#2d2d2d] text-[#9d9d9d] transition-colors hover:text-[#75beff]"
                        >
                          <RefreshCw size={12} />
                        </button>
                      </div>
                    }
                    bodyClassName="space-y-4"
                  >
                    <div className="flex flex-wrap items-end justify-between gap-3">
                      <div className="flex items-baseline gap-2">
                        <span className="font-mono text-3xl font-semibold tracking-tight text-[#e0e0e0]">{formatClock(simMinutes)}</span>
                        <span className="text-[11px] text-[#858585]">/ {formatClock(makespan)} simulated</span>
                      </div>
                      <div className="flex items-center gap-4 text-[10px] text-[#858585]">
                        <span>
                          <span className="font-mono text-[#cccccc]">{processed}</span> done
                        </span>
                        <span>
                          <span className="font-mono text-[#cccccc]">{activeLanes}</span> active lanes
                        </span>
                        <span>
                          <span className="font-mono text-[#cccccc]">{formatPercent(progress, 1)}</span> complete
                        </span>
                      </div>
                    </div>
                    <div className="relative h-2.5 overflow-hidden rounded-full border border-[#333333] bg-[#1e1e1e]">
                      <div
                        className="absolute inset-y-0 left-0 rounded-full bg-[#3794ff] transition-[width] duration-100"
                        style={{ width: `${progress * 100}%` }}
                      />
                    </div>

                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                      {displayedLanes.map((lane) => (
                        <div
                          key={lane.lane}
                          className={cn(
                            "relative overflow-hidden rounded-md border p-3 transition",
                            lane.active ? "border-[#3794ff]/40 bg-[#252526]" : "border-[#333333] bg-[#252526]",
                          )}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-[10px] uppercase tracking-wider text-[#858585]">
                              Lane {lane.lane.toString().padStart(2, "0")}
                            </span>
                            <span className={cn("h-1.5 w-1.5 rounded-full", lane.active ? "bg-[#3794ff]" : "bg-[#5a5a5a]")} />
                          </div>
                          {lane.active ? (
                            <>
                              <div className="mt-2 truncate text-[11px] font-semibold text-[#cccccc]">{lane.active.device_id}</div>
                              <div className="truncate text-[9px] text-[#858585]">{lane.active.algorithm}</div>
                              <div className="mt-2 h-1 overflow-hidden rounded-full bg-[#333333]">
                                <div className="h-full rounded-full bg-[#3794ff]" style={{ width: `${lane.laneProgress * 100}%` }} />
                              </div>
                            </>
                          ) : (
                            <>
                              <div className="mt-2 text-[11px] font-medium text-[#6e6e6e]">Standby</div>
                              <div className="text-[9px] text-[#5a5a5a]">{lane.devices} jobs scheduled</div>
                            </>
                          )}
                        </div>
                      ))}
                    </div>
                    {result && result.lanes.length > 8 ? (
                      <p className="text-[10px] text-[#6e6e6e]">Showing 8 of {result.lanes.length} lanes. All lanes are included in the KPIs.</p>
                    ) : null}
                  </Panel>

                  <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
                    <Panel title="Fleet Composition" subtitle="Device class mix" icon={<Layers size={15} />}>
                      <DonutChart data={donutData} centerValue={formatNumber(summary.device_count)} centerLabel="assets" />
                    </Panel>
                    <Panel title="Sanitization Algorithms" subtitle="Model 3 recommendations" icon={<Cpu size={15} />}>
                      <BarList data={algorithmData} />
                    </Panel>
                    <Panel title="Risk Profile" subtitle="Model 2 failure probability buckets" icon={<AlertTriangle size={15} />}>
                      <RiskBars data={distribution?.risk ?? []} />
                    </Panel>
                  </div>

                  <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
                    <Panel title="Health Distribution" subtitle="Model 1 predicted health scores" icon={<Activity size={15} />}>
                      <Histogram data={distribution?.health_histogram ?? []} accent="#75beff" />
                    </Panel>
                    <Panel title="Verification by Class" subtitle="Model 5 outcomes by device type" icon={<ShieldCheck size={15} />}>
                      <StackedPassFail data={distribution?.verification_by_type ?? []} />
                    </Panel>
                    <Panel title="Lane Utilization" subtitle="Batch scheduling efficiency" icon={<BarChart3 size={15} />}>
                      <LaneBars data={result?.lanes ?? []} />
                      <div className="mt-4 flex items-center justify-between border-t border-[#333333] pt-3 text-[10px] text-[#858585]">
                        <span>Average utilization</span>
                        <span className="font-mono text-[#c8c8c8]">{formatPercent(summary.lane_utilization, 1)}</span>
                      </div>
                    </Panel>
                  </div>

                  <Panel
                    title="Fleet Ledger"
                    subtitle={`${filteredDevices.length} of ${summary.device_count} devices`}
                    icon={<HardDrive size={15} />}
                    action={
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="relative">
                          <Search size={12} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#858585]" />
                          <input
                            value={search}
                            onChange={(event) => {
                              setSearch(event.target.value);
                              setPage(1);
                            }}
                            placeholder="Search device…"
                            className="h-8 w-36 rounded-lg border border-[#3c3c3c] bg-[#1e1e1e] pl-7 pr-2 text-[11px] text-[#c8c8c8] outline-none transition placeholder:text-[#6e6e6e] focus:border-[#3794ff] sm:w-44"
                          />
                        </div>
                        <select
                          value={lifecycleFilter}
                          onChange={(event) => {
                            setLifecycleFilter(event.target.value as LifecycleFilter);
                            setPage(1);
                          }}
                          className="h-8 rounded-lg border border-[#3c3c3c] bg-[#1e1e1e] px-2 text-[11px] text-[#9d9d9d] outline-none focus:border-[#3794ff]"
                        >
                          <option value="all" className="bg-[#1e1e1e]">All decisions</option>
                          {["Reuse", "Refurbish", "Recycle", "Quarantine"].map((item) => (
                            <option key={item} value={item} className="bg-[#1e1e1e]">{item}</option>
                          ))}
                        </select>
                        <select
                          value={typeFilter}
                          onChange={(event) => {
                            setTypeFilter(event.target.value as TypeFilter);
                            setPage(1);
                          }}
                          className="h-8 rounded-lg border border-[#3c3c3c] bg-[#1e1e1e] px-2 text-[11px] text-[#9d9d9d] outline-none focus:border-[#3794ff]"
                        >
                          <option value="all" className="bg-[#1e1e1e]">All classes</option>
                          {["HDD", "SSD", "NVMe SSD", "USB Drive"].map((item) => (
                            <option key={item} value={item} className="bg-[#1e1e1e]">{item}</option>
                          ))}
                        </select>
                      </div>
                    }
                    bodyClassName="p-0"
                  >
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[900px] border-collapse text-left">
                        <thead>
                          <tr className="border-b border-[#333333] text-[9px] uppercase tracking-[0.14em] text-[#6e6e6e]">
                            <th className="px-5 py-3 font-medium">Device</th>
                            <th className="px-3 py-3 font-medium">Class</th>
                            <th className="px-3 py-3 font-medium">Health</th>
                            <th className="px-3 py-3 font-medium">Risk</th>
                            <th className="px-3 py-3 font-medium">Algorithm</th>
                            <th className="px-3 py-3 font-medium">Wipe</th>
                            <th className="px-3 py-3 font-medium">Verify</th>
                            <th className="px-3 py-3 font-medium">Lane</th>
                            <th className="px-5 py-3 text-right font-medium">Decision</th>
                          </tr>
                        </thead>
                        <tbody>
                          {pageDevices.map((device) => (
                            <tr
                              key={device.id}
                              onClick={() => setSelectedDevice(device)}
                              className="cursor-pointer border-b border-[#2a2a2a] transition-colors hover:bg-[#2a2a2a]"
                            >
                              <td className="px-5 py-3">
                                <div className="font-mono text-[11px] text-[#cccccc]">{device.id}</div>
                                <div className="text-[9px] text-[#6e6e6e]">
                                  {device.capacity_gb >= 1000 ? `${(device.capacity_gb / 1000).toFixed(1)} TB` : `${device.capacity_gb} GB`} ·{" "}
                                  {device.compliance_level}
                                </div>
                              </td>
                              <td className="px-3 py-3">
                                <span className="text-[11px] text-[#c8c8c8]">{device.device_type}</span>
                                <div className="text-[9px] text-[#6e6e6e]">{device.encryption ? "encrypted" : "plain"}</div>
                              </td>
                              <td className="px-3 py-3">
                                <div className="flex items-center gap-2">
                                  <div className="h-1 w-12 overflow-hidden rounded-full bg-[#333333]">
                                    <div
                                      className={cn(
                                        "h-full rounded-full",
                                        device.health_score >= 75 ? "bg-[#89d185]" : device.health_score >= 50 ? "bg-[#d7ba7d]" : "bg-[#f48771]",
                                      )}
                                      style={{ width: `${device.health_score}%` }}
                                    />
                                  </div>
                                  <span className="font-mono text-[11px] text-[#9d9d9d]">{device.health_score.toFixed(0)}</span>
                                </div>
                              </td>
                              <td className="px-3 py-3">
                                <span className={cn("font-mono text-[11px]", device.failure_probability >= 0.6 ? "text-[#f48771]" : device.failure_probability >= 0.4 ? "text-[#d7ba7d]" : "text-[#89d185]")}>
                                  {formatPercent(device.failure_probability, 1)}
                                </span>
                              </td>
                              <td className="max-w-[170px] px-3 py-3">
                                <div className="truncate text-[11px] text-[#c8c8c8]">{device.recommended_algorithm}</div>
                                <div className="text-[9px] text-[#6e6e6e]">grade {device.algorithm_grade ?? "—"} · {formatPercent(device.algorithm_confidence, 0)}</div>
                              </td>
                              <td className="px-3 py-3">
                                <div className="font-mono text-[11px] text-[#c8c8c8]">{formatMinutes(device.wipe_time_minutes)}</div>
                                {device.retry_used ? <div className="text-[9px] text-[#d7ba7d]">retry</div> : null}
                              </td>
                              <td className="px-3 py-3">
                                <span className={cn("inline-flex items-center gap-1 text-[10px] font-medium", device.verification_status === "Pass" ? "text-[#89d185]" : "text-[#f48771]")}>
                                  {device.verification_status === "Pass" ? <CheckCircle2 size={11} /> : <X size={11} />}
                                  {device.verification_status}
                                </span>
                              </td>
                              <td className="px-3 py-3 font-mono text-[11px] text-[#858585]">{device.lane.toString().padStart(2, "0")}</td>
                              <td className="px-5 py-3 text-right">
                                <LifecycleBadge lifecycle={device.lifecycle} />
                              </td>
                            </tr>
                          ))}
                          {pageDevices.length === 0 ? (
                            <tr>
                              <td colSpan={9} className="px-5 py-10 text-center text-xs text-[#858585]">
                                No devices match the current filters.
                              </td>
                            </tr>
                          ) : null}
                        </tbody>
                      </table>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#333333] px-5 py-3">
                      <span className="text-[10px] text-[#6e6e6e]">
                        Showing {filteredDevices.length ? (currentPage - 1) * PAGE_SIZE + 1 : 0}–{Math.min(currentPage * PAGE_SIZE, filteredDevices.length)} of {filteredDevices.length}
                        {result?.devices_truncated ? ` · API returns first ${result.devices.length} records` : ""}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setPage((current) => Math.max(1, current - 1))}
                          disabled={currentPage <= 1}
                          className="grid h-7 w-7 place-items-center rounded-md border border-[#3c3c3c] text-[#9d9d9d] transition hover:bg-[#2d2d2d] disabled:opacity-30"
                        >
                          <ChevronLeft size={13} />
                        </button>
                        <span className="px-2 font-mono text-[10px] text-[#858585]">
                          {currentPage} / {totalPages}
                        </span>
                        <button
                          type="button"
                          onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
                          disabled={currentPage >= totalPages}
                          className="grid h-7 w-7 place-items-center rounded-md border border-[#3c3c3c] text-[#9d9d9d] transition hover:bg-[#2d2d2d] disabled:opacity-30"
                        >
                          <ChevronRight size={13} />
                        </button>
                      </div>
                    </div>
                  </Panel>

                  <Panel title="Operational Assumptions" subtitle="How to read this simulation" icon={<Terminal size={15} />}>
                    <ul className="grid gap-2 sm:grid-cols-2">
                      {(result?.assumptions ?? []).map((assumption) => (
                        <li key={assumption} className="flex items-start gap-2 text-[10px] leading-relaxed text-[#858585]">
                          <span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-[#3794ff]/60" />
                          {assumption}
                        </li>
                      ))}
                    </ul>
                  </Panel>
                </>
              ) : (
                <EmptyState
                  icon={<Rocket size={22} />}
                  title="No simulation data yet"
                  description="Launch a fleet simulation to run all five models and populate the command center."
                />
              )}
            </div>
          </div>
        ) : tab === "inspector" ? (
          <DeviceInspector catalog={catalog} />
        ) : (
          <ModelStack models={models} loading={modelsLoading} error={modelsError} onRetry={loadModels} />
        )}
      </main>

      <footer className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 border-t border-[#333333] px-4 py-5 text-[10px] text-[#6e6e6e] sm:px-6">
        <span className="flex items-center gap-2">
          <Sparkles size={11} className="text-[#75beff]" />
          {sampleMode ? "SecureCycle AI · bundled sample dataset · seeded simulation" : "SecureCycle AI · five trained models · seeded simulation"}
        </span>
        <span className="flex items-center gap-4">
          <span className="flex items-center gap-1.5"><TrendingUp size={10} /> {result ? `${formatCompact(result.summary.device_count)} assets modelled` : "awaiting run"}</span>
          <span className="flex items-center gap-1.5"><Clock size={10} /> {sampleMode ? "sample mode" : health?.uptime_seconds ? `${formatMinutes(health.uptime_seconds / 60)} uptime` : "offline"}</span>
        </span>
      </footer>

      {selectedDevice ? <DeviceDrawer device={selectedDevice} onClose={() => setSelectedDevice(null)} /> : null}
    </div>
  );
}

function DeviceDrawer({ device, onClose }: { device: DeviceRecord; onClose: () => void }) {
  const rows: [string, string][] = [
    ["Class", device.device_type],
    ["Capacity", device.capacity_gb >= 1000 ? `${(device.capacity_gb / 1000).toFixed(2)} TB` : `${device.capacity_gb} GB`],
    ["Compliance", device.compliance_level],
    ["Encryption", device.encryption ? "Self-encrypting" : "Not encrypted"],
    ["Age", `${device.age_years.toFixed(1)} years`],
    ["Power-on", `${formatNumber(device.power_on_hours)} hours`],
    ["Temperature", `${device.temperature_c.toFixed(1)} °C`],
    ["Bad sectors", formatNumber(device.bad_sectors)],
    ["SMART errors", formatNumber(device.smart_errors)],
    ["Write speed", `${formatNumber(device.write_speed_mbps)} MB/s`],
  ];

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50" onClick={onClose}>
      <div
        className="h-full w-full max-w-md overflow-y-auto border-l border-[#3c3c3c] bg-[#1e1e1e]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-[#333333] bg-[#1e1e1e] p-5">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#858585]">Asset record</div>
            <h2 className="mt-1 text-xl font-semibold text-[#e0e0e0]">{device.id}</h2>
            <p className="text-xs text-[#858585]">{device.device_type} · {device.compliance_level} compliance</p>
          </div>
          <button type="button" onClick={onClose} className="grid h-8 w-8 place-items-center rounded-md border border-[#3c3c3c] text-[#9d9d9d] transition-colors hover:bg-[#2d2d2d] hover:text-[#e0e0e0]">
            <X size={15} />
          </button>
        </div>

        <div className="space-y-5 p-5">
          <div className="flex flex-wrap gap-2">
            <LifecycleBadge lifecycle={device.lifecycle} />
            <RiskBadge bucket={device.risk_bucket} />
            <Badge tone={device.verification_status === "Pass" ? "green" : "rose"}>{device.verification_status}</Badge>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {[
              ["Health score", `${device.health_score.toFixed(1)}`],
              ["Failure risk", formatPercent(device.failure_probability, 1)],
              ["Verification", formatPercent(device.verification_pass_probability, 1)],
              ["Wipe time", formatMinutes(device.wipe_time_minutes)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-md border border-[#333333] bg-[#252526] p-3">
                <div className="text-[9px] uppercase tracking-[0.14em] text-[#6e6e6e]">{label}</div>
                <div className="mt-1 font-mono text-lg text-[#e0e0e0]">{value}</div>
              </div>
            ))}
          </div>

          <div className="rounded-md border border-[#333333] bg-[#252526] p-4">
            <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.14em] text-[#858585]">
              <Cpu size={12} /> Sanitization plan
            </div>
            <div className="mt-2 text-sm font-semibold text-[#e0e0e0]">{device.recommended_algorithm}</div>
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-[#858585]">
              <span>confidence {formatPercent(device.algorithm_confidence, 1)}</span>
              <span>grade {device.algorithm_grade ?? "—"}</span>
              <span>{device.retry_used ? "verification retry used" : "first-pass verification"}</span>
            </div>
          </div>

          <div className="rounded-md border border-[#333333] bg-[#252526] p-4">
            <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.14em] text-[#858585]">
              <Clock size={12} /> Schedule
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2 text-center">
              <div>
                <div className="text-[9px] uppercase tracking-wider text-[#6e6e6e]">Lane</div>
                <div className="mt-1 font-mono text-sm text-[#cccccc]">{device.lane.toString().padStart(2, "0")}</div>
              </div>
              <div>
                <div className="text-[9px] uppercase tracking-wider text-[#6e6e6e]">Start</div>
                <div className="mt-1 font-mono text-sm text-[#cccccc]">{formatClock(device.start_minute)}</div>
              </div>
              <div>
                <div className="text-[9px] uppercase tracking-wider text-[#6e6e6e]">End</div>
                <div className="mt-1 font-mono text-sm text-[#cccccc]">{formatClock(device.end_minute)}</div>
              </div>
            </div>
            <div className="mt-3 text-[10px] text-[#858585]">
              Total duration {formatMinutes(device.duration_minutes)} including handling
              {device.retry_used ? ` and a ${formatMinutes(device.retry_minutes)} retry` : ""}.
            </div>
          </div>

          <div>
            <div className="mb-2 text-[10px] uppercase tracking-[0.14em] text-[#858585]">Raw attributes</div>
            <div className="divide-y divide-[#2a2a2a] rounded-md border border-[#333333] bg-[#252526]">
              {rows.map(([label, value]) => (
                <div key={label} className="flex items-center justify-between gap-4 px-4 py-2.5 text-[11px]">
                  <span className="text-[#858585]">{label}</span>
                  <span className="text-right font-mono text-[#c8c8c8]">{value}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-md border border-[#3c3c3c] bg-[#252526] p-4 text-[10px] leading-relaxed text-[#9d9d9d]">
            <span className="font-semibold text-[#cccccc]">Why {device.lifecycle}?</span>{" "}
            {device.lifecycle === "Reuse"
              ? "Verification passed, failure risk is below the reuse ceiling and health met the reuse threshold."
              : device.lifecycle === "Refurbish"
                ? "Verification passed but health is below the reuse threshold, so the asset should be refurbished before remarketing."
                : device.lifecycle === "Recycle"
                  ? "Failure risk exceeds the reuse ceiling; material recovery is the safer route after sanitization."
                  : "Verification failed twice. The asset is quarantined for escalation."}
          </div>
        </div>
      </div>
    </div>
  );
}

function ModelStack({
  models,
  loading,
  error,
  onRetry,
}: {
  models: ModelStackResponse | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}) {
  if (loading) {
    return (
      <div className="flex min-h-[420px] flex-col items-center justify-center gap-3 rounded-lg border border-[#333333] bg-[#252526]">
        <Spinner className="h-7 w-7 text-[#75beff]" />
        <p className="text-xs text-[#858585]">Reading model metadata…</p>
      </div>
    );
  }
  if (error || !models) {
    return (
      <div className="flex min-h-[420px] flex-col items-center justify-center gap-4 rounded-lg border border-[#f48771]/30 bg-[#f48771]/10 p-8 text-center">
        <AlertTriangle size={26} className="text-[#f48771]" />
        <div>
          <p className="text-sm font-medium text-[#f48771]">Could not load model metadata</p>
          <p className="mt-1 text-xs text-[#f48771]/60">{error ?? "Unknown error"}</p>
        </div>
        <button type="button" onClick={onRetry} className="rounded-md border border-[#3c3c3c] bg-[#2d2d2d] px-4 py-2 text-xs text-[#c8c8c8] transition-colors hover:bg-[#3c3c3c]">
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-[#333333] bg-[#252526] p-4">
          <div className="text-[10px] uppercase tracking-[0.14em] text-[#858585]">Model directory</div>
          <div className="mt-2 truncate font-mono text-xs text-[#75beff]">{models.model_dir}</div>
        </div>
        <div className="rounded-lg border border-[#333333] bg-[#252526] p-4">
          <div className="text-[10px] uppercase tracking-[0.14em] text-[#858585]">Loaded at</div>
          <div className="mt-2 font-mono text-xs text-[#c8c8c8]">{models.loaded_at}</div>
        </div>
        <div className="rounded-lg border border-[#333333] bg-[#252526] p-4">
          <div className="text-[10px] uppercase tracking-[0.14em] text-[#858585]">Cold load time</div>
          <div className="mt-2 font-mono text-xs text-[#c8c8c8]">{models.load_seconds.toFixed(2)}s</div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        {models.models.map((model, index) => (
          <Panel
            key={model.id}
            title={`${String(index + 1).padStart(2, "0")} · ${model.name}`}
            subtitle={model.estimator}
            icon={index === 0 ? <Activity size={15} /> : index === 1 ? <AlertTriangle size={15} /> : index === 2 ? <Cpu size={15} /> : index === 3 ? <Clock size={15} /> : <ShieldCheck size={15} />}
          >
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="cyan">{model.task}</Badge>
                <Badge tone="slate">target: {model.target}</Badge>
              </div>
              <div className="rounded-md border border-[#333333] bg-[#1e1e1e] p-2.5 font-mono text-[10px] text-[#858585]">
                POST {model.endpoint}
              </div>
              <div>
                <div className="mb-1.5 text-[9px] uppercase tracking-[0.14em] text-[#6e6e6e]">Feature vector</div>
                <div className="flex flex-wrap gap-1">
                  {model.features.map((feature) => (
                    <span key={feature} className="rounded border border-[#333333] bg-[#252526] px-1.5 py-0.5 font-mono text-[9px] text-[#9d9d9d]">
                      {feature}
                    </span>
                  ))}
                </div>
              </div>
              {model.feature_importance?.length ? (
                <div>
                  <div className="mb-2 text-[9px] uppercase tracking-[0.14em] text-[#6e6e6e]">Feature importance</div>
                  <BarList
                    data={model.feature_importance.slice(0, 5).map((feature) => ({
                      label: feature.feature,
                      value: feature.importance * 100,
                      accent: MODEL_ACCENTS[index] ?? "#75beff",
                      meta: "%",
                    }))}
                    valueLabel=""
                  />
                </div>
              ) : model.coefficients ? (
                <div>
                  <div className="mb-2 text-[9px] uppercase tracking-[0.14em] text-[#6e6e6e]">Coefficients</div>
                  <dl className="space-y-2 font-mono text-xs text-[#d7ba7d]">
                    {model.features.map((feature, featureIndex) => (
                      <div key={feature} className="flex justify-between gap-3">
                        <dt>{feature}</dt>
                        <dd>{(model.coefficients?.[featureIndex] ?? 0).toPrecision(4)}</dd>
                      </div>
                    ))}
                    <div className="flex justify-between gap-3"><dt>Intercept</dt><dd>{model.intercept?.toPrecision(4)}</dd></div>
                  </dl>
                </div>
              ) : null}
              <div className="flex flex-wrap gap-3 border-t border-[#333333] pt-3 text-[10px] text-[#858585]">
                <span className="font-mono">{model.filename}</span>
                {model.n_estimators ? <span>{model.n_estimators} estimators</span> : null}
                {model.max_depth ? <span>max depth {model.max_depth}</span> : null}
                {model.classes ? <span>{model.classes.length} classes</span> : null}
              </div>
            </div>
          </Panel>
        ))}
      </div>

      <Panel title="Algorithm Catalog" subtitle="Model 3 output classes" icon={<Database size={15} />} bodyClassName="p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-[11px]">
            <thead>
              <tr className="border-b border-[#333333] text-[9px] uppercase tracking-[0.14em] text-[#6e6e6e]">
                <th className="px-5 py-3 font-medium">Algorithm</th>
                <th className="px-3 py-3 font-medium">Grade</th>
                <th className="px-3 py-3 font-medium">Standard</th>
                <th className="px-5 py-3 font-medium">Description</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(models.algorithm_catalog).map(([name, meta]) => (
                <tr key={name} className="border-b border-[#2a2a2a]">
                  <td className="px-5 py-3">
                    <span className="flex items-center gap-2 font-medium text-[#cccccc]">
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: meta.accent }} />
                      {name}
                    </span>
                  </td>
                  <td className="px-3 py-3 font-mono text-[#9d9d9d]">{meta.grade}</td>
                  <td className="px-3 py-3 text-[#9d9d9d]">{meta.standard}</td>
                  <td className="px-5 py-3 text-[#858585]">{meta.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
