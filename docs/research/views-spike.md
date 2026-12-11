# Spike T1: main-area view swap (live)

Run 2026-12-11 against the running Herdr window, branch `feat/openbot-top5`. Test layout: `docs/research/spike-views-layout.json` (the views tree of Decision 2), symlinked as `~/.config/herdr-app/layouts/spike-views.json` for the test and removed after it. Every command and status line was logged; screenshots live only in the scratchpad (`/tmp/claude-1000/s/695186799078/scratchpad/t1/`), never in the repo.

Verdict main-area-swap: stack
Verdict second-changes-instance: yes
Verdict hidden-view-timers: run
Verdict mod-command-arg: yes
Verdict block-resize: yes
Restored layout: main-folders

## Evidence per step

1. **Switch.** `herdr-app do layout.switch {"name":"spike-views"}` returned `ok`; `herdr-app status` showed `layout: spike-views` and `errors: []`. `herdr-app status` showed `errors: []` after every later step too.
2. **main-area-swap = stack.** `layout.select {stack: "views", child: "prs"}` showed dg-prs at full width of the work column, with the status bar still below it (shot `02-prs.png`). `layout.select` back to `terminals` brought back the dg-tabs bar and the terminal pane (shot `03-terminals.png`). `hc ls --json` addresses were identical before the switch, on `prs` and on `terminals` (12 terminals, including the scratch one). Typing: `hc send spike-scratch 'echo spike-$((6*7))'` into a scratch bash terminal I started, then `hc read` contained `spike-42`. The focused terminal of the person was not typed into. The `hide-main` fallback (step 4) was not needed and was not tried.
3. **second-changes-instance = yes.** With the `changes` view shown, dg-changes rendered at full width (shot `04-changes-view.png`). Back on `terminals`, `layout.show {id: "side"}` showed the second dg-changes (`props: {side: true}`) as a 368 px column beside the terminal pane (shot `05-side-shown.png`); `layout.hide {id: "side"}` removed it. No status errors. Both instances were caught still on their "Loading..." line 1.5 s after being shown, so the shots prove that they mount and render, not that both finish a git scan. Showing `side` resizes the terminal pane, so programs in it reflow; shot `08-search.png`, taken after `side` was hidden, still shows the narrower reflow.
4. **hidden-view-timers = run.** Method: sample `/proc` every 20 ms for `herdr-tasks` processes that descend from the herdr-app pid (the mods that spawn it are dg-tasks every 30 s, dg-inbox every 30 s and dg-skills; in this tree all of them sit in views other than `terminals`). Positive control on `main-folders` before the switch: 1 hit (`herdr-tasks ls`) in 35 s. On `spike-views` with `tasks` shown: 0 hits in 35 s. Then `terminals` shown, so every dg-tasks, dg-inbox and dg-skills instance was hidden: 1 hit (`herdr-tasks ls`) in 65 s. A hidden view's mod therefore keeps its `cx.timer.every` timers running. `rg -L -l herdr-tasks ~/.config/herdr-app/mods` (installed and shipped mods) matches only dg-tasks, dg-inbox, dg-skills, dg-settings (an overlay, closed during the test) and the `machine-io.js` helpers, so no mod visible on the Terminals view could have spawned that process. The sampler can miss short processes, so the counts are lower bounds; a hit is proof, a zero is not.
5. **mod-command-arg = yes.** `herdr-app do dg-status-bar.open-pr:spike-t1` returned `ok`, and `forge.focusPrKey` in `~/.config/herdr-app/shared.json` changed from a real PR key to `{"key":"spike-t1",...}`: the `:arg` reaches the mod's `nextCommand()`. Its `layout.select panel-body` / `layout.show panel` calls name nodes this tree lacks; they added no status error (no shot was taken after this step).
6. **dg-tabs.search** returned `ok`, no status error, and no visible change (shot `08-search.png`): it targets `panel-body`, which this tree lacks. T5 has to repoint it to `dg-nav.view:changes`. The panel buttons in the dg-tabs bar (Explorer, PRs, Skills, Tasks, Inbox) are no-ops in this tree for the same reason.
7. **block-resize = yes.** `layout.resize {id: "nav", px: 120}` returned `ok`; `~/.config/herdr-app/layouts/.state/spike-views.json` then held `nodes.nav.size.px = 120` (shot `09-nav-120.png`).
8. **Restore.** An EXIT trap ran `layout.switch {"name":"main-folders"}` (ok), removed the symlink, and killed and removed the scratch terminal. Afterwards `herdr-app status` showed `layout: main-folders`, `errors: []`, and the same space, tab and focused pane as before the test. The `.state/main-folders.json` click state was the same as before the test. The repo layout file's sha256 did not change during the test, so Herdr did not write through the symlink.

