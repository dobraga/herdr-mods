# Lessons

Rules distilled from bugs and corrections. Each one names the rule and the reason it exists.

## Task specs a mod owns

- A task spec a mod owns must pass the runner's rules: run it once (`herdr-tasks run <id> --wait`) before calling it done.
  - Why: `dg-skills.consolidate` failed in 0 s because the runner refuses claude read-only outside a worktree (`exec.ts`), and nothing checked the spec before it shipped.
