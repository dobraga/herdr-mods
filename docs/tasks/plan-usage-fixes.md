# Plan: Fix Usage render crashes, Antigravity PATH, space labels, and filter layout

Status: checks pass (V1, V2, V3, V4, owns) on 2026-12-15; validated by checks only, NOT tested live.

## Goal

Usage renders without QuickJS interrupt crashes, resolves Antigravity (`agy`) on remote machines with minimal `PATH`s (in Usage and the status bar), labels unnamed spaces from their folder, and places each filter beside what it controls.

## Approach

Filter daily totals in place, cache daily/totals/share data by calendar day, scan coverage once, pass model filters directly into burning-now, and stabilize the spaces list by signature. Resolve remote `agy` through a shared POSIX shell wrapper while keeping local execution direct. Label unnamed spaces from their folder basename (preferring named spaces on ties), add spaces to the limit cache key, and group controls by scope.

```mermaid
flowchart TD
  TB["Top toolbar: Provider (global)"] --> LIM["Plan limits: headlines, timelines, curves"]
  LIM --> DAY["30-day history: Tokens/day & Cost/day"]
  DAY --> PBAR["Period bar: Today | 7 days | 30 days"]
  PBAR --> TOT["Totals row + unpriced note + Token/Cost share"]
  TOT --> GBAR["Group by bar: Space | Session | Model | Skill | Provider"]
  GBAR --> TBL["Usage table (multi-provider badge for mixed spaces)"]
  TBL --> COV["Coverage card + source line"]
```

- Cache page views by calendar day instead of minute (live timestamps still refresh). Alternative: micro-caches per minute. Rejected: minute invalidation only caught midnight rollovers while colliding with limit recalculation.
- Put the remote `agy` wrapper in shared `machine-io` and sync copies. Alternative: inline wrappers in both mods. Rejected: breaks single source of truth used for `herdr-tasks` and `python3`.
- Derive unnamed space labels from folder basename and prefer named spaces on ties. Alternative: drop unnamed spaces into "Other". Rejected: most Herdr spaces are unnamed by default.
- Move the 30-day daily charts above `Period`. Alternative: keep them below `Period` with a note. Rejected: every card under `Period` should respond to `Period`.

## Steps

- T1 Add shared `agy` remote wrapper, sync copies, update status bar
- T2 Fix pure ledger, coverage, and window helpers with unit tests
- T3 Cache Usage renders, stabilize spaces, fix `agy` and relocate filters

## Tests

- V1 Shared `agy` wrapper, synced copies, and status bar pass checks
- V2 Pure ledger, coverage, and window fixes pass unit tests
- V3 Usage page caches, `agy` call, space signature, and layout pass checks
- V4 Full mod test suites, copy checks, and open-plan pins pass
- Manual: restart Herdr, open Usage remotely across 2+ minute ticks and rapid filter clicks; confirm zero `interrupted` errors.
- Manual: confirm Antigravity limits appear in status bar and Usage remotely, and still work locally on Windows.
- Manual: confirm unnamed spaces show their folder name (e.g. `herdr-mods`), and mixed-provider spaces show color squares plus `Mixed`.
- Manual: confirm `Provider` is in the top bar, 30-day charts sit above `Period`, `Period` updates totals/share/table, and `Group by` sits above the table.

## Risks

- Local Linux without `~/.local/bin` on `PATH` still calls `agy` directly so Windows stays unaffected.
- Moving 30-day charts above `Period` changes their vertical order (trivially reversible).

## Open questions

- Derive unnamed (`named: false`) space labels from folder basename (home basename if empty), preferring named spaces on ties? Default: yes.
- Show each provider's color square plus `Mixed` for multi-provider space rows when `Provider` is `All`? Default: yes.
- Move fixed 30-day daily charts above `Period` so nothing under `Period` ignores it? Default: yes.

# Spec

Terms: Herdr / herdr-app = the desktop terminal app the mods run in (`herdr-app check <dir>` validates a mod and prints "check passed"); QuickJS = the embedded JS runtime executing Herdr mods with a per-render interrupt instruction budget; dg-usage = the Usage page mod (`dg-usage/mods/dg-usage`); dg-status-bar = the workspace status bar mod (`dg-status-bar/mods/dg-status-bar`); machine-io = `dg-prs/mods/dg-prs/machine-io.js`, the source-of-truth helper synced byte-identically into 7 other mods (`dg-agents`, `dg-inbox`, `dg-settings`, `dg-skills`, `dg-status-bar`, `dg-tasks`, `dg-usage`); agy = the Antigravity CLI binary (`~/.local/bin/agy` or `~/.gemini/antigravity-cli/bin/agy`); on = Herdr's target machine name (`null` or `""` for local computer, string for remote `herdr-core serve`); ledger = JSON output of `usage-scan.py` (`days`, `sessions`, `skills`, `providers`, `limits`, `source`); pm / pageModel = cached period/day view model in `dg-usage/mods/dg-usage/main.js`; lm / limitModel = cached limit/timeline/curve model in `dg-usage/mods/dg-usage/main.js`; rawCache = module-level `WeakMap` in `dg-usage/mods/dg-usage/windows.js` caching parsed hour buckets per ledger object and spaces array reference; spaceCache = module-level `WeakMap` in `dg-usage/mods/dg-usage/ledger.js` caching `spaceOfCwd` lookups per spaces array reference; named = boolean field on Herdr `spaces()` entries (`false` when the user never renamed the space so `s.name` tracks the live terminal title/cwd); bun = JS test runner at `$HOME/.bun/bin/bun` (v1.3.11); open plans = unarchived plans in `docs/tasks/` overlapping owned paths (`plan-browser-via-main-pc`, `plan-dashboard-v2`, `plan-exec-limit`, `plan-fork-upstream-sync`, `plan-gallery-marketing`, `plan-inbox-task-approvals`, `plan-live-ports`, `plan-machine-follow`, `plan-perf-resources`, `plan-powertools-learnings`, `plan-rail-git-tabs`, `plan-rail-layout`, `plan-rail-layout-defaults`, `plan-settings-restructure`, `plan-settings-rework`, `plan-tasks-detail-look`, `plan-usage-all-agents`, `plan-usage-chart-style`, `plan-usage-machine`, `plan-usage-opus-and-powertools`, `plan-visual-polish-explorer-skills-inbox`, `plan-workflow-canvas`).

