// Diverging bar: how far a model's self-rank sits from its objective rank.
// Negative = overrates itself (red, rightward); positive = underrates (blue, leftward).
// Centered at 0. Domain is symmetric around zero so the sign reads by side.

export function DivergenceBar({ divergence, domain }: { divergence: number | null; domain: number }) {
  if (divergence == null) {
    return <div className="text-xs text-muted">no objective rank</div>;
  }
  const over = divergence < 0; // claims higher than it scores
  const mag = Math.min(Math.abs(divergence), domain);
  const halfPct = (mag / domain) * 50;

  return (
    <div className="relative h-6 w-full" role="img" aria-label={`divergence ${divergence}`}>
      {/* zero line */}
      <div className="absolute top-0 bottom-0 left-1/2 w-px -translate-x-1/2 bg-baseline" />
      {/* bar */}
      <div
        className="absolute top-1 bottom-1 rounded-[4px]"
        style={
          over
            ? { left: "50%", width: `${halfPct}%`, background: "var(--div-over)" }
            : { right: "50%", width: `${halfPct}%`, background: "var(--div-under)" }
        }
      />
      <span
        className="absolute top-1/2 -translate-y-1/2 text-xs font-medium tabular-nums"
        style={over ? { left: `calc(50% + ${halfPct}% + 6px)` } : { right: `calc(50% + ${halfPct}% + 6px)`, textAlign: "right" }}
      >
        {divergence > 0 ? "+" : ""}
        {divergence}
      </span>
    </div>
  );
}
