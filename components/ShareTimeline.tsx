"use client";

import { useState } from "react";
import type { CategorySeries } from "@/lib/data";

// Share-of-voice timeline for one (model, category): % of first picks per brand
// per probe day. Top 4 brands get categorical slots 1–4 in share order (color
// follows the brand for the life of the chart); everything else folds to
// "other" in gray. Light-mode slots are sub-3:1 on the surface, so identity is
// never color-alone: direct end labels + legend + hover tooltip (relief rule).

const W = 560;
const H = 200;
const PAD = { top: 14, right: 88, bottom: 24, left: 40 };
const plotW = W - PAD.left - PAD.right;
const plotH = H - PAD.top - PAD.bottom;

const SLOT_COLORS = ["var(--cat-1)", "var(--cat-2)", "var(--cat-3)", "var(--cat-4)"];
const OTHER_COLOR = "var(--cat-other)";

export function ShareTimeline({ series }: { series: CategorySeries }) {
  const [hover, setHover] = useState<number | null>(null);

  const days = series.days;
  if (days.length === 0) {
    return <div className="flex h-32 items-center justify-center text-sm text-muted">no samples yet</div>;
  }

  // series list: top brands in fixed slot order, then "other" if it ever appears
  const brands: { name: string; color: string }[] = series.topBrands.map((b, i) => ({
    name: b,
    color: SLOT_COLORS[i],
  }));
  const hasOther = days.some((d) =>
    Object.keys(d.brands).some((b) => !series.topBrands.includes(b)),
  );
  if (hasOther) brands.push({ name: "other", color: OTHER_COLOR });

  const share = (d: CategorySeries["days"][number], brand: string): number => {
    if (d.total === 0) return 0;
    if (brand === "other") {
      const top = series.topBrands.reduce((a, b) => a + (d.brands[b] ?? 0), 0);
      return (d.total - top) / d.total;
    }
    return (d.brands[brand] ?? 0) / d.total;
  };

  const n = days.length;
  const x = (i: number) => (n === 1 ? PAD.left + plotW / 2 : PAD.left + (i / (n - 1)) * plotW);
  const y = (s: number) => PAD.top + (1 - s) * plotH;

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`first-pick share over time: ${series.category}`}>
        {[0, 0.5, 1].map((g) => (
          <g key={g}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(g)} y2={y(g)} stroke="var(--gridline)" strokeWidth={1} />
            <text x={PAD.left - 6} y={y(g) + 4} textAnchor="end" fontSize={10} fill="var(--text-muted)" className="tabular-nums">
              {Math.round(g * 100)}%
            </text>
          </g>
        ))}

        {brands.map((b) => {
          const path = days.map((d, i) => `${i === 0 ? "M" : "L"}${x(i)},${y(share(d, b.name))}`).join(" ");
          return (
            <g key={b.name}>
              <path d={path} fill="none" stroke={b.color} strokeWidth={2} strokeLinejoin="round" />
              {days.map((d, i) => (
                <circle key={i} cx={x(i)} cy={y(share(d, b.name))} r={3} fill={b.color} stroke="var(--surface-1)" strokeWidth={2} />
              ))}
              {/* direct end label (relief rule for low-contrast light slots) */}
              <text x={x(n - 1) + 8} y={y(share(days[n - 1], b.name)) + 3.5} fontSize={10} fill={b.color} fontWeight={600}>
                {b.name.length > 12 ? b.name.slice(0, 11) + "…" : b.name}
              </text>
            </g>
          );
        })}

        {/* hover hit targets + crosshair */}
        {days.map((_, i) => (
          <rect
            key={i}
            x={x(i) - Math.max(12, plotW / n / 2)}
            y={PAD.top}
            width={Math.max(24, plotW / n)}
            height={plotH}
            fill="transparent"
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover((h) => (h === i ? null : h))}
          />
        ))}
        {hover != null && (
          <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={H - PAD.bottom} stroke="var(--baseline)" strokeWidth={1} strokeDasharray="3 3" />
        )}
      </svg>

      {hover != null && (
        <div
          className="pointer-events-none absolute -top-1 z-10 min-w-36 rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs shadow-sm"
          style={{ left: `${(x(hover) / W) * 100}%`, transform: "translateX(-50%)" }}
        >
          <div className="mb-0.5 font-medium tabular-nums">
            {days[hover].date} <span className="text-muted">· n={days[hover].total}</span>
          </div>
          {brands.map((b) => (
            <div key={b.name} className="flex items-center gap-1.5 tabular-nums">
              <span className="inline-block h-2 w-2 rounded-full" style={{ background: b.color }} />
              <span className="text-secondary">{b.name}</span>
              <span className="ml-auto">{Math.round(share(days[hover], b.name) * 100)}%</span>
            </div>
          ))}
        </div>
      )}

      {/* legend, in ink with colored dots */}
      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
        {brands.map((b) => (
          <span key={b.name} className="flex items-center gap-1.5 text-[11px] text-secondary">
            <span className="inline-block h-2 w-2 rounded-full" style={{ background: b.color }} />
            {b.name}
          </span>
        ))}
      </div>
    </div>
  );
}
