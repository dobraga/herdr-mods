# Usage

The `usage` view of dg-nav's main-area stack: plan limits with pace on top, and below them Claude Code token usage and estimated cost read from the local session logs by a Python scanner (`usage-scan.py`). Herdr has no per-agent token data, so the logs are the source.

## What you see

One scrolling page (`overflow_y_scroll`, theme `background`, 13px text, 16px padding, 14px gaps, content at most 1100px wide):

- **Toolbar**: "Usage" (16px semibold); then dim 11px labels, each followed by a small segmented control (framed in `border`, the chosen option `raised` with `foreground` text): Period (Today, 7 days, 30 days; default 7 days), Group by (Space, Session, Model, Skill, Provider; default Space), Provider (All plus one per provider in the ledger: Claude, Codex, OpenCode, Antigravity). At the right, a dim "Scanning…" or "Scanned 3m ago" and a bordered "Refresh" button.
- **Scan error**: one red (`ansi1`) 12px line, only when the last scan failed.
- **Plan limits**: a card (radius 10, `border`, `surface` fill). Header "Plan limits" with a dim "(pace tick = expected use now)". A "Claude" caption, then rows "Claude · 5h" and "Claude · 7d". An "Antigravity" caption (plus an amber `blocked` "stale: <why> · data from 12m ago" when the last `agy` run failed but older bars exist), then one row per bucket, "<group> · Five Hour|Weekly". A row is a 240px name, a 320×6 bar (fill = used %, colored by `paceLevel`: `ansi1` critical, `blocked` warn, `ansi2` ok), a 2px `foreground` tick at the pace (70 % opacity, hidden when the status bar's `showPace` is off), then "62% · pace 50% · resets in 2h 05m". Missing data shows a dim "n/a (<reason>)" line: the status bar has not fetched yet, agy not installed, agy failed, or a bucket disabled.
- **Totals**: five equal bordered cells: input, output, cache read, cache write, est. cost (label "est. cost (some models unpriced)" when a model has no price). Values go through `fmtTokens` (950, 12.3K, 1.2M) and `fmtCost` (~$31.40, <$0.01, n/a).
- **Daily bars**: a dim caption "Last 30 days · est. cost per day" (or "tokens per day" when no cost is known), then 30 bars of 14px, 3px apart, at most 60px tall, `accent` (or `raised` when empty), each with a tooltip "<date>: <tokens> tok · <cost>". The bars follow the provider filter, not the period.
- **Table**: a bordered card of 28px rows. Header (dim 11px): Provider, Name, Input, Output, Est. cost; for Skill: Provider, Skill, Loads, ~Tokens, Est. cost. Provider column 100px, name flexible and truncated, numbers 96px right-aligned. A row whose cost misses an unpriced model shows "~$1.20+". Then one row per provider without token data: its name and a dim "n/a (<reason>)", with " · plan limits above" for Antigravity. An empty period says "No usage in this period."

## How it behaves

- **Visibility**: a 2 s timer reads `shared("nav.view")?.id === "usage"`. Hidden: nothing runs. When shown and the last run is 10 minutes old or older (or never), it runs the scanner, `agy` and the session names together (`refresh`); when it just became shown with fresh data it only re-renders. A 60 s timer re-renders while shown (reset times, "ago"). Refresh (an addition to the mockup) rescans at once with `--max-age 0` and re-reads the names; `agy` still runs only when its last start is 10 minutes old.
- **Scanner**: `exec("python3", ["-I", "<appHome>/mods/dg-usage/usage-scan.py", "--max-age", "60"], {timeout: 180000})`; stdout is the ledger JSON. `60`, not 600, so the 10-minute tick never gets back a ledger stamped a moment under 10 minutes ago; a ledger that young (from the dg-skills copy) is reused. A failure keeps the last ledger and shows the error line. The run time is stamped before it starts, so a failing scan retries after 10 minutes, not every tick.
- **Antigravity**: `exec("agy", ["usage", "--json"], {timeout: 25000})`, parsed by `parseAgyUsage`. Exit 127 or "not found" means not installed (n/a). Any other failure or timeout keeps the last good rows and marks them stale.
- **Claude limits**: `shared("usage.data").claude` (`fiveHour`/`sevenDay` `{utilization, resets_at}`), written by dg-status-bar; colors use `shared("usage.settings")` (`colorMode`, `warn`, `critical`, `showPace`). Pace = `paceOf(reset, WINDOW_MS[window])`.
- **Session names**: for each agent in `agents()` whose program is Claude (at most 24): `hc get <address> --json` gives the foreground pid; `~/.claude/sessions/<pid>.json` gives its `sessionId`; that session takes the pane name, else the terminal title. Others show "<cwd folder> · <first 8 of the id>".
- **Space**: `spaceOfCwd(cwd, spaces(), home())`: the space of this machine whose `folder` holds the session's cwd, longest folder first, on a path boundary; an empty folder means home; no match goes under "Other".
- The views (`ledger.js`) are pure: `filterPeriod` cuts days and re-sums sessions and skills from their per-day parts; `filterProvider`; `groupBy(kind, ctx)` sorted by cost then tokens (skills by loads); `totals` (with `partial`); `dailyBars`; `naProviders`.

### The scanner (`usage-scan.py`)

Standard library only, run with `python3 -I`. Arguments: `--providers claude,codex,opencode,antigravity` (default all), `--projects` (default `~/.claude/projects`), `--home` (where the other providers' data would be, default `~`), `--cache` (default `~/.cache/herdr-usage/ledger.json`), `--days 30`, `--max-age 600` (seconds; a younger cached ledger is printed at once), `--now` (ISO, for tests).

- Only Claude has a reader (docs/research/usage-data.md: the Codex, OpenCode and Antigravity token verdicts are no-go). The others appear in `providers` as `{status: "n/a", reason}`: "no readable token data" when their data exists (`~/.codex/sessions`, `~/.local/share/opencode/opencode.db`, `~/.gemini/antigravity/conversations`), else "no data on this machine". They add no rows.
- Walks `--projects` recursively (subagent logs included), files modified in the last `--days`. Per file the cache keeps `[size, mtime, offset]`. An unchanged file is skipped. Otherwise it reads from the offset to the last newline: a half-written last line waits for the next run. A file smaller than its offset is read again from 0. Lines are parsed only if they hold `"usage"`, `"Skill"`, `isMeta` or `<command-name>`. Bad lines are skipped.
- Tokens: assistant lines with `message.usage` and `message.model` (`<synthetic>` ignored). Each `message.id` counts once through a seen-set kept in the cache across files and runs: one response is written as one line per content block, and resumed sessions copy ids. Days are local dates from `timestamp`. Sessions are keyed by the line's `sessionId`, with the line's `cwd`, first and last time, last model and a per-day breakdown.
- Skill loads (Claude only):
  - A `Skill` `tool_use` block counts one load, deduplicated by its id. Its size comes from the later user line with `isMeta` and `sourceToolUseID` = that id, not from the `tool_result`, which only says "launching".
  - A slash command line (`<command-name>/x</command-name>`) counts only when the next `isMeta` user line has `parentUuid` = the command's `uuid` (the skill body). Built-ins such as `/clear` have no such line.
  - Estimated tokens = the body's text characters / 4, priced at the session model's input price.
  - Loads waiting for their body are kept in the cache for 2 days.
- Prices: the `PRICES` table, per model, in USD per million tokens (input, output, cache read, 5-minute cache write, 1-hour cache write). It was copied on 2026-12-11 from the claude-api skill, and the date is in a comment. 1-hour cache writes (`usage.cache_creation.ephemeral_1h_input_tokens`) use their own price. Claude Haiku 5.5 has a second card for prompts over 100K tokens. Model names lose a `-YYYYMMDD` suffix and a `[…]` tag. A model missing from the table counts tokens with a null cost.
- Keeps `--days` days. Seen ids, sessions and skills older than that are pruned. The cache `{version, key, ledger, state}` is written through a temp file in the same folder and renamed. `key` (projects, providers, days, scanner) must match, or the scan starts over: a changed scanner rereads the logs from the start (about 12 s cold, 2026-12-12).
- Prints `{version, generatedAt, days: {date: {model: {provider, in, out, cacheRead, cacheWrite, cost}}}, sessions: {id: {provider, cwd, first, last, model, in, out, cacheRead, cacheWrite, cost, unpriced?, byDay: {date: {in, out, cacheRead, cacheWrite, cost}}}}, skills: {name: {provider, loads, tokensEst, costEst, last, byDay: {date: loads}, tokensByDay, costByDay}}, providers, source: {projects, files, scanner}}`. The page shows `source` under the table.
- Measured on the author's logs (2026-12-11, about 3500 recent files, 1.9 GB): a cold scan took 11.3 s and the next one 0.23 s. The ledger was about 0.7 MB and the cache about 3.6 MB.

## Built from

Files in `mods/dg-usage/`:
- `mod.json`: `{ "place": "none", "title": "Usage" }`.
- `main.js`: the `Usage` view (default export): toolbar, limits, totals, bars, table, the timers and the three loaders.
- `ledger.js`: pure views over the ledger: `PERIODS`, `GROUPS`, `providerLabel`, `dayKey`, `lastDays`, `filterPeriod`, `filterProvider`, `totals`, `dailyBars`, `spaceOfCwd`, `groupBy`, `naProviders`, `fmtTokens`, `fmtCost`.
- `agy-limits.js`: pure `parseAgyUsage(text)` → `[{group, window, pctUsed, resetsAt, disabled}]` or null (any non-`SUCCESS` status or unparsable text), and `windowLabel`. The confirmed JSON shape is in its header comment.
- `pace.js`: a byte copy of `dg-status-bar/mods/dg-status-bar/pace.js` (`WINDOW_MS`, `PACE_MARGIN`, `paceOf`, `paceLevel`). Edit the status bar's copy and copy it over; check V6 compares them with `cmp`.
- `usage-scan.py`: the scanner. dg-skills keeps a byte copy for its per-skill cost.

Tests (`bun test dg-usage/tests`):
- `scan.test.mjs`: runs the scanner with `python3 -I` on copies of the fixtures in a temp folder, with `TZ=UTC` and a fixed `--now`. It covers:
  - totals per day and model, and session and skill rows;
  - a duplicate id counted once, also across files;
  - a bad line skipped;
  - an appended line counted on the next run only, and a partial line waiting;
  - `--max-age` returning the cache, and `--days`;
  - local days in another TZ;
  - each provider: OpenCode's SQLite file is built in the test.
- `ledger.test.mjs`: the views, including an empty ledger.
- `agy-limits.test.mjs`: a synthetic `agy` answer, inline.

Fixtures, all synthetic and hand-written:
- `tests/fixtures/projects/-tmp-demo/s1.jsonl` (Claude);
- `tests/fixtures/home/.codex/sessions/2026/12/01/rollout-demo.jsonl` (Codex);
- `tests/fixtures/home/.gemini/antigravity/conversations/demo.db`: an empty file, so Antigravity's data folder exists.

Imports:
- `gpui-kit` (`View`, `div`) and `gpui-base` (`v_flex`, `h_flex`).
- `herdr`: `agents`, `appHome`, `checking`, `exec`, `hc`, `home`, `readTextFile`, `shared`, `spaces`, `theme`.

`init` starts no timer when `checking()`.

`shared()` keys read: `nav.view` (from dg-nav), `usage.data` and `usage.settings` (from dg-status-bar). It writes none.

## Watch out

- **Runs programs**: `python3` (the scanner), `agy usage --json` (about 3 to 5 s, at most every 10 minutes and only while shown), and `hc get` for each Claude agent.
- **Files**: it reads `~/.claude/projects` (read-only) and `~/.claude/sessions/<pid>.json`. It writes only `~/.cache/herdr-usage/ledger.json`. **Network**: only what `agy` does itself.
- Claude's log format may change. The scanner skips what it does not know, and its tests run on synthetic fixtures. If totals look doubled, check that `message.id` is still the dedupe key.
- Costs are estimates from list prices. Plans billed by subscription do not pay them. Update `PRICES` when prices change, and the dg-skills copy with it.
- A hidden view keeps its timers (dg-nav does not pause it), so every loader checks `nav.view` first.
