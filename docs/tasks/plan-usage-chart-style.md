# Plan: Usage charts in the agent-usage style

Status: checks pass (V1, V2, V3, V4, V5, owns) on 2026-12-14; validated by checks only, NOT tested live.

## Goal

Each agent's track has a hatched projection; its curve is a stacked area by space with labelled dashed "heading for N%" and "even pace" lines, day bands, 100%/50% labels and "Burning now (last hour)". The headline already matches the target and stays.

## Approach

Data samples each window about hourly and makes band outlines in percent of the chart box. Drawing makes the shapes once per data refresh and keeps them, so a repaint does no work that grows with the logs. The look is ported from herdr-powertools agent-usage, hence a NOTICE paragraph and an Apache note.

```mermaid
flowchart LR
  L[ledger, once a minute or on a new scan] --> C[hourly samples by space]
  C --> P[band outlines in percent of the box]
  P --> S[shapes made once, kept per outline object]
  S --> R[each repaint: reuse the shapes]
  R -->|shapes not supported| F[old column bars]
```

- Percent coordinates. Alternative: measure the box and redraw on resize (the reference). Rejected: extra size state and a cache key per width.
- Shapes built on the first paint after a refresh and kept with the data. Alternative: a background task (the reference). Rejected: about 360 points per band (180 samples, top and bottom edge) is cheap.
- Straight segments through hourly samples. Alternative: curves. Rejected: stacked curves can cross.
- The area replaces the uncommitted per-day columns; per-day sampling stays available and its test passes.

## Steps

- T1 Hourly samples and band outlines, with tests
- T2 Area chart and hatched track projection, Apache note
- T3 Usage page draws the area, labels and Burning now
- T4 RECIPE, README and NOTICE describe the new charts

## Tests

- V1 Sampling and band-outline tests pass, earlier test names kept.
- V2 The mod loads and charts.js has the area, hatch, cache and note.
- V3 The page uses the area, the last hour and the new track line.
- V4 Docs and NOTICE describe and credit the port.
- V5 Every Usage test and the other plans' pins still pass.
- Manual: fully restart herdr-app (quit, then start), open the Usage page.
- Manual: track shows a hatched projection, white now tick, "62% · ends at 94% · resets Tue 10:00".
- Manual: curves show stacked areas, day bands and both dashed lines with labels.
- Manual: Burning now says "last hour" and lists up to three spaces.
- Manual: repeat on Windows.

## Risks

- The hatch pattern has never been used in these mods; it cannot be tested outside Herdr.
- If the app cannot paint shapes, the old columns show instead of the area.

## Open questions

1. Gate: Keep the old column bars only as the automatic fallback when Herdr cannot paint shapes (recommended), also add a switch for them on the page, or drop them?
2. Keep the verdict word ("under pace") before "62% · ends at 94% · resets …"? Default: yes, it carries the tone.
3. The per-day change is still uncommitted. Default: build on it as is; commit it first if you want it as its own commit.
4. Should "heading for N%" show the uncapped number (150%)? Default: yes, the same number as the headline.

# Spec

Terms: Herdr / herdr-app = the desktop terminal app the mods run in (`herdr-app check <dir>` validates a mod and prints "check passed"); dg-usage = the Usage page mod (`dg-usage/mods/dg-usage`); gpui-kit = Herdr's UI library for mods (`div`, `PathBuilder`, `Background`, `window.paint_path`); PathBuilder = gpui-kit's builder of fill or stroke shapes (`PathBuilder.fill()`, `.stroke(w)`, `move_to`, `line_to`, `add_polygon`, `dash_array`, `build()`), coordinates in px or `"<n>%"` of the painted box (`dg-usage/mods/dg-usage/gpui-kit.d.ts:22134-22135`); paint_path = `window.paint_path(path, background)`, an element that paints a Path; pattern_slash = `Background.pattern_slash(color, width, interval)`, a diagonal hatch fill; reference = herdr-powertools `packages/agent-usage/mods/agent-usage/main.js` at commit fa24e0063a10eaad9db0af7bad263479c0edd4d4 (branch main, cloned 2026-12-13 to `/tmp/claude-1000/s/925940205325/scratchpad/ref/repo`; if that folder is gone: `git clone https://github.com/stefanoginella/herdr-powertools` then `git checkout fa24e0063a10eaad9db0af7bad263479c0edd4d4` in a new empty folder; Apache-2.0, read-only); ledger = usage-scan.py's JSON; lm = the page's cached limit model (`limitModel`, `main.js:174-184`), recomputed when the machine, ledger, agy, status bar data, Provider filter or the minute changes; window = a limit window from `limitWindows` (`{agent, pct, start, end, …}`); cols = the array `cumulative()` returns; per-day change = the uncommitted edit in the working tree that made `cumulative()` return one column per day; bun = the JS test runner (`bun test`, not `node --test`); plan-usage-all-agents, plan-usage-machine, plan-usage-opus-and-powertools, plan-gallery-marketing = open plans in `docs/tasks/` whose checks read owned paths.

