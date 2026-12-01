// Pure helpers for the diff source of a dg-file-view slot: git diff args, the spec used to count a
// file's lines, and the slot key. No herdr imports (testable with node/bun).
// A commit slot (`stage: "commit"`, `commit: {sha, from, title}`) shows one file of one commit.

const isCommit = (slot) => slot?.stage === "commit" && !!slot.commit;

export function diffArgs(slot, rel, { whole = false, hasHead = false } = {}) {
  const base = ["--literal-pathspecs", "diff", "--full-index", "--src-prefix=a/", "--dst-prefix=b/", "--no-renames", ...(whole ? ["-U100000"] : [])];
  const tail = ["--no-ext-diff", "--no-textconv", "--no-color"];
  if (isCommit(slot)) return [...base, ...tail, slot.commit.from, slot.commit.sha, "--", rel];
  const rev = slot?.stage === "staged" ? ["--cached"] : slot?.stage === "changes" ? [] : hasHead ? ["HEAD"] : [];
  return [...base, ...rev, ...tail, "--", rel];
}

// Spec for `git cat-file blob <spec>` that yields the new file: ":rel" (index), "<sha>:rel" (commit),
// null for the worktree (read the file itself).
export function countSpec(slot, rel) {
  if (isCommit(slot)) return `${slot.commit.sha}:${rel}`;
  if (slot?.stage === "staged") return `:${rel}`;
  return null;
}

export function slotKey(slot) {
  const k = `${slot.kind}:${slot.root}:${slot.path}:${slot.on ?? ""}:${slot.stage ?? ""}`;
  return slot.commit ? `${k}:${slot.commit.sha}` : k;
}
