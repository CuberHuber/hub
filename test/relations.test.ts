import { test, expect } from "bun:test";
import { parseRelations, appendRelation, serializeEdge } from "../lib/relations";

const MD = `# Relations
http3-payments  --feeds-artifact-->  payments-fraud
`;

test("parseRelations reads a typed edge", () => {
  const es = parseRelations(MD);
  expect(es).toEqual([{ from: "http3-payments", type: "feeds-artifact", to: "payments-fraud" }]);
});

test("parseRelations ignores unknown types", () => {
  expect(parseRelations("a  --bogus-->  b").length).toBe(0);
});

test("appendRelation adds one edge", () => {
  const out = appendRelation(MD, { from: "agent-meetup", type: "spun-off-from", to: "agents-eval" });
  expect(parseRelations(out).length).toBe(2);
});

test("appendRelation throws on bad type", () => {
  expect(() => appendRelation(MD, { from: "a", type: "nope" as any, to: "b" })).toThrow();
});

test("serializeEdge format", () => {
  expect(serializeEdge({ from: "a", type: "depends-on", to: "b" })).toBe("a  --depends-on-->  b");
});
