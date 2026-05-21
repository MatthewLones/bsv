// fork-latency.ts — measure createForks latency over N runs, report p50/p95/min/max.
// Each run creates 1 fork, records the wall-clock from call to response, tears it down.

import { mkdir, writeFile } from "node:fs/promises";
import { createForks, teardownForks } from "@tigrisdata/agent-kit";
import { config, tigrisConfig } from "../src/tigris-client.js";

const RUNS = Number(process.env.RUNS || 20);

function pct(arr: number[], p: number) {
  const sorted = [...arr].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) * (p / 100))];
}

async function main() {
  const samples: number[] = [];
  console.log(`[measure-fork] running ${RUNS} createForks samples on ${config.bucket}`);

  for (let i = 0; i < RUNS; i++) {
    const t0 = performance.now();
    const { data, error } = await createForks(config.bucket, 1, {
      prefix: `latency-${i}-${Date.now()}`,
      credentials: { role: "Editor" },
      config: tigrisConfig,
    });
    const dt = performance.now() - t0;
    if (error || !data) {
      console.error(`[measure-fork] run ${i} failed:`, error);
      continue;
    }
    samples.push(dt);
    await teardownForks(data, { config: tigrisConfig });
    process.stdout.write(`[measure-fork] run ${i + 1}/${RUNS}: ${dt.toFixed(0)}ms\n`);
  }

  const summary = {
    metric: "fork-create-latency-ms",
    n: samples.length,
    min: Math.min(...samples),
    max: Math.max(...samples),
    p50: pct(samples, 50),
    p95: pct(samples, 95),
    mean: samples.reduce((a, b) => a + b, 0) / samples.length,
    samples,
  };

  await mkdir("measure/data", { recursive: true });
  await writeFile(`measure/data/fork-latency.json`, JSON.stringify(summary, null, 2));
  console.log(JSON.stringify({ ...summary, samples: `[${samples.length} values]` }, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
