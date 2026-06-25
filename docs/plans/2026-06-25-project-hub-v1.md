# Project Hub v1 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a single-terminal "project hub" that captures thoughts into the right project/component, proposes new entities when ideas fall out of scope, links them with typed relations, and exposes recall over gbrain — all backed by human-editable markdown.

**Architecture:** Markdown files in `~/Developer/hub/` are the source of truth (registry, inbox, themes, relations, notes). Deterministic TypeScript helpers (Bun) parse/route; a `PreToolUse` hook (`creation-gate`) enforces that new projects/relations require explicit user confirmation. gbrain is a derived read-layer (variant B): refreshed via `gbrain import`, queried via MCP for `/recall`. Skills (`/inbox`, `/recall`) orchestrate the semantic steps and call the helpers.

**Tech Stack:** Bun + TypeScript (helpers, hook, `bun test`); Markdown (data + Claude skills); Claude Code skills/hooks/settings.json; gbrain via MCP (read) + `gbrain import` (refresh).

## Global Constraints

- Home: `~/Developer/hub/` (all hub state and code live here). Verbatim.
- Source of truth = markdown. gbrain = derived read-layer. **No per-write mirroring to gbrain** (variant B); refresh only via `gbrain import ~/Developer/hub/`.
- Tags: `@<path>` = route target (project or project/component), `/<skill>` = action, `#<theme>` = theme + link.
- Two-level routing: project → component. **Components are derived from the filesystem**, never hand-listed in the registry.
- Notes are centralized under `notes/<project>/…` — **never written inside a project's git repo**.
- Registry fields: `id · path · kind · status · scope · themes · artifact`. `kind ∈ {project, research, deal}`. `status ∈ {idea, active, paused, shipped, archived}`. `path` is relative to `~/Developer/`.
- Relation types (closed set): `relates-to`, `spun-off-from`, `depends-on`, `feeds-artifact`.
- `creation-gate` fires only on writes to `registry.md` / `relations.md`; blocks unless a confirmed pending token matches. Safeguard bias: prefer existing; create only with confirmation; new entity = metadata + notes file only (no code scaffold).
- gbrain accessed via **MCP in-session** (the `gbrain` CLI is unreliable on macOS 26.3 / PGLite-WASM); `gbrain import` used only for refresh.
- Spec of record: `~/Developer/hub/docs/specs/2026-06-25-project-hub-design.md`.

---

## File Structure

```
~/Developer/hub/
  registry.md            # registry table (source of truth)
  inbox.md               # raw capture buffer (@inbox door)
  themes.md              # #theme → [projects]
  relations.md           # typed edges
  notes/<project>/_project.md , <component>.md
  package.json           # Bun project
  .gitignore
  README.md
  lib/
    registry.ts          # parse/serialize/validate/append registry rows
    route.ts             # parseCapture + resolveRoute (@path → notes file)
    relations.ts         # parse/serialize/append typed edges
  bin/
    hub.ts               # read-only CLI: route, validate-registry, suggest
  .claude/
    settings.json        # registers creation-gate PreToolUse hook
    hooks/creation-gate.ts   # evaluateGate (pure) + stdin wrapper
    skills/inbox/SKILL.md
    skills/recall/SKILL.md
  scripts/
    gbrain-import.sh      # thin wrapper around `gbrain import`
  test/
    registry.test.ts route.test.ts relations.test.ts gate.test.ts
```

---

### Task 1: Scaffold hub repo, seed files, git init

**Files:**
- Create: `~/Developer/hub/package.json`, `.gitignore`, `registry.md`, `inbox.md`, `themes.md`, `relations.md`, `notes/.gitkeep`, `README.md`

**Interfaces:**
- Produces: the on-disk skeleton + `registry.md` table header used by every later task.

- [ ] **Step 1: Create `package.json`**

```json
{
  "name": "hub",
  "private": true,
  "type": "module",
  "scripts": {
    "test": "bun test",
    "hub": "bun run bin/hub.ts"
  }
}
```

- [ ] **Step 2: Create `.gitignore`**

```
node_modules/
.hub/pending.json
*.log
.DS_Store
```

- [ ] **Step 3: Create seed data files**

`registry.md`:
```markdown
# Registry

| id | path | kind | status | scope | themes | artifact |
|----|------|------|--------|-------|--------|----------|
```

`inbox.md`:
```markdown
# Inbox

<!-- Raw captures, one per line. Run /inbox to classify. Processed lines are marked with [x]. -->
```

`themes.md`:
```markdown
# Themes

<!-- #theme → projects -->
```

`relations.md`:
```markdown
# Relations

<!-- from  --type-->  to   (types: relates-to | spun-off-from | depends-on | feeds-artifact) -->
```

`notes/.gitkeep`: (empty file)