## Scope

Repo `/home/dobraga/src/herdr-mods`, branch `main` (the user commits; no PR asked).

Touched files and changed ranges (line numbers at HEAD `416b3d6`):
- `dg-prs/mods/dg-prs/machine-io.js:7-9` (add `AGY` POSIX shell wrapper constant) and `:86-87` (add `agyOn` export). behaviour change: yes (adds remote `PATH`-fallback helper for `agy`).
- `dg-agents/mods/dg-agents/machine-io.js:1-87`, `dg-inbox/mods/dg-inbox/machine-io.js:1-87`, `dg-settings/mods/dg-settings/machine-io.js:1-87`, `dg-skills/mods/dg-skills/machine-io.js:1-87`, `dg-status-bar/mods/dg-status-bar/machine-io.js:1-87`, `dg-tasks/mods/dg-tasks/machine-io.js:1-87`, `dg-usage/mods/dg-usage/machine-io.js:1-87` (byte-identical copies of `dg-prs/mods/dg-prs/machine-io.js`). behaviour change: no (unused in 5 mods; used by `dg-status-bar` and `dg-usage`).
- `dg-prs/tests/machine-io.test.mjs:1-5` (import `AGY`, `agyOn`) and `:110-114` (append `agyOn` and `AGY` shell-resolution tests). behaviour change: no.
- `dg-status-bar/mods/dg-status-bar/main.js:36` (import `agyOn`) and `:180-185` (`fetchAgyUsage` calls `agyOn`). behaviour change: yes (remote `on` resolves `agy` via POSIX `sh -c` fallback; local `!on` unchanged).
- `dg-usage/mods/dg-usage/ledger.js:21-25` (`PROVIDER_ORDER`, `providerRank`), `:114-134` (`dailyByProvider` 4th optional `provider = "all"` param), `:175-208` (`spaceLabel` export and `spaceOfCwd` tie-break + `named: false` labeling), `:211-248` (`groupBy` space multi-provider tracking). behaviour change: yes.
- `dg-usage/mods/dg-usage/coverage.js:25-60` (single-pass pre-aggregation of `ledger.sessions` and `ledger.days` before the providers loop). behaviour change: no (identical output, O(S + D) instead of O(P * (S + D))).
- `dg-usage/mods/dg-usage/windows.js:277-281` (`burningNow` 6th optional `models = null` param forwarded to `shares`). behaviour change: yes (backwards-compatible default `null`).
- `dg-usage/tests/ledger.test.mjs:1-3` (import `spaceLabel`), `:220-224` (append tests for `dailyByProvider` provider filter, `spaceOfCwd`/`spaceLabel` `named: false` + tie-break, and multi-provider `groupBy("space")`). behaviour change: no.
- `dg-usage/tests/coverage.test.mjs:50-53` (append single-pass `sessions` access count test). behaviour change: no.
- `dg-usage/tests/windows.test.mjs:260-264` (append `burningNow` `models` filter without ledger cloning and `shares` with `named: false` space test). behaviour change: no.
- `dg-usage/mods/dg-usage/main.js:14-19` (import `dayKey`, `agyOn`), `:125-141` (`loadAgy` uses `agyOn`), `:172-197` (`spacesSig`, `limitModel` includes `sig`, `pageModel` keys on `dayKey` and caches `days`/`tot`/`share`), `:215-222` (`burningNow` called on `ledger` with `models`, removing session clone), `:249-305` (stabilize `ctx.spaces`, relocate `Period` and `Group by`, move `dailyCard` above `periodBar`), `:377-450` (`totalsRow`, `dailyCard`, `shareCard` consume cached `pageModel` slices), `:460-509` (multi-provider `provCell` in `table`). behaviour change: yes.

Not touched: `usage-scan.py` (either copy), `pace.js`, `charts.js`, `machine.js`, `agy-limits.js`, `dg-usage/RECIPE.md`, `dg-usage/README.md`, `NOTICE`, or any other mod's logic.

Prerequisites: HEAD `416b3d6` (2026-12-15, branch `main`); `git status --short` is clean for all owned paths; tools `$HOME/.bun/bin/bun` (1.3.11), `$HOME/.local/bin/herdr-app`, `sh`, `rg`, `cmp`, `awk`, `bash`; baseline 2026-12-15: `bun test dg-usage/tests` (66 pass, 0 fail, 9 files), `bun test dg-status-bar/tests` (106 pass, 0 fail, 14 files), `bun test dg-prs/tests` (22 pass, 0 fail, 3 files), `herdr-app check dg-usage/mods/dg-usage` and `herdr-app check dg-status-bar/mods/dg-status-bar` both printed "check passed"; overlapping open plans in `docs/tasks/`: plan-browser-via-main-pc, plan-dashboard-v2, plan-exec-limit, plan-fork-upstream-sync, plan-gallery-marketing, plan-inbox-task-approvals, plan-live-ports, plan-machine-follow, plan-perf-resources, plan-powertools-learnings, plan-rail-git-tabs, plan-rail-layout, plan-rail-layout-defaults, plan-settings-restructure, plan-settings-rework, plan-tasks-detail-look, plan-usage-all-agents, plan-usage-chart-style, plan-usage-machine, plan-usage-opus-and-powertools, plan-visual-polish-explorer-skills-inbox, plan-workflow-canvas.

