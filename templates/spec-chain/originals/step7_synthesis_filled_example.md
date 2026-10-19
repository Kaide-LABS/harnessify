/Nia ### STEP 7: THE ARCHITECTURAL SYNTHESIS & R&D VALIDATION (Run in Claude Code)

**Role:** Act as the Principal Product Architect.
**Context:** I have a repository containing strategic intelligence, a `Master_PRD.md`, and four `LATERAL_PRD_v#.md` files. We are now consolidating our exploration into a single, lethal execution path for Zenith Bank Zecathon 6.0, Track 7 (inclusive digital banking for accessibility needs): a bank-agnostic, bolt-on accessibility module for camera-based security steps.

**YOUR INSTRUCTIONS:**

**1. TOTAL REPOSITORY INGESTION (MANDATORY):** Before writing a single word, you MUST read **every single file** present in this repository.
* Read `context.md` to internalize the user signal, the cited problem evidence, and the open questions.
* Read `Master_PRD.md` and all four `LATERAL_PRD_v#.md` files to understand the core bottleneck and the proposed variations.
* Analyze any existing code or configuration files to understand the current technical state of the project.

**2. EXTERNAL CONTEXT & R&D INGESTION (DIVIDE & CONQUER):** Do not synthesize in a vacuum. You MUST use your available research tools to validate your architecture, strictly following this routing:
* **The Engineering Sweep (`nia` MCP, or the GitHub API and web search if Nia is unavailable):** Find recent engineering blogs or public GitHub repos that validate the on-device stack: MediaPipe face/iris landmarks for gaze estimation and liveness, Web Speech or platform text-to-speech, and haptic feedback APIs.
* **The Academic Sweep (arXiv API at export.arxiv.org plus web search; the arxiv/paper-search/academic MCP servers are not in use):** Run a highly constrained search for recent (2024-2026) academic papers specifically on calibration-free gaze estimation on mobile front cameras, gaze-based PIN entry and its resistance to shoulder-surfing, and accessible liveness detection for visually impaired users. Do NOT research general theory. Find one or two specific algorithms or methodologies we can cite to prove our underlying logic is technically sound.

**3. Feature Extraction & "Frankenstein" Synthesis:** * **The Filter:** Strip out the safest, conventional ideas. Extract only the absolute highest-leverage, most distinct technical features from across ALL FIVE PRD documents, backed by the external research you just conducted.
* **The Architecture:** Wire the best routing mechanisms and processing loops from the Lateral PRDs into the most stable data structures from the Master PRD.
* **The Stack:** Ensure the architecture is strictly on-device and privacy-preserving. Show me exactly how the camera, landmark models, text-to-speech, haptics, and the host bank app's existing authentication call will handle this new combined flow. Any LLM use must be justified and kept out of the authentication decision path.

**4. The Strict Adjacency Guardrail:** You must verify that the combined architecture remains distinctly **DIFFERENT, ADJACENT, and MODULAR**. It must act as a bolt-on accessibility layer in front of the bank's existing security steps. Under no circumstances should it replicate Zenith Bank's (or any bank's) core proprietary engine: its app, its authentication backend, or its BVN/NIBSS flows. User groups A (blind/low-vision) and B (motor-impaired sighted) must stay distinct.

**5. The Deliverable (ULTIMATE_PRD.md):** Output a single, highly optimized file called `ULTIMATE_PRD.md`. Include:
* **The FDE Thesis:** A concise summary (with citations from `context.md`) explaining why this hybrid path is the most lethal for this challenge.
* **The System Map:** A granular look at the on-device processing pipeline for both user groups and the shared privacy layer.
* **State-of-the-Art Justification:** A dedicated section explicitly citing the specific blogs, repos, and **academic papers** you found that validate this specific Frankenstein data pipeline.
* **Execution Spec:** A detailed Phase 1 technical blueprint for Codex/Claude Code to build this foundation as a demoable hackathon MVP.

**Do not summarize your intent or acknowledge this instruction. Just execute the research sweeps, synthesize the data, and output the complete ULTIMATE_PRD.md file to the directory.**
