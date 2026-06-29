# hub — Claude Code plugin (source)

This repository is the **source of the hub plugin** — code only. User data lives in the data home (`~/.hub` by default), never here.

## Develop
- Load locally: `claude --plugin-dir ./` (from this repo) or `claude --plugin-dir ~/Developer/hub`.
- Test: `bun test` (all helper + gate suites must pass).
- Validate the plugin: `claude plugin validate .`
- Reload after edits: `/reload-plugins`.

## Layout
- `bin/hub.ts` + `bin/hub` — the CLI (auto on PATH when the plugin is active).
- `lib/` — pure helpers + `paths.ts` (the only place that resolves data/config/token/cache homes).
- `hooks/` — the `creation-gate` PreToolUse hook + `hooks.json`.
- `skills/inbox`, `skills/recall` — the two skills.
- `scripts/migrate-data-home.sh` — one-time migration of data out of an old combined checkout.

## Homes
- KB → `dataHome()` (`HUB_ROOT` → `~/.config/hub/config.json:data_home` → `~/.hub`).
- Gate token → `tokenPath()` = `<dataHome>/.state/pending.json`.
- gbrain cache → `cacheHome()` (`CLAUDE_PLUGIN_DATA` → `~/.cache/hub`).

See `docs/specs/2026-06-29-hub-plugin-data-split-design.md` and `docs/plans/2026-06-29-hub-plugin-data-split.md`.
