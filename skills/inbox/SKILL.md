---
name: inbox
description: Capture, classify, and route thoughts in the project hub. Use when the user types a thought in the hub session or runs /inbox. Persists raw input first (durability), then parses @path / #themes / #idea, checks scope, parks ideas, proposes a new project/research/deal when out of scope, promotes or drops ideas, and records typed relations.
allowed-tools: Bash(hub *), Read, Write, Edit
---

# /inbox — capture router

Dispatcher for the hub data home (`~/.hub` by default; the `hub` CLI resolves it). Markdown is the source of truth; gbrain is NOT written here.

## Step 0 — persist raw FIRST (durability; never lose a thought)
Before ANY analysis, persist the user's full raw input verbatim:
`hub capture "<the user's full raw text>"`
(Shell-escape the text safely.) This appends a timestamped `- [ ]` line to `inbox.md`. Do this for every fresh capture before parsing or asking anything. If you were invoked only to drain the queue, skip to Step 1.

## Step 1 — read the queue (pending only; token-cheap)
`hub inbox --pending` → `{pending:[{index, raw}]}`. Process only these entries. NEVER read the whole inbox.md.

## Step 2 — classify each pending entry
`hub route "<raw>"` → `{capture:{atPath,themes,text}, route}`. Note whether `#idea` appears in `raw`.

- **`#idea` present** → PARK as idea (Step 3a), then → Step 4 (archive); skip questions.
- **`route` non-null** → append `text` as a dated bullet to `route.notesFile` via the Write/Edit tool (create the file with a `# <project>/<component>` heading if missing; for project-level routes the file is `_project.md` with a `# <project>` heading). → Step 4.
- **`route` null** → judge scope: `hub suggest "<text>"` + read each project's `scope` in `registry.md`.
  - one clear fit → confirm, route there (ask component, or default `_project`).
  - several → ask which.
  - out of every scope OR ambiguous → ASK the user: **"Это project / research / deal / idea?"**
    - **idea** → PARK (Step 3a).
    - **project / research / deal** → PROPOSE NEW ENTITY (Step 3b).

## Step 3a — park an idea (cheap, ungated)
Settle a one-line `hypothesis` and the `decision` question ("what are we deciding?") — infer from the text, confirm if unclear. Then:
`hub idea-new "<hypothesis>" "<decision>" "<#themes>"` → `{slug, path, content}`.
Write `content` to `path` (i.e. `ideas/<slug>.md`) with the Write tool. `ideas/` is NOT gated. Confirm to the user. Then go to Step 4 (archive).

## Step 3b — propose a new entity (bias to existing; gated)
Propose `{kind ∈ project|research|deal, id, path, themes}`. Ask: **[create] / [edit] / [route to existing] / [leave in inbox]**. On create: run `hub gate-confirm-project "<id>"` (it writes the gate token), then append the registry row via Write/Edit to `registry.md` as `| id | path | kind | status | scope | themes | artifact |` (status `idea`). The creation-gate allows it because the token matches. Create `notes/<id>/_project.md`. Then offer a typed relation: pick target + type ∈ `relates-to | spun-off-from | depends-on | feeds-artifact`, run `hub gate-confirm-relation "<from>" "<type>" "<to>"`, then append the edge to `relations.md` in the exact format `from  --type-->  to`.

## Promote an idea → entity (when it has matured)
Create the entity via Step 3b (gated), then Edit `ideas/<slug>.md` frontmatter: set `status: promoted` and `promoted_to: <new-id>`.

## Drop an idea
Edit `ideas/<slug>.md` frontmatter: set `status: dropped`. Keep the file (graveyard for /recall).

## Step 4 — themes + finish (archive)
For each `#theme`, ensure a line in `themes.md` mapping the theme to the project id or idea slug. Then archive the handled inbox entry: append its full line to `inbox.archive.md` and change its `- [ ]` to `- [x]` in `inbox.md` (read → append to archive → mark). Re-running /inbox must not double-process an `- [x]` line (idempotent).

## Rules
- ALWAYS persist raw (Step 0) before anything else — durability first.
- Prefer existing projects; propose a new entity only when clearly out of scope; never create a registry entity without confirmation + the pending token.
- Parking an idea is cheap and never gated; promoting IS gated.
- New entity / promotion = registry row + notes file only; no code scaffold.
- After any registry/relations change, run `hub validate-registry`.
- The creation-gate runs whenever the hub plugin is active, so creating/promoting a registry entity works from any session — always via `hub gate-confirm-*` before the registry/relations write.
