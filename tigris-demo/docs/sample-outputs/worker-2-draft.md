# worker-2 — Answer

**Task:** What are the leading approaches to long-horizon agent memory? Compare and contrast. Cite at least 3 papers.

## Synthesis

Long-horizon agent memory has converged on three broadly distinct architectures, each making a different bet about *what* should persist across an agent's lifetime and *how* the agent should access it: (1) hierarchical paged context, (2) verbal episodic reflection, and (3) executable skill libraries. Each is exemplified by a representative system below.

**Hierarchical / paged memory (MemGPT).** Packer et al. (2023) treat the LLM context window as analogous to RAM in an operating system, and introduce explicit tiers of "main context" and "external storage" with the model itself issuing function calls to page information in and out [memgpt-packer-2023]. The strength of this approach is that it is content-agnostic — anything textual (chat history, document chunks, scratchpad notes) can be stored — and it preserves verbatim fidelity. Its weakness is that retrieval quality depends on the model deciding *what* to page in, and the stored material is unstructured prose that the agent must re-read each time.

**Verbal episodic memory (Reflexion).** Shinn et al. (2023) replace the gradient-based learning signal of RL with linguistic self-reflection: after each trial the agent writes a free-form critique of what went wrong, and these critiques are appended to an episodic buffer that conditions future attempts [reflexion-shinn-2023]. This is memory *about* behavior rather than memory *of* events. It is cheap (no fine-tuning), works with scalar or natural-language feedback, and yields measurable gains on HotpotQA, AlfWorld, and HumanEval. The trade-off is that reflections are advisory text — the agent must re-interpret them on every step, and there is no guarantee a useful lesson will actually be applied.

**Skill libraries (Voyager).** Wang et al. (2023) take the opposite stance: rather than storing prose, Voyager stores *executable code* in an ever-growing skill library, indexed and retrieved compositionally for reuse in Minecraft [voyager-wang-2023]. Skills are temporally extended, interpretable, and most importantly *callable* — once a skill exists, the agent does not need to re-derive the behavior, only invoke it. This compounds capability rapidly (3.3× more unique items vs. prior SOTA) and largely sidesteps catastrophic forgetting because each skill is encapsulated. The cost is domain specificity: the approach assumes an environment where behavior can be cleanly serialized as code.

**Comparison.** The three approaches occupy distinct points on a *fidelity vs. abstraction* axis. MemGPT preserves raw content with the agent doing retrieval at inference time; Reflexion abstracts experiences into natural-language lessons that bias future generations; Voyager abstracts experiences into executable artifacts that *replace* future generations of the same behavior. They are also complementary rather than mutually exclusive: a production agent could plausibly use MemGPT-style paging for episodic dialogue, Reflexion-style critiques for policy improvement, and a Voyager-style skill cache for repeated subtasks. Worth noting is that the underlying control loop in all three traces back to interleaved reasoning-and-acting [react-yao-2022], which provides the substrate (Thought → Action → Observation) on which these memory layers are attached.

## Citations

- [memgpt-packer-2023]: OS-inspired hierarchical/paged memory architecture; basis for the "tiered context" approach.
- [reflexion-shinn-2023]: Verbal reinforcement and episodic reflection buffers as a learning-without-gradients mechanism.
- [voyager-wang-2023]: Skill library of executable code as compositional long-horizon memory; lifelong learning in Minecraft.
- [react-yao-2022]: Background — the Thought/Action/Observation loop on which the above memory systems are layered.
