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
  const out = s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/g, "");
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
    status: (fm.status ?? "") as IdeaStatus,
    themes: fm.themes ? fm.themes.split(/\s+/).filter(Boolean) : [],
    promotedTo: fm.promoted_to ? fm.promoted_to : undefined,
  };
}

export function validateIdea(idea: Idea): string[] {
  const errs: string[] = [];
  if (!idea.slug) errs.push("slug required");
  if (!idea.hypothesis) errs.push("hypothesis required");
  if (!idea.decision) errs.push("decision required");
  if (!IDEA_STATUSES.includes(idea.status)) errs.push(`bad status: ${idea.status}`);
  for (const t of idea.themes) if (!t.startsWith("#")) errs.push(`theme must start with #: ${t}`);
  return errs;
}
