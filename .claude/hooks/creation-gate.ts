import { parseRegistry } from "../../lib/registry";
import { parseRelations } from "../../lib/relations";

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
  hubRoot: string;
  developerRoot: string;
  pending: PendingToken | null;
  isInsideForeignRepo: (p: string) => boolean;
}

export function evaluateGate(payload: GatePayload, opts: GateOpts): GateResult {
  const fp = payload.tool_input?.file_path || "";
  const isRegistry = fp === `${opts.hubRoot}/registry.md`;
  const isRelations = fp === `${opts.hubRoot}/relations.md`;
  if (!isRegistry && !isRelations) return { block: false };

  if (!fp.startsWith(opts.developerRoot)) {
    return { block: true, reason: `creation-gate: target ${fp} is outside ${opts.developerRoot}` };
  }
  if (opts.isInsideForeignRepo(fp)) {
    return { block: true, reason: `creation-gate: ${fp} is inside a git repo; hub state must live in the hub root` };
  }
  const body = payload.tool_input?.content ?? payload.tool_input?.new_string ?? "";
  const t = opts.pending;
  if (!t || t.confirmed !== true) {
    return { block: true, reason: "creation-gate: no confirmed user decision. Ask the user to confirm, then write ~/Developer/hub/.hub/pending.json before creating." };
  }
  if (isRegistry) {
    if (!t.id) {
      return { block: true, reason: "creation-gate: token has no id; refusing registry write" };
    }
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
    // NOTE: assumes ~/Developer itself is not a git repo; the walk stops at developerRoot.
    while (dir.startsWith(DEV) && dir !== DEV) {
      if (dir !== HUB && existsSync(`${dir}/.git`)) return true;
      dir = dirname(dir);
    }
    return false;
  };

  const res = evaluateGate(payload, { hubRoot: HUB, developerRoot: DEV, pending, isInsideForeignRepo });
  if (res.block) { console.error(res.reason); process.exit(2); }
  try { await Bun.write(`${HUB}/.hub/pending.json`, "{}"); } catch { /* ignore */ }
  process.exit(0);
}