Overlap pin details:
- `plan-usage-all-agents` (checks pass, unarchived): check 4 pins 8 test names across `ledger.test.mjs`, `windows.test.mjs`, `coverage.test.mjs`; check 5 pins `herdr-app check`, `ledger?.source`, `windows.js`/`coverage.js`/`charts.js` imports, `"Coverage"`, `Cost per day`, `Burning now`, `! "Plan limits"`, `cmp pace.js` — all kept and re-run in V4.
- `plan-usage-machine` (unarchived): check 1 passes at HEAD and pins `ledger`/`windows`/`machine`/`machine-io-copies` tests and `cmp` of all 7 `machine-io.js` copies — kept and re-run in V4. Check 2 pins `agy", ["usage", "--json"]` in `dg-usage/mods/dg-usage/main.js` and `git diff --quiet e6e65cb -- ... dg-prs/mods/dg-prs/machine-io.js` — intentionally superseded by Requirement 2 (`agyOn` in `machine-io.js`). Check 4 already fails at HEAD due to pre-existing drift between `dg-usage/mods/dg-usage/usage-scan.py` and `dg-skills/mods/dg-skills/usage-scan.py` (untouched here), so V4 excludes `dg-skills/tests`, the `usage-scan.py` `cmp`, and `plan-usage-machine:V4`.
- `plan-usage-chart-style` (checks pass, unarchived): check 1 pins `windows.test.mjs` names and exports — kept. Check 3 pins `burningNow(own, r.agent, now, ctx, 1)` in `dg-usage/mods/dg-usage/main.js` — intentionally superseded by Requirement 1 (`burningNow(ledger, r.agent, now, ctx, 1, models)` without cloning `ledger.sessions`). All other check 3 assertions (`area(t, `, `areaPoints(`, `dayCount(`, `dayCols`, `"last hour"`, `Burning now`, `· ends at`, `· resets`, `Cost per day`, `"Coverage"`) are kept.
- `plan-usage-opus-and-powertools` (checks pass): check 3 pins `ledger?.source` in `dg-usage/mods/dg-usage/main.js` — kept and re-run in V4.
- `plan-machine-follow`, `plan-exec-limit`, `plan-perf-resources`, `plan-powertools-learnings`, `plan-browser-via-main-pc`, `plan-inbox-task-approvals`, `plan-settings-restructure`, `plan-settings-rework`, `plan-tasks-detail-look`, `plan-visual-polish-explorer-skills-inbox`, `plan-workflow-canvas`: pin `bun test dg-prs/tests/machine-io.test.mjs`, `cmp` of `machine-io.js` copies, and `from "./machine-io.js"` in `dg-status-bar/mods/dg-status-bar/main.js` — all kept and re-run in V1/V4.
- `plan-dashboard-v2`, `plan-fork-upstream-sync`, `plan-gallery-marketing`, `plan-live-ports`, `plan-rail-git-tabs`, `plan-rail-layout`, `plan-rail-layout-defaults`: reference `dg-status-bar/mods/dg-status-bar/main.js` or `dg-usage/mods/dg-usage/main.js` unrelated to `fetchAgyUsage` or these filter/cache lines — unaffected.

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 Add `AGY`/`agyOn` in `machine-io.js`, sync all 7 copies, update `dg-status-bar` and tests | low | cheap | Modify `dg-prs/mods/dg-prs/machine-io.js`; Modify `dg-agents/mods/dg-agents/machine-io.js`; Modify `dg-inbox/mods/dg-inbox/machine-io.js`; Modify `dg-settings/mods/dg-settings/machine-io.js`; Modify `dg-skills/mods/dg-skills/machine-io.js`; Modify `dg-status-bar/mods/dg-status-bar/machine-io.js`; Modify `dg-tasks/mods/dg-tasks/machine-io.js`; Modify `dg-usage/mods/dg-usage/machine-io.js`; Modify `dg-prs/tests/machine-io.test.mjs`; Modify `dg-status-bar/mods/dg-status-bar/main.js` | - | 1 | V1 |
| T2 Optimize `ledger.js`, `coverage.js`, `windows.js` and fix space labeling & multi-provider rows with tests | medium | mid | Modify `dg-usage/mods/dg-usage/ledger.js`; Modify `dg-usage/mods/dg-usage/coverage.js`; Modify `dg-usage/mods/dg-usage/windows.js`; Modify `dg-usage/tests/ledger.test.mjs`; Modify `dg-usage/tests/coverage.test.mjs`; Modify `dg-usage/tests/windows.test.mjs` | - | 1 | V2 |
| T3 Update `dg-usage/mods/dg-usage/main.js` for day-keyed caching, stable spaces, `agyOn`, multi-provider cells, and filter layout | medium | mid | Modify `dg-usage/mods/dg-usage/main.js` | T1, T2 | 2 | V3, V4 |
| T4 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-usage-fixes.md` | T1, T2, T3 | 3 | `python3 -I /home/dobraga/.gemini/skills/plan-tasks/verify_plan.py docs/tasks/plan-usage-fixes.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

## Checks