`README.md`:
```markdown
# Project Hub

Single-terminal capture + routing for many parallel projects. Open a Claude Code session in this directory and write thoughts; `/inbox` classifies and routes them. See `docs/specs/2026-06-25-project-hub-design.md`.
```

- [ ] **Step 4: Initialize git and commit**

Run:
```bash
cd ~/Developer/hub && git init && git add -A && git commit -m "chore: scaffold project hub skeleton"
```
Expected: a commit is created; `git status` shows a clean tree.

- [ ] **Step 5: Verify structure**

Run: `cd ~/Developer/hub && ls registry.md inbox.md themes.md relations.md notes/.gitkeep && git log --oneline`
Expected: all files listed; one commit shown.

---

### Task 2: `lib/registry.ts` — parse / serialize / validate / append

**Files:**
- Create: `lib/registry.ts`, `test/registry.test.ts`

**Interfaces:**
- Produces:
  - `type Kind = 'project' | 'research' | 'deal'`
  - `type Status = 'idea' | 'active' | 'paused' | 'shipped' | 'archived'`
  - `interface Project { id: string; path: string; kind: Kind; status: Status; scope: string; themes: string[]; artifact: string }`
  - `parseRegistry(md: string): Project[]`
  - `serializeRow(p: Project): string`
  - `validateProject(p: Project): string[]`  (empty array = valid)
  - `appendProject(md: string, p: Project): string`
  - `const KINDS: Kind[]`, `const STATUSES: Status[]`

- [ ] **Step 1: Write failing tests** — `test/registry.test.ts`

```ts
import { test, expect } from "bun:test";
import { parseRegistry, serializeRow, validateProject, appendProject } from "../lib/registry";

const MD = `# Registry
| id | path | kind | status | scope | themes | artifact |
|----|------|------|--------|-------|--------|----------|
| http3-payments | researches/http3-payments | research | active | QUIC in acquiring | #payments #http3 | article |
`;

test("parseRegistry reads a row", () => {
  const ps = parseRegistry(MD);
  expect(ps.length).toBe(1);
  expect(ps[0].id).toBe("http3-payments");
  expect(ps[0].path).toBe("researches/http3-payments");
  expect(ps[0].kind).toBe("research");
  expect(ps[0].themes).toEqual(["#payments", "#http3"]);
});

test("serializeRow round-trips", () => {
  const ps = parseRegistry(MD);
  const back = parseRegistry(`| id |\n|--|\n${serializeRow(ps[0])}`);
  expect(back[0]).toEqual(ps[0]);
});

test("validateProject rejects bad kind/status", () => {
  const errs = validateProject({ id: "x", path: "p", kind: "wrong" as any, status: "nope" as any, scope: "", themes: [], artifact: "—" });
  expect(errs.length).toBe(2);
});

test("appendProject adds exactly one row", () => {
  const p = { id: "agent-meetup", path: "agents/agent-meetup", kind: "deal" as const, status: "idea" as const, scope: "talk", themes: ["#agents"], artifact: "talk" };
  const out = appendProject(MD, p);
  expect(parseRegistry(out).length).toBe(2);
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd ~/Developer/hub && bun test test/registry.test.ts`
Expected: FAIL (cannot find module `../lib/registry`).

- [ ] **Step 3: Implement `lib/registry.ts`**

```ts
export type Kind = "project" | "research" | "deal";
export type Status = "idea" | "active" | "paused" | "shipped" | "archived";
export const KINDS: Kind[] = ["project", "research", "deal"];
export const STATUSES: Status[] = ["idea", "active", "paused", "shipped", "archived"];

export interface Project {
  id: string; path: string; kind: Kind; status: Status;
  scope: string; themes: string[]; artifact: string;
}

function cells(line: string): string[] {
  return line.split("|").slice(1, -1).map((c) => c.trim());
}

export function parseRegistry(md: string): Project[] {
  const out: Project[] = [];
  for (const line of md.split("\n")) {
    const t = line.trim();
    if (!t.startsWith("|") || t.includes("---")) continue;
    const c = cells(t);
    if (c.length < 7 || c[0] === "id") continue;
    out.push({
      id: c[0], path: c[1], kind: c[2] as Kind, status: c[3] as Status,
      scope: c[4], themes: c[5] ? c[5].split(/\s+/).filter(Boolean) : [], artifact: c[6],
    });
  }
  return out;
}

export function serializeRow(p: Project): string {
  return `| ${p.id} | ${p.path} | ${p.kind} | ${p.status} | ${p.scope} | ${p.themes.join(" ")} | ${p.artifact} |`;
}

export function validateProject(p: Project): string[] {
  const errs: string[] = [];
  if (!p.id) errs.push("id required");
  if (!p.path) errs.push("path required");
  if (!KINDS.includes(p.kind)) errs.push(`bad kind: ${p.kind}`);
  if (!STATUSES.includes(p.status)) errs.push(`bad status: ${p.status}`);
  return errs;
}

export function appendProject(md: string, p: Project): string {
  return `${md.replace(/\s*$/, "")}\n${serializeRow(p)}\n`;
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd ~/Developer/hub && bun test test/registry.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
cd ~/Developer/hub && git add lib/registry.ts test/registry.test.ts && git commit -m "feat: registry parse/serialize/validate/append"
```

