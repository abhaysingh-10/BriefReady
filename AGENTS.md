# BriefReady Agent Instructions

See [`agent.md`](agent.md) for the full agent operating guide, non-negotiable engineering invariants, and verification commands.

Quick mandatory rules:
1. Read [`CODE_REVIEW_GRAPH.md`](CODE_REVIEW_GRAPH.md) before scanning `src/` or `api/`.
2. Read [`FINAL_IMPLEMENTATION_PLAN.md`](FINAL_IMPLEMENTATION_PLAN.md), [`PRD_v3.md`](PRD_v3.md), and [`PROJECT_STATUS.md`](PROJECT_STATUS.md) for current gaps, guarded Groq AI specs (`/api/analyze`), and 2-dev phase tasks.
3. Run `npm run graph:update` after any code change in `src/` or `api/`, and verify `npm test`, `npm run test:report`, `npm run build`, and `npm run graph:check`.
