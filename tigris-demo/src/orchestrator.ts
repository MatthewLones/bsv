// Orchestrator: runs the full demo flow end-to-end.
//   1. Upload seed papers to main bucket (simulates ingestion agent's output)
//   2. createForks(main, N) → N scoped forks
//   3. For each fork: spawn headless `claude -p` worker with that fork's creds
//   4. Wait for workers; copy each draft from fork → main drafts/pending/
//   5. Webhook fires on each copy; receiver spawns critic
//   6. Wait for all reviews to appear; print summary and stop
//
// State is written to .tigris-state.json so approve.ts/teardown.ts can pick up.

import { spawn } from "node:child_process";
import { readFile, writeFile, readdir } from "node:fs/promises";
import { PutObjectCommand, GetObjectCommand, ListObjectsV2Command } from "@aws-sdk/client-s3";
import { createForks } from "@tigrisdata/agent-kit";
import { config, tigrisConfig, s3Root } from "./tigris-client.js";

const N_WORKERS = 2;
const TASKS = [
  "Summarise the current state of in-context learning for tool use in LLMs (2023-2026). Cite at least 3 papers.",
  "What are the leading approaches to long-horizon agent memory? Compare and contrast. Cite at least 3 papers.",
];

async function uploadSeedPapers(s3: ReturnType<typeof s3Root>) {
  const dir = "seed/papers";
  const files = await readdir(dir);
  console.log(`[orch] uploading ${files.length} seed papers to ${config.bucket}/papers/raw/`);
  await Promise.all(
    files.map(async (f) => {
      const body = await readFile(`${dir}/${f}`);
      await s3.send(new PutObjectCommand({
        Bucket: config.bucket,
        Key: `papers/raw/${f}`,
        Body: body,
        ContentType: "text/markdown",
      }));
    }),
  );
  console.log(`[orch] ingestion complete`);
}

async function writeResearchGoal(s3: ReturnType<typeof s3Root>) {
  const goal = `# Research Goal\n\nProduce a literature review on agentic LLM systems, focused on practical patterns for production use. Two sub-questions assigned.\n`;
  await s3.send(new PutObjectCommand({
    Bucket: config.bucket,
    Key: `canon/research-goal.md`,
    Body: goal,
    ContentType: "text/markdown",
  }));
}

async function spawnWorker(workerId: string, forkBucket: string, creds: { accessKeyId: string; secretAccessKey: string }, task: string): Promise<void> {
  const workerPrompt = await readFile("prompts/worker.md", "utf8");
  const prompt = workerPrompt
    .replace("{{TASK}}", task)
    .replace("{{FORK_BUCKET}}", forkBucket)
    .replace("{{WORKER_ID}}", workerId);

  return new Promise((resolve, reject) => {
    const child = spawn(
      "claude",
      ["-p", prompt, "--allowedTools", "Bash,Read,Write"],
      {
        env: {
          ...process.env,
          AWS_ACCESS_KEY_ID: creds.accessKeyId,
          AWS_SECRET_ACCESS_KEY: creds.secretAccessKey,
          AWS_ENDPOINT_URL_S3: config.endpoint,
          AWS_REGION: config.region,
        },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    child.stdout?.on("data", (d) => process.stdout.write(`[${workerId}] ${d}`));
    child.stderr?.on("data", (d) => process.stderr.write(`[${workerId}-err] ${d}`));
    child.on("exit", (code) => {
      console.log(`[${workerId}] exited code=${code}`);
      code === 0 ? resolve() : reject(new Error(`${workerId} exited ${code}`));
    });
  });
}

async function copyDraftToMain(s3: ReturnType<typeof s3Root>, forkBucket: string, workerId: string) {
  console.log(`[orch] copying ${forkBucket}/drafts/answer.md → ${config.bucket}/drafts/pending/${workerId}.md`);
  const got = await s3.send(new GetObjectCommand({ Bucket: forkBucket, Key: "drafts/answer.md" }));
  const body = await got.Body!.transformToByteArray();
  await s3.send(new PutObjectCommand({
    Bucket: config.bucket,
    Key: `drafts/pending/${workerId}.md`,
    Body: body,
    ContentType: "text/markdown",
  }));
}

async function waitForReviews(s3: ReturnType<typeof s3Root>, workerIds: string[], timeoutMs = 5 * 60_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const list = await s3.send(new ListObjectsV2Command({ Bucket: config.bucket, Prefix: "reviews/" }));
    const keys = (list.Contents || []).map((o) => o.Key!);
    const present = workerIds.filter((id) => keys.some((k) => k.includes(id)));
    if (present.length === workerIds.length) {
      console.log(`[orch] all ${workerIds.length} reviews present`);
      return;
    }
    console.log(`[orch] reviews ${present.length}/${workerIds.length} ready, waiting...`);
    await new Promise((r) => setTimeout(r, 5000));
  }
  console.warn(`[orch] timeout waiting for reviews`);
}

async function main() {
  const s3 = s3Root();
  await writeResearchGoal(s3);
  await uploadSeedPapers(s3);

  console.log(`[orch] creating ${N_WORKERS} forks from ${config.bucket}...`);
  const t0 = performance.now();
  const { data: forkSet, error } = await createForks(config.bucket, N_WORKERS, {
    prefix: `bsv-demo-${Date.now()}`,
    credentials: { role: "Editor" },
    config: tigrisConfig,
  });
  const dt = performance.now() - t0;
  if (error || !forkSet) {
    console.error(`[orch] createForks failed:`, error);
    process.exit(1);
  }
  console.log(`[orch] forks created in ${dt.toFixed(0)}ms from snapshot ${forkSet.snapshotId}`);

  await writeFile(".tigris-state.json", JSON.stringify({
    bucket: config.bucket,
    snapshotId: forkSet.snapshotId,
    forks: forkSet.forks.map((f) => ({ bucket: f.bucket })),
    startedAt: Date.now(),
  }, null, 2));

  const workerIds = forkSet.forks.map((_, i) => `worker-${i + 1}`);

  console.log(`[orch] spawning ${N_WORKERS} workers in parallel`);
  await Promise.all(forkSet.forks.map((fork, i) => {
    const wid = workerIds[i];
    if (!fork.credentials) throw new Error(`fork ${i} missing credentials`);
    return spawnWorker(wid, fork.bucket, fork.credentials, TASKS[i] || TASKS[0]);
  }));

  console.log(`[orch] all workers done. promoting drafts...`);
  for (let i = 0; i < forkSet.forks.length; i++) {
    await copyDraftToMain(s3, forkSet.forks[i].bucket, workerIds[i]);
  }

  console.log(`[orch] webhooks should now fire → critic spawning. waiting for reviews...`);
  await waitForReviews(s3, workerIds);

  console.log(`\n[orch] DONE. Reviews are in s3://${config.bucket}/reviews/`);
  console.log(`[orch] Run \`npm run review\` to inspect drafts + critic reviews.`);
  console.log(`[orch] Then \`npm run approve -- worker-1\` (etc.) to promote to canon.`);
  console.log(`[orch] Run \`npm run teardown\` when finished.`);
}

main().catch((e) => {
  console.error("[orch] fatal:", e);
  process.exit(1);
});
