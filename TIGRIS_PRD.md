# Tigris Diligence — Project Plan

**Context:** BSV AI Fellow project. Track 1 (Developer Tools). Company: Tigris Data. The build below is *evidence-generation* for the writeup, not a product.

---

## Goal

Generate honest, quotable technical observations about Tigris's agent-native primitives (IAM, forks, snapshots, webhooks, Agent Kit) by building a small collaborative multi-agent workflow on top of them. Use those observations to ground the BSV writeup.

## Non-goals

- A production demo or shareable product
- Real AI research output — synthesis quality is incidental, the workflow is the artifact
- Strategic-positioning analysis (done separately by user, possibly in adversarial sessions)
- Performance evaluation at scale, multi-region durability, support quality, long-term cost trajectory

## Storyline

A "collaborative research scratchpad" — humans and agents share a Tigris bucket; agents synthesize arXiv papers in forked workspaces, a critic reviews, humans approve into canon.

1. Human writes a research question to `research-main:canon/research-goal.md`
2. Ingestion agent pulls 5–10 arXiv papers, writes raw text to `research-main:papers/raw/*`
3. Human writes 2–3 sub-questions to `research-main:tasks/*`
4. Orchestrator calls `createForks("research-main", N)` → N forked buckets, each with scoped credentials
5. Per fork, orchestrator spawns headless `claude -p` worker with that fork's credentials; worker reads papers/tasks, drafts answer to its fork at `drafts/answer.md`
6. Webhook fires on draft write → orchestrator handler spawns critic `claude -p` with read-all + reviews-write credentials
7. Critic writes `research-main:reviews/worker-N-review.md`
8. Human approves via CLI command → orchestrator checkpoints `research-main`, copies approved draft into `canon/answers/`, calls `teardownForks`

Worker count: 2 (enough to demonstrate parallelism + per-worker IAM without ballooning).

## Agent cast & IAM matrix

| Agent | `papers/` | `tasks/` | `canon/` | `drafts/own/` | `drafts/others/` | `reviews/` |
|---|---|---|---|---|---|---|
| Ingestion | W | — | — | — | — | — |
| Worker-N | R | R | R (goal only) | W (fork only) | — | — |
| Critic | R | R | R | R (all) | R (all) | W |
| Human (you) | R | W | W | R | R | R |

Each agent gets one scoped access key. Workers' keys are bucket-scoped to their forked bucket; ingestion/critic/human keys are policy-scoped on `research-main`.

## Tigris primitives — why each earns its place

| Primitive | How it's used | Why it's load-bearing (not a tour) |
|---|---|---|
| **IAM (per-prefix policies + bucket-scoped fork keys)** | 4 distinct keys, 4 distinct policies | Trust boundaries are genuinely different per role — workers writing only to their own fork is real isolation |
| **Forks** | Per-worker workspace via Agent Kit `createForks` | Workers explore in private without colliding; no merge primitive means "promote to canon" is an explicit copy gate |
| **Snapshots** | Pre-promotion snapshot of `research-main` before each canon write | Demonstrates rollback story on the file class that matters (ground truth) |
| **Webhooks** | Draft write → coordination event → critic spawn | Replaces polling; tests whether webhooks fire on writes to forked buckets (open question worth verifying) |
| **Agent Kit** | Whole orchestrator built on it | Codifies the agent-native thesis; pre-1.0 maturity worth evaluating |
| **CLI / S3 API** | User does setup (bucket create, IAM, dashboard webhook config) by hand | Most honest "first 30 minutes with the product" data |

## Build plan (~8 hr budget)

Hour-by-hour. Slack built in for SDK surprises.

| Hr | Owner | Task |
|---|---|---|
| 0.0–0.5 | User | Account creation, install CLI, create `research-main` bucket. Time it, journal it |
| 0.5–1.0 | User | Create 4 access keys with scoped IAM policies (paste matrix above). Configure dashboard webhook → `https://<tunnel>/draft-written` |
| 1.0–1.5 | Claude | Repo scaffold (`orchestrator.ts`, `prompts/`, `webhook-receiver.ts`, `measure/`), TS deps (`@tigrisdata/agent-kit`, `@tigrisdata/storage`) |
| 1.5–3.0 | Claude | Orchestrator: ingestion + fork-creation + worker spawn loop (headless `claude -p` subprocess per worker, env-injected creds) |
| 3.0–4.0 | Claude | Webhook receiver (tiny Express service), critic spawn on draft event, review write-back |
| 4.0–4.5 | User | End-to-end smoke run with 1 task, debug together |
| 4.5–5.5 | Claude | Approval CLI (`tigris-demo approve worker-1`) → snapshot + copy + teardown |
| 5.5–6.5 | Claude | Measurement scripts: fork-create latency, write→webhook latency, GET/PUT latency (N=20 each, p50/p95) |
| 6.5–7.5 | Claude | Generate visuals (1–5 below), write technical-evaluation section of writeup |
| 7.5–8.0 | User | Strategic-insights section in user's voice; finalize writeup |

If we slip: drop visual 7 (API surface comparison), then 5 (fork-cost demo), then 3 (sequence diagram).

## Deliverables

- **`WRITEUP.md`** — BSV submission. Technical section (Claude-drafted from data), strategic section (user-written), honest-blind-spots section, embedded visuals
- **`STUCK_LOG.md`** — journal of every bug/blocker during build + which doc page resolved it (or didn't). Source material for technical claim 6 ("docs/DX")
- **Code repo** — orchestrator, prompts, webhook receiver, measurement scripts. Linked but probably not the focus
- **Visuals** (committed, in order of priority):
  1. IAM scope matrix (markdown table, above)
  2. Architecture diagram (Mermaid)
  3. Sequence diagram of demo flow (Mermaid)
  4. Latency measurements chart (matplotlib, p50/p95 bars)
  5. Fork-cost demonstration (chart + table, real-N vs naive-N)
  6. Annotated stuck-moments (screenshots + doc-page references, woven into writeup)
  7. API surface comparison table (raw S3 / Tigris extensions / Agent Kit), *conditional on Agent Kit observations being rich enough*

## Methodology

- **Bug-as-evaluation**: every blocker during build → row in `STUCK_LOG.md` with what was tried, doc page consulted, time lost, resolved/unresolved. These are not failure modes, they're data
- **Measurements**: N≥20 samples per metric, report p50/p95 not just mean. Run from a single machine in a single region — note that explicitly as a limitation
- **Webhook test**: explicitly verify whether webhooks fire on writes to *forked* buckets vs only source. If they only fire on source, that's a finding worth quoting

## What I won't claim in the writeup

- Performance characteristics at scale (single machine, small data, single region)
- Multi-region durability or failover behavior
- Production support quality
- Cost-trajectory predictions beyond what the published price list shows
- Anything about training/inference offerings (out of scope, no means to evaluate)

## Division of labor

- **User**: All CLI work, dashboard config, account/billing, IAM policy authoring, end-to-end smoke runs, strategic-insights section, final writeup polish
- **Claude**: All TS/JS code, prompts, webhook receiver, measurement scripts, visuals, technical-evaluation drafting, `STUCK_LOG.md` upkeep during build

## Open items (decide during build)

- Concrete research goal + sub-question content (pick during ingestion-agent build)
- Webhook tunnel choice (ngrok vs Cloudflare tunnel vs `tigris-tunnel`-equivalent if it exists)
- Whether to also briefly try Tigris's MCP server for a side note (no time committed)
