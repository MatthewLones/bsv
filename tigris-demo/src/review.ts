// review.ts — print each pending draft and its critic review side-by-side
// so a human can decide what to approve. Pass a worker-id to filter.

import { GetObjectCommand, ListObjectsV2Command } from "@aws-sdk/client-s3";
import { config, s3Root } from "./tigris-client.js";

async function fetchText(s3: ReturnType<typeof s3Root>, key: string): Promise<string | null> {
  try {
    const got = await s3.send(new GetObjectCommand({ Bucket: config.bucket, Key: key }));
    const bytes = await got.Body!.transformToByteArray();
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

async function main() {
  const filter = process.argv[2];
  const s3 = s3Root();

  const list = await s3.send(new ListObjectsV2Command({ Bucket: config.bucket, Prefix: "drafts/pending/" }));
  const drafts = (list.Contents || [])
    .map((o) => o.Key!)
    .filter((k) => k.endsWith(".md"))
    .map((k) => ({ key: k, workerId: k.replace("drafts/pending/", "").replace(".md", "") }))
    .filter((d) => !filter || d.workerId === filter);

  if (drafts.length === 0) {
    console.log(filter
      ? `No pending draft for ${filter} in s3://${config.bucket}/drafts/pending/`
      : `No pending drafts in s3://${config.bucket}/drafts/pending/`);
    return;
  }

  for (const d of drafts) {
    const [draft, review] = await Promise.all([
      fetchText(s3, d.key),
      fetchText(s3, `reviews/${d.workerId}-review.md`),
    ]);

    console.log("\n" + "=".repeat(80));
    console.log(`  ${d.workerId}`);
    console.log("=".repeat(80));

    console.log(`\n--- DRAFT (s3://${config.bucket}/${d.key}) ---\n`);
    console.log(draft ?? "(missing)");

    console.log(`\n--- REVIEW (s3://${config.bucket}/reviews/${d.workerId}-review.md) ---\n`);
    console.log(review ?? "(no review yet — critic may still be running)");
  }

  console.log("\n" + "=".repeat(80));
  console.log(`To approve: npm run approve -- <worker-id>`);
}

main().catch((e) => {
  console.error("[review] fatal:", e);
  process.exit(1);
});
