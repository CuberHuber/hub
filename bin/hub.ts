import { parseRegistry, validateProject } from "../lib/registry";
import { parseCapture, resolveRoute } from "../lib/route";
import { slugify, uniqueSlug, serializeIdea } from "../lib/ideas";
import { dataHome, tokenPath } from "../lib/paths";

const HUB = dataHome();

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
} else if (cmd === "capture") {
  const raw = (arg ?? "").trim();
  if (!raw) {
    console.log(JSON.stringify({ ok: false, error: "empty capture" }));
  } else {
    const ts = new Date().toISOString();
    const line = `- [ ] ${ts} ${raw}`;
    const path = `${HUB}/inbox.md`;
    const cur = await Bun.file(path).text().catch(() => "");
    await Bun.write(path, `${cur.replace(/\s*$/, "")}\n${line}\n`);
    console.log(JSON.stringify({ ok: true, line }));
  }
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
  const themes = (a[2] ?? "").split(/\s+/).filter(Boolean).map((t) => (t.startsWith("#") ? t : "#" + t));
  const { existsSync } = await import("node:fs");
  const base = slugify(hypothesis);
  const slug = uniqueSlug(base, (s) => existsSync(`${HUB}/ideas/${s}.md`));
  const content = serializeIdea({ slug, hypothesis, decision, status: "incubating", themes });
  console.log(JSON.stringify({ slug, path: `ideas/${slug}.md`, content }));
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
} else {
  console.log(JSON.stringify({ error: `unknown command: ${cmd}` }));
}
