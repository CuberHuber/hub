import { test, expect } from "bun:test";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CWD = `${process.env.HOME}/Developer/hub`;

async function runIn(hubRoot: string, args: string[]) {
  const proc = Bun.spawn(["bun", "run", "bin/hub.ts", ...args], {
    cwd: CWD, stdout: "pipe", env: { ...process.env, HUB_ROOT: hubRoot },
  });
  const out = await new Response(proc.stdout).text();
  await proc.exited;
  return out.trim() ? JSON.parse(out) : null;
}

test("capture appends a pending line and does not touch registry/relations", async () => {
  const tmp = mkdtempSync(join(tmpdir(), "hub-"));
  writeFileSync(join(tmp, "inbox.md"), "# Inbox\n");
  writeFileSync(join(tmp, "registry.md"), "REG\n");
  writeFileSync(join(tmp, "relations.md"), "REL\n");
  const r = await runIn(tmp, ["capture", "buy milk #idea"]);
  expect(r.ok).toBe(true);
  const inbox = readFileSync(join(tmp, "inbox.md"), "utf8");
  expect(inbox).toContain("- [ ] ");
  expect(inbox).toContain("buy milk #idea");
  expect(readFileSync(join(tmp, "registry.md"), "utf8")).toBe("REG\n");
  expect(readFileSync(join(tmp, "relations.md"), "utf8")).toBe("REL\n");
});

test("inbox --pending returns only unprocessed lines with raw text", async () => {
  const tmp = mkdtempSync(join(tmpdir(), "hub-"));
  writeFileSync(join(tmp, "inbox.md"), "# Inbox\n- [x] 2026-01-01T00:00:00.000Z done\n- [ ] 2026-01-02T00:00:00.000Z new thing\n");
  const r = await runIn(tmp, ["inbox", "--pending"]);
  expect(r.pending.length).toBe(1);
  expect(r.pending[0].raw).toBe("new thing");
});

test("idea-new prints a unique slug and serialized content", async () => {
  const tmp = mkdtempSync(join(tmpdir(), "hub-"));
  const r = await runIn(tmp, ["idea-new", "QUIC newsletter idea", "worth it?", "#payments #http3"]);
  expect(r.slug).toBe("quic-newsletter-idea");
  expect(r.path).toBe("ideas/quic-newsletter-idea.md");
  expect(r.content).toContain("status: incubating");
  expect(r.content).toContain("themes: #payments #http3");
});

test("capture rejects empty/whitespace raw and writes nothing", async () => {
  const tmp = mkdtempSync(join(tmpdir(), "hub-"));
  writeFileSync(join(tmp, "inbox.md"), "# Inbox\n");
  const r = await runIn(tmp, ["capture", "   "]);
  expect(r.ok).toBe(false);
  expect(readFileSync(join(tmp, "inbox.md"), "utf8")).toBe("# Inbox\n");
});

test("idea-new normalizes themes missing the # prefix", async () => {
  const tmp = mkdtempSync(join(tmpdir(), "hub-"));
  const r = await runIn(tmp, ["idea-new", "some idea", "decide?", "payments http3"]);
  expect(r.content).toContain("#payments");
  expect(r.content).toContain("#http3");
});