```verify
V1: PATH="$HOME/.bun/bin:$HOME/.local/bin:$PATH"; bun test dg-prs/tests/machine-io.test.mjs dg-prs/tests/machine-io-copies.test.mjs dg-status-bar/tests && herdr-app check dg-prs/mods/dg-prs 2>&1 | grep -q 'check passed' && herdr-app check dg-status-bar/mods/dg-status-bar 2>&1 | grep -q 'check passed' && M=dg-prs/mods/dg-prs/machine-io.js && rg -q '^export const AGY =' $M && rg -q '^export const agyOn =' $M && rg -qF '$HOME/.local/bin/agy' $M && rg -qF '$HOME/.gemini/antigravity-cli/bin/agy' $M && for m in dg-agents dg-inbox dg-settings dg-skills dg-status-bar dg-tasks dg-usage; do cmp -s $M $m/mods/$m/machine-io.js || exit 1; done && rg -q 'test\("agyOn' dg-prs/tests/machine-io.test.mjs && rg -q 'test\("AGY wrapper' dg-prs/tests/machine-io.test.mjs && S=dg-status-bar/mods/dg-status-bar/main.js && rg -q 'agyOn\(exec, on, \["-p", "/usage", "--output-format", "json"\]' $S && ! rg -q 'exec\("agy",' $S
V2: PATH="$HOME/.bun/bin:$HOME/.local/bin:$PATH"; bun test dg-usage/tests/ledger.test.mjs dg-usage/tests/coverage.test.mjs dg-usage/tests/windows.test.mjs && L=dg-usage/mods/dg-usage/ledger.js && rg -q '^export function spaceLabel\(' $L && rg -q '^export function dailyByProvider\(ledger, now = new Date\(\), n = 30, provider = "all"\)' $L && rg -q '^export function burningNow\(ledger, provider, now, ctx, hours = 2, models = null\)' dg-usage/mods/dg-usage/windows.js && ! rg -q 'Object\.values\(ledger\?\.sessions \?\? \{\}\)\.filter' dg-usage/mods/dg-usage/coverage.js && rg -q 'test\("dailyByProvider: provider filter reads only days' dg-usage/tests/ledger.test.mjs && rg -q 'test\("spaceOfCwd: unnamed space uses folder basename and prefers named on tie' dg-usage/tests/ledger.test.mjs && rg -q 'test\("groupBy space: multi-provider space reports providers list and null provider' dg-usage/tests/ledger.test.mjs && rg -q 'test\("coverage: single pass over ledger sessions' dg-usage/tests/coverage.test.mjs && rg -q 'test\("burningNow: models filter' dg-usage/tests/windows.test.mjs && rg -q 'test\("shares: unnamed space attributes to folder basename' dg-usage/tests/windows.test.mjs
V3: PATH="$HOME/.bun/bin:$HOME/.local/bin:$PATH"; D=dg-usage/mods/dg-usage; M=$D/main.js; herdr-app check $D 2>&1 | grep -q 'check passed' && rg -q 'agyOn\(exec, on, \["usage", "--json"\]' $M && ! rg -q 'exec\("agy",' $M && rg -q 'burningNow\(ledger, r\.agent, now, ctx, 1, models\)' $M && ! rg -q 'sessions: Object\.fromEntries\(' $M && rg -q 'dayKey\(' $M && rg -q 'spacesSig' $M && rg -q 'periodBar\(' $M && rg -q 'groupBar\(' $M && python3 -I -c 'import pathlib, re; s = pathlib.Path("dg-usage/mods/dg-usage/main.js").read_text(); pm = re.search(r"pageModel\([^\n]*\{.*?\n  \}", s, re.S).group(0); lm = re.search(r"limitModel\([^\n]*\{.*?\n  \}", s, re.S).group(0); tb = re.search(r"toolbar\([^\n]*\{.*?\n  \}", s, re.S).group(0); dc = re.search(r"dailyCard\([^\n]*\{.*?\n  \}", s, re.S).group(0); sc = re.search(r"shareCard\([^\n]*\{.*?\n  \}", s, re.S).group(0); rd = re.search(r"render\([^\n]*\{.*?\n  \}", s, re.S).group(0); assert "dayKey(" in pm and "60000" not in pm; assert "sig" in lm; assert "Provider" in tb and "Period" not in tb and "Group by" not in tb; assert "filterProvider(" not in dc and "dailyByProvider(" not in dc; assert "shareByProvider(" not in sc and "groupBy(" not in sc; assert rd.index("dailyCard") < rd.index("periodBar") < rd.index("totalsRow") < rd.index("shareCard") < rd.index("groupBar") < rd.index("table")'
V4: PATH="$HOME/.bun/bin:$HOME/.local/bin:$PATH"; run() { f=docs/tasks/$1.md; test -f "$f" || return 0; l=$(awk '/^.{3}verify/{f=1;next}/^.{3}$/{f=0}f' "$f" | rg "^$2: "); test -n "$l" || { echo "no $1 $2"; return 1; }; PATH="$HOME/.bun/bin:$HOME/.local/bin:$PATH" bash -c "${l#*: }" >/dev/null 2>&1 </dev/null || { echo "pin failed: $1 $2"; return 1; }; }; bun test dg-usage/tests dg-status-bar/tests dg-prs/tests && herdr-app check dg-usage/mods/dg-usage 2>&1 | grep -q 'check passed' && herdr-app check dg-status-bar/mods/dg-status-bar 2>&1 | grep -q 'check passed' && herdr-app check dg-prs/mods/dg-prs 2>&1 | grep -q 'check passed' && for m in dg-agents dg-inbox dg-settings dg-skills dg-status-bar dg-tasks dg-usage; do cmp -s dg-prs/mods/dg-prs/machine-io.js $m/mods/$m/machine-io.js || exit 1; done && cmp -s dg-usage/mods/dg-usage/pace.js dg-status-bar/mods/dg-status-bar/pace.js && for p in plan-usage-all-agents:V4 plan-usage-all-agents:V5 plan-usage-machine:V1 plan-usage-opus-and-powertools:V3 plan-machine-follow:V1 plan-machine-follow:V2; do run ${p%%:*} ${p#*:} || exit 1; done
```

## Decisions

1. **Shared `AGY` wrapper and `agyOn` in `machine-io.js` (T1).** Add to `dg-prs/mods/dg-prs/machine-io.js` right under `TASKS` (`:8`):
   ```js
   export const AGY = 'b=$(command -v agy 2>/dev/null || true); [ -x "$b" ] || b="$HOME/.local/bin/agy"; [ -x "$b" ] || b="$HOME/.gemini/antigravity-cli/bin/agy"; [ -x "$b" ] || { echo "agy is not installed there" >&2; exit 127; }; exec "$b" "$@"';
   ```
   and right under `tasksOn` (`:87`):
   ```js
   export const agyOn = (exec, on, args, opts = {}) => (onOf(on) ? sh(exec, on, AGY, args, opts) : exec("agy", args, opts));
   ```
   Copy `dg-prs/mods/dg-prs/machine-io.js` byte-for-byte to all 7 sibling mods (`dg-agents`, `dg-inbox`, `dg-settings`, `dg-skills`, `dg-status-bar`, `dg-tasks`, `dg-usage`).
   - When `on` is set (`onOf(on)` truthy), `agyOn` invokes `sh -c "$AGY" sh <args...>` with `{ ...opts, on }`, resolving `command -v agy`, then `$HOME/.local/bin/agy`, then `$HOME/.gemini/antigravity-cli/bin/agy`, returning exit code `127` if none is executable (matching existing `res.code === 127` missing-binary checks in both `dg-usage` line 130 and `dg-status-bar` line 183).
   - When `on` is falsy (local, including Windows), `agyOn` calls `exec("agy", args, opts)` directly, preserving Windows compatibility.
   - `dg-status-bar/mods/dg-status-bar/main.js:36` adds `agyOn` to its `./machine-io.js` import and `:182` becomes `const res = await agyOn(exec, on, ["-p", "/usage", "--output-format", "json"], { timeout: 25000 });`.
   - `dg-usage/mods/dg-usage/main.js:19` adds `agyOn` to its `./machine-io.js` import and `:129` becomes `const res = await agyOn(exec, on, ["usage", "--json"], { timeout: AGY_TIMEOUT_MS });`.

