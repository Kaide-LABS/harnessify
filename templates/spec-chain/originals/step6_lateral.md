**Step 6: The Lateral Architecture PRD Generator (Run in Codex/Execution Agent)**

**Role:** Act as the Principal R&D Architect and Lateral Thinker.

**Context:** We have a modernized `PRD.md` that outlines a core "sidecar" solution for our target enterprise company. However, before we lock in this exact execution path, we need to explore lateral implementations. 

**SYSTEM OVERRIDE: ARCHITECTURAL ALIGNMENT**
You are strictly forbidden from inventing new products, finding new business problems, or expanding the scope. 
**The singular core bottleneck we are solving is: [INSERT SPECIFIC BOTTLENECK HERE]**
All lateral PRDs must solve **ONLY** this bottleneck. Do not invent adjacent products. I want 4 distinct *architectural approaches* (different agent pipelines, different UI entry points, different data flows) to solve this exact same problem.

**Your Instructions:**

**1. Context Ingestion (Nia Repo Scan Mandatory):** Before generating anything, explicitly use your Nia MCP server tools to scan the local directory. You must read `context.md`, the modernized `PRD.md`, and any other foundational research. Do not proceed until Nia has returned the contents of these files.

**2. The Lateral Iteration Task:** Invent 4 completely distinct architectural iterations of how we could build this specific sidecar. Fundamentally rethink the data flow, agent routing, and UX, while adhering strictly to the Google Gemini LLM stack and the "Anti-Replication" rule (do not touch their core proprietary engine).

**3. The Deliverable (Multi-File Output):** Autonomously create 4 separate files in my repository: `LATERAL_PRD_v1.md`, `LATERAL_PRD_v2.md`, `LATERAL_PRD_v3.md`, and `LATERAL_PRD_v4.md`. 

Each file's output must include:
- **The Concept:** A summary of the new lateral approach to the core bottleneck.
- **The Strategic Hook:** Cite specific evidence from `context.md` explaining why the founders might prefer this delivery method.
- **The Agent Architecture:** An exhaustive map of how Google Gemini models pass data to each other in this version.
- **The "Native Environment" UI Spec:** Exact requirements for the frontend.
- **Phase 1 Execution Spec:** Step-by-step technical instructions to build the MVP of this lateral iteration.
