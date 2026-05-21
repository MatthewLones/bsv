// webhook-latency.ts — measure time from PUT-object to webhook-receiver-event.
// Requires the webhook receiver to be running and listening at WEBHOOK_LOCAL_URL.

import { mkdir, writeFile } from "node:fs/promises";
import { PutObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { config, s3Root } from "../src/tigris-client.js";

const RUNS = Number(process.env.RUNS || 10);
const RECEIVER = process.env.WEBHOOK_LOCAL_URL || "http://localhost:4747";

function pct(arr: number[], p: number) {
  const sorted = [...arr].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) * (p / 100))];
}

async function fetchEventCount(): Promise<number> {
  const r = await fetch(`${RECEIVER}/health`);
  const j = await r.json();
  return j.events as number;
}

async function fetchEvents(): Promise<any[]> {
  const r = await fetch(`${RECEIVER}/events`);
  return r.json();
}

async function main() {
  const s3 = s3Root();
  const samples: number[] = [];
  console.log(`[measure-webhook] running ${RUNS} samples. receiver at ${RECEIVER}`);

  const baseline = await fetchEventCount();
  console.log(`[measure-webhook] starting event count = ${baseline}`);

  for (let i = 0; i < RUNS; i++) {
    const key = `drafts/pending/probe-${i}-${Date.now()}.md`;
    const before = await fetchEventCount();
    const t0 = performance.now();
    await s3.send(new PutObjectCommand({
      Bucket: config.bucket,
      Key: key,
      Body: `probe ${i} at ${new Date().toISOString()}`,
      ContentType: "text/markdown",
    }));

    let dt = -1;
    const deadline = Date.now() + 30_000;
    while (Date.now() < deadline) {
      const now = await fetchEventCount();
      if (now > before) {
        dt = performance.now() - t0;
        break;
      }
      await new Promise(r => setTimeout(r, 50));
    }
    if (dt < 0) {
      console.warn(`[measure-webhook] run ${i} timeout (>30s)`);
      continue;
    }
    samples.push(dt);
    console.log(`[measure-webhook] run ${i + 1}/${RUNS}: ${dt.toFixed(0)}ms`);
    await s3.send(new DeleteObjectCommand({ Bucket: config.bucket, Key: key }));
  }

  const summary = {
    metric: "write-to-webhook-latency-ms",
    n: samples.length,
    min: Math.min(...samples),
    max: Math.max(...samples),
    p50: pct(samples, 50),
    p95: pct(samples, 95),
    mean: samples.reduce((a, b) => a + b, 0) / samples.length,
    samples,
  };
  await mkdir("measure/data", { recursive: true });
  await writeFile(`measure/data/webhook-latency.json`, JSON.stringify(summary, null, 2));
  console.log(JSON.stringify({ ...summary, samples: `[${samples.length} values]` }, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