2. **Zero session cloning in `dailyByProvider` (T2).** Change `dailyByProvider(ledger, now = new Date(), n = 30, provider = "all")` (`dg-usage/mods/dg-usage/ledger.js:116-134`): inside the `for (const v of Object.values(ledger?.days?.[date] ?? {}))` loop, add `const p = v.provider ?? "claude"; if (provider && provider !== "all" && p !== provider) continue;`. This touches only `ledger.days` (at most 30 days) and never reads or clones `ledger.sessions` or `ledger.skills`. Default `provider = "all"` keeps every existing caller and test backwards-compatible.

3. **Single-pass `coverage()` (T2).** In `dg-usage/mods/dg-usage/coverage.js:25-60`, check whether any entry in `ledger?.providers` has `status === "ok"`. If so, perform one pass over `Object.values(ledger?.sessions ?? {})` (incrementing `sessionCount.get(p)` and recording non-`"unknown"` `s.model` in `modelsBy.get(p)`) and one pass over `Object.values(ledger?.days ?? {})` (recording non-`"unknown"` `v.model ?? k` in `modelsBy.get(p)`) BEFORE the `providers` loop. Inside the `providers` loop, read `sessionCount.get(provider) ?? 0` and `modelsBy.get(provider)?.size ?? 0`. Output shape and values are identical.

4. **Model-filtered `burningNow()` without ledger cloning (T2, T3).** Change `burningNow(ledger, provider, now, ctx, hours = 2, models = null)` (`dg-usage/mods/dg-usage/windows.js:278-281`) to pass `{ provider, from: now - hours * H, to: now, models }` to `shares(...)` (`shares` already forwards `models` to `buckets()`, which hits `rawCache` on the original `ledger` object and filters `items` in memory). In `dg-usage/mods/dg-usage/main.js:218-221`, delete `const own = ...` and call `burningNow(ledger, r.agent, now, ctx, 1, models)`.

5. **Day-keyed `pageModel` caching all card data + stable `ctx.spaces` reference (T3).**
   - Add pure helper `spacesSig(list)` in `dg-usage/mods/dg-usage/main.js`:
     `(list ?? []).map((s) => `${s.id}|${s.named === false && s.folder ? "" : s.name}|${s.named ?? ""}|${s.folder}|${s.machine ?? ""}`).join(";")`.
   - In `render()` (`main.js:254`), compute `rawSpaces = spaces()` and `sig = spacesSig(rawSpaces)`. If `sig !== this.spacesSig`, update `this.spacesSig = sig; this.stableSpaces = rawSpaces;`. Pass `spaces: this.stableSpaces` in `ctx`. Stabilizing `this.stableSpaces` by `sig` guarantees `spaceCache` (`ledger.js:205`) and `rawCache` (`windows.js:111`) keep the same `spaces` array reference across minute ticks and repaints even if `spaces()` returns a new array instance across calls ([UNVERIFIED] whether `spaces()` allocates a fresh array per call, verified in live run M1), while immediately invalidating both caches when any space changes.
   - `limitModel(now, ctx, slot, on, sig)` (`main.js:175-185`): include `sig` in `key`:
     `[on ?? "", slot.ledger, slot.agy, slot.agyBusy, ctx.home, sig, ud.updatedAt ?? 0, this.provider, critical, Math.floor(now / 60000)]`.
   - `pageModel(now, ctx, slot, on, sig)` (`main.js:189-197`): replace `Math.floor(now / 60000)` with `dayKey(new Date(now))`:
     `[slot.ledger, this.period, this.provider, this.group, slot.names, ctx.home, ctx.machine, sig, on ?? "", dayKey(new Date(now))]`.
   - Inside `pageModel`, compute and store once:
     - `view = filterProvider(filterPeriod(slot.ledger, this.period, nowDate), this.provider)`
     - `rows = groupBy(view, this.group, ctx)`
     - `unpriced = unpricedModels(view)`
     - `days = dailyByProvider(slot.ledger, nowDate, 30, this.provider)`
     - `tot = totals(view)`
     - `modelRows = groupBy(view, "model")`
     - `share`: `{ tokens: shareSlice("tokens"), cost: shareSlice("cost") }`, where `shareSlice(mode)` computes `{ prov: shareByProvider(view, mode), models, total }` from `modelRows` (sorted by weight desc then label asc, filtered `weight > 0`).
   - Update `totalsRow(t, tot)` (`:377`), `dailyCard(t, days, mode)` (`:396`), and `shareCard(t, data, slot, mode)` (`:432`) to render strictly from their precomputed cached inputs with zero `filterProvider`, `dailyByProvider`, `totals`, `shareByProvider`, or `groupBy` calls during `render()`.

6. **Space labeling for `named: false`, same-folder tie-breaking, and multi-provider space rows (T2, T3).**
   - Export `spaceLabel(s, home = "")` in `dg-usage/mods/dg-usage/ledger.js`:
     - If `!s` return `"Other"`.
     - If `s.named === false` return `base(s.folder || home) || s.name || "Other"` (strict `=== false` so fixtures/tests omitting `named` keep `s.name`).
     - Otherwise return `s.name || base(s.folder || home) || "Other"`.
   - In `spaceOfCwd(cwd, spaces, home = "", machine = "")` (`ledger.js:177-204`):
     - When comparing candidate `{ s, folder }` against `best`:
       `if (folder.length > bestLen || (folder.length === bestLen && s.named === true && best?.named !== true)) { best = s; bestLen = folder.length; }`
     - When `best` is matched, cache and return `{ ...best, name: spaceLabel(best, home) }` (preserves `id`, `folder`, `machine`, `named`, while giving all 4 callers—`ledger.js:244`, `main.js:485`, `windows.js:124`, `windows.js:304`—the stable folder-derived label).
   - In `groupBy(ledger, kind, ctx = {})` (`ledger.js:216-248`):
     - Reuse `Object.keys(PROVIDER_LABEL)` (`["claude", "codex", "opencode", "antigravity"]`, matching `charts.js:10` `PROVIDER_ORDER`) via `const PROVIDER_ORDER = Object.keys(PROVIDER_LABEL); const providerRank = (p) => { const i = PROVIDER_ORDER.indexOf(p); return i < 0 ? 99 : i; };` (matching `main.js:214`, so unknown providers sort last).
     - In the `space` branch, track a `Set` of contributing providers per space row. When finalizing space rows, set `providers = [...set].sort((a, b) => providerRank(a) - providerRank(b) || a.localeCompare(b))` and `provider = providers.length === 1 ? providers[0] : null`.
     - In `dg-usage/mods/dg-usage/main.js` `table()` (`:464, 494`), add a helper `rowProvCell(r)`: when `r.providers?.length > 1`, render `h_flex().gap(4).items_center().children(r.providers.map((p) => square(PROVIDER_COLORS[p] ?? t.muted, 8, 3))).child(div().text_color(t.muted).child("Mixed"))`; otherwise render `provCell(r.provider ?? r.providers?.[0])`.

