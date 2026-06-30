# Hub OSS-Readiness — Implementation Plan (Sub-project C)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the hub plugin repo publishable — OSS scaffolding, CI, an OSS-facing README, and removal of personal dev config — all committed locally; the public push is NOT part of this plan.

**Architecture:** Mirror the `remember` plugin's OSS file set. Most files are static (docs/templates/YAML); the only logic is a small, unit-tested `needsBump` version-check used by CI. No plugin code/behavior changes; git history is already clean (verified — see spec §1), so no history rewrite.

**Tech Stack:** Markdown + GitHub Actions YAML; Bun + TypeScript for the version-check; `bun test`.

## Global Constraints

- Repo: `~/Developer/hub` (the plugin source). Verbatim.
- License: **MIT**, `Copyright (c) 2026 CuberHuber`. Identity: **CuberHuber** (`https://github.com/CuberHuber`).
- **Do NOT create a GitHub repo or push.** This plan ends at "OSS-ready, committed locally on a branch." The publish procedure is documented in the spec §7, not executed.
- No plugin code/behavior changes; `lib/registry.ts`, `lib/route.ts`, `lib/relations.ts`, `lib/ideas.ts`, `lib/paths.ts`, `bin/`, `hooks/`, `skills/` are unchanged except the NEW `lib/version-check.ts`.
- Version-bump rule (used identically in CONTRIBUTING, ci.yml, lib/version-check): code under `^(lib|bin|hooks|skills)/` changing requires `.claude-plugin/plugin.json` `version` to change.
- Keep `bun test` green. TDD the one pure function. Commit per task. CI runs `bun test` only (the `claude` CLI is not on GitHub runners).
- Work on a feature branch off `main` (e.g. `feat/oss-readiness`); do not commit on `main` directly.

---

### Task 1: Root OSS docs

**Files:**
- Create: `LICENSE`, `CHANGELOG.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, `CONTRIBUTING.md`

**Interfaces:** none (static docs). Produces: the standard OSS doc set referenced by README/PR template.

- [ ] **Step 1: Create `LICENSE` (MIT)**

```
MIT License

Copyright (c) 2026 CuberHuber

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

- [ ] **Step 2: Create `CHANGELOG.md`**

```markdown
# Changelog

All notable changes to this project are documented here. Format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/); this project adheres
to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-06-29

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
```

- [ ] **Step 3: Create `SECURITY.md`**

```markdown
# Security Policy

## Model
hub is **local-first**. The plugin code makes no network calls; gbrain is an
optional, local read-index. Your data lives in the data home (`~/.hub` by
default) — plain Markdown you own. hub handles no secrets or credentials.

A `PreToolUse` hook (`creation-gate`) blocks unconfirmed writes to
`registry.md` / `relations.md` in the data home.

## Supported versions
The latest `1.x` release.

## Reporting a vulnerability
Open a private GitHub Security Advisory on the repository. For non-sensitive
issues, a regular GitHub issue is fine.
```

- [ ] **Step 4: Create `CODE_OF_CONDUCT.md`**

Use the **Contributor Covenant v2.1** verbatim (canonical text:
`https://www.contributor-covenant.org/version/2/1/code_of_conduct/`), with the
enforcement contact set to: `https://github.com/CuberHuber/hub/issues`. (Paste
the full standard text; only the contact line is customized.)

- [ ] **Step 5: Create `CONTRIBUTING.md`**

```markdown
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
```

- [ ] **Step 6: Verify the suite still passes (sanity — no code changed)**

Run: `cd ~/Developer/hub && bun test`
Expected: PASS (unchanged count).

- [ ] **Step 7: Commit**

```bash
cd ~/Developer/hub && git add LICENSE CHANGELOG.md SECURITY.md CODE_OF_CONDUCT.md CONTRIBUTING.md && git commit -m "docs: OSS scaffolding (license, changelog, security, CoC, contributing)"
```

---

### Task 2: `.github/` templates + dependabot

**Files:**
- Create: `.github/ISSUE_TEMPLATE/bug_report.md`, `.github/ISSUE_TEMPLATE/feature_request.md`, `.github/ISSUE_TEMPLATE/config.yml`, `.github/PULL_REQUEST_TEMPLATE.md`, `.github/dependabot.yml`

**Interfaces:** none (GitHub metadata). Produces: contributor templates + dependency automation.

- [ ] **Step 1: Create `.github/ISSUE_TEMPLATE/bug_report.md`**

