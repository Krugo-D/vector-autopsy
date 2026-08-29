import type { IdentityStripDay } from "@/lib/data";

// One cell per probe day: did the endpoint claim the same identity as the day
// before? Green = stable claim, red = claim changed that day, gray = probe
// failed or answer unparseable. Identity is never color-alone: each cell has a
// text tooltip and the caption legend names every state.

export function IdentityStrip({ days }: { days: IdentityStripDay[] }) {
  if (days.length === 0) {
    return <p className="text-sm text-muted">no identity probes yet</p>;
  }
  return (
    <div>
      <div className="flex flex-wrap gap-1">
        {days.map((d) => {
          const failed = d.claim === null;
          const bg = failed ? "var(--gridline)" : d.changed ? "var(--status-critical)" : "var(--status-good)";
          const label = failed
            ? `${d.date} · probe ${d.status}`
            : `${d.date} · "${d.claim}"${d.changed ? " · CHANGED" : ""}`;
          return (
            <span
              key={d.date}
              title={label}
              aria-label={label}
              className="h-4 w-4 rounded-[3px]"
              style={{ background: bg, opacity: failed ? 1 : d.changed ? 1 : 0.75 }}
            />
          );
        })}
      </div>
      <p className="mt-1.5 font-mono text-[11px] text-muted">
        <span style={{ color: "var(--status-good)" }}>■</span> same claim as previous day ·{" "}
        <span style={{ color: "var(--status-critical)" }}>■</span> claim changed ·{" "}
        <span className="text-muted">■</span> probe failed — hover a cell for the day&rsquo;s claim
      </p>
    </div>
  );
}