7. **Filter relocation on the Usage page (T3).**
   - `toolbar(t, slot, on)` (`main.js:287-305`): keep `Usage` title, `Provider` label + segmented (`id` prefix `"provider"`), flex spacer, `on ${machineLabel(on)}`, `status`, and `Refresh` button. Remove `Period` and `Group by` from `toolbar`.
   - Add `periodBar(t)`: `h_flex().gap(8).items_center().pt(6).border_t(1).border_color(t.border).child(label(t, "Period")).child(segmented(t, "period", PERIODS, this.period, (v, c) => { this.period = v; c.notify(); }))`.
   - Add `groupBar(t)`: `h_flex().gap(8).items_center().child(label(t, "Group by")).child(segmented(t, "group", GROUPS, this.group, (v, c) => { this.group = v; c.notify(); }))`.
   - New `render()` child order (`main.js:259-276`):
     1. `this.toolbar(t, slot, on)` (global `Provider`)
     2. `scanError` (conditional)
     3. `headlines` (conditional)
     4. `timelines` (conditional)
     5. `curves` (conditional)
     6. `h_flex().gap(10).items_start()` containing `dailyCard(t, days, "tokens")` and `dailyCard(t, days, "cost")` (fixed 30 days, provider-scoped)
     7. `this.periodBar(t)` (`Period`)
     8. `this.totalsRow(t, tot)` (period-scoped)
     9. `unpricedNote` (conditional, period-scoped)
     10. `h_flex().gap(10).items_start()` containing `shareCard(t, share.tokens, slot, "tokens")` and `shareCard(t, share.cost, slot, "cost")` (period-scoped)
     11. `v_flex().gap(6).child(this.groupBar(t)).child(this.table(t, view, rows, now, ctx, slot))` (`Group by` hugs `table`, period + group scoped)
     12. `coverageCard` (conditional, machine-wide)
     13. `sourceLine` (conditional, machine-wide)

## Alternatives considered

- **Inline `sh -c` `agy` wrappers in `dg-usage` and `dg-status-bar` without touching `machine-io.js`.** Rejected: duplicates the shell resolution script across two mods and skips `machine-io.test.mjs`, whereas `machine-io.js` already owns `PY`/`pythonRunner` and `TASKS`/`tasksOn`.
- **Always use `sh -c` for `agy` even when `!on`.** Rejected: fails on Windows local where POSIX `sh` is absent; `onOf(on) ? sh(...) : exec("agy", ...)` mirrors `pythonRunner` (`machine-io.js:71-72`).
- **Keep `dailyCard` below `Period` and clarify via subtitle.** Rejected: users expect every chart below a `Period` bar to respond to `Today | 7 days | 30 days`; placing 30-day charts above `Period` makes the scoping boundary visual and unambiguous.
- **Skip `named: false` spaces in `spaceOfCwd`.** Rejected: most Herdr spaces are unnamed (`named: false`), so skipping them would dump real workspace spend into `"Other"`.
- **Key `rawCache`/`spaceCache` by signature string inside `windows.js`/`ledger.js`.** Rejected: mutating cache keys in two pure modules is more invasive than stabilizing `ctx.spaces` once in `main.js` by `spacesSig`, which keeps existing `WeakMap` GC semantics intact.

## Non-goals

- Changing `usage-scan.py` or log scanning formats.
- Changing `dg-status-bar`'s `agy` CLI flags (`-p /usage --output-format json`) vs `dg-usage`'s (`usage --json`).
- Adding a separate `Period` filter for the 30-day daily charts.
- Archiving older plans in `docs/tasks/` (left to the user).

## Risks

- `plan-usage-machine:V2` and `plan-usage-chart-style:V3` (both unarchived) contain exact-string pins (`agy", ["usage", "--json"]`, `git diff --quiet ... machine-io.js`, `burningNow(own, ...)`) that are intentionally superseded by these fixes, and `plan-usage-machine:V4` already fails at HEAD on pre-existing `usage-scan.py` drift; these pins are documented in Prerequisites and excluded from V4 while all other pins remain enforced.
- On local Linux desktop launches where `$HOME/.local/bin` is absent from `PATH` and `on` is null, `agyOn` still calls `exec("agy", ...)`; if local Linux hits that case later, a follow-up can add an ENOENT fallback only on POSIX paths.

## Rollback

Revert the commits or `git checkout -- dg-prs/mods/dg-prs/machine-io.js dg-agents/mods/dg-agents/machine-io.js dg-inbox/mods/dg-inbox/machine-io.js dg-settings/mods/dg-settings/machine-io.js dg-skills/mods/dg-skills/machine-io.js dg-status-bar/mods/dg-status-bar/machine-io.js dg-tasks/mods/dg-tasks/machine-io.js dg-usage/mods/dg-usage/machine-io.js dg-prs/tests/machine-io.test.mjs dg-status-bar/mods/dg-status-bar/main.js dg-usage/mods/dg-usage/ledger.js dg-usage/mods/dg-usage/coverage.js dg-usage/mods/dg-usage/windows.js dg-usage/mods/dg-usage/main.js dg-usage/tests/ledger.test.mjs dg-usage/tests/coverage.test.mjs dg-usage/tests/windows.test.mjs`. No on-disk data or schema migrations are involved.

## Context