---

### Task 3: `lib/route.ts` — capture parsing + route resolution

**Files:**
- Create: `lib/route.ts`, `test/route.test.ts`

**Interfaces:**
- Consumes: `Project` from `lib/registry`.
- Produces:
  - `interface Capture { atPath?: string; themes: string[]; text: string }`
  - `parseCapture(line: string): Capture`
  - `interface Route { projectId: string; component?: string; notesFile: string }`
  - `resolveRoute(atPath: string, projects: Project[]): Route | null`  (`notesFile` is relative to hub root, e.g. `notes/petro-lab/kern-neuro.md`)

- [ ] **Step 1: Write failing tests** — `test/route.test.ts`

```ts
import { test, expect } from "bun:test";
import { parseCapture, resolveRoute } from "../lib/route";
import type { Project } from "../lib/registry";

const PROJECTS: Project[] = [
  { id: "petro-lab", path: "petro-lab", kind: "project", status: "active", scope: "", themes: [], artifact: "—" },
  { id: "http3-payments", path: "researches/http3-payments", kind: "research", status: "active", scope: "", themes: [], artifact: "article" },
];

test("parseCapture extracts @path, #themes, text", () => {
  const c = parseCapture("check QUIC 0-RTT @researches/http3-payments #payments #http3");
  expect(c.atPath).toBe("researches/http3-payments");
  expect(c.themes).toEqual(["#payments", "#http3"]);
  expect(c.text).toBe("check QUIC 0-RTT");
});

test("resolveRoute → component file", () => {
  const r = resolveRoute("@petro-lab/kern-neuro", PROJECTS);
  expect(r).toEqual({ projectId: "petro-lab", component: "kern-neuro", notesFile: "notes/petro-lab/kern-neuro.md" });
});

test("resolveRoute → project-level file", () => {
  const r = resolveRoute("@petro-lab", PROJECTS);
  expect(r).toEqual({ projectId: "petro-lab", component: undefined, notesFile: "notes/petro-lab/_project.md" });
});

test("resolveRoute longest-prefix wins for nested project path", () => {
  const r = resolveRoute("researches/http3-payments/experiments/quic", PROJECTS);
  expect(r?.projectId).toBe("http3-payments");
  expect(r?.notesFile).toBe("notes/http3-payments/experiments__quic.md");
});

test("resolveRoute returns null for unknown path", () => {
  expect(resolveRoute("@nonexistent", PROJECTS)).toBeNull();
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd ~/Developer/hub && bun test test/route.test.ts`
Expected: FAIL (cannot find module `../lib/route`).

- [ ] **Step 3: Implement `lib/route.ts`**

```ts
import type { Project } from "./registry";

export interface Capture { atPath?: string; themes: string[]; text: string; }

export function parseCapture(line: string): Capture {
  const themes = Array.from(line.matchAll(/(?:^|\s)#([\w-]+)/g)).map((m) => "#" + m[1]);
  const at = line.match(/(?:^|\s)@(\S+)/);
  const atPath = at ? at[1] : undefined;
  const text = line
    .replace(/(?:^|\s)@\S+/g, " ")
    .replace(/(?:^|\s)#[\w-]+/g, " ")
    .replace(/\s+/g, " ").trim();
  return { atPath, themes, text };
}

export interface Route { projectId: string; component?: string; notesFile: string; }

function norm(atPath: string): string {
  return atPath.replace(/^@/, "").replace(/^~\/Developer\//, "").replace(/^\/+/, "").replace(/\/+$/, "");
}

export function resolveRoute(atPath: string, projects: Project[]): Route | null {
  const p = norm(atPath);
  let best: Project | null = null;
  for (const proj of projects) {
    if (p === proj.path || p.startsWith(proj.path + "/")) {
      if (!best || proj.path.length > best.path.length) best = proj;
    }
  }
  if (!best) return null;
  const rest = p === best.path ? "" : p.slice(best.path.length + 1);
  const component = rest || undefined;
  const slug = component ? component.replace(/\//g, "__") : "_project";
  return { projectId: best.id, component, notesFile: `notes/${best.id}/${slug}.md` };
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd ~/Developer/hub && bun test test/route.test.ts`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
cd ~/Developer/hub && git add lib/route.ts test/route.test.ts && git commit -m "feat: capture parsing + two-level route resolution"
```

---

### Task 4: `lib/relations.ts` — typed edges

**Files:**
- Create: `lib/relations.ts`, `test/relations.test.ts`

**Interfaces:**
- Produces:
  - `type RelType = 'relates-to' | 'spun-off-from' | 'depends-on' | 'feeds-artifact'`
  - `const REL_TYPES: RelType[]`
  - `interface Edge { from: string; type: RelType; to: string }`
  - `serializeEdge(e: Edge): string`
  - `parseRelations(md: string): Edge[]`
  - `appendRelation(md: string, e: Edge): string`  (throws on invalid type)

- [ ] **Step 1: Write failing tests** — `test/relations.test.ts`

```ts
import { test, expect } from "bun:test";
import { parseRelations, appendRelation, serializeEdge } from "../lib/relations";

