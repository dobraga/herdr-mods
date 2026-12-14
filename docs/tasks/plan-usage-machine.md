# Plan: Usage follows the server picker

Status: checks pass (V1, V2, V3, V4, owns) on 2026-12-13; validated by checks only, NOT tested live.

## Goal

When the server picker names another machine, Usage runs its scanner, `agy usage` and the session names there and shows only that machine's agents, limits, sessions and Coverage, labelled. Switching rescans; machines never mix.

## Approach

The page keeps one state per machine. Each load writes its result only to the machine it started for. On a remote the scanner is copied there once and run there, through the helper the status bar and PR panel already use. The local path stays as today.

```mermaid
flowchart LR
  P[server picker] --> S[state of that machine]
  S -->|this computer| L[scanner, agy, names here, as today]
  S -->|remote| R[scanner copied once and run there; agy and names there]
  R --> C[that machine's own scanner cache]
  L --> V[Usage page + machine label]
  R --> V
  SB[status bar limits, tagged with a machine] -->|only when the machine matches| V
```

- One state per machine. Alternative: clear the page on every switch. Rejected: switching back would show nothing for a full scan, and a late result could land on the wrong machine.
- Reuse the shared machine helper as a seventh copy besides the dg-prs source. Alternative: a dg-usage-only runner. Rejected: the request says reuse, and the copy test guards it.
- The scanner is not changed. Each machine already keeps its own cache in its own home folder, so the Skills copy stays identical.
- Spaces are matched only against the chosen machine's spaces, using that machine's home folder for a space with no folder. Alternative: keep this computer's spaces. Rejected: every remote session would land in "Other".
- Status bar limits from another machine are ignored until the status bar catches up. Alternative: show them anyway. Rejected: that mixes machines.

## Steps

- T1 Machine helpers, space matching per machine, helper copy, tests
- T2 Usage page runs everything on the chosen machine
- T3 RECIPE and README describe the machine behaviour

## Tests

- V1 Helper and space-matching tests pass; the helper copy is identical.
- V2 The mod loads, uses the machine helper, keeps earlier plans' pins, scanner unchanged.
- V3 Docs describe machine behaviour and keep the formats other plans check.
- V4 Every Usage, PR and Skills test passes; all helper and scanner copies are identical.
- Manual: on Windows, pick the Linux PC: Claude and Antigravity of that PC show, labelled.
- Manual: switch back to this computer: only local Claude, no remote rows.
- Manual: a machine without python3 shows "python3 is not installed there".
- Manual: a live remote Claude session shows its terminal name.

## Risks

- On a remote, the scanner runs without Python's isolated mode (the shared helper's choice).
- If the copy on the PC differs from the PC's own installed scanner, scans alternate between full rereads.
- Remote session names depend on an unverified call; on failure, ids show instead.

## Open questions

