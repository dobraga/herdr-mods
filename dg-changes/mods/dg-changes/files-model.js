// Pure helpers for the Files tab (no herdr imports, like history.js).
// Ported from dg-files, itself a modified copy of Herdr's `files` mod (Apache-2.0).

export const MODES = ["files", "changes", "history", "search"];

export function parseMode(v) {
  return MODES.includes(v) ? v : "files";
}

// Decides whether a dg-changes.ask record ({mode, at}) applies now. Returns `ask` or null. Only a mode in MODES counts,
// `at` must be newer than `lastAt` (already applied) and under 5 s old, so a stale value kept in shared.json never flips the mode.
export function takeAsk(ask, { lastAt = 0, now = Date.now() } = {}) {
  if (!ask || typeof ask !== "object" || !MODES.includes(ask.mode)) return null;
  if (typeof ask.at !== "number" || !(ask.at > lastAt) || now - ask.at >= 5000) return null;
  return ask;
}

// Parses `git status --porcelain=v1 -z` output into {"<top>/<relPath>": "A"|"M"|"D"|"U"}, at most `limit` entries.
export function marksFrom(stdout, top, limit) {
  const marks = {};
  for (const entry of String(stdout ?? "").split("\0").filter(Boolean).slice(0, limit)) {
    const xy = entry.slice(0, 2);
    marks[`${top}/${entry.slice(3)}`] = xy === "??" ? "A" : xy === "AA" || xy === "DD" || xy.includes("U") ? "U" : xy.includes("A") ? "A" : xy.includes("D") ? "D" : "M";
  }
  return marks;
}

// Folders first, then by name. Returns a new array.
export function sortEntries(entries) {
  return [...entries].sort((a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name));
}

// Accordion: opening `path` closes every open folder that is not on its path (or inside it).
export function accordionClose(folders, path) {
  const out = [];
  for (const folder of folders) {
    if (folder === path || path.startsWith(folder + "/") || folder.startsWith(path + "/")) continue;
    out.push(folder);
  }
  return out;
}

// Joins a root and a relative path with the root's separator ("\\" only for a Windows-style root).
export function joinPath(root, rel) {
  if (!root) return rel;
  const sep = root.includes("\\") && !root.includes("/") ? "\\" : "/";
  return `${root.replace(/[\\/]+$/, "")}${sep}${rel}`;
}

// Decides whether a files-tabs.reveal record applies to this tree. Returns {dir, seq} (dir relative to `root`) or null.
export function revealTarget(rev, { spaceId, root, lastSeq = 0, since = 0 }) {
  if (!rev || !rev.dir || !root) return null;
  if (rev.seq <= lastSeq || rev.seq <= since) return null;
  if (rev.spaceId !== spaceId) return null;
  let dir = rev.dir;
  if (rev.root && rev.root !== root) {
    const full = joinPath(rev.root, rev.dir);
    if (full.startsWith(root + "/")) dir = full.slice(root.length + 1);
    else return null;
  }
  return { dir, seq: rev.seq };
}

// The repo whose root is the longest path prefix of cwd (path-boundary aware), or null.
export function repoFor(repos, cwd) {
  if (!cwd) return null;
  let best = null;
  for (const r of repos ?? []) {
    const root = r?.root?.replace(/[\\/]+$/, "");
    if (!root) continue;
    if (cwd === root || cwd.startsWith(root + "/") || cwd.startsWith(root + "\\")) {
      if (!best || root.length > best.root.replace(/[\\/]+$/, "").length) best = r;
    }
  }
  return best;
}

// Base name of a folder path ("" when missing).
export function folderName(path) {
  if (!path) return "";
  return String(path).replace(/[\\/]+$/, "").split(/[\\/]/).pop() ?? "";
}

// The rail's side-bar panel picks the mode: files keeps files/search, changes keeps changes/history, anything else (no dg-nav) leaves it.
export function modeForSide(side, mode) {
  if (side === "files") return mode === "files" || mode === "search" ? mode : "files";
  if (side === "changes") return mode === "changes" || mode === "history" ? mode : "changes";
  return mode;
}

// The mode chips shown for a side-bar panel; every chip when there is no side (no dg-nav).
export function chipsForSide(side) {
  if (side === "files") return ["files", "search"];
  if (side === "changes") return ["changes", "history"];
  return MODES.slice();
}
