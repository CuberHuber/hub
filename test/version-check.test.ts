import { test, expect } from "bun:test";
import { needsBump } from "../lib/version-check";

test("fails when code changed but version did not", () => {
  expect(needsBump(["lib/route.ts", "README.md"], false).ok).toBe(false);
});

test("passes when code changed and version bumped", () => {
  expect(needsBump(["bin/hub.ts"], true).ok).toBe(true);
});

test("passes when only docs/config changed (no bump needed)", () => {
  expect(needsBump(["README.md", "docs/x.md", ".gitignore"], false).ok).toBe(true);
});

test("detects code under hooks/ and skills/", () => {
  expect(needsBump(["hooks/creation-gate.ts"], false).ok).toBe(false);
  expect(needsBump(["skills/inbox/SKILL.md"], false).ok).toBe(false);
});
