# Spike T1: icon rail and resizable side bar (live)

Run 2026-12-11, 16:06 to 16:10, against the running Herdr window, branch `feat/openbot-top5`, by the T1 worker of `docs/tasks/plan-openbot-rail.md`. The method is the same as `docs/research/views-spike.md`, with these files:
- Test layout: `docs/research/spike-rail-layout.json`, built from the repo's `setup/main-folders.json`. The live `main-folders` is the `~/src/dotfiles` copy, which still has the old `panel` tree, so it was not used as the base.
- Symlinks: the layout was linked as `~/.config/herdr-app/layouts/spike-rail.json`. A throwaway mod `spike-rail` was written in the scratchpad and linked as `~/.config/herdr-app/mods/spike-rail` (`herdr-app check`: passed).
- One driver script ran the switch, every test and the restore in a single shell, with an EXIT trap.
- Logs, `.state` copies and screenshots stay in the scratchpad (`/tmp/claude-1000/s/695186799078/scratchpad/t1rail/`), never in the repo.
- `herdr-app status` showed `errors: []` after every step.

Verdict side-stack: select
Verdict side-resize: handle
Verdict side-collapse: hide
Verdict side-state-kept: yes
Verdict rail-render: needs-live
Verdict side-width-fit: partial
Verdict main-keeps-side: yes
Verdict hidden-timers: run
Fit dg-spaces: ok
Fit dg-agents: ok
Fit dg-changes: clips at 220 px the mode chip row (Search is dropped) and the header's +/- line count (cut at the right edge); ok at 280 and 480
Fit dg-prs: ok
Fit dg-tasks: clips the filter chip row at 220 px (Prompts cut, Sets and Scheduled gone) and at 280 px (Sets cut); schedule chips truncate at 220
Fit dg-inbox: clips the filter chip row at 220 px (PRs cut, Tasks and Skills gone) and at 280 px (Tasks cut, Skills gone)
Tooltip: needs-live
Restored layout: main-folders

## How the window was measured

`herdr-app shot` frames are 1920x1032 and the window zoom is 1.1, so 1 layout px is 1.1 frame px. The rail's right edge is at frame x=48, which is 44 px at that scale. Side bar widths below come from the x of the vertical divider line, found by a column scan of each frame.

## Evidence per step

1. **Switch.** `layout.switch {"name":"spike-rail"}` returned `ok`, and status showed `layout: spike-rail`, `errors: []` (shot `00-switch.png`).
   - The scratch terminal `spike-rail-scratch` was started with `hc run --bg --no-parent --no-notify bash`.
   - Space, tab and focused pane did not change when it started.
2. **(a) side-stack = select.** `layout.select {stack: "sidebar-body", child}` returned `ok` for each of `spaces`, `changes`, `prs`, `tasks` and `inbox`, at 280, 220 and 480 px.
   - Every frame showed the chosen panel alone in the side bar (shots `a-<width>-<child>.png`, 15 frames).
   - `.state/spike-rail.json` recorded `sidebar-body.active`.
   - An unknown child returns `{"error": "no stack \"sidebar-body\" with a child \"nosuch\""}` and adds no status error.
   - The `hide-show` fallback was not needed and was not tried.
3. **(b) side-resize = handle.**
   - `layout.resize {id: "sidebar", px}` for 150, 300 and 600 returned `ok`. `.state` stored the raw value each time (`150.0`, `600.0`).
   - The frames show the clamp to the node's `min`/`max`: 150 drew a 220 px side bar (divider at x=291), 300 drew 300 px (x=379), 600 drew 480 px (x=577). The default 280 drew x=357.
   - A 1 px divider line is drawn at the side bar's right edge and between the rail and the side bar (shots `b-resize-*.png`, `a-280-spaces.png`).
   - Caveats for T2 and M2:
     - The drag itself was not driven, because there is no pointer tool and no synthetic input was sent into the person's window.
     - Herdr's `~/.config/herdr-app/AGENTS.md:302-306` says `resizable` (default true) belongs to a row or column and makes the boundaries between *its own children* draggable. The side bar's right edge is a boundary of `root`, which leaves `resizable` unset (true). So that edge is draggable because of `root`, not because of `sidebar.resizable`.
     - By the same rule, the boundary between `rail` and `sidebar` is draggable too. T2 should give `rail` `min: 44, max: 44` (or keep its size fixed some other way) so a drag cannot widen the rail. M2 checks both edges.