## Side effects left behind

- `~/.config/herdr-app/layouts/.state/spike-views.json` (Herdr's click state for the test layout, outside the repo). It is harmless and can be deleted.
- `forge.focusPrKey` in shared state now holds the dummy key `spike-t1` (it held a real PR key). The next PR focus from the status bar or the Inbox overwrites it.

## Notes for T4 and T5

- The stack hides the dg-tabs bar on every non-terminal view. That bar carries `window_drag` (the layout has `titlebar: "none"`), so on those views the window can be dragged only from `brand`. T4 should consider `window_drag` on the nav block or on the views' top.
- `nav`, `dashboard` and `usage` use stand-in mods in this spike: `nav` = `dg-workspace-chrome` with `props: {footer: true}`, `dashboard` and `usage` = `dg-tasks`. T4 swaps in `dg-nav`, `dg-dashboard` and `dg-usage`.
- Hidden views keep polling (the Risks entry under `hidden-view-timers`): T4 must gate the new mods' timers on `shared("nav.view")`.
- Herdr stores a stack pick that differs from the file's `active` in `.state` and keeps it across restarts (the baseline `.state/main-folders.json` held `"panel-body": {"active": "tasks"}`). In this run the last pick was `terminals`, the file default, so `views` did not appear there. dg-nav should read its starting view from `layout()` instead of assuming `terminals`.

## Chosen tree

`stack`. Below is the exact JSON that worked, copied from `docs/research/spike-views-layout.json`. It replaces the old `work` column (root child 2), and the `nav` block is inserted in `sidebar` between `brand` and `sidebar-lists`. The rest of the file is `setup/main-folders.json` unchanged.

`work` column:

```json
{
  "id": "work",
  "type": "column",
  "resizable": false,
  "children": [
    {
      "id": "views",
      "type": "stack",
      "active": "terminals",
      "size": {
        "weight": 1
      },
      "children": [
        {
          "id": "terminals",
          "type": "column",
          "children": [
            {
              "id": "tabs",
              "type": "block",
              "size": {
                "px": 42
              },
              "window_drag": true,
              "content": {
                "mod": "dg-tabs"
              }
            },
            {
              "id": "work-body",
              "type": "row",
              "padding": 8,
              "gap": 8,
              "children": [
                {
                  "id": "main",
                  "type": "block",
                  "content": {
                    "tab": "active",
                    "pane": {
                      "gap": 8,
                      "radius": 10,
                      "background": "background",
                      "lone": true,
                      "border": {
                        "width": 1,
                        "color": "border"
                      },
                      "focus": {
                        "width": 1,
                        "color": "accent"
                      },
                      "header": {
                        "content": {
                          "mod": "pane"
                        },
                        "height": 30,
                        "position": "top",
                        "reveal": "always"
                      }
                    }
                  }
                },
                {
                  "id": "side",
                  "type": "column",
                  "hidden": true,
                  "size": {
                    "px": 368
                  },
                  "min": 280,
                  "max": 900,
                  "children": [
                    {
                      "id": "side-changes",
                      "type": "block",
                      "content": {
                        "mod": "dg-changes",
                        "props": {
                          "side": true
                        }
                      }
                    }
                  ]
                }
              ]
            }
          ]
        },
        {
          "id": "changes",
          "type": "block",
          "content": {
            "mod": "dg-changes"
          }
        },
        {
          "id": "prs",
          "type": "block",
          "content": {
            "mod": "dg-prs"
          }
        },
        {
          "id": "tasks",
          "type": "block",
          "content": {
            "mod": "dg-tasks"
          }
        },
        {
          "id": "inbox",
          "type": "block",
          "content": {
            "mod": "dg-inbox"
          }
        },
        {
          "id": "dashboard",
          "type": "block",
          "content": {
            "mod": "dg-tasks"
          }
        },
        {
          "id": "usage",
          "type": "block",
          "content": {
            "mod": "dg-tasks"
          }
        },
        {
          "id": "skills",
          "type": "block",
          "content": {
            "mod": "dg-skills"
          }
        }
      ]
    },
    {
      "id": "status",
      "type": "block",
      "size": {
        "px": 28
      },
      "content": {
        "mod": "dg-status-bar"
      }
    }
  ]
}
```

`nav` block (sidebar child 2):

```json
{
  "id": "nav",
  "type": "block",
  "size": {
    "px": 160
  },
  "content": {
    "mod": "dg-workspace-chrome",
    "props": {
      "footer": true
    }
  }
}
```
