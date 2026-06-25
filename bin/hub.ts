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