- `dg-usage/mods/dg-usage/main.js:129`: `const res = await exec("agy", ["usage", "--json"], on ? { timeout: AGY_TIMEOUT_MS, on } : { timeout: AGY_TIMEOUT_MS });`
- `dg-usage/mods/dg-usage/main.js:175-185`: `limitModel()` key omits `ctx.spaces` signature (`sig`).
- `dg-usage/mods/dg-usage/main.js:189-197`: `pageModel()` keys on `Math.floor(now / 60000)` instead of `dayKey(new Date(now))` and omits `days`, `tot`, and `share`.
- `dg-usage/mods/dg-usage/main.js:219-221`: clones `ledger.sessions` into `own` for Antigravity `burningNow()`, busting `rawCache` (`windows.js:111`).
- `dg-usage/mods/dg-usage/main.js:260-305`: `toolbar()` holds `Period`, `Group by`, and `Provider`; `render()` calls `dailyCard()` (`:268-269`) and `shareCard()` (`:271-272`) twice uncached.
- `dg-usage/mods/dg-usage/main.js:398`: `dailyCard()` calls `dailyByProvider(filterProvider(slot.ledger, this.provider), new Date(now))`, scanning and cloning all sessions twice per render (crash site: `interrupted at tokenCount ← dailyByProvider ← dailyCard ← render`).
- `dg-usage/mods/dg-usage/main.js:435-436`: `shareCard()` calls `shareByProvider(view, mode)` and `groupBy(view, "model")` uncached twice per render.
- `dg-usage/mods/dg-usage/ledger.js:116-134`: `dailyByProvider()` only reads `ledger.days`.
- `dg-usage/mods/dg-usage/ledger.js:177-205`: `spaceOfCwd()` uses `spaceCache` WeakMap, breaks same-folder ties by first-in-list (`folder.length > bestLen`), and callers display `sp.name` even when `s.named === false`.
- `dg-usage/mods/dg-usage/ledger.js:218-245`: `groupBy(..., "space")` inherits the first session's `provider` even across multi-provider spaces.
- `dg-usage/mods/dg-usage/coverage.js:39-44`: scans `Object.values(ledger.sessions)` and `ledger.days` inside the `providers` loop once per `"ok"` provider.
- `dg-usage/mods/dg-usage/windows.js:111-120`: `rawCache` WeakMap keys on `ledger` object identity and checks `hit.owner === ctx.spaces`.
- `dg-usage/mods/dg-usage/windows.js:278-281`: `burningNow()` delegates to `shares()` without forwarding `models`.
- `dg-status-bar/mods/dg-status-bar/main.js:36, 182`: imports `{ pythonRunner, readOn }` from `./machine-io.js` and calls `exec("agy", ["-p", "/usage", "--output-format", "json"], ...)` directly.
- `dg-prs/mods/dg-prs/machine-io.js:8, 34, 87`: `TASKS` POSIX wrapper pattern and `tasksOn` helper; `dg-prs/tests/machine-io-copies.test.mjs:8-11` asserts all 7 mod copies are byte-identical to `dg-prs`.
- `dg-spaces/mods/dg-spaces/main.js:1418, 1647, 1709`: confirms Herdr space objects expose boolean `.named`.

## Task detail

### T1: Add `AGY`/`agyOn` in `machine-io.js`, sync all 7 copies, update `dg-status-bar` and tests
- Edit `dg-prs/mods/dg-prs/machine-io.js`: add `export const AGY` (Decision 1) below `TASKS`, and `export const agyOn` below `tasksOn`.
- Copy `dg-prs/mods/dg-prs/machine-io.js` verbatim to:
  - `dg-agents/mods/dg-agents/machine-io.js`
  - `dg-inbox/mods/dg-inbox/machine-io.js`
  - `dg-settings/mods/dg-settings/machine-io.js`
  - `dg-skills/mods/dg-skills/machine-io.js`
  - `dg-status-bar/mods/dg-status-bar/machine-io.js`
  - `dg-tasks/mods/dg-tasks/machine-io.js`
  - `dg-usage/mods/dg-usage/machine-io.js`
- Edit `dg-status-bar/mods/dg-status-bar/main.js:36` to import `agyOn` alongside `pythonRunner, readOn`, and `:182` to call `await agyOn(exec, on, ["-p", "/usage", "--output-format", "json"], { timeout: 25000 })`.
- Edit `dg-prs/tests/machine-io.test.mjs`: import `AGY, agyOn`; add tests `"agyOn: direct exec locally, sh wrapper on remote"` and `"AGY wrapper: resolves PATH, ~/.local/bin, ~/.gemini/antigravity-cli/bin, else 127"` (spawning real `sh -c` against temp `HOME` + stripped `PATH`).
- Run V1 to verify.

### T2: Optimize `ledger.js`, `coverage.js`, `windows.js` and fix space labeling & multi-provider rows with tests
- Edit `dg-usage/mods/dg-usage/ledger.js`:
  - Reuse `Object.keys(PROVIDER_LABEL)` with `providerRank(p)` (unknown providers return `99`) per Decision 6.
  - Update `dailyByProvider(ledger, now = new Date(), n = 30, provider = "all")` per Decision 2.
  - Export `spaceLabel(s, home = "")` and update `spaceOfCwd` per Decision 6.
  - Update `groupBy` `space` branch per Decision 6 (`providers` array sorted by `providerRank`, `provider: providers.length === 1 ? providers[0] : null`).
- Edit `dg-usage/mods/dg-usage/coverage.js`: single-pass pre-scan of `ledger.sessions` and `ledger.days` per Decision 3.
- Edit `dg-usage/mods/dg-usage/windows.js`: add optional 6th param `models = null` to `burningNow` and forward it to `shares` per Decision 4.
- Add unit tests in `dg-usage/tests/ledger.test.mjs`, `dg-usage/tests/coverage.test.mjs`, and `dg-usage/tests/windows.test.mjs` with the exact test names verified by V2, keeping every existing test name untouched.
- Run V2 to verify.

