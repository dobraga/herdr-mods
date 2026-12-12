# Plan: why Usage hides Opus, and what to take from two usage dashboards

Status: checks pass (V1, V2, V3, V4, owns) on 2026-12-12; validated by checks only, NOT tested live.

## Goal

The Usage page shows which logs it read, when, and with which scanner, so a missing model can be traced in one look. A changed scanner never reuses an old parse. `./install.sh --check` names mods that are not installed or whose link is dead.

## Approach

The bug does not come from the code: on this computer the scanner, the grouping and the table all keep Opus (about 4.1M output tokens in the last 7 days). The running Herdr has no Usage mod installed at all (nor the rail or the Dashboard), so the page that showed only Sonnet and Haiku came from another app home with other logs or code. The fix makes that drift visible instead of guessing it again.

- The page prints its source line (logs folder, file count, scan time, scanner id). Alternative: a debug log; nobody reads it.
- The cache key carries a hash of the scanner itself, so any scanner change rereads the logs once (about 12 s). Alternative: bump a version number by hand, as herdr-powertools does; we already forgot once.
- The install script gains a check mode. Alternative: a full reinstall on every pull; it hides which links were wrong.
- From the two reference projects only the cache-format rule and the per-source status are taken; heatmaps, forecasts, multi-machine scans, user prices and the rest stay out (list in the spec).

## Steps

- T1 Scanner hash in cache key; page shows its data source
- T2 Install check mode lists missing and dead mod links

## Tests

- V1 Scanner tests pass, including the rescan and source cases; both scanner copies stay identical.
- V2 The scanner has the new cache version, hash and source fields.
- V3 Usage mod loads in Herdr, shows the source line; RECIPE explains the rescan.
- V4 The check fails on an empty home and on a dead link, passes after an install.
- Manual: run `./install.sh --check`, then link the missing mods and remove the dead link it names; restart Herdr.
- Manual: open Usage, 7 days: an Opus row is listed and the source line names `~/.claude/projects`.

## Risks

- After T1 lands, the first scan of each new scanner version takes about 12 s instead of 0.3 s.

## Open questions

- Where did you see the Usage page with only Sonnet and Haiku (which window, or a screenshot from a test run)? Default: treat it as another Herdr home; the source line from T1 settles it next time.

# Spec

