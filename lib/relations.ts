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
