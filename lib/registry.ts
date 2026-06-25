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
    if (!t.startsWith("|")) continue;
    const c = cells(t);
    if (c.length < 7) continue;
    if (c.every((x) => /^[-:]+$/.test(x))) continue; // separator row
    if (c[0] === "id") continue; // header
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
  for (const t of p.themes) if (!t.startsWith("#")) errs.push(`theme must start with #: ${t}`);
  for (const [k, v] of [["id", p.id], ["path", p.path], ["scope", p.scope], ["artifact", p.artifact]] as const)
    if (v.includes("|")) errs.push(`${k} must not contain '|'`);
  return errs;
}

export function appendProject(md: string, p: Project): string {
  return `${md.replace(/\s*$/, "")}\n${serializeRow(p)}\n`;
}
