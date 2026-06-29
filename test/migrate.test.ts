import { test, expect } from "bun:test";
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CWD = `${process.env.HOME}/Developer/hub`;

test("migrate moves data into the data home and seeds the dispatcher", async () => {
  const repo = mkdtempSync(join(tmpdir(), "hubrepo-"));
  const dest = mkdtempSync(join(tmpdir(), "hubdata-"));
  // minimal fake repo with data + the template
  writeFileSync(join(repo, "registry.md"), "# Registry\n");
  writeFileSync(join(repo, "inbox.md"), "# Inbox\n");
  mkdirSync(join(repo, "notes", "p"), { recursive: true });
  writeFileSync(join(repo, "notes", "p", "_project.md"), "# p\n");
  mkdirSync(join(repo, "templates"), { recursive: true });
  writeFileSync(join(repo, "templates", "data-home-CLAUDE.md"), "# Hub data home\n");
  await Bun.spawn(["git", "init", "-q"], { cwd: repo }).exited;

  await Bun.spawn(["bash", `${CWD}/scripts/migrate-data-home.sh`, repo], {
    env: { ...process.env, HUB_ROOT: dest }, stdout: "pipe", stderr: "pipe",
  }).exited;

  expect(existsSync(join(dest, "registry.md"))).toBe(true);
  expect(existsSync(join(dest, "notes", "p", "_project.md"))).toBe(true);
  expect(existsSync(join(repo, "registry.md"))).toBe(false);              // moved out of the repo tree
  expect(readFileSync(join(dest, "CLAUDE.md"), "utf8")).toContain("Hub data home"); // dispatcher seeded
  expect(existsSync(join(dest, ".state"))).toBe(true);                    // token dir created
});
