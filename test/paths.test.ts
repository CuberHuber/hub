import { test, expect } from "bun:test";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { dataHome, configHome, tokenPath, cacheHome, projectMarker } from "../lib/paths";

const KEYS = ["HUB_ROOT", "CLAUDE_PLUGIN_DATA", "XDG_CONFIG_HOME", "XDG_CACHE_HOME"];
function withEnv(patch: Record<string, string | undefined>, fn: () => void) {
  const saved: Record<string, string | undefined> = {};
  for (const k of KEYS) { saved[k] = process.env[k]; delete process.env[k]; }
  for (const [k, v] of Object.entries(patch)) { if (v !== undefined) process.env[k] = v; }
  try { fn(); } finally {
    for (const k of KEYS) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; }
  }
}

test("dataHome: HUB_ROOT wins", () => {
  withEnv({ HUB_ROOT: "/custom/kb" }, () => expect(dataHome()).toBe("/custom/kb"));
});

test("dataHome: defaults to ~/.hub", () => {
  withEnv({}, () => expect(dataHome()).toBe(join(homedir(), ".hub")));
});

test("dataHome: config.json data_home (with ~ expansion) when no HUB_ROOT", () => {
  const cfgRoot = mkdtempSync(join(tmpdir(), "hubcfg-"));
  mkdirSync(join(cfgRoot, "hub"), { recursive: true });
  writeFileSync(join(cfgRoot, "hub", "config.json"), JSON.stringify({ data_home: "~/my-kb" }));
  withEnv({ XDG_CONFIG_HOME: cfgRoot }, () => expect(dataHome()).toBe(join(homedir(), "my-kb")));
});

test("configHome: honors XDG_CONFIG_HOME, else ~/.config/hub", () => {
  withEnv({ XDG_CONFIG_HOME: "/x/cfg" }, () => expect(configHome()).toBe(join("/x/cfg", "hub")));
  withEnv({}, () => expect(configHome()).toBe(join(homedir(), ".config", "hub")));
});

test("tokenPath: data-home-relative, never plugin-data", () => {
  withEnv({ HUB_ROOT: "/kb", CLAUDE_PLUGIN_DATA: "/plugindata" }, () =>
    expect(tokenPath()).toBe(join("/kb", ".state", "pending.json")));
});

test("cacheHome: CLAUDE_PLUGIN_DATA wins, else XDG_CACHE_HOME/hub, else ~/.cache/hub", () => {
  withEnv({ CLAUDE_PLUGIN_DATA: "/pd" }, () => expect(cacheHome()).toBe("/pd"));
  withEnv({ XDG_CACHE_HOME: "/c" }, () => expect(cacheHome()).toBe(join("/c", "hub")));
  withEnv({}, () => expect(cacheHome()).toBe(join(homedir(), ".cache", "hub")));
});

test("projectMarker: seam returns null for now", () => {
  expect(projectMarker(process.cwd())).toBeNull();
});
