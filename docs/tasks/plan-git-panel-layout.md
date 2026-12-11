# Plan: a roomier Git side-bar panel

Status: draft, approved by the person in chat (2026-12-11, "perfeito, pode implementar"); not yet implemented.

## Goal

At 220-280 px the Git panel shows, under the chip row: the branch and a small PR chip, three equal Fetch / Pull / Push buttons, a grey summary line and two-line file rows whose actions appear on hover. Files and the no-rail panel look as today.

## Approach

Only the Git panel beside the rail changes; the old builders stay for Files and the no-rail case. Small pure rules (labels, compact width, path split, badges) live in one new tested module.

- The Explorer title row goes in the Git panel; machine and folder move to the summary line tooltip, the collapse-all button to its right end. Alternative, keep the row: the person asked to drop it.
- Compact labels when the panel is under 260 px, measured by the size callback on the panel root. Alternative, the window size: it is the window, not the panel.
- Row actions show while the pointer is on the row or a discard waits for its second click. Alternative, always shown: no room.
- The shared look file stays untouched: the button already takes a rich label and the section badge hides a 0.
- No live spike: every primitive is already used in this repo; live checks are manual.

## Steps

- T1 Pure layout rules module with tests
- T2 Git panel draws branch, sync, summary and two-line rows

## Tests

- V1 Layout rule tests pass.
- V2 All Changes tests and the mod check pass; old builders and pins kept.
- V3 README describes the new Git panel.
- Manual: Git panel at 220, 260 and 320 px wide.
- Manual: hover, stage, unstage and two-click discard on a row.
- Manual: Fetch, Pull, Push; PR chip opens PRs.
- Manual: Files panel and no-rail panel unchanged.

## Risks

- Hovering a row redraws the panel, as repo headers already do.
- Another session is changing Quick Open in the same mod: merge conflicts are possible.

## Open questions

- Compact below 260 px of panel width? Default: yes.
- Push on a branch with no upstream: only its tooltip says "publish branch", as in the drawing. Default: yes.
- Hide the summary line when nothing changed (one repo)? Default: yes.

# Spec

Terms: Herdr = the desktop terminal app these mods run in; `herdr-app` = its CLI (`check <mod dir>` prints "check passed"); mod = a folder `dg-*/mods/dg-*` with `mod.json` and `main.js`; dg-changes = the mod drawing the Files / Changes / History / Search side-bar panel; rail = the icon column drawn by dg-nav; `navSide` = `shared("nav.view").side`, mirrored in `this.navSide` (`main.js:188`, `:1072-1075`); Git panel = dg-changes when `navSide === "changes"` (`gitChips` at `main.js:1385`); no-rail case = `navSide` null; Files panel = dg-changes when `navSide === "files"`; git chip row = the `Changes · History · PRs` control built from `git-chips.js` (plan-rail-git-tabs, already built); sync row = the new row of Fetch / Pull / Push buttons; compact mode = short sync labels (icon and count only) under `COMPACT_W`; `branchBar` = the existing branch row closure (`main.js:1128-1192`); `sections` = the existing Staged / Changes list closure (`main.js:1194-1257`); `repoBlock` = the per-repo card in a multi-repo folder (`main.js:~1290-1341`); `look.js` = shared look helpers, byte-copied in 8 mods (do not edit); gpui-kit = the element API in `gpui-kit.d.ts`; `on_size_change` = gpui-kit callback reporting an element's `{width, height}` in logical px after layout and on change (`~/.config/herdr-app/AGENTS.md:1282-1285`); mockup = `docs/mockups/openbot-rail.html` (`#side-changes` at `:140-151`, `.g*` CSS at `:85-98`), the authority for the look; `install.sh` = the repo script that links the repo into Herdr's config; plan stems (plan-rail-git-tabs, plan-exec-limit, plan-visual-polish-explorer-skills-inbox, plan-panel-style, plan-perf-resources, plan-powertools-learnings, plan-quick-open-files-tab, plan-unify-files-changes, plan-session-hibernate) = files `docs/tasks/<stem>.md`.

## Scope

