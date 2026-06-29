---
name: recall
description: Recall and explore knowledge across all hub projects via gbrain. Use when the user asks what they have on a topic, what relates to / feeds / depends on a project, what they worked on recently, or which projects have gone stale. Reads via gbrain MCP (the CLI is unreliable on this machine).
allowed-tools: Read, Bash(bash scripts/gbrain-import.sh)
---

# /recall — query the brain

Markdown is the source of truth; gbrain is a derived read-index. If results look stale, run `scripts/gbrain-import.sh` first (refreshes the index; querying itself uses MCP).

## How to answer
- **Topic recall** ("what do I have on QUIC?") → gbrain MCP `query` / `search`; group hits by project.
- **Graph** ("what feeds the payments article?", "what depends on kern-neuro?") → `traverse_graph` / `get_backlinks` over the typed relations.
- **Theme slice** ("everything on #payments") → filter by tag, then `query`.
- **Time / focus** ("what did I move on this week?") → `get_timeline` / `get_recent_salience` / `find_trajectory`.
- **Hygiene** ("what's gone stale / orphaned?") → `find_orphans`.

Always cite the project id(s) and the source notes file for each result. Never use the `gbrain` CLI for queries (PGLite-WASM bug) — use MCP tools.