## Scope

Repo `/home/dobraga/src/herdr-mods`, branch `main` (the person commits; no PR asked). Touched: dg-usage's pure window helpers and their test, its drawing helpers, its page, its RECIPE and README, and the root `NOTICE`. Not touched: the scanner copies, `ledger.js`, `pace.js`, `machine*.js`, other mods.

Changed ranges (line numbers in the working tree at HEAD `bd3e67d` plus the per-day change):
- `dg-usage/mods/dg-usage/windows.js:1-2` (header gains the Apache note), `:174-221` (`cumulative`: default sample count, new `at` field), new exports `dayCount` and `areaPoints` after it. behaviour change: yes (default sampling hourly instead of daily; explicit `n` keeps working).
- `dg-usage/tests/windows.test.mjs:2` (import `areaPoints`, `dayCount`), `:83-112` (the cumulative test passes `dayCount(w)` (7) to its per-day assertions and gains default-sampling assertions; its name is unchanged), one new test appended. behaviour change: no.
- `dg-usage/mods/dg-usage/charts.js:1-7` (header with the Apache note; imports `PathBuilder`, `Background`), `:60-74` (`track`: hatched projection with fallback), new export `area` after `curve` (`:118-145`, `curve` kept unchanged as the fallback). behaviour change: yes.
- `dg-usage/mods/dg-usage/main.js:16` and `:18` (imports), `:207` (`pts` per row; `burningNow(…, 1)`), `:324-328` (track right side), `:335-356` (`curves`). behaviour change: yes.
- `dg-usage/RECIPE.md:12-13`, `:29`, `:63`, `:67`; `dg-usage/README.md:12`; `NOTICE` (one paragraph appended). behaviour change: no.

