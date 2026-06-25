import { test, expect } from "bun:test";
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("bin/hub launcher captures from any cwd (HUB_ROOT honored)", async () => {
  const hub = `${process.env.HOME}/Developer/hub`;
  expect(existsSync(`${hub}/bin/hub`)).toBe(true);
  const tmp = mkdtempSync(join(tmpdir(), "hubroot-"));
  writeFileSync(join(tmp, "inbox.md"), "# Inbox\n");
  const proc = Bun.spawn([`${hub}/bin/hub`, "capture", "from anywhere"], {
    cwd: tmpdir(), stdout: "pipe", env: { ...process.env, HUB_ROOT: tmp },
  });
  const out = await new Response(proc.stdout).text();
  await proc.exited;
  expect(JSON.parse(out).ok).toBe(true);
  expect(readFileSync(join(tmp, "inbox.md"), "utf8")).toContain("from anywhere");
});