1. Should the Skills panel's cost scan also follow the picker? Default: no, a separate plan.
2. Local scan on Windows: `python3` fallback to `py -3`, and `\` paths in space matching? Default: no change; a remote pick needs neither.
3. Share one cache file on the PC between the copied scanner and the PC's own Herdr? Default: yes, accept occasional full rereads.

# Spec

Terms: Herdr = the desktop terminal app these mods run in; dg-usage = the Usage page mod (`dg-usage/mods/dg-usage`); dg-skills = the Skills panel mod, which runs a byte copy of the scanner locally and shares its cache; dg-status-bar = the status bar mod that writes `shared("usage.data")` (tagged with `machine`) and already follows the picker; dg-prs = the PR panel mod that owns the source of truth of `machine-io.js`; dg-spaces = the mod whose server picker writes `shared("space-folders.machine")` (`""`/unset = this computer, a name = a remote machine); server picker = that dropdown; scanner = `usage-scan.py` (stdlib Python); ledger = the scanner's JSON on stdout; cache = the scanner's `--cache`, default `Path.home()/.cache/herdr-usage/ledger.json` on the machine that runs it; machine-io.js = the shared remote helper (`onOf`, `sh`, `readOn`, `pythonRunner`, `stageOn`, `PY`), byte-identical in every mod that reaches another machine; `PY` = its shell snippet that runs a staged script with `python3` on the machine or exits 127 with `python3 is not installed there`; staging = `stageOn` copying a script to `~/.cache/herdr-mods/<stem>-<fnv1a hash><ext>` on the machine once per content; slot = the per-machine state object of the Usage view; `on` = the machine name or null for this computer (`onOf(sel)`); space = a Herdr space (`spaces()` gives `SpaceInfo {folder, machine}`); `spaceOfCwd` = the dg-usage helper mapping a session cwd to a space; agy = the Antigravity CLI (`agy usage --json` gives limits); bun = the JS test runner (`bun test`); `herdr-app check <dir>` = Herdr's mod validator (prints "check passed"); plan-usage-all-agents, plan-usage-opus-and-powertools, plan-gallery-marketing, plan-rail-git-tabs, plan-machine-follow = open plans in `docs/tasks/` named in Prerequisites.

## Scope

Repo `/home/dobraga/src/herdr-mods`, branch `main` (the person commits; no PR asked). Touched: dg-usage's page, its pure ledger and window helpers, a new pure `machine.js`, a new byte copy of `machine-io.js`, their tests, the dg-prs copy-identity test (one list entry), dg-usage RECIPE and README. Not touched: both scanner copies, dg-status-bar, dg-skills, the source `machine-io.js`.

Changed ranges (line numbers at `e6e65cb`):
- `dg-usage/mods/dg-usage/ledger.js:153-165` (`spaceOfCwd`, new 4th parameter `machine = ""`) and `:202` (passes `ctx.machine`). behaviour change: yes for a non-empty machine; none with the default (the test `dg-usage/tests/ledger.test.mjs:120-124` stays unchanged).
- `dg-usage/mods/dg-usage/windows.js:115`, `:230` (pass `ctx.machine`). behaviour change: no for this computer.
- `dg-usage/mods/dg-usage/main.js` (460 lines): imports `:11-16`, `init` `:51-67`, `tick`/`refresh`/`scan`/`loadAgy`/`loadNames` `:73-151`, `limitModel`/`computeLimits` `:155-175`, `render` `:212-233`, `sourceLine` `:235-242`, `toolbar` `:244-261`, table name cell `:412`; every other `this.ledger`/`this.agy`/`this.names` read becomes the current slot's. behaviour change: yes.
- `dg-prs/tests/machine-io-copies.test.mjs:8` (add `"dg-usage"` to the list). behaviour change: no.
- `dg-usage/tests/ledger.test.mjs`, `dg-usage/tests/windows.test.mjs`: cases appended. behaviour change: no.
- `dg-usage/RECIPE.md:21-34` (How it behaves: a Machine bullet), `:56-90` (Built from: `machine-io.js`, `machine.js`), `:91-99` (Watch out); `dg-usage/README.md:56-58` (Requirements: python3 on the chosen machine; files are read on that machine). behaviour change: no.
- New files: `dg-usage/mods/dg-usage/machine-io.js` (byte copy of `dg-prs/mods/dg-prs/machine-io.js`), `dg-usage/mods/dg-usage/machine.js`, `dg-usage/tests/machine.test.mjs`.

Prerequisites: HEAD `e6e65cb` (2026-12-13). `git status --short` is empty (no owned path dirty). Tools: `bun` 1.3.11, `python3`, `herdr-app`, `rg`, `cmp`, `git`. Baseline 2026-12-13 (planner): `bun test dg-usage/tests dg-prs/tests dg-skills/tests` exit 0 (130 pass, 0 fail, 15 files); `cmp` of `dg-prs/mods/dg-prs/machine-io.js` with the six copies (dg-agents, dg-inbox, dg-settings, dg-skills, dg-status-bar, dg-tasks): identical; `cmp` of the two scanner copies: identical. This plan adds a seventh copy besides the dg-prs source. Manual steps M1-M4 need a second machine reachable from the picker (the Linux PC with Herdr, python3 and `agy`), and a machine without python3 for M3. Open plans naming owned paths: plan-usage-all-agents, plan-usage-opus-and-powertools, plan-gallery-marketing, plan-rail-git-tabs, plan-machine-follow; what each pins:
- plan-usage-all-agents (checks pass, not archived): its check 5 needs `herdr-app check` passing, `ledger\??\.source`, `from "./windows.js"`, `from "./coverage.js"`, `from "./charts.js"`, `"Coverage"`, `Cost per day`, `Burning now` in main.js, no `"Plan limits"` in main.js, `cmp` of `pace.js` with dg-status-bar's; its check 6 pins dg-usage/README.md layout (line 1 `# Usage`, line 3 a sentence of at most 12 words, line 5 the preview image, 3 to 6 Highlights, `## Install`, `(RECIPE.md)`, no `/home/`, `page tab`, `ctrl-space 7`, no `ctrl-space 8`, `Codex`, `Coverage`) and RECIPE strings (`rereads`, `source: {projects, files, scanner}`, `transcript.jsonl`, `rate_limits`, `byHour`, `windows.js`, `coverage.js`); its check 7 runs every dg-usage and dg-skills test. All kept (V2, V3, V4).
- plan-usage-opus-and-powertools (checks pass, not archived): its check 1 runs `ledger.test.mjs`; its check 3 needs `ledger?.source` in main.js and `rereads`, `source: {projects, files, scanner}` in RECIPE.md. Kept (V2, V3).
- plan-gallery-marketing (checks pass): its check 2 pins the README layout above. Kept (V3).
- plan-rail-git-tabs (draft): its check 5 needs `page tab` in dg-usage/README.md. Kept (V3).
- plan-machine-follow (checks pass): its check 2 `cmp`s the six machine-io.js copies with dg-prs'. This plan does not change any of them and adds a seventh copy (V1, V4).

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 Machine helpers, space matching per machine, helper copy, tests | medium | mid | Create `dg-usage/mods/dg-usage/machine-io.js`; Create `dg-usage/mods/dg-usage/machine.js`; Create `dg-usage/tests/machine.test.mjs`; Modify `dg-usage/mods/dg-usage/ledger.js`; Modify `dg-usage/mods/dg-usage/windows.js`; Modify `dg-usage/tests/ledger.test.mjs`; Modify `dg-usage/tests/windows.test.mjs`; Modify `dg-prs/tests/machine-io-copies.test.mjs` | - | 1 | V1 |
| T2 Usage page runs scanner, agy and names on the chosen machine | medium | strong | Modify `dg-usage/mods/dg-usage/main.js` | T1 | 2 | V2 |
| T3 RECIPE and README machine behaviour | low | mid | Modify `dg-usage/RECIPE.md`; Modify `dg-usage/README.md` | T2 | 3 | V3, V4 |
| T4 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-usage-machine.md` | T1, T2, T3 | 4 | `python3 -I /home/dobraga/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-usage-machine.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

