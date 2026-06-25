import { test, expect } from "bun:test";
import { evaluateGate } from "../.claude/hooks/creation-gate";

const DEV = "/Users/barista/Developer";
const noForeign = () => false;
const base = { hubRoot: `${DEV}/hub`, developerRoot: DEV, pending: null, isInsideForeignRepo: noForeign };

test("ignores writes to non-gated files", () => {
  const r = evaluateGate({ tool_input: { file_path: `${DEV}/hub/notes/x/_project.md`, content: "x" } },
    { hubRoot: `${DEV}/hub`, developerRoot: DEV, pending: null, isInsideForeignRepo: noForeign });
  expect(r.block).toBe(false);
});

test("blocks registry write with no confirmed token", () => {
  const r = evaluateGate({ tool_input: { file_path: `${DEV}/hub/registry.md`, content: "| new-proj |" } },
    { hubRoot: `${DEV}/hub`, developerRoot: DEV, pending: null, isInsideForeignRepo: noForeign });
  expect(r.block).toBe(true);
});

test("allows registry write with matching confirmed token", () => {
  const r = evaluateGate({ tool_input: { file_path: `${DEV}/hub/registry.md`, content: "| new-proj | researches/x | research | idea | s | #t | — |" } },
    { hubRoot: `${DEV}/hub`, developerRoot: DEV, pending: { id: "new-proj", confirmed: true }, isInsideForeignRepo: noForeign });
  expect(r.block).toBe(false);
});

test("blocks when token id does not match the new row", () => {
  const r = evaluateGate({ tool_input: { file_path: `${DEV}/hub/registry.md`, content: "| other-proj | p | research | idea | s | #t | — |" } },
    { hubRoot: `${DEV}/hub`, developerRoot: DEV, pending: { id: "new-proj", confirmed: true }, isInsideForeignRepo: noForeign });
  expect(r.block).toBe(true);
});

test("does not gate a registry.md outside the hub root", () => {
  const r = evaluateGate({ tool_input: { file_path: "/tmp/registry.md", content: "| x |" } },
    { hubRoot: `${DEV}/hub`, developerRoot: DEV, pending: { id: "x", confirmed: true }, isInsideForeignRepo: noForeign });
  expect(r.block).toBe(false);
});

test("blocks relation write that does not match token", () => {
  const r = evaluateGate({ tool_input: { file_path: `${DEV}/hub/relations.md`, content: "a  --relates-to-->  b" } },
    { hubRoot: `${DEV}/hub`, developerRoot: DEV, pending: { id: "", confirmed: true, relation: { from: "x", type: "depends-on", to: "y" } }, isInsideForeignRepo: noForeign });
  expect(r.block).toBe(true);
});

test("blocks a gated write inside a foreign git repo", () => {
  const r = evaluateGate({ tool_input: { file_path: `${DEV}/hub/registry.md`, content: "| ok | p | research | idea | s |  | — |" } },
    { hubRoot: `${DEV}/hub`, developerRoot: DEV, pending: { id: "ok", confirmed: true }, isInsideForeignRepo: () => true });
  expect(r.block).toBe(true);
});

test("blocks registry write when confirmed token has an empty id (no '| |' spoof)", () => {
  const r = evaluateGate({ tool_input: { file_path: `${DEV}/hub/registry.md`, content: "| |" } },
    { hubRoot: `${DEV}/hub`, developerRoot: DEV, pending: { id: "", confirmed: true }, isInsideForeignRepo: () => false });
  expect(r.block).toBe(true);
});

test("blocks when confirmed is not strictly true", () => {
  const r = evaluateGate({ tool_input: { file_path: `${DEV}/hub/registry.md`, content: "| x |" } },
    { hubRoot: `${DEV}/hub`, developerRoot: DEV, pending: { id: "x", confirmed: 1 as any }, isInsideForeignRepo: () => false });
  expect(r.block).toBe(true);
});

test("blocks registry write whose actual new row id differs from the confirmed token (no substring spoof)", () => {
  const r = evaluateGate({ tool_input: { file_path: `${DEV}/hub/registry.md`, content: "| y | researches/y | research | idea | mentions x | #t | — |" } },
    { hubRoot: `${DEV}/hub`, developerRoot: DEV, pending: { id: "x", confirmed: true }, isInsideForeignRepo: () => false });
  expect(r.block).toBe(true);
});

test("blocks relation write whose edge differs from the confirmed token", () => {
  const r = evaluateGate({ tool_input: { file_path: `${DEV}/hub/relations.md`, content: "banana  --relates-to-->  cabbage" } },
    { hubRoot: `${DEV}/hub`, developerRoot: DEV, pending: { id: "", confirmed: true, relation: { from: "a", type: "relates-to", to: "b" } }, isInsideForeignRepo: () => false });
  expect(r.block).toBe(true);
});

