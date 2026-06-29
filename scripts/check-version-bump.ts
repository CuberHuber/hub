import { needsBump } from "../lib/version-check";

const base = process.argv[2];
if (!base) { console.error("usage: check-version-bump <base-ref>"); process.exit(2); }

async function sh(cmd: string[]): Promise<string> {
  const p = Bun.spawn(cmd, { stdout: "pipe", stderr: "pipe" });
  const [out, err] = await Promise.all([
    new Response(p.stdout).text(),
    new Response(p.stderr).text(),
  ]);
  const code = await p.exited;
  if (code !== 0) {
    process.stderr.write(err);
    console.error(`git command failed (${cmd.join(" ")}): exit ${code}`);
    process.exit(2);
  }
  return out;
}

const range = `${base}...HEAD`;
const changed = (await sh(["git", "diff", "--name-only", range]))
  .split("\n").map((s) => s.trim()).filter(Boolean);

// "version changed" = the "version": line of plugin.json was added/removed in the diff
const diff = await sh(["git", "diff", range, "--", ".claude-plugin/plugin.json"]);
const versionChanged = /^[+-]\s*"version"\s*:/m.test(diff);

const res = needsBump(changed, versionChanged);
console.log(JSON.stringify(res));
if (!res.ok) { console.error(`version-bump check failed: ${res.reason}`); process.exit(1); }
process.exit(0);
