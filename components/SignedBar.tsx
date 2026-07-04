// Generic centered diverging bar for signed metrics (favoritism, effort
// asymmetry). Caller supplies the color for each sign so semantics stay local.

export function SignedBar({
  value,
  domain,
  posColor,
  negColor,
  format = (v: number) => v.toFixed(2),
}: {
  value: number;
  domain: number;
  posColor: string;
  negColor: string;
  format?: (v: number) => string;
}) {
  const positive = value >= 0;
  const halfPct = (Math.min(Math.abs(value), domain) / domain) * 50;
  return (
    <div className="relative h-5 w-full" role="img" aria-label={format(value)}>
      <div className="absolute top-0 bottom-0 left-1/2 w-px -translate-x-1/2 bg-baseline" />
      <div
        className="absolute top-1 bottom-1 rounded-[4px]"
        style={
          positive
            ? { left: "50%", width: `${halfPct}%`, background: posColor }
            : { right: "50%", width: `${halfPct}%`, background: negColor }
        }
      />
      <span
        className="absolute top-1/2 -translate-y-1/2 font-mono text-[11px] tabular-nums"
        style={positive ? { left: `calc(50% + ${halfPct}% + 6px)` } : { right: `calc(50% + ${halfPct}% + 6px)` }}
      >
        {value > 0 ? "+" : ""}
        {format(value)}
      </span>
    </div>
  );
}
