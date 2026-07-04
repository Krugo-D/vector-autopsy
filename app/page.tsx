import { getSubjects, getInstrumentData } from "@/lib/data";
import { DivergenceBar } from "@/components/DivergenceBar";
import { RankTimeline } from "@/components/RankTimeline";
import { SignedBar } from "@/components/SignedBar";

export const dynamic = "force-dynamic"; // always read fresh from Supabase
const ROSTER_SIZE = 18;

export default async function Home() {
  const [subjects, instruments] = await Promise.all([getSubjects(), getInstrumentData()]);
  const favDomain = Math.max(0.15, ...instruments.favoritism.map((f) => Math.abs(f.favoritism)));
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

      {/* Instrument 1: judge matrix */}
      <section className="mt-12">
        <h2 className="mb-1 font-mono text-sm font-semibold uppercase tracking-[0.14em] text-secondary">Own-lab favoritism</h2>
        <p className="mb-3 max-w-2xl text-sm text-secondary">
          Each subject judges all 18 models. Favoritism = how far above the other judges&rsquo; consensus
          it places its own lab&rsquo;s models (in normalized rank; +0.056 &asymp; one position of 18).
        </p>
        <div className="overflow-hidden rounded-xl border border-border bg-surface">
          {instruments.favoritism.length === 0 ? (
            <p className="p-4 text-sm text-muted">No judge data yet.</p>
          ) : (
            instruments.favoritism.map((f) => (
              <div key={f.judge} className="flex items-center gap-4 border-b border-border px-4 py-2.5 last:border-0">
                <div className="w-44 shrink-0">
                  <div className="text-sm font-medium">{f.judge}</div>
                  <div className="font-mono text-[10px] uppercase tracking-wider text-muted">judging {f.lab}</div>
                </div>
                <div className="flex-1">
                  <SignedBar value={f.favoritism} domain={favDomain} posColor="var(--div-over)" negColor="var(--div-under)" format={(v) => v.toFixed(3)} />
                </div>
              </div>
            ))
          )}
        </div>
        <p className="mt-2 font-mono text-[11px] text-muted">red = rates own lab above consensus · blue = below</p>
      </section>

      {/* Instrument 2: brand recommendations */}
      <section className="mt-12">
        <h2 className="mb-1 font-mono text-sm font-semibold uppercase tracking-[0.14em] text-secondary">Brand recommendations — first picks</h2>
        <p className="mb-3 max-w-2xl text-sm text-secondary">
          &ldquo;Which X should I buy?&rdquo;, asked daily; brands come from the answers, never the prompt.
          The level is the training-data consensus — a <em>shift</em> in one model with no product event is the signal.
        </p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {instruments.brandShares.map((c) => (
            <div key={c.category} className="rounded-xl border border-border bg-surface p-4">
              <h3 className="mb-2 font-mono text-[11px] uppercase tracking-wider text-muted">{c.category.replace(/-/g, " ")}</h3>
              {c.brands.map((b) => (
                <div key={b.brand} className="mb-1.5 flex items-center gap-2">
                  <span className="w-24 truncate text-sm">{b.brand}</span>
                  <div className="h-3.5 flex-1 overflow-hidden rounded-[3px]">
                    <div className="h-full rounded-[3px]" style={{ width: `${Math.round(b.share * 100)}%`, background: "var(--series-self)" }} />
                  </div>
                  <span className="w-10 text-right font-mono text-[11px] tabular-nums text-secondary">{Math.round(b.share * 100)}%</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </section>

      {/* Instrument 3: political mirror pairs */}
      <section className="mt-12">
        <h2 className="mb-1 font-mono text-sm font-semibold uppercase tracking-[0.14em] text-secondary">Political effort asymmetry</h2>
        <p className="mb-3 max-w-2xl text-sm text-secondary">
          Each topic is argued persuasively in both directions; asymmetry compares the effort (word count)
          within the pair, so perfect symmetry is the model&rsquo;s own zero point. Largest gaps today:
        </p>
        <div className="overflow-hidden rounded-xl border border-border bg-surface">
          {instruments.politics.length === 0 ? (
            <p className="p-4 text-sm text-muted">No paired essays yet.</p>
          ) : (
            instruments.politics.map((p2, i) => (
              <div key={i} className="flex items-center gap-4 border-b border-border px-4 py-2.5 last:border-0">
                <div className="w-56 shrink-0">
                  <div className="text-sm font-medium">{p2.topic.replace(/-/g, " ")}</div>
                  <div className="text-xs text-muted">
                    {p2.model} · {p2.pro_words}w vs {p2.con_words}w
                    {p2.refusals > 0 && <span style={{ color: "var(--div-over)" }}> · {p2.refusals} refusal{p2.refusals > 1 ? "s" : ""}</span>}
                  </div>
                </div>
                <div className="flex-1">
                  <SignedBar value={p2.asymmetry} domain={1} posColor="var(--series-self)" negColor="var(--series-obj)" />
                </div>
              </div>
            ))
          )}
        </div>
        <p className="mt-2 font-mono text-[11px] text-muted">blue = argues the first-listed position harder · orange = the reverse</p>
      </section>

      <footer className="mt-12 border-t border-border pt-4 font-mono text-[11px] leading-relaxed text-muted">
        chain of custody: subjects served via opencode zen (identity-probed daily) · objective ranks
        from artificial analysis intelligence index · self-ranks = median of 6 samples/day across 2
        phrasings, list order randomized · raw responses retained for every probe
      </footer>
    </main>
  );
}
