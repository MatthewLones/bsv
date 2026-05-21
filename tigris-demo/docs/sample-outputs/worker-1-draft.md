# worker-1 — Answer

**Task:** Summarise the current state of in-context learning for tool use in LLMs (2023-2026). Cite at least 3 papers.

## Synthesis

In-context learning (ICL) for tool use has evolved rapidly from 2023 onward, moving from single-call APIs invoked from prompt demonstrations toward agentic systems that reason, act, reflect, and accumulate reusable skills — all without weight updates. The pivot point was the recognition that LLMs can decide *when* and *how* to call external functions purely from context, sidestepping the limits of parametric knowledge (arithmetic, freshness, lookup) that even small specialised tools handle trivially.

The earliest mature thread combined reasoning traces with actions. ReAct (Yao et al., 2022) established the now-canonical Thought → Action → Observation loop, showing that interleaving free-text reasoning with API calls reduces hallucination on HotpotQA/Fever and produces interpretable trajectories on ALFWorld and WebShop [react-yao-2022]. Toolformer (Schick et al., 2023) tackled the orthogonal question of *how* a model learns the calling convention in the first place, using self-supervised data generation to teach a base LM to emit inline API calls (calculator, QA, search, translate, calendar) from only a handful of demonstrations [toolformer-schick-2023] — a recipe that made tool use a learnable skill rather than a bespoke fine-tune per API.

The next wave addressed the weakness of one-shot trajectories: agents could not learn from their own failures within an episode. Reflexion (Shinn et al., 2023) introduced *verbal* reinforcement, where the agent writes a natural-language post-mortem after each trial and stores it in an episodic memory buffer that conditions subsequent attempts [reflexion-shinn-2023]. This replaces gradient updates with text and yielded strong gains on HotpotQA, AlfWorld, and HumanEval — establishing reflection-as-memory as a default component of modern tool-using agents.

A parallel direction tackled lifelong, compositional tool acquisition. Voyager (Wang et al., 2023) demonstrated in Minecraft that an LLM agent driven entirely by black-box GPT-4 prompting could build an ever-growing *skill library* of executable code blocks, retrieve them by similarity, and iteratively repair them using environment feedback and self-verification [voyager-wang-2023]. The result was 3.3× more unique items and 15.3× faster tech-tree progress versus prior SOTA — strong evidence that ICL plus an external code memory can substitute for fine-tuning across long horizons.

A complementary line treats the LLM itself as an OS. MemGPT (Packer et al., 2023) gave the model tools to *manage its own context*, paging information between a small in-window working set and unbounded external storage [memgpt-packer-2023]. This generalises tool use: memory operations become first-class function calls, enabling document analysis and multi-session chat far beyond the underlying context window.

Together these papers sketch the 2023–2026 trajectory: prompt-level API calls (ReAct, Toolformer) → in-context learning from feedback (Reflexion) → compositional skill libraries (Voyager) → self-managed memory as a tool (MemGPT). The open frontier is integrating these layers — agents that simultaneously reflect, accumulate skills, and manage their own context, all without weight updates.

## Citations

- [react-yao-2022]: Thought/Action/Observation interleaving as the canonical ICL pattern for tool use.
- [toolformer-schick-2023]: Self-supervised teaching of API-call syntax with only a few demonstrations per tool.
- [reflexion-shinn-2023]: Verbal reinforcement and episodic reflection memory as a no-gradient learning loop.
- [voyager-wang-2023]: Skill library of executable code as long-horizon, compositional in-context memory.
- [memgpt-packer-2023]: Self-directed hierarchical memory management exposed to the LLM as tools.