4. **(b) side-collapse = hide.**
   - `layout.hide {id: "sidebar"}` removed the side bar: the work column starts at the rail (shot `b-hidden.png`), and `.state` recorded `"hidden": true` while keeping `size.px`.
   - `layout.show` brought it back at the same width (600 → still drawn at 480, shot `b-shown.png`).
   - `resize-zero` was not needed and was not tried.
5. **(b) side-state-kept = yes.**
   - Setup: pick `prs`, width 333 and hidden, then `layout.switch` to `main-folders` and back to `spike-rail`.
   - The side bar came back hidden (shot `b-back-hidden.png`), and `.state` still held `sidebar: {size: {px: 333}, hidden: true}` and `sidebar-body: {active: "prs"}`.
   - `layout.show` then drew PRs at 333 px (divider at x=415, shot `b-back-shown.png`).
   - Not tested: an app restart. M2 covers it.
   - `.state` drops `size` when it equals the file's value: after a resize back to 280 the `sidebar` entry held only `hidden`. So dg-nav must fall back to the file's 280 when `size` is absent.
6. **(c) rail-render = needs-live.** The rendering part passed: the enlarged crops `rail-crop-tasks.png` and `rail-crop-dashboard.png` of shots `c-click-*.png` show all of the following.
   - The Herdr logo (`image("frame/welcome/herdr.png")`).
   - Six side icons from the shipped paths (`mods/workspace-chrome/layers.svg`, `files.svg`, `mods/dg-changes/changes.svg`, `mods/dg-prs/pull-request.svg`, `mods/dg-tasks/tasks.svg`, `mods/dg-inbox/inbox.svg`).
   - A 1 px separator.
   - Three page icons loaded as `svg("mods/spike-rail/icons/<id>.svg")`. This is the `mods/<mod>/icons/<id>.svg` form Decision 4 needs, and it renders.
   - Settings and Add machine at the bottom.
   - Icons tinted by `text_color`: the current one is in the foreground color, the rest muted.
   - The red count badge "2" on Inbox and the red dot on Usage.
   - The 2 px accent bar on the left edge of the current side icon, and on Dashboard while that page was shown.

   What was not tested: a pointer click on an icon inside the `window_drag` rail block. This step is part of `rail-render`, so the verdict is `needs-live`. The partial evidence:
   - The icons use `.on_mouse_down("left", stop_propagation)`, which Herdr documents (`AGENTS.md:316-318`) as the way a control inside a `window_drag` block opts out of the drag.
   - The same handler, run through the mod's command queue (`herdr-app do spike-rail.click:<id>`), produced the expected layout changes:
     - `tasks` selected `sidebar-body` → `tasks`.
     - A second `tasks` hid the side bar.
     - A third `tasks` showed it again.
     - `dashboard` selected `views` → `dashboard`.

   This proves the handler's layout ops, not that a click reaches the icon.

   One more result: the first `spike-rail.click:spaces` *hid* the side bar. The mod's cached side said `spaces`, while the layout pick was `inbox` (set earlier by `layout.select` from the CLI), so the handler took it for a click on the current side.
   - This is an artifact of the spike mod.
   - The lesson for T2: the click toggle must compare against `layout()`'s `sidebar-body.active` (and `views.active`), not a cached field.
7. **Tooltip = needs-live.** Each icon has `.tooltip("<Label> (Ctrl+Space <n>)")` and `herdr-app check` accepts it. A hover cannot be driven from the CLI.
8. **(d) side-width-fit = partial.** The panels were shot at 220, 280 and 480 px (the Fit lines above).
   - dg-spaces, dg-agents (in the `spaces` child) and dg-prs only ellipsize long names.
   - dg-changes, dg-tasks and dg-inbox lose chips at the right edge of their filter or mode rows.
   - dg-changes was still on "Loading changes..." in the 280 px frame. Its chip row (Files, Changes, History, Search) fits there; its rows were checked at 220 and 480.
9. **(e) main-keeps-side = yes.**
   - Setup: side bar on `tasks` at 300 px.
   - `layout.select {stack: "views", child: "dashboard"}`, then `usage`, `skills` and `terminals`: the side bar kept `tasks` and 300 px in every frame (divider at x=379, shots `e-*.png`). `.state` showed `sidebar-body: tasks`, `sidebar: 300` throughout.
   - `hc ls --json` listed the same 12 terminal addresses before, on the page and after.
   - `hc send spike-rail-scratch 'echo spike-$((6*7))'`, then `hc read` showed `spike-42`. Only the scratch terminal was typed into.
