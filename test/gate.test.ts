import { test, expect } from "bun:test";
import { evaluateGate } from "../.claude/hooks/creation-gate";

const DEV = "/Users/barista/Developer";
const noForeign = () => false;

test("ignores writes to non-gated files", () => {
  const r = evaluateGate({ tool_input: { file_path: `${DEV}/hub/notes/x/_project.md`, content: "x" } },
    { developerRoot: DEV, pending: null, isInsideForeignRepo: noForeign });
  expect(r.block).toBe(false);
});

test("blocks registry write with no confirmed token", () => {
  const r = evaluateGate({ tool_input: { file_path: `${DEV}/hub/registry.md`, content: "| new-proj |" } },
    { developerRoot: DEV, pending: null, isInsideForeignRepo: noForeign });
  expect(r.block).toBe(true);
});

test("allows registry write with matching confirmed token", () => {
  const r = evaluateGate({ tool_input: { file_path: `${DEV}/hub/registry.md`, content: "| new-proj | researches/x | research | idea | s |  | — |" } },
    { developerRoot: DEV, pending: { id: "new-proj", confirmed: true }, isInsideForeignRepo: noForeign });
  expect(r.block).toBe(false);
});

test("blocks when token id does not match the new row", () => {
  const r = evaluateGate({ tool_input: { file_path: `${DEV}/hub/registry.md`, content: "| other-proj |" } },
    { developerRoot: DEV, pending: { id: "new-proj", confirmed: true }, isInsideForeignRepo: noForeign });
  expect(r.block).toBe(true);
});

test("blocks write outside ~/Developer", () => {
  const r = evaluateGate({ tool_input: { file_path: "/tmp/registry.md", content: "| x |" } },
    { developerRoot: DEV, pending: { id: "x", confirmed: true }, isInsideForeignRepo: noForeign });
  expect(r.block).toBe(true);
});

test("blocks relation write that does not match token", () => {
  const r = evaluateGate({ tool_input: { file_path: `${DEV}/hub/relations.md`, content: "a  --relates-to-->  b" } },
    { developerRoot: DEV, pending: { id: "", confirmed: true, relation: { from: "x", type: "depends-on", to: "y" } }, isInsideForeignRepo: noForeign });
  expect(r.block).toBe(true);
});

test("blocks a gated write inside a foreign git repo", () => {
  const r = evaluateGate({ tool_input: { file_path: `${DEV}/hub/registry.md`, content: "| ok | p | research | idea | s |  | — |" } },
    { developerRoot: DEV, pending: { id: "ok", confirmed: true }, isInsideForeignRepo: () => true });
  expect(r.block).toBe(true);
});

test("blocks registry write when confirmed token has an empty id (no '| |' spoof)", () => {
  const r = evaluateGate({ tool_input: { file_path: `${DEV}/hub/registry.md`, content: "| |" } },
    { developerRoot: DEV, pending: { id: "", confirmed: true }, isInsideForeignRepo: () => false });
  expect(r.block).toBe(true);
});

test("blocks when confirmed is not strictly true", () => {
  const r = evaluateGate({ tool_input: { file_path: `${DEV}/hub/registry.md`, content: "| x |" } },
    { developerRoot: DEV, pending: { id: "x", confirmed: 1 as any }, isInsideForeignRepo: () => false });
  expect(r.block).toBe(true);
});
