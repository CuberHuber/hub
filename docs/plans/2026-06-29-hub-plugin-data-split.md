# Hub Plugin + Data-Home Split — Implementation Plan (Sub-project A)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn `~/Developer/hub` into a self-contained, location-independent Claude Code plugin and move all user data to `~/.hub`, with the gate token data-home-relative and the gbrain cache in plugin-data.

**Architecture:** A new `lib/paths.ts` is the single source of path resolution (KB / config / token / cache), all env-overridable. The CLI, the (simplified) `creation-gate` hook, and the skills resolve through it; no file hardcodes `~/Developer/hub` or `~/.hub`. Skills and the hook move to plugin layout (`skills/`, `hooks/`) declared by `.claude-plugin/plugin.json`. A one-time migration script relocates the user's markdown out of the repo.

**Tech Stack:** Bun + TypeScript (`bun test`); Markdown skills; Claude Code plugin manifest + `hooks/hooks.json`; bash migration script.

## Global Constraints

- Plugin source repo: `~/Developer/hub`. Data home (new) default: `~/.hub`. Verbatim.
- **Run the implementation session with `HUB_DEV=1` until Task 4 completes** — the existing write-protection gate (`.claude/settings.json`) is still active until then and would otherwise block edits to `lib/`, `hooks/`, `bin/`, `docs/`. After Task 4 the old gate is gone and `HUB_DEV` is irrelevant.
- Path resolution lives ONLY in `lib/paths.ts`. No other file may contain the literal `~/Developer/hub` or `~/.hub`.
- Gate token path = `tokenPath()` = `<dataHome>/.state/pending.json` (both the hook and the writing CLI derive it identically from `dataHome()`; `${CLAUDE_PLUGIN_DATA}` is NOT used for the token). gbrain cache = `cacheHome()` = `${CLAUDE_PLUGIN_DATA}` → `${XDG_CACHE_HOME:-~/.cache}/hub`.
- Plugin layout: `.claude-plugin/` contains ONLY `plugin.json`; `skills/ hooks/ bin/ lib/ scripts/` live at the repo root. No `marketplace.json` (separate repo, later).
- `plugin.json` `version` is authoritative semver, start `1.0.0`.
- Pure helpers `lib/registry.ts`, `lib/route.ts`, `lib/relations.ts`, `lib/ideas.ts` are UNCHANGED.
- TDD; keep the suite green (currently 63 tests). Commit per task. Bun is a required runtime.
- The CLI is read-only EXCEPT `capture` and the two new `gate-confirm-*` commands (which write only the inbox / the token, never `registry.md`/`relations.md`).

---

### Task 1: `lib/paths.ts` — the home resolver

**Files:**
- Create: `lib/paths.ts`
- Test: `test/paths.test.ts`

**Interfaces:**
- Produces:
  - `dataHome(): string` — `HUB_ROOT` env → `config.json:data_home` → `~/.hub`
  - `configHome(): string` — `${XDG_CONFIG_HOME:-~/.config}/hub`
  - `tokenPath(): string` — `<dataHome>/.state/pending.json`
  - `cacheHome(): string` — `${CLAUDE_PLUGIN_DATA}` → `${XDG_CACHE_HOME:-~/.cache}/hub`
  - `projectMarker(cwd: string): { id: string } | null` — seam, returns `null` (built in Sub-project B)

- [ ] **Step 1: Write the failing test** — `test/paths.test.ts`

