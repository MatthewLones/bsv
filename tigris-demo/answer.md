# worker-2 — Answer

**Task:** What are the leading approaches to long-horizon agent memory? Compare and contrast. Cite at least 3 papers.

## Synthesis

Long-horizon agent memory addresses a core limitation of LLM agents: a bounded context window forces forgetting across long conversations, multi-session use, or open-ended environments. Three distinct architectural strategies have emerged in the recent literature — **hierarchical paging**, **episodic verbal reflection**, and **compositional skill libraries** — each making different trade-offs about *what* is remembered and *how* it is recalled.

**Hierarchical paging (MemGPT).** Packer et al. (2023) treat the LLM context window as RAM and introduce external storage as "disk," with the model itself issuing tool calls to page information in and out. This is an OS-inspired abstraction: facts, prior turns, and document chunks live in a tiered store, and the agent decides what to load given the current task. The strength is generality — arbitrary text can be stored and recalled — but recall quality depends on the agent's own retrieval choices, and there is no notion of *learning* from past trials, only of remembering them.

**Episodic verbal reflection (Reflexion).** Shinn et al. (2023) take a complementary view: rather than storing raw history, the agent writes natural-language *reflections* on what went wrong in past attempts, and these reflections form an episodic memory buffer that conditions the next trial. Memory here is a compressed, evaluative trace, not a transcript. This makes Reflexion well-suited to iterative tasks (coding, HotpotQA, AlfWorld) where the lesson is more useful than the log, but it assumes a feedback signal and a repeatable task structure.

**Compositional skill libraries (Voyager).** Wang et al. (2023) push memory further from text toward *executable code*: Voyager incrementally grows a library of verified Minecraft skills, each retrievable and composable into new behaviors. Memory is procedural rather than declarative, and the agent's capabilities compound as the library grows — explicitly framed as a defense against catastrophic forgetting. The cost is that this only works in environments where behaviors can be expressed as verifiable programs.

**Contrast.** MemGPT optimizes for *recall fidelity* (remember the right token), Reflexion for *learning from experience* (remember the right lesson), and Voyager for *capability accumulation* (remember the right behavior). The three are largely orthogonal and increasingly combined in practice — e.g., a paging store of episodic reflections, or a skill library indexed by retrieval. Worth noting that earlier in-context approaches like ReAct (Yao et al., 2022) supplied only *working* memory within a single trajectory via interleaved Thought/Action/Observation traces, which exposed the gap these three lines of work then filled.

The current frontier is hybridization: persistent stores that contain a mix of raw episodes, distilled lessons, and reusable skills, with the agent itself choosing the granularity of recall.

## Citations

- [memgpt-packer-2023.md]: hierarchical/paging memory architecture with self-directed memory-management tool calls; framing as virtual context management
- [reflexion-shinn-2023.md]: verbal-RL framing of memory as an episodic buffer of natural-language reflections that condition subsequent trials
- [voyager-wang-2023.md]: ever-growing skill library of executable code as procedural long-horizon memory; explicit claim of mitigating catastrophic forgetting
- [react-yao-2022.md]: used as a contrast — Thought/Action/Observation provides intra-trajectory working memory but no cross-episode persistence
