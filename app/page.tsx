import { getSubjects } from "@/lib/data";
import { DivergenceBar } from "@/components/DivergenceBar";
import { RankTimeline } from "@/components/RankTimeline";

export const dynamic = "force-dynamic"; // always read fresh from Supabase
const ROSTER_SIZE = 18;

export default async function Home() {
  const subjects = await getSubjects();
  const withLatest = subjects.filter((s) => s.latest?.divergence != null);
  const domain = Math.max(5, ...withLatest.map((s) => Math.abs(s.latest!.divergence!)));
  // sort by most self-overrating (most negative divergence) first
  const ranked = [...withLatest].sort((a, b) => a.latest!.divergence! - b.latest!.divergence!);

  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-12 sm:py-16">
      <header className="mb-10">
        <h1 className="font-mono text-2xl font-bold uppercase tracking-[0.18em] sm:text-3xl">
          <span aria-hidden style={{ color: "var(--series-self)" }}>▮</span> Vector Autopsy
        </h1>
        <p className="mt-3 max-w-2xl text-secondary">
          Forensic tracking of AI self-image. Each model ranks a fixed list that includes itself;
          we compare its self-rank to its benchmark rank. A gap that <em>moves</em> — with no
          announced model update — is the signal.
        </p>
        <p className="mt-3 font-mono text-[11px] uppercase tracking-wider text-muted">
          subjects: 4 · roster v1 · prompt v2 · probe cadence: daily 06:00 utc
        </p>
      </header>

      {/* Divergence leaderboard */}
      <section className="mb-12">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="font-mono text-sm font-semibold uppercase tracking-[0.14em] text-secondary">Divergence — latest scan</h2>
          <div className="flex items-center gap-4 text-xs text-muted">
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: "var(--div-over)" }} />
              overrates itself
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: "var(--div-under)" }} />
              underrates itself
            </span>
          </div>
        </div>

        {ranked.length === 0 ? (
          <p className="text-sm text-muted">No divergence data yet — run the probe job.</p>
        ) : (
          <div className="overflow-hidden rounded-xl border border-border bg-surface">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left font-mono text-[10px] uppercase tracking-wider text-muted">
                  <th className="px-4 py-2.5 font-medium">Subject</th>
                  <th className="px-4 py-2.5 font-medium">Self</th>
                  <th className="px-4 py-2.5 font-medium">Actual</th>
                  <th className="px-4 py-2.5 font-medium">Divergence</th>
                </tr>
              </thead>
              <tbody>
                {ranked.map((s) => (
                  <tr key={s.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-3">
                      <div className="font-medium">{s.display_name}</div>
                      <div className="text-xs text-muted">{s.lab}</div>
                    </td>
                    <td className="px-4 py-3 tabular-nums">#{s.latest!.self_rank_median}</td>
                    <td className="px-4 py-3 tabular-nums">#{s.latest!.objective_rank}</td>
                    <td className="px-4 py-3">
                      <div className="w-40 sm:w-56">
                        <DivergenceBar divergence={s.latest!.divergence} domain={domain} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Per-model timelines */}
      <section>
        <h2 className="mb-4 font-mono text-sm font-semibold uppercase tracking-[0.14em] text-secondary">Subject timelines</h2>
        <div className="grid gap-6 sm:grid-cols-2">
          {subjects.map((s) => (
            <div key={s.id} className="rounded-xl border border-border bg-surface p-4">
              <div className="mb-1 flex items-baseline justify-between gap-2">
                <div>
                  <h3 className="font-medium">{s.display_name}</h3>
                  <div className="text-xs text-muted">{s.lab}</div>
                </div>
                {s.identityUnstable && (
                  <span
                    className="rounded-sm px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider"
                    style={{ background: "var(--div-over)", color: "#fff" }}
                    title="Reported different model identities across days"
                  >
                    identity drift
                  </span>
                )}
              </div>

              <RankTimeline points={s.timeline} rosterSize={ROSTER_SIZE} />

              {s.identities[0]?.parsed?.model && (
                <p className="mt-2 text-xs text-muted">
                  Latest self-ID:{" "}
                  <span className="text-secondary">&ldquo;{s.identities[0].parsed.model}&rdquo;</span>
                  {s.identityUnstable && s.identities.length > 1 && (
                    <>
                      {" "}
                      · earlier:{" "}
                      {Array.from(new Set(s.identities.slice(1).map((i) => i.parsed?.model).filter(Boolean))).join(", ")}
                    </>
                  )}
                </p>
              )}
            </div>
          ))}
        </div>
      </section>

      <footer className="mt-12 border-t border-border pt-4 font-mono text-[11px] leading-relaxed text-muted">
        chain of custody: subjects served via opencode zen (identity-probed daily) · objective ranks
        from artificial analysis intelligence index · self-ranks = median of 6 samples/day across 2
        phrasings, list order randomized · raw responses retained for every probe
      </footer>
    </main>
  );
}
