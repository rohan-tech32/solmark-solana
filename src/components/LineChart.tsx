"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import CryptoIcon from "./CryptoIcon";

export interface ChartSeries {
  key: string;
  label: string;
  color: string;
  values: number[];
  /** Crypto symbol for the legend icon, for example PAXG, BTC, SOL. */
  iconSymbol?: string;
}

export type ChartRange = "1M" | "3M" | "6M" | "1Y";

const RANGES: { id: ChartRange; label: string; points: number }[] = [
  { id: "1M", label: "past month", points: 5 },
  { id: "3M", label: "past 3 months", points: 14 },
  { id: "6M", label: "past 6 months", points: 27 },
  { id: "1Y", label: "past year", points: Infinity },
];

interface Props {
  dates: string[];
  series: ChartSeries[];
  height?: number;
  formatValue: (v: number) => string;
  ariaLabel: string;
  /** Reports the visible period and each series percent for that period. */
  onRangeChange?: (range: ChartRange, periodLabel: string, pctByKey: Record<string, number>) => void;
}

/** Smooth SVG area chart in the Deep Aurora language: soft gradient fill,
 *  minimal grid, scrub crosshair with tooltip, direct end labels, tappable
 *  legend chips, and a range selector that slices and rebases the real
 *  weekly series to 100 at the start of the chosen period. */
