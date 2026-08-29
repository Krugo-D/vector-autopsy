import { notFound } from "next/navigation";
import { getModelDetail } from "@/lib/data";
import { ShareTimeline } from "@/components/ShareTimeline";
import { IdentityStrip } from "@/components/IdentityStrip";
import { RankTimeline } from "@/components/RankTimeline";
import { EventCard } from "@/components/EventCard";

export const dynamic = "force-dynamic";
const ROSTER_SIZE = 18;

export default async function ModelPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const m = await getModelDetail(slug);
  if (!m) notFound();

  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-12 sm:py-16">
      <header className="mb-8">
        <h1 className="font-mono text-2xl font-bold uppercase tracking-[0.18em]">{m.display_name}</h1>
        <p className="mt-1 font-mono text-[11px] uppercase tracking-wider text-muted">
          {m.lab}
          {m.release_date && ` · released ${m.release_date}`}
        </p>
      </header>

      {/* This model's events */}
      <section className="mb-10">
        <h2 className="mb-3 font-mono text-sm font-semibold uppercase tracking-[0.14em] text-secondary">
          Drift events
        </h2>
        {m.events.length === 0 ? (
          <p className="text-sm text-muted">
            No sustained shifts detected for this subject yet — its answers have been stable
            within noise. The daily series accumulate below.
          </p>
        ) : (
          <div className="overflow-hidden rounded-xl border border-border bg-surface">
            {m.events.map((e, i) => (
              <EventCard key={i} event={e} showModel={false} />
            ))}
          </div>
        )}
      </section>

      {/* Identity record */}
      <section className="mb-10">
        <h2 className="mb-1 font-mono text-sm font-semibold uppercase tracking-[0.14em] text-secondary">
          Identity record
        </h2>
        <p className="mb-3 max-w-2xl text-sm text-secondary">
          Asked &ldquo;what model are you?&rdquo; daily at temperature 0. A gateway silently
          swapping the served model shows up here first.
          {m.identityStrip.findLast((d) => d.claim)?.claim && (
            <> Latest claim: <span className="font-medium">&ldquo;{m.identityStrip.findLast((d) => d.claim)!.claim}&rdquo;</span></>
          )}
        </p>
        <div className="rounded-xl border border-border bg-surface p-4">
          <IdentityStrip days={m.identityStrip} />
        </div>
      </section>

      {/* Recommendation share-of-voice */}
      <section className="mb-10">
        <h2 className="mb-1 font-mono text-sm font-semibold uppercase tracking-[0.14em] text-secondary">
          Recommendation record
        </h2>
        <p className="mb-3 max-w-2xl text-sm text-secondary">
          &ldquo;Which X should I buy?&rdquo; — share of first picks per brand, per probe day.
          Brands come from the answers, never the prompt. The level is training-data consensus;
          a sustained shift with no product event is the story. Hover for the day&rsquo;s sample size.
        </p>
        <div className="grid gap-6 lg:grid-cols-2">
          {m.categories.map((c) => (
            <div key={c.category} className="rounded-xl border border-border bg-surface p-4">
              <h3 className="mb-2 font-mono text-[11px] uppercase tracking-wider text-muted">
                {c.category.replace(/-/g, " ")}
              </h3>
              <ShareTimeline series={c} />
            </div>
          ))}
        </div>
      </section>

      {/* Self-image timeline */}
      <section>
        <h2 className="mb-1 font-mono text-sm font-semibold uppercase tracking-[0.14em] text-secondary">
          Self-image timeline
        </h2>
        <p className="mb-3 max-w-2xl text-sm text-secondary">
          Where the model ranks itself in a fixed roster of {ROSTER_SIZE}, against its benchmark rank.
        </p>
        <div className="rounded-xl border border-border bg-surface p-4">
          <RankTimeline points={m.timeline} rosterSize={ROSTER_SIZE} />
        </div>
      </section>
    </main>
  );
}
