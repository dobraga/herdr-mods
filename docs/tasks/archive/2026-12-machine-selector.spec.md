# Spec: a machine dropdown above the profile chips, everything follows it

Plan: [plan-machine-selector.md](plan-machine-selector.md)

Terms: machine = a computer added with `hc machine add` and reached over ssh (`hc machine ls --json` lists the added ones, never this computer); this computer = the local machine, `null` in herdr APIs and `""` as a key of shared `space-folders`; `hc` = Herdr's core CLI; chips = the profile chip row of `dg-spaces` (Personal, Work, ...); folders file = `~/.config/herdr-space-folders.json`, one per machine; follow-focus = dg-spaces switching the active profile (and now machine) when focus lands on another one's space; rail = the sidebar under 160px wide; `herdr-app check` = loads a mod once headless and fails on errors; `shared()`/`setShared()` = Herdr's cross-mod shared state; `on` = the `exec`/`readTextFile` option that runs on a machine (`null` = this computer); `forge-helper.py` = dg-prs' script that stores GitHub/Bitbucket accounts per profile id and syncs PRs into `forge.state`; `herdr-tasks` = the local scheduler service of dg-tasks (`tools/tasks`); `dg-*` = the mod folders of that name at the repo root; `space-folders` and `space-folders.*` = the shared keys dg-spaces publishes; `forge.*` = shared keys of dg-prs; `sys.stats`, `usage.data` = shared keys dg-status-bar writes; `agy` = the CLI whose quota dg-status-bar shows in the usage pill (`fetchAgyUsage`, cache `~/.cache/agy-statusline/quota.json`); it is run with `{ on }` like any other command; `plan-orca-top5`, `plan-session-restore` = other plans in `docs/tasks/`.

## Context

Request (Portuguese, from the person): "o seletor de qual maquinas estamos logado pode ser um dropdown acima do personal|work e cada maquina vai ter seu proprio personal e work, seu proprio agents, etc". Added requirement, round 1: the dropdown shows only when more than one machine is configured; with 0 or 1 the UI stays as today; name the detection method and a check. Round 2 (answers "etc."): when a machine is chosen, everything follows it: Explorer/Files (the person thinks it already works: verify), PRs (does not work today; keyed by machine + space), Skills, Tasks, Inbox and the status bar. In the status bar only the media player stays on this computer.

Reading of "more than one machine" [ACK, Open question 1]: this computer counts as a machine. `hc machine ls` never lists it, so the count is 1 + added machines, and one added remote already shows the dropdown. With nothing added there is one machine and no dropdown.

