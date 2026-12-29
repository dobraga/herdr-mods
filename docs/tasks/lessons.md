# Lessons

Rules distilled from bugs and corrections. Each one names the rule and the reason it exists.

## Task specs a mod owns

- A task spec a mod owns must pass the runner's rules: run it once (`herdr-tasks run <id> --wait`) before calling it done.
  - Why: `dg-skills.consolidate` failed in 0 s because the runner refuses claude read-only outside a worktree (`exec.ts`), and nothing checked the spec before it shipped.

- **Mod overlays and peeks (dg-agents):** `openOverlay` props must be flat (nested objects are dropped); open your own mod name, not the shipped one (`agents` draws the stock list); `terminal.peek` takes an address, not a name (get it from `hc run --json`); a helper terminal that exits at once (done agent, `--rm`) closes the peek, so keep viewers alive a while after the work ends.

- **dg-settings click handlers take `(_e, cx)`:** `toggle(t, id, on, onClick)` passes the handler straight to `.on_click`, so its first argument is the event; a `(cx) =>` handler gets the event as `cx` and `cx.notify()` throws.
  - Why: the Sessions toggle did nothing after a restart; `herdr-app check` only loads the mod, it never clicks, so only a live click (or copying a sibling toggle's signature) catches it.

## Working method

- To check that a test fails without a fix, commit the fix first (or copy the file) and mutate a scratch copy; never `git checkout <file>` or `git stash` to undo a mutation while the real change is uncommitted.
  - Why: a `git checkout` of the scanner "to restore it" threw away the uncommitted fix itself, and it had to be rewritten.

- A file copied byte for byte into several mods (usage-scan.py, look.js, machine-io.js, exec-limit.js) has an identity test in the copy's mod: after editing the source, run the tests of every mod, not only the one edited.
  - Why: an edit of `dg-usage/usage-scan.py` broke `dg-skills`' identity test, and was only found a few commits later.

- A `{{steps.<id>.<field>}}` template written in a plan must use a field that step kind really has (a command step has `stdout`, no `response`): check the field list in `workflows.js` before writing it.
  - Why: the always-on presets were planned with `{{steps.lookup.response}}` on a command step, which `validateWorkflow` rejects.

- When code rebuilds a step or record from a list of copied fields (`resolveSteps` in `tools/tasks/src/exec.ts`), adding a step field means adding it there too, with a test through a saved-task step.
  - Why: `branch` was not copied, so a saved-task step inside a condition branch ran whichever way the condition answered.