10. **(f) hidden-timers = run.**
    - Setup: the side bar on `spaces` and `views` on `terminals`. That hides every `herdr-tasks` spawner: the side `tasks` (dg-tasks) and `inbox` (dg-inbox), the `dashboard`/`usage` stand-ins (dg-tasks) and `skills` (dg-skills).
    - The `/proc` sampler (every 20 ms, `herdr-tasks` processes descending from the herdr-app pid) saw 4 in 70 s:
      - `herdr-tasks history --limit 300` three times. Only dg-tasks uses `--limit 300` (`dg-tasks/mods/dg-tasks/main.js:240`).
      - `herdr-tasks ls` once (dg-tasks or dg-inbox).
    - So dg-tasks timers ran while every dg-tasks instance was hidden. This run cannot attribute the hits to the `sidebar-body` instance rather than the `views` stand-ins.
    - `sidebar-body` is a stack, the same node type that `views-spike.md` showed keeps hidden timers. M5's badge check (Inbox badge with another panel selected) confirms it for the side bar.
    - Visible mods (dg-spaces, dg-agents, dg-tabs, dg-status-bar) do not spawn `herdr-tasks` from `main.js`.
11. **Restore.**
    - The EXIT trap ran `layout.switch {"name":"main-folders"}` (`ok`), removed both symlinks, and killed and removed the scratch terminal.
    - Afterwards `herdr-app status` showed `layout: main-folders`, `errors: []`, and the same space, tab and focused pane as before.
    - `hc ls` lists the same 11 terminals as before.
    - The sha256 of `~/.config/herdr-app/layouts/.state/main-folders.json` and of the spike layout file did not change, so Herdr did not write through the symlink.
    - The scratchpad mod folder was deleted after the links.

## Side effects left behind

- `~/.config/herdr-app/layouts/.state/spike-rail.json` (Herdr's click state for the test layout, outside the repo). It is harmless and can be deleted.

## Notes for T2 to T5

- The dg-tasks and dg-inbox chip rows clip at 280 px, the default width. They are left for M3 and a follow-up plan, per the stop rule.
- dg-changes at 220 px drops Search. T3's chip row should wrap; with `chipsForSide` it shows only two chips per side anyway.
- Under `side-collapse: hide`, `.state` keeps `size.px` while the node is hidden, so dg-nav needs no stored width.

## Chosen tree

`select`: one stack `sidebar-body` inside `sidebar`, switched with `layout.select`. Below is the exact JSON that worked, copied from `docs/research/spike-rail-layout.json`. It replaces root children 1 and 2 (`sidebar`, `work`) of `setup/main-folders.json`, and the `rail` block goes before them. Root keys and the floating entries are unchanged.

Stand-ins that T2 replaces:
- `rail`: mod `spike-rail` → `dg-nav`.
- `views` → `dashboard`: `dg-tasks` → `dg-dashboard`.
- `views` → `usage`: `dg-tasks` → `dg-usage`.

`resizable: true` on `sidebar` matches `side-resize: handle`. It is harmless, but see step 3: the edge drag comes from `root`.

`rail` block (root child 1):

```json
{
  "id": "rail",
  "type": "block",
  "size": {
    "px": 44
  },
  "window_drag": true,
  "content": {
    "mod": "spike-rail"
  }
}
```

`sidebar` column (root child 2):

```json
{
  "id": "sidebar",
  "type": "column",
  "size": {
    "px": 280
  },
  "min": 220,
  "max": 480,
  "background": "chrome",
  "resizable": true,
  "children": [
    {
      "id": "sidebar-body",
      "type": "stack",
      "active": "spaces",
      "children": [
        {
          "id": "spaces",
          "type": "column",
          "children": [
            {
              "id": "brand",
              "type": "block",
              "size": {
                "px": 46
              },
              "window_drag": true,
              "content": {
                "mod": "dg-workspace-chrome"
              }
            },
            {
              "id": "sidebar-lists",
              "type": "column",
              "children": [
                {
                  "id": "spaces",
                  "type": "block",
                  "size": {
                    "weight": 1
                  },
                  "min": 90,
                  "content": {
                    "mod": "dg-spaces"
                  }
                },
                {
                  "id": "agents",
                  "type": "block",
                  "size": {
                    "weight": 1
                  },
                  "min": 90,
                  "content": {
                    "mod": "dg-agents"
                  }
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
        }
      ]
    }
  ]
}
```

`work` column (root child 3):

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
                }
              ]
            }
          ]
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
