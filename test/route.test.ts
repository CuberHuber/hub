import { test, expect } from "bun:test";
import { parseCapture, resolveRoute } from "../lib/route";
import type { Project } from "../lib/registry";

const PROJECTS: Project[] = [
  { id: "petro-lab", path: "petro-lab", kind: "project", status: "active", scope: "", themes: [], artifact: "—" },
  { id: "http3-payments", path: "researches/http3-payments", kind: "research", status: "active", scope: "", themes: [], artifact: "article" },
];

test("parseCapture extracts @path, #themes, text", () => {
  const c = parseCapture("check QUIC 0-RTT @researches/http3-payments #payments #http3");
  expect(c.atPath).toBe("researches/http3-payments");
  expect(c.themes).toEqual(["#payments", "#http3"]);
  expect(c.text).toBe("check QUIC 0-RTT");
});

test("resolveRoute → component file", () => {
  const r = resolveRoute("@petro-lab/kern-neuro", PROJECTS);
  expect(r).toEqual({ projectId: "petro-lab", component: "kern-neuro", notesFile: "notes/petro-lab/kern-neuro.md" });
});

test("resolveRoute → project-level file", () => {
  const r = resolveRoute("@petro-lab", PROJECTS);
  expect(r).toEqual({ projectId: "petro-lab", component: undefined, notesFile: "notes/petro-lab/_project.md" });
});

test("resolveRoute longest-prefix wins for nested project path", () => {
  const r = resolveRoute("researches/http3-payments/experiments/quic", PROJECTS);
  expect(r?.projectId).toBe("http3-payments");
  expect(r?.notesFile).toBe("notes/http3-payments/experiments__quic.md");
});

test("resolveRoute returns null for unknown path", () => {
  expect(resolveRoute("@nonexistent", PROJECTS)).toBeNull();
});
