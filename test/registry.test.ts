import { test, expect } from "bun:test";
import { parseRegistry, serializeRow, validateProject, appendProject } from "../lib/registry";

const MD = `# Registry
| id | path | kind | status | scope | themes | artifact |
|----|------|------|--------|-------|--------|----------|
| http3-payments | researches/http3-payments | research | active | QUIC in acquiring | #payments #http3 | article |
`;

test("parseRegistry reads a row", () => {
  const ps = parseRegistry(MD);
  expect(ps.length).toBe(1);
  expect(ps[0].id).toBe("http3-payments");
  expect(ps[0].path).toBe("researches/http3-payments");
  expect(ps[0].kind).toBe("research");
  expect(ps[0].themes).toEqual(["#payments", "#http3"]);
});

test("serializeRow round-trips", () => {
  const ps = parseRegistry(MD);
  const back = parseRegistry(`| id |\n|--|\n${serializeRow(ps[0])}`);
  expect(back[0]).toEqual(ps[0]);
});

test("validateProject rejects bad kind/status", () => {
  const errs = validateProject({ id: "x", path: "p", kind: "wrong" as any, status: "nope" as any, scope: "", themes: [], artifact: "—" });
  expect(errs.length).toBe(2);
});

test("appendProject adds exactly one row", () => {
  const p = { id: "agent-meetup", path: "agents/agent-meetup", kind: "deal" as const, status: "idea" as const, scope: "talk", themes: ["#agents"], artifact: "talk" };
  const out = appendProject(MD, p);
  expect(parseRegistry(out).length).toBe(2);
});

test("parseRegistry skips the separator row and keeps data containing dashes", () => {
  const md = `| id | path | kind | status | scope | themes | artifact |
|----|------|------|--------|-------|--------|----------|
| a---b | researches/x | research | active | s | #t | pre---release |`;
  const ps = parseRegistry(md);
  expect(ps.length).toBe(1);
  expect(ps[0].id).toBe("a---b");
  expect(ps[0].artifact).toBe("pre---release");
});

test("validateProject rejects a theme missing the # prefix", () => {
  const errs = validateProject({ id: "x", path: "p", kind: "project", status: "idea", scope: "s", themes: ["payments"], artifact: "—" });
  expect(errs.some((e) => e.includes("theme"))).toBe(true);
});

test("validateProject rejects a cell containing a pipe", () => {
  const errs = validateProject({ id: "x", path: "p", kind: "project", status: "idea", scope: "has | pipe", themes: [], artifact: "—" });
  expect(errs.some((e) => e.includes("scope"))).toBe(true);
});
