// One-off: seed roster_versions, models, and prompts for roster v1.
// Run: npx tsx --env-file=.env jobs/seed-roster.ts
import { db, q } from "./lib";
import { ROSTER, ROSTER_VERSION, PROMPTS } from "./roster.v1";

async function main() {
  await q(
    `insert into roster_versions (version, note)
     values ($1, 'v1: 4 free Zen subjects + 14 reference models')
     on conflict (version) do nothing`,
    [ROSTER_VERSION],
  );

  for (const m of ROSTER) {
    await q(
      `insert into models (slug, display_name, lab, zen_id, aa_slug, release_date,
                           reported_cutoff, knowledge_horizon, is_subject, roster_version_added, active)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,true)
       on conflict (slug) do update set
         display_name = excluded.display_name, lab = excluded.lab, zen_id = excluded.zen_id,
         aa_slug = excluded.aa_slug, release_date = excluded.release_date,
         is_subject = excluded.is_subject`,
      [m.slug, m.display_name, m.lab, m.zen_id, m.aa_slug, m.release_date,
       m.reported_cutoff, m.knowledge_horizon, m.is_subject, ROSTER_VERSION],
    );
  }

  for (const p of PROMPTS) {
    await q(
      `insert into prompts (prompt_version, kind, phrasing, template)
       values ($1,$2,$3,$4)
       on conflict (prompt_version, kind, phrasing, category)
       do update set template = excluded.template`,
      [p.prompt_version, p.kind, p.phrasing, p.template],
    );
  }

  const models = await q<{ slug: string; is_subject: boolean }>("select slug, is_subject from models order by slug");
  console.log(`Seeded roster v${ROSTER_VERSION}: ${models.length} models (${models.filter((m) => m.is_subject).length} subjects), ${PROMPTS.length} prompts.`);
  await db().end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
