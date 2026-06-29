const CODE_RE = /^(lib|bin|hooks|skills)\//;

export function needsBump(
  changedPaths: string[],
  versionChanged: boolean,
): { ok: boolean; reason: string } {
  const codeChanged = changedPaths.some((p) => CODE_RE.test(p));
  if (codeChanged && !versionChanged) {
    return {
      ok: false,
      reason: "code under lib/|bin/|hooks/|skills/ changed but .claude-plugin/plugin.json version was not bumped",
    };
  }
  return { ok: true, reason: codeChanged ? "code changed and version bumped" : "no code change requiring a bump" };
}
