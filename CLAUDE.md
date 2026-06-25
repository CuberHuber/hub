# Hub dispatcher

This directory is the project hub. When the user types a thought here, treat it as an inbox capture: invoke the `/inbox` skill (parse `@path`/`#themes`, check scope, route; if out of scope, propose a new project/research/deal and offer a typed relation — always with confirmation).

## State (source of truth = markdown)
- `registry.md` projects · `inbox.md` raw captures · `themes.md` theme links · `relations.md` typed edges · `notes/<project>/…` captured notes.

## Tags
- `@<path>` = where (project or project/component; filesystem path, typeahead).
- `/<skill>` = action (`/inbox`, `/recall`).
- `#<theme>` = theme + cross-project link.

## Integrations
- **gbrain** (MCP) — derived read-index for `/recall`. NOT written on capture; refresh via `scripts/gbrain-import.sh`. Query via MCP only (CLI unreliable here).
- Other skills (superpowers, gstack, ecc) trigger themselves by description — do not re-declare them here.

## Safeguards
- `creation-gate` (PreToolUse hook) blocks new registry rows / relations unless `~/Developer/hub/.hub/pending.json` holds a matching `confirmed` token. Bias to existing projects; never create without confirmation.
