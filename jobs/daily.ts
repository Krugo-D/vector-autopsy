// Railway cron entrypoint: objective benchmarks first, then the probe suite.
// Runs both as child steps so a benchmark failure doesn't block probes.
import { spawnSync } from "child_process";

let failed = false;
for (const script of ["jobs/fetch-benchmarks.ts", "jobs/run-probes.ts"]) {
  console.log(`\n=== ${script} ===`);
  const r = spawnSync("npx", ["tsx", script], { stdio: "inherit" });
  if (r.status !== 0) {
    console.error(`${script} exited with ${r.status}`);
    failed = true;
  }
}
process.exit(failed ? 1 : 0);
