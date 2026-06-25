import { test, expect } from "bun:test";

async function run(args: string[], cwd = `${process.env.HOME}/Developer/hub`) {
  const proc = Bun.spawn(["bun", "run", "bin/hub.ts", ...args], { cwd, stdout: "pipe" });
  const out = await new Response(proc.stdout).text();
  await proc.exited;
  return JSON.parse(out);
}

test("route command resolves @path against registry.md", async () => {
  const r = await run(["route", "note text @researches/http3-payments #payments"]);
  expect(r.capture.themes).toEqual(["#payments"]);
  expect(r).toHaveProperty("route");
});

test("validate-registry returns ok shape", async () => {
  const r = await run(["validate-registry"]);
  expect(r).toHaveProperty("ok");
  expect(Array.isArray(r.errors)).toBe(true);
});