const MD = `# Relations
http3-payments  --feeds-artifact-->  payments-fraud
`;

test("parseRelations reads a typed edge", () => {
  const es = parseRelations(MD);
  expect(es).toEqual([{ from: "http3-payments", type: "feeds-artifact", to: "payments-fraud" }]);
});

test("parseRelations ignores unknown types", () => {
  expect(parseRelations("a  --bogus-->  b").length).toBe(0);
});

test("appendRelation adds one edge", () => {
  const out = appendRelation(MD, { from: "agent-meetup", type: "spun-off-from", to: "agents-eval" });
  expect(parseRelations(out).length).toBe(2);
});

test("appendRelation throws on bad type", () => {
  expect(() => appendRelation(MD, { from: "a", type: "nope" as any, to: "b" })).toThrow();
});

test("serializeEdge format", () => {
  expect(serializeEdge({ from: "a", type: "depends-on", to: "b" })).toBe("a  --depends-on-->  b");
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd ~/Developer/hub && bun test test/relations.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement `lib/relations.ts`**

```ts
export type RelType = "relates-to" | "spun-off-from" | "depends-on" | "feeds-artifact";
export const REL_TYPES: RelType[] = ["relates-to", "spun-off-from", "depends-on", "feeds-artifact"];
export interface Edge { from: string; type: RelType; to: string; }

export function serializeEdge(e: Edge): string {
  return `${e.from}  --${e.type}-->  ${e.to}`;
}

export function parseRelations(md: string): Edge[] {
  const out: Edge[] = [];
  for (const line of md.split("\n")) {
    const m = line.trim().match(/^(\S+)\s+--([\w-]+)-->\s+(\S+)$/);
    if (!m || !REL_TYPES.includes(m[2] as RelType)) continue;
    out.push({ from: m[1], type: m[2] as RelType, to: m[3] });
  }
  return out;
}

export function appendRelation(md: string, e: Edge): string {
  if (!REL_TYPES.includes(e.type)) throw new Error(`bad relation type: ${e.type}`);
  return `${md.replace(/\s*$/, "")}\n${serializeEdge(e)}\n`;
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd ~/Developer/hub && bun test test/relations.test.ts`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
cd ~/Developer/hub && git add lib/relations.ts test/relations.test.ts && git commit -m "feat: typed relation edges parse/append"
```

---

### Task 5: `bin/hub.ts` — read-only CLI for skills

The CLI is **read-only** (route resolution, registry lint, scope suggestion). All *mutations* to `registry.md`/`relations.md` happen via the agent's Write/Edit tool so the `creation-gate` hook can intercept them.

**Files:**
- Create: `bin/hub.ts`, `test/hub-cli.test.ts`

**Interfaces:**
- Consumes: `parseRegistry` (registry), `parseCapture`/`resolveRoute` (route).
- Produces (CLI commands, all print JSON to stdout):
  - `hub route "<line-or-@path>"` → `{route|null, capture}`
  - `hub validate-registry` → `{ok: boolean, errors: string[]}`
  - `hub suggest "<text>"` → `{candidates: {id, scope, score}[]}` (keyword overlap vs scope/themes)

- [ ] **Step 1: Write failing test** — `test/hub-cli.test.ts`

```ts
import { test, expect } from "bun:test";

async function run(args: string[], cwd = `${process.env.HOME}/Developer/hub`) {
  const proc = Bun.spawn(["bun", "run", "bin/hub.ts", ...args], { cwd, stdout: "pipe" });
  const out = await new Response(proc.stdout).text();
  await proc.exited;
  return JSON.parse(out);
}

test("route command resolves @path against registry.md", async () => {
  const r = await run(["route", "note text @researches/http3-payments #payments"]);
  expect(r.capture.themes).toEqual(["#payments"]);
  expect(r).toHaveProperty("route");
});

test("validate-registry returns ok shape", async () => {
  const r = await run(["validate-registry"]);
  expect(r).toHaveProperty("ok");
  expect(Array.isArray(r.errors)).toBe(true);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd ~/Developer/hub && bun test test/hub-cli.test.ts`
Expected: FAIL (`bin/hub.ts` not found → spawn error / JSON parse error).

- [ ] **Step 3: Implement `bin/hub.ts`**

```ts
import { parseRegistry, validateProject } from "../lib/registry";
import { parseCapture, resolveRoute } from "../lib/route";

const HUB = process.env.HUB_ROOT || `${process.env.HOME}/Developer/hub`;

async function readRegistry() {
  try { return parseRegistry(await Bun.file(`${HUB}/registry.md`).text()); }
  catch { return []; }
}

function tokens(s: string): Set<string> {
  return new Set(s.toLowerCase().split(/[^\w#]+/).filter((w) => w.length > 2));
}

const [cmd, arg] = process.argv.slice(2);

if (cmd === "route") {
  const projects = await readRegistry();
  const capture = parseCapture(arg ?? "");
  const route = capture.atPath ? resolveRoute(capture.atPath, projects) : null;
  console.log(JSON.stringify({ route, capture }));
} else if (cmd === "validate-registry") {
  const projects = await readRegistry();
  const errors: string[] = [];
  for (const p of projects) for (const e of validateProject(p)) errors.push(`${p.id}: ${e}`);
  console.log(JSON.stringify({ ok: errors.length === 0, errors }));
} else if (cmd === "suggest") {
  const projects = await readRegistry();
  const q = tokens(arg ?? "");
  const candidates = projects
    .map((p) => {
      const hay = tokens(`${p.scope} ${p.themes.join(" ")} ${p.id}`);
      let score = 0;
      for (const t of q) if (hay.has(t)) score++;
      return { id: p.id, scope: p.scope, score };
    })
    .filter((c) => c.score > 0)
    .sort((a, b) => b.score - a.score);
  console.log(JSON.stringify({ candidates }));
} else {
  console.log(JSON.stringify({ error: `unknown command: ${cmd}` }));
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd ~/Developer/hub && bun test test/hub-cli.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
cd ~/Developer/hub && git add bin/hub.ts test/hub-cli.test.ts && git commit -m "feat: read-only hub CLI (route/validate/suggest)"
```

---

### Task 6: `creation-gate` hook + settings.json + pending-token protocol

**Files:**
- Create: `.claude/hooks/creation-gate.ts`, `.claude/settings.json`, `test/gate.test.ts`

**Pending-token protocol (resolves spec §15 open question):** when `/inbox` gets explicit user confirmation to create, it writes `~/Developer/hub/.hub/pending.json`:
```json
{ "id": "new-project-id", "confirmed": true }
```
For a relation it also includes `"relation": { "from": "...", "type": "...", "to": "..." }`. The gate validates the write matches the token; on allow it clears the token (writes `{}`).

**Interfaces:**
- Produces:
  - `interface GatePayload { tool_name?: string; tool_input?: { file_path?: string; content?: string; new_string?: string } }`
  - `interface PendingToken { id: string; confirmed: boolean; relation?: { from: string; type: string; to: string } }`
  - `interface GateResult { block: boolean; reason?: string }`
  - `evaluateGate(payload, opts): GateResult` where `opts = { developerRoot: string; pending: PendingToken | null; isInsideForeignRepo: (p: string) => boolean }`

- [ ] **Step 1: Write failing tests** — `test/gate.test.ts`

```ts
import { test, expect } from "bun:test";
import { evaluateGate } from "../.claude/hooks/creation-gate";

const DEV = "/Users/barista/Developer";
const noForeign = () => false;

test("ignores writes to non-gated files", () => {
  const r = evaluateGate({ tool_input: { file_path: `${DEV}/hub/notes/x/_project.md`, content: "x" } },
    { developerRoot: DEV, pending: null, isInsideForeignRepo: noForeign });
  expect(r.block).toBe(false);
});

test("blocks registry write with no confirmed token", () => {
  const r = evaluateGate({ tool_input: { file_path: `${DEV}/hub/registry.md`, content: "| new-proj |" } },
    { developerRoot: DEV, pending: null, isInsideForeignRepo: noForeign });
  expect(r.block).toBe(true);
});

test("allows registry write with matching confirmed token", () => {
  const r = evaluateGate({ tool_input: { file_path: `${DEV}/hub/registry.md`, content: "| new-proj | researches/x | research | idea | s |  | — |" } },
    { developerRoot: DEV, pending: { id: "new-proj", confirmed: true }, isInsideForeignRepo: noForeign });
  expect(r.block).toBe(false);
});

test("blocks when token id does not match the new row", () => {
  const r = evaluateGate({ tool_input: { file_path: `${DEV}/hub/registry.md`, content: "| other-proj |" } },
    { developerRoot: DEV, pending: { id: "new-proj", confirmed: true }, isInsideForeignRepo: noForeign });
  expect(r.block).toBe(true);
});

test("blocks write outside ~/Developer", () => {
  const r = evaluateGate({ tool_input: { file_path: "/tmp/registry.md", content: "| x |" } },
    { developerRoot: DEV, pending: { id: "x", confirmed: true }, isInsideForeignRepo: noForeign });
  expect(r.block).toBe(true);
});

test("blocks relation write that does not match token", () => {
  const r = evaluateGate({ tool_input: { file_path: `${DEV}/hub/relations.md`, content: "a  --relates-to-->  b" } },
    { developerRoot: DEV, pending: { id: "", confirmed: true, relation: { from: "x", type: "depends-on", to: "y" } }, isInsideForeignRepo: noForeign });
  expect(r.block).toBe(true);
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd ~/Developer/hub && bun test test/gate.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement `.claude/hooks/creation-gate.ts`**

```ts
export interface GatePayload {
  tool_name?: string;
  tool_input?: { file_path?: string; content?: string; new_string?: string };
}
export interface PendingToken {
  id: string; confirmed: boolean;
  relation?: { from: string; type: string; to: string };
}
export interface GateResult { block: boolean; reason?: string; }
interface GateOpts {
  developerRoot: string;
  pending: PendingToken | null;
  isInsideForeignRepo: (p: string) => boolean;
}

export function evaluateGate(payload: GatePayload, opts: GateOpts): GateResult {
  const fp = payload.tool_input?.file_path || "";
  const isRegistry = fp.endsWith("registry.md");
  const isRelations = fp.endsWith("relations.md");
  if (!isRegistry && !isRelations) return { block: false };

  if (!fp.startsWith(opts.developerRoot)) {
    return { block: true, reason: `creation-gate: target ${fp} is outside ${opts.developerRoot}` };
  }
  if (opts.isInsideForeignRepo(fp)) {
    return { block: true, reason: `creation-gate: ${fp} is inside a git repo; hub state must live in the hub root` };
  }
  const body = payload.tool_input?.content ?? payload.tool_input?.new_string ?? "";
  const t = opts.pending;
  if (!t || !t.confirmed) {
    return { block: true, reason: "creation-gate: no confirmed user decision. Ask the user to confirm, then write ~/Developer/hub/.hub/pending.json before creating." };
  }
  if (isRegistry && !body.includes(`| ${t.id} |`)) {
    return { block: true, reason: `creation-gate: new registry row does not match confirmed id "${t.id}"` };
  }
  if (isRelations) {
    const rel = t.relation;
    if (!rel || !body.includes(rel.from) || !body.includes(rel.to) || !body.includes(`--${rel.type}-->`)) {
      return { block: true, reason: "creation-gate: new relation does not match confirmed token" };
    }
  }
  return { block: false };
}

// --- stdin wrapper (runs as the hook) ---
if (import.meta.main) {
  const HUB = process.env.HUB_ROOT || `${process.env.HOME}/Developer/hub`;
  const DEV = `${process.env.HOME}/Developer`;
  const raw = await Bun.stdin.text();
  let payload: GatePayload = {};
  try { payload = JSON.parse(raw || "{}"); } catch { /* malformed → treat as no-op */ }

  let pending: PendingToken | null = null;
  try { pending = JSON.parse(await Bun.file(`${HUB}/.hub/pending.json`).text()); } catch { pending = null; }
  if (pending && !pending.id && !pending.relation) pending = null;

  const { existsSync } = await import("node:fs");
  const { dirname } = await import("node:path");
  const isInsideForeignRepo = (p: string): boolean => {
    let dir = dirname(p);
    while (dir.startsWith(DEV) && dir !== DEV) {
      if (dir !== HUB && existsSync(`${dir}/.git`)) return true;
      dir = dirname(dir);
    }
    return false;
  };

  const res = evaluateGate(payload, { developerRoot: DEV, pending, isInsideForeignRepo });
  if (res.block) { console.error(res.reason); process.exit(2); }
  try { await Bun.write(`${HUB}/.hub/pending.json`, "{}"); } catch { /* ignore */ }
  process.exit(0);
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd ~/Developer/hub && bun test test/gate.test.ts`
Expected: PASS (6 tests).

- [ ] **Step 5: Create `.claude/settings.json`**

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Write|Edit",
        "hooks": [
          { "type": "command", "command": "bun run \"$CLAUDE_PROJECT_DIR/.claude/hooks/creation-gate.ts\"" }
        ]
      }
    ]
  }
}
```

- [ ] **Step 6: Manual hook smoke test**

Run (simulates a blocked creation):
```bash
cd ~/Developer/hub && rm -f .hub/pending.json && echo '{"tool_input":{"file_path":"'"$HOME"'/Developer/hub/registry.md","content":"| sneaky |"}}' | bun run .claude/hooks/creation-gate.ts; echo "exit=$?"
```
Expected: prints the "no confirmed user decision" reason to stderr and `exit=2`.

- [ ] **Step 7: Commit**

```bash
cd ~/Developer/hub && git add .claude/hooks/creation-gate.ts .claude/settings.json test/gate.test.ts && git commit -m "feat: creation-gate hook + pending-token protocol"
```

---

### Task 7: `/inbox` skill — capture, scope-fit, route, propose-new, link

**Files:**
- Create: `.claude/skills/inbox/SKILL.md`

**Interfaces:**
- Consumes: `hub route`, `hub suggest`, `hub validate-registry` (Task 5); the `creation-gate` hook + pending-token protocol (Task 6); registry/themes/relations/notes formats (Tasks 1–4).

- [ ] **Step 1: Write `.claude/skills/inbox/SKILL.md`**

````markdown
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
````

- [ ] **Step 2: Acceptance scenario — route with `@` (spec §12 #1)**

Setup: ensure `registry.md` has a row `| petro-lab | petro-lab | project | active | core analytics | #petro | docs |`.
In a hub session, capture: `optimize batch loader @petro-lab/kern-neuro #petro`
Expected: `notes/petro-lab/kern-neuro.md` gains a dated bullet "optimize batch loader"; `themes.md` maps `#petro → petro-lab`; no questions asked.

- [ ] **Step 3: Acceptance scenario — ask when no `@` (spec §12 #2)**

Capture: `rework the data loader` (no `@`).
Expected: the skill asks which project, then which component, then writes to the chosen notes file.

- [ ] **Step 4: Acceptance scenario — propose new + gate (spec §12 #3, #6)**

Capture an out-of-scope idea: `start a newsletter about QUIC adoption`
Expected: skill proposes a new `research`/`deal`; on confirm it writes `.hub/pending.json`, then the registry row is **allowed** (token matches) and `notes/<id>/_project.md` is created. Then verify the gate blocks an *unconfirmed* creation: `rm .hub/pending.json` and ask the skill to add a second project row directly → blocked with the gate reason.

- [ ] **Step 5: Acceptance scenario — typed relation (spec §12 #7)**

During the previous create, accept "link to `http3-payments` as `spun-off-from`".
Expected: `relations.md` gains `…  --spun-off-from-->  http3-payments`; `bun run bin/hub.ts validate-registry` → `ok:true`.

- [ ] **Step 6: Commit**

```bash
cd ~/Developer/hub && git add .claude/skills/inbox/SKILL.md && git commit -m "feat: /inbox capture-router skill"
```

---

### Task 8: `/recall` skill + `gbrain import` wrapper

**Files:**
- Create: `.claude/skills/recall/SKILL.md`, `scripts/gbrain-import.sh`

**Interfaces:**
- Consumes: gbrain MCP tools (`query`, `search`, `traverse_graph`, `get_backlinks`, `get_timeline`, `find_orphans`); the markdown hub state.

- [ ] **Step 1: Write `scripts/gbrain-import.sh`**

```bash
#!/usr/bin/env bash
# Refresh gbrain's read-index from the hub markdown (variant B: no per-write mirroring).
set -euo pipefail
HUB="${HUB_ROOT:-$HOME/Developer/hub}"
echo "Importing $HUB into gbrain…"
gbrain import "$HUB" || {
  echo "gbrain CLI failed (known PGLite-WASM issue on macOS 26.3). Querying still works via MCP." >&2
  exit 1
}
echo "Done."
```
Then: `chmod +x scripts/gbrain-import.sh`.

- [ ] **Step 2: Write `.claude/skills/recall/SKILL.md`**

````markdown
---
name: recall
description: Recall and explore knowledge across all hub projects via gbrain. Use when the user asks what they have on a topic, what relates to / feeds / depends on a project, what they worked on recently, or which projects have gone stale. Reads via gbrain MCP (the CLI is unreliable on this machine).
---

# /recall — query the brain

Markdown is the source of truth; gbrain is a derived read-index. If results look stale, run `scripts/gbrain-import.sh` first (refreshes the index; querying itself uses MCP).

## How to answer
- **Topic recall** ("what do I have on QUIC?") → gbrain MCP `query` / `search`; group hits by project.
- **Graph** ("what feeds the payments article?", "what depends on kern-neuro?") → `traverse_graph` / `get_backlinks` over the typed relations.
- **Theme slice** ("everything on #payments") → filter by tag, then `query`.
- **Time / focus** ("what did I move on this week?") → `get_timeline` / `get_recent_salience` / `find_trajectory`.
- **Hygiene** ("what's gone stale / orphaned?") → `find_orphans`.

Always cite the project id(s) and the source notes file for each result. Never use the `gbrain` CLI for queries (PGLite-WASM bug) — use MCP tools.
````

- [ ] **Step 3: Acceptance scenario — recall after import (spec §12 #9)**

Run `scripts/gbrain-import.sh` (or note the WASM caveat), then ask `/recall "QUIC"`.
Expected: returns the `http3-payments` notes captured earlier, grouped by project, with the source notes file cited. If `import` fails on this machine, confirm MCP `query` still returns results.

- [ ] **Step 4: Commit**

```bash
cd ~/Developer/hub && git add .claude/skills/recall/SKILL.md scripts/gbrain-import.sh && git commit -m "feat: /recall skill + gbrain import wrapper"
```

---

### Task 9: `CLAUDE.md` dispatcher + integrations + README + final pass

**Files:**
- Create: `~/Developer/hub/CLAUDE.md`
- Modify: `README.md`

**Interfaces:**
- Consumes: all prior tasks.

- [ ] **Step 1: Write `~/Developer/hub/CLAUDE.md`**

```markdown
# Hub dispatcher

This directory is the project hub. When the user types a thought here, treat it as an inbox capture: invoke the `/inbox` skill (parse `@path`/`#themes`, check scope, route; if out of scope, propose a new project/research/deal and offer a typed relation — always with confirmation).

## State (source of truth = markdown)
- `registry.md` projects · `inbox.md` raw captures · `themes.md` theme links · `relations.md` typed edges · `notes/<project>/…` captured notes.

## Tags
- `@<path>` = where (project or project/component; filesystem path, typeahead).
- `/<skill>` = action (`/inbox`, `/recall`).
- `#<theme>` = theme + cross-project link.

## Integrations
- **gbrain** (MCP) — derived read-index for `/recall`. NOT written on capture; refresh via `scripts/gbrain-import.sh`. Query via MCP only (CLI unreliable here).
- Other skills (superpowers, gstack, ecc) trigger themselves by description — do not re-declare them here.

## Safeguards
- `creation-gate` (PreToolUse hook) blocks new registry rows / relations unless `~/Developer/hub/.hub/pending.json` holds a matching `confirmed` token. Bias to existing projects; never create without confirmation.
```

- [ ] **Step 2: Expand `README.md`**

Replace `README.md` with usage: open a Claude session in `~/Developer/hub/`, type thoughts or run `/inbox`; use `/recall` to query; run `bun test` for the helpers; pointer to `docs/specs/` and `docs/plans/`.

- [ ] **Step 3: Full test run**

Run: `cd ~/Developer/hub && bun test`
Expected: PASS (all suites: registry, route, relations, hub-cli, gate).

- [ ] **Step 4: Final acceptance pass (spec §12)**

Walk scenarios #1–#9 end-to-end in a hub session; confirm each expected file mutation. Note any gaps as follow-ups.

- [ ] **Step 5: Commit**

```bash
cd ~/Developer/hub && git add CLAUDE.md README.md && git commit -m "feat: hub dispatcher CLAUDE.md + README"
```

---

## Self-Review

**1. Spec coverage:**
- §3 layout → Task 1. §4 tags → Task 7/9 (CLAUDE.md). §5.1 registry → Task 2. §5.3 themes → Task 7 step 5. §5.4 relations → Task 4. §5.5 notes (central) → Task 7 step 2 + gate's foreign-repo check (Task 6). §6 two-level routing → Task 3. §7 `/inbox` flow → Task 7. §8 creation-gate → Task 6. §9 gbrain (B + `/recall`) → Task 8. §10 integration principle → Task 9 CLAUDE.md. §11 skills → Tasks 7–8 (`/projects` is v1.1, out of scope). §12 acceptance → Tasks 7/8/9 scenarios. §13 phases → this plan is v1. §14 caveats → encoded in `/recall` + import wrapper. §15 open questions → pending-token format resolved in Task 6; `import` schedule left manual (v1.1). No gaps.

**2. Placeholder scan:** No "TBD/TODO". Skill "tests" are concrete acceptance scenarios with exact inputs/expected file states (skills are prompt artifacts, not unit-testable) — intentional, not a placeholder.

**3. Type consistency:** `Project`/`Kind`/`Status` (Task 2) used unchanged in Tasks 3/5. `Route.notesFile` (Task 3) consumed by Task 7. `PendingToken` shape (Task 6) written by Task 7 step 4 exactly (`{id,confirmed}` / `+relation`). `RelType` set identical in Tasks 4/6/7/9. CLI command names (`route`/`validate-registry`/`suggest`, Task 5) match their callers in Task 7. Consistent.
