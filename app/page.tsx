import Link from "next/link";
import { getSubjects, getDriftFeed } from "@/lib/data";
import { EventCard } from "@/components/EventCard";
import { DivergenceBar } from "@/components/DivergenceBar";

export const dynamic = "force-dynamic"; // always read fresh from Postgres

export default async function Home() {
  const [subjects, feed] = await Promise.all([getSubjects(), getDriftFeed()]);
  const withLatest = subjects.filter((s) => s.latest?.divergence != null);
  const domain = Math.max(5, ...withLatest.map((s) => Math.abs(s.latest!.divergence!)));

  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-12 sm:py-16">
      <header className="mb-10">
        <h1 className="font-mono text-2xl font-bold uppercase tracking-[0.18em] sm:text-3xl">
          Drift events
        </h1>
        <p className="mt-3 max-w-2xl text-secondary">
          The same questions, asked of the same models, every day — recommendations, identity,
          political willingness. When an answer <em>changes</em> with no announced model update,
          it becomes an event here, with the raw before/after responses attached. Levels are
          training-data consensus; sustained change is the signal.
        </p>
        <p className="mt-3 font-mono text-[11px] uppercase tracking-wider text-muted">
          probe cadence: daily 06:00 utc · events require a 3+ day sustained shift · every claim
          has receipts
        </p>
      </header>

      {/* The feed */}
      <section className="mb-12">
        <h2 className="mb-3 font-mono text-sm font-semibold uppercase tracking-[0.14em] text-secondary">
          Event log
        </h2>
        {feed.length === 0 ? (
          <div className="rounded-xl border border-border bg-surface p-6">
            <p className="text-sm text-secondary">
              No drift events detected yet — that is the expected state. The dataset is young and
              the detectors demand a sustained multi-day shift before anything appears here
              (a debunked event would cost more than ten missed ones). The series accumulate
              daily either way.
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-border bg-surface">
            {feed.map((e, i) => (
              <EventCard key={i} event={e} />
            ))}
          </div>
        )}
      </section>

      {/* Subjects snapshot */}
      <section>
        <h2 className="mb-3 font-mono text-sm font-semibold uppercase tracking-[0.14em] text-secondary">
          Subjects — latest scan
        </h2>
        <div className="overflow-hidden rounded-xl border border-border bg-surface">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left font-mono text-[10px] uppercase tracking-wider text-muted">
                <th className="px-4 py-2.5 font-medium">Subject</th>
                <th className="px-4 py-2.5 font-medium">Latest self-ID</th>
                <th className="hidden px-4 py-2.5 font-medium sm:table-cell">Divergence</th>
              </tr>
            </thead>
            <tbody>
              {subjects.map((s) => (
                <tr key={s.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3">
                    <Link href={`/models/${s.slug}`} className="font-medium underline-offset-2 hover:underline">
                      {s.display_name}
                    </Link>
                    <div className="text-xs text-muted">{s.lab}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="text-xs text-secondary">
                      {s.identities[0]?.parsed?.model ? `“${s.identities[0].parsed.model}”` : "—"}
                    </span>
                    {s.identityUnstable && (
                      <span
                        className="ml-2 rounded-sm px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-white"
                        style={{ background: "var(--status-critical)" }}
                      >
                        drift
                      </span>
                    )}
                  </td>
                  <td className="hidden px-4 py-3 sm:table-cell">
                    {s.latest?.divergence != null ? (
                      <div className="w-40 sm:w-56">
                        <DivergenceBar divergence={s.latest.divergence} domain={domain} />
                      </div>
                    ) : (
                      <span className="text-xs text-muted">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 font-mono text-[11px] text-muted">
          click a subject for its full history: recommendation shares, identity record, rank timeline
        </p>
      </section>
    </main>
  );
}
