# Idea Incubation v1.1 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an idea-incubation lane to the hub — park ideas cheaply (ungated), log research, promote (gated) or drop — plus raw-capture-first durability that stays token-cheap.

**Architecture:** Builds on the existing v1 hub at `~/Developer/hub/`. Ideas live in `ideas/<slug>.md` OUTSIDE the registry (so parking bypasses the creation-gate). `/inbox` persists raw input first via a deterministic `hub capture`, then classifies only the pending queue. The creation-gate, registry, relations, and routing from v1 are unchanged.

**Tech Stack:** Bun + TypeScript (`bun test`); Markdown; existing v1 helpers/CLI/hook/skills.

## Global Constraints

- Repo: `~/Developer/hub/` (already a git repo with v1 complete). All v1 invariants hold (markdown source of truth; `creation-gate` unchanged; registry row `| id | path | kind | status | scope | themes | artifact |`; relation `from  --type-->  to`).
- Ideas: `ideas/<slug>.md`, OUTSIDE the registry → parking is **ungated**. Frontmatter fields: `slug`, `hypothesis`, `decision`, `status` (`incubating|promoted|dropped`), `themes` (space-separated `#tag` list — NOT a YAML array), `promoted_to`. Parse with hand-rolled line parsing in `lib/ideas.ts`, NOT a YAML library (avoids YAML treating `#` as a comment; consistent with the registry's space-separated themes).
- Durability: `/inbox` persists the raw input via `hub capture "<raw>"` BEFORE any analysis.
- Token efficiency: classification reads only `hub inbox --pending` (never the whole `inbox.md`); processed lines are archived to `inbox.archive.md`.
- CLI is read-only EXCEPT `hub capture`, which writes ONLY `inbox.md` (never `registry.md`/`relations.md`). `inbox --pending` and `idea-new` are read-only (print to stdout).
- `slugify` is Unicode-aware (Cyrillic supported), consistent with v1's Unicode theme parsing.
- Spec of record: `docs/specs/2026-06-25-idea-incubation-v1.1-design.md`.

---

## File Structure

```
~/Developer/hub/
  lib/ideas.ts           # NEW: slugify, uniqueSlug, serializeIdea, parseIdea, validateIdea
  ideas/.gitkeep         # NEW: ideas store dir
  inbox.archive.md       # NEW: archive of processed inbox lines
  bin/hub.ts             # CHANGED: + capture, inbox --pending, idea-new
  .claude/skills/inbox/SKILL.md  # CHANGED: raw-first, #idea, 4-way classify, park/promote/drop, archive
  CLAUDE.md              # CHANGED: ideas lane + raw-capture-first
  test/ideas.test.ts test/hub-capture.test.ts   # NEW
```

---

### Task 1: `lib/ideas.ts` — idea model + slug helpers

**Files:**
- Create: `lib/ideas.ts`, `test/ideas.test.ts`, `ideas/.gitkeep`

**Interfaces:**
- Produces:
  - `type IdeaStatus = 'incubating' | 'promoted' | 'dropped'`; `const IDEA_STATUSES: IdeaStatus[]`
  - `interface Idea { slug: string; hypothesis: string; decision: string; status: IdeaStatus; themes: string[]; promotedTo?: string }`
  - `slugify(s: string): string`
  - `uniqueSlug(base: string, exists: (slug: string) => boolean): string`
  - `serializeIdea(idea: Idea): string`  (full file content incl. `## Research log`)
  - `parseIdea(md: string): Idea`
  - `validateIdea(idea: Idea): string[]`

- [ ] **Step 1: Write failing tests** — `test/ideas.test.ts`

```ts
import { test, expect } from "bun:test";
import { slugify, uniqueSlug, serializeIdea, parseIdea, validateIdea } from "../lib/ideas";

test("slugify makes kebab-case and supports Cyrillic", () => {
  expect(slugify("Рассылка про QUIC!")).toBe("рассылка-про-quic");
  expect(slugify("  Hello,  World  ")).toBe("hello-world");
  expect(slugify("")).toBe("idea");
});

test("uniqueSlug appends a suffix on collision", () => {
  const taken = new Set(["x", "x-2"]);
  expect(uniqueSlug("x", (s) => taken.has(s))).toBe("x-3");
  expect(uniqueSlug("y", (s) => taken.has(s))).toBe("y");
});

test("serializeIdea / parseIdea round-trip", () => {
  const idea = { slug: "quic-newsletter", hypothesis: "QUIC newsletter could grow an audience", decision: "is it worth it", status: "incubating" as const, themes: ["#payments", "#http3"] };
  const back = parseIdea(serializeIdea(idea));
  expect(back.slug).toBe("quic-newsletter");
  expect(back.hypothesis).toBe(idea.hypothesis);
  expect(back.status).toBe("incubating");
  expect(back.themes).toEqual(["#payments", "#http3"]);
  expect(back.promotedTo).toBeUndefined();
});

test("parseIdea reads promoted_to", () => {
  const md = `---\nslug: s\nhypothesis: h\ndecision: d\nstatus: promoted\nthemes: #a\npromoted_to: my-proj\n---\n\n## Research log\n`;
  const idea = parseIdea(md);
  expect(idea.status).toBe("promoted");
  expect(idea.promotedTo).toBe("my-proj");
});