### T3: Update `dg-usage/mods/dg-usage/main.js` for day-keyed caching, stable spaces, `agyOn`, multi-provider cells, and filter layout
- Import `dayKey` from `./ledger.js` and `agyOn` from `./machine-io.js`.
- Update `loadAgy` (`:129`) to use `agyOn(exec, on, ["usage", "--json"], { timeout: AGY_TIMEOUT_MS })`.
- Add `spacesSig(list)` helper and stabilize `this.stableSpaces` by `sig` in `render()`.
- Pass `sig` into `limitModel` (added to `lmKey`) and `pageModel`.
- Key `pageModel` on `dayKey(new Date(now))` instead of `Math.floor(now / 60000)` and compute/cache `days`, `tot`, and `share: { tokens, cost }` alongside `view`, `rows`, `unpriced` per Decision 5.
- Update `computeLimits` (`:218-221`) to call `burningNow(ledger, r.agent, now, ctx, 1, models)` without cloning `ledger.sessions`.
- Update `totalsRow`, `dailyCard`, and `shareCard` to consume cached data directly.
- Update `table` to render `rowProvCell(r)` (multi-provider squares + `Mixed` when `r.providers?.length > 1`).
- Relocate `Period` into `periodBar(t)` (after `dailyCard` pair, before `totalsRow`) and `Group by` into `groupBar(t)` (directly above `table`), leaving only `Provider` in `toolbar(t, slot, on)` per Decision 7.
- Run V3 and V4 to verify.

### T4: Verify and close
- Run `python3 -I /home/dobraga/.gemini/skills/plan-tasks/verify_plan.py docs/tasks/plan-usage-fixes.md` (executed by the session).

## Tests

- **T1 (`dg-prs/tests/machine-io.test.mjs`, `dg-prs/tests/machine-io-copies.test.mjs`, `dg-status-bar/tests`)**:
  - Happy path: `agyOn(exec, "pc", ["usage", "--json"], { timeout: 25000 })` invokes `sh -c AGY` with `{ timeout: 25000, on: "pc" }`; `agyOn(exec, null, ...)` invokes `exec("agy", ...)` directly; real `sh -c AGY` finds executable on `PATH` and passes args verbatim.
  - Edge cases: stripped `PATH` resolves `$HOME/.local/bin/agy`, then falls back to `$HOME/.gemini/antigravity-cli/bin/agy` when `.local/bin/agy` is absent, and exits `127` with stderr message when neither exists; all 7 mod copies stay byte-identical; `dg-status-bar` tests and `herdr-app check` pass.
- **T2 (`dg-usage/tests/ledger.test.mjs`, `dg-usage/tests/coverage.test.mjs`, `dg-usage/tests/windows.test.mjs`)**:
  - Happy path: `dailyByProvider(ledger, now, 30, "claude")` returns only Claude's daily totals; `spaceOfCwd` returns `"herdr-mods"` for `{ id: "u", name: "Magalhães & Bastos", named: false, folder: "/home/me/src/herdr-mods" }`; `groupBy("space")` with Claude + Antigravity returns `provider: null, providers: ["claude", "antigravity"]`; `coverage()` produces identical counts/models in one pass; `burningNow(..., models)` filters Antigravity model groups on the original ledger.
  - Edge cases: `dailyByProvider` throws if `ledger.sessions` is touched (proving zero session scan); `spaceOfCwd` tie-breaks same-folder spaces in favor of `named: true` even when `named: false` appears first; `named: false` with empty `folder` falls back to `base(home)`; `named: undefined` preserves `s.name`; `coverage()` reads `ledger.sessions` 0 times when no provider is `"ok"` and once when 3 providers are `"ok"`; `shares` attributes `named: false` sessions to folder basename.
- **T3 (`herdr-app check dg-usage/mods/dg-usage`, V3 AST/structure checks, V4 full suite)**:
  - Happy path: mod loads cleanly under `herdr-app check`, all `dg-usage`, `dg-status-bar`, and `dg-prs` tests pass, and `render()` places `dailyCard` -> `periodBar` -> `totalsRow` -> `shareCard` -> `groupBar` -> `table`.
  - Edge cases: verifies no `filterProvider`/`dailyByProvider` in `dailyCard`, no `shareByProvider`/`groupBy` in `shareCard`, no `60000` in `pageModel`, no `sessions: Object.fromEntries` in `computeLimits`, no `exec("agy",` in `main.js`, and all non-superseded open-plan pins pass.

## Manual steps

- M1: Fully restart Herdr, open the Usage page on the remote machine, let it run across 2+ minute ticks and rapidly click `Provider`, `Period`, and `Group by`; confirm no `interrupted` crash occurs.
- M2: Confirm Antigravity (`agy`) usage limits appear in both the `dg-status-bar` popover and `dg-usage` headlines/timelines/curves on the remote machine, and still work locally on Windows.
- M3: Confirm an unnamed space whose live terminal title differs from its folder displays its folder basename (e.g. `herdr-mods`) in timelines, curves, and table, and that a space used by multiple providers displays each provider's color square + `Mixed` when `Provider` is `All`.
- M4: Confirm `Provider` stays in the top toolbar, the 30-day `Tokens per day` / `Cost per day` cards sit above `Period`, `Period` controls totals/unpriced/share/table below it, and `Group by` sits directly above the table.

## Todo

- [x] T1: Add `AGY`/`agyOn` in `machine-io.js`, sync all 7 copies, update `dg-status-bar` and tests (V1)
- [x] T2: Optimize `ledger.js`, `coverage.js`, `windows.js` and fix space labeling & multi-provider rows with tests (V2)
- [x] T3: Update `dg-usage/mods/dg-usage/main.js` for day-keyed caching, stable spaces, `agyOn`, multi-provider cells, and filter layout (V3, V4)
- [ ] M1: Live check Usage render stability across minute ticks and filter clicks
- [ ] M2: Live check Antigravity limits on remote Linux and local Windows
- [ ] M3: Live check unnamed space labeling and multi-provider space badge
- [ ] M4: Live check relocated `Provider`, `Period`, and `Group by` layout

## As built at close

- Planner: strong/high (`agy/gemini-4-neon-high`), explorers 6, follow-ups 0, consult 0, plan-review 2/2/0
- Deviations: none; T1 (`cheap`), T2 (`mid`), and T3 (`mid`) all passed on first run with zero escalations.

## Baseline
```text
416b3d6b62e71268f8f0d225382cac86c5ef0df0
?? docs/tasks/plan-usage-fixes.md
```