Repo `/home/dobraga/src/herdr-mods`, branch `feat/openbot-top5` (PR #13 open), HEAD `f02d47d`. The work joins PR #13.

Changed ranges at `f02d47d` (workers find each by its text; line numbers are a guide):
- T1: new files `dg-changes/mods/dg-changes/git-layout.js`, `dg-changes/tests/git-layout.test.mjs`. Behaviour change: no (nothing imports them yet).
- T2: `dg-changes/mods/dg-changes/main.js`: imports (`:1-30`), constructor state near `:188` and `:204`, `:1118-1126` (`gitChips` moves here), `:1128-1192` (`branchBar`: PR state factored out, body unchanged), new `gitBar` and `summaryRow` closures after it, `:1194-1257` (`sections`: Git panel branch), `:1337` (`repoBlock` bar), `:1385` (old `gitChips` line removed), `:1387` (size callback), `:1412-1434` (header only when not Git panel), `:1445` (bar choice, summary row). `dg-changes/README.md:44` and `:55`, `:57` (Git panel paragraph). Behaviour change: yes (Git panel only).
- Not touched: `look.js` (all 8 copies), `git-chips.js`, `files-model.js`, `files-tree.js`, `quick-open-panel.js` (another session's Quick Open work, committed in `f02d47d`), dg-prs, dg-nav, the layout files.

Prerequisites: HEAD `f02d47d` (`git rev-parse --short HEAD`, 2026-12-11). `git status --short` (2026-12-11): every owned path is clean or absent (`main.js`, `README.md` clean; `git-layout.js` and its test do not exist); dirty paths owned by other sessions, never touched here: `docs/tasks/plan-session-hibernate.spec.md` (M), `docs/tasks/archive/2026-12-remote-media-preview.md` (??), `docs/tasks/plan-workflow-canvas.md` (??). Tools: `bun`, `herdr-app`, `rg`, `git`. Baselines (2026-12-11, at `f02d47d`): `cd dg-changes && bun test` = 132 pass, 0 fail across 15 files; `herdr-app check dg-changes/mods/dg-changes` = "check passed". Open plans whose checks or owns name an owned path, with the text they pin in `main.js` (all must still match): plan-rail-git-tabs check 2 (`gitChipOptions(`, `shared("prs.count")`, `pickGitChip(`, `segmented(t, "changes-mode"`, `title: "Explorer"`); plan-visual-polish-explorer-skills-inbox check 4 (`header(t, {`, `title: "Explorer"`, `caption(t, `, `statusLetter(t, `, `emptyState(t, {`, `id: "changes-mode-files"`; its `const (chip|syncBtn|actBtn) = ` and `.child("✕")` pins already fail at `f02d47d`, not this plan's doing) and check 6 (`this.syncGit(r, "fetch", cx)`, `"pull"`, `"push"`, `this.syncGit(r, action, cx)`, `this.stage(r, f.path, cx)`, `this.stage(r, null, cx)`, `this.unstage(r, f.path, cx)`, `this.unstage(r, null, cx)`, `this.discard(r, f, cx)`, `this.discard(r, null, cx)`, `this.commit(r, cx)`, `this.openBranchMenu(r, cx)`); plan-exec-limit (draft, owns `main.js` in its T2; its checks 4 and 9 pin exec and the same action calls); plan-panel-style check 3 (`panel(t, { id: "changes-tabs" })`); plan-perf-resources check 2 (`const exec = limited(hostExec, { max: 4 });`, `await exec("git", ["fetch", "--prune"]`); plan-powertools-learnings check 6 (search pins); plan-quick-open-files-tab check 12 (`from "./quick-open-panel.js"`) and its README pins (`Go to file`, ``then `Shift+Enter` on a folder in `dg-file-picker` ``); plan-unify-files-changes (implemented, owns `main.js`).

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 `git-layout.js`: `COMPACT_W`, `isCompact`, `syncButtons`, `splitPath`, `summaryText`, `sectionBadge`, `rowTail`, with bun tests | low | cheap | Create `dg-changes/mods/dg-changes/git-layout.js`; Create `dg-changes/tests/git-layout.test.mjs` | - | 1 | V1 |
| T2 Git panel layout in `main.js` (no title row, branch row with PR chip, sync row, summary row, two-line rows with hover actions, badge rule, size callback); README | medium | mid | Modify `dg-changes/mods/dg-changes/main.js`; Modify `dg-changes/README.md` | T1 | 2 | V2, V3 |
| T3 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-git-panel-layout.md` | T1, T2 | 3 | `python3 -I /home/dobraga/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-git-panel-layout.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

Order: T1, then T2, then T3. T1 and T2 land as one commit.

Stop rules:
- If `on_size_change` on the panel root never fires or `button(...).flex_1()` does not stretch (seen in `herdr-app check` errors), T2 stops and reports; the session records it under `## As built at close` and asks the person.
- After each group the baseline suites pass with 132 or more tests.

## Checks

```verify
V1: bun test dg-changes/tests/git-layout.test.mjs && L=dg-changes/mods/dg-changes/git-layout.js && rg -qF 'export const COMPACT_W = 260;' $L && for f in isCompact syncButtons splitPath summaryText sectionBadge rowTail; do rg -qF "export function $f(" $L || exit 1; done
V2: cd dg-changes && bun test && cd .. && herdr-app check dg-changes/mods/dg-changes 2>&1 | grep -q 'check passed' && git diff --quiet f02d47d -- dg-changes/mods/dg-changes/look.js dg-changes/mods/dg-changes/git-chips.js dg-changes/mods/dg-changes/files-model.js dg-changes/mods/dg-changes/files-tree.js && C=dg-changes/mods/dg-changes/main.js && rg -qF 'from "./git-layout.js"' $C && rg -qF '.on_size_change(' $C && rg -qF 'isCompact(size.width)' $C && rg -qF 'syncButtons({' $C && rg -qF 'splitPath(f.path)' $C && rg -qF 'sectionBadge(list.length, fileCount)' $C && rg -qF 'rowTail({' $C && rg -qF 'summaryText({' $C && rg -qF 'this.hoverFile' $C && rg -qF 'const gitBar = (r) =>' $C && rg -qF 'gitChips ? gitBar(' $C && rg -qF 'title: "Explorer"' $C && rg -qF 'header(t, {' $C && rg -qF 'panel(t, { id: "changes-tabs" })' $C && rg -qF 'gitChipOptions(' $C && rg -qF 'pickGitChip(' $C && rg -qF 'segmented(t, "changes-mode"' $C && rg -qF 'id: "changes-mode-files"' $C && rg -qF 'this.syncGit(r, "fetch", cx)' $C && rg -qF 'this.syncGit(r, "pull", cx)' $C && rg -qF 'this.syncGit(r, "push", cx)' $C && rg -qF 'this.syncGit(r, b.action, cx)' $C && rg -qF 'this.stage(r, f.path, cx)' $C && rg -qF 'this.unstage(r, f.path, cx)' $C && rg -qF 'this.discard(r, f, cx)' $C && rg -qF 'this.openBranchMenu(r, cx)' $C && rg -qF 'from "./quick-open-panel.js"' $C && rg -qF 'text_color(t.ansi4).child(String(b.count))' $C
V3: R=dg-changes/README.md && rg -qF 'sync row' $R && rg -qF 'Go to file' $R && rg -qF 'Shift+Enter` on a folder in `dg-file-picker`' $R && rg -q 'on hover' $R
```

## Decisions

1. Scope by `gitChips`. Every new look applies only when `gitChips` (`navSide === "changes"`), in Changes and History modes. `branchBar`, the old row body in `sections`, the header and the `changes-mode` chip row stay byte-for-byte for the Files panel and the no-rail case. This keeps the pins of other plans (Prerequisites) true without edits.
2. No title row in the Git panel. `.child(header(t, {...}))` becomes `.when(!gitChips, (el) => el.child(header(t, {...})))` with `border: false` (it was `border: gitChips`, always false inside that branch, so no visual change). The header's subtitle (`${this.on ?? "This computer"} · ${folderName(loc.cwd)}`) becomes the tooltip of the summary row; the multi-repo collapse-all `iconButton` (`changes-toggle-all`) moves to the summary row's right end. History mode in the Git panel shows the chip row, then the history pane.
3. Branch row (`gitBar(r)`, first row). Branch icon (as `branchBar`), then the branch element exactly as `branchBar` `:1150-1163` (id `changes-branch-${r.root}`, `flex_1().min_w(0)`, truncating name, `▾`, tooltip "Switch branch", click `this.openBranchMenu(r, cx)`), then when the branch has a PR a chip with id `git-pr-${r.root}`: `flex_none`, text `#${branchPr.number}`, same colour, border, background, tooltip and click as `branchBar` `:1167-1184`. Factor the PR lookup and colour (`:1130-1139`) into one closure `prOf(r)` returning `{ branchPr, color }`, used by both bars. No fetch/pull/push or `PR #N` button on this row.
4. Sync row (second row of `gitBar`). `h_flex().gap(6)` with one button per `syncButtons({ ahead: r.ahead, behind: r.behind, hasUpstream: r.hasUpstream, syncing, compact: this.compact })` entry: `` button(t, `git-sync-${b.action}-${r.root}`, label, (cx) => this.syncGit(r, b.action, cx), { h: 24, kind: "plain", tip: b.tip, off: !canSync }).flex_1().min_w(0) ``; `label` = `` h_flex().gap(4).items_center().child(b.label ? `${b.icon} ${b.label}` : b.icon).when(b.count > 0, (e) => e.child(div().text_size(11).text_color(t.ansi4).child(String(b.count)))) ``. `t.ansi4` is the theme blue (used as blue at `main.js:126`). This reuses what exists: `ahead`/`behind` from `git rev-list --left-right --count @{u}...HEAD` (`main.js:394-400`), `syncGit(r, action, cx)` (`main.js:846-880`: `fetch --prune`, `pull`, `push` or `push -u origin <branch>` without upstream, `exec.user`, busy via `this.syncAction` shown as `…`, errors in `this.note`), the 5-minute background fetch (`main.js:102`, `:296-309`). No new git code.
5. Compact mode. `this.compact = false` in the constructor; the panel root gets `.on_size_change((size, cx) => { const c = isCompact(size.width); if (c !== this.compact) { this.compact = c; cx.notify(); } })` right after `panel(t, { id: "changes-tabs" })` (the root already has an id, which the callback needs). It redraws only when compact flips. `COMPACT_W = 260` px of panel width [UNVERIFIED: estimated from three 12 px labels `↓ Pull 12` of about 80 px plus gaps and 28 px padding; Manual step 1 checks it at 220, 260 and 320 px]. Compact: label = icon only (`↻`, `↓`, `↑`) plus the count; the tooltip names the action.
6. Summary row (`summaryRow()`). `h_flex().flex_none().px(14).pb(8).gap(8).items_center().text_size(11).text_color(t.dim).border_b(1).border_color(t.border)`, tooltip machine · folder (Decision 2): `summaryText({ files: fileCount, repos: repos.length })`, then `+${add}` in `t.ansi2` when `add > 0`, `−${del}` in `t.ansi1` when `del > 0`, then for multi a `div().flex_1()` and the collapse-all button. Shown in Git panel Changes mode when `fileCount > 0 || multi`. `gitBar` is `v_flex().flex_none().px(14).pt(2).pb(8).gap(6)`; in a single repo it is followed by the summary row, whose border closes the block; with no summary row (clean tree) `gitBar` gets `border_b(1)`. In `repoBlock` (`:1337`) `.child(gitChips ? gitBar(r) : branchBar(r))`; the repo card header keeps its own counts.
7. Two-line file rows (Git panel only, inside `sections`). Key `` k = `${section}\0${r.root}\0${f.path}` ``; `{ name, folder } = splitPath(f.path)`. Row: same id, selection, hover background, `on_click` and right-click menu as today (factor the menu handler into `menuFor(r, f, name)` shared by both row kinds), `.on_hover((hovered, cx) => { if (hovered ? this.hoverFile === k : this.hoverFile !== k) return; this.hoverFile = hovered ? k : null; cx.notify(); })` (the `hoverRoot` pattern at `main.js:1315-1319`), `px(8).py(3).gap(8).items_start().rounded(6)`. Children: `statusLetter(...)` as today; then `v_flex().flex_1().min_w(0)` with line 1 `h_flex().h(22).gap(6).items_center()`: `div().flex_1().min_w(0).truncate().child(name)` and the tail, and line 2 `div().text_size(10.5).text_color(t.dim).truncate().child(folder)`. Tail: `rowTail({ hovered: this.hoverFile === k, armed: armed(f.path) }) === "actions"` → the row's action buttons, else `+add` (`t.ansi2`, when > 0) and `−del` (`t.ansi1`, when > 0) at `text_size(11)`. The action buttons (discard when `section === "changes" && f.status !== "U"`, then stage or unstage) are factored into one closure `rowActions(r, f, section)` used by old and new rows, keeping the literal calls `this.discard(r, f, cx)`, `this.stage(r, f.path, cx)`, `this.unstage(r, f.path, cx)`. Opening the diff stays a click on the row.
8. Section badge. In the Git panel the caption count is `sectionBadge(list.length, fileCount)`: 0 (hidden by `caption`, `look.js:164`) when the section holds as many files as the Changes chip shows, else the count. The no-rail case keeps `list.length`.
9. `gitChips` moves from `:1385` to just after `:1126` so `gitBar`, `sections` and `repoBlock` read it after it is declared.
10. Pure rules in `git-layout.js` (T1), exact contract:
    - `export const COMPACT_W = 260;` `isCompact(width)` → `typeof width === "number" && width > 0 && width < COMPACT_W`.
    - `syncButtons({ ahead = 0, behind = 0, hasUpstream = true, syncing = null, compact = false } = {})` → 3 entries in order fetch, pull, push: `{ action, icon, label, count, tip }`; icons `↻`, `↓`, `↑`, but `…` for the entry whose action equals `syncing`; label `Fetch` / `Pull` / `Push`, `null` when `compact`; count = `behind` for pull, `ahead` for push, 0 for fetch, and 0 when not a positive integer; tip `Fetch`; `Pull ${behind} commit(s)` or `Pull`; `Push ${ahead} commit(s)`, else `Push (publish branch)` when `!hasUpstream`, else `Push` (the tips of `main.js:1189-1191`).
    - `splitPath(path)` → `{ name, folder }`: `src/a/b.js` → `b.js`, `src/a/`; `b.js` → `b.js`, `./`; an untracked folder `newdir/` → `newdir/`, `./`; `a/newdir/` → `newdir/`, `a/`.
    - `summaryText({ files = 0, repos = 1 } = {})` → `1 file`, `3 files`, `17 files · 2 repos` (repos suffix only when `repos > 1`).
    - `sectionBadge(count, chipCount)` → `count === chipCount ? 0 : count`.
    - `rowTail({ hovered = false, armed = false } = {})` → `"actions"` when either is true, else `"diff"`.
11. Width source: `on_size_change` on the panel root. Rejected: `window()` (window, not panel; null in `herdr-app check`), the layout `.state` size of `sidebar` (Herdr's click state file, not exposed to the mod as a live value).
12. No live spike: `on_size_change` is used by dg-tabs (`dg-tabs/mods/dg-tabs/main.js:338`), dg-dashboard (`:318`); `on_hover` by dg-changes itself (`:1315`); `button` takes an element label (`look.js:196`, `.child(label)`). The person's Herdr runs the repo only after `install.sh`, so live checks are Manual steps.

## Alternatives considered

- Change `branchBar` and the rows for every mode: the person asked to keep Files and no-rail as they are, and other plans pin their text.
- A new `look.js` helper (sync button, two-line row): would force all 8 byte copies to change; the existing `button`, `caption` and `statusLetter` suffice.
- Measuring width from the window size or the layout state: see Decision 11.
- Always-visible row actions on a second line: costs a third line per file; the drawing shows them on hover in place of the diff.
- Keep the count on `push` without upstream as an accent button (today's behaviour): the drawing colours only counts; the tooltip still says "publish branch" (Open question 2).

## Non-goals

The chip row (plan-rail-git-tabs), the commit box, the History and PRs panes, the multi-repo card header, the Files panel tree, `look.js`, keyboard navigation of rows.

## Risks

- Hover redraws the whole panel on each row enter/exit (same cost as the repo header hover today).
- Another session works on Quick Open in the same mod (`f02d47d` landed during planning); a later `main.js` edit there may conflict.
- `COMPACT_W` is an estimate (Decision 5).

## Rollback

`git revert` of the T1+T2 commit; or delete `git-layout.js` and its test and `git checkout f02d47d -- dg-changes/mods/dg-changes/main.js dg-changes/README.md`.

## Context

- Header, chip row, mode chips, bar placement: `dg-changes/mods/dg-changes/main.js:1384-1446`.
- `branchBar` with PR button and icon sync buttons: `main.js:1128-1192`; rows and section captions: `main.js:1194-1257`; `repoBlock` header with ahead/behind and hover quick action: `main.js:1303-1340`.
- File totals: `main.js:1118-1122`; `navSide` sync: `main.js:1072-1075`; `modeForSide` / `chipsForSide`: `dg-changes/mods/dg-changes/files-model.js:85-96`.
- Sync code: `main.js:102`, `:296-309`, `:394-400`, `:846-880`; stage/unstage/discard: `main.js:905-918`.
- `button`, `caption`, `statusLetter`, `panel`: `dg-changes/mods/dg-changes/look.js:181-197`, `:159-165`, `:152`, `:46-55`.
- Mockup: `docs/mockups/openbot-rail.html:85-98` (`.gseg`, `.grow`, `.gchip`, `.gsync`, `.gsb`, `.gsum`, `.gf`, `.gm`, `.gn`, `.gp`, `.gd`, `.ga`: actions replace the diff on hover), `:140-151` (pane: branch + `#42` chip; `↻ Fetch`, `↓ Pull 2`, `↑ Push 1`; `3 files +52 −11`; `Staged · 1`, `Unstaged · 2`; rows name + diff over folder, root shown as `./`).
- Test import style: `dg-changes/tests/git-chips.test.mjs:1-3` (`import { … } from "../mods/dg-changes/git-chips.js"`).
- Explorers: 5 haiku explorers answered (fetch/pull/push, header and `navSide`, rows and actions, width API, tests and plans); `blocked`: none. Consultants: none (strong planner).

## Task detail

### T1
Create `git-layout.js` (a header comment saying it holds the Git panel's pure layout rules, no imports) with exactly the exports of Decision 10, and `dg-changes/tests/git-layout.test.mjs` in the style of `git-chips.test.mjs`.

### T2
Edit `main.js` per Decisions 1-9 and import `{ isCompact, syncButtons, splitPath, summaryText, sectionBadge, rowTail } from "./git-layout.js"`; add `this.compact = false;` and `this.hoverFile = null;` next to `this.syncAction = null;`. Declare the closures as `const gitBar = (r) =>`, `const summaryRow = () =>`, `const prOf = (r) =>`, `const rowActions = (r, f, section) =>` and `const menuFor = (r, f, name) =>` (V2 reads the first literally). Keep `branchBar`'s output and the no-rail rows identical. In `dg-changes/README.md`, rewrite the Git chip row bullet (`:44`) and the Fetch/Pull/Push (`:55`) and PR chip (`:57`) bullets to say: in the Git panel there is no title row; the branch row has a `#N` PR chip; the "sync row" has Fetch / Pull / Push buttons with blue counts, icon-only under 260 px; a grey summary line; two-line file rows whose actions show on hover; the branch bar with icon buttons and the `PR #N` chip remain in the Files panel and without the rail. Keep the README lines pinned by plan-quick-open-files-tab.

### T3
The session runs verify_plan.py.

## Tests

- T1: `git-layout.test.mjs` cases: `isCompact` true at 220 and 259, false at 260, 320, 0, `undefined`; `syncButtons` order and ids, counts shown only above 0 (`behind: 0`, `behind: 2`, `ahead: -1`, `ahead: 1.5` → 0), compact labels `null`, `syncing: "pull"` → pull icon `…` only, push tip `Push (publish branch)` with `hasUpstream: false, ahead: 0` and `Push 3 commit(s)` with `ahead: 3`; `splitPath` the four cases of Decision 10; `summaryText` `1 file`, `0 files`, `17 files · 2 repos`; `sectionBadge(3, 3)` → 0, `(1, 3)` → 1; `rowTail` the four boolean combinations. Run with V1.
- T2: no unit test for rendering (gpui elements); runs the whole suite (132 baseline + T1's) and `herdr-app check` with V2; README with V3.

## Manual steps

After `./install.sh` and a Herdr reload, in a repo with staged and unstaged changes and a branch ahead/behind its upstream (validated by build/tests only, NOT tested live until these pass):
1. Open Git on the rail; drag the side bar to 220, 260 and 320 px: no title row; branch name ellipsizes beside the `#N` chip; three equal sync buttons, icon + count at 220 px, names at 320 px, tooltips name the action; counts blue, hidden at 0.
2. Summary line shows `N files +a −d` in grey; tooltip shows machine · folder.
3. Each file is two lines (name and diff; folder grey, `./` at the root); hover shows discard/stage or unstage instead of the diff; first discard click keeps the armed button visible after the pointer leaves; second click discards.
4. Fetch, Pull and Push run (busy `…`, notes on error); the `#N` chip opens the PRs panel.
5. With one section only, its header has no count; with Staged and Changes both, each keeps its count.
6. Files on the rail and a layout without the rail look as before (title row, icon sync buttons, `PR #N`).

## Todo

- [ ] T1 pure rules and tests (V1)
- [ ] T2 Git panel layout and README (V2, V3)
- [ ] Manual steps 1-6 (live)

## As built at close