```ts
import { test, expect } from "bun:test";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { dataHome, configHome, tokenPath, cacheHome, projectMarker } from "../lib/paths";

const KEYS = ["HUB_ROOT", "CLAUDE_PLUGIN_DATA", "XDG_CONFIG_HOME", "XDG_CACHE_HOME"];
function withEnv(patch: Record<string, string | undefined>, fn: () => void) {
  const saved: Record<string, string | undefined> = {};
  for (const k of KEYS) { saved[k] = process.env[k]; delete process.env[k]; }
  for (const [k, v] of Object.entries(patch)) { if (v !== undefined) process.env[k] = v; }
  try { fn(); } finally {
    for (const k of KEYS) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; }
  }
}

test("dataHome: HUB_ROOT wins", () => {
  withEnv({ HUB_ROOT: "/custom/kb" }, () => expect(dataHome()).toBe("/custom/kb"));
});

test("dataHome: defaults to ~/.hub", () => {
  withEnv({}, () => expect(dataHome()).toBe(join(homedir(), ".hub")));
});

test("dataHome: config.json data_home (with ~ expansion) when no HUB_ROOT", () => {
  const cfgRoot = mkdtempSync(join(tmpdir(), "hubcfg-"));
  mkdirSync(join(cfgRoot, "hub"), { recursive: true });
  writeFileSync(join(cfgRoot, "hub", "config.json"), JSON.stringify({ data_home: "~/my-kb" }));
  withEnv({ XDG_CONFIG_HOME: cfgRoot }, () => expect(dataHome()).toBe(join(homedir(), "my-kb")));
});

test("configHome: honors XDG_CONFIG_HOME, else ~/.config/hub", () => {
  withEnv({ XDG_CONFIG_HOME: "/x/cfg" }, () => expect(configHome()).toBe(join("/x/cfg", "hub")));
  withEnv({}, () => expect(configHome()).toBe(join(homedir(), ".config", "hub")));
});

test("tokenPath: data-home-relative, never plugin-data", () => {
  withEnv({ HUB_ROOT: "/kb", CLAUDE_PLUGIN_DATA: "/plugindata" }, () =>
    expect(tokenPath()).toBe(join("/kb", ".state", "pending.json")));
});

test("cacheHome: CLAUDE_PLUGIN_DATA wins, else XDG_CACHE_HOME/hub, else ~/.cache/hub", () => {
  withEnv({ CLAUDE_PLUGIN_DATA: "/pd" }, () => expect(cacheHome()).toBe("/pd"));
  withEnv({ XDG_CACHE_HOME: "/c" }, () => expect(cacheHome()).toBe(join("/c", "hub")));
  withEnv({}, () => expect(cacheHome()).toBe(join(homedir(), ".cache", "hub")));
});

test("projectMarker: seam returns null for now", () => {
  expect(projectMarker(process.cwd())).toBeNull();
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd ~/Developer/hub && bun test test/paths.test.ts`
Expected: FAIL (cannot find module `../lib/paths`).

- [ ] **Step 3: Implement `lib/paths.ts`**

```ts
import { homedir } from "node:os";
import { join } from "node:path";
import { existsSync, readFileSync } from "node:fs";

const env = (n: string): string | undefined => {
  const v = process.env[n];
  return v && v.trim() ? v : undefined;
};

function expandTilde(p: string): string {
  return p.startsWith("~/") ? join(homedir(), p.slice(2)) : p;
}

/** XDG config dir for hub's OWN config (not user data). */
export function configHome(): string {
  return join(env("XDG_CONFIG_HOME") ?? join(homedir(), ".config"), "hub");
}

function configDataHome(): string | undefined {
  const file = join(configHome(), "config.json");
  if (!existsSync(file)) return undefined;
  try {
    const cfg = JSON.parse(readFileSync(file, "utf8"));
    return cfg && typeof cfg.data_home === "string" && cfg.data_home.trim()
      ? expandTilde(cfg.data_home)
      : undefined;
  } catch {
    return undefined;
  }
}

/** Canonical user knowledge base (source of truth). */
export function dataHome(): string {
  return env("HUB_ROOT") ?? configDataHome() ?? join(homedir(), ".hub");
}

/** Gate-token path. Data-home-relative so the hook and the writing CLI agree
    regardless of whether CLAUDE_PLUGIN_DATA is set. */
export function tokenPath(): string {
  return join(dataHome(), ".state", "pending.json");
}

/** Regenerable cache (gbrain index, CLI-only). Prefer CC plugin-data; fall back to XDG cache. */
export function cacheHome(): string {
  return env("CLAUDE_PLUGIN_DATA") ?? join(env("XDG_CACHE_HOME") ?? join(homedir(), ".cache"), "hub");
}

/** Optional cwd→project binding via a .hub/project.json marker. Seam; consumed in Sub-project B. */
export function projectMarker(_cwd: string): { id: string } | null {
  return null;
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `cd ~/Developer/hub && bun test test/paths.test.ts`
Expected: PASS (7 tests).

- [ ] **Step 5: Commit**

```bash
cd ~/Developer/hub && git add lib/paths.ts test/paths.test.ts && git commit -m "feat: lib/paths.ts — KB/config/token/cache resolution"
```

---

### Task 2: Rewire `bin/hub.ts` and `bin/hub` to `lib/paths`

**Files:**
- Modify: `bin/hub.ts:5`, `bin/hub`

**Interfaces:**
- Consumes: `dataHome()` from `lib/paths` (Task 1).

- [ ] **Step 1: Replace the hardcoded HUB constant in `bin/hub.ts`**

Replace line 5:
```ts
const HUB = process.env.HUB_ROOT || `${process.env.HOME}/Developer/hub`;
```
with (and add the import after the existing `lib/ideas` import on line 3):
```ts
import { dataHome } from "../lib/paths";

