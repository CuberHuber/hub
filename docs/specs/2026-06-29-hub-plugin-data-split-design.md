# Hub as a Claude Code Plugin + Data-Home Split — Design (Sub-project A)

- **Date:** 2026-06-29
- **Status:** design approved in discussion, ready for implementation plan
- **Builds on:** v1 (`docs/specs/2026-06-25-project-hub-design.md`) + v1.1 (`docs/specs/2026-06-25-idea-incubation-v1.1-design.md`)
- **Plugin source home:** `~/Developer/hub/` · **Data home (new):** `~/.hub/`

---

## 1. Goal & context

Today `~/Developer/hub/` is **both** the program (`bin/ lib/ test/ scripts/ .claude/`) and the user's personal data (`inbox.md registry.md themes.md relations.md notes/ ideas/ .hub/`), all in one git repo with `~/Developer/hub` hardcoded throughout the CLI, hook, and skills. That blocks two goals at once: it can't be open-sourced (personal captures are in the tree and history), and it can't be installed as a portable tool.

Sub-project A turns `~/Developer/hub` into a self-contained, location-independent **Claude Code plugin** and relocates all user data to a configurable home (default `~/.hub`), with ephemeral state in the Claude-Code-blessed plugin-data dir. This is the keystone that unblocks the later OSS/marketplace work and the small list/card features.

## 2. Scope

**In (Sub-project A):**
- Convert the repo to Claude Code plugin layout (`.claude-plugin/plugin.json` only — no marketplace; move `.claude/skills/` → `skills/`, `.claude/hooks/` → `hooks/`).
- New `lib/paths.ts` resolver: three separated homes (KB / config / state+cache), fully env-overridable, with documented fallbacks.
- Move the user data out of the repo into `~/.hub` (one-time migration script); stop tracking it in git.
- Simplify `creation-gate` to a pure creation gate declared via `hooks/hooks.json` using `${CLAUDE_PLUGIN_ROOT}`.
- Update skills to call the on-PATH `hub` command, add `allowed-tools`, apply progressive disclosure.
- Update tests for the new resolution; add `paths.test.ts`. Keep the suite green and TDD.

**Designed-in seam, built later:**
- **Per-project `.hub/project.json` marker** (cwd → registry id binding) — the resolver is structured to probe for it, but the routing feature ships in **Sub-project B**.

**Deferred (other sub-projects):**
- **B:** list/card features (`hub list`, `list projects`, `list ideas`, inline cards) + the per-project marker routing.
- **C:** OSS publish — README/LICENSE/CHANGELOG/CODE_OF_CONDUCT/SECURITY/`.github/`, **git-history scrub** of the personal data, optional `bun build --compile` binary.
- **Marketplace (separate repo, later):** a dedicated catalog repo with its own `.claude-plugin/marketplace.json` that lists hub via a `github` source — **not** part of this plugin repo.

**Non-goals:** no change to the capture/route/idea *semantics*; no new registry fields; no gbrain behavior change.

## 3. Architecture — three separated homes

| Home | Location | Lifetime | Holds |
|---|---|---|---|
| **Plugin code** | `${CLAUDE_PLUGIN_ROOT}` (`.../plugins/cache/hub/<version>/`) | ephemeral — path changes per version, old copy purged ~7 days after update | `bin/ lib/ hooks/ skills/ scripts/` |
| **Knowledge base** | `~/.hub` (override: `HUB_ROOT` → `config.data_home`) | durable, user-owned, visible | `inbox*.md registry.md themes.md relations.md notes/ ideas/ CLAUDE.md` |
| **Config** | `${XDG_CONFIG_HOME:-~/.config}/hub/` | durable | `config.json` (`data_home`, gbrain settings) |
| **Gate token** | `<dataHome>/.state/pending.json` | regenerable | creation-gate coordination token |
| **Cache** | `${CLAUDE_PLUGIN_DATA}` when set, else `${XDG_CACHE_HOME:-~/.cache}/hub` | regenerable; plugin-data deleted on uninstall | gbrain index cache |

