# Reflexion: Language Agents with Verbal Reinforcement Learning

**Authors:** Noah Shinn, Federico Cassano, Edward Berman, Ashwin Gopinath, Karthik Narasimhan, Shunyu Yao
**Year:** 2023
**arXiv:** 2303.11366

## Abstract

Large language models (LLMs) have been increasingly used to interact with external environments (e.g., games, compilers, APIs) as goal-driven agents. However, it remains challenging for these language agents to quickly and efficiently learn from trial-and-error as traditional reinforcement learning methods require extensive training samples and expensive model fine-tuning. We propose Reflexion, a novel framework to reinforce language agents not by updating weights, but instead through linguistic feedback. Concretely, Reflexion agents verbally reflect on task feedback signals, then maintain their own reflective text in an episodic memory buffer to induce better decision-making in subsequent trials.

Reflexion is flexible enough to incorporate various types of feedback (scalar values or free-form language) and various sources of feedback (external or self-simulated), and obtains significant improvements over a baseline agent across diverse tasks (sequential decision-making, coding, language reasoning).

## Key contributions

- Verbal reinforcement: reflection text replaces gradient updates as the learning signal
- Episodic memory of reflections as a form of long-horizon agent memory
- Demonstrates strong results on HotpotQA, AlfWorld, HumanEval coding tasks