```markdown
---
name: Bug report
about: Something isn't working
labels: bug
---

**What happened**

**Expected**

**Steps to reproduce**

**Environment** (Claude Code version, bun version, OS)
```

- [ ] **Step 2: Create `.github/ISSUE_TEMPLATE/feature_request.md`**

```markdown
---
name: Feature request
about: Suggest an idea
labels: enhancement
---

**Problem**

**Proposed solution**

**Alternatives considered**
```

- [ ] **Step 3: Create `.github/ISSUE_TEMPLATE/config.yml`**

```yaml
blank_issues_enabled: false
```

- [ ] **Step 4: Create `.github/PULL_REQUEST_TEMPLATE.md`**

```markdown
## Summary

## Checklist
- [ ] `bun test` passes
- [ ] `claude plugin validate .` passes
- [ ] `CHANGELOG.md` updated
- [ ] Bumped `.claude-plugin/plugin.json` `version` if code under `lib/ bin/ hooks/ skills/` changed
```

- [ ] **Step 5: Create `.github/dependabot.yml`**

```yaml
version: 2
updates:
  - package-ecosystem: github-actions
    directory: /
    schedule:
      interval: weekly
```

- [ ] **Step 6: Presence check (a strict YAML lint runs later in CI)**

Run: `cd ~/Developer/hub && for f in .github/ISSUE_TEMPLATE/config.yml .github/dependabot.yml; do test -s "$f" || { echo "empty: $f"; exit 1; }; done && echo "github metadata present"`
Expected: prints `github metadata present`.

- [ ] **Step 7: Commit**

```bash
cd ~/Developer/hub && git add .github/ISSUE_TEMPLATE .github/PULL_REQUEST_TEMPLATE.md .github/dependabot.yml && git commit -m "chore: github issue/PR templates + dependabot"
```

---

### Task 3: Version-bump check (`lib/version-check.ts` + CLI)

**Files:**
- Create: `lib/version-check.ts`, `scripts/check-version-bump.ts`
- Test: `test/version-check.test.ts`

**Interfaces:**
- Produces: `needsBump(changedPaths: string[], versionChanged: boolean): { ok: boolean; reason: string }`.
- `scripts/check-version-bump.ts` (CLI): `bun run scripts/check-version-bump.ts <base-ref>` → prints the result JSON; exits 1 if a bump is required but missing.

- [ ] **Step 1: Write the failing test** — `test/version-check.test.ts`

```ts
import { test, expect } from "bun:test";
import { needsBump } from "../lib/version-check";

test("fails when code changed but version did not", () => {
  expect(needsBump(["lib/route.ts", "README.md"], false).ok).toBe(false);
});

test("passes when code changed and version bumped", () => {
  expect(needsBump(["bin/hub.ts"], true).ok).toBe(true);
});

test("passes when only docs/config changed (no bump needed)", () => {
  expect(needsBump(["README.md", "docs/x.md", ".gitignore"], false).ok).toBe(true);
});

test("detects code under hooks/ and skills/", () => {
  expect(needsBump(["hooks/creation-gate.ts"], false).ok).toBe(false);
  expect(needsBump(["skills/inbox/SKILL.md"], false).ok).toBe(false);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd ~/Developer/hub && bun test test/version-check.test.ts`
Expected: FAIL (cannot find module `../lib/version-check`).

- [ ] **Step 3: Implement `lib/version-check.ts`**

```ts
const CODE_RE = /^(lib|bin|hooks|skills)\//;

export function needsBump(
  changedPaths: string[],
  versionChanged: boolean,
): { ok: boolean; reason: string } {
  const codeChanged = changedPaths.some((p) => CODE_RE.test(p));
  if (codeChanged && !versionChanged) {
    return {
      ok: false,
      reason: "code under lib/|bin/|hooks/|skills/ changed but .claude-plugin/plugin.json version was not bumped",
    };
  }
  return { ok: true, reason: codeChanged ? "code changed and version bumped" : "no code change requiring a bump" };
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `cd ~/Developer/hub && bun test test/version-check.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Implement `scripts/check-version-bump.ts`**