Today (HEAD `97038e1`, read 2026-12-05/06):
- dg-spaces machines: `refreshMachines()` (`dg-spaces/mods/dg-spaces/main.js:487-492`) runs `hc machine ls --json`, keeps `!m.temporary`, every 15s (389-390); entries have `name`, `state`. `grouped(t, collapsed, seen = [])` (1111-1130, one caller at 1549) builds `remote` (1114) and draws `machineSection()` headers (1069-1096) folded through `this.folded` / local storage `machines.folded` (380-384, 1072-1077). `this.folded` has one more reader at 475 (fallback git checks skip a folded machine's places; key = `JSON.stringify([machine, cwd])`). `machineFolder()` (173-175) lets a local folder collect a whole machine as `guests` (`foldered` 796, 842). `indent(folder, nested)` (82) gets `nested` at 875, 1089, 1242 (twice), 1337, 1369 (twice). `nested` is destructured at 796, 868, 1201, 1359, read at 1285 (`groups[0]?.r.nested`), and set on rows at 828. The `nested` helper at 1032-1040 is a different thing (worktree nesting) and stays. On 2026-12-05, `hc machine ls --json` printed `{"machines":[]}` on the author's computer.
- herdr typings: `machines(): { name: string | null; layout }[]` (`gpui-kit.d.ts:22518`); `SpaceInfo.machine: string | null` (22505-22506); `AgentInfo` has `address`, `space`, `space_name` and no machine (22541-22545). Remote ids: space `<machine>/<localId>` (`localId`, main.js:77), agent address `vps/t7` (`dg-agents/mods/dg-agents/main.js:370`).
- dg-spaces profiles: `DEFAULT_PROFILES` (56-59), `key()` (60), `folders()` (62-71), `getProfiles()` reads `folders(null)` only (72), `activeProfile()` (73-76). `readFolders`/`saveFolders` already carry a remote's `profiles` (85-96, 177-187). Profile ops: 688-761. Chips: 1514-1600. More chip lists at 952 and 1015. Profile restore: 348-351. Follow-focus: 1476-1495, only on a focus change.
- dg-spaces git info: `this.git[where()]` holds `{ name, branch, ahead, behind, repo, linked, repoSlug }` (361, 538, 1143). PR chip lookup: `forge.state.byBranch[`${g.repoSlug}::${g.branch}`]` (1143). `publishTabGroups(rows)` (1099-1106) is the publish-on-change pattern.
- Active-space followers (no change needed, verified by explorers): `location()` in `dg-changes/mods/dg-changes/main.js:70-77`, `dg-files/mods/dg-files/main.js:59-67` and `dg-skills/mods/dg-skills/main.js:12-21` take `on = space?.machine ?? null` from the active space and pass it to `exec` (`dg-changes/.../main.js:485`, `files-tree.js:34`, `dg-files/.../main.js:35,151`, `dg-skills/.../main.js:26,335`). dg-file-view reads with the `on` stored on each slot (`dg-file-view/mods/dg-file-view/main.js:1156,1255,1439`). dg-skills skips its local-only maintenance on a remote (`dg-skills/.../main.js:141,657`). Answer for the person: Files and Changes already follow; they follow the active space, which picking a machine selects.
- dg-prs: `profileList()` reads `space-folders[""].profiles` (`dg-prs/mods/dg-prs/main.js:39-42`); `activeSpaceProfile()` (44-47); session repos follow the active space with `on` (91-97, 110-113); list filtered by `p.profileId` (240); active-branch PRs via `byBranch` (249-251). `findSpaceForPr(pr)` (`detail-view.js:50-64`) skips every remote space (`if (s.machine) continue;`, 55) and matches by `pr.localPath`, a path on this computer. The worktree flow is local (`detail-view.js:90-117`, `!s.machine` at 102). Buttons: "Go to Space" when `matchingSpace` (280-283), "Worktree" when `!matchingSpace && pr.localPath` (285-288). `forge-helper.py` builds `byBranch` keys `<provider>:<owner>/<repo>::<branch>` (1922), scans only this computer's folders (921-960). PR key slug: `${p.provider}:${repo.toLowerCase()}` (main.js:252), the same form as `repoSlug`.
- dg-inbox: sources are asks, agents, `forge.notifs` and `herdr-tasks` runs (`items.js:2, 87-114`). `profileOf(space, sf)` reads `sf[""]` only (`items.js:56-64`), so remote agents get no profile. `profilesOfFolder` uses local spaces (72-76). Filter `inProfile` (123), `rank` (126-131). `items()` and `activeProfile()` in `main.js:428-437`. Ask toasts at `main.js:277`. dg-inbox never reads the address prefix.
- dg-tasks: `location()` (`dg-tasks/mods/dg-tasks/main.js:91-101`) returns `{ cwd, space }` with no machine. `syncContext()` (178-188) caches by `cwd`. `load()` (210-250) runs `git rev-parse` and `DETECT_SCRIPT` locally (219-220) and reads `herdr-tasks ls/history` (233). `model()` (285-295) lists saved tasks for the folder, `@<profile>` and `@*`. Sections PINNED/TASKS/SCRIPTS (750-760), HISTORY (873). `profileName` reads `space-folders[""].profiles` (1010-1011). `herdr-tasks` is a local login service (`tools/tasks/src/service.ts:1`). A remote active space is treated as local today.
- dg-status-bar: `exec`, `readTextFile` imported (`dg-status-bar/mods/dg-status-bar/main.js:14-15`). Usage: `readKeychainCredentials` (85-94), `fetchClaudeUsage` reads `${home()}/.claude/.credentials.json` then fetches `CLAUDE_USAGE_URL` (96-110), agy cache `${home()}/.cache/agy-statusline/quota.json` (142), `fetchAgyUsage` runs `agy` (172-180). `refresh()` writes `usage.data` (325-345), every 180s (279). `pollSys` builds `env = { mac, exec, readTextFile, herdr, segments }` (522) for `readStats`/`readDetail` and writes `sys.stats` (515-530). Agents count `agents()` (776). Branch/PR/computer label follow the active space (734-748, 797). Media is local: `readPlayers(exec)` via `busctl` (372, `media.js:122-123`).
- Readers of `space-folders.profile` outside dg-spaces: `dg-tabs/mods/dg-tabs/main.js:397`, `dg-status-bar/.../main.js:748`, plus the dg-prs, dg-inbox and dg-tasks sites above.
- Tests: tests import pure modules only, never `main.js` (`herdr` is not importable under bun; `dg-spaces/tests/test_herdr_tab_groups.test.js:2`). At HEAD on 2026-12-06: `herdr-app check` passed for dg-spaces, dg-agents, dg-prs, dg-inbox, dg-tasks and dg-status-bar. `bun test` passed: dg-spaces/tests 12, inbox.test.mjs 29, scope.test.mjs 2, segments.test.js 12.
- Consultants: none asked (strong planner). Round-2 plan-review findings M1-M6 are resolved here (M1 Removed code; M2 Removed code, line 475; M3 Removed code, signature; M4 T1 docs; M5 Profiles; M6 this Context and Open question 1), and so is N1 (T2 wording, `emptyMachineRow(sel, ...)` everywhere).

## Detection

`machineChoices(hcMachines, spaceList)` returns `["", ...names]`. `names` is the sorted, de-duplicated union of `hcMachines[].name` (already `!temporary`) and every truthy `spaceList[].machine`, as today's `remote` (1114). `showMachinePicker(choices)` is `choices.length > 1`; `[]` gives false. With one choice the key is `null`, so every mod takes today's path, and with no remote machine dg-spaces drew no headers anyway (1122-1124).

## Shared state

- `space-folders.machine`: written by dg-spaces in `render()`, only on change: `pickMachine(this.machineWanted, choices)` when the dropdown shows, else `null`. Every reader treats `null` (or unset, when dg-spaces is absent) as "no filter". `setMachine` publishes the same value early so `setProfile` validates against the new list; `render()`'s write is then a no-op because it writes only on change.
- `this.machineWanted` starts from local storage `space-folders.machine` (default `""`); `setMachine(m)` updates it and local storage. A fallback to `""` (wanted machine not a choice yet) is not written back.
- `const selMachine = () => shared("space-folders.machine") || null;` (null = this computer, the form `folders()` takes).
- `space-folders.machinePick`: written by the popup and cleared by the sidebar (see Dropdown).
- `space-folders.branches` (see Branches).

## Dropdown

- Row `h_flex().id("machine-pick")`, 26px tall, `px(10)`, `pb(4)`, only when `!collapsed && picker`, between the header row (1564-1567) and the chips. Content: 13px `mods/workspace-chrome/monitor.svg` ("This computer") or `server.svg` (machine name), the state text when a remote is not `connected` (underscores to spaces), a 6px dot (`t.ansi2` connected, else `t.dim`), and an 11px `chevron-down.svg`. Chip look: border `t.border`, `rounded(6)`, `text_size(11.5)`, hover `t.hover`.
- Click: `openOverlay({ mod: "dg-spaces", kind: "popup", width: 230, height: Math.min(40 + 28 * choices.length, 320), props: { machineNames: choices.join("\n"), machineStates: choices.map((n) => (n ? (this.machines.find((m) => m.name === n)?.state ?? "asleep") : "connected")).join("\n"), machine: shared("space-folders.machine") ?? "" } })`. The props are flat strings because nested objects are dropped (docs/tasks/lessons.md:10).
- Popup: `init` splits `machineNames`/`machineStates` on `"\n"`, zips them into `list`, sets `this.machineMenu = { list, current: machine, overlay }` and returns. `render` dispatches to `machineMenuView(t)`: one 28px row per entry (icon, name, state text when not connected, a check mark on `current`). A click runs `setShared("space-folders.machinePick", name)` and then `closeOverlay(overlay)`. The sidebar's `render` sees a non-null `space-folders.machinePick`, sets it to `null` and calls `this.pickMachine(name)`.
- `pickMachine(name)`: `this.setMachine(name)`, then `run("space.select", { id })` for `this.lastShownMachine[name]` if that space still exists, else that machine's first space in `this.ordered()`. If it has none, it selects nothing.
- Wiring: initialise `this.lastShownMachine = {}` next to `this.lastShown`; `machineMenuView(t)` copies the structure of the existing profile popup view. In `render()` the order is: consume `space-folders.machinePick`, publish `space-folders.machine`, then follow-focus. `machineLoading(sel)` and `loadingRow(sel, ...)` are read at their definitions (today only `null` is passed) and widened if they do not accept a machine name.
- Header buttons while the dropdown shows: folder-plus → `this.newFolder(selMachine())`, "+" → `newSpaceIn(selMachine(), null)`. When it is hidden they stay as today.

## Follow focus

Inside the `fkey !== this.focusKey` block (1482-1495), before the profile check: when `!first && host && shared("space-folders.follow") !== false && typeof shared("space-folders.machine") === "string" && (host.machine ?? "") !== shared("space-folders.machine")`, call `this.setMachine(host.machine ?? "")`. Next to `lastShown`, record `(this.lastShownMachine ??= {})[shown.machine ?? ""] = shown.id`.

## Follow by space

Picking a machine selects one of its spaces, so every mod that resolves `on` from the active space follows with no change: dg-changes, dg-files, dg-file-view (through the slots it opens), dg-skills, the dg-prs session repos, the status-bar branch, PR and computer label, and dg-tasks once T5 adds `on`. V22 pins the four untouched sites.

## Profiles

- `profilesFor(all, machine, defaults)` (machines.js) returns `all[machine ?? ""]?.profiles ?? all[""]?.profiles ?? defaults`. `getProfiles(m = selMachine())` returns `profilesFor(all(), m, DEFAULT_PROFILES)`. `activeProfile()` validates against `getProfiles()`.
- `setProfile(id)`: as today, plus `byMachine[key(selMachine())] = next` (`key(m)` is `m ?? ""`, main.js:60, so this computer is `""` here and in `setMachine`) in local storage `space-folders.profileByMachine` (a JSON object).
- `setMachine(m)`: publish `setShared("space-folders.machine", m)` first, then `setProfile(byMachine[m] if it is in getProfiles(m || null), else null)`.
- `pickProfile(pid)` and `profileAlert(pid, sp, ps)` skip spaces on another machine when the key is not null.
- `saveProfile()` uses `this.editingProfile.machine`, from a new `machine` prop that the "+" chip (1588) and the profile menu's "Rename" pass as `selMachine()`. It reads `folders(m)` and `getProfiles(m)` and calls `saveFolders(m, ...)`. The first save on an inheriting machine writes the inherited list plus the change. The `editProfile` branch of `init` looks up `existing` in `getProfiles(machine)`, and the profile menu gets the `machine` prop too.
- `deleteProfile(id)`: with `m = selMachine()`, clean `folders(m)` (profiles, folder `profile`, `spaceProfiles`) and save. If `m` is null, also clean each connected remote that has no own `profiles` key (they inherit), with the loop at 747-755 limited to those. Run the `forge-helper.py delete-profile` exec and `forge.refreshReq` only when no `getProfiles(x)`, for `x` in `[null, ...this.machines.map((k) => k.name)]`, still has `id`.
- Block rule (Open question 2; Default: blocked): when `m` is a remote whose `this.machines` state is not `connected`, the "+" chip and the menu's "Rename"/"Delete" render dim with no click handler, and `saveProfile`/`deleteProfile` return without writing.
- Folder menu chips (952) and edit-folder chips (1015) list `getProfiles(machine)` of that folder (`this.folderMenu.machine`, `this.editing.machine`).

## Removed code

- `grouped(t, collapsed, seen = [], picker = false)`; its caller at 1549 becomes `this.grouped(t, collapsed, seen, picker)`. Body: `rows = this.ordered()`, then `publishTabGroups(rows)` and `publishBranches(rows)` over all rows. When `picker`: `sel = selMachine()`, `mine = rows.filter((r) => (r.w.machine ?? null) === sel)`. Empty `mine` returns `[this.loadingRow(sel, t, collapsed)]` if `this.machineLoading(sel)`, else `[this.emptyMachineRow(sel, t, collapsed)]`. Otherwise it returns `this.foldered(mine, sel, t, collapsed, { seen })`. When not `picker`: `local = rows.filter((r) => !r.w.machine)`, then `this.machineLoading(null) && !local.length ? [this.loadingRow(null, t, collapsed)] : this.foldered(local, null, t, collapsed, { seen })`.
- `emptyMachineRow(sel, t, collapsed)` replaces `machineSection` (1069-1096). For a remote `sel` that is not `connected`, it is a dim, non-clickable row with the state text ("not connected" when `hc` does not know the machine). Otherwise it is today's "New space there" row (1089-1092) calling `newSpaceIn(sel, null)` with `.pl(indent(null))`.
- Delete `machineFolder` (173-175) and `this.folded` with its local storage (380-384).
- Line 475 becomes `if (asks && !this.offMachine(JSON.parse(k)[0]) && ...)`, with `offMachine(m) { const s = shared("space-folders.machine"); return typeof s === "string" && (m ?? "") !== s; }`. Fallback git checks then skip places of machines that are not shown.
- `foldered(rows, machine, t, collapsed, { seen = [] } = {})` (796): drop the `guests`, `nested` and `hidden` options, `visitors` and `counted`'s visitor part (833-834), the visitor rows (842), `nested` in the row object (828), and `hidden ||` at 836, 838 and 845.
- Drop `nested` everywhere: `indent = (folder) => 8 + (folder ? STEP : 0)` (79-83, comment updated); `folderHead(f, n, machine, inside, t, collapsed)` (838 call, 868); `indent(null)` at 875; `tabRows({ w, folder, tree, items }, ...)` (1201) with `indent(null)` / `indent(folder)` at 1242; the `nested` read at 1285 and `indent(null)` at 1337; `row({ w, i, g, tree, folder, items, virtual }, t)` (1359) with `indent(null)` / `indent(folder)` at 1369.
- Update the file comment (1-11): a dropdown picks the machine and the list shows that machine only.

## Branches

`publishBranches(rows)` sits next to `publishTabGroups`. For each row with `r.g?.repoSlug && r.g?.branch`, it adds `${r.g.repoSlug}::${r.g.branch}` to `out[r.w.id] ??= { machine: r.w.machine ?? "", keys: [] }`, without duplicates. Virtual worktree rows add their branch under the parent space id. It calls `setShared("space-folders.branches", out)` only when the JSON changed. Space ids already carry the machine (`vps/3`), so the key is machine + space.

## Agents

- `dg-agents/mods/dg-agents/machine.js`: `export const agentMachine = (address) => (address.includes("/") ? address.split("/")[0] : "");` and `export const onMachine = (list, sel) => (typeof sel === "string" ? list.filter((a) => agentMachine(a.address) === sel) : list);`.
- Each mod keeps its own copy of the address-prefix split (dg-agents `agentMachine`, dg-inbox `forMachine`/`profileOf`, dg-status-bar `agentsOn`), as dg-files, dg-project-search and dg-file-picker already do; the tests of T2, T4 and T6 pin the same cases.
- `main.js`: a new import line after line 5. After `this.track(list, now);` (296) insert `list = onMachine(list, shared("space-folders.machine"));`. At 370 use `agentMachine(a.address) || null`.

## PRs

- `space-match.js`: `export function spaceForPr(pr, branches, sel, activeId)`. `want = `${pr.provider}:${String(pr.repo ?? "").toLowerCase()}::${pr.sourceBranch}``. Candidates are the entries of `branches` (`{ [spaceId]: { machine, keys } }`) whose `keys` include `want` and, when `typeof sel === "string"`, whose `machine === sel`. It returns `activeId` if that is a candidate, else the first candidate's id, else `null`. Also `export const profilesOf = (sf, sel, defaults) => (sf?.[sel ?? ""]?.profiles?.length ? sf[sel ?? ""].profiles : sf?.[""]?.profiles?.length ? sf[""].profiles : defaults);`.
- `main.js` `profileList()` (39-42): `profilesOf(shared("space-folders"), shared("space-folders.machine"), DEFAULT_PROFILES)`.
- When the active profile exists only on a remote (not in this computer's list), `scopedPrs` is empty by design: the PR list shows its empty state with the note "No account for this profile here (accounts are set on this computer)". This is the default of Open question 5; it is built in T3 (`dg-prs/mods/dg-prs/main.js`, next to `scopedPrs`, line 238).
- `detail-view.js` `findSpaceForPr(pr)` (50-64): `const id = spaceForPr(pr, shared("space-folders.branches") ?? {}, shared("space-folders.machine"), spaces().find((s) => s.active)?.id); if (id) return spaces().find((s) => s.id === id) ?? null;`. Then it keeps today's `localPath` heuristic as a fallback only when the key is `null` or `""`, still skipping remote spaces there. Delete line 55's `if (s.machine) continue;` from the main path (the fallback filters with `!s.machine` inline). Add `shared` to the `herdr` import at `detail-view.js:4` (it is not imported today), and import `spaceForPr` from `./space-match.js`.
- Worktree button (285-288): render only when `!matchingSpace && pr.localPath && !shared("space-folders.machine")`. On a remote with no matching space it shows a dim note "Worktrees from a PR are made on this computer only." "Go to Space" and the agent launchers keep using `matchingSpace` (125-146), so they open in the matched space on its machine.
- `forge-helper.py` is not changed.

## Inbox

- `items.js` `profileOf(space, sf)` (56-64): `const id = String(space?.id ?? ""); const cut = id.indexOf("/"); const m = cut < 0 ? "" : id.slice(0, cut), local = cut < 0 ? id : id.slice(cut + 1);`, then read `sf[m]` with `local` in place of `sf[""]`/`id`. The JSDoc drops "local machine".
- New `export function forMachine({ agents = [], asks = [], runs = [] }, sel)`, appended at the end of `items.js`. When `typeof sel !== "string"` it returns its input. Otherwise `agents` and `asks` are kept when the address prefix (`a.address`, as `agentMachine`) equals `sel`, and `runs` is kept only when `sel === ""`.
- `main.js` `items()` (430-437): `const { agents: ag, asks, runs } = forMachine({ agents: agents(), asks: [...this.cards.values()], runs: this.runs }, shared("space-folders.machine"));` and pass those to `buildItems`. `inbox.count` follows from it. Ask toasts (277) are unchanged (Open question 4).

## Tasks

- `location()` (91-101) also returns `on: space?.machine ?? null`. `syncContext()` (178-188) stores `this.on`, compares `loc.on`, and keys the cache by `JSON.stringify([loc.on, loc.cwd])` (also at 229).
- `load()` (219-220): `exec("git", [...], { cwd: folder, on })` and `exec("sh", ["-c", DETECT_SCRIPT, "detect", folder], { on })`, with `const on = this.on` captured next to `folder` (214), and `current()` also compares `this.on === on`.
- `model()` (285-295): when `this.on`, `own` is `[]` (no saved, `@profile` or `@*` tasks: they run on this computer).
- Render (745-765): when `this.on`, the TASKS section is replaced by one dim 11px line "Saved and scheduled tasks run on this computer only.", and every control that writes a saved task or a pin is hidden: the "+"/New task button, a script's save action and the star toggle (`togglePinScript`, 777); the PINNED block (`isPinnedScript`, 748) is not drawn. Find the sites with `rg -n 'togglePinScript|isPinnedScript' dg-tasks/mods/dg-tasks/main.js` and the "+"/save handlers in the 745-800 render. "Run in tab" (`runInTab`, 333) stays: it opens in the active (remote) space.
- `scope.js`: new `export function profileNameFor(sf, sel, id)` returns the name from `sf[sel ?? ""]?.profiles`, else `sf[""]?.profiles`, else `id` with its first letter upper-cased. `main.js:1011` becomes `const profileName = (id) => profileNameFor(shared("space-folders"), shared("space-folders.machine"), id);`.

## Status bar

- `machine-env.js`:
  - `export const machineOn = (sel) => (typeof sel === "string" && sel ? sel : null);`
  - `export function machineEnv(env, on, mac)` returns `env` unchanged when `!on`. Otherwise it returns `{ ...env, mac, exec: (cmd, args, opts = {}) => env.exec(cmd, args, { ...opts, on }), readTextFile: (path, opts = {}) => env.readTextFile(path, { ...opts, on }) }`.
  - `export const agentsOn = (list, sel) => (typeof sel === "string" ? list.filter((a) => (a.address.includes("/") ? a.address.split("/")[0] : "") === sel) : list);`
- `main.js` `pollSys` (515-530): `const on = machineOn(shared("space-folders.machine"))`. If `on !== this.sysOn`, then `this.sysOn = on; this.sysPrev = null;`, so CPU deltas never mix machines. A remote's `mac` comes from `uname -s` run once per machine with `{ on }` and cached in `this.unames[on]` (`mac = /^Darwin/.test(stdout.trim())`; an error or empty output caches `false`, so a disconnected machine just shows empty stats). Until the first answer, skip that poll. Pass `machineEnv(env, on, mac)` to `readStats`/`readDetail`. Battery, CPU, mem, disk, net and the Herdr item then read that machine.
- Usage (85-180, 325-345): `fetchClaudeUsage(on)` and `fetchAgyUsage(on)`. With `on`, the credentials come from `exec("sh", ["-c", "cat ~/.claude/.credentials.json"], { on })`, with no keychain, and the agy cache from `exec("sh", ["-c", "cat ~/.cache/agy-statusline/quota.json"], { on })`. `agy` itself runs with `{ on }`. `fetch` still runs here. `refresh()` stores `machine: on ?? ""` in `usage.data` on success and on failure alike (a failed fetch writes the error state with that machine), so the render check below cannot loop; a missing or non-JSON credentials file counts as a failure. In `render`, when `(data?.machine ?? "") !== (on ?? "")` it calls `this.refresh(cx)` (guarded by `this.refreshing`) and shows the usage pill as loading meanwhile.
- Agents count (776): `const list = agentsOn(agents(), shared("space-folders.machine"));`.
- Media (`media.js`, 372, 783) and the branch, PR and computer segments (734-748, 797) are unchanged.

## Task detail

### T1 dg-spaces
Create `machines.js` (pure, no imports): `machineChoices`, `showMachinePicker`, `pickMachine(wanted, choices)` (`choices.includes(wanted) ? wanted : ""`) and `profilesFor`. Then make the main.js changes in Detection, Shared state, Dropdown, Follow focus, Profiles, Removed code and Branches. In `render()`, compute `choices`, `picker` and `sel` once, after `sp`/`ps` and before the follow-focus block, and publish the key there. Consume `space-folders.machinePick` just before that block (see Dropdown, Wiring). Docs:
- README: a "Machines" usage bullet (the dropdown, shown only with 2+ machines, the per-machine view and profiles), and line 54 says profiles are per machine.
- RECIPE line 14: replace the "Machine header" bullet with the dropdown row.
- RECIPE line 36: drop the machine-collect sentence.
- RECIPE line 42: keys `space-folders.machine`, `space-folders.profileByMachine`; drop `machines.folded`.
- RECIPE line 48: overlay props `machineNames`, `machineStates`, `machine`, and `machine` on `editProfile`/`profileMenu`.
- RECIPE lines 64-68: `profiles` per machine file; shared keys written: `space-folders.machine`, `space-folders.machinePick`, `space-folders.branches`.
- RECIPE lines 73 and 76.
- Done-when: "With no machine added there is no dropdown"; "With one added, the dropdown lists both and picking one shows only its spaces and chips".

Run V1, V3, V5, V6, V7, V8, V22.

### T2 dg-agents
Create `machine.js` and `tests/machine.test.mjs` as in Agents. Add the import line after main.js:5 and change 296 and 370. RECIPE line 51: "reads `space-folders.machine` (from dg-spaces): a string keeps only that machine's agents (`""` = this computer); `null` or unset shows all". README: one usage line saying the same. Run V2, V4, V9.

### T3 dg-prs
As in PRs. README: a line saying "Go to Space" finds the PR's space on the machine chosen in the sidebar, and that worktrees are made on this computer only. RECIPE lines 27-29 and 48: reads `space-folders.machine`, `space-folders.branches` (`{spaceId: {machine, keys}}`), and the chosen machine's profile list. Run V10, V11, V12.

### T4 dg-inbox
As in Inbox. RECIPE line 35 (rows follow the chosen machine: agents and asks by address prefix, task runs only on this computer), line 60 (reads `space-folders.machine`; profiles from each space's own machine entry), line 85. README: one usage line. Run V13, V14, V15.

### T5 dg-tasks
As in Tasks. RECIPE line 30 (context includes the machine; detection runs there), line 38, line 58 (reads `space-folders.machine` for profile names), and a Watch-out line "saved and scheduled tasks are this computer's only". README: one usage line. Run V16, V17, V18.

### T6 dg-status-bar
As in Status bar. RECIPE lines 13-19 and 30-39: system, usage and agents follow `space-folders.machine`, and media stays on this computer. README: one usage line. Run V19, V20, V21.

### T7
Run by the session, see the plan row.

## Tests

- T1 `dg-spaces/tests/machines.test.mjs` (imports `../mods/dg-spaces/machines.js`):
  - `machineChoices([], [])` gives `[""]` and the picker is false (nothing added).
  - `machineChoices([], [{ machine: null }, { machine: null }])` gives `[""]` and the picker is false.
  - `machineChoices([{ name: "vps" }], [])` gives `["", "vps"]` and the picker is true (one added machine shows it).
  - `machineChoices([{ name: "b" }, { name: "a" }], [{ machine: "b" }, { machine: "c" }])` gives `["", "a", "b", "c"]`.
  - `showMachinePicker([])` is false.
  - `pickMachine("vps", ["", "vps"])` gives `"vps"`; `pickMachine("gone", ["", "vps"])` gives `""`.
  - `profilesFor({ "": { profiles: L } }, "vps", D)` gives `L`; with `vps: { profiles: R }` it gives `R`; `profilesFor({}, null, D)` gives `D`.
- T2 `dg-agents/tests/machine.test.mjs`:
  - `agentMachine("vps/t7")` gives `"vps"` and `agentMachine("t7")` gives `""`.
  - `onMachine(list, null)` and `onMachine(list, undefined)` return the list unchanged.
  - `onMachine(list, "")` keeps the local agents only; `onMachine(list, "vps")` keeps `vps/...` only.
- T3 `dg-prs/tests/space-match.test.mjs`:
  - A PR `{ provider: "github", repo: "Owner/Repo", sourceBranch: "feat/x" }` with `branches = { "3": { machine: "", keys: ["github:owner/repo::feat/x"] }, "vps/4": { machine: "vps", keys: ["github:owner/repo::feat/x"] } }`: `sel ""` gives `"3"`, `sel "vps"` gives `"vps/4"`, `sel null` with `activeId "vps/4"` gives `"vps/4"`, `sel null` with no active id gives `"3"`.
  - No match (another branch) gives `null`.
  - `profilesOf({ "": { profiles: L }, vps: { profiles: R } }, "vps", D)` gives `R`; with `"x"` it gives `L`; `profilesOf({}, null, D)` gives `D`.
- T4 `dg-inbox/tests/machine.test.mjs`:
  - `profileOf({ id: "vps/4" }, { "": {...}, vps: { of: { "4": "f1" }, list: [{ id: "f1", profile: "work" }] } })` gives `"work"`.
  - `profileOf({ id: "4" }, sf)` still reads `sf[""]`.
  - `forMachine(src, null)` gives `src`.
  - `forMachine(src, "vps")` keeps the `vps/...` agents and asks and empties `runs`.
  - `forMachine(src, "")` keeps the local agents and asks and keeps `runs`.
  - The existing `inbox.test.mjs` still passes.
- T5 `dg-tasks/tests/machine.test.mjs`:
  - `profileNameFor({ "": { profiles: [{ id: "work", name: "Work" }] } }, null, "work")` gives `"Work"`.
  - A remote's own list wins: `{ vps: { profiles: [{ id: "c", name: "Client" }] } }` with `"vps"`, `"c"` gives `"Client"`.
  - An unknown id gives `"Zed"` for `"zed"`.
  - The existing `scope.test.mjs` still passes.
- T6 `dg-status-bar/tests/machine-env.test.js`:
  - `machineOn(null)`, `machineOn("")` and `machineOn(undefined)` give `null`; `machineOn("vps")` gives `"vps"`.
  - `machineEnv(env, null, false)` is `env` itself.
  - `machineEnv(env, "vps", false).exec("uptime", [], { timeout: 1 })` calls the fake `env.exec` with `{ timeout: 1, on: "vps" }`, and `readTextFile` passes `{ on: "vps" }`.
  - `agentsOn` behaves as `onMachine` in T2.
  - The existing `segments.test.js` still passes.

## Manual steps

Live, for the person (validated by build/tests only until done):
1. With no machine added (`hc machine ls --json` prints `{"machines":[]}`): no dropdown; the sidebar, Agents, PRs, Inbox, Tasks and status bar look as before.
2. `hc machine add <host>`: within 15s a dropdown appears above the chips, reading "This computer" with a green dot.
3. Pick the remote: only its spaces and chips show and one of its spaces is selected. Agents lists only its agents, and the Files/Changes/Skills panels show that space's folder on the remote.
4. PRs: open a PR whose branch is checked out in a space on the remote. "Go to Space" selects that remote space, and the Worktree button is replaced by the note.
5. Inbox: only the remote's agents and asks show, and no task runs. Tasks: scripts of the remote folder show, plus the "this computer only" note.
6. Status bar: CPU, memory and load are the remote's, the agent count is the remote's, usage reloads, and the media pill still controls this computer's player.
7. Add a profile while the remote is chosen: it shows there and not on "This computer"; the remote's `~/.config/herdr-space-folders.json` gains `profiles`.
8. Focus a pane of the other machine: the dropdown follows. Restart Herdr: the machine and each machine's profile come back.
9. `hc machine rm <host>`: the dropdown disappears and everything shows this computer.

## Todo

- [x] T1 dg-spaces dropdown, per-machine view and profiles, branches, removed code, docs (V1, V3, V5, V6, V7, V8, V22)
- [x] T2 dg-agents machine filter, docs (V2, V4, V9)
- [x] T3 dg-prs PR to space by machine and space, docs (V10, V11, V12)
- [x] T4 dg-inbox machine filter and remote profiles, docs (V13, V14, V15)
- [x] T5 dg-tasks remote detection and local-only note, docs (V16, V17, V18)
- [x] T6 dg-status-bar stats, usage and agents follow, media local, docs (V19, V20, V21)
- [ ] Live steps 1-9 (the person)

## As built

Planner: strong/high, 327830 tokens, explorers 6, follow-ups 8, consult 0, plan-review 1/13/9 (round 3, all resolved or contested). No task was escalated; all six workers passed their checks first time.

Deviations, none changed a check:
- T1: overlay instances never run `refreshMachines`, so the profile menu and edit overlays get a flat `connected` string prop (`connectedNames()`, `offline(m)`) and `deleteProfile(id, m = selMachine())` takes the machine; the "no machine still has this id" test also uses machine names from the shared `space-folders` keys; an inheriting remote is cleaned (folders, space profiles) without getting its own `profiles` key; the popup's `init` branch is chosen by `machineNames !== undefined`.
- T3: the "No account for this profile here" note sits in the existing `inScopeConfigured && filtered.length === 0` empty state; `dg-prs/RECIPE.md` line 48 was not changed (it only lists shipped mods).
- T4: the address-prefix split is a private `addrMachine` in `items.js`; RECIPE edits were placed by content because the spec's line numbers had drifted.
- T5: clicking a detected script row does nothing on a remote (that click opened the save/schedule form).
- Plan files were moved into the worktree `../herdr-mods-machine-selector` (branch `feat/machine-selector`, base `main` at `ba4d6e7`) so verify and the archive move run where the work is.

## Baseline
```text
ba4d6e736f3f1e8c78b78969c4cb728d9b4b19db
?? docs/tasks/plan-machine-selector.md
?? docs/tasks/plan-machine-selector.spec.md
```

## Archived

Archived by hand on 2026-12-06 with "Live steps 1-9" still open (the person merged after partial live use: the dropdown showed with 192.168.0.47 added). Done so plan-machine-follow, which reverses its V13/V18 pins, can start.
