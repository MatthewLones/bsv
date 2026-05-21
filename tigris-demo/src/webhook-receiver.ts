// Webhook receiver: spawns a cloudflared tunnel, then runs an Express server
// that receives Tigris OBJECT_CREATED_PUT events and triggers the critic when
// a draft is promoted to the main bucket.

import express from "express";
import { spawn } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { setupCoordination } from "@tigrisdata/agent-kit";
import { config, tigrisConfig } from "./tigris-client.js";

const PORT = Number(process.env.WEBHOOK_PORT || 4747);
const TOKEN = process.env.WEBHOOK_BEARER_TOKEN;
if (!TOKEN) throw new Error("WEBHOOK_BEARER_TOKEN required (run npm run setup first)");

const app = express();
app.use(express.json({ limit: "1mb" }));

const events: any[] = [];

app.post("/draft-written", async (req, res) => {
  const auth = req.header("authorization");
  if (auth !== `Bearer ${TOKEN}`) {
    return res.status(401).json({ error: "unauthorized" });
  }

  const body = req.body;
  events.push({ at: Date.now(), body });
  console.log(`[webhook] event: ${body["Event-Type"] || "?"} key=${body.Key || "?"}`);

  const key: string = body.Key || "";
  if (key.startsWith("drafts/pending/") && key.endsWith(".md")) {
    const workerId = key.split("/").pop()?.replace(".md", "") || "unknown";
    console.log(`[webhook] spawning critic for ${workerId}`);
    spawnCritic(workerId);
  }

  res.json({ ok: true });
});

app.get("/health", (_req, res) => res.json({ ok: true, events: events.length }));
app.get("/events", (_req, res) => res.json(events));

app.listen(PORT, async () => {
  console.log(`[webhook] listening on http://localhost:${PORT}`);
  const publicUrl = await startTunnel(PORT);
  console.log(`[webhook] public URL: ${publicUrl}`);

  console.log(`[webhook] registering with Tigris via setupCoordination()...`);
  const t0 = performance.now();
  // NOTE: filter syntax is inconsistent across Tigris surfaces.
  // - Webhook docs (https://www.tigrisdata.com/docs/buckets/object-notifications/)
  //   show `Event-Type = "OBJECT_CREATED_PUT"` with no WHERE keyword.
  // - Agent Kit types show `WHERE \`key\` REGEXP "^results/"` with WHERE.
  // - Tried `Event-Type = "OBJECT_CREATED_PUT"` and got `unsupported operator`.
  // Dropping filter — handler does key-prefix matching in JS instead.
  const { error } = await setupCoordination(config.bucket, {
    webhookUrl: `${publicUrl}/draft-written`,
    auth: { token: TOKEN },
    config: tigrisConfig,
  });
  const dt = performance.now() - t0;
  if (error) {
    console.error(`[webhook] setupCoordination failed (${dt.toFixed(0)}ms):`, error);
    console.log(`[webhook] Fall back: configure webhook in dashboard manually with URL above`);
  } else {
    console.log(`[webhook] coordination registered in ${dt.toFixed(0)}ms`);
  }

  await writeFile(
    ".tigris-state.json",
    JSON.stringify({ publicUrl, port: PORT, registeredAt: Date.now() }, null, 2),
  );
});

function spawnCritic(workerId: string) {
  const prompt = `You are a critic agent. A worker just produced a draft.
Read s3://${config.bucket}/drafts/pending/${workerId}.md
Read the papers in s3://${config.bucket}/papers/raw/ if you need them for fact-checking.
Write a review to s3://${config.bucket}/reviews/${workerId}-review.md.
First line of review: APPROVE or REVISE.
Then 3-5 bullet points of justification.
Use \`aws s3 cp\` with env vars already set.`;

  const child = spawn(
    "claude",
    ["-p", prompt, "--allowedTools", "Bash,Read,Write"],
    {
      env: {
        ...process.env,
        AWS_ACCESS_KEY_ID: config.accessKeyId,
        AWS_SECRET_ACCESS_KEY: config.secretAccessKey,
        AWS_ENDPOINT_URL_S3: config.endpoint,
        AWS_REGION: config.region,
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  child.stdout?.on("data", (d) => process.stdout.write(`[critic] ${d}`));
  child.stderr?.on("data", (d) => process.stderr.write(`[critic-err] ${d}`));
  child.on("exit", (code) => console.log(`[critic] exited code=${code}`));
}

async function startTunnel(port: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn("cloudflared", ["tunnel", "--url", `http://localhost:${port}`], {
      stdio: ["ignore", "pipe", "pipe"],
    });
    let resolved = false;
    const onData = (buf: Buffer) => {
      const s = buf.toString();
      process.stderr.write(`[tunnel] ${s}`);
      const m = s.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
      if (m && !resolved) {
        resolved = true;
        resolve(m[0]);
      }
    };
    child.stdout?.on("data", onData);
    child.stderr?.on("data", onData);
    child.on("exit", (code) => {
      if (!resolved) reject(new Error(`cloudflared exited early code=${code}`));
    });
    setTimeout(() => {
      if (!resolved) reject(new Error("tunnel start timeout"));
    }, 30_000);
  });
}
