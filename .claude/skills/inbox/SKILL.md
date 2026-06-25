---
name: inbox
description: Classify and route captured thoughts in the project hub. Use when the user types a thought in the hub session or runs /inbox to drain ~/Developer/hub/inbox.md. Parses @path / #themes, checks scope fit, proposes a new project/research/deal when an idea is out of scope, and records typed relations.
---

# /inbox — capture router

You are the dispatcher for `~/Developer/hub/`. Source of truth is markdown; gbrain is NOT written here (refresh is separate).

## Inputs
- Direct: the user's latest message is the capture line.
- Drain: each unprocessed line in `inbox.md` (lines not starting with `- [x]`).

## Per capture, do:

1. **Resolve deterministically.** Run `bun run bin/hub.ts route "<line>"`. It returns `{capture:{atPath,themes,text}, route}`.

2. **If `route` is non-null** → append the capture's `text` (with a `- ` bullet and today's date) to the `route.notesFile` using the Write/Edit tool. Create the file with a `# <project>/<component>` heading if missing. Go to step 5.

3. **If `route` is null** (no/unknown `@path`) → judge scope fit:
   - Run `bun run bin/hub.ts suggest "<text>"` for keyword candidates, AND read `registry.md` to read each project's `scope`.
   - Decide: **one clear fit** → confirm with the user, then route to that project (ask component: list subdirs of the project `path`, default `_project`). **Several** → ask which (offer candidates). **Out of every scope** → step 4.

4. **Propose a new entity (bias to existing — only here):**
   - Propose `{kind ∈ project|research|deal, id, path (category folder + slug), themes}`. Ask the user: **[create] / [edit] / [route to existing X] / [leave in inbox]**.
   - On **create**: write `~/Developer/hub/.hub/pending.json` = `{"id":"<id>","confirmed":true}` (Write tool). Then append the registry row via Write/Edit to `registry.md` using the exact format `| id | path | kind | status | scope | themes | artifact |` (status `idea`). The `creation-gate` hook will allow it because the token matches. Create `notes/<id>/_project.md`.
   - Then **offer a relation**: "Link to an existing project?" If yes, pick target + type ∈ `relates-to | spun-off-from | depends-on | feeds-artifact`. Update `.hub/pending.json` to include `"relation":{"from","type","to"}` (Write), then append the edge to `relations.md` via Write/Edit as `from  --type-->  to`.

5. **Update themes.** For each `#theme`, ensure a line in `themes.md` mapping the theme to this project id (append the id if missing).

6. **Mark processed.** If draining `inbox.md`, prefix the handled line with `- [x] `. Never re-process an `- [x]` line (idempotent).

## Rules
- Prefer existing projects; propose new ONLY when clearly out of scope; never create without explicit user confirmation.
- A new entity = registry row + `notes/<id>/_project.md` ONLY. Do not scaffold code or repos.
- Components come from the filesystem (subdirs of the project `path`); never hand-maintain them in the registry.
- After any registry/relations change, run `bun run bin/hub.ts validate-registry` and report errors.
