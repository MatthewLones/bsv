// io-latency.ts — measure PUT and GET latency for various object sizes.
// Useful for orienting the writeup: "1KB PUT p50 X ms, 1MB GET p50 Y ms, etc."

import { mkdir, writeFile } from "node:fs/promises";
import { PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { config, s3Root } from "../src/tigris-client.js";

const SIZES_KB = [1, 64, 1024, 4096]; // 1KB, 64KB, 1MB, 4MB
const RUNS = Number(process.env.RUNS || 20);

function pct(arr: number[], p: number) {
  const sorted = [...arr].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) * (p / 100))];
}

async function timePutGet(s3: ReturnType<typeof s3Root>, sizeKb: number) {
  const put: number[] = [];
  const get: number[] = [];
  const body = Buffer.alloc(sizeKb * 1024, "a");
  for (let i = 0; i < RUNS; i++) {
    const key = `measure/io-${sizeKb}kb-${i}.bin`;
    const t0 = performance.now();
    await s3.send(new PutObjectCommand({ Bucket: config.bucket, Key: key, Body: body }));
    put.push(performance.now() - t0);

    const t1 = performance.now();
    const resp = await s3.send(new GetObjectCommand({ Bucket: config.bucket, Key: key }));
    await resp.Body!.transformToByteArray();
    get.push(performance.now() - t1);

    await s3.send(new DeleteObjectCommand({ Bucket: config.bucket, Key: key }));
  }
  const summarize = (arr: number[], label: string) => ({
    metric: label,
    n: arr.length,
    min: Math.min(...arr), max: Math.max(...arr),
    p50: pct(arr, 50), p95: pct(arr, 95),
    mean: arr.reduce((a, b) => a + b, 0) / arr.length,
    samples: arr,
  });
  return { put: summarize(put, `put-${sizeKb}kb-ms`), get: summarize(get, `get-${sizeKb}kb-ms`) };
}

async function main() {
  const s3 = s3Root();
  const results: any = {};
  for (const sz of SIZES_KB) {
    console.log(`[measure-io] ${sz}KB x ${RUNS} runs`);
    results[`${sz}kb`] = await timePutGet(s3, sz);
  }
  await mkdir("measure/data", { recursive: true });
  await writeFile(`measure/data/io-latency.json`, JSON.stringify(results, null, 2));
  for (const k of Object.keys(results)) {
    const { put, get } = results[k];
    console.log(`[measure-io] ${k}: PUT p50=${put.p50.toFixed(0)}ms p95=${put.p95.toFixed(0)}ms | GET p50=${get.p50.toFixed(0)}ms p95=${get.p95.toFixed(0)}ms`);
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
