# Changelog

All notable changes to this project are documented here. Format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/); this project adheres
to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.0.2] - 2026-06-29
### Added
- CI version-bump check (lib/version-check.ts + scripts/check-version-bump.ts).

### Changed
- Reset version scheme to a pre-1.0 baseline (renumbered 1.0.0 -> 0.0.1, 1.0.1 -> 0.0.2).

## [0.0.1] - 2026-06-29

### Added
- Claude Code plugin packaging (`.claude-plugin/plugin.json`, `hooks/hooks.json`, `skills/`).
- `lib/paths.ts` — KB/config/token/cache resolution (`HUB_ROOT` -> config -> `~/.hub`).
- `hub gate-confirm-project` / `hub gate-confirm-relation` CLI commands.
- One-time `scripts/migrate-data-home.sh`.

### Changed
- `creation-gate` simplified to the registry/relations confirm-token gate; moved to `hooks/`.
- Skills moved to `skills/` (plugin layout); CLI on PATH via `bin/`.
- `bin/hub` launcher is location-independent.

### Removed
- `HUB_DEV` write-protection layer and the foreign-repo check (obsolete after the data/code split).