Prerequisites: HEAD `bd3e67d` (2026-12-13). Working directory: the repo root. `git status --short`: ` M dg-usage/mods/dg-usage/charts.js`, ` M dg-usage/mods/dg-usage/main.js`, ` M dg-usage/mods/dg-usage/windows.js`, ` M dg-usage/tests/windows.test.mjs` (all four ` M` entries are the person's per-day change, this plan builds on it, Open question 3), `?? docs/tasks/plan-usage-chart-style.md` (this plan); `dg-usage/RECIPE.md`, `dg-usage/README.md`, `NOTICE` clean. Tools: `bun` 1.3.11, `herdr-app`, `rg`, `awk`, `bash`. Baseline 2026-12-13 (planner): `bun test dg-usage/tests` exit 0 (62 pass, 0 fail, 9 files); `herdr-app check dg-usage/mods/dg-usage` printed "check passed"; every pin listed below passed with the V5 helper. Open plans naming owned paths: plan-usage-all-agents, plan-usage-machine, plan-usage-opus-and-powertools, plan-gallery-marketing (re-run by V5), plan-rail-git-tabs, plan-dashboard-agents, plan-live-ports (append-only pins, kept by construction); what each pins:
- plan-usage-all-agents (checks pass, not archived): its check 4 runs `ledger`, `windows`, `coverage` tests and greps five test names in `windows.test.mjs`, including `cumulative: columns end at the used percent and project after now, one band without local weight` and `headline: dry, tight, ok, too early, stale and month spend texts` (so T1 keeps both names); its check 5 needs `herdr-app check` passing and, in `main.js`, `ledger?.source`, `from "./windows.js"`, `from "./coverage.js"`, `from "./charts.js"`, `"Coverage"`, `Cost per day`, `Burning now`, no `"Plan limits"`; its check 6 pins the README layout (line 1, 3, 5, 3-6 Highlights, `page tab`, `ctrl-space 7`, `Codex`, `Coverage`) and RECIPE strings (`rereads`, `source: {projects, files, scanner}`, `transcript.jsonl`, `rate_limits`, `byHour`, `windows.js`, `coverage.js`) and `agent-usage` in `NOTICE`.
- plan-usage-machine (checks pass, not archived): its check 1 runs `windows.test.mjs` and greps `shares: a remote session lands in its remote space`; its check 2 repeats the main.js pins above plus `slot, on` and the machine helpers; its check 3 the README/RECIPE pins plus `chosen machine`, `space-folders.machine`, `machine-io.js`, `machine.js`, `python3 is not installed there`, `~/.cache/herdr-usage/ledger.json`.
- plan-usage-opus-and-powertools (checks pass): its check 3 needs `ledger?.source` in main.js and `rereads`, `source: {projects, files, scanner}` in RECIPE.md.
- plan-gallery-marketing (checks pass): its check 2 pins the README head layout of seven mods, dg-usage included.
- plan-rail-git-tabs (draft): its check 5 needs `page tab` and `ctrl-space 7`, no `ctrl-space 8`, in dg-usage/README.md. Kept (T4 edits only line 12).
- plan-dashboard-agents (draft) and plan-live-ports (checks pass): their checks grep their own paragraphs in `NOTICE` (`LobeHub`, `dg-dashboard/mods/dg-dashboard/icons`; `VladTemp27/herdr-mods`, `df13c879…`). T4 only appends, so they hold.

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 Hourly samples and band outlines, with tests | medium | mid | Modify `dg-usage/mods/dg-usage/windows.js`; Modify `dg-usage/tests/windows.test.mjs` | - | 1 | V1 |
| T2 Area chart and hatched track projection, Apache note | medium | strong | Modify `dg-usage/mods/dg-usage/charts.js` | - | 1 | V2 |
| T3 Usage page draws the area, labels and Burning now | medium | mid | Modify `dg-usage/mods/dg-usage/main.js` | T1, T2 | 2 | V3 |
| T4 RECIPE, README and NOTICE describe the new charts | low | cheap | Modify `dg-usage/RECIPE.md`; Modify `dg-usage/README.md`; Modify `NOTICE` | T3 | 3 | V4, V5 |
| T5 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-usage-chart-style.md` | T1, T2, T3, T4 | 4 | `python3 -I /home/dobraga/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-usage-chart-style.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

## Checks

```verify
V1: bun test dg-usage/tests/windows.test.mjs && f=dg-usage/tests/windows.test.mjs && rg -q 'test\("cumulative: columns end at the used percent and project after now, one band without local weight' $f && rg -q 'test\("headline: dry, tight, ok, too early, stale and month spend texts' $f && rg -q 'test\("cumulative: hourly samples by default, each past column taken at min\(slot end, now\)' $f && rg -q 'test\("areaPoints: stacked bands from the window start, projection from now to the reset, even pace corner to corner' $f && rg -q '^export function areaPoints\(' dg-usage/mods/dg-usage/windows.js && rg -q '^export function dayCount\(' dg-usage/mods/dg-usage/windows.js && rg -qF 'herdr-powertools' dg-usage/mods/dg-usage/windows.js && rg -q 'Apache' dg-usage/mods/dg-usage/windows.js
V2: D=dg-usage/mods/dg-usage; herdr-app check $D 2>&1 | grep -q 'check passed' && c=$D/charts.js && rg -q '^export function area\(' $c && rg -q '^export function curve\(' $c && rg -qF 'pattern_slash(' $c && rg -qF 'paint_path(' $c && rg -qF 'new WeakMap' $c && rg -q 'PathBuilder' $c && rg -q 'Apache' $c && rg -qF 'herdr-powertools' $c && rg -qF 'heading for' $c && rg -qF 'even pace' $c && ! rg -qF 'on_size_change' $c
V3: D=dg-usage/mods/dg-usage; m=$D/main.js; herdr-app check $D 2>&1 | grep -q 'check passed' && rg -q '\barea\(t, ' $m && rg -q 'areaPoints\(' $m && rg -q 'dayCount\(' $m && rg -q 'dayCols' $m && rg -qF '"last hour"' $m && rg -qF 'Burning now' $m && rg -q 'burningNow\(own, r\.agent, now, ctx, 1\)' $m && ! rg -qF 'estimate if the pace holds' $m && ! rg -qF '{ text: "50%", frac: 0.5 }, { text: "0", frac: 0 }' $m && rg -qF '· ends at' $m && rg -qF '· resets' $m && rg -qF 'Cost per day' $m && rg -qF '"Coverage"' $m
V4: rg -q "dg-usage's limit charts" NOTICE && rg -qF 'fa24e0063a10eaad9db0af7bad263479c0edd4d4' NOTICE && rg -q 'agent-usage' NOTICE && rg -qF 'areaPoints' NOTICE && R=dg-usage/RECIPE.md && rg -qF 'areaPoints' $R && rg -qF 'last hour' $R && rg -qi 'hatch' $R && ! rg -qF 'stacked columns up to now' $R && rg -q '^- \*\*Which space burns it\.\*\* .*last hour' dg-usage/README.md && ! rg -qF 'last 2 hours' dg-usage/README.md
V5: run() { f=docs/tasks/$1.md; test -f "$f" || return 0; l=$(awk '/^.{3}verify/{f=1;next}/^.{3}$/{f=0}f' "$f" | rg "^$2: "); test -n "$l" || { echo "no $1 $2"; return 1; }; bash -c "${l#*: }" >/dev/null 2>&1 </dev/null || { echo "pin failed: $1 $2"; return 1; }; }; bun test dg-usage/tests >/dev/null 2>&1 && for p in plan-usage-all-agents:V4 plan-usage-all-agents:V5 plan-usage-all-agents:V6 plan-usage-machine:V1 plan-usage-machine:V2 plan-usage-machine:V3 plan-usage-opus-and-powertools:V3 plan-gallery-marketing:V2; do run ${p%%:*} ${p#*:} || exit 1; done
```

## Decisions

1. **Goal 1 (headline) needs no change.** `headline()` (`windows.js:287-307`) already returns "Claude is heading for 91%." and "Using 10% a day. 15% would last." (asserted by `windows.test.mjs` test `headline: dry, tight, ok, …`, kept by V1), and `main.js:290-304` draws it with the number in the verdict color. No task touches it.
2. **Sampling (T1).** `cumulative(ledger, w, ctx, now, n)` keeps its signature and output shape. The default becomes `n ??= Math.min(180, Math.max(12, Math.round(len / H)))` (H = one hour in ms, as in windows.js): a week gives 168 samples (one an hour), a 5 h window 12 (25 min), a 30-day window 180 (4 h). The ledger has hour buckets (`windows.js:121-133`), so finer than an hour adds nothing for weeks. The per-day change's formula moves to a new export `dayCount(w)` (`len >= 20 days ? max(1, round(len / 7 days)) : len >= 1 day ? max(1, round(len / 1 day)) : 5`, today's `windows.js:184`): 7 for a week, 5 for a 5 h window, 4 for a 30-day window; `cumulative(…, dayCount(w))` gives the per-day columns the fallback draws (Decision 8). Each column gains `at`: `Math.min(t, now)` for a past column (the time its value was taken, `windows.js:210`), `t` for a future one.
3. **Sums unchanged (T1).** `upTo(T)` (`windows.js:189-196`) stays as it is: it runs once per lm refresh (once a minute or on new data, Decision 5), 168 columns × items, not per repaint. Rewrite it into a single pass only if Manual M5 shows a stall.
4. **Band outlines are pure data (T1).** New `areaPoints(cols, w, now)` in `windows.js` returns `{bands: [{name, pts}], projection, even}` with numbers in percent of the chart box, x from the window start (0) to its end (100), y downward (0 = 100 % used, 100 = 0 %), each clamped to 0..100 and rounded to 3 decimals. With x(t) = (t − w.start) / (w.end − w.start) × 100 and y(pct) = 100 − pct. A slot end equal to now is not repeated. Band b's polygon is closed (`add_polygon(points, true)`), and every band, including band 0, ends with `[0, 100]` after its lower edge. The projection's end value is `last.total`, which is already capped at 100 by `cumulative`. Past columns are `cols.filter((c) => !c.future)`; names are the keys of the first past column's `parts` in order (bottom first). Band b's outline: `[0, 100]`, then `[x(c.at), y(sum of parts of names 0..b)]` for each past column, then back along band b−1's top in reverse (or along the baseline `[x(c.at), 100]` for b = 0, ending at `[0, 100]`). `projection`: when the last column is future and there is a past column, `[[x(now), y(w.pct)], [x(last.t), y(last.total)]]`, else null. `even`: `[[0, 100], [100, 0]]`. No past column: `{bands: [], projection: null, even}`. Kept in `windows.js` so it is tested under bun (charts.js imports gpui-kit, which bun cannot load: no test imports charts.js).
5. **Data computed with lm, not per repaint (T3).** `computeLimits` (`main.js:207`) adds `pts: areaPoints(cols, r.w, now)` and `dayCols: () => cumulative(ledger, r.w, ctx, now, dayCount(r.w))` (a function, called only by area()'s fallback, so the second pass never runs when shapes can be painted) next to `cols`. lm is recomputed at most once a minute or on new data (`main.js:174-184`), so sampling never runs on a click or repaint.
6. **Shapes made once per outline object (T2).** `area()` keeps `const shapes = new WeakMap()` at module level, keyed by the `pts` object: `{bands: Path[], even: Path, projection: Path|null}`. A new lm makes new `pts` objects, so old shapes are dropped with them; no key strings, no clearing, no size key. Percent coordinates (`${n}%`, allowed by `gpui-kit.d.ts:22134-22135`, used by `dg-tasks/mods/dg-tasks/detail.js:24`) make the shapes independent of the box width, so no `on_size_change`. A repaint does one WeakMap lookup and creates `bands + 2` paint_path elements plus a few divs: no work that grows with the ledger.
7. **`area()` (T2).** Signature `area(t, a, H = 96)` with `a = {pts, dayCols (a function returning the per-day columns), w, now, projected, tone, colorOf}`; returns `div().relative().h(H).w_full()` holding, back to front:
   - day bands: for `windowTicks(a.w, a.now)` entries with a `span`, every second one (odd index) a div `absolute top 0 h_full`, `left` = `k.frac × 100` % and `w` = `k.span × 100` % of the tick `k` from `windowTicks` with `bg(t.hover)` and `opacity(0.5)`;
   - the existing two grid lines (1 px `t.border` at top and middle, as `curve()` draws them, `charts.js:140-143`);
   - one paint_path per band: `Background.solid(colorOf(name)).opacity(0.85)`;
   - even line: stroke 1, `dash_array([3, 3])`, color `t.dim`;
   - projection line: stroke 1.5, `dash_array([4, 3])`, color `tone`, only when `pts.projection`;
   - labels: "heading for N%" (N = `Math.round(projected)`, uncapped, Open question 4; only when the projection is drawn and `projected != null`) right-aligned at the right edge, `top = clamp(round(yEnd / 100 × H) − 13, 0, H − 12)` px, with `yEnd = pts.projection[1][1]` (percent from the top), text 9.5, `tone`; "even pace" at `left 72%`, `top = round(0.28 × H) + 2` px, text 9.5, `t.muted`; when the two tops are within 13 px the "even pace" label moves 13 px down. Both labels get `bg(t.background)`, `px(3)`, `rounded(3)` so they read over the area.
   Every paint_path element is `.absolute().top(0).left(0).size_full()` as in `dg-tasks/mods/dg-tasks/detail.js:152`. Percent strings come from `const pc = (v) => \`${v}%\`` on the already rounded numbers.
8. **Fallback (T2).** `const painter = () => (!paintBroken && typeof window !== "undefined" && typeof window?.paint_path === "function" ? window : null)` (same guard as `dg-changes/mods/dg-changes/history-view.js:43`). Building or painting shapes runs in try/catch; an error sets `paintBroken = true`. With no painter, `area()` returns `curve(t, a.dayCols(), a.colorOf, a.tone, H)` (the existing columns, `charts.js:122-145`, unchanged, fed the per-day columns: 168 hourly columns would be under 1 px wide in a quarter-width card) and `track()` keeps today's translucent block. The Gate decides whether the bars also get a page switch; the default plan has none.
9. **Hatched track projection (T2).** In `track()` (`charts.js:72`) the projection block keeps its width `${proj.to − proj.from}%` and gets `.relative()` (so the absolute shape inside is placed against it, not the track); with a painter it holds `window.paint_path(HATCH, Background.pattern_slash(proj.color, 1.5, 6).opacity(0.75))` absolute, full size, where `HATCH` is one fill rectangle `[["0%","0%"],["100%","0%"],["100%","100%"],["0%","100%"]]` built lazily once per module. Values from the reference (`main.js:1225-1227`). The white now tick (`charts.js:73`) and the ruler (`windowTicks` + `axis`, `main.js:330`) already exist and stay.
10. **Track right side (T3).** `main.js:324-328` becomes: verdict word (kept, Open question 2), then `62%` in 14 px semibold, then `· ends at 94%` (only when projectable), then `· resets Tue 10:00`, each item is one string, `· ends at ${…}%` (only when projectable) and `· resets ${…}`, each in its own div with `t.dim` text; the dot is not a separate element. Segment labels (`main.js:316`, "name N") are unchanged.
11. **Curves card (T3).** `main.js:344-346`: `yAxis` labels only `100%` (frac 1) and `50%` (frac 0.5); the chart is `area(t, {pts, dayCols, w, now: lm.now, projected: p.projected, tone: verdictColor(t, v), colorOf: lm.colorOf})`. The legend line added by the per-day change (`main.js:350`) is removed: the dashed lines carry their own labels. The axis under the chart (`main.js:347-349`) stays. Burning now: `burningNow(own, r.agent, now, ctx, 1)` (the last argument is hours; the function's default of 2 h stays, so its test is untouched); under the chart a header row "Burning now" (`t.muted`, 11) plus "last hour" (`t.dim`, 10.5), then one row per space (`dot(colorOf(space))` + name), up to 3, or "quiet". The comment above `curves` says "last hour".
12. **Attribution (T1, T2, T4).** `areaPoints()`' band polygons (top edge forward, the band below in reverse) follow the reference's `chartShapes` (`main.js:1343-1347`); `area()`'s layering and the track hatch follow the reference's `chartShapes`/`week` (`main.js:1333-1363`, `:1440-1535`) and its hatch (`:1218-1228`), so this is adapted code: `charts.js` line 1-3 gets a header like `dg-changes/mods/dg-changes/history-view.js:1` ("Partly adapted from herdr-powertools (github.com/stefanoginella/herdr-powertools, packages/agent-usage, Apache-2.0, Copyright 2026 Stefano Ginella): area() and the track hatch; changed: percent coordinates, shapes kept per data object in a WeakMap, no nights, dry stretch, burst line or hover."). `windows.js` line 1-2 gets the same kind of note ("Partly adapted from herdr-powertools (…, packages/agent-usage, Apache-2.0, Copyright 2026 Stefano Ginella): areaPoints() band polygons; changed: percent coordinates, samples from cumulative()."). `NOTICE` gets the paragraph in T4's detail.

## Alternatives considered

- Measure the chart with `on_size_change` and build px shapes keyed by width (the reference, `main.js:1440-1447`): rejected; percent coordinates need no size state and no re-key on resize.
- Build shapes in a spawned task, a few per tick (the reference's `shape()`/`build()`, `main.js:1299-1325`): rejected; it needs a pending set, a notify loop and a size cap. Our shapes are about 360 points per band and are built once per lm, not per repaint.
- Cubic Bézier smoothing: rejected; stacked bands smoothed independently can cross, and hourly points already read as a smooth curve (the reference also uses straight segments, `main.js:1336-1347`).
- A new data function instead of changing `cumulative`'s default: rejected; it would duplicate the scaling and projection logic, and `cumulative` has no other caller (`main.js:207` only).
- Keep the per-day columns as the main view: superseded by the area (the request).
- Change `burningNow`'s default to 1 h: rejected; passing 1 from main.js leaves its test unchanged.

## Non-goals

Night shading, the dry stretch hatch, the burst line, hover chips, the reference's sidebar widget, a now dot on the curve, changes to the Cost per day chart, headline wording, colors per space, or the scanner.

## Risk details

- `pattern_slash` is declared in `gpui-kit.d.ts` but used by no mod here (no `rg pattern_slash` hit outside `gpui-kit.d.ts`, 2026-12-13) [UNVERIFIED]; Manual M2 checks it; on a thrown error the fallback block shows (Decision 8).
- Percent coordinates in `add_polygon` are typed (`gpui-kit.d.ts:20432`) and used in `move_to`/`line_to` by dg-tasks, but not yet in a fill polygon [UNVERIFIED]; Manual M3.
- Herdr cannot render a mod headless: T2 and T3 are validated by `herdr-app check`, greps and tests only, NOT tested live [ACK]; Manual M1-M5.
- Repaint cost: the page was interrupted before by per-render work (commits d6790fd, c14f43c). Decisions 5-6 keep sampling in lm and shapes in a WeakMap; Manual M5 watches for a stall.

## Rollback

`git revert` the task commits. They also contain the per-day change (uncommitted before this plan, Open question 3), so reverting them drops it too; commit the per-day change on its own first if it should survive a rollback.

## Context

- `dg-usage/mods/dg-usage/windows.js:174-221` cumulative; `:189-196` upTo; `:223-227` burningNow (default 2 h); `:287-307` headline.
- `dg-usage/mods/dg-usage/charts.js:1-7` header and imports; `:60-74` track (projection block `:72`, now tick `:73`); `:76-89` windowTicks; `:111-116` yAxis; `:118-145` curve; `:164-165` legend.
- `dg-usage/mods/dg-usage/main.js:16`, `:18` imports; `:174-184` limitModel cache key (minute); `:207` cols and burn per row; `:243` colorOf per render; `:290-304` headlines; `:307-333` timelines; `:335-356` curves.
- `dg-usage/tests/windows.test.mjs:1-19` helpers (`NOW` 2026-12-10 15:00 local, `hk`, `bucket`, `sess`, `ctx`); `:83-112` cumulative test; `:158-175` burningNow test; `:177-207` headline test.
- `dg-usage/mods/dg-usage/gpui-kit.d.ts:20423-20457` PathBuilder and Background; `:22134-22135` PathCoordinate (px or percent); `:20530` paint_path.
- `dg-tasks/mods/dg-tasks/detail.js:18-28`, `:152` and `dg-changes/mods/dg-changes/history-view.js:43-60` painter guard, cached paths, paint_path layout.
- Reference (read-only): `main.js:40` imports; `:218-223` rect; `:1218-1228` track hatch; `:1299-1325` shape cache; `:1333-1363` chartShapes; `:1440-1535` week (bands, grid, labels "even pace" `:1520-1529`, "heading for" `:1511`); `:1583-1589` Burning now / last hour.
- `NOTICE:18-40` existing herdr-powertools paragraphs (format to copy).
- Consultants: none (strong planner, planner.md "May ask").

## Task detail

### T1 Hourly samples and band outlines, with tests

1. Header note per Decision 12. `cumulative`: default `n`, `at` and the new `dayCount` export per Decision 2. Update its JSDoc (`windows.js:174-180`): samples about one an hour, `at`.
2. New `export function areaPoints(cols, w, now)` per Decision 4, with JSDoc.
3. Tests: in the existing cumulative test, pass `dayCount(w)` as `n` to the two calls that rely on the per-day default (`cumulative(ledger, w, ctx, NOW)` and `cumulative({ sessions: {} }, w, ctx, NOW)`), keep every assertion, add `expect(past[0].at).toBe(NOW)` (with n = 7 the ledger's 168 h window has 24 h slots and the first slot ends exactly at NOW) and `dayCount` of a week, a 5 h and a 30-day window is 7, 5, 4. The two agy calls at `windows.test.mjs:152-153` also use the default; they only assert the names of the first past column's parts, so they stay unchanged. Append `cumulative: hourly samples by default, each past column taken at min(slot end, now)`: the same ledger and window (start = NOW − 24 h, 168 h long): default gives 168 columns, 24 past; past[11] has `api` 15 and `web` 0 (to 1e-6); past[23].total 30 and `at` NOW; a 5 h window (`end − start = 5 h`) gives 12 columns; a 30-day window gives 180. Append `areaPoints: stacked bands from the window start, projection from now to the reset, even pace corner to corner`: from the 168-column result: 2 bands (`api` then `web`); each `pts[0]` is `[0, 100]`; band 0's top at now is `[x(NOW), 85]` and band 1's `[x(NOW), 70]` with x(NOW) = 24/168 × 100 rounded to 3 decimals; projection `[[x(NOW), 70], [100, 0]]` (pct 30 projects to 210, capped at 100); even `[[0, 100], [100, 0]]`; an empty ledger gives one band named `not in local logs`; cols with no past column give `bands: []`.
4. Run V1 and `bun test dg-usage/tests`.

### T2 Area chart and hatched track projection, Apache note

1. Header per Decision 12; import `PathBuilder, Background` from `gpui-kit` beside `div`.
2. Painter guard, `paintBroken` and the per-day fallback per Decision 8.
3. `track()` hatch per Decision 9.
4. `export function area(t, a, H = 96)` per Decisions 6-7, after `curve`; keep `curve`, `columns`, `legend` exported and unchanged.
5. Run V2 (main.js still imports `curve`, so `herdr-app check` passes before T3). Report "validated by build/tests only, NOT tested live".

### T3 Usage page draws the area, labels and Burning now

1. Imports: add `areaPoints`, `dayCount` from `./windows.js` and `area` from `./charts.js`; drop names no longer used (`legend` if unused); keep `curve` only if still used.
2. `computeLimits` per Decisions 5 and 11 (`pts`, `dayCols`, `burningNow(own, r.agent, now, ctx, 1)`); import `dayCount` too.
3. `timelines` right side per Decision 10; `curves` per Decision 11. `curves` also destructures `p` from the row (`r.p`) for `projected`.
4. Keep every main.js pin listed in Prerequisites. Run V3 and `bun test dg-usage/tests`. Report "validated by build/tests only, NOT tested live".

### T4 RECIPE, README and NOTICE describe the new charts

1. `RECIPE.md:12` Timelines: the projection is hatched; the right side reads "<verdict> 62% · ends at 94% · resets Sat 14:00". `:13` Curves: a stacked area by space sampled about once an hour up to now, a dashed line "heading for N%" from now to the reset, a dashed "even pace" line, alternate day bands, 100% and 50% labels, and "Burning now" with up to three spaces of the last hour; the old columns show only when Herdr cannot paint shapes. `:29`: "the sample at now" instead of "the column at now". `:63`: add `areaPoints`. `:67`: add `area` and say the shapes are made once per data refresh (WeakMap). Keep every RECIPE string pinned in Prerequisites.
2. `README.md:12`: "Burning now" lists the spaces active in the last hour. Keep its `- **Which space burns it.** ` start and every README pin.
3. `NOTICE`: append after the dg-usage scanner paragraph (`NOTICE:37-40`): "dg-usage's limit charts (the hatched projection on the window track and the stacked area chart with its dashed projection and even-pace lines: charts.js `track` and `area`, windows.js `areaPoints`) are adapted from herdr-powertools (https://github.com/stefanoginella/herdr-powertools, packages/agent-usage, Apache License 2.0, Copyright 2026 Stefano Ginella), its main.js. Changes from upstream: coordinates as percentages of the chart box (no size tracking), shapes kept per data object instead of built in a task, no nights, dry stretch, burst line or hover. The upstream commit read for this port is fa24e0063a10eaad9db0af7bad263479c0edd4d4 (main, retrieved 2026-12-13)."
4. Run V4 and V5.

## Test cases

- T1: the cases in its Task detail (happy path: hourly default with two spaces; edges: 5 h and 30-day windows, empty ledger as one `not in local logs` band, no past column, projection capped at 100), plus every existing windows test unchanged in name.
- T2: n/a: charts.js imports gpui-kit, which bun cannot load and Herdr cannot render headless; V2 checks the mod loads and the pieces exist; the geometry it paints is tested in T1.
- T3: n/a: same reason; V3 checks wiring and pins; V5 re-runs every dg-usage test.
- T4: V4 doc strings, V5 other plans' pins.

## Manual steps

- M1: quit herdr-app fully (all windows, not just reload), start it, open the Usage page (the Usage page tab: `ctrl-space 7`): no error, the page renders without a visible stall.
- M2: the track of each agent: segments with "name N" inside, the projection hatched with diagonal lines in the verdict color, white now tick, ruler of days below; right side "under pace 62% · ends at 94% · resets Tue 10:00".
- M3: each curve card: stacked colored areas by space up to now, alternate day bands, 100% and 50% labels, a dashed line from now labelled "heading for N%", a dashed diagonal labelled "even pace", labels not overlapping; resize the window: the shapes stretch with the card.
- M4: "Burning now" with "last hour" and up to three spaces (or "quiet").
- M5: click the Period and Provider filters a few times and scroll: no pause longer than before; then repeat M1-M4 on Windows.

## Todo

- [x] T1 hourly samples, band outlines, tests (V1)
- [x] T2 area chart, hatched track, Apache note (V2)
- [x] T3 page wiring, labels, Burning now last hour (V3)
- [x] T4 RECIPE, README, NOTICE; other plans' pins (V4, V5)
- [ ] M1 restart and page loads
- [ ] M2 hatched track and right side
- [ ] M3 area, bands, labelled dashed lines, resize
- [ ] M4 Burning now last hour
- [ ] M5 no stall; Windows

## As built

## Baseline
```text
bd3e67d2c7d0e727bdd29a962e6b3e10a2cfd9be
 M dg-usage/mods/dg-usage/charts.js
 M dg-usage/mods/dg-usage/main.js
 M dg-usage/mods/dg-usage/windows.js
 M dg-usage/tests/windows.test.mjs
?? docs/tasks/plan-usage-chart-style.md
```

- T1: as planned; areaPoints skips a column whose `at` equals the previous one (slot end equal to now).
- T2: `area()` also falls back to `curve()` when `a.pts` is missing; helpers `full()` and `polyline()` added. One throw sets `paintBroken` for the whole session; a native paint failure is not caught (same limit as dg-tasks and dg-changes).
- T3, T4: as planned.
- Round-2 plan-review fixes (V3 pin on the curves yAxis only, Decision 10 strings) were applied without a third review round.
- Not tested live: validated by build/tests only. Manual M1-M5 stay open for the person.
- Gate answers: the person approved the defaults (bars only as automatic fallback, verdict word kept, per-day change built on as is, uncapped "heading for N%").

Planner: strong/high, 178376 tokens, explorers 5, follow-ups 0, consult 0, plan-review 0/9/4 (round 1; round 2 found 2 more majors, fixed)
