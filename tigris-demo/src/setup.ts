// One-shot setup: creates the main bucket with snapshots enabled, emits IAM
// policy artifacts, generates a webhook auth token, and prints next steps.
//
// What this does NOT do (intentional, per Tigris constraints):
//   - Create new access keys (Tigris IAM CreateAccessKey is dashboard-only)
//   - Attach IAM policies to keys (we don't have sub-key IDs yet)
//   - Configure the webhook (deferred to orchestrator after tunnel comes up)

import { createBucket } from "@tigrisdata/storage";
import { writeFile, mkdir } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { config, tigrisConfig } from "./tigris-client.js";
import { allPolicies, workerPolicyTemplate } from "./iam-policies.js";

async function main() {
  console.log(`[setup] Tigris endpoint: ${config.endpoint}`);
  console.log(`[setup] Main bucket: ${config.bucket}`);

  const t0 = performance.now();
  const { error } = await createBucket(config.bucket, { enableSnapshot: true, config: tigrisConfig });
  const dt = performance.now() - t0;

  if (error) {
    const msg = String((error as any)?.message || error);
    if (msg.toLowerCase().includes("already") || msg.toLowerCase().includes("exists")) {
      console.log(`[setup] Bucket already exists (ok). Took ${dt.toFixed(0)}ms`);
    } else {
      console.error("[setup] createBucket failed:", error);
      process.exit(1);
    }
  } else {
    console.log(`[setup] Bucket created in ${dt.toFixed(0)}ms`);
  }

  await mkdir("docs/iam-policies", { recursive: true });
  for (const [filename, policy] of Object.entries(allPolicies)) {
    await writeFile(`docs/iam-policies/${filename}`, JSON.stringify(policy, null, 2));
  }
  await writeFile(
    "docs/iam-policies/worker-policy-template.json",
    JSON.stringify(workerPolicyTemplate("<fork-bucket-name>"), null, 2),
  );
  console.log(`[setup] Wrote 4 IAM policy artifacts to docs/iam-policies/`);

  const token = process.env.WEBHOOK_BEARER_TOKEN || randomBytes(24).toString("hex");
  console.log(`\n[setup] Webhook bearer token: ${token}`);
  console.log(`[setup] (Save this in .env as WEBHOOK_BEARER_TOKEN)`);

  console.log(`\n[setup] Next steps:`);
  console.log(`  1. Add WEBHOOK_BEARER_TOKEN to .env`);
  console.log(`  2. In one terminal: npm run webhook  (starts tunnel + receiver)`);
  console.log(`  3. In another terminal: npm run orchestrate  (runs the demo)`);
}

main().catch((e) => {
  console.error("[setup] fatal:", e);
  process.exit(1);
});