test("does not gate a note whose filename merely ends in registry.md", () => {
  const r = evaluateGate({ tool_input: { file_path: `${DEV}/hub/notes/petro-lab/data-registry.md`, content: "- a note" } },
    { hubRoot: `${DEV}/hub`, developerRoot: DEV, pending: null, isInsideForeignRepo: () => false });
  expect(r.block).toBe(false);
});

test("allows a relation write that matches the confirmed token exactly", () => {
  const r = evaluateGate({ tool_input: { file_path: `${DEV}/hub/relations.md`, content: "a  --relates-to-->  b" } },
    { hubRoot: `${DEV}/hub`, developerRoot: DEV, pending: { id: "", confirmed: true, relation: { from: "a", type: "relates-to", to: "b" } }, isInsideForeignRepo: () => false });
  expect(r.block).toBe(false);
});

// --- hub write-protection: structural/dev surface gated to HUB_DEV sessions ---

test("blocks a foreign spec written into docs/ in a non-dev session", () => {
  const r = evaluateGate({ tool_input: { file_path: `${DEV}/hub/docs/specs/2026-06-25-meetup-spec.md`, content: "# spec" } },
    { ...base, hubDev: false });
  expect(r.block).toBe(true);
});

test("allows a write into docs/ in a hub-development session", () => {
  const r = evaluateGate({ tool_input: { file_path: `${DEV}/hub/docs/specs/2026-06-25-meetup-spec.md`, content: "# spec" } },
    { ...base, hubDev: true });
  expect(r.block).toBe(false);
});

test("blocks an unknown new top-level dir under hub in a non-dev session", () => {
  const r = evaluateGate({ tool_input: { file_path: `${DEV}/hub/src/index.ts`, content: "x" } },
    { ...base, hubDev: false });
  expect(r.block).toBe(true);
});

test("blocks a stray top-level file under hub in a non-dev session", () => {
  const r = evaluateGate({ tool_input: { file_path: `${DEV}/hub/scratch.md`, content: "x" } },
    { ...base, hubDev: false });
  expect(r.block).toBe(true);
});

test("blocks a hub source edit (lib/) in a non-dev session, allows it in a dev session", () => {
  const fp = `${DEV}/hub/lib/registry.ts`;
  expect(evaluateGate({ tool_input: { file_path: fp, new_string: "x" } }, { ...base, hubDev: false }).block).toBe(true);
  expect(evaluateGate({ tool_input: { file_path: fp, new_string: "x" } }, { ...base, hubDev: true }).block).toBe(false);
});

test("blocks .superpowers/ writes in a non-dev session (foreign tool state is not capture surface)", () => {
  const r = evaluateGate({ tool_input: { file_path: `${DEV}/hub/.superpowers/sdd/task.md`, content: "x" } },
    { ...base, hubDev: false });
  expect(r.block).toBe(true);
});

// capture surface stays open in non-dev sessions

test("allows ideas/ write in a non-dev session", () => {
  const r = evaluateGate({ tool_input: { file_path: `${DEV}/hub/ideas/foo.md`, content: "x" } }, { ...base, hubDev: false });
  expect(r.block).toBe(false);
});

test("allows themes.md write in a non-dev session", () => {
  const r = evaluateGate({ tool_input: { file_path: `${DEV}/hub/themes.md`, new_string: "x" } }, { ...base, hubDev: false });
  expect(r.block).toBe(false);
});

test("allows inbox.archive.md route/archive write in a non-dev session", () => {
  const r = evaluateGate({ tool_input: { file_path: `${DEV}/hub/inbox.archive.md`, new_string: "x" } }, { ...base, hubDev: false });
  expect(r.block).toBe(false);
});

test("allows .cast/ recording write in a non-dev session", () => {
  const r = evaluateGate({ tool_input: { file_path: `${DEV}/hub/.cast/meetup-2.cast`, content: "x" } }, { ...base, hubDev: false });
  expect(r.block).toBe(false);
});

// the dev flag does NOT bypass the registry/relations confirm-token gate

test("registry write still requires a token even in a hub-development session", () => {
  const r = evaluateGate({ tool_input: { file_path: `${DEV}/hub/registry.md`, content: "| x |" } },
    { ...base, hubDev: true, pending: null });
  expect(r.block).toBe(true);
});

// writes outside the hub are never gated, dev flag or not

test("does not gate writes outside the hub root in a non-dev session", () => {
  const r = evaluateGate({ tool_input: { file_path: `${DEV}/meetup/spec.md`, content: "x" } }, { ...base, hubDev: false });
  expect(r.block).toBe(false);
});

test("does not gate a sibling dir that merely shares the hub prefix (hub-backup)", () => {
  const r = evaluateGate({ tool_input: { file_path: `${DEV}/hub-backup/docs/x.md`, content: "x" } }, { ...base, hubDev: false });
  expect(r.block).toBe(false);
});
