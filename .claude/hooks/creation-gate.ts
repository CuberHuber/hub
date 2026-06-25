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
export interface GateOpts {
  hubRoot: string;
  developerRoot: string;
  pending: PendingToken | null;
  isInsideForeignRepo: (p: string) => boolean;
  /** True only for an explicit hub-development session (HUB_DEV env set). */
  hubDev?: boolean;
}

// The hub's high-frequency knowledge surface. Writable from ANY session so the
// /inbox + /recall capture/route flow works everywhere — these are the files the
// hub exists to churn, and foreign skills do not target them by name.
// (registry.md / relations.md are handled separately by the confirm-token gate.)
const CAPTURE_FILES = new Set(["inbox.md", "inbox.archive.md", "themes.md"]);
const CAPTURE_DIRS = ["notes/", "ideas/", ".hub/", ".remember/", ".cast/"];

/** Is fp part of the always-writable capture surface under hubRoot? */
export function isCaptureSurface(fp: string, hubRoot: string): boolean {
  if (!fp.startsWith(`${hubRoot}/`)) return false;
  const rel = fp.slice(hubRoot.length + 1);
  if (rel.includes("..")) return false; // no path-traversal escapes
  if (CAPTURE_FILES.has(rel)) return true;
  return CAPTURE_DIRS.some((d) => rel.startsWith(d));
}

export function evaluateGate(payload: GatePayload, opts: GateOpts): GateResult {
  const fp = payload.tool_input?.file_path || "";

  // Writes outside the hub root are none of our business. The trailing slash
  // stops a sibling like ~/Developer/hub-backup from matching the hub prefix.
  const inHub = fp === opts.hubRoot || fp.startsWith(`${opts.hubRoot}/`);
  if (!inHub) return { block: false };

  const isRegistry = fp === `${opts.hubRoot}/registry.md`;
  const isRelations = fp === `${opts.hubRoot}/relations.md`;

  // --- registry.md / relations.md: confirm-token gate (allowed from any
  // session, but only with a matching confirmed token in .hub/pending.json) ---
  if (isRegistry || isRelations) {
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

  // --- capture surface: always writable (any session) ---
  if (isCaptureSurface(fp, opts.hubRoot)) return { block: false };

  // --- everything else under the hub = structural / dev surface ---
  // (docs/, lib/, bin/, test/, scripts/, .claude/, README.md, CLAUDE.md,
  // package.json, .superpowers/, and any unrecognised path). Only an explicit
  // hub-development session may write here; every other session is denied so
  // foreign skills (e.g. brainstorming) can't dump project artifacts into the hub.
  if (opts.hubDev === true) return { block: false };
  return {
    block: true,
    reason:
      `hub-write-gate: refusing to write ${fp}. The hub is write-protected outside hub-development sessions. ` +
      `Open to any session: inbox*.md, themes.md, notes/**, ideas/**, .hub/**, .remember/**, .cast/** ` +
      `(and registry.md / relations.md with a confirmed token). ` +
      `To change hub internals (docs/, lib/, .claude/, …) relaunch the session with HUB_DEV=1. ` +
      `Otherwise write project artifacts to that project's own directory, not into ~/Developer/hub.`,
  };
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

  const res = evaluateGate(payload, { hubRoot: HUB, developerRoot: DEV, pending, isInsideForeignRepo, hubDev: isHubDevSession() });
  if (res.block) { console.error(res.reason); process.exit(2); }
  try { await Bun.write(`${HUB}/.hub/pending.json`, "{}"); } catch { /* ignore */ }
  process.exit(0);
}

/** A hub-development session opts in via HUB_DEV (any value except unset / 0 / false / no / off). */
function isHubDevSession(): boolean {
  const v = (process.env.HUB_DEV ?? "").trim().toLowerCase();
  return v !== "" && v !== "0" && v !== "false" && v !== "no" && v !== "off";
}
