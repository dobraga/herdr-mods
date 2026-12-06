# Lessons

Rules distilled from bugs and corrections. Each one names the rule and the reason it exists.

## Task specs a mod owns

- A task spec a mod owns must pass the runner's rules: run it once (`herdr-tasks run <id> --wait`) before calling it done.
  - Why: `dg-skills.consolidate` failed in 0 s because the runner refuses claude read-only outside a worktree (`exec.ts`), and nothing checked the spec before it shipped.

- **Mod overlays and peeks (dg-agents):** `openOverlay` props must be flat (nested objects are dropped); open your own mod name, not the shipped one (`agents` draws the stock list); `terminal.peek` takes an address, not a name (get it from `hc run --json`); a helper terminal that exits at once (done agent, `--rm`) closes the peek, so keep viewers alive a while after the work ends.

- **dg-settings click handlers take `(_e, cx)`:** `toggle(t, id, on, onClick)` passes the handler straight to `.on_click`, so its first argument is the event; a `(cx) =>` handler gets the event as `cx` and `cx.notify()` throws.
  - Why: the Sessions toggle did nothing after a restart; `herdr-app check` only loads the mod, it never clicks, so only a live click (or copying a sibling toggle's signature) catches it.
