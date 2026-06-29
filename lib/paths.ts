import { homedir } from "node:os";
import { join } from "node:path";
import { existsSync, readFileSync } from "node:fs";

const env = (n: string): string | undefined => {
  const v = process.env[n];
  return v && v.trim() ? v : undefined;
};

function expandTilde(p: string): string {
  return p.startsWith("~/") ? join(homedir(), p.slice(2)) : p;
}

/** XDG config dir for hub's OWN config (not user data). */
export function configHome(): string {
  return join(env("XDG_CONFIG_HOME") ?? join(homedir(), ".config"), "hub");
}

function configDataHome(): string | undefined {
  const file = join(configHome(), "config.json");
  if (!existsSync(file)) return undefined;
  try {
    const cfg = JSON.parse(readFileSync(file, "utf8"));
    return cfg && typeof cfg.data_home === "string" && cfg.data_home.trim()
      ? expandTilde(cfg.data_home)
      : undefined;
  } catch {
    return undefined;
  }
}

/** Canonical user knowledge base (source of truth). */
export function dataHome(): string {
  return env("HUB_ROOT") ?? configDataHome() ?? join(homedir(), ".hub");
}

/** Gate-token path. Data-home-relative so the hook and the writing CLI agree
    regardless of whether CLAUDE_PLUGIN_DATA is set. */
export function tokenPath(): string {
  return join(dataHome(), ".state", "pending.json");
}

/** Regenerable cache (gbrain index, CLI-only). Prefer CC plugin-data; fall back to XDG cache. */
export function cacheHome(): string {
  return env("CLAUDE_PLUGIN_DATA") ?? join(env("XDG_CACHE_HOME") ?? join(homedir(), ".cache"), "hub");
}

/** Optional cwd->project binding via a .hub/project.json marker. Seam; consumed in Sub-project B. */
export function projectMarker(_cwd: string): { id: string } | null {
  return null;
}