test("validateIdea flags bad status and non-# themes", () => {
  const errs = validateIdea({ slug: "s", hypothesis: "h", decision: "d", status: "wrong" as any, themes: ["payments"] });
  expect(errs.some((e) => e.includes("status"))).toBe(true);
  expect(errs.some((e) => e.includes("theme"))).toBe(true);
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd ~/Developer/hub && bun test test/ideas.test.ts`
Expected: FAIL (cannot find module `../lib/ideas`).

- [ ] **Step 3: Implement `lib/ideas.ts`**

```ts
export type IdeaStatus = "incubating" | "promoted" | "dropped";
export const IDEA_STATUSES: IdeaStatus[] = ["incubating", "promoted", "dropped"];

export interface Idea {
  slug: string;
  hypothesis: string;
  decision: string;
  status: IdeaStatus;
  themes: string[];
  promotedTo?: string;
}

export function slugify(s: string): string {
  const out = s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  return out || "idea";
}

export function uniqueSlug(base: string, exists: (slug: string) => boolean): string {
  if (!exists(base)) return base;
  for (let i = 2; ; i++) {
    const cand = `${base}-${i}`;
    if (!exists(cand)) return cand;
  }
}

export function serializeIdea(idea: Idea): string {
  return [
    "---",
    `slug: ${idea.slug}`,
    `hypothesis: ${idea.hypothesis}`,
    `decision: ${idea.decision}`,
    `status: ${idea.status}`,
    `themes: ${idea.themes.join(" ")}`,
    `promoted_to: ${idea.promotedTo ?? ""}`,
    "---",
    "",
    "## Research log",
    "",
  ].join("\n");
}

export function parseIdea(md: string): Idea {
  const fm: Record<string, string> = {};
  let inFm = false;
  for (const line of md.split("\n")) {
    if (line.trim() === "---") { if (!inFm) { inFm = true; continue; } else break; }
    if (!inFm) continue;
    const i = line.indexOf(":");
    if (i === -1) continue;
    fm[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return {
    slug: fm.slug ?? "",
    hypothesis: fm.hypothesis ?? "",
    decision: fm.decision ?? "",
    status: (fm.status as IdeaStatus) || "incubating",
    themes: fm.themes ? fm.themes.split(/\s+/).filter(Boolean) : [],
    promotedTo: fm.promoted_to ? fm.promoted_to : undefined,
  };
}

export function validateIdea(idea: Idea): string[] {
  const errs: string[] = [];
  if (!idea.slug) errs.push("slug required");
  if (!idea.hypothesis) errs.push("hypothesis required");
  if (!IDEA_STATUSES.includes(idea.status)) errs.push(`bad status: ${idea.status}`);
  for (const t of idea.themes) if (!t.startsWith("#")) errs.push(`theme must start with #: ${t}`);
  return errs;
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd ~/Developer/hub && bun test test/ideas.test.ts`
Expected: PASS (5 tests).

- [ ] **Step 5: Create the ideas store dir**

Run: `mkdir -p ~/Developer/hub/ideas && touch ~/Developer/hub/ideas/.gitkeep`

- [ ] **Step 6: Commit**

```bash
cd ~/Developer/hub && git add lib/ideas.ts test/ideas.test.ts ideas/.gitkeep && git commit -m "feat: idea model + slug helpers (lib/ideas.ts)"
```

---

### Task 2: `bin/hub.ts` — `capture`, `inbox --pending`, `idea-new`

**Files:**
- Modify: `bin/hub.ts`
- Create: `test/hub-capture.test.ts`, `inbox.archive.md`

**Interfaces:**
- Consumes: `slugify`, `uniqueSlug`, `serializeIdea` from `lib/ideas`.
- Produces (CLI):
  - `hub capture "<raw>"` → appends `- [ ] <ISO-ts> <raw>` to `inbox.md`; prints `{ok:true, line}`. Writes ONLY `inbox.md`.
  - `hub inbox --pending` → prints `{pending: [{index:number, raw:string}]}` (lines starting `- [ ] `, with the `- [ ] <ts> ` prefix stripped from `raw`).
  - `hub idea-new "<hypothesis>" "<decision>" "<#themes…>"` → prints `{slug, path, content}` (read-only; computes a unique slug against `ideas/`).

- [ ] **Step 1: Write failing tests** — `test/hub-capture.test.ts` (uses a temp `HUB_ROOT` so it never touches real hub files)

```ts
import { test, expect } from "bun:test";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CWD = `${process.env.HOME}/Developer/hub`;

async function runIn(hubRoot: string, args: string[]) {
  const proc = Bun.spawn(["bun", "run", "bin/hub.ts", ...args], {
    cwd: CWD, stdout: "pipe", env: { ...process.env, HUB_ROOT: hubRoot },
  });
  const out = await new Response(proc.stdout).text();
  await proc.exited;
  return out.trim() ? JSON.parse(out) : null;
}

test("capture appends a pending line and does not touch registry/relations", async () => {
  const tmp = mkdtempSync(join(tmpdir(), "hub-"));
  writeFileSync(join(tmp, "inbox.md"), "# Inbox\n");
  writeFileSync(join(tmp, "registry.md"), "REG\n");
  writeFileSync(join(tmp, "relations.md"), "REL\n");
  const r = await runIn(tmp, ["capture", "buy milk #idea"]);
  expect(r.ok).toBe(true);
  const inbox = readFileSync(join(tmp, "inbox.md"), "utf8");
  expect(inbox).toContain("- [ ] ");
  expect(inbox).toContain("buy milk #idea");
  expect(readFileSync(join(tmp, "registry.md"), "utf8")).toBe("REG\n");
  expect(readFileSync(join(tmp, "relations.md"), "utf8")).toBe("REL\n");
});

test("inbox --pending returns only unprocessed lines with raw text", async () => {
  const tmp = mkdtempSync(join(tmpdir(), "hub-"));
  writeFileSync(join(tmp, "inbox.md"), "# Inbox\n- [x] 2026-01-01T00:00:00.000Z done\n- [ ] 2026-01-02T00:00:00.000Z new thing\n");
  const r = await runIn(tmp, ["inbox", "--pending"]);
  expect(r.pending.length).toBe(1);
  expect(r.pending[0].raw).toBe("new thing");
});

test("idea-new prints a unique slug and serialized content", async () => {
  const tmp = mkdtempSync(join(tmpdir(), "hub-"));
  const r = await runIn(tmp, ["idea-new", "QUIC newsletter idea", "worth it?", "#payments #http3"]);
  expect(r.slug).toBe("quic-newsletter-idea");
  expect(r.path).toBe("ideas/quic-newsletter-idea.md");
  expect(r.content).toContain("status: incubating");
  expect(r.content).toContain("themes: #payments #http3");
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd ~/Developer/hub && bun test test/hub-capture.test.ts`
Expected: FAIL (`capture`/`inbox`/`idea-new` are unknown → print `{"error":...}` → assertions fail).

- [ ] **Step 3: Edit `bin/hub.ts`**

Add this import near the top (after the existing `lib/route` import):

```ts
import { slugify, uniqueSlug, serializeIdea } from "../lib/ideas";
```

Then add these three branches immediately BEFORE the final `} else {` (unknown-command) branch:

```ts
} else if (cmd === "capture") {
  const raw = (arg ?? "").trim();
  const ts = new Date().toISOString();
  const line = `- [ ] ${ts} ${raw}`;
  const path = `${HUB}/inbox.md`;
  const cur = await Bun.file(path).text().catch(() => "");
  await Bun.write(path, `${cur.replace(/\s*$/, "")}\n${line}\n`);
  console.log(JSON.stringify({ ok: true, line }));
} else if (cmd === "inbox" && arg === "--pending") {
  const text = await Bun.file(`${HUB}/inbox.md`).text().catch(() => "");
  const lines = text.split("\n");
  const pending: { index: number; raw: string }[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (/^- \[ \] /.test(lines[i])) {
      pending.push({ index: i, raw: lines[i].replace(/^- \[ \] \S+ /, "") });
    }
  }
  console.log(JSON.stringify({ pending }));
} else if (cmd === "idea-new") {
  const a = process.argv.slice(3);
  const hypothesis = a[0] ?? "";
  const decision = a[1] ?? "";
  const themes = (a[2] ?? "").split(/\s+/).filter(Boolean);
  const { existsSync } = await import("node:fs");
  const base = slugify(hypothesis);
  const slug = uniqueSlug(base, (s) => existsSync(`${HUB}/ideas/${s}.md`));
  const content = serializeIdea({ slug, hypothesis, decision, status: "incubating", themes });
  console.log(JSON.stringify({ slug, path: `ideas/${slug}.md`, content }));
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd ~/Developer/hub && bun test test/hub-capture.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Seed `inbox.archive.md`**

Create `~/Developer/hub/inbox.archive.md`:
```markdown
# Inbox archive

<!-- Processed inbox lines land here (keeps inbox.md small). -->
```

- [ ] **Step 6: Confirm the existing suite still passes**

Run: `cd ~/Developer/hub && bun test`
Expected: PASS (all suites, including the prior 36 + the new ideas/capture tests).

- [ ] **Step 7: Commit**

```bash
cd ~/Developer/hub && git add bin/hub.ts test/hub-capture.test.ts inbox.archive.md && git commit -m "feat: hub capture + inbox --pending + idea-new"
```

---

### Task 3: `/inbox` SKILL.md — raw-first, ideas, promote/drop, archive

**Files:**
- Modify (replace): `.claude/skills/inbox/SKILL.md`

**Interfaces:**
- Consumes: `hub capture`, `hub inbox --pending`, `hub idea-new`, `hub route`, `hub suggest`, `hub validate-registry`; the v1 creation-gate + pending-token protocol; `ideas/<slug>.md` format (Task 1); `inbox.archive.md` (Task 2).

- [ ] **Step 1: Replace `.claude/skills/inbox/SKILL.md` with this content**

````markdown
---
name: inbox
description: Capture, classify, and route thoughts in the project hub. Use when the user types a thought in the hub session or runs /inbox. Persists raw input first (durability), then parses @path / #themes / #idea, checks scope, parks ideas, proposes a new project/research/deal when out of scope, promotes or drops ideas, and records typed relations.
---

# /inbox — capture router

Dispatcher for `~/Developer/hub/`. Markdown is the source of truth; gbrain is NOT written here.

## Step 0 — persist raw FIRST (durability; never lose a thought)
Before ANY analysis, persist the user's full raw input verbatim:
`bun run bin/hub.ts capture "<the user's full raw text>"`
(Shell-escape the text safely.) This appends a timestamped `- [ ]` line to `inbox.md`. Do this for every fresh capture before parsing or asking anything. If you were invoked only to drain the queue, skip to Step 1.

## Step 1 — read the queue (pending only; token-cheap)
`bun run bin/hub.ts inbox --pending` → `{pending:[{index, raw}]}`. Process only these entries. NEVER read the whole inbox.md.

## Step 2 — classify each pending entry
`bun run bin/hub.ts route "<raw>"` → `{capture:{atPath,themes,text}, route}`. Note whether `#idea` appears in `raw`.

- **`#idea` present** → PARK as idea (Step 3a); skip questions.
- **`route` non-null** → append `text` as a dated bullet to `route.notesFile` via the Write/Edit tool (create the file with a `# <project>/<component>` heading if missing; for project-level routes the file is `_project.md` with a `# <project>` heading). → Step 4.
- **`route` null** → judge scope: `bun run bin/hub.ts suggest "<text>"` + read each project's `scope` in `registry.md`.
  - one clear fit → confirm, route there (ask component, or default `_project`).
  - several → ask which.
  - out of every scope OR ambiguous → ASK the user: **"Это project / research / deal / idea?"**
    - **idea** → PARK (Step 3a).
    - **project / research / deal** → PROPOSE NEW ENTITY (Step 3b).

## Step 3a — park an idea (cheap, ungated)
Settle a one-line `hypothesis` and the `decision` question ("what are we deciding?") — infer from the text, confirm if unclear. Then:
`bun run bin/hub.ts idea-new "<hypothesis>" "<decision>" "<#themes>"` → `{slug, path, content}`.
Write `content` to `path` (i.e. `ideas/<slug>.md`) with the Write tool. `ideas/` is NOT gated. Confirm to the user.

## Step 3b — propose a new entity (bias to existing; gated)
Propose `{kind ∈ project|research|deal, id, path, themes}`. Ask: **[create] / [edit] / [route to existing] / [leave in inbox]**. On create: write `~/Developer/hub/.hub/pending.json` = `{"id":"<id>","confirmed":true}` (Write tool), then append the registry row via Write/Edit to `registry.md` as `| id | path | kind | status | scope | themes | artifact |` (status `idea`). The creation-gate allows it because the token matches. Create `notes/<id>/_project.md`. Then offer a typed relation: pick target + type ∈ `relates-to | spun-off-from | depends-on | feeds-artifact`, update `.hub/pending.json` to add `"relation":{"from","type","to"}` (Write), then append the edge to `relations.md`.

## Promote an idea → entity (when it has matured)
Create the entity via Step 3b (gated), then Edit `ideas/<slug>.md` frontmatter: set `status: promoted` and `promoted_to: <new-id>`.

## Drop an idea
Edit `ideas/<slug>.md` frontmatter: set `status: dropped`. Keep the file (graveyard for /recall).

## Step 4 — themes + finish (archive)
For each `#theme`, ensure a line in `themes.md` mapping the theme to the project id or idea slug. Then archive the handled inbox entry: append its full line to `inbox.archive.md` and change its `- [ ]` to `- [x]` in `inbox.md` (read → append to archive → mark). Re-running /inbox must not double-process an `- [x]` line (idempotent).

## Rules
- ALWAYS persist raw (Step 0) before anything else — durability first.
- Prefer existing projects; propose a new entity only when clearly out of scope; never create a registry entity without confirmation + the pending token.
- Parking an idea is cheap and never gated; promoting IS gated.
- New entity / promotion = registry row + notes file only; no code scaffold.
- After any registry/relations change, run `bun run bin/hub.ts validate-registry`.
````

- [ ] **Step 2: Acceptance — raw-first durability (spec §10 #1)**

Run: `cd ~/Developer/hub && bun run bin/hub.ts capture "проверить QUIC 0-RTT" && bun run bin/hub.ts inbox --pending`
Expected: `inbox.md` gains a `- [ ] <ts> проверить QUIC 0-RTT` line; `inbox --pending` lists it. (Then clean up: remove that test line from `inbox.md`.)

- [ ] **Step 3: Acceptance — `#idea` parks (spec §10 #3)**

In a hub session, capture: `рассылка про QUIC adoption #idea`.
Expected: skill persists raw, then creates `ideas/<slug>.md` with `status: incubating`, a `hypothesis`, a `decision`, `themes` — and does NOT ask "project/research/deal/idea".

- [ ] **Step 4: Acceptance — 4-way classify + park (spec §10 #4)**

Capture an out-of-scope thought with no `@` and no `#idea`.
Expected: the skill asks "project / research / deal / idea?"; choosing **idea** creates `ideas/<slug>.md`.

- [ ] **Step 5: Acceptance — promote + drop (spec §10 #5, #6)**

Promote an incubating idea → confirm a registry row is created under the creation-gate and the idea's `status` becomes `promoted` with `promoted_to` set. Drop another idea → its `status` becomes `dropped` and the file remains.

- [ ] **Step 6: Commit**

```bash
cd ~/Developer/hub && git add .claude/skills/inbox/SKILL.md && git commit -m "feat: /inbox v1.1 — raw-first, ideas, promote/drop, archive"
```

---

### Task 4: `CLAUDE.md` update + full suite + final acceptance

**Files:**
- Modify: `CLAUDE.md`

- [ ] **Step 1: Edit `~/Developer/hub/CLAUDE.md`**

Add an `## Ideas` section after the `## Tags` section:

```markdown
## Ideas (incubation lane)
- Pre-registry ideas live in `ideas/<slug>.md` (hypothesis + decision question + #themes + research log). Parking is cheap and NOT gated.
- Capture is durable: `/inbox` persists raw input via `hub capture` BEFORE analysis, and classifies only `hub inbox --pending` (processed lines move to `inbox.archive.md`).
- An idea matures via research, then either PROMOTE → a registry entity (gated) or DROP → status dropped (kept for /recall).
```

- [ ] **Step 2: Full suite**

Run: `cd ~/Developer/hub && bun test`
Expected: PASS (all suites: registry, route, relations, hub-cli, gate, ideas, hub-capture).

- [ ] **Step 3: Final acceptance pass (spec §10)**

Walk scenarios #1–#8 in a hub session; confirm each file mutation (raw persisted first, pending-only read, `#idea` parks, 4-way ask, promote gated + status flip, drop, archive move, slug collision suffix). Note any gaps.

- [ ] **Step 4: Commit**

```bash
cd ~/Developer/hub && git add CLAUDE.md && git commit -m "docs: CLAUDE.md — ideas lane + raw-capture-first"
```

---

### Task 5: User-scope availability — global `hub` command + skills everywhere

Make capture/recall usable from ANY terminal/session, not only inside `~/Developer/hub/`.

**Files:**
- Create: `bin/hub` (shell launcher), `test/hub-global.test.ts`
- Modify: `.claude/skills/inbox/SKILL.md`, `.claude/skills/recall/SKILL.md`, `README.md`
- Install (outside repo, not committed): symlink `~/.bun/bin/hub` → repo launcher; symlinks `~/.claude/skills/{inbox,recall}` → repo skills.

**Design — gate scope (Option A, recommended; confirm before building):** capture + park-idea + recall work everywhere (all ungated and safe); creating/promoting a *registry entity* stays a hub-session action because `creation-gate` is registered project-scope (`~/Developer/hub/.claude/settings.json`) and only fires there. This preserves the safeguard without putting a Write/Edit hook on every session. *(Alternative B: also register the gate in `~/.claude/settings.json` to enforce from anywhere — a fast no-op for non-hub writes, but it spawns a check on every edit in every project.)*

**Interfaces:**
- Consumes: the `hub` CLI (Task 2) — already cwd-independent (defaults `HUB` to `~/Developer/hub`, honors `HUB_ROOT`).

- [ ] **Step 1: Create the `bin/hub` launcher**

`~/Developer/hub/bin/hub`:
```bash
#!/usr/bin/env bash
exec bun run "$HOME/Developer/hub/bin/hub.ts" "$@"
```
Then: `chmod +x ~/Developer/hub/bin/hub`.

- [ ] **Step 2: Write failing test** — `test/hub-global.test.ts` (launcher runs from a non-hub cwd, honoring `HUB_ROOT`)

```ts
import { test, expect } from "bun:test";
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("bin/hub launcher captures from any cwd (HUB_ROOT honored)", async () => {
  const hub = `${process.env.HOME}/Developer/hub`;
  expect(existsSync(`${hub}/bin/hub`)).toBe(true);
  const tmp = mkdtempSync(join(tmpdir(), "hubroot-"));
  writeFileSync(join(tmp, "inbox.md"), "# Inbox\n");
  const proc = Bun.spawn([`${hub}/bin/hub`, "capture", "from anywhere"], {
    cwd: tmpdir(), stdout: "pipe", env: { ...process.env, HUB_ROOT: tmp },
  });
  const out = await new Response(proc.stdout).text();
  await proc.exited;
  expect(JSON.parse(out).ok).toBe(true);
  expect(readFileSync(join(tmp, "inbox.md"), "utf8")).toContain("from anywhere");
});
```

- [ ] **Step 3: Run test to verify it fails, then passes**

Run: `cd ~/Developer/hub && bun test test/hub-global.test.ts`
Expected: FAIL before Step 1 (launcher missing), PASS after (Step 1 created + chmod).

- [ ] **Step 4: Update both skills to the global `hub` command**

In `.claude/skills/inbox/SKILL.md` and `.claude/skills/recall/SKILL.md`, replace every `bun run bin/hub.ts` with `hub` (the global launcher resolves the hub regardless of cwd). Add to `/inbox`'s Rules:
> If your cwd is NOT `~/Developer/hub`, do Step 0 (capture) and idea parking only; defer creating/promoting a registry entity to a hub session, where the creation-gate is active.

- [ ] **Step 5: Install on PATH + user-scope skills (symlinks; canonical stays in the repo)**

```bash
ln -sf "$HOME/Developer/hub/bin/hub" "$HOME/.bun/bin/hub"
mkdir -p "$HOME/.claude/skills"
ln -sf "$HOME/Developer/hub/.claude/skills/inbox" "$HOME/.claude/skills/inbox"
ln -sf "$HOME/Developer/hub/.claude/skills/recall" "$HOME/.claude/skills/recall"
cd /tmp && hub validate-registry   # smoke: global command resolves from any cwd
```
Expected: `hub validate-registry` prints `{"ok":true,...}` run from `/tmp`.

- [ ] **Step 6: Document in README + commit**

Add a "Use from anywhere" note to `README.md` (the `hub` command + user-scope skills via the symlinks above; canonical files live in this repo).
```bash
cd ~/Developer/hub && git add bin/hub test/hub-global.test.ts .claude/skills/inbox/SKILL.md .claude/skills/recall/SKILL.md README.md && git commit -m "feat: user-scope hub — global hub command + skills available everywhere"
```
(The `~/.bun/bin` and `~/.claude/skills` symlinks live outside the repo — installed in Step 5, documented in README, not committed.)

---

## Self-Review

**1. Spec coverage:** §3 layout → Tasks 1/2 (files). §4 idea model → Task 1. §5 durability+token (`capture`, `inbox --pending`, archive) → Task 2 (CLI) + Task 3 (skill Step 0/1/4). §6 CLI changes → Task 2. §7 `/inbox` flow → Task 3. §8 lifecycle (park/promote/drop) → Task 3. §9 recall → no code change (gbrain import already covers `~/Developer/hub/`; noted in CLAUDE.md Task 4). §10 acceptance → Tasks 3/4 scenarios. §11 risks (slug collision → Task 1 `uniqueSlug`; capture-only-inbox → Task 2 test; archive atomicity → Task 3 Step 4 read→append→mark). §12 open questions (timestamp via `new Date()` in CLI — resolved in Task 2). User-scope availability (global `hub` command + `/inbox`,`/recall` everywhere via symlinks; gate stays project-scope per Option A) → Task 5. No gaps.

**2. Placeholder scan:** No TBD/TODO. Skill "tests" are concrete acceptance scenarios (skills are prompt artifacts) — intentional.

**3. Type consistency:** `Idea`/`IdeaStatus` (Task 1) consumed by `idea-new` (Task 2) and referenced by the skill (Task 3). `serializeIdea` output (frontmatter with space-separated `themes`, `promoted_to`) matches what `parseIdea` reads and what the skill edits on promote/drop. CLI command names (`capture`, `inbox --pending`, `idea-new`) match their callers in the skill. `hub capture` line format `- [ ] <ts> <raw>` matches the `inbox --pending` strip regex `^- \[ \] \S+ ` and the skill's `- [x]` archive step. Consistent.