Rationale grounded in research: Claude Code is silent on XDG and hardcodes `~/.claude/plugins/data/{id}/` for its own storage, so XDG is purely hub's *standalone-CLI* convention; the plugin path uses `${CLAUDE_PLUGIN_DATA}`. The KB stays visible (not buried in `~/.local/share`) to honor hub's "Markdown is the source of truth, read it without the tool" creed. The gbrain *cache* is regenerable and single-consumer (CLI only), so it may use plugin-data (its `{id}` is `hub-<marketplace>`, different from the `hub-inline` dev dir, and it's deleted on uninstall — all fine for a cache). The **gate token is the exception**: it is written by the agent/CLI and read by the hook, and `${CLAUDE_PLUGIN_DATA}` is injected for the hook but **not** guaranteed for the agent's tool calls — so the token lives at `<dataHome>/.state/pending.json`, a path both sides derive identically from `dataHome()`.

### Target repo tree (`~/Developer/hub` = plugin source)

```
hub/
  .claude-plugin/
    plugin.json            # manifest (semver authoritative) — marketplace lives in a separate repo, later
  bin/
    hub                    # launcher → auto on Bash PATH when plugin active
    hub.ts                 # CLI entry (logic unchanged; paths via lib/paths.ts)
  lib/
    paths.ts               # NEW — home resolution
    registry.ts route.ts relations.ts ideas.ts
  hooks/
    hooks.json             # NEW — creation-gate PreToolUse via ${CLAUDE_PLUGIN_ROOT}
    creation-gate.ts       # simplified; data-home aware
  skills/
    inbox/SKILL.md         # moved from .claude/skills/; hub-cmd + allowed-tools
    recall/SKILL.md
  scripts/
    gbrain-import.sh
    migrate-data-home.sh   # NEW — one-time data mover
  test/  *.test.ts + paths.test.ts
  config.example.json      # documents resolution + gbrain settings
  package.json .gitignore README.md CHANGELOG.md LICENSE CLAUDE.md
```

`.claude-plugin/` contains **only** `plugin.json` (the marketplace lives in a separate repo, built later); all component dirs live at the repo root (Claude Code rule).

## 4. Path resolution — `lib/paths.ts`

```ts
import { homedir } from "node:os";
import { join } from "node:path";

const env = (n: string) => { const v = process.env[n]; return v && v.trim() ? v : undefined; };

/** Canonical user knowledge base (source of truth). */
export function dataHome(): string {
  return env("HUB_ROOT") ?? configDataHome() ?? join(homedir(), ".hub");
}
/** XDG config dir for hub's OWN config (not user data). */
export function configHome(): string {
  return join(env("XDG_CONFIG_HOME") ?? join(homedir(), ".config"), "hub");
}
/** Gate-token path. MUST resolve identically for the hook (has CLAUDE_PLUGIN_DATA)
    and the agent/CLI that writes it (may NOT) → data-home-relative; depends on neither. */
export function tokenPath(): string {
  return join(dataHome(), ".state", "pending.json");
}
/** Regenerable cache (gbrain index, CLI-only). Prefer CC plugin-data; fall back to XDG cache. */
export function cacheHome(): string {
  return env("CLAUDE_PLUGIN_DATA")
    ?? join(env("XDG_CACHE_HOME") ?? join(homedir(), ".cache"), "hub");
}
/** Optional cwd→project binding via a .hub/project.json marker. Probe seam; consumed in Sub-project B. */
export function projectMarker(cwd: string): { id: string } | null { /* walk up for .hub/project.json */ return null; }

function configDataHome(): string | undefined { /* read configHome()/config.json :: data_home if present */ return undefined; }
```

- `HUB_ROOT` kept as the env name (existing CLI/tests already use it) — now points at the KB.
- Callers (`bin/hub.ts`, `hooks/creation-gate.ts`, the skills via the CLI) resolve through these functions. **No literal `~/Developer/hub` survives in code.**
- Every consumer that *writes* to `stateHome()`/`cacheHome()` must `mkdir -p` first (plugin-data may be unset for non-git/standalone runs — docs explicitly require an existence check).

## 5. The data homes in detail

**KB (`~/.hub`)** — exactly the capture surface that exists today, relocated verbatim: `inbox.md`, `inbox.archive.md`, `registry.md`, `themes.md`, `relations.md`, `notes/<project>/…`, `ideas/<slug>.md`. Plus a **dispatcher `~/.hub/CLAUDE.md`** (moved out of the repo): "type a thought here → `/inbox`". The repo's own `CLAUDE.md` becomes a plain contributor guide.

**Config (`~/.config/hub/config.json`)** — optional; default-free operation works without it. Shape:
```json
{ "data_home": "~/.hub", "gbrain": { "enabled": true } }
```

**Token/cache** — the creation-gate token at `tokenPath()` (`<dataHome>/.state/pending.json`), written by `hub gate-confirm-*` and read by the hook; the gbrain index under `cacheHome()`. Both regenerable; safe to lose.

## 6. `creation-gate` — simplified

The current gate carries machinery from the code+data cohabitation era: a broad **write-protection** layer (only the capture surface writable unless `HUB_DEV=1`) and a **foreign-repo** check (don't write notes into another project's `.git`). With code and data now separated, that machinery is obsolete: the data home `~/.hub` is a dedicated user dir, not a code repo, and foreign skills have no reason to target it.

**New gate = creation-gate only:**
- Fires on `Write|Edit` to `<dataHome>/registry.md` or `<dataHome>/relations.md`.
- Blocks unless `tokenPath()` (`<dataHome>/.state/pending.json`) holds a matching `confirmed` token (same token protocol as today); clears the token on allow.
- **Dropped:** the `HUB_DEV` flag, the broad write-protection layer, and the `~/Developer` `developerRoot`/foreign-repo logic.

The token is written by tested CLI commands — `hub gate-confirm-project <id>` and `hub gate-confirm-relation <from> <type> <to>` — not hand-rolled JSON in the skill, so writer and reader agree on `tokenPath()`.

Declared in `hooks/hooks.json`:
```json
{ "hooks": { "PreToolUse": [ {
  "matcher": "Write|Edit",
  "hooks": [ { "type": "command",
    "command": "bun run \"${CLAUDE_PLUGIN_ROOT}/hooks/creation-gate.ts\"" } ]
} ] } }
```

> **Decided:** drop the broad write-protection (and `HUB_DEV`) entirely — only the registry/relations creation-token gate remains. The earlier "protect the hub folder from foreign writes" feature is superseded: its threat model (foreign skills dumping artifacts into the *repo*) no longer applies once data lives in `~/.hub`.

## 7. Skills — `skills/inbox`, `skills/recall`

- Replace every `bun run bin/hub.ts` with the on-PATH `hub` command.
- Add `allowed-tools` frontmatter (e.g. `Bash(hub *)`, `Read`, `Write`, `Edit`) per Academy skill-craft guidance.
- Progressive disclosure: keep `SKILL.md` lean; move verbose acceptance-scenario detail into a referenced `reference.md` so it doesn't burn context.
- Skills never hardcode paths — the `hub` CLI resolves the homes for them.
- `/inbox` writes the gate token via `hub gate-confirm-project <id>` / `hub gate-confirm-relation <from> <type> <to>` (not by hand-writing `pending.json`), so the token always lands at `tokenPath()`.

## 8. Manifest — `plugin.json`

This repo ships **only** the plugin manifest. `.claude-plugin/plugin.json`:
```json
{
  "name": "hub",
  "version": "1.0.0",
  "description": "Single-terminal capture-classify-route for many parallel projects. Markdown is the source of truth; gbrain is an optional recall index.",
  "author": { "name": "CuberHuber", "url": "https://github.com/CuberHuber" },
  "homepage": "https://github.com/CuberHuber/hub",
  "repository": "https://github.com/CuberHuber/hub",
  "license": "MIT",
  "keywords": ["capture", "notes", "routing", "markdown", "knowledge", "gbrain"],
  "hooks": "./hooks/hooks.json"
}
```
`skills/` and `bin/` are auto-discovered (no manifest entry needed).

**Marketplace — out of this repo (separate repo, later).** Distribution will come from a dedicated catalog repo with its own `.claude-plugin/marketplace.json` that references hub via a `github` source (`{ "source": "github", "repo": "CuberHuber/hub" }`) rather than `source: "./"`. That repo can list future plugins too. Until it exists, local install/dev uses `claude --plugin-dir ./hub`. The `plugin.json` `version` stays authoritative regardless of any future marketplace entry.

## 9. Per-project marker seam (built in Sub-project B)

A project repo may contain `.hub/project.json` = `{ "id": "<registry-id>" }` — a tiny, non-personal, commit-safe pointer (like `.git`). When `hub`/`/inbox` runs inside that directory, `projectMarker(cwd)` resolves the registry id and routes captures to the central `~/.hub/notes/<id>/…` automatically — no `@path` needed. Canonical data stays central; the marker only binds cwd → project. Sub-project A ships the resolver seam (returns `null` for now); B implements the probe + routing.

## 10. Migration — `scripts/migrate-data-home.sh`

One-time, idempotent, backed up:
1. `mkdir -p ~/.hub`.
2. Move `inbox.md inbox.archive.md registry.md themes.md relations.md notes/ ideas/` from the repo → `~/.hub/`.
3. `git rm --cached` those paths and add them to `.gitignore` so they stop being tracked going forward.
4. Move `~/Developer/hub/.hub/pending.json` → `stateHome()` (or just let it regenerate).
5. Seed `~/.hub/CLAUDE.md` (the dispatcher) if absent.
6. Print a summary of what moved and what to verify.

## 11. ⚠️ OSS history caveat (deferred to Sub-project C)

The personal captures are **already in git history** from earlier commits. Step 10.3 stops tracking them going forward but does **not** scrub history. Therefore: **the repo stays private until Sub-project C**, which will either start the public repo from a clean root or `git filter-repo` those paths out before any public push. No public remote/push in A or B.

## 12. Versioning

Explicit semver in `plugin.json`, authoritative over the marketplace entry (confirmed resolution order: `plugin.json` › marketplace-entry › git-SHA › `unknown`). Start at `1.0.0`. Users receive updates only when `version` is bumped, so: a release checklist + a CI check that asserts `version` changed whenever `lib/ bin/ hooks/ skills/` change; tag `vX.Y.Z`; maintain `CHANGELOG.md`.

## 13. Testing

- Most existing tests already use a temp `HUB_ROOT`; update the few that assume the `~/Developer/hub` layout.
- Add `test/paths.test.ts`: `dataHome` env→config→default order, `tokenPath` (data-home-relative), and `cacheHome` (plugin-data vs XDG fallback).
- Keep TDD and the suite green (currently 63/63).
- **Prereq documented:** the hook and CLI require `bun`. A `bun build --compile` standalone binary is a Sub-project C option for users without bun.

## 14. Open questions / risks

1. **bun dependency** — the hook and CLI require `bun`; acceptable for v1.0, compiled binary deferred to C.
2. **Marketplace** — built as a *separate* repo later; it will reference hub via a `github` source and define the install id (`hub@<marketplace>`). Out of scope for A.

**Resolved in discussion:** gate simplified to the creation-token only — broad write-protection + `HUB_DEV` dropped (§6); spec language is English (OSS direction).

## 15. Self-review

- **Placeholders:** none (`projectMarker`/`configDataHome` are intentionally stubbed seams with described behavior, not TBDs).
- **Consistency:** the resolution table (§3) matches `lib/paths.ts` (§4), the migration targets (§10), and the gate's token path (§6). `plugin.json`-authoritative versioning (§12) holds independently of the (separate, later) marketplace repo (§8).
- **Scope:** focused on the split + pluginization; features and OSS publish are explicitly deferred to B/C.
- **Ambiguity:** data-home default fixed to `~/.hub`; state/cache fixed to plugin-data-then-XDG; KB-vs-XDG and gate-simplification decisions are recorded, not left open-ended.
