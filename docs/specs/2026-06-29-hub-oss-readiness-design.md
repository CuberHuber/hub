# Hub OSS-Readiness — Design (Sub-project C)

- **Date:** 2026-06-29
- **Status:** design approved in discussion, ready for implementation plan
- **Builds on:** Sub-project A (`docs/specs/2026-06-29-hub-plugin-data-split-design.md`) — hub is now a Claude Code plugin with data in `~/.hub`
- **Decisions (locked):** license **MIT**, identity **CuberHuber**, scope **A** (all work local; the public push is a final, separately-confirmed step — NOT part of C's execution)

---

## 1. Goal & context

Sub-project A made hub a self-contained plugin with all user data in `~/.hub`. Sub-project C makes the repo **publishable**: standard OSS scaffolding, CI, an OSS-facing README, and removal of personal dev config from the tree — so the repo can later be pushed public with confidence.

**Key finding (verified): git history is already clean.** The user's actual captures were never committed — `registry.md`/`inbox.md` exist in history only as empty seed templates, the only tracked `notes/`/`ideas/` files were `.gitkeep`, and a full-history grep for personal markers returns only **test fixtures** (`agent-meetup`, `meetup-spec.md` in `gate.test.ts`/`relations.test.ts`). Therefore **no history rewrite/scrub is required** — the A spec's §11 caveat is resolved by this verification, not by `git filter-repo`.

## 2. Scope

**In (Sub-project C):**
- OSS scaffolding: `LICENSE`, `CHANGELOG.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, `CONTRIBUTING.md`, `.github/` (issue + PR templates, `dependabot.yml`).
- CI: `.github/workflows/ci.yml` (`bun test` + `claude plugin validate`), and a **version-bump check** (pure function + thin CLI + CI step).
- `README.md` rewrite for OSS users.
- Cleanup: gitignore + untrack `.claude/settings.local.json`; gitignore local cruft (`.idea/`, `.playwright-mcp/`, `.cast/`).

**Deferred / out:**
- **Public push** — creating `github.com/CuberHuber/hub` and pushing is the final outward-facing step, executed only on explicit go-ahead AFTER C. Documented in §7, not run.
- **Marketplace repo** — separate repo, later (unchanged from A).
- **`bun build --compile`** standalone binary — not in scope (bun remains a documented prerequisite).

**Non-goals:** no code/behavior changes to the plugin; no history rewrite (history is clean).

## 3. Files to create

All paths relative to `~/Developer/hub`.

### `LICENSE`
Standard MIT text, `Copyright (c) 2026 CuberHuber`.

### `CHANGELOG.md`
Keep a Changelog format. Single release entry:
```
## [1.0.0] - 2026-06-29
### Added
- Claude Code plugin packaging (.claude-plugin/plugin.json, hooks/hooks.json, skills/).
- lib/paths.ts — KB/config/token/cache resolution (HUB_ROOT -> config -> ~/.hub).
- hub gate-confirm-project / gate-confirm-relation CLI commands.
- One-time scripts/migrate-data-home.sh.
### Changed
- creation-gate simplified to the registry/relations confirm-token gate; moved to hooks/.
- Skills moved to skills/ (plugin layout); CLI on PATH via bin/.
- bin/hub launcher is location-independent.
### Removed
- HUB_DEV write-protection layer and the foreign-repo check (obsolete after data/code split).
```

### `SECURITY.md`
- Threat model: hub is **local-first** — the plugin code makes no network calls; gbrain is an optional local read-index. User data lives in `~/.hub` (the user owns it).
- The `creation-gate` PreToolUse hook prevents unconfirmed `registry.md`/`relations.md` writes.
- Reporting: open a private GitHub Security Advisory on the repo (or an issue for non-sensitive reports). No secrets/credentials are handled by hub.
- Supported versions: latest `1.x`.

### `CODE_OF_CONDUCT.md`
Contributor Covenant v2.1; contact = the project's GitHub (`https://github.com/CuberHuber/hub/issues`).

### `CONTRIBUTING.md`
- Prerequisites: **bun**.
- Dev loop: `claude --plugin-dir ~/Developer/hub`, `bun test`, `claude plugin validate .`, `/reload-plugins`.
- Data home note: never put user data in the repo; it lives in `~/.hub`.
- Commit style: Conventional Commits (`feat:`/`fix:`/`docs:`/`chore:`/`refactor:`).
- **Version-bump rule:** bump `.claude-plugin/plugin.json` `version` whenever `lib/`, `bin/`, `hooks/`, or `skills/` change (CI enforces it).
- PR process: tests + validate green, CHANGELOG updated.

### `.github/ISSUE_TEMPLATE/bug_report.md`, `feature_request.md`, `config.yml`
Standard markdown templates; `config.yml` sets `blank_issues_enabled: false`.

### `.github/PULL_REQUEST_TEMPLATE.md`
Checklist: tests pass, `claude plugin validate` passes, CHANGELOG updated, version bumped if code changed.

### `.github/workflows/ci.yml`
```yaml
name: ci
on:
  push:
    branches: [main]
  pull_request:
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: oven-sh/setup-bun@v2
      - run: bun test
  version-bump:
    if: github.event_name == 'pull_request'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with: { fetch-depth: 0 }
      - uses: oven-sh/setup-bun@v2
      - run: bun run scripts/check-version-bump.ts "origin/${{ github.base_ref }}"
```
(`claude plugin validate` is not run in CI — the `claude` CLI isn't available on hosted runners; validation is a documented local/contributor step. CI's authoritative gate is `bun test`.)

### `.github/dependabot.yml`
Weekly updates for the `github-actions` ecosystem (hub has no runtime package deps).

### `scripts/check-version-bump.ts` + `lib/version-check.ts`
- `lib/version-check.ts` (pure, testable): `needsBump(changedPaths: string[], versionChanged: boolean): { ok: boolean; reason: string }` — returns `ok:false` when any path matches `^(lib|bin|hooks|skills)/` and `versionChanged === false`.
- `scripts/check-version-bump.ts` (thin CLI): computes `changedPaths` via `git diff --name-only <base>...HEAD` and `versionChanged` by checking whether the `"version"` line of `.claude-plugin/plugin.json` differs across that range; calls `needsBump`; exits 1 with the reason if not ok.

## 4. Files to modify

### `README.md` (rewrite)
Sections: **What hub is** (one paragraph) · **Install** (`claude --plugin-dir ~/Developer/hub`; marketplace "coming later") · **Data model** (the three homes: `~/.hub` KB / `~/.config/hub` config / `${CLAUDE_PLUGIN_DATA}`-or-XDG cache; "Markdown is the source of truth") · **Usage** (`/inbox`, `/recall`, the `hub` CLI commands incl. `gate-confirm-*`) · **Tests** (`bun test`) · **Contributing** (pointer) · **License** (MIT). Removes the stale `~/.bun/bin/hub` + `~/.claude/skills` symlink "Use from anywhere" section (superseded by the plugin).

### `.gitignore`
Append: `.claude/settings.local.json`, `.idea/`, `.playwright-mcp/`, `.cast/`.

### Cleanup
If `.claude/settings.local.json` is tracked, `git rm --cached .claude/settings.local.json` (keep the file locally; stop publishing personal dev prefs).

## 5. Testing / acceptance

- `lib/version-check.ts` is unit-tested (`test/version-check.test.ts`): bump-required when a `lib/` path changed and version didn't; ok when version changed; ok when only docs changed.
- After all files land: `bun test` green, `claude plugin validate .` passes, `ci.yml`/`dependabot.yml` are valid YAML (a parse check), and a local dry-run of `scripts/check-version-bump.ts` against a synthetic base behaves.
- The CI workflow only *executes* once pushed — gated to §6/§7.

## 6. Explicit stop

C's execution ends at: **OSS-ready repo, committed locally on a branch, suite + validate green.** No GitHub repo creation, no push.

## 7. (Documented, not executed) eventual publish procedure

When the user gives explicit go-ahead, the final step is:
```bash
cd ~/Developer/hub
gh repo create CuberHuber/hub --public --source=. --remote=origin \
  --description "Single-terminal capture-classify-route for many parallel projects (Claude Code plugin)."
git push -u origin main
git tag v1.0.0 && git push origin v1.0.0
```
Then confirm CI is green on GitHub.

## 8. Open questions / risks

1. **`oven-sh/setup-bun` pin** — use `@v2`; dependabot will bump it. Acceptable.
2. **`settings.local.json` tracking** — the plan verifies tracked-vs-ignored at runtime and `git rm --cached` only if tracked.
3. **No runtime deps** → dependabot covers only `github-actions`; that's intentional, not a gap.

## 9. Self-review

- **Placeholders:** none. File contents are specified or sketched concretely; the version-check is a named pure function + CLI.
- **Consistency:** the version-bump rule appears identically in `CONTRIBUTING.md` (§3), `ci.yml` (§3), and `lib/version-check.ts` (§3) — all keyed on `^(lib|bin|hooks|skills)/` + `.claude-plugin/plugin.json` version. The "no history scrub" basis (§1) supersedes A-spec §11 and is justified by the verification, not assumed.
- **Scope:** focused on OSS-readiness; push + marketplace + compiled binary explicitly deferred.
- **Ambiguity:** "stop before push" is fixed (§6); CI runs `bun test` (not `claude validate`) for the runner-availability reason (§3).
