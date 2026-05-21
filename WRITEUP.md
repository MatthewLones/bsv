# Tigris Data — Diligence Writeup

**Author:** Matthew Lones | **For:** BSV AI Fellow project, Track 1 (Developer Tools) | **Date:** 2026-05-20

> Less is more. This writeup is built around honest first-hand observations from building a small multi-agent workflow on Tigris's core agent-native primitives. Strategic positioning is in §5 — written in my own voice, separately from the technical observations.

---

## 1. What I built (and why this project)

A small multi-agent "collaborative research scratchpad" on Tigris. Two parallel `claude -p` worker subprocesses each receive their own forked bucket (via Agent Kit's `createForks`), synthesize an answer to a sub-question by reading shared papers and writing a draft, and an event-driven critic reviews each draft after it's promoted to the main bucket. A human approves drafts via CLI, which snapshots the main bucket before promoting to canon.

**Why this shape:** I wanted a workflow that earned the use of each Tigris primitive — IAM scoping, forks, snapshots, webhooks, Agent Kit — rather than touring features. The "fork per worker for parallel exploration" + "webhook on draft promotion to trigger critic" pattern maps directly to Tigris's [own marketed pattern](https://www.tigrisdata.com/blog/fifty-agents-one-bucket/) and is the closest tractable proxy for what an agent-swarm workload would look like.

**What's deliberately not in the build:**
- Live arXiv ingestion (pre-staged 5 paper abstracts so the demo is deterministic)
- A UI (terminal only)
- Iterative worker↔critic loops (one shot per worker)
- Production-grade error handling, retries, monitoring

Repo: [`tigris-demo/`](tigris-demo/) · Run instructions in [`tigris-demo/README.md`](tigris-demo/README.md) · Bug journal: [`STUCK_LOG.md`](STUCK_LOG.md) · Project plan: [`TIGRIS_PRD.md`](TIGRIS_PRD.md)

---

## 2. Architecture at a glance

System view: [`tigris-demo/docs/architecture.mmd`](tigris-demo/docs/architecture.mmd) (Mermaid, renders on GitHub)

Temporal flow: [`tigris-demo/docs/sequence.mmd`](tigris-demo/docs/sequence.mmd)

### IAM scope matrix

Full doc: [`tigris-demo/docs/iam-matrix.md`](tigris-demo/docs/iam-matrix.md). Summary below:

| Agent     | Reads (main)            | Writes (main)        | Own fork | Other forks |
|-----------|-------------------------|----------------------|----------|-------------|
| Ingestion | —                       | papers/              | n/a      | n/a         |
| Worker-N  | (via own fork only)     | —                    | R+W      | —           |
| Critic    | R (all)                 | reviews/             | —        | —           |
| Human     | R (all)                 | canon/, tasks/       | R        | R           |

All four IAM policies are committed as JSON artifacts under [`tigris-demo/docs/iam-policies/`](tigris-demo/docs/iam-policies/). Worker scoping is *actually enforced in the demo* (via Agent Kit's per-fork credentials); ingestion + critic scoping is artifact-only (see §3.2 for why).

---

## 3. Technical observations

### 3.1 Setup friction

From "fresh tigrisdata.com signup" to "first object PUT" was ~5 minutes of clock time, almost all of it on Tigris's side (account creation, finding the access-key UI). Once the admin key was in `.env`, automated bucket creation + IAM policy emission + webhook scaffolding ran in one command (`npm run setup`) in ~1.5 seconds.

**One concrete snag worth quoting:** `@tigrisdata/storage` expects env vars `TIGRIS_STORAGE_ACCESS_KEY_ID` / `_SECRET_ACCESS_KEY` — *not* the generic `TIGRIS_ACCESS_KEY_ID` you'd use everywhere else, and not the `AWS_*` style. So the same conceptual credential lives under three different namespaces depending on which layer you're hitting (`AWS_*` for S3-compat boto3/CLI; `TIGRIS_STORAGE_*` for the official Node SDK; `TIGRIS_IAM_*` for the IAM endpoint). Not a blocker but it slowed me by ~4 min and would slow every first-time user. Fixed in our code by passing an explicit `config: tigrisConfig` option to every SDK call instead of relying on env-var detection.

Six other small snags (npm package versions undocumented; bucket-forking doc page 404; SDK signature drift between docs and `.d.ts`) are logged in [`STUCK_LOG.md`](STUCK_LOG.md).

### 3.2 IAM ergonomics

Tigris's IAM is AWS-IAM-API-compatible (`https://iam.storage.dev` endpoint, same `create-policy` / `attach-user-policy` calls). Per-prefix scoping works via standard ARNs — see [`docs/iam-policies/*.json`](tigris-demo/docs/iam-policies/) for the four real policies authored for this demo.

**The non-obvious limitation:** `CreateAccessKey` is **dashboard-only**. You cannot programmatically provision a new sub-key with attached policies in one shot. The workflow is:
1. (Dashboard) Create access key with no permissions
2. (API) Create policy
3. (API) Attach policy to access key by `<tid_>` id

For a multi-agent system that wants to spin up scoped credentials dynamically, this is the real friction point. **Agent Kit elegantly works around it** by issuing scoped per-fork credentials internally via `createForks(..., { credentials: { role: 'Editor' } })` — which is the one place Agent Kit goes beyond what the lower-level SDK can do, hinting at internal Tigris APIs not yet exposed publicly. **This was the most pleasant surprise of the build:** the highest-friction part of the IAM story is exactly the part Agent Kit makes a one-liner.

For this demo: workers use real scoped fork-keys (Agent Kit). Ingestion + critic use the root key — their policy JSONs are committed as artifacts but couldn't be attached without a dashboard hop, which I skipped for time.

### 3.3 Fork primitives

**Real numbers from this build (n=20, single laptop, single region):**

| Metric                | min | p50 | p95 | max | mean |
|-----------------------|-----|-----|-----|-----|------|
| `createForks(bucket, 1)` | 389ms | **421ms** | **949ms** | 979ms | 513ms |

For N=2 forks in a single call: **1271ms total** (~635ms per fork). I only have one sample at N=2, so I can't say whether this reflects internal serialization, an N=2-specific cost, or just variance — but it's worth a closer look before assuming `createForks` scales perfectly flat in N. Chart: [`tigris-demo/docs/visuals/control-plane-latency.png`](tigris-demo/docs/visuals/control-plane-latency.png)

The "fork is instant / zero-copy" marketing claim is true at the *data-plane* (no bytes copied) but the *control-plane* round-trip is ~half a second. Not slow, but worth noting if you were imagining sub-millisecond forks like a filesystem snapshot.

**The architectural quirks worth flagging in the writeup:**

- **Bucket-level only.** No object-level or prefix-level forking. For our demo (whole-workspace per worker) that fits perfectly; for "fork just this directory" patterns it doesn't. Implication for the agent-swarm thesis is in §5.
- **No merge primitive.** Forks diverge and stay independent. "Promote draft to main" is an explicit copy operation, not a merge. I think this is the right call for an object store — merges would force a conflict-resolution semantics that doesn't map cleanly to blobs — but it makes the human-approval gate mandatory by API design, not just by convention.

`teardownForks` for 2 forks: 876ms.

### 3.4 Webhooks — the most material finding

This is the section where I have the most to say. Three distinct issues compounded; each is worth knowing in isolation.

**(a) Agent Kit `setupCoordination()` silently configures the webhook but does not enable it.** It returned `{ data: undefined, error: undefined }` in 427ms — looking like success. Subsequent PUT writes produced zero webhook deliveries over ~30 seconds. Inspection via `getBucketInfo` showed the URL and auth token were registered but `enabled: true` was never set. Workaround: call lower-level `setBucketNotifications(bucket, { notificationConfig: { enabled: true, url, auth } })` after `setupCoordination`. **This is a real pre-1.0 Agent Kit bug; the fact that it returns a success-shaped response masks it.**

**(b) Webhook delivery may be heavily delayed or batched — I have one data point, not a distribution.** After the enable fix succeeded (400ms), I expected webhooks within seconds. I got zero for ~10 minutes — long enough that I assumed delivery was broken and worked around it by manually POSTing simulated events to drive the demo. About 10 minutes later, **21 real events arrived in a single batch POST.** I can't distinguish between three plausible explanations from one session: (i) Tigris genuinely batches webhook delivery on a multi-minute window, (ii) the enable-bit didn't propagate immediately and the "batch" was just Tigris finally starting to deliver from the moment it took effect, or (iii) my receiver was failing to ACK early deliveries and the events were re-queued. If (i) is real, it's a serious caveat for any agent workflow that wants event-driven choreography — the demo's "draft write → critic spawn" pattern couldn't rely on sub-minute latency. But this is a one-session observation and would need a longer controlled run to characterize the actual delivery distribution.

**(c) The webhook payload shape disagrees between docs and reality.** The [Object Notifications docs](https://www.tigrisdata.com/docs/buckets/object-notifications/) suggest events arrive as flat `{ Event-Type: "OBJECT_CREATED_PUT", Key: "..." }`. The actual wire format Tigris sends is `{ events: [{ eventVersion, eventSource:"tigris", eventName, eventTime, bucket, object: { key, size, eTag } }, ...] }` — a batched array with completely different field names. The SDK's `NotificationEvent` TypeScript type is *correct*; the public docs are *wrong*. Anyone wiring up a webhook receiver from the docs alone would have a broken handler.

**Combined writeup-level finding:** the webhook story is the weakest link in Tigris's agent-native pitch right now. Two confirmed gaps (Agent Kit's `setupCoordination` enabled-bit, docs/SDK payload divergence) plus one suspected gap (delivery latency — observed once, not yet characterized) collectively made event-driven multi-agent coordination on Tigris harder than the marketing implies in *this* build. The first two are clearly fixable; the third needs a longer repro before I'd treat it as a real SLO concern.

### 3.5 Agent Kit (the strategically interesting layer)

`@tigrisdata/agent-kit@0.1.3` (pre-1.0, TS-only). Four primitives map directly to multi-agent workflows: `forks`, `workspaces`, `checkpoints`, `coordination`.

**What it abstracts well:**
- **Scoped credential issuance per fork** — this is the actual win, see §3.2. `createForks(bucket, N, { credentials: { role: 'Editor' } })` is a one-liner that does what would take ~15 lines of S3 + IAM calls otherwise.
- **Webhook config syntax** — when it works, `setupCoordination` is a clean API.
- **Checkpoint/restore as discrete operations** — `checkpoint(bucket)` and `restore(bucket, snapshotId)` are exactly the verbs you want.

**Where it leaks (the pre-1.0 reality):**
- The `setupCoordination` enabled-bit bug above. A user who hits it has no API-level signal that anything is wrong.
- Two type definitions in the `.d.ts` show example filter syntax (`WHERE \`key\` REGEXP "^results/"`) that the server rejects with "unsupported operator" when used verbatim — even the SDK's own docstrings disagree with the runtime.
- Function-call ergonomics aren't fully consistent with the lower-level SDK: Agent Kit uses `(name, options)` everywhere, but `@tigrisdata/storage`'s `setBucketNotifications(bucketName, options)` requires a positional bucket — easy to trip on if you're flipping between layers.

The strategic question — *is Agent Kit Tigris's actual moat, or just a TS wrapper anyone could clone in a weekend?* — is for §5.

### 3.6 Snapshots

`createBucketSnapshot(bucket, { name })`: **360ms** in `npm run approve worker-1`. The snapshot was taken before copying the approved draft to `canon/answers/worker-1.md`, exactly the "checkpoint before destructive write" pattern you'd want for a ground-truth file class. Snapshots persist with their `snapshotId` and are addressable in `createBucket(..., { sourceBucketName, sourceBucketSnapshot })` to fork-from-snapshot, which is the building block for the time-travel patterns in the Tigris blog.

### 3.7 Object I/O performance

**Real numbers (n=20 per cell, single laptop in NA → closest Tigris edge, single region):**

| Size  | PUT p50 | PUT p95 | GET p50 | GET p95 |
|-------|---------|---------|---------|---------|
| 1KB   | 59ms    | 78ms    | 50ms    | 57ms    |
| 64KB  | 123ms   | 156ms   | 81ms    | 123ms   |
| 1MB   | 385ms   | 492ms   | 215ms   | 778ms   |
| 4MB   | 1689ms  | 2151ms  | 449ms   | 674ms   |

Charts: [`docs/visuals/put-latency.png`](tigris-demo/docs/visuals/put-latency.png), [`docs/visuals/get-latency.png`](tigris-demo/docs/visuals/get-latency.png).

Round-trip floor is ~50ms (RTT-bound). PUT scales worse than GET as object size grows — likely upload bandwidth and the cost of confirming multi-region replication. The 4MB PUT p95 of >2s is worth flagging if your agent workflow involves frequent medium-to-large writes; GET stays under 800ms p95 even at 4MB which is fine for read-heavy patterns.

### 3.8 Docs / DX

Methodology was mechanical: every blocker → row in [`STUCK_LOG.md`](STUCK_LOG.md). 15 entries by the end of the session. The pattern that emerges: **the docs are generally good but they lag the SDK's actual behavior** (the bucket-forking page URL was stale, the webhook payload shape was wrong, the IAM filter syntax in the docs differs from what the server accepts, the get-started page returned a redirect stub). For a project where the SDK is the actual source of truth this is fixable but it costs early users hours.

The bright spot: Tigris's SDK `.d.ts` files have *excellent* inline doctext, often better than the published docs. A future user's best bet is "skim the docs for the verb, then grep the `.d.ts` for the actual types and the brief usage notes". That's not the dev experience the product wants, but it's the one I had.

---

## 4. Quantitative summary

| Metric                              | n  | p50    | p95    | Notes |
|-------------------------------------|----|--------|--------|-------|
| `createBucket` (cold, snapshots on) | 1  | 394ms  | —      | first-run from setup.ts |
| `createForks(bucket, 1)`            | 20 | 421ms  | 949ms  | each tears down between |
| `createForks(bucket, 2)` (single call) | 1 | 1271ms | —      | ~635ms per fork — suggests internal serialization |
| `createBucketSnapshot`              | 1  | 360ms  | —      | from approve.ts |
| `teardownForks` (2 forks)           | 1  | 876ms  | —      | Agent Kit primitive |
| `setupCoordination` (Agent Kit)     | 1  | 427ms  | —      | returns "success" but webhook is disabled — see §3.4 |
| `setBucketNotifications enable fix` | 1  | 400ms  | —      | lower-level workaround |
| Tigris webhook delivery latency     | —  | ~10min | ~10min | **delivered in batches, not near-real-time** — see §3.4 |
| PUT 1KB                             | 20 | 59ms   | 78ms   |       |
| PUT 64KB                            | 20 | 123ms  | 156ms  |       |
| PUT 1MB                             | 20 | 385ms  | 492ms  |       |
| PUT 4MB                             | 20 | 1689ms | 2151ms |       |
| GET 1KB                             | 20 | 50ms   | 57ms   |       |
| GET 64KB                            | 20 | 81ms   | 123ms  |       |
| GET 1MB                             | 20 | 215ms  | 778ms  |       |
| GET 4MB                             | 20 | 449ms  | 674ms  |       |

All measurements from a single MacBook in NA, hitting whichever Tigris edge is closest. Not comparable to production benchmarks; useful only for relative reasoning. Raw data: [`tigris-demo/measure/data/*.json`](tigris-demo/measure/data/).

---

## 5. Strategic insights — *user's section, in their own voice*

> (Matthew to fill — separate from Claude's technical observations above.)

Anchor points the build gives you to write from:
- Competitive position vs Cloudflare R2, S3, Backblaze
- The "fifty agents for one bucket" pricing claim as a structural moat
- Bucket-level fork granularity under the swarm thesis (Jensen Feynman, Eric Jang)
- Whether Agent Kit is the moat or a TS wrapper anyone could clone
- The webhook delivery latency finding — is the choice "no SQS, only webhooks" looking deliberate or constrained?
- Biggest risks to Tigris (pre-1.0 SDK + docs/runtime drift is concerning right now)

---

## 6. What I cannot evaluate from this build

- Performance under concurrent multi-region load
- Multi-region durability and failover behavior
- Long-term cost trajectory beyond published pricing
- Support response quality and escalation paths
- Training/inference offerings (out of scope, no means)
- Tigris's MCP server (parked for time; would be a small additional sidequest)
- Sustained webhook delivery patterns at scale — single-session 21-event batch is one data point, not a distribution

---

## 7. What I would do with more time

- Side-by-side Agent Kit vs raw `@tigrisdata/storage` for the same workflow (the "what does the abstraction hide" comparison — partially done in §3.5)
- A 50-fork stress test to validate "fifty agents for one bucket" pricing with our own numbers
- Latency comparison against Cloudflare R2 and S3 from the same machine (the most quotable apples-to-apples chart)
- Re-test webhook delivery over a longer window (1hr, 24hr) to characterize the latency distribution rather than the one data point we have
- A live arXiv ingestion agent rather than pre-staged seed papers (would surface auth/rate-limit/error patterns under real conditions, plus exercise large-object PUT)
- Open issues on the Tigris GitHub for the Agent Kit `setupCoordination` enabled-bit bug and the docs/SDK payload-shape divergence — both are clear-cut and would benefit other users

---

## 8. Appendix: substantive output samples

To prove the demo workflow ran end-to-end and produced real output (not just feature touches), one worker draft and its critic review:

**Worker-1 draft** (5 paragraphs, 5 paper citations all grounded in `papers/raw/`): [`tigris-demo/docs/sample-outputs/worker-1-draft.md`](tigris-demo/docs/sample-outputs/worker-1-draft.md)

**Worker-1 review** (APPROVE with 5 specific justifications, including a fact-checking catch — the critic noted the draft claimed Voyager retrieves skills "by similarity" but the abstract doesn't explicitly state that, so flagged it as one step beyond source material): [`tigris-demo/docs/sample-outputs/worker-1-review.md`](tigris-demo/docs/sample-outputs/worker-1-review.md)

The synthesis quality is a function of Claude (the worker/critic runtime), not Tigris. What matters for *this* writeup is that the **flow** — fork → scoped credential → read papers → write draft → promote → review → approve → snapshot → canon — actually ran on top of Tigris primitives without bypasses.