## Checks

```verify
V1: bun test dg-usage/tests/ledger.test.mjs dg-usage/tests/windows.test.mjs dg-usage/tests/machine.test.mjs dg-prs/tests/machine-io-copies.test.mjs && cmp -s dg-prs/mods/dg-prs/machine-io.js dg-usage/mods/dg-usage/machine-io.js && rg -q '"dg-usage"' dg-prs/tests/machine-io-copies.test.mjs && rg -q 'test\("spaceOfCwd: spaces of the chosen machine only, its home for an empty folder' dg-usage/tests/ledger.test.mjs && rg -q 'test\("shares: a remote session lands in its remote space' dg-usage/tests/windows.test.mjs && rg -q 'test\("usageFor: status bar data of another machine is dropped' dg-usage/tests/machine.test.mjs && rg -q 'test\("agentsOn: this computer keeps addresses without a machine prefix' dg-usage/tests/machine.test.mjs && rg -q 'test\("machineLabel: this computer and a named machine' dg-usage/tests/machine.test.mjs && rg -q 'test\("slotOf: one state per machine, created empty' dg-usage/tests/machine.test.mjs
V2: D=dg-usage/mods/dg-usage; herdr-app check $D 2>&1 | grep -q 'check passed' && rg -q 'from "./machine-io.js"' $D/main.js && rg -q 'from "./machine.js"' $D/main.js && rg -q 'pythonRunner\(' $D/main.js && rg -q 'readOn\(' $D/main.js && rg -qF 'space-folders.machine' $D/main.js && rg -qF '"-I"' $D/main.js && rg -q 'agy", \["usage", "--json"\]' $D/main.js && rg -q 'ledger\??\.source' $D/main.js && rg -q 'from "./windows.js"' $D/main.js && rg -q 'from "./coverage.js"' $D/main.js && rg -q 'from "./charts.js"' $D/main.js && rg -qF '"Coverage"' $D/main.js && rg -qF 'Cost per day' $D/main.js && rg -qF 'Burning now' $D/main.js && ! rg -qF '"Plan limits"' $D/main.js && rg -q 'slot, on' $D/main.js && cmp -s $D/pace.js dg-status-bar/mods/dg-status-bar/pace.js && git diff --quiet e6e65cb -- dg-usage/mods/dg-usage/usage-scan.py dg-skills/mods/dg-skills/usage-scan.py dg-prs/mods/dg-prs/machine-io.js
V3: f=dg-usage/README.md; head -1 $f | rg -q '^# Usage$' && sed -n 3p $f | rg -q '^[A-Z][^*#!\[`]{8,100}\.$' && [ "$(sed -n 3p $f | wc -w)" -le 12 ] && sed -n 5p $f | rg -q '^!\[[^]]+\]\(preview\.png\)$' && n=$(sed -n '/^## Highlights$/,/^## [^H]/p' $f | rg -c '^- \*\*[^*]{3,48}\*\* ') && [ "$n" -ge 3 ] && [ "$n" -le 6 ] && rg -q '^## Install$' $f && rg -qF '(RECIPE.md)' $f && ! rg -q '/home/|/Users/' $f && rg -qi 'page tab' $f && rg -qF 'ctrl-space 7' $f && ! rg -qF 'ctrl-space 8' $f && rg -qF 'Codex' $f && rg -qF 'Coverage' $f && rg -qi 'chosen machine' $f && R=dg-usage/RECIPE.md && rg -qi 'rereads' $R && rg -qF 'source: {projects, files, scanner}' $R && rg -qF 'transcript.jsonl' $R && rg -qF 'rate_limits' $R && rg -qF 'byHour' $R && rg -qF 'windows.js' $R && rg -qF 'coverage.js' $R && rg -qF 'space-folders.machine' $R && rg -qF 'machine-io.js' $R && rg -qF 'machine.js' $R && rg -qF 'python3 is not installed there' $R && rg -qF '~/.cache/herdr-usage/ledger.json' $R
V4: bun test dg-usage/tests dg-prs/tests dg-skills/tests && for m in dg-agents dg-inbox dg-settings dg-skills dg-status-bar dg-tasks dg-usage; do cmp -s dg-prs/mods/dg-prs/machine-io.js $m/mods/$m/machine-io.js || exit 1; done && cmp -s dg-usage/mods/dg-usage/usage-scan.py dg-skills/mods/dg-skills/usage-scan.py
```

## Decisions

1. **One slot per machine (T1 `slotOf`, T2).** `slotOf(slots, on)` returns `slots[on ?? ""]`, creating `{ledger: null, scanAt: 0, scanning: false, rescan: false, scanError: null, agy: {rows: null, okAt: 0, error: null, missing: false}, agyAt: 0, agyBusy: false, names: {}, home: null}` on first use (same fields as today's view (`main.js:55-62`), moved into the slot). The view holds `this.slots = {}` instead of the per-view fields at `main.js:55-62` (`period`, `group`, `provider`, `wasShown`, `seen` stay on the view). `scan`, `loadAgy` and `loadNames` take `(slot, on, ...)`, captured when they start, and write only into that slot; `render` reads `slotOf(this.slots, onOf(shared("space-folders.machine")))`. So a result that lands after a switch goes to its own machine and never shows on another, and a slow remote scan never blocks this computer's (each slot has its own `scanning` flag; `SCAN_TIMEOUT_MS` 180 s at `main.js:19` stays). `refresh` and the rescan recursion (`scan(true)`) receive the captured `(slot, on)` too; the Refresh button captures the current slot and machine at click time; nothing re-reads the machine after an `await`.
2. **Switch detection (T2).** `tick` (every 2 s, `main.js:65`, `:74-81`) compares `onOf(shared("space-folders.machine")) ?? ""` with `this.seen` only after its `if (!shown) return` (`main.js:78`), so a switch made while another view is shown still rescans on the first shown tick; on a change it sets `this.seen` and calls `refresh(cx, false)` for the new slot: the scan always runs (`--max-age 60`, so a cache younger than 60 s on that machine is reused), names always reload, agy runs when that slot's `agyAt` is 10 minutes old or never set (a new machine runs it at once). The 10-minute timer uses the current slot's `scanAt`. This mirrors dg-status-bar's mismatch-triggers-refresh (`dg-status-bar/mods/dg-status-bar/main.js:902-905`). `this.seen` is a view field set in `init` to the current machine key (`onOf(shared("space-folders.machine")) ?? ""`); in `tick` the machine-mismatch branch is `if` and the 10-minute timer branch is `else if`, so a switch refreshes once.
3. **Scanner on a remote through `pythonRunner`; local unchanged (T2).** When `on` is null, `scan` runs exactly today's `exec("python3", ["-I", `${appHome()}/mods/dg-usage/usage-scan.py`, "--max-age", force ? "0" : "60"], { timeout: SCAN_TIMEOUT_MS })` (`main.js:101-102`). It must not use `pythonRunner`'s local branch, which drops `-I` (`dg-prs/mods/dg-prs/machine-io.js:72`), and it must not call `sh`/`readOn` locally (Windows has no `sh`). When `on` is a name: `const run = await pythonRunner(exec, readTextFile, on, `${appHome()}/mods/dg-usage/usage-scan.py`, (this.helpers ??= {}))`, then `run(["--max-age", force ? "0" : "60"], { timeout: SCAN_TIMEOUT_MS })` (same pattern as `dg-prs/mods/dg-prs/main.js:87-90`). Errors, both paths: last stderr line or `exit <code>` as today (`main.js:103`); the slot's `scanError` is shown as `Scan failed on <label>: <error>`.
   - Remote cache: no `--cache` argument. The scanner's default is `Path.home() / ".cache" / "herdr-usage" / "ledger.json"` (`dg-usage/mods/dg-usage/usage-scan.py:262-264`) evaluated on the machine that runs it, and `PY` does `cd "$HOME"` (`machine-io.js:7`), so each machine keeps its own cache in its own home. Nothing on this computer caches a remote ledger except the slot in memory.
   - Remote without python3: `PY` exits 127 with `python3 is not installed there` (`machine-io.js:7`); that line is the scan error. No fallback to local data.
   - Staging cost: the scanner is 64751 bytes (`wc -c`, 2026-12-13), so the first run on a machine (and after a scanner change) writes 6 chunks of 12288 bytes (`CHUNK`, `machine-io.js:5`) plus 2 shell calls; later runs check `[ -s file ]` once per view lifetime (`pythonRunner` caches the staged path per machine, `machine-io.js:73`).
4. **Scanner and the dg-skills byte copy (no task).** The scanner is not edited, so `dg-skills/mods/dg-skills/usage-scan.py` stays identical (V2 `git diff --quiet e6e65cb`, V4 `cmp`). Staging copies the text unchanged; the staged file is named `usage-scan-<fnv1a>.py` from the text, and its `SCANNER_ID` is the sha256 of its own bytes (`usage-scan.py:172`). The scanner already uses `pathlib` and `Path.home()` throughout (`usage-scan.py:250-276`), writes its cache with `Path.replace` (`:1446-1452`, works on Windows), so it assumes no POSIX layout; on a remote it runs on that machine's OS.
5. **agy on the machine (T2).** `loadAgy(slot, on)` runs `exec("agy", ["usage", "--json"], on ? { timeout: AGY_TIMEOUT_MS, on } : { timeout: AGY_TIMEOUT_MS })` (the status bar passes `on` the same way, `dg-status-bar/mods/dg-status-bar/main.js:182`); exit 127 or a not-found error still means `missing` (`main.js:120`, `:126`). dg-usage keeps its own command (`usage --json`), not the status bar's `-p /usage` form.
6. **Session names on the machine (T1 `agentsOn`, T2).** `agentsOn(list, on)`: `on` null keeps agents whose `address` has no `/`; a name keeps those whose address starts with `<name>/` (`agentsOn(list, on)` is a new per-mod copy, since mods are installed separately and cannot import each other; unlike `dg-status-bar/mods/dg-status-bar/machine-env.js:15-16` and `dg-agents/.../machine.js:5`, it returns only agents without a machine prefix when `on` is null, this computer). This also fixes today's loader, which takes remote agents too and reads their pids in local files (`main.js:136`). For each agent: `hc(["get", a.address, "--json"])` → `foreground.pid` (unchanged); then local: `readTextFile(`${home()}/.claude/sessions/${pid}.json`)` as today; remote: `readOn(exec, on, `.claude/sessions/${pid}.json`)` (null when missing). That `hc get` answers for a remote address is [UNVERIFIED]: Manual M4 checks it; on failure the existing `catch` keeps id-based names (`main.js:146-148`).
7. **Spaces and home of the chosen machine (T1, T2).** `SpaceInfo.folder` is "where its new terminals start (on its machine; empty: that machine's home)" and `machine` is null for this computer (`dg-usage/mods/dg-usage/gpui-kit.d.ts:22503-22506`). `spaceOfCwd(cwd, spaces, home = "", machine = "")` skips a space when `(s?.machine ?? "") !== (machine ?? "")` (today it skips every space with a machine, `ledger.js:158`). `ctx = { spaces: spaces(), home: on ? (slot.home ?? "") : home(), machine: on ?? "", names: slot.names }`; the four callers (`ledger.js:202`, `windows.js:115`, `:230`, `main.js:412`) pass `ctx.machine`. The remote home comes from one `sh(exec, on, 'printf %s "$HOME"')` per slot, run at the start of `loadNames` when `slot.home` is null (stdout trimmed; on failure stays null, so a folder-less remote space matches nothing and its sessions show as `Other`). `loadNames` awaits the remote home first, then runs the names loop; until the first `loadNames` finishes, a remote session whose space has no folder shows under `Other`. Rejected: deriving it from `ledger.source.projects`, which the scanner `resolve()`s (`usage-scan.py:274`), so a symlinked home would break it. `sourceLine` uses `ctx.home` for the `~` form.
8. **Status bar limits only for the same machine (T1 `usageFor`, T2).** dg-status-bar tags `usage.data` with `machine: on ?? ""` (`dg-status-bar/mods/dg-status-bar/main.js:387-389`). `usageFor(ud, on)` returns `ud` when `(ud?.machine ?? "") === (on ?? "")`, else `{}`. `limitModel` uses `usageFor(shared("usage.data") ?? {}, on)`; its cache key (`main.js:158`) adds `on ?? ""` and the slot's `ledger`, `agy`, `agyBusy`. When the data is dropped, Claude's limits `why` is `the status bar has not read <label> yet`.
9. **Machine label (T1 `machineLabel`, T2).** `machineLabel(on)` = `this computer` for null, else the name. The toolbar shows a dim `on <label>` text just before the `Scanned …` status (`main.js:255-256`), on both this computer and a remote; scan errors read `Scan failed on <label>: …`. The implementer matches the style of the neighbouring toolbar and error lines in `main.js` (the dim 11px status text, the red 12px scan error line); manual steps M1-M3 are the check. `machineLabel` duplicates dg-settings' wording on purpose, as a per-mod copy, lowercase `this computer`.
10. **machine-io.js as a seventh copy besides the dg-prs source (T1).** `dg-usage/mods/dg-usage/machine-io.js` is `cp` of `dg-prs/mods/dg-prs/machine-io.js`, never edited here; `dg-prs/tests/machine-io-copies.test.mjs:8` gains `"dg-usage"`. `mod.json` (`{"place": "none", "title": "Usage"}`) has no file list, so nothing to register. `machine.js` imports nothing; `main.js` imports `onOf`, `sh`, `readOn`, `pythonRunner` from `./machine-io.js`.
11. **Windows as this computer.** With a remote picked, this computer only reads the scanner's text (`readTextFile` of `${appHome()}/mods/dg-usage/usage-scan.py`, the path dg-prs and dg-status-bar already build the same way, `dg-prs/mods/dg-prs/main.js:87`) and sends it over `exec` with `on`; it needs no local Python and no local `sh`. The staged name uses `localPath.split("/").pop()` (`machine-io.js:76`), and the suffix `/mods/dg-usage/usage-scan.py` is built with `/`, so a backslash `appHome()` still yields `usage-scan.py`. All paths in a remote ledger are that machine's (POSIX on the Linux PC). The local scan on Windows is unchanged; that it works there today is [UNVERIFIED] (Manual M2; Open question 2).

## Alternatives considered

- Clear the page and keep one state on each switch: rejected; a late result from the old machine would land on the new one, and switching back costs a full wait (Decision 1).
- A dg-usage-only remote runner: rejected; the request asks to reuse `machine-io.js`, and the copy test guards one implementation.
- Pass `--cache` with a per-machine path on this computer: rejected; the scanner writes its cache on the machine that runs it, so a local path has no meaning there, and its default already sits in that machine's home.
- Change `PY` to run `python3 -I`: rejected for this plan; it is the source of truth for seven mods (plan-machine-follow), and the staged folder holds only `<stem>-<hash>.py` files, so no stdlib module can be shadowed.
- Fetch the remote home from `ledger.source.projects`: rejected (Decision 7).
- Read `shared("usage.data").agy` instead of running agy: rejected; dg-usage must work without dg-status-bar (`main.js:114`).

## Non-goals

dg-skills following the picker; a local Windows Python fallback (`py -3`); local Windows space matching for `\` paths (`spaceOfCwd` compares with `/`, `ledger.js:159-161`; unchanged from today, and remote ledgers carry POSIX paths); devcontainers; scanning several machines at once or a combined view; changing the scanner or `machine-io.js`; dg-status-bar changes.

## Risk details

- Remote runs go through `PY` without `-I` (`machine-io.js:7`): `PYTHON*` variables on that machine apply [ACK].
- Cache churn: if the staged copy's bytes differ from the PC's own installed scanner (version skew or CRLF from a Windows checkout), the two alternate cache keys (`SCANNER_ID`, `usage-scan.py:172`), and each switch rereads 30 days (cold scan 11.8 s here, plan-usage-all-agents As built T2) [ACK]; Manual M1 compares `ledger.source.scanner` (shown on the source line) with the PC's own copy.
- `hc get` for a remote address [UNVERIFIED]; Manual M4.

## Rollback

`git revert` the task commits. Remote machines keep a staged `~/.cache/herdr-mods/usage-scan-<hash>.py` and their own scanner cache; both are harmless (the next stage of another version removes older copies, `machine-io.js:64`).

## Context

- `dg-usage/mods/dg-usage/main.js:11` imports from `herdr`; `:55-62` per-view state; `:65` 2 s tick; `:74-93` tick and refresh; `:95-112` scan (`python3 -I`, `--max-age`); `:115-131` loadAgy (`agy usage --json`); `:134-151` loadNames (local `~/.claude/sessions/<pid>.json`); `:155-175` limitModel and computeLimits (read `shared("usage.data")` with no machine check); `:212-233` render (`ctx = { spaces: spaces(), home: home(), names }`); `:235-242` sourceLine; `:244-261` toolbar; `:412` table space name.
- `dg-usage/mods/dg-usage/ledger.js:153-165` spaceOfCwd (skips spaces with a machine, `:158`); `:202` groupBy call. `windows.js:115`, `:230` other callers.
- `dg-usage/mods/dg-usage/usage-scan.py:172` SCANNER_ID; `:250-276` args with `Path.home()` defaults (`--cache` `:262-264`); `:1446-1452` cache write with `Path.replace`; file size 64751 bytes.
- `dg-prs/mods/dg-prs/machine-io.js:3` source-of-truth line; `:5-7` CHUNK, STAGE_DIR, PY; `:34` sh; `:36-41` readOn; `:60-67` stageOn; `:70-85` pythonRunner (local branch without `-I` `:72`); `dg-prs/main.js:83-99` its use with a per-machine detail cache.
- `dg-status-bar/mods/dg-status-bar/main.js:182` agy with `on`; `:382-389` refresh with `machineOn` and `usage.data.machine`; `:902-905` mismatch triggers refresh; `machine-env.js:3`, `:15-16` machineOn, agentsOn.
- `dg-skills/mods/dg-skills/main.js:152` runs its scanner copy locally only.
- `dg-prs/tests/machine-io-copies.test.mjs:8` the six copies.
- `dg-usage/mods/dg-usage/gpui-kit.d.ts:22495-22521` SpaceInfo and `spaces()`; `:22371-22375` exec: 8 MiB output, `on` runs through herdr-core in that machine's home (the ledger is about 1.2 MB, plan-usage-all-agents As built T2, so a remote ledger fits on stdout); Herdr runs at most 16 programs at once per machine (`docs/tasks/plan-exec-limit.md:13`); a remote Usage refresh starts at most 3 at once (scan, agy, the sequential names loader).
- `docs/tasks/lessons.md:20` run every mod's tests after editing a byte-copied file.

## Task detail

### T1 Machine helpers, space matching per machine, helper copy, tests

1. `cp dg-prs/mods/dg-prs/machine-io.js dg-usage/mods/dg-usage/machine-io.js`; add `"dg-usage"` to the list at `dg-prs/tests/machine-io-copies.test.mjs:8` (alphabetical order).
2. `dg-usage/mods/dg-usage/machine.js` (pure, no imports), exports with JSDoc: `slotOf(slots, on)` (Decision 1), `usageFor(ud, on)` (Decision 8), `agentsOn(list, on)` (Decision 6), `machineLabel(on)` (Decision 9).
3. `spaceOfCwd(cwd, spaces, home = "", machine = "")` per Decision 7; `ledger.js:202`, `windows.js:115`, `windows.js:230` pass `ctx.machine`.
4. Tests, names exactly as V1: `dg-usage/tests/machine.test.mjs` (`slotOf`: same object on a second call, separate objects for `null` and `"pc"`, the empty shape; `usageFor`: kept for the same machine incl. missing tag vs null, `{}` for another; `agentsOn`: local keeps `t1`, drops `pc/t1`; `"pc"` keeps `pc/t1`, drops `t1` and `pcx/t1`; `machineLabel`); `ledger.test.mjs` appends `spaceOfCwd: spaces of the chosen machine only, its home for an empty folder` (a remote space with `machine: "pc"` matches only with `machine` `"pc"`; a remote space with an empty folder matches under the given remote home; a local space is skipped for `"pc"`); `windows.test.mjs` appends `shares: a remote session lands in its remote space` (ctx with `machine: "pc"` and a remote space; with `machine: ""` the same session goes to `Other`). Existing tests unchanged. Run V1 and `bun test dg-usage/tests dg-prs/tests dg-skills/tests`.

### T2 Usage page runs scanner, agy and names on the chosen machine

1. Imports: `onOf`, `sh`, `readOn`, `pythonRunner` from `./machine-io.js`; `slotOf`, `usageFor`, `agentsOn`, `machineLabel` from `./machine.js`.
2. Slots and switch detection per Decisions 1 and 2 (compare and set `this.seen` after the not-shown return); scan per Decision 3 (local branch byte-for-byte today's arguments); agy per Decision 5; names and remote home per Decisions 6 and 7; status bar data per Decision 8; label and error text per Decision 9. Every read of `this.ledger`, `this.agy`, `this.agyBusy`, `this.names`, `this.scanAt`, `this.scanning`, `this.scanError` moves to the current slot (toolbar, render, limitModel, computeLimits, costPerDay, table, sourceLine).
3. Keep the header comment accurate (add one sentence: everything follows `shared("space-folders.machine")`). Keep the V2 pins.
4. Run V2 and `bun test dg-usage/tests`. Report "validated by checks only, NOT tested live".

### T3 RECIPE and README machine behaviour

1. `RECIPE.md`: How it behaves gets a **Machine** bullet: follows `shared("space-folders.machine")`; on a remote the scanner is staged through `machine-io.js` (`pythonRunner`) and run there with its default cache `~/.cache/herdr-usage/ledger.json` on that machine; agy and the names loader (`readOn`) run there; spaces of that machine with its home; status bar limits used only when `usage.data.machine` matches; one state per machine, results never cross; the `on <label>` text; a remote without python3 shows `python3 is not installed there`; local runs stay `python3 -I`. Built from lists `machine-io.js` (byte copy of dg-prs', never edit here, checked by `dg-prs/tests/machine-io-copies.test.mjs`) and `machine.js` (pure helpers, `tests/machine.test.mjs`). Watch out: remote runs lack `-I`; a staged scanner that differs from the machine's own copy alternates cache keys; remote names depend on `hc get`. Keep every string V3 pins.
2. `README.md` Requirements (`:56-58`): python3 is needed on the chosen machine (the server picker), and the files are read on the chosen machine. Keep lines 1-5, Highlights count and every V3 pin.
3. Run V3 and V4.

## Test cases

- T1: V1 cases (happy path and edges listed in its Task detail) plus every existing dg-usage, dg-prs and dg-skills test.
- T2: n/a: gpui-kit cannot render outside Herdr; V2 checks the mod loads, wires the helpers and keeps the pins; the logic it relies on is tested in T1. The stale-write guard is pinned by V2's `slot, on` grep and checked by manual step M2.
- T3: V3 doc pins and V4 full regression.

## Manual steps

- M1: on Windows, pick the Linux PC in the server picker, open Usage: toolbar says `on <PC name>`; Provider filter lists Claude and Antigravity; Antigravity limits from the PC's agy; sessions grouped by the PC's spaces; Coverage lists the PC's providers; the source line's scanner id matches the PC's own `usage-scan.py` (else note the cache churn risk).
- M2: switch to this computer: `on this computer`, only local Claude, no remote session or space; switch back: the PC's ledger shows at once, then rescans.
- M3: pick a machine without python3: `Scan failed on <name>: python3 is not installed there`, nothing from another machine.
- M4: on the PC, a live Claude session in the session table shows its terminal name (else `hc get` does not answer for remote addresses; ids show).

## Todo

- [x] T1 machine helpers, spaces per machine, helper copy, tests (V1)
- [x] T2 page follows the chosen machine (V2)
- [x] T3 RECIPE and README; full regression (V3, V4)
- [ ] M1 remote PC data and label seen live
- [ ] M2 switching back and forth, no mixing
- [ ] M3 missing python3 message
- [ ] M4 remote session names

## As built

## Baseline
```text
e6e65cbe603869d921c9c43bd5dafc023918e2a0
?? docs/tasks/plan-usage-machine.md
```

## As built

- T1: no deviation. `usageFor(undefined, null)` returns `undefined`; callers pass `shared("usage.data") ?? {}`.
- T2: validated by build/tests only, NOT tested live. The limits cache key also includes the remote home (so space splits update when the home is read); `computeLimits`, `sourceLine`, `toolbar`, `costPerDay`, `shareCard` and `table` now take the slot.
- T3: docs follow the code; remote names depend on `hc get`, not verified live.
Planner: opus/high, 163059 tokens, explorers 6, follow-ups 0, consult 0, plan-review 0/9/4 (round 1; round 2 not run).
