import { formatNumber, formatPercent } from "@/lib/format";

type DonutDatum = {
  label: string;
  value: number;
  accent: string;
};

export function DonutChart({
  data,
  centerValue,
  centerLabel,
  size = 176,
}: {
  data: DonutDatum[];
  centerValue: string;
  centerLabel: string;
  size?: number;
}) {
  const total = data.reduce((sum, item) => sum + item.value, 0);
  const radius = 46;
  const circumference = 2 * Math.PI * radius;
  const segments = data.map((item, index) => {
    const length = total > 0 ? (item.value / total) * circumference : 0;
    const offset = data
      .slice(0, index)
      .reduce((sum, previous) => sum + (total > 0 ? (previous.value / total) * circumference : 0), 0);
    return { item, length, offset };
  });

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
          <circle cx="60" cy="60" r={radius} fill="none" stroke="#333333" strokeWidth="13" />
          {segments.map(({ item, length, offset }) => (
            <circle
              key={item.label}
              cx="60"
              cy="60"
              r={radius}
              fill="none"
              stroke={item.accent}
              strokeWidth="13"
              strokeDasharray={`${Math.max(0, length - 1.5)} ${circumference}`}
              strokeDashoffset={-offset}
              strokeLinecap="round"
              opacity={item.value === 0 ? 0 : 1}
            />
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-2xl font-semibold tracking-tight text-[#e0e0e0]">{centerValue}</span>
          <span className="mt-0.5 text-[10px] font-medium uppercase tracking-[0.14em] text-[#858585]">
            {centerLabel}
          </span>
        </div>
      </div>
      <div className="grid w-full grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-1">
        {data.map((item) => (
          <div key={item.label} className="flex items-center justify-between gap-3 text-xs">
            <span className="flex min-w-0 items-center gap-2 text-[#9d9d9d]">
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: item.accent }} />
              <span className="truncate">{item.label}</span>
            </span>
            <span className="font-mono text-[#cccccc]">{formatNumber(item.value)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function BarList({
  data,
  valueLabel = "devices",
}: {
  data: { label: string; value: number; accent: string; meta?: string }[];
  valueLabel?: string;
}) {
  const max = Math.max(...data.map((item) => item.value), 1);
  return (
    <div className="space-y-3.5">
      {data.map((item) => (
        <div key={item.label} className="group">
          <div className="mb-1.5 flex items-baseline justify-between gap-3">
            <span className="truncate text-xs font-medium text-[#c8c8c8]">{item.label}</span>
            <span className="shrink-0 font-mono text-[11px] text-[#9d9d9d]">
              {formatNumber(item.value)} <span className="text-[#6e6e6e]">{valueLabel}</span>
              {item.meta ? <span className="ml-2 text-[#858585]">{item.meta}</span> : null}
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-[#333333]">
            <div
              className="h-full rounded-full transition-all duration-700"
              style={{ width: `${Math.max(2, (item.value / max) * 100)}%`, backgroundColor: item.accent }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

export function RiskBars({ data }: { data: { bucket: string; count: number; share: number }[] }) {
  const max = Math.max(...data.map((item) => item.count), 1);
  const colors: Record<string, string> = {
    Low: "#89d185",
    Medium: "#d7ba7d",
    High: "#ce9178",
    Critical: "#f48771",
  };
  return (
    <div className="flex h-40 items-end justify-around gap-2">
      {data.map((item) => (
        <div key={item.bucket} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2">
          <span className="font-mono text-xs text-[#c8c8c8]">{formatNumber(item.count)}</span>
          <div className="relative flex w-full max-w-12 flex-1 items-end overflow-hidden rounded-t-sm bg-[#333333]">
            <div
              className="w-full rounded-t-sm transition-all duration-700"
              style={{
                height: `${Math.max(3, (item.count / max) * 100)}%`,
                backgroundColor: colors[item.bucket] ?? "#858585",
              }}
            />
          </div>
          <div className="text-center">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9d9d9d]">{item.bucket}</div>
            <div className="font-mono text-[10px] text-[#6e6e6e]">{formatPercent(item.share)}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function Histogram({
  data,
  accent = "#75beff",
}: {
  data: { bucket: string; count: number }[];
  accent?: string;
}) {
  const max = Math.max(...data.map((item) => item.count), 1);
  return (
    <div className="flex h-36 items-end gap-1.5">
      {data.map((item) => (
        <div key={item.bucket} className="group flex h-full flex-1 flex-col items-center justify-end gap-2">
          <div className="relative flex w-full flex-1 items-end">
            <div
              className="w-full rounded-t-[3px] transition-all duration-700"
              style={{
                height: `${Math.max(2, (item.count / max) * 100)}%`,
                backgroundColor: accent,
              }}
            />
            <div className="pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 rounded border border-[#3c3c3c] bg-[#2d2d2d] px-1.5 py-0.5 font-mono text-[10px] text-[#cccccc] opacity-0 transition group-hover:opacity-100">
              {item.count}
            </div>
          </div>
          <span className="whitespace-nowrap font-mono text-[9px] text-[#6e6e6e]">{item.bucket}</span>
        </div>
      ))}
    </div>
  );
}

export function StackedPassFail({
  data,
}: {
  data: { label: string; pass: number; fail: number }[];
}) {
  return (
    <div className="space-y-4">
      {data.map((item) => {
        const total = item.pass + item.fail;
        const passShare = total ? (item.pass / total) * 100 : 0;
        return (
          <div key={item.label}>
            <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
              <span className="text-[#c8c8c8]">{item.label}</span>
              <span className="font-mono text-[11px] text-[#9d9d9d]">
                {formatPercent(passShare / 100, 1)} <span className="text-[#6e6e6e]">pass</span>
              </span>
            </div>
            <div className="flex h-2 overflow-hidden rounded-full bg-[#333333]">
              <div
                className="h-full bg-[#89d185] transition-all duration-700"
                style={{ width: `${passShare}%` }}
              />
              <div
                className="h-full bg-[#f48771] transition-all duration-700"
                style={{ width: `${100 - passShare}%` }}
              />
            </div>
            <div className="mt-1 flex justify-between font-mono text-[9px] text-[#6e6e6e]">
              <span>{item.pass} pass</span>
              <span>{item.fail} fail</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function LaneBars({
  data,
}: {
  data: { lane: number; utilization: number; devices: number }[];
}) {
  return (
    <div className="space-y-2.5">
      {data.map((lane) => (
        <div key={lane.lane} className="flex items-center gap-3">
          <span className="w-14 shrink-0 font-mono text-[10px] uppercase tracking-wider text-[#858585]">
            Lane {lane.lane.toString().padStart(2, "0")}
          </span>
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#333333]">
            <div
              className="h-full rounded-full bg-[#3794ff] transition-all duration-700"
              style={{ width: `${lane.utilization * 100}%` }}
            />
          </div>
          <span className="w-10 shrink-0 text-right font-mono text-[10px] text-[#9d9d9d]">
            {formatPercent(lane.utilization)}
          </span>
          <span className="w-14 shrink-0 text-right font-mono text-[10px] text-[#6e6e6e]">
            {lane.devices} jobs
          </span>
        </div>
      ))}
    </div>
  );
}

export function RadialGauge({
  value,
  max = 100,
  label,
  sublabel,
  color = "#75beff",
  size = 132,
}: {
  value: number;
  max?: number;
  label: string;
  sublabel?: string;
  color?: string;
  size?: number;
}) {
  const ratio = Math.min(1, Math.max(0, value / max));
  const radius = 46;
  const circumference = 2 * Math.PI * radius;
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
        <circle cx="60" cy="60" r={radius} fill="none" stroke="#333333" strokeWidth="9" />
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={`${circumference * ratio} ${circumference}`}
          style={{ transition: "stroke-dasharray 700ms ease" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-xl font-semibold tracking-tight text-[#e0e0e0]">{label}</span>
        {sublabel ? (
          <span className="mt-0.5 max-w-[80px] text-[9px] font-medium uppercase tracking-[0.14em] text-[#858585]">
            {sublabel}
          </span>
        ) : null}
      </div>
    </div>
  );
}