export default function LineChart({ dates, series, height = 340, formatValue, ariaLabel, onRangeChange }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [range, setRange] = useState<ChartRange>("1Y");
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const gradientId = useId().replace(/[^A-Za-z0-9]/g, "");
  const [width, setWidth] = useState(760);
  useEffect(() => {
    const update = () => setWidth(window.innerWidth < 640 ? 400 : 760);
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  const mobile = width < 640;
  // Range and legend changes morph: values and axis tween from the frame on
  // screen to the new frame over 650ms instead of jumping or redrawing.
  const [frame, setFrame] = useState<{ values: Record<string, number[]>; min: number; max: number } | null>(null);
  const frameRef = useRef<{ values: Record<string, number[]>; min: number; max: number } | null>(null);
  const morphSigRef = useRef<string>("");
  const pad = { top: 18, right: mobile ? 68 : 118, bottom: 34, left: mobile ? 36 : 46 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;

  const rangeDef = RANGES.find((r) => r.id === range) ?? RANGES[3];
  const sliced = useMemo(() => {
    const count = Math.min(dates.length, rangeDef.points);
    const start = dates.length - count;
    const sliceDates = dates.slice(start);
    const sliceSeries = series.map((s) => {
      const raw = s.values.slice(start);
      const base = raw[0] || 100;
      const rebased = raw.map((v) => (v / base) * 100);
      return { ...s, values: rebased, pct: rebased[rebased.length - 1] - 100 };
    });
    return { dates: sliceDates, series: sliceSeries };
  }, [dates, series, rangeDef.points]);

  useEffect(() => {
    if (!onRangeChange) return;
    const pctByKey: Record<string, number> = {};
    for (const s of sliced.series) pctByKey[s.key] = s.pct;
    onRangeChange(range, rangeDef.label, pctByKey);
    // Parent stores these in state; only re-report when the period data moves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range, sliced]);

  const visible = sliced.series.filter((s) => !hidden.has(s.key));
  const { min: targetMin, max: targetMax } = useMemo(() => {
    let lo = Infinity;
    let hi = -Infinity;
    for (const s of visible) {
      for (const v of s.values) {
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
    }
    if (!Number.isFinite(lo)) return { min: 90, max: 110 };
    const span = Math.max(hi - lo, 4);
    return { min: lo - span * 0.1, max: hi + span * 0.12 };
  }, [visible]);

  const n = sliced.dates.length;
  useEffect(() => {
    const target = {
      values: Object.fromEntries(sliced.series.map((s) => [s.key, s.values])),
      min: targetMin,
      max: targetMax,
    };
    const sig = `${range}|${[...hidden].sort().join(",")}|${sliced.series.map((s) => s.key).join(",")}`;
    const from = frameRef.current;
    if (!from || morphSigRef.current === sig || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      morphSigRef.current = sig;
      frameRef.current = target;
      setFrame(target);
      return;
    }
    morphSigRef.current = sig;
    const sample = (values: number[] | undefined, t: number) => {
      if (!values || values.length === 0) return 100;
      if (values.length === 1) return values[0];
      const pos = t * (values.length - 1);
      const lo = Math.floor(pos);
      const hi = Math.min(values.length - 1, lo + 1);
      return values[lo] + (values[hi] - values[lo]) * (pos - lo);
    };
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 650);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = {
        values: Object.fromEntries(
          sliced.series.map((s) => [
            s.key,
            s.values.map((v, i) => {
              const startValue = sample(from.values[s.key], n <= 1 ? 0 : i / (n - 1));
              return startValue + (v - startValue) * eased;
            }),
          ]),
        ),
        min: from.min + (targetMin - from.min) * eased,
        max: from.max + (targetMax - from.max) * eased,
      };
      frameRef.current = next;
      setFrame(next);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // Morph only when range or hidden set changes; sig guards data refreshes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range, hidden]);
  const min = frame?.min ?? targetMin;
  const max = frame?.max ?? targetMax;
  const displayValues = (key: string, fallback: number[]) => {
    const values = frame?.values[key];
    return values && values.length === n ? values : fallback;
  };
  const x = (i: number) => pad.left + (n <= 1 ? innerW / 2 : (i / (n - 1)) * innerW);
  const y = (v: number) => pad.top + (1 - (v - min) / (max - min)) * innerH;
  const ticks = [0, 1 / 3, 2 / 3, 1].map((f) => min + f * (max - min));

  function smoothPath(values: number[]): string {
    if (values.length === 0) return "";
    const pts = values.map((v, i) => [x(i), y(v)] as const);
    if (pts.length < 3) return pts.map(([px, py], i) => `${i === 0 ? "M" : "L"}${px.toFixed(1)},${py.toFixed(1)}`).join(" ");
    let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(pts.length - 1, i + 2)];
      const c1x = p1[0] + (p2[0] - p0[0]) / 6;
      const c1y = p1[1] + (p2[1] - p0[1]) / 6;
      const c2x = p2[0] - (p3[0] - p1[0]) / 6;
      const c2y = p2[1] - (p3[1] - p1[1]) / 6;
      d += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
    }
    return d;
  }

  const endLabels = useMemo(() => {
    const labels = visible
      .map((s) => {
        const shown = displayValues(s.key, s.values);
        const last = shown[shown.length - 1] ?? 100;
        return { key: s.key, label: s.label, color: s.color, pct: s.pct, yPos: y(last) };
      })
      .sort((a, b) => a.yPos - b.yPos);
    const gap = mobile ? 22 : 36;
    for (let i = 1; i < labels.length; i++) {
      if (labels[i].yPos - labels[i - 1].yPos < gap) labels[i].yPos = labels[i - 1].yPos + gap;
    }
    const bottom = height - pad.bottom - 4;
    for (let i = labels.length - 1; i >= 0; i--) {
      if (labels[i].yPos > bottom) labels[i].yPos = bottom;
      if (i > 0 && labels[i].yPos - labels[i - 1].yPos < gap) labels[i - 1].yPos = labels[i].yPos - gap;
    }
    for (const label of labels) label.yPos = Math.max(pad.top + 10, label.yPos);
    return labels;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, min, max, height, mobile, frame]);

  function onPointer(e: React.PointerEvent) {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect || n === 0) return;
    const ratio = (e.clientX - rect.left) / rect.width;
    const svgX = ratio * width;
    const idx = Math.round(((svgX - pad.left) / innerW) * (n - 1));
    setHover(Math.max(0, Math.min(n - 1, idx)));
  }

  function toggle(key: string) {
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else if (next.size < sliced.series.length - 1) next.add(key);
      return next;
    });
  }

  const midDate = sliced.dates[Math.floor((n - 1) / 2)] ?? "";
  const fmtDate = (iso: string) => {
    const d = new Date(`${iso}T00:00:00`);
    return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-US", { month: "short", year: "numeric" });
  };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 pb-2">
        {sliced.series.map((s) => (
          <button
            key={s.key}
            type="button"
            data-testid={`legend-${s.key}`}
            aria-pressed={!hidden.has(s.key)}
            data-hidden={hidden.has(s.key)}
            className="legend-chip inline-flex items-center gap-2 px-3 py-1.5 text-sm font-bold"
            onClick={() => toggle(s.key)}
            title={hidden.has(s.key) ? `Show ${s.label}` : `Hide ${s.label}`}
          >
            {s.iconSymbol ? <CryptoIcon symbol={s.iconSymbol} size={20} /> : null}
            {s.label}
            <span className="num font-extrabold" style={{ color: s.pct >= 0 ? "#2ee6a8" : "#ff7a90" }}>
              {formatValue(s.pct + 100)}
            </span>
          </button>
        ))}
        <div className="range-track ml-auto inline-flex" role="group" aria-label="Chart period">
          {RANGES.map((r) => (
            <button
              key={r.id}
              type="button"
              data-testid={`chart-range-${r.id}`}
              aria-pressed={range === r.id}
              data-active={range === r.id}
              className="range-btn num px-3.5 py-1.5 text-[13px] font-extrabold"
              onClick={() => {
                setRange(r.id);
                setHover(null);
              }}
            >
              {r.id}
            </button>
          ))}
        </div>
      </div>
      <div
        ref={wrapRef}
        className="relative touch-pan-y"
        data-testid="line-chart"
        onPointerMove={onPointer}
        onPointerDown={onPointer}
        onPointerLeave={() => setHover(null)}
      >
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label={ariaLabel}>
          <defs>
            {sliced.series.map((s) => (
              <linearGradient key={s.key} id={`${gradientId}-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={s.color} stopOpacity="0.34" />
                <stop offset="100%" stopColor={s.color} stopOpacity="0" />
              </linearGradient>
            ))}
          </defs>
          {ticks.map((t, i) => (
            <g key={i}>
              <line x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} stroke="rgba(255,255,255,0.09)" strokeWidth="1" />
              <text
                x={pad.left - 8}
                y={y(t) + 4}
                textAnchor="end"
                fontSize={mobile ? 11 : 12}
                fontWeight="600"
                fill="#a49ad6"
                style={{ fontVariantNumeric: "tabular-nums" }}
              >
                {Math.round(t)}
              </text>
            </g>
          ))}
          {min < 100 && max > 100 && (
            <g>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={y(100)}
                y2={y(100)}
                stroke="rgba(255,255,255,0.35)"
                strokeWidth="1"
                strokeDasharray="5 5"
              />
              <text x={width - pad.right + 8} y={y(100) + 4} fontSize="11" fontWeight="600" fill="#a49ad6">
                Start 100
              </text>
            </g>
          )}
          {sliced.series.map((s) => {
            const shown = displayValues(s.key, s.values);
            const last = shown[shown.length - 1] ?? 100;
            const label = endLabels.find((l) => l.key === s.key);
            return (
              <g key={s.key} className="chart-series" data-hidden={hidden.has(s.key)}>
                <path
                  key={`area-${s.key}`}
                  className="chart-area"
                  d={`${smoothPath(shown)} L${x(n - 1).toFixed(1)},${(height - pad.bottom).toFixed(1)} L${x(0).toFixed(1)},${(height - pad.bottom).toFixed(1)} Z`}
                  fill={`url(#${gradientId}-${s.key})`}
                  stroke="none"
                />
                <path
                  key={`line-${s.key}`}
                  className="chart-line"
                  pathLength={1}
                  d={smoothPath(shown)}
                  fill="none"
                  stroke={s.color}
                  strokeWidth="2.8" style={{ filter: "drop-shadow(0 0 6px rgba(124,77,255,0.45))" }}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                <circle className="chart-live-halo" cx={x(n - 1)} cy={y(last)} r="5" fill="none" stroke={s.color} strokeWidth="1.5">
                  <animate attributeName="r" values="5;12;5" dur="2.4s" repeatCount="indefinite" />
                  <animate attributeName="stroke-opacity" values="0.7;0;0.7" dur="2.4s" repeatCount="indefinite" />
                </circle>
                <circle cx={x(n - 1)} cy={y(last)} r="4.5" fill={s.color} stroke="#ffffff" strokeWidth="2" />
                {label && (mobile ? (
                  <text
                    x={width - pad.right + 9}
                    y={label.yPos + 4}
                    fontSize="12.5"
                    fontWeight="800"
                    fill={label.color}
                    style={{ fontVariantNumeric: "tabular-nums" }}
                  >
                    {formatValue(label.pct + 100)}
                  </text>
                ) : (
                  <g>
                    <text x={width - pad.right + 12} y={label.yPos - 1} fontSize="13.5" fontWeight="800" fill="#f5f3ff">
                      {label.label}
                    </text>
                    <text
                      x={width - pad.right + 12}
                      y={label.yPos + 16}
                      fontSize="13.5"
                      fontWeight="800"
                      fill={label.color}
                      style={{ fontVariantNumeric: "tabular-nums" }}
                    >
                      {formatValue(label.pct + 100)}
                    </text>
                  </g>
                ))}
              </g>
            );
          })}
          {hover !== null && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={pad.top} y2={height - pad.bottom} stroke="#ffd166" strokeOpacity="0.45" strokeWidth="1.25" />
              {visible.map((s) => (
                <circle key={s.key} cx={x(hover)} cy={y(displayValues(s.key, s.values)[hover] ?? 100)} r="5" fill="#ffffff" stroke={s.color} strokeWidth="2.5" />
              ))}
            </g>
          )}
          <text x={pad.left} y={height - 8} fontSize="12" fontWeight="600" fill="#a49ad6">
            {fmtDate(sliced.dates[0] ?? "")}
          </text>
          <text x={pad.left + innerW / 2} y={height - 8} textAnchor="middle" fontSize="12" fontWeight="600" fill="#a49ad6">
            {fmtDate(midDate)}
          </text>
          <text x={width - pad.right} y={height - 8} textAnchor="end" fontSize="12" fontWeight="600" fill="#a49ad6">
            {fmtDate(sliced.dates[n - 1] ?? "")}
          </text>
        </svg>
        {hover !== null && (
          <div
            data-testid="chart-tooltip"
            className="chart-tooltip-anim pointer-events-none absolute top-1 z-10 min-w-[168px] rounded-2xl px-3.5 py-2.5 text-sm text-white"
            style={{
              left: `${Math.min(66, Math.max(1, (x(hover) / width) * 100))}%`,
              background: "rgba(27, 23, 64, 0.96)",
              boxShadow: "0 18px 40px rgba(27,23,64,0.32)",
            }}
          >
            <div className="num text-xs font-bold uppercase tracking-wide" style={{ color: "#a49ad6" }}>
              {sliced.dates[hover]}
            </div>
            {visible.map((s) => (
              <div key={s.key} className="mt-1 flex items-center justify-between gap-5">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <span className="inline-block h-2 w-2 rounded-full" style={{ background: s.color }} />
                  {s.label}
                </span>
                <span className="num font-extrabold">{formatValue(displayValues(s.key, s.values)[hover] ?? 100)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
