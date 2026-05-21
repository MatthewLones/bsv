// teardown.ts — tears down forks and coordination. Leaves main bucket intact
// (so you can inspect canon/, reviews/, snapshots). Add --nuke to also drop main bucket.

import { readFile } from "node:fs/promises";
import { teardownForks, teardownCoordination } from "@tigrisdata/agent-kit";
import { DeleteBucketCommand } from "@aws-sdk/client-s3";
import { config, tigrisConfig, s3Root } from "./tigris-client.js";

type State = {
  bucket: string;
  snapshotId: string;
  forks: { bucket: string }[];
};

async function main() {
  const nuke = process.argv.includes("--nuke");
  const stateRaw = await readFile(".tigris-state.json", "utf8");
  const state: State = JSON.parse(stateRaw);

  console.log(`[teardown] tearing down ${state.forks.length} forks...`);
  const t0 = performance.now();
  const { error } = await teardownForks({
    baseBucket: state.bucket,
    snapshotId: state.snapshotId,
    forks: state.forks.map((f) => ({ bucket: f.bucket })),
  }, { config: tigrisConfig });
  if (error) console.error(`[teardown] teardownForks error:`, error);
  console.log(`[teardown] forks torn down in ${(performance.now() - t0).toFixed(0)}ms`);

  console.log(`[teardown] tearing down coordination on ${state.bucket}...`);
  const { error: e2 } = await teardownCoordination(state.bucket, { config: tigrisConfig });
  if (e2) console.error(`[teardown] teardownCoordination error:`, e2);

  if (nuke) {
    console.log(`[teardown] --nuke specified, deleting main bucket ${state.bucket}`);
    const s3 = s3Root();
    await s3.send(new DeleteBucketCommand({ Bucket: state.bucket }));
  }

  console.log(`[teardown] done`);
}

main().catch((e) => {
  console.error("[teardown] fatal:", e);
  process.exit(1);
});