const HUB = dataHome();
```
Everything else in `bin/hub.ts` is unchanged (it already uses `${HUB}/…`).

- [ ] **Step 2: Make the `bin/hub` launcher location-independent**

Replace the whole of `bin/hub` (currently `exec bun run "$HOME/Developer/hub/bin/hub.ts" "$@"`) with:
```bash
#!/usr/bin/env bash
exec bun run "$(cd "$(dirname "$0")" && pwd)/hub.ts" "$@"
```
Then: `chmod +x ~/Developer/hub/bin/hub`.

- [ ] **Step 3: Run the full suite to confirm no regression**

Run: `cd ~/Developer/hub && bun test`
Expected: PASS (all existing suites + `paths.test.ts`). The CLI/capture/global tests set `HUB_ROOT`, which `dataHome()` honors first, so behavior is unchanged.

- [ ] **Step 4: Commit**

```bash
cd ~/Developer/hub && git add bin/hub.ts bin/hub && git commit -m "refactor: bin/hub resolves data home via lib/paths (no hardcoded path)"
```

---

### Task 3: `hub gate-confirm-project` / `gate-confirm-relation` write commands

**Files:**
- Modify: `bin/hub.ts` (add two command branches + import `tokenPath`)
- Test: `test/hub-gate-confirm.test.ts`

**Interfaces:**
- Consumes: `tokenPath()` from `lib/paths` (Task 1).
- Produces (CLI):
  - `hub gate-confirm-project "<id>"` → writes `{ "id": "<id>", "confirmed": true }` to `tokenPath()`; prints `{ok, tokenPath, token}`.
  - `hub gate-confirm-relation "<from>" "<type>" "<to>"` → writes `{ "id": "", "confirmed": true, "relation": { from, type, to } }`; prints `{ok, tokenPath, token}`.

- [ ] **Step 1: Write the failing test** — `test/hub-gate-confirm.test.ts`

```ts
import { test, expect } from "bun:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CWD = `${process.env.HOME}/Developer/hub`;

async function runIn(hubRoot: string, args: string[]) {
  const proc = Bun.spawn(["bun", "run", "bin/hub.ts", ...args], {
    cwd: CWD, stdout: "pipe", env: { ...process.env, HUB_ROOT: hubRoot, CLAUDE_PLUGIN_DATA: "" },
  });
  const out = await new Response(proc.stdout).text();
  await proc.exited;
  return JSON.parse(out);
}

test("gate-confirm-project writes a data-home-relative token", async () => {
  const tmp = mkdtempSync(join(tmpdir(), "hubtok-"));
  const r = await runIn(tmp, ["gate-confirm-project", "my-proj"]);
  expect(r.ok).toBe(true);
  expect(r.tokenPath).toBe(join(tmp, ".state", "pending.json"));
  expect(JSON.parse(readFileSync(join(tmp, ".state", "pending.json"), "utf8")))
    .toEqual({ id: "my-proj", confirmed: true });
});

