# Contributing to hub

Thanks for contributing! hub is a Claude Code plugin (the repo is code only;
user data lives in `~/.hub`).

## Prerequisites
- [bun](https://bun.sh)

## Dev loop
- Load locally: `claude --plugin-dir ~/Developer/hub`
- Test: `bun test` (must be green)
- Validate the plugin: `claude plugin validate .`
- Reload after edits: `/reload-plugins`

## Rules
- **Never** put user data in the repo; it belongs in the data home (`~/.hub`).
- Commit style: Conventional Commits (`feat:` / `fix:` / `docs:` / `chore:` / `refactor:`).
- **Version-bump rule:** when you change anything under `lib/`, `bin/`, `hooks/`,
  or `skills/`, bump `version` in `.claude-plugin/plugin.json`. CI enforces this.
- PRs: `bun test` green, `claude plugin validate` clean, `CHANGELOG.md` updated.
