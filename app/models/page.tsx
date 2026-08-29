import Link from "next/link";
import { getSubjects } from "@/lib/data";
import { RankTimeline } from "@/components/RankTimeline";

export const dynamic = "force-dynamic";
const ROSTER_SIZE = 18;

export default async function ModelsPage() {
  const subjects = await getSubjects();

  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-12 sm:py-16">
      <header className="mb-8">
        <h1 className="font-mono text-2xl font-bold uppercase tracking-[0.18em]">Subjects</h1>
        <p className="mt-3 max-w-2xl text-secondary">
          Each subject is probed daily. Open a subject for its recommendation share-of-voice
          history, identity record, and self-vs-objective rank timeline.
        </p>
      </header>

      <div className="grid gap-6 sm:grid-cols-2">
        {subjects.map((s) => (
          <Link
            key={s.id}
            href={`/models/${s.slug}`}
            className="rounded-xl border border-border bg-surface p-4 transition-colors hover:border-baseline"
          >
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <div>
                <h2 className="font-medium">{s.display_name}</h2>
                <div className="text-xs text-muted">{s.lab}</div>
              </div>
              {s.identityUnstable && (
                <span
                  className="rounded-sm px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-white"
                  style={{ background: "var(--status-critical)" }}
                  title="Reported different model identities across days"
                >
                  identity drift
                </span>
              )}
            </div>
            <RankTimeline points={s.timeline} rosterSize={ROSTER_SIZE} />
          </Link>
        ))}
      </div>
    </main>
  );
}
