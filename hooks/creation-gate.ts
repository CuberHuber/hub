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
  try { payload = JSON.parse(raw || "{}"); } catch { /* malformed -> no-op */ }

  let pending: PendingToken | null = null;
  try { pending = JSON.parse(await Bun.file(tok).text()); } catch { pending = null; }
  if (pending && !pending.id && !pending.relation) pending = null;

  const res = evaluateGate(payload, { dataHome: HOME, pending });
  if (res.block) { console.error(res.reason); process.exit(2); }
  try { await Bun.write(tok, "{}"); } catch { /* ignore */ }
  process.exit(0);
}
