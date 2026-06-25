import { test, expect } from "bun:test";
import { slugify, uniqueSlug, serializeIdea, parseIdea, validateIdea } from "../lib/ideas";

test("slugify makes kebab-case and supports Cyrillic", () => {
  expect(slugify("Рассылка про QUIC!")).toBe("рассылка-про-quic");
  expect(slugify("  Hello,  World  ")).toBe("hello-world");
  expect(slugify("")).toBe("idea");
});

test("uniqueSlug appends a suffix on collision", () => {
  const taken = new Set(["x", "x-2"]);
  expect(uniqueSlug("x", (s) => taken.has(s))).toBe("x-3");
  expect(uniqueSlug("y", (s) => taken.has(s))).toBe("y");
});

test("serializeIdea / parseIdea round-trip", () => {
  const idea = { slug: "quic-newsletter", hypothesis: "QUIC newsletter could grow an audience", decision: "is it worth it", status: "incubating" as const, themes: ["#payments", "#http3"] };
  const back = parseIdea(serializeIdea(idea));
  expect(back.slug).toBe("quic-newsletter");
  expect(back.hypothesis).toBe(idea.hypothesis);
  expect(back.status).toBe("incubating");
  expect(back.themes).toEqual(["#payments", "#http3"]);
  expect(back.promotedTo).toBeUndefined();
});

test("parseIdea reads promoted_to", () => {
  const md = `---\nslug: s\nhypothesis: h\ndecision: d\nstatus: promoted\nthemes: #a\npromoted_to: my-proj\n---\n\n## Research log\n`;
  const idea = parseIdea(md);
  expect(idea.status).toBe("promoted");
  expect(idea.promotedTo).toBe("my-proj");
});

test("validateIdea flags bad status and non-# themes", () => {
  const errs = validateIdea({ slug: "s", hypothesis: "h", decision: "d", status: "wrong" as any, themes: ["payments"] });
  expect(errs.some((e) => e.includes("status"))).toBe(true);
  expect(errs.some((e) => e.includes("theme"))).toBe(true);
});

test("slugify strips a trailing hyphen left after truncation", () => {
  const s = slugify("a".repeat(59) + "-b");
  expect(s.endsWith("-")).toBe(false);
});

test("parseIdea leaves an empty/missing status empty so validateIdea catches it", () => {
  const md = `---\nslug: s\nhypothesis: h\ndecision: d\nstatus:\nthemes: #a\npromoted_to:\n---\n`;
  const idea = parseIdea(md);
  expect(validateIdea(idea).some((e) => e.includes("status"))).toBe(true);
});

test("validateIdea requires decision", () => {
  const errs = validateIdea({ slug: "s", hypothesis: "h", decision: "", status: "incubating", themes: [] });
  expect(errs.some((e) => e.includes("decision"))).toBe(true);
});
