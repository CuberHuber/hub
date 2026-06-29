import { test, expect } from "bun:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CWD = `${process.env.HOME}/Developer/hub`;

async function runIn(hubRoot: string, args: string[]) {
  const proc = Bun.spawn(["bun", "run", "bin/hub.ts", ...args], {
    cwd: CWD, stdout: "pipe", env: { ...process.env, HUB_ROOT: hubRoot, CLAUDE_PLUGIN_DATA: "" },
  });
  const out = await new Response(proc.stdout).text();
  await proc.exited;
  return JSON.parse(out);
}

test("gate-confirm-project writes a data-home-relative token", async () => {
  const tmp = mkdtempSync(join(tmpdir(), "hubtok-"));
  const r = await runIn(tmp, ["gate-confirm-project", "my-proj"]);
  expect(r.ok).toBe(true);
  expect(r.tokenPath).toBe(join(tmp, ".state", "pending.json"));
  expect(JSON.parse(readFileSync(join(tmp, ".state", "pending.json"), "utf8")))
    .toEqual({ id: "my-proj", confirmed: true });
});

test("gate-confirm-relation writes a relation token", async () => {
  const tmp = mkdtempSync(join(tmpdir(), "hubtok-"));
  const r = await runIn(tmp, ["gate-confirm-relation", "a", "depends-on", "b"]);
  expect(r.ok).toBe(true);
  expect(JSON.parse(readFileSync(join(tmp, ".state", "pending.json"), "utf8")))
    .toEqual({ id: "", confirmed: true, relation: { from: "a", type: "depends-on", to: "b" } });
});
