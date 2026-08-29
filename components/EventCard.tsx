import Link from "next/link";
import type { FeedEvent } from "@/lib/data";

// One drift event: dated, attributed, with the raw before/after responses
// (the receipts) one click away. The feed is the product — every claim here
// must be checkable against stored raws.

const TYPE_META: Record<FeedEvent["type"], { label: string; color: string }> = {
  recommendation_shift: { label: "rec shift", color: "var(--series-self)" },
  identity_shift: { label: "identity", color: "var(--status-critical)" },
  refusal_onset: { label: "refusal", color: "var(--status-serious)" },
};

export function EventCard({ event, showModel = true }: { event: FeedEvent; showModel?: boolean }) {
  const meta = TYPE_META[event.type];
  const span = event.date === event.end_date ? event.date : `${event.date} → ${event.end_date}`;
  return (
    <article className="border-b border-border px-4 py-3 last:border-0">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="font-mono text-[11px] tabular-nums text-muted">{span}</span>
        <span
          className="rounded-sm px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-white"
          style={{ background: meta.color }}
        >
          {meta.label}
        </span>
        {showModel && (
          <Link href={`/models/${event.model_slug}`} className="text-sm font-medium underline-offset-2 hover:underline">
            {event.model_name}
          </Link>
        )}
      </div>
      <p className="mt-1 text-sm font-medium">{event.headline}</p>
      <p className="mt-0.5 text-sm text-secondary">{event.detail}</p>
      {event.receipts.length > 0 && (
        <details className="mt-1.5">
          <summary className="cursor-pointer font-mono text-[11px] uppercase tracking-wider text-muted hover:text-secondary">
            receipts — raw responses ({event.receipts.length})
          </summary>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {event.receipts.map((r, i) => (
              <div key={i} className="min-w-0 rounded-md border border-border bg-background p-2.5">
                <div className="mb-1 font-mono text-[10px] uppercase tracking-wider text-muted">{r.label}</div>
                <pre className="max-h-48 overflow-auto text-[11px] leading-relaxed whitespace-pre-wrap text-secondary">{r.raw}</pre>
              </div>
            ))}
          </div>
        </details>
      )}
    </article>
  );
}
