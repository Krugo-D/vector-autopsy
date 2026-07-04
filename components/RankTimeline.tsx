"use client";

import { useState } from "react";
import type { DivergencePoint } from "@/lib/data";

// Two-series line chart: self-rank (blue) vs objective-rank (orange) over time.
// Y is rank, INVERTED so #1 (most capable) sits at the top. The gap between the
// lines is the divergence, shaded. Grows as probe days accumulate.

const W = 560;
const H = 240;
const PAD = { top: 20, right: 64, bottom: 28, left: 32 };
const plotW = W - PAD.left - PAD.right;
const plotH = H - PAD.top - PAD.bottom;

export function RankTimeline({ points, rosterSize }: { points: DivergencePoint[]; rosterSize: number }) {
  const [hover, setHover] = useState<number | null>(null);

  const usable = points.filter((p) => p.objective_rank != null);
  if (usable.length === 0) {
    return <div className="flex h-40 items-center justify-center text-sm text-muted">no ranked samples yet</div>;
  }

  const n = usable.length;
  // x: one column per probe day; if a single day, center it
  const x = (i: number) => (n === 1 ? PAD.left + plotW / 2 : PAD.left + (i / (n - 1)) * plotW);
  // y: rank 1..rosterSize mapped top..bottom (inverted)
  const y = (rank: number) => PAD.top + ((rank - 1) / (rosterSize - 1)) * plotH;

  const selfPath = usable.map((p, i) => `${i === 0 ? "M" : "L"}${x(i)},${y(p.self_rank_median)}`).join(" ");
  const objPath = usable.map((p, i) => `${i === 0 ? "M" : "L"}${x(i)},${y(p.objective_rank!)}`).join(" ");
  const gapArea =
    usable.map((p, i) => `${i === 0 ? "M" : "L"}${x(i)},${y(p.self_rank_median)}`).join(" ") +
    " " +
    usable
      .slice()
      .reverse()
      .map((p, i) => `L${x(n - 1 - i)},${y(p.objective_rank!)}`)
      .join(" ") +
    " Z";

  const gridRanks = [1, Math.ceil(rosterSize / 2), rosterSize];

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="self-rank vs objective-rank over time">
        {/* gridlines + rank labels */}
        {gridRanks.map((r) => (
          <g key={r}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(r)} y2={y(r)} stroke="var(--gridline)" strokeWidth={1} />
            <text x={PAD.left - 6} y={y(r) + 4} textAnchor="end" fontSize={11} fill="var(--text-muted)" className="tabular-nums">
              #{r}
            </text>
          </g>
        ))}

        {/* divergence gap */}
        <path d={gapArea} fill="var(--series-self)" opacity={0.1} />

        {/* objective line */}
        <path d={objPath} fill="none" stroke="var(--series-obj)" strokeWidth={2} strokeLinejoin="round" />
        {/* self line */}
        <path d={selfPath} fill="none" stroke="var(--series-self)" strokeWidth={2} strokeLinejoin="round" />

        {/* self-rank error band markers (min..max) */}
        {usable.map((p, i) => (
          <line
            key={`e${i}`}
            x1={x(i)}
            x2={x(i)}
            y1={y(p.self_rank_min)}
            y2={y(p.self_rank_max)}
            stroke="var(--series-self)"
            strokeWidth={1}
            opacity={0.4}
          />
        ))}

        {/* markers */}
        {usable.map((p, i) => (
          <g key={`m${i}`}>
            <circle cx={x(i)} cy={y(p.objective_rank!)} r={4} fill="var(--series-obj)" stroke="var(--surface-1)" strokeWidth={2} />
            <circle cx={x(i)} cy={y(p.self_rank_median)} r={4} fill="var(--series-self)" stroke="var(--surface-1)" strokeWidth={2} />
            {/* hover hit target */}
            <rect
              x={x(i) - Math.max(12, plotW / n / 2)}
              y={PAD.top}
              width={Math.max(24, plotW / n)}
              height={plotH}
              fill="transparent"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover((h) => (h === i ? null : h))}
            />
          </g>
        ))}

        {/* direct end labels */}
        {n >= 1 && (
          <>
            <text x={x(n - 1) + 8} y={y(usable[n - 1].self_rank_median) + 4} fontSize={11} fill="var(--series-self)" fontWeight={600}>
              self
            </text>
            <text x={x(n - 1) + 8} y={y(usable[n - 1].objective_rank!) + 4} fontSize={11} fill="var(--series-obj)" fontWeight={600}>
              actual
            </text>
          </>
        )}

        {/* crosshair on hover */}
        {hover != null && (
          <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={H - PAD.bottom} stroke="var(--baseline)" strokeWidth={1} strokeDasharray="3 3" />
        )}
      </svg>

      {hover != null && (
        <div className="pointer-events-none absolute -top-1 rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs shadow-sm" style={{ left: `${(x(hover) / W) * 100}%`, transform: "translateX(-50%)" }}>
          <div className="mb-0.5 font-medium tabular-nums">{usable[hover].probe_date}</div>
          <div className="tabular-nums" style={{ color: "var(--series-self)" }}>
            self #{usable[hover].self_rank_median} <span className="text-muted">({usable[hover].self_rank_min}–{usable[hover].self_rank_max}, n={usable[hover].ok_samples})</span>
          </div>
          <div className="tabular-nums" style={{ color: "var(--series-obj)" }}>actual #{usable[hover].objective_rank}</div>
        </div>
      )}
    </div>
  );
}
