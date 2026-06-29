import { test, expect } from "bun:test";
import { evaluateGate } from "../hooks/creation-gate";

const HOME = "/Users/barista/.hub";

test("ignores writes to non-gated files (capture surface, notes, ideas)", () => {
  for (const fp of [`${HOME}/notes/x/_project.md`, `${HOME}/ideas/foo.md`, `${HOME}/themes.md`, `${HOME}/inbox.md`]) {
    expect(evaluateGate({ tool_input: { file_path: fp, content: "x" } }, { dataHome: HOME, pending: null }).block).toBe(false);
  }
});

test("blocks registry write with no confirmed token", () => {
  expect(evaluateGate({ tool_input: { file_path: `${HOME}/registry.md`, content: "| new-proj |" } },
    { dataHome: HOME, pending: null }).block).toBe(true);
});

test("allows registry write with matching confirmed token", () => {
  expect(evaluateGate({ tool_input: { file_path: `${HOME}/registry.md`, content: "| new-proj | researches/x | research | idea | s | #t | — |" } },
    { dataHome: HOME, pending: { id: "new-proj", confirmed: true } }).block).toBe(false);
});

test("blocks when token id does not match the new row", () => {
  expect(evaluateGate({ tool_input: { file_path: `${HOME}/registry.md`, content: "| other-proj | p | research | idea | s | #t | — |" } },
    { dataHome: HOME, pending: { id: "new-proj", confirmed: true } }).block).toBe(true);
});

test("does not gate a registry.md outside the data home", () => {
  expect(evaluateGate({ tool_input: { file_path: "/tmp/registry.md", content: "| x |" } },
    { dataHome: HOME, pending: { id: "x", confirmed: true } }).block).toBe(false);
});

test("blocks relation write that does not match token", () => {
  expect(evaluateGate({ tool_input: { file_path: `${HOME}/relations.md`, content: "a  --relates-to-->  b" } },
    { dataHome: HOME, pending: { id: "", confirmed: true, relation: { from: "x", type: "depends-on", to: "y" } } }).block).toBe(true);
});

test("blocks registry write when confirmed token has an empty id", () => {
  expect(evaluateGate({ tool_input: { file_path: `${HOME}/registry.md`, content: "| |" } },
    { dataHome: HOME, pending: { id: "", confirmed: true } }).block).toBe(true);
});

test("blocks when confirmed is not strictly true", () => {
  expect(evaluateGate({ tool_input: { file_path: `${HOME}/registry.md`, content: "| x |" } },
    { dataHome: HOME, pending: { id: "x", confirmed: 1 as any } }).block).toBe(true);
});

test("blocks registry write whose row id differs from the confirmed token (no substring spoof)", () => {
  expect(evaluateGate({ tool_input: { file_path: `${HOME}/registry.md`, content: "| y | researches/y | research | idea | mentions x | #t | — |" } },
    { dataHome: HOME, pending: { id: "x", confirmed: true } }).block).toBe(true);
});

test("allows a relation write that matches the confirmed token exactly", () => {
  expect(evaluateGate({ tool_input: { file_path: `${HOME}/relations.md`, content: "a  --relates-to-->  b" } },
    { dataHome: HOME, pending: { id: "", confirmed: true, relation: { from: "a", type: "relates-to", to: "b" } } }).block).toBe(false);
});

test("does not gate a note whose filename merely ends in registry.md", () => {
  expect(evaluateGate({ tool_input: { file_path: `${HOME}/notes/petro-lab/data-registry.md`, content: "- a note" } },
    { dataHome: HOME, pending: null }).block).toBe(false);
});
