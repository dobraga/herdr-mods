// The Git chip row (Changes · History · PRs) shared by dg-changes and dg-prs; dg-prs keeps a byte copy of this file, like look.js.
// `changes` = the changed file count, `prs` = prs.count.attention (the red pill on the PRs chip); a count of 0 draws nothing.
export function gitChipOptions({ changes = 0, prs = 0 } = {}) {
  return [
    { value: "changes", label: "Changes", id: "git-chip-changes", count: changes },
    { value: "history", label: "History", id: "git-chip-history" },
    { value: "prs", label: "PRs", id: "git-chip-prs", badge: prs },
  ];
}