Terms: Herdr = the desktop terminal app these mods run in; app home = the folder Herdr loads mods from, `appHome()`, here `~/.config/herdr-app` (no `HERDR_APP_HOME` in the running Herdr's environment, `/proc/5490/environ`, 2026-12-12). install.sh reads HERDR_APP_HOME as the app home (install.sh:10 and :14), default ~/.config/herdr-app; V4 uses it to point the script at an empty temp home; dg-usage = the Usage page mod (`dg-usage/mods/dg-usage`); dg-nav = the left rail whose main-area stack hosts the Usage page; dg-skills = the Skills panel, which runs a byte copy of the scanner sharing one cache; scanner = `usage-scan.py`; ledger = the scanner's JSON output; cache = `~/.cache/herdr-usage/ledger.json` (`{version, key, ledger, state}`); `install.sh` = the repo script that symlinks each mod into `<app home>/mods/<name>`; `herdr-app check <dir>` = Herdr's mod validator, prints "check passed"; agent-usage = `packages/agent-usage` of github.com/stefanoginella/herdr-powertools; herdr-insights = `herdr-insights` of github.com/GaganSD/coding-agent-toolkit; plan-rail-git-tabs = the open plan `docs/tasks/plan-rail-git-tabs.md`; dg-dashboard = the Dashboard mod in this repo; dg-project-search = a mod that no longer exists here, whose link in the app home still points at the removed folder; gpui-shell = the runtime under Herdr; it keeps each mod's data folders in ~/.local/share/gpui-shell/apps/.

## Scope

Repo `/home/dobraga/src/herdr-mods`, branch `main` (the person commits; no PR is asked for). Touched: the scanner and its dg-skills copy, the Usage page, its scan tests and RECIPE, `install.sh` and the README install block.

Changed ranges (line numbers at `e6f0d07`):
- `dg-usage/mods/dg-usage/usage-scan.py:29-40` (imports, add `hashlib`), `:75` (`CACHE_VERSION`), `:91-95` (cache key), `:106-114` (ledger gets `source` before the cache write); behaviour change: yes.
- `dg-skills/mods/dg-skills/usage-scan.py`: whole file replaced by the new dg-usage copy (byte copy); behaviour change: yes.
- `dg-usage/mods/dg-usage/main.js:140-152` (`render`, one source line after the table); behaviour change: yes.
- `dg-usage/tests/scan.test.mjs`: two new tests appended; behaviour change: no.
- `dg-usage/RECIPE.md:39-41` (cache key and output shape); behaviour change: no.
- `install.sh:1-10` (usage comment), `:17-30` (`--check` argument), new function `check_links`; behaviour change: yes (new flag only).
- `README.md:103-107` (one usage line); behaviour change: no.

Prerequisites: HEAD cb7f041; git status --short shows only the untracked docs/tasks/plan-dashboard-chat-ui.md and this plan; no owned path is dirty (checked 2026-12-12). Tools: `bun` 1.3.11 (`~/.local/bin/bun`), `python3`, `herdr-app`, `rg`, `cmp`, `mktemp`. Baseline 2026-12-12 (planner): `bun test dg-usage/tests` 33 pass, 0 fail; `bun test dg-skills/tests/skill-cost.test.mjs` 5 pass (it holds the byte-copy test of the two scanners); `herdr-app check mods/dg-usage` passed. Open plans naming owned paths: plan-rail-git-tabs (draft) cites `dg-usage/mods/dg-usage/main.js:58` as context only; none of its checks reads a dg-usage file. plan-rail-layout-defaults and plan-settings-rework own `install.sh` (both checks pass, not archived); their checks were not re-read for `install.sh` pins [UNVERIFIED]: T2's worker runs `rg -n 'install\.sh' docs/tasks/plan-rail-layout-defaults.md docs/tasks/plan-settings-rework.md | rg '^.*V[0-9]+:'` first and keeps any pinned string. plan-browser-via-main-pc, plan-machine-follow, plan-powertools-learnings, plan-quick-open-files-tab (checks pass, not archived), plan-dashboard-chat-ui (draft) and plan-project-search (implemented on a branch) have checks that read the root `README.md` (`grep -E '^V[0-9]+:'`, 2026-12-12); T2 only adds one line to the install block and deletes nothing, so their pins still hold.

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 Scanner hash in cache key; source line on the Usage page | medium | mid | Modify `dg-usage/mods/dg-usage/usage-scan.py`; Modify `dg-skills/mods/dg-skills/usage-scan.py`; Modify `dg-usage/mods/dg-usage/main.js`; Modify `dg-usage/tests/scan.test.mjs`; Modify `dg-usage/RECIPE.md` | - | 1 | V1, V2, V3 |
| T2 `install.sh --check` lists missing and dead mod links | medium | cheap | Modify `install.sh`; Modify `README.md` | - | 1 | V4 |
| T3 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-usage-opus-and-powertools.md` | T1, T2 | 2 | `python3 -I /home/dobraga/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-usage-opus-and-powertools.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

## Checks

```verify
V1: bun test dg-usage/tests/scan.test.mjs dg-usage/tests/ledger.test.mjs dg-skills/tests/skill-cost.test.mjs && rg -q 'test\("cache: a changed scanner rereads the logs from the start' dg-usage/tests/scan.test.mjs && rg -q 'test\("source: the ledger names the logs folder, the file count and the scanner' dg-usage/tests/scan.test.mjs && cmp -s dg-usage/mods/dg-usage/usage-scan.py dg-skills/mods/dg-skills/usage-scan.py
V2: S=dg-usage/mods/dg-usage/usage-scan.py; rg -q '^CACHE_VERSION = 2$' $S && rg -q '^import hashlib$' $S && rg -q '"scanner":' $S && rg -q '"source"' $S && rg -q 'sha256' $S
V3: D=dg-usage/mods/dg-usage; herdr-app check $D 2>&1 | grep -q 'check passed' && rg -q 'ledger\??\.source' $D/main.js && rg -qi 'rereads' dg-usage/RECIPE.md && rg -q 'source: \{projects, files, scanner\}' dg-usage/RECIPE.md
V4: T=$(mktemp -d) && trap 'rm -rf "$T"' EXIT && ! HERDR_APP_HOME=$T ./install.sh --check >$T/a 2>&1 && grep -q 'dg-usage' $T/a && HERDR_APP_HOME=$T ./install.sh --no-tasks >/dev/null && HERDR_APP_HOME=$T ./install.sh --check >$T/b 2>&1 && ln -s "$PWD/dg-gone/mods/dg-gone" $T/mods/dg-gone && ! HERDR_APP_HOME=$T ./install.sh --check >$T/c 2>&1 && grep -q 'dg-gone' $T/c && rg -q -- '--check' README.md
```

## Decisions

1. **Cause of the bug (verified, part 1).** The code keeps Opus end to end; the page the person saw was not this repo's dg-usage reading this computer's logs. Evidence, all 2026-12-12:
   - The repo scanner, run with a scratch cache (`python3 -I usage-scan.py --max-age 0 --cache <scratch>`), emits `claude-opus-5-5`: 8,447,984 output tokens over 30 days, 4,055,178 in the last 7, 357,749 today; 7-day estimated cost: Sonnet 5.5 $293, Opus 5.5 $236, Haiku 5.5 $11, Fable 5.2 $3. So with the default period `7d` (`main.js:40`) Opus is the second row.
   - No filter or cap downstream: `ledger.js:121` sorts, `ledger.js:138-146` groups every model, `main.js:233-245` renders every row (explorer-2). The scanner skips only `<synthetic>` (`usage-scan.py:239`) and keeps unpriced models with a null cost (`usage-scan.py:364`). No commit changed that: `git diff c2b51cf b3f4df6` on the scanner touches only skill-load sizing.
   - No stale cache: `~/.cache/herdr-usage` does not exist, and no `herdr-usage` folder exists anywhere on the disk (`find / -xdev -name herdr-usage`), so no scan with this HOME has kept a ledger.
   - The running Herdr (PID 5490, started 2026-12-10, `HOME=/home/dobraga`, no `HERDR_APP_HOME`) loads `~/.config/herdr-app/mods`, which has no `dg-usage`, `dg-nav` or `dg-dashboard` link; `dg-project-search` there links to a folder that no longer exists (`ls -la ~/.config/herdr-app/mods`). `install.sh` was not re-run after `c2b51cf` (2026-12-11) added dg-nav and dg-usage. The page mod's data folders under `~/.local/share/gpui-shell/apps/dg-usage-*` date from 2026-12-11 15:07, 21:54 and 22:10, so it ran in some other Herdr home then; a test home under an agent's scratchpad links every mod from `herdr-mods-overnight`, whose dg-usage is identical to `main` (`diff -q`).
   - Remaining hypothesis [UNVERIFIED]: that other home ran with another HOME or logs folder holding only Sonnet and Haiku sessions. The Open question asks; T1's source line answers it on sight.
2. **The fix targets the weakness, not the symptom.** Nothing in the panel code is wrong, so no model logic changes. What let this happen: the page gives no sign of which logs or scanner produced it, and nothing reports install drift. T1 and T2 close both.
3. **Scanner hash in the cache key (T1).** Key gains `"scanner": sha256(<scanner file bytes>)[:12]`; `CACHE_VERSION` goes to 2 so caches written today start over once. Same bytes in dg-skills' copy give the same hash, so the shared cache keeps working (`dg-skills/mods/dg-skills/main.js:144`). Why: the cache is incremental (per-file offsets and a seen-set, `usage-scan.py:203-221`, `:255`), so lines read by an older parser are never read again; `b3f4df6` changed parsing without a version bump. agent-usage solves the same with `CACHE_FMT = 2; // bump when what is kept per file changes` (`collect.mjs:653`); a hash needs no memory. Cost: one cold scan, 12.4 s measured (`/usr/bin/time`, 2026-12-12; incremental 0.33 s), well under `SCAN_TIMEOUT_MS = 180000` (`main.js:16`).
4. **Source line (T1).** The ledger gains `source: {projects: <absolute --projects path>, files: <number of entries in state.files>, scanner: <the 12-char hash>}`. The page shows, under the table, in dim 11 px text: `Read <projects with home shown as ~> · <files> files · scanned <HH:MM from generatedAt> · scanner <hash>`; hidden when `ledger.source` is missing (an old cached ledger). Taken from herdr-insights' per-source status.
5. **Install check (T2).** `./install.sh --check` prints one line per problem and exits 1 if any: `missing <name>` (a repo mod with no entry at `<app home>/mods/<name>`), `dead <name> -> <target>` (a link there pointing into this checkout whose target is gone). A link to another checkout prints `other <name> -> <target>` and does not fail. No problem: prints `All mods linked.` and exits 0. It changes nothing; the person fixes with `./install.sh <names>` and removes dead links by hand (the message says so).
6. **Learnings from agent-usage and herdr-insights (part 2).** Adopt only items 1 and 2 of the table below; the rest is out of scope.

| # | Learning | Source | Our dg-usage today | Verdict |
|---|---|---|---|---|
| 1 | Cache format must change when parsing changes | agent-usage `collect.mjs:653` (`CACHE_FMT`); herdr-insights "Append-only incremental caches may require explicit rebuild" | `CACHE_VERSION = 1` never bumped (`usage-scan.py:75`) | Adopt, T1 (hash, not a hand bump) |
| 2 | Per-source status: say what was read | herdr-insights "per-source status/warnings" | only providers n/a rows (`main.js:234`) | Adopt, T1 source line |
| 3 | Claude cost from Claude Code's own cost records, no price table | agent-usage `collect.mjs:40` | `PRICES` table copied 2026-12-11 | Out: needs those records in our logs [UNVERIFIED]; our table is current |
| 4 | User-set prices and "Other models" group for unknown models | agent-usage `collect.mjs:147` | null cost, "some models unpriced" label (RECIPE:12) | Out: rare, already labelled |
| 5 | Codex, Copilot, OpenCode, Pi, Antigravity token data | both | Claude only; others n/a (`main.js:3`) | Out: separate feature, its own plan |
| 6 | Limit rulers with pace marker and projection | agent-usage RECIPE | limits with pace (`pace.js`, `main.js` `limitRow`) | Out: we have pace; projection is small gain |
| 7 | 53-week heatmap, 26-week model chart, all-time history | both | 30 days, daily bars | Out: needs a long-term store |
| 8 | Change vs previous period per model | herdr-insights | none | Out: nice, not needed |
| 9 | Refresh faster while an agent works; cheap limits-only poll | agent-usage RECIPE | 10-minute tick, Refresh button, overlap guard (`main.js:84`) | Out: current refresh is enough |
| 10 | Corrupt-store backup, store locks | herdr-insights | atomic write via temp file + rename (`usage-scan.py:560-571`); bad cache = rescan | Out: a bad cache already rebuilds |
| 11 | Remote machines, privacy mask, project filter by click | both | local only | Out: not asked |

## Alternatives considered

- Fix "Opus missing" in code (a model filter, a row limit): rejected, there is none (Decision 1).
- Delete the cache and call it fixed: rejected, there is no cache on this computer.
- Run `install.sh` from a task: rejected, it changes the person's live Herdr outside the repo; it is a Manual step.
- Hand-bumped `CACHE_VERSION` only (agent-usage's way): rejected, `b3f4df6` already forgot it.
- Make `install.sh` remove dead links itself: rejected, removing files in the app home without asking is riskier than a printed list.

## Non-goals

Other providers' token data, long-term history, pricing rework, multi-machine usage, and any change to the Model table logic.

## Risks

- One slow scan (about 12 s) after every scanner change; first page open then shows "Reading the logs…" a bit longer.
- `--check` treats every repo mod as wanted; someone who installs only some mods sees `missing` lines. Accepted: it is a report, and the README says to pass the mods you want to `./install.sh`.

## Rollback

`git revert` the T1 and T2 commits. The cache rebuilds by itself (version or key mismatch means a fresh scan).

## Context

- `dg-usage/mods/dg-usage/main.js:89-92`: scan command and JSON parse; `:140-152` render; `:230-249` table.
- `dg-usage/mods/dg-usage/ledger.js:121`, `:138-146`: sort and group, no filter.
- `dg-usage/mods/dg-usage/usage-scan.py:75` CACHE_VERSION; `:91-114` key, cache read, scan, write; `:203-221` per-file offsets; `:238-258` assistant lines; `:547-558` load_cache; `:579-590` model_key and price_of.
- `dg-skills/mods/dg-skills/main.js:144-152`: same scanner, same cache; `dg-skills/tests/skill-cost.test.mjs:42-43` byte-copy test.
- `install.sh:14` app home, `:17-41` main, `:44-49` list_mods, `:51-62` link_mod, `:121` `ours`.
- Explorers: explorer-1 (app home, install), explorer-2 (table), explorer-3 (cache); explorer-4 (feature list) gave no reply, its facts were read directly (`dg-usage/RECIPE.md:12-41`). Researcher: agent-usage (RECIPE.md, collect.mjs) and, in a follow-up, herdr-insights (README.md, RECIPE.md, adapters.mjs). No consultant: strong planner.

## Task detail

### T1 Scanner hash in cache key; source line on the Usage page

1. `usage-scan.py`: add `import hashlib`; a module constant `SCANNER_ID = hashlib.sha256(Path(__file__).read_bytes()).hexdigest()[:12]`; `CACHE_VERSION = 2`; add `"scanner": SCANNER_ID` to `key` in `main`. After `ledger = ledger_of(...)`, set `ledger["source"] = {"projects": str(args.projects), "files": len(state["files"]), "scanner": SCANNER_ID}` before `write_cache`, so the cached ledger carries it.
2. Copy the file byte for byte to `dg-skills/mods/dg-skills/usage-scan.py`.
3. `main.js` `render`: after `this.table(t, view)`, a child shown only when `this.ledger?.source`: dim (`t.dim`), size 11, text `Read ${path} · ${files} files · scanned ${HH:MM} · scanner ${scanner}` where `path` replaces a leading `home()` with `~` and HH:MM comes from `ledger.generatedAt` in local time. The source must appear as `ledger?.source` or `ledger.source` in the code (V3).
4. Tests (append to `scan.test.mjs`, exact names in V1):
   - `cache: a changed scanner rereads the logs from the start`: copy the script to two temp files A and B, B with one extra comment line at the end. Run A with `--now NOW --max-age 0`, then B on the same cache with `--now` one minute later and `--max-age 600`: B's ledger has the later `generatedAt` (it rescanned instead of returning the cached ledger) and the same `days` totals as A's, and the cache file's `key.scanner` changed. Control in the same test: running B again with `--now` two minutes later and `--max-age 600` returns the cached ledger (`generatedAt` of the previous run).
   - `source: the ledger names the logs folder, the file count and the scanner`: `source.projects` is the fixture projects path, `source.files` equals the number of `.jsonl` fixture files, `source.scanner` is 12 hex chars; a second run with `--max-age 600` returns the same `source`.
5. `RECIPE.md:39-41`: key now `(projects, providers, days, scanner)`; a changed scanner rereads the logs from the start (about 12 s cold, 2026-12-12); output shape gains `source: {projects, files, scanner}`; the page shows it under the table.

### T2 `install.sh --check` lists missing and dead mod links

1. First run the `rg` in Prerequisites; keep any string a check line of another plan greps for in `install.sh` (plan-settings-rework's check requires `Settings > Look` to be absent; plan-rail-layout-defaults V2 runs `bash -n install.sh` and install runs).
2. Add `--check` to the argument loop and the header comment (`./install.sh --check   report mods not linked and dead links; changes nothing`). It runs `check_links` and exits with its status before anything is linked. `--check` ignores mod names and wins over --setup and --uninstall: handle it right after the argument loop, before the uninstall branch, and check every repo mod.
3. `check_links`: for each name from `list_mods`, `missing <name>` when `$home/mods/<name>` neither exists nor is a link. For each link in `$home/mods/*` that `ours` accepts (install.sh:121: a symlink whose target starts with this checkout's root) and whose target does not exist (`[ ! -e ]`), `dead <name> -> <target>`. For a link outside this checkout, `other <name> -> <target>`, no failure. On any problem, end with `Fix: ./install.sh <missing names>; remove dead links with rm <path>` and return 1; else print `All mods linked.` and return 0. A missing $home/mods counts as empty: the loop over $home/mods/* skips any entry that is not a symlink ([ -L "$p" ] || continue), so every repo mod is reported missing and the exit status is 1. Works with bash 3.2 (no mapfile, no associative arrays).
4. `README.md:103-107`: one line `./install.sh --check         # list mods not linked and dead links`.

## Tests

- T1: the two new tests named in V1 (the cache test covers a changed scanner ignoring a stale cache; the source test's second run covers a cached ledger keeping its source), plus every existing scan, ledger and skill-cost test.
- T2: V4 covers an empty home (all missing, exit 1), a full install (exit 0), and a dead link (exit 1, named). Edge also covered by the code path: a link to another checkout is reported, not failed (not in V4).

## Manual steps

- M1: `./install.sh --check` on this computer lists at least `missing dg-nav`, `missing dg-usage`, `missing dg-dashboard` and `dead dg-project-search`. Then `./install.sh dg-nav dg-usage dg-dashboard`, `rm ~/.config/herdr-app/mods/dg-project-search`, restart Herdr; `./install.sh --check` prints `All mods linked.` (validated by checks only until run live).
- M2: open the Usage page, period 7 days, group Model: rows for Sonnet 5.5, Opus 5.5 and Haiku 5.5 are listed, and the line under the table reads `Read ~/.claude/projects · <n> files · scanned <time> · scanner <hash>` (the path is symlink-resolved, so it may show the target of ~/.claude if that is a link).

## Todo

- [x] T1 scanner hash, source in ledger, both copies identical (V1, V2)
- [x] T1 source line on the page, RECIPE updated (V3)
- [x] T2 install check mode and README line (V4)
- [ ] M1 install check on this computer, missing mods linked, dead link removed
- [ ] M2 Opus row and source line seen on the live Usage page

## As built

- No escalations; T1 (sonnet/medium) and T2 (haiku/medium) passed their checks at the first run.
- T2 widened the `--help` range at `install.sh:24` to `2,11p` (round-2 nit). README.md also carries uncommitted dashboard edits from other work; only the `--check` line is T2's.
- Planner: strong/high, 151487 tokens, explorers 5, follow-ups 1, consult 0, plan-review 1/6/7 (round 1), 1/1 (round 2).

## Baseline
```text
cb7f04190dab6e39dd3761fdae01e7f132b09c94
 M README.md
 M dg-dashboard/README.md
 M dg-dashboard/RECIPE.md
 M dg-dashboard/mods/dg-dashboard/cards.js
 M dg-dashboard/mods/dg-dashboard/chat.js
 M dg-dashboard/mods/dg-dashboard/main.js
 M dg-dashboard/tests/cards.test.mjs
 M dg-dashboard/tests/chat.test.mjs
RM docs/tasks/plan-dashboard-chat.md -> docs/tasks/archive/2026-12-dashboard-chat.md
 M docs/tasks/plan-dashboard-v2.md
?? docs/tasks/plan-dashboard-chat-ui.md
?? docs/tasks/plan-usage-opus-and-powertools.md
```
