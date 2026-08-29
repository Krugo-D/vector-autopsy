// One-off: roster v3 — add an OpenAI mini-tier model as a daily probed subject,
// served via OpenAI's own API under the data-sharing complimentary-tokens
// program ("share inputs/outputs for training" toggle in the org's data
// controls; mini/nano bucket = 2.5M free tokens/day, the suite needs well
// under that). Methodology note: this endpoint's traffic is training-shared by
// construction — we measure the model under the exact serving terms that
// cost-sensitive products use, and our probes are public methodology anyway.
//
// Adding a NEW model row changes every ranking list compositionally, hence the
// roster_version bump (METHODOLOGY.md §10).
//
// PREREQUISITES:
//   1. OpenAI org opted into data sharing (platform.openai.com → Settings →
//      Data controls → Sharing) and Tier 1 unlocked (one-time $5 credit buy).
//   2. OPENAI_API_KEY in .env and on the Railway cron service.
//   3. OPENAI_SUBJECT_ID set to the exact API model id to probe — pick the
//      current mini model listed as eligible for complimentary tokens on the
//      data-sharing settings page (verify with: curl -s
//      https://api.openai.com/v1/models -H "Authorization: Bearer $OPENAI_API_KEY").
//
// Run: OPENAI_SUBJECT_ID=<model-id> npx tsx --env-file=.env jobs/promote-openai.ts
// First targeted batch (verifies params/temperature work before the 06:00 run):
//   SUBJECTS=<slug printed by this script> npx tsx --env-file=.env jobs/run-probes.ts
import { db, q } from "./lib";

async function main() {
  const apiId = process.env.OPENAI_SUBJECT_ID;
  if (!apiId) {
    console.error(
      "Set OPENAI_SUBJECT_ID to the OpenAI API model id to probe (e.g. the current mini model\n" +
      "eligible for complimentary data-sharing tokens). See the prerequisites in this file's header.",
    );
    process.exit(1);
  }
  const slug = apiId.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  // display name: "gpt-5.4-mini" -> "GPT-5.4 Mini"
  const displayName = apiId
    .split(/[\s-]+/)
    .map((w) => (/^gpt/i.test(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)))
    .join(" ");

  await q(
    `insert into roster_versions (version, note) values (4,
       'v4: ${slug} added as subject via OpenAI API (data-sharing free tokens); joins every ranking list')
     on conflict (version) do nothing`,
  );
  await q(
    `insert into models (slug, display_name, lab, provider, zen_id, is_subject, active, roster_version_added)
     values ($1, $2, 'OpenAI', 'openai', $3, true, true, 4)
     on conflict (slug) do update
       set provider = 'openai', zen_id = excluded.zen_id, is_subject = true, active = true`,
    [slug, displayName, apiId],
  );
  console.log(await q("select slug, display_name, provider, zen_id from models where is_subject order by slug"));
  console.log(`\nNext: SUBJECTS=${slug} npx tsx --env-file=.env jobs/run-probes.ts`);
  await db().end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
