// approve.ts <worker-id>
// 1. Snapshot the main bucket (rollback point)
// 2. Copy the draft from drafts/pending/<worker-id>.md → canon/answers/<worker-id>.md
// 3. Print snapshot id for record

import { PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { createBucketSnapshot } from "@tigrisdata/storage";
import { config, tigrisConfig, s3Root } from "./tigris-client.js";

async function main() {
  const workerId = process.argv[2];
  if (!workerId) {
    console.error("usage: npm run approve -- <worker-id>");
    process.exit(2);
  }

  const s3 = s3Root();

  console.log(`[approve] snapshotting ${config.bucket} before canon write...`);
  const tSnap = performance.now();
  await createBucketSnapshot(config.bucket, { name: `pre-canon-${workerId}-${Date.now()}`, config: tigrisConfig });
  console.log(`[approve] snapshot done in ${(performance.now() - tSnap).toFixed(0)}ms`);

  console.log(`[approve] copying draft → canon for ${workerId}`);
  const got = await s3.send(new GetObjectCommand({
    Bucket: config.bucket,
    Key: `drafts/pending/${workerId}.md`,
  }));
  const body = await got.Body!.transformToByteArray();
  await s3.send(new PutObjectCommand({
    Bucket: config.bucket,
    Key: `canon/answers/${workerId}.md`,
    Body: body,
    ContentType: "text/markdown",
  }));

  console.log(`[approve] done. ${workerId} promoted to s3://${config.bucket}/canon/answers/`);
}

main().catch((e) => {
  console.error("[approve] fatal:", e);
  process.exit(1);
});
