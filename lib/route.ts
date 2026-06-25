import type { Project } from "./registry";

export interface Capture { atPath?: string; themes: string[]; text: string; }

export function parseCapture(line: string): Capture {
  const themes = Array.from(line.matchAll(/(?:^|\s)#([\p{L}\p{N}_-]+)/gu)).map((m) => "#" + m[1]);
  const at = line.match(/(?:^|\s)@(\S+)/);
  const atPath = at ? at[1] : undefined;
  const text = line
    .replace(/(?:^|\s)@\S+/g, " ")
    .replace(/(?:^|\s)#[\p{L}\p{N}_-]+/gu, " ")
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
