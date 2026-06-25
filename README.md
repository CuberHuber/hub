# Project Hub

Single-terminal capture + routing for many parallel projects.

## Usage

Open a Claude Code session in `~/Developer/hub/` and type a thought. The hub dispatcher (`CLAUDE.md`) routes it through `/inbox` automatically — it parses `@path` tags, `#themes`, checks whether the idea belongs to an existing project, and appends a routed note. If the thought is out of scope, it will propose a new entry (project / research / deal) and ask for confirmation before touching `registry.md`.

Run `/inbox` explicitly to process a raw capture. Run `/recall <query>` to search the gbrain read-index across all projects.

## Files

| File | Purpose |
|------|---------|
| `registry.md` | Source of truth — one row per project/research/deal |
| `inbox.md` | Raw, unrouted captures |
| `themes.md` | Cross-project theme links |
| `relations.md` | Typed edges between projects |
| `notes/<project>/` | Routed notes per project |

## Tests

```bash
bun test
```

Runs all helper suites (registry, route, relations, hub-cli, gate). All must pass before shipping.

## Docs

- Specs: `docs/specs/`
- Plans: `docs/plans/`