```ts
import { needsBump } from "../lib/version-check";

const base = process.argv[2];
if (!base) { console.error("usage: check-version-bump <base-ref>"); process.exit(2); }

async function sh(cmd: string[]): Promise<string> {
  const p = Bun.spawn(cmd, { stdout: "pipe", stderr: "pipe" });
  const out = await new Response(p.stdout).text();
  await p.exited;
  return out;
}

const range = `${base}...HEAD`;
const changed = (await sh(["git", "diff", "--name-only", range]))
  .split("\n").map((s) => s.trim()).filter(Boolean);

// "version changed" = the "version": line of plugin.json was added/removed in the diff
const diff = await sh(["git", "diff", range, "--", ".claude-plugin/plugin.json"]);
const versionChanged = /^[+-]\s*"version"\s*:/m.test(diff);

const res = needsBump(changed, versionChanged);
console.log(JSON.stringify(res));
if (!res.ok) { console.error(`version-bump check failed: ${res.reason}`); process.exit(1); }
process.exit(0);
```

- [ ] **Step 6: Smoke-test the CLI against `main`**

Run: `cd ~/Developer/hub && bun run scripts/check-version-bump.ts main; echo "exit=$?"`
Expected: prints a JSON result. Because this branch adds `lib/version-check.ts` (code) it will report a required bump and `exit=1` — that is correct; resolve it in Step 7 by bumping the version.

- [ ] **Step 7: Bump the plugin version (this task adds `lib/` code) and commit**

Edit `.claude-plugin/plugin.json`: change `"version": "1.0.0"` to `"version": "1.0.1"`. Update `CHANGELOG.md`: add a new section above `## [1.0.0]`:
```
## [1.0.1] - 2026-06-29
### Added
- CI version-bump check (lib/version-check.ts + scripts/check-version-bump.ts).
```
Then:
```bash
cd ~/Developer/hub && git add lib/version-check.ts scripts/check-version-bump.ts test/version-check.test.ts .claude-plugin/plugin.json CHANGELOG.md && git commit -m "feat: CI version-bump check (lib/version-check + CLI)"
```
Re-run `bun run scripts/check-version-bump.ts main; echo "exit=$?"` → now `exit=0` (code change paired with a version bump).

---

### Task 4: CI workflow

**Files:**
- Create: `.github/workflows/ci.yml`

**Interfaces:**
- Consumes: `scripts/check-version-bump.ts` (Task 3); `bun test`.

- [ ] **Step 1: Create `.github/workflows/ci.yml`**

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
        with:
          fetch-depth: 0
      - uses: oven-sh/setup-bun@v2
      - run: bun run scripts/check-version-bump.ts "origin/${{ github.base_ref }}"
```

- [ ] **Step 2: Presence/shape check**

Run: `cd ~/Developer/hub && grep -q "bun test" .github/workflows/ci.yml && grep -q "check-version-bump" .github/workflows/ci.yml && echo "ci.yml OK"`
Expected: prints `ci.yml OK`. (The workflow runs only once pushed — gated.)

- [ ] **Step 3: Commit**

```bash
cd ~/Developer/hub && git add .github/workflows/ci.yml && git commit -m "ci: bun test + version-bump check on push/PR"
```

---

### Task 5: README rewrite

**Files:**
- Modify: `README.md` (full replace)

- [ ] **Step 1: Replace `README.md` with the OSS-facing content**

```markdown
# hub

Single-terminal **capture -> classify -> route** for many parallel projects, as a
Claude Code plugin. Type a thought; hub parses `@path` / `#themes`, checks
scope, and routes it to the right project — or parks it as an idea.
**Markdown is the source of truth**; gbrain is an optional local recall index.

## Install

hub is a Claude Code plugin. For local use / development:

\`\`\`bash
claude --plugin-dir /path/to/hub
\`\`\`

A marketplace install will come later. While the plugin is active, the `hub`
command is on your PATH.

**Prerequisite:** [bun](https://bun.sh).

## Data model — three homes

| Home | Default (override) | Holds |
|------|--------------------|-------|
| Knowledge base | `~/.hub` (`HUB_ROOT` -> `~/.config/hub/config.json` -> default) | `registry.md inbox.md themes.md relations.md notes/ ideas/` |
| Config | `~/.config/hub/config.json` | `data_home`, gbrain settings |
| State / cache | `${CLAUDE_PLUGIN_DATA}` -> `~/.cache/hub` | gate token, gbrain index |

Your knowledge base is plain Markdown you own and can read without the tool.
The plugin code never stores your data.

## Usage

- **`/inbox`** — capture, classify, and route a thought (or drain the queue).
- **`/recall`** — query across all projects via gbrain.
- **`hub` CLI** — `hub capture "<thought>"`, `hub inbox --pending`,
  `hub route "<line>"`, `hub suggest "<text>"`, `hub idea-new …`,
  `hub validate-registry`, `hub gate-confirm-project|relation`.

Creating a new project/relation is gated: writes to `registry.md` /
`relations.md` require `hub gate-confirm-*` first (enforced by a PreToolUse hook).

## Tests

\`\`\`bash
bun test
\`\`\`

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Validate the plugin with
`claude plugin validate .`.

## License

[MIT](LICENSE) © 2026 CuberHuber
```
(When writing the file, use real triple-backtick fences — the `\`\`\`` above are escaped only for this plan document.)

