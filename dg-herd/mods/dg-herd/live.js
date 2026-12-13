// Live data of the Chat list and the centre header, pure (tested with node:test): the last line of an agent's screen,
// the PR of a branch and the forge state of a machine. Moved from dg-dashboard (its live.js keeps the rest).
// list.js and header.js run the reads and draw the result.

const RULE = /^[─━═]{10,}$/;
const BAD_BRANCH = new Set(["main", "master", "HEAD", "(detached)"]);

// The last line of an agent's screen above its input box: with two or more rule lines the screen is cut at
// the second last (the rule above the input box); else the whole screen. Empty gives "".
export function lastLine(screen, max = 160) {
  const lines = String(screen ?? "").replace(/\r\n/g, "\n").split("\n");
  const rules = [];
  lines.forEach((l, i) => { if (RULE.test(l.trim())) rules.push(i); });
  const cut = rules.length >= 2 ? lines.slice(0, rules[rules.length - 2]) : lines;
  let last = "";
  for (let i = cut.length - 1; i >= 0; i--) {
    const t = cut[i].trim();
    if (t && !RULE.test(t)) { last = t; break; }
  }
  return last.length > max ? last.slice(0, max - 1) + "…" : last;
}

const under = (cwd, dir) => typeof dir === "string" && dir !== "" && typeof cwd === "string" && (cwd === dir || cwd.startsWith(dir.endsWith("/") ? dir : dir + "/"));

// The PR of a branch: same source branch and a local checkout that is the folder or a parent of it. Null otherwise.
export function prFor(prs, branch, cwd) {
  if (!branch || BAD_BRANCH.has(branch) || !Array.isArray(prs)) return null;
  return prs.find((p) => p?.sourceBranch === branch && under(cwd, p.localPath)) ?? null;
}

// The forge state when it belongs to `machine` ('' = local); null for no state or another machine's.
export const forgeOf = (state, machine) => (!state || (state.machine ?? "") !== (machine ?? "") ? null : state);
