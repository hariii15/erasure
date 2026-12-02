"use client";

import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { Lifecycle } from "@/lib/api";

export function Panel({
  title,
  subtitle,
  action,
  icon,
  children,
  className,
  bodyClassName,
}: {
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section
      className={cn(
        "relative overflow-hidden rounded-lg border border-[#333333] bg-[#252526]",
        className,
      )}
    >
      {title ? (
        <header className="flex items-start justify-between gap-4 border-b border-[#333333] px-5 py-3.5">
          <div className="flex min-w-0 items-start gap-3">
            {icon ? (
              <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-md border border-[#3c3c3c] bg-[#2d2d2d] text-[#9d9d9d]">
                {icon}
              </span>
            ) : null}
            <div className="min-w-0">
              <h2 className="truncate text-[12px] font-semibold uppercase tracking-[0.12em] text-[#cccccc]">
                {title}
              </h2>
              {subtitle ? <p className="mt-0.5 text-xs text-[#858585]">{subtitle}</p> : null}
            </div>
          </div>
          {action}
        </header>
      ) : null}
      <div className={cn("p-5", bodyClassName)}>{children}</div>
    </section>
  );
}

const badgeTones: Record<string, string> = {
  cyan: "border-[#3794ff]/40 bg-[#3794ff]/10 text-[#75beff]",
  green: "border-[#89d185]/40 bg-[#89d185]/10 text-[#89d185]",
  amber: "border-[#d7ba7d]/40 bg-[#d7ba7d]/10 text-[#d7ba7d]",
  rose: "border-[#f48771]/40 bg-[#f48771]/10 text-[#f48771]",
  violet: "border-[#c586c0]/40 bg-[#c586c0]/10 text-[#c586c0]",
  slate: "border-[#3c3c3c] bg-[#2d2d2d] text-[#c8c8c8]",
};

export function Badge({
  children,
  tone = "slate",
  className,
}: {
  children: ReactNode;
  tone?: keyof typeof badgeTones | string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.1em]",
        badgeTones[tone] ?? badgeTones.slate,
        className,
      )}
    >
      {children}
    </span>
  );
}

const lifecycleTone: Record<Lifecycle, string> = {
  Reuse: "green",
  Refurbish: "cyan",
  Recycle: "amber",
  Quarantine: "rose",
};

export function LifecycleBadge({ lifecycle }: { lifecycle: Lifecycle }) {
  return <Badge tone={lifecycleTone[lifecycle]}>{lifecycle}</Badge>;
}

const riskTone: Record<string, string> = {
  Low: "green",
  Medium: "amber",
  High: "amber",
  Critical: "rose",
};

export function RiskBadge({ bucket }: { bucket: string }) {
  return <Badge tone={riskTone[bucket] ?? "slate"}>{bucket} risk</Badge>;
}

export function StatCard({
  label,
  value,
  unit,
  sub,
  icon,
  accent = "#75beff",
}: {
  label: string;
  value: string;
  unit?: string;
  sub?: string;
  icon: ReactNode;
  accent?: string;
}) {
  return (
    <div className="group relative overflow-hidden rounded-lg border border-[#333333] bg-[#252526] p-4 transition-colors hover:border-[#4a4a4a]">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#858585]">{label}</span>
        <span style={{ color: accent }}>{icon}</span>
      </div>
      <div className="mt-3 flex items-baseline gap-1.5">
        <span className="text-2xl font-semibold tracking-tight text-[#e0e0e0]">{value}</span>
        {unit ? <span className="text-xs font-medium text-[#858585]">{unit}</span> : null}
      </div>
      {sub ? <p className="mt-1 text-[11px] text-[#858585]">{sub}</p> : null}
    </div>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  columns = 2,
}: {
  options: { value: T; label: string; hint?: string }[];
  value: T;
  onChange: (value: T) => void;
  columns?: number;
}) {
  return (
    <div
      className="grid gap-1 rounded-md border border-[#333333] bg-[#1e1e1e] p-1"
      style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            className={cn(
              "rounded border px-2.5 py-1.5 text-[11px] font-medium transition-colors",
              active
                ? "border-[#3c3c3c] bg-[#2d2d2d] text-[#e0e0e0]"
                : "border-transparent text-[#858585] hover:bg-[#2a2a2a] hover:text-[#cccccc]",
            )}
            title={option.hint}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function SliderField({
  label,
  value,
  display,
  min,
  max,
  step,
  onChange,
  hint,
}: {
  label: string;
  value: number;
  display: string;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  hint?: string;
}) {
  const progress = ((value - min) / (max - min)) * 100;
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <label className="text-[11px] font-medium text-[#9d9d9d]">{label}</label>
        <span className="font-mono text-xs text-[#75beff]">{display}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="sc-range w-full"
        style={{ "--range-progress": `${progress}%` } as CSSProperties}
      />
      {hint ? <p className="mt-1.5 text-[10px] leading-relaxed text-[#6e6e6e]">{hint}</p> : null}
    </div>
  );
}

export function NumberField({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  suffix,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  suffix?: string;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[11px] font-medium text-[#9d9d9d]">{label}</span>
      <span className="relative flex items-center">
        <input
          type="number"
          value={Number.isFinite(value) ? value : 0}
          min={min}
          max={max}
          step={step}
          onChange={(event) => {
            const next = Number(event.target.value);
            if (Number.isFinite(next)) onChange(Math.min(max, Math.max(min, next)));
          }}
          className="h-10 w-full rounded-md border border-[#3c3c3c] bg-[#1e1e1e] px-3 pr-12 font-mono text-sm text-[#cccccc] outline-none transition-colors focus:border-[#3794ff]"
        />
        {suffix ? (
          <span className="pointer-events-none absolute right-3 text-[10px] uppercase tracking-wider text-[#6e6e6e]">
            {suffix}
          </span>
        ) : null}
      </span>
    </label>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent",
        className,
      )}
      aria-label="Loading"
    />
  );
}

export function EmptyState({
  icon,
  title,
  description,
}: {
  icon: ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="flex min-h-64 flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-[#3c3c3c] bg-[#252526] p-8 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-full border border-[#3c3c3c] bg-[#2d2d2d] text-[#858585]">
        {icon}
      </span>
      <div>
        <p className="text-sm font-medium text-[#cccccc]">{title}</p>
        <p className="mt-1 max-w-sm text-xs leading-relaxed text-[#858585]">{description}</p>
      </div>
    </div>
  );
}
