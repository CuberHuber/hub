# Hub dispatcher

This directory is the project hub. When the user types a thought here, treat it as an inbox capture: invoke the `/inbox` skill (parse `@path`/`#themes`, check scope, route; if out of scope, propose a new project/research/deal and offer a typed relation — always with confirmation).

## State (source of truth = markdown)
- `registry.md` projects · `inbox.md` raw captures · `themes.md` theme links · `relations.md` typed edges · `notes/<project>/…` captured notes.

## Tags
- `@<path>` = where (project or project/component; filesystem path, typeahead).
- `/<skill>` = action (`/inbox`, `/recall`).
- `#<theme>` = theme + cross-project link.

## Ideas (incubation lane)
- Pre-registry ideas live in `ideas/<slug>.md` (hypothesis + decision question + #themes + research log). Parking is cheap and NOT gated.
- Capture is durable: `/inbox` persists raw input via `hub capture` BEFORE analysis, and classifies only `hub inbox --pending` (processed lines move to `inbox.archive.md`).
- An idea matures via research, then either PROMOTE → a registry entity (gated) or DROP → status dropped (kept for /recall).

## Integrations
- **gbrain** (MCP) — derived read-index for `/recall`. NOT written on capture; refresh via `scripts/gbrain-import.sh`. Query via MCP only (CLI unreliable here).
- Other skills (superpowers, gstack, ecc) trigger themselves by description — do not re-declare them here.

## Safeguards
- `creation-gate` (PreToolUse hook on Write|Edit) guards the hub root with two layers:
  1. **Write-protection** — outside a hub-development session, only the *capture surface* is writable: `inbox*.md`, `themes.md`, `notes/**`, `ideas/**`, `.hub/**`, `.remember/**`, `.cast/**` (plus `registry.md`/`relations.md`, gated below). Any other write under `~/Developer/hub` (e.g. `docs/`, `lib/`, `.claude/`, a foreign skill's spec) is hard-blocked (exit 2). To develop the hub itself, launch the session with `HUB_DEV=1` — that unlocks the full structural/dev surface. This is why `/inbox` capture/routing works from any session but foreign skills can't dump artifacts into the hub.
  2. **Creation gate** — new `registry.md` rows / `relations.md` edges require a matching `confirmed` token in `~/Developer/hub/.hub/pending.json`. The `HUB_DEV` flag does NOT bypass this. Bias to existing projects; never create without confirmation.