- [ ] **Step 2: Commit**

```bash
cd ~/Developer/hub && git add README.md && git commit -m "docs: rewrite README for OSS (plugin install + data model)"
```

---

### Task 6: Cleanup — untrack personal dev config

**Files:**
- Modify: `.gitignore`
- Untrack (if tracked): `.claude/settings.local.json`

- [ ] **Step 1: Append to `.gitignore`**

```
# personal dev config + local tool cruft (not for the public repo)
.claude/settings.local.json
.idea/
.playwright-mcp/
.cast/
```

- [ ] **Step 2: Untrack `settings.local.json` if tracked (keep the local file)**

Run:
```bash
cd ~/Developer/hub && if git ls-files --error-unmatch .claude/settings.local.json >/dev/null 2>&1; then git rm --cached .claude/settings.local.json && echo "untracked"; else echo "already untracked"; fi
```
Expected: prints `untracked` (currently tracked) or `already untracked`.

- [ ] **Step 3: Confirm ignored**

Run: `cd ~/Developer/hub && git check-ignore .claude/settings.local.json && git status --short .claude/settings.local.json`
Expected: `check-ignore` echoes the path; `status` shows `D  .claude/settings.local.json` (staged removal) or nothing.

- [ ] **Step 4: Commit**

```bash
cd ~/Developer/hub && git add .gitignore && git commit -m "chore: gitignore + untrack personal dev config (settings.local.json, local cruft)"
```

---

### Task 7: Verify and stop (no push)

**Files:** none.

- [ ] **Step 1: Full suite**

Run: `cd ~/Developer/hub && bun test`
Expected: PASS — all prior suites + `version-check` (one new test file).

- [ ] **Step 2: Plugin validation**

Run: `cd ~/Developer/hub && claude plugin validate . | tail -3`
Expected: `Validation passed` (with the known benign root-`CLAUDE.md` warning). If `claude` is unavailable, note it and continue.

- [ ] **Step 3: Confirm OSS files present**

Run: `cd ~/Developer/hub && ls LICENSE CHANGELOG.md SECURITY.md CODE_OF_CONDUCT.md CONTRIBUTING.md .github/workflows/ci.yml .github/dependabot.yml`
Expected: all listed, no errors.

- [ ] **Step 4: STOP — report OSS-ready; do NOT push**

Report the branch name and commit list. Do **not** run `gh repo create` or `git push`. Surface to the user, before any public push: *`.claude/settings.local.json`'s prior content (locale-revealing WebFetch domains; no secrets) remains in git history; if you want it purged before going public, a one-path `git filter-repo` can run at push time.* The publish procedure is in the spec §7.

---

## Self-Review

**1. Spec coverage:** §2 scaffolding → Tasks 1–2. §3 LICENSE/CHANGELOG/SECURITY/CoC/CONTRIBUTING → Task 1; `.github/` → Task 2; ci.yml + version-check → Tasks 3–4; README → Task 5. §4 `.gitignore` + untrack settings.local.json → Task 6. §5 testing (version-check unit tests, suite, validate) → Tasks 3, 7. §6 explicit stop → Task 7 Step 4. §7 publish procedure → documented, not executed (Task 7 Step 4 points to it). §8 settings.local.json history note → Task 7 Step 4. No gaps.

**2. Placeholder scan:** No "TBD/TODO". The only non-inline content is the Contributor Covenant 2.1 (Task 1 Step 4) — a fixed canonical standard text with one customized contact line, not a placeholder. Every code/YAML step shows full content.

**3. Type consistency:** `needsBump(changedPaths: string[], versionChanged: boolean)` defined in Task 3 Step 3 matches the Task 3 Step 1 tests and the Task 3 Step 5 CLI caller. The version-bump path regex `^(lib|bin|hooks|skills)/` is identical in `lib/version-check.ts` (Task 3), `CONTRIBUTING.md` (Task 1), `PULL_REQUEST_TEMPLATE.md` (Task 2), and `ci.yml`'s invocation (Task 4). `bun run scripts/check-version-bump.ts <base>` signature matches between Task 3 Step 5/6 and Task 4 ci.yml.