test("gate-confirm-relation writes a relation token", async () => {
  const tmp = mkdtempSync(join(tmpdir(), "hubtok-"));
  const r = await runIn(tmp, ["gate-confirm-relation", "a", "depends-on", "b"]);
  expect(r.ok).toBe(true);
  expect(JSON.parse(readFileSync(join(tmp, ".state", "pending.json"), "utf8")))
    .toEqual({ id: "", confirmed: true, relation: { from: "a", type: "depends-on", to: "b" } });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd ~/Developer/hub && bun test test/hub-gate-confirm.test.ts`
Expected: FAIL (`gate-confirm-project` is an unknown command → `{"error":…}` → assertion fails).

- [ ] **Step 3: Implement the two branches**

In `bin/hub.ts`, change the import line added in Task 2 to also import `tokenPath`:
```ts
import { dataHome, tokenPath } from "../lib/paths";
```
Then add these two branches immediately BEFORE the final `} else {` (unknown-command) branch:
```ts
} else if (cmd === "gate-confirm-project") {
  const id = (arg ?? "").trim();
  const { mkdirSync } = await import("node:fs");
  const { dirname } = await import("node:path");
  const p = tokenPath();
  mkdirSync(dirname(p), { recursive: true });
  const token = { id, confirmed: true };
  await Bun.write(p, JSON.stringify(token));
  console.log(JSON.stringify({ ok: true, tokenPath: p, token }));
} else if (cmd === "gate-confirm-relation") {
  const a = process.argv.slice(3);
  const relation = { from: a[0] ?? "", type: a[1] ?? "", to: a[2] ?? "" };
  const { mkdirSync } = await import("node:fs");
  const { dirname } = await import("node:path");
  const p = tokenPath();
  mkdirSync(dirname(p), { recursive: true });
  const token = { id: "", confirmed: true, relation };
  await Bun.write(p, JSON.stringify(token));
  console.log(JSON.stringify({ ok: true, tokenPath: p, token }));
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `cd ~/Developer/hub && bun test test/hub-gate-confirm.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
cd ~/Developer/hub && git add bin/hub.ts test/hub-gate-confirm.test.ts && git commit -m "feat: hub gate-confirm-project/relation — write the gate token via CLI"
```

---

### Task 4: Simplify `creation-gate` and relocate it to `hooks/`

**Files:**
- Create: `hooks/creation-gate.ts`, `hooks/hooks.json`
- Replace: `test/gate.test.ts`
- Delete: `.claude/hooks/creation-gate.ts`, `.claude/settings.json`

**Interfaces:**
- Consumes: `parseRegistry` (`lib/registry`), `parseRelations` (`lib/relations`), `dataHome`/`tokenPath` (`lib/paths`).
- Produces: `evaluateGate(payload, { dataHome, pending }): GateResult` — blocks ONLY `<dataHome>/registry.md` and `<dataHome>/relations.md` writes without a matching confirmed token; everything else `{ block: false }`.

- [ ] **Step 1: Write the replacement test** — overwrite `test/gate.test.ts`

```ts
import { test, expect } from "bun:test";
import { evaluateGate } from "../hooks/creation-gate";

const HOME = "/Users/barista/.hub";

test("ignores writes to non-gated files (capture surface, notes, ideas)", () => {
  for (const fp of [`${HOME}/notes/x/_project.md`, `${HOME}/ideas/foo.md`, `${HOME}/themes.md`, `${HOME}/inbox.md`]) {
    expect(evaluateGate({ tool_input: { file_path: fp, content: "x" } }, { dataHome: HOME, pending: null }).block).toBe(false);
  }
});

test("blocks registry write with no confirmed token", () => {
  expect(evaluateGate({ tool_input: { file_path: `${HOME}/registry.md`, content: "| new-proj |" } },
    { dataHome: HOME, pending: null }).block).toBe(true);
});

test("allows registry write with matching confirmed token", () => {
  expect(evaluateGate({ tool_input: { file_path: `${HOME}/registry.md`, content: "| new-proj | researches/x | research | idea | s | #t | — |" } },
    { dataHome: HOME, pending: { id: "new-proj", confirmed: true } }).block).toBe(false);
});

test("blocks when token id does not match the new row", () => {
  expect(evaluateGate({ tool_input: { file_path: `${HOME}/registry.md`, content: "| other-proj | p | research | idea | s | #t | — |" } },
    { dataHome: HOME, pending: { id: "new-proj", confirmed: true } }).block).toBe(true);
});

test("does not gate a registry.md outside the data home", () => {
  expect(evaluateGate({ tool_input: { file_path: "/tmp/registry.md", content: "| x |" } },
    { dataHome: HOME, pending: { id: "x", confirmed: true } }).block).toBe(false);
});

test("blocks relation write that does not match token", () => {
  expect(evaluateGate({ tool_input: { file_path: `${HOME}/relations.md`, content: "a  --relates-to-->  b" } },
    { dataHome: HOME, pending: { id: "", confirmed: true, relation: { from: "x", type: "depends-on", to: "y" } } }).block).toBe(true);
});

test("blocks registry write when confirmed token has an empty id", () => {
  expect(evaluateGate({ tool_input: { file_path: `${HOME}/registry.md`, content: "| |" } },
    { dataHome: HOME, pending: { id: "", confirmed: true } }).block).toBe(true);
});

test("blocks when confirmed is not strictly true", () => {
  expect(evaluateGate({ tool_input: { file_path: `${HOME}/registry.md`, content: "| x |" } },
    { dataHome: HOME, pending: { id: "x", confirmed: 1 as any } }).block).toBe(true);
});

test("blocks registry write whose row id differs from the confirmed token (no substring spoof)", () => {
  expect(evaluateGate({ tool_input: { file_path: `${HOME}/registry.md`, content: "| y | researches/y | research | idea | mentions x | #t | — |" } },
    { dataHome: HOME, pending: { id: "x", confirmed: true } }).block).toBe(true);
});

test("allows a relation write that matches the confirmed token exactly", () => {
  expect(evaluateGate({ tool_input: { file_path: `${HOME}/relations.md`, content: "a  --relates-to-->  b" } },
    { dataHome: HOME, pending: { id: "", confirmed: true, relation: { from: "a", type: "relates-to", to: "b" } } }).block).toBe(false);
});

test("does not gate a note whose filename merely ends in registry.md", () => {
  expect(evaluateGate({ tool_input: { file_path: `${HOME}/notes/petro-lab/data-registry.md`, content: "- a note" } },
    { dataHome: HOME, pending: null }).block).toBe(false);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd ~/Developer/hub && bun test test/gate.test.ts`
Expected: FAIL (cannot find module `../hooks/creation-gate`).

- [ ] **Step 3: Implement `hooks/creation-gate.ts`**

```ts
import { parseRegistry } from "../lib/registry";
import { parseRelations } from "../lib/relations";
import { dataHome, tokenPath } from "../lib/paths";

export interface GatePayload {
  tool_name?: string;
  tool_input?: { file_path?: string; content?: string; new_string?: string };
}
export interface PendingToken {
  id: string; confirmed: boolean;
  relation?: { from: string; type: string; to: string };
}
export interface GateResult { block: boolean; reason?: string; }
export interface GateOpts { dataHome: string; pending: PendingToken | null; }

/** Block ONLY registry.md / relations.md creation in the data home unless a matching confirmed token exists. */
export function evaluateGate(payload: GatePayload, opts: GateOpts): GateResult {
  const fp = payload.tool_input?.file_path || "";
  const isRegistry = fp === `${opts.dataHome}/registry.md`;
  const isRelations = fp === `${opts.dataHome}/relations.md`;
  if (!isRegistry && !isRelations) return { block: false };

  const body = payload.tool_input?.content ?? payload.tool_input?.new_string ?? "";
  const t = opts.pending;
  if (!t || t.confirmed !== true) {
    return { block: true, reason: "creation-gate: no confirmed user decision. Run `hub gate-confirm-project <id>` (or gate-confirm-relation) before writing." };
  }
  if (isRegistry) {
    if (!t.id) return { block: true, reason: "creation-gate: token has no id; refusing registry write" };
    if (!parseRegistry(body).some((p) => p.id === t.id)) {
      return { block: true, reason: `creation-gate: no registry row with confirmed id "${t.id}" in the write` };
    }
  }
  if (isRelations) {
    const rel = t.relation;
    if (!rel || !parseRelations(body).some((e) => e.from === rel.from && e.type === rel.type && e.to === rel.to)) {
      return { block: true, reason: "creation-gate: no relation matching the confirmed token in the write" };
    }
  }
  return { block: false };
}

// --- stdin wrapper (runs as the hook) ---
if (import.meta.main) {
  const HOME = dataHome();
  const tok = tokenPath();
  const raw = await Bun.stdin.text();
  let payload: GatePayload = {};
  try { payload = JSON.parse(raw || "{}"); } catch { /* malformed → no-op */ }

  let pending: PendingToken | null = null;
  try { pending = JSON.parse(await Bun.file(tok).text()); } catch { pending = null; }
  if (pending && !pending.id && !pending.relation) pending = null;

  const res = evaluateGate(payload, { dataHome: HOME, pending });
  if (res.block) { console.error(res.reason); process.exit(2); }
  try { await Bun.write(tok, "{}"); } catch { /* ignore */ }
  process.exit(0);
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `cd ~/Developer/hub && bun test test/gate.test.ts`
Expected: PASS (11 tests).

- [ ] **Step 5: Create `hooks/hooks.json`**

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Write|Edit",
        "hooks": [
          { "type": "command", "command": "bun run \"${CLAUDE_PLUGIN_ROOT}/hooks/creation-gate.ts\"" }
        ]
      }
    ]
  }
}
```

- [ ] **Step 6: Delete the old hook and its project registration**

```bash
cd ~/Developer/hub && git rm .claude/hooks/creation-gate.ts .claude/settings.json
```
Expected: both removed. (`.claude/settings.local.json` — dev permissions — stays.)

- [ ] **Step 7: Manual hook smoke test (token round-trip)**

```bash
cd ~/Developer/hub && rm -rf /tmp/hubgate && mkdir -p /tmp/hubgate && \
  echo '{"tool_input":{"file_path":"/tmp/hubgate/registry.md","content":"| sneaky |"}}' | HUB_ROOT=/tmp/hubgate bun run hooks/creation-gate.ts; echo "blocked exit=$?"; \
  HUB_ROOT=/tmp/hubgate bun run bin/hub.ts gate-confirm-project sneaky >/dev/null && \
  echo '{"tool_input":{"file_path":"/tmp/hubgate/registry.md","content":"| sneaky | p | research | idea | s | #t | — |"}}' | HUB_ROOT=/tmp/hubgate bun run hooks/creation-gate.ts; echo "allowed exit=$?"
```
Expected: first invocation prints the gate reason and `blocked exit=2`; after `gate-confirm-project`, the second prints nothing and `allowed exit=0`.

- [ ] **Step 8: Commit**

```bash
cd ~/Developer/hub && git add hooks/creation-gate.ts hooks/hooks.json test/gate.test.ts .claude && git commit -m "feat: simplify creation-gate to the token-only gate; move to hooks/ (plugin layout)"
```

---

### Task 5: Move skills to `skills/` and update them

**Files:**
- Rename: `.claude/skills/inbox/SKILL.md` → `skills/inbox/SKILL.md`; `.claude/skills/recall/SKILL.md` → `skills/recall/SKILL.md`
- Modify: both moved `SKILL.md` files

**Interfaces:**
- Consumes: the on-PATH `hub` command incl. `gate-confirm-*` (Tasks 2–3); the data home `~/.hub`.

- [ ] **Step 1: Move the skill dirs (preserve git history)**

```bash
cd ~/Developer/hub && mkdir -p skills && git mv .claude/skills/inbox skills/inbox && git mv .claude/skills/recall skills/recall
```

- [ ] **Step 2: Edit `skills/inbox/SKILL.md`**

a. Replace the frontmatter block (lines 1–4) — add `allowed-tools`:
```markdown
---
name: inbox
description: Capture, classify, and route thoughts in the project hub. Use when the user types a thought in the hub session or runs /inbox. Persists raw input first (durability), then parses @path / #themes / #idea, checks scope, parks ideas, proposes a new project/research/deal when out of scope, promotes or drops ideas, and records typed relations.
allowed-tools: Bash(hub *), Read, Write, Edit
---
```

b. Replace the dispatcher line:
```
Dispatcher for `~/Developer/hub/`. Markdown is the source of truth; gbrain is NOT written here.
```
with:
```
Dispatcher for the hub data home (`~/.hub` by default; the `hub` CLI resolves it). Markdown is the source of truth; gbrain is NOT written here.
```

c. Replace the entire "Step 3b" paragraph (currently the line starting "Propose `{kind ∈ project|research|deal, id, path, themes}`. Ask:") with:
```
Propose `{kind ∈ project|research|deal, id, path, themes}`. Ask: **[create] / [edit] / [route to existing] / [leave in inbox]**. On create: run `hub gate-confirm-project "<id>"` (it writes the gate token), then append the registry row via Write/Edit to `registry.md` as `| id | path | kind | status | scope | themes | artifact |` (status `idea`). The creation-gate allows it because the token matches. Create `notes/<id>/_project.md`. Then offer a typed relation: pick target + type ∈ `relates-to | spun-off-from | depends-on | feeds-artifact`, run `hub gate-confirm-relation "<from>" "<type>" "<to>"`, then append the edge to `relations.md` in the exact format `from  --type-->  to`.
```

d. Replace the final Rules bullet:
```
- If your cwd is NOT `~/Developer/hub`, do Step 0 (capture) and idea parking only; defer creating/promoting a registry entity to a hub session, where the creation-gate is active.
```
with:
```
- The creation-gate runs whenever the hub plugin is active, so creating/promoting a registry entity works from any session — always via `hub gate-confirm-*` before the registry/relations write.
```

- [ ] **Step 3: Edit `skills/recall/SKILL.md`** — add `allowed-tools` to the frontmatter (recall needs the gbrain MCP tools, so keep it permissive but explicit):
```markdown
---
name: recall
description: Recall and explore knowledge across all hub projects via gbrain. Use when the user asks what they have on a topic, what relates to / feeds / depends on a project, what they worked on recently, or which projects have gone stale. Reads via gbrain MCP (the CLI is unreliable on this machine).
allowed-tools: Read, Bash(bash scripts/gbrain-import.sh)
---
```
(The gbrain MCP query tools are provided by the MCP server, not restricted here.)

- [ ] **Step 4: Verify the suite is still green (no test depends on the skill files)**

Run: `cd ~/Developer/hub && bun test`
Expected: PASS (unchanged count; skills are prompt artifacts, not unit-tested).

- [ ] **Step 5: Commit**

```bash
cd ~/Developer/hub && git add -A skills .claude && git commit -m "feat: move skills to skills/ (plugin layout); token via gate-confirm; allowed-tools"
```

---

### Task 6: Plugin manifest, config example, and CLAUDE.md split

**Files:**
- Create: `.claude-plugin/plugin.json`, `config.example.json`, `templates/data-home-CLAUDE.md`
- Replace: `CLAUDE.md` (repo → contributor guide)

**Interfaces:**
- Produces: the plugin manifest that auto-discovers `skills/` + `bin/` and wires `hooks/hooks.json`.

- [ ] **Step 1: Create `.claude-plugin/plugin.json`**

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

- [ ] **Step 2: Create `config.example.json`**

```json
{
  "data_home": "~/.hub",
  "gbrain": { "enabled": true }
}
```

- [ ] **Step 3: Create `templates/data-home-CLAUDE.md`** (seeded into `~/.hub` by the migration)

```markdown
# Hub data home

This directory is your hub knowledge base (the source of truth). Type a thought in a session opened here and it is treated as an inbox capture: the `/inbox` skill parses `@path`/`#themes`/`#idea`, checks scope, routes it, or parks it as an idea.

- `registry.md` projects · `inbox.md` raw captures · `themes.md` theme links · `relations.md` typed edges · `notes/<project>/…` routed notes · `ideas/<slug>.md` incubating ideas.
- `registry.md` / `relations.md` are gated: a new entity needs `hub gate-confirm-project|relation` first.
- The hub plugin code lives elsewhere (installed plugin); this directory holds only your data.
```

- [ ] **Step 4: Replace the repo `CLAUDE.md` with a contributor guide**

```markdown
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
```

- [ ] **Step 5: Validate the manifest**

Run: `cd ~/Developer/hub && claude plugin validate .`
Expected: validation passes (manifest + hook config + skill frontmatter OK). If the `claude` CLI is unavailable in this environment, skip and note it.

- [ ] **Step 6: Commit**

```bash
cd ~/Developer/hub && git add .claude-plugin/plugin.json config.example.json templates/data-home-CLAUDE.md CLAUDE.md && git commit -m "feat: plugin.json manifest + config example + repo/data-home CLAUDE split"
```

---

### Task 7: `scripts/migrate-data-home.sh` (+ test)

**Files:**
- Create: `scripts/migrate-data-home.sh`
- Test: `test/migrate.test.ts`

**Interfaces:**
- Consumes: `templates/data-home-CLAUDE.md` (Task 6).
- Behavior: moves the data files out of a repo checkout into the data home (`HUB_ROOT` or `~/.hub`), backs them up, stops tracking them in git, seeds the dispatcher.

- [ ] **Step 1: Write the failing test** — `test/migrate.test.ts`

```ts
import { test, expect } from "bun:test";
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CWD = `${process.env.HOME}/Developer/hub`;

test("migrate moves data into the data home and seeds the dispatcher", async () => {
  const repo = mkdtempSync(join(tmpdir(), "hubrepo-"));
  const dest = mkdtempSync(join(tmpdir(), "hubdata-"));
  // minimal fake repo with data + the template
  writeFileSync(join(repo, "registry.md"), "# Registry\n");
  writeFileSync(join(repo, "inbox.md"), "# Inbox\n");
  mkdirSync(join(repo, "notes", "p"), { recursive: true });
  writeFileSync(join(repo, "notes", "p", "_project.md"), "# p\n");
  mkdirSync(join(repo, "templates"), { recursive: true });
  writeFileSync(join(repo, "templates", "data-home-CLAUDE.md"), "# Hub data home\n");
  await Bun.spawn(["git", "init", "-q"], { cwd: repo }).exited;

  await Bun.spawn(["bash", `${CWD}/scripts/migrate-data-home.sh`, repo], {
    env: { ...process.env, HUB_ROOT: dest }, stdout: "pipe", stderr: "pipe",
  }).exited;

  expect(existsSync(join(dest, "registry.md"))).toBe(true);
  expect(existsSync(join(dest, "notes", "p", "_project.md"))).toBe(true);
  expect(existsSync(join(repo, "registry.md"))).toBe(false);              // moved out of the repo tree
  expect(readFileSync(join(dest, "CLAUDE.md"), "utf8")).toContain("Hub data home"); // dispatcher seeded
  expect(existsSync(join(dest, ".state"))).toBe(true);                    // token dir created
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd ~/Developer/hub && bun test test/migrate.test.ts`
Expected: FAIL (script does not exist yet).

- [ ] **Step 3: Implement `scripts/migrate-data-home.sh`**

```bash
#!/usr/bin/env bash
# One-time migration: move hub user data out of a combined repo checkout into the
# data home (HUB_ROOT or ~/.hub). Idempotent; backs up before moving.
set -euo pipefail

REPO="${1:-$HOME/Developer/hub}"
DEST="${HUB_ROOT:-$HOME/.hub}"
ITEMS=(inbox.md inbox.archive.md registry.md themes.md relations.md notes ideas)

mkdir -p "$DEST" "$DEST/.state"
BACKUP="$REPO/.migration-backup-$(date +%s)"
mkdir -p "$BACKUP"
echo "Migrating hub data: $REPO -> $DEST (backup: $BACKUP)"

for it in "${ITEMS[@]}"; do
  if [ -e "$REPO/$it" ]; then
    cp -R "$REPO/$it" "$BACKUP/"
    if [ -e "$DEST/$it" ]; then
      echo "  skip (already at dest): $it"
    else
      mv "$REPO/$it" "$DEST/"
      echo "  moved: $it"
    fi
  fi
done

# Stop tracking the data files in git (no error if untracked).
( cd "$REPO" && git rm -r --cached --ignore-unmatch "${ITEMS[@]}" >/dev/null 2>&1 || true )

# Seed the dispatcher CLAUDE.md if absent.
if [ ! -e "$DEST/CLAUDE.md" ] && [ -e "$REPO/templates/data-home-CLAUDE.md" ]; then
  cp "$REPO/templates/data-home-CLAUDE.md" "$DEST/CLAUDE.md"
  echo "  seeded: CLAUDE.md (dispatcher)"
fi

echo "Done. Review $DEST, then commit the .gitignore change in $REPO."
```
Then: `chmod +x ~/Developer/hub/scripts/migrate-data-home.sh`.

- [ ] **Step 4: Run the test to verify it passes**

Run: `cd ~/Developer/hub && bun test test/migrate.test.ts`
Expected: PASS (1 test).

- [ ] **Step 5: Commit**

```bash
cd ~/Developer/hub && git add scripts/migrate-data-home.sh test/migrate.test.ts && git commit -m "feat: one-time migrate-data-home.sh (move data → ~/.hub, backup, untrack)"
```

---

### Task 8: Cutover — gitignore data, full suite, plugin smoke test

**Files:**
- Modify: `.gitignore`

**Interfaces:**
- Consumes: everything above.

- [ ] **Step 1: Add the data files to `.gitignore`**

Append to `.gitignore`:
```
# user data lives in the data home (~/.hub), never in the plugin repo
/inbox.md
/inbox.archive.md
/registry.md
/themes.md
/relations.md
/notes/
/ideas/
/.hub/
/.state/
/.migration-backup-*/
```

- [ ] **Step 2: Run the FULL suite**

Run: `cd ~/Developer/hub && bun test`
Expected: PASS — `registry`, `route`, `relations`, `hub-cli`, `hub-capture`, `hub-global`, `ideas`, `gate`, `paths`, `hub-gate-confirm`, `migrate`.

- [ ] **Step 3: Plugin smoke test (manual; note if `claude` unavailable)**

```bash
cd ~/Developer/hub && claude plugin validate . && echo "VALID"
```
Expected: `VALID`. Then optionally load via `claude --plugin-dir .` in a scratch dir and confirm `hub` is on PATH and `/hub:inbox` is listed.

- [ ] **Step 4: Commit the cutover**

```bash
cd ~/Developer/hub && git add .gitignore && git commit -m "chore: gitignore user data (lives in the data home); plugin cutover complete"
```

- [ ] **Step 5: ⚠️ Run the real data migration (USER-AUTHORIZED, irreversible-ish)**

This moves the user's *actual* captures out of `~/Developer/hub` into `~/.hub`. Confirm with the user first. It backs up to `~/Developer/hub/.migration-backup-<ts>/`.
```bash
cd ~/Developer/hub && bash scripts/migrate-data-home.sh
```
Expected: prints each moved item; `~/.hub/` now holds `registry.md inbox.md themes.md relations.md notes/ ideas/ .state/ CLAUDE.md`; the repo working tree no longer has them. Verify `~/.hub/registry.md` matches the old content, then `git status` (data files now untracked/ignored).

- [ ] **Step 6: Final verification**

Run: `cd ~/Developer/hub && HUB_ROOT=~/.hub bun run bin/hub.ts validate-registry`
Expected: `{"ok":true,"errors":[]}` reading the migrated registry from `~/.hub`.

---

## Self-Review

**1. Spec coverage:** §2 scope → Tasks 1–8. §3 three homes / tree → Tasks 1 (paths), 4–6 (layout). §4 `lib/paths.ts` (dataHome/configHome/tokenPath/cacheHome/projectMarker) → Task 1. §5 KB/config/token/cache detail → Tasks 1, 6, 7. §6 simplified gate + `hooks.json` + gate-confirm token → Tasks 3, 4. §7 skills (hub cmd, allowed-tools, gate-confirm) → Task 5. §8 manifest (no marketplace) → Task 6. §9 marker seam → Task 1 (`projectMarker` returns null). §10 migration → Task 7 + Task 8 step 5. §11 OSS history caveat → no public push in this plan. §12 versioning (`1.0.0`, authoritative) → Task 6. §13 testing (paths/gate/migrate suites, green) → Tasks 1,3,4,7,8. No gaps.

**2. Placeholder scan:** No "TBD/TODO". Every code/test step shows complete content. The manual `claude plugin validate` steps note the fallback if the CLI is absent.

**3. Type consistency:** `dataHome()/configHome()/tokenPath()/cacheHome()/projectMarker()` defined in Task 1 are consumed unchanged in Tasks 2 (`dataHome`), 3 (`tokenPath`), 4 (`dataHome`,`tokenPath`). `GateOpts = { dataHome, pending }` in Task 4 matches every `evaluateGate(...)` call in the Task 4 test. The token shape `{ id, confirmed, relation? }` written by `gate-confirm-*` (Task 3) matches `PendingToken` read by the gate (Task 4). CLI command names (`gate-confirm-project`, `gate-confirm-relation`) match their callers in the skill (Task 5).
