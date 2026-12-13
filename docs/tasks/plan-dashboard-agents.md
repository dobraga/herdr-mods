# Plan: Dashboard agent identity and a New agent popup

Status: draft, waiting for approval (2026-12-12).

## Goal

Each agent in the Dashboard shows its own icon and color (Claude, AGY, Codex, pi) in the project rows, the thread header, new per-project agent tabs, reply bubbles and the message box. A "New agent" popup starts one of the four in a new background tab of a project's space, and its card opens selected.

## Approach

The icons are Herdr's own agent logos, copied into the mod and drawn as one-color glyphs on a tinted tile, with the state dot on the tile's corner. The four agents are a fixed table in code.

```mermaid
flowchart LR
  B["New agent button / row + / + agent tab"] --> P["Popup: agent, project, model, first message"]
  P -->|"new tab in the space, in the background"| H[Herdr starts the agent]
  P -->|"note: space + tab name"| D[Dashboard]
  H -->|agent appears| D -->|"card with that space and name"| S[Card selected]
```

- **Kind detection:** from what Herdr already reports for each agent (its program, else its app name). Alternative: parse the screen; rejected, Herdr already knows.
- **Icons:** copies of Herdr's agent logos in the mod. Alternative: the mockup's hand-drawn glyphs; rejected, the mockup asked for the real logos.
- **Popup:** a Herdr popup at the pointer, as the New menu and the Git context menu do. Alternative: a panel drawn inside the Dashboard; rejected, no mod here draws one and layering is untested.
- **Agent tabs replace the indented agent rows** under a project, as in the mockup. The sidebar width stays 280 px (another plan pins it).
- **Start command:** the command Herdr's New menu uses for that agent on that machine, plus `--model` for Claude. The first message uses Herdr's own "first message" of a new tab.
- **Model:** Claude offers Default, Opus, Sonnet, Haiku; the other three only their default. The header shows the model only for agents started here.
- **Labels in English**, like the rest of the mod; the mockup's Portuguese is not used.

## Steps

- T1 Agent table, kind detection, new-tab arguments, icons, tests
- T2 Icons in the view, agent tabs, New agent popup, docs

## Tests

- V1 The agent table, kind detection, tab arguments, selection of the new card and the saved model pass their tests; the four icons are in the mod.
- V2 Herdr's mod check and all Dashboard tests pass; the view draws the icons, tabs and buttons and opens the popup; the popup starts the tab.
- V3 README, RECIPE and NOTICE describe the icons, tabs, popup and logo credits.
- V4 The Dashboard checks of the other open plans still pass.
- Manual: each agent kind shows its logo and color in the row, header, tab, bubble and message box.
- Manual: a project with two agents shows a small icon stack and two tabs.
- Manual: the header button, a row's hover "+" and the "+ agent" tab open the popup, the last two with their project chosen.
- Manual: Open starts the agent in a new tab of that space, the Dashboard stays shown and the new card opens selected.
- Manual: Claude with Sonnet and a first message starts with that model, gets the message, and the header shows "Claude Code · Sonnet".

## Risks

- Validated by build and tests only, NOT tested live until the manual steps run.
- If something renames the new tab before the agent reports in, the card still appears but is not selected.
- The logos are their owners' trademarks; the copies are credited in NOTICE.

## Open questions

- Gate: run this plan after the two draft Dashboard plans (answer-blocked, screen-markdown), which edit the same files? Recommended: after both have landed; running first makes screen-markdown's "view untouched" check fail.
- An "Other folder…" choice that opens a new space? Default: no, only open spaces in v1.
- Models for AGY, Codex and pi? Default: no, their default model only.
- Re-shoot the gallery preview? Default: no, later with the demo tools on the Linux machine.

# Spec

Terms: Herdr = the desktop terminal app these mods run in; Dashboard = the `dg-dashboard` mod (the `dashboard` view of dg-nav); `hc` = Herdr's CLI; card = one entry of `dashboard.json`, following one agent by space and label; label = `pane_name || tab_name` (`labelOf`, `cards.js:79`); bound = `[{card, agent}]` from `bindCards`; project = one space with bound agents (`groupProjects`); thread = the right pane for the selected card; kind = one of `claude`, `agy`, `codex`, `pi` (the `AGENTS` table, Decision 1); tile = look.js `tile(t, icon, color, size, iconSize)` (`look.js:71-75`, a tinted rounded square with the glyph); `svg(path)` = gpui-kit's one-color image, drawn as a mask in the element's text color (`gpui-kit.d.ts:20321-20338`); `knownAgents({ on })` = Herdr's list of agents with their `run` argv per machine (`gpui-kit.d.ts:22399`); `run("tab.new", {...})` = Herdr's command to open a tab (`gpui-kit.d.ts:22425-22430`: `name, space, folder, argv, task` = first message, `focus`); popup = `openOverlay({ mod, kind: "popup", ... })` (`gpui-kit.d.ts:22814-22839`), a second instance of the mod that gets `props().overlay`; shared value = `shared(key)` / `setShared(key, value)`, persisted, seen by every mod; `dashboard.new` = the new shared key (Decision 6); Herdr icons = `~/.config/herdr-app/icons/` (LobeHub icons, MIT, and the agents' own marks: its `LICENSES.md`); `herdr-app check <dir>` = Herdr's mod validator; `verify_plan.py` = plan-tasks' check runner; plan stems = files `docs/tasks/<stem>.md`.

## Scope

Repo `C:\Users\dougl\src\herdr-mods`, branch `main` (as requested; commit only when the person asks). Ranges at `2d8dbf3`; if another plan landed first (Gate), find each range by the quoted code, not the line number.

- New: `dg-dashboard/mods/dg-dashboard/agents.js`, `dg-dashboard/mods/dg-dashboard/newagent.js`, `dg-dashboard/mods/dg-dashboard/icons/{claude,agy,codex,pi}.svg`, `dg-dashboard/tests/agents.test.mjs`; behaviour change: yes.
- `dg-dashboard/mods/dg-dashboard/cards.js:46-57` (`cleanSaved` keeps `model`), new `setModel` after `markSeen` (`:170-175`); behaviour change: yes.
- `dg-dashboard/tests/cards.test.mjs`: two tests appended, imports extended; behaviour change: no.
- `dg-dashboard/mods/dg-dashboard/main.js`: `:1-24` (header comment, imports), `:47-48` (overlay branch at the top of `init`), `:110-118` (`tick`: pending selection, `model` in `sig`), new `openNewAgent` after `send` (`:168-186`), `:188` (`titleOf`, removed), `:313-316` (`render`: popup branch), `:338-352` (header button, empty-state hint), `:363-395` (sidebar rows), `:413-420` (thread header, tabs row), `:429-437` (agent bubble), `:461-467` (composer); behaviour change: yes.
- `dg-dashboard/README.md:9-15` (one Highlights bullet, only if fewer than six), `:48-49` (Usage: rows, header), a new Usage bullet after `:49`, `:60` (Requirements); behaviour change: no.
- `dg-dashboard/RECIPE.md:9-21` (What you see), `:25-26` (D1, D2), a new `D-new` block after the last D section, `:49-63` (Built from, Tests, Imports, shared keys); behaviour change: no.
- `NOTICE`: one paragraph appended at the end; behaviour change: no.
- Not touched: `look.js`, `exec-limit.js`, `chat.js`, `live.js`, `mod.json`, `preview.png`, root `README.md` (the Dashboard row quotes README line 3, unchanged).

Prerequisites: HEAD `2d8dbf3` (`git rev-parse --short HEAD`, 2026-12-12). `git status --short` (2026-12-12): every owned path clean; untracked `docs/tasks/plan-dashboard-answer-blocked.md` and `docs/tasks/plan-dashboard-screen-markdown.md` (other sessions). Tools: Git Bash, `bun` 1.4.5, `herdr-app`, `rg` 16.0.0, `awk`, `python3`; Herdr icons present at `~/.config/herdr-app/icons/` (claude.svg 424 B, antigravity.svg 7634 B, codex.svg 1769 B, pi.svg 401 B, agent.svg 427 B: `wc -c`, 2026-12-12). Baseline (planner run, 2026-12-12): `bun test dg-dashboard/tests` 31 pass, 0 fail; `herdr-app check dg-dashboard/mods/dg-dashboard` passed. Open plans whose checks name owned paths (planner run of each line, 2026-12-12):
(1) plan-dashboard-chat-ui V1 (pins test names in `cards.test.mjs`, no `herdr|gpui` import in `cards.js`), V2 (exactly one `InputState.new(` and one `ScrollHandle.new(` in `main.js`, before `if (checking()) return;`; `const SIDEBAR_W = 280;`; many `main.js` strings), V4 (README `project`, `unread`, `Agent is waiting for you`, `page tab`, `ctrl-space 6`; RECIPE words), V5: all pass; kept (Decisions 4, 7).
(2) plan-dashboard-v2 V5 (test names), V10 (`header(t, { icon: "mods/dg-dashboard/dashboard.svg", title: "Dashboard"`, no `dash-add` in `main.js`/`cards.js`, `page tab`): pass; kept (ids in Decision 7 avoid `dash-add`).
(3) plan-gallery-marketing V2 (README shape: 3-6 Highlights bullets), V6 (first three Highlights equal `tools/slides/slides.json`), V9 (README line 3 equals the root table): pass; kept (Decision 9).
(4) plan-rail-git-tabs V5: fails today, before this plan (exit 1, unrelated `ctrl-space` pins of other mods); not re-run.
(5) plan-dashboard-answer-blocked (draft) owns `main.js`, `cards.js`, `cards.test.mjs`, README, RECIPE; its V2 needs one `InputState.new(` in `main.js` (kept: the popup's input is made in `newagent.js`). plan-dashboard-screen-markdown (draft) owns `chat.js`, `chat.test.mjs`, RECIPE; its V3 asserts `git diff --quiet 2d8dbf3 -- main.js cards.js`, which this plan breaks by design. Order: the Gate. V4 re-runs their other Dashboard checks once their Status no longer starts with `Status: draft`.
(6) NOTICE: plan-live-ports V4 greps it; this plan only appends.

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 Agent table, kind detection, new-tab arguments, pending match, card model, icons, tests | medium | mid | Create `dg-dashboard/mods/dg-dashboard/agents.js`; Create `dg-dashboard/mods/dg-dashboard/icons/claude.svg`; Create `dg-dashboard/mods/dg-dashboard/icons/agy.svg`; Create `dg-dashboard/mods/dg-dashboard/icons/codex.svg`; Create `dg-dashboard/mods/dg-dashboard/icons/pi.svg`; Modify `dg-dashboard/mods/dg-dashboard/cards.js`; Create `dg-dashboard/tests/agents.test.mjs`; Modify `dg-dashboard/tests/cards.test.mjs` | - | 1 | V1 |
| T2 Icons in the view, agent tabs, New agent popup, README, RECIPE, NOTICE | high | mid | Modify `dg-dashboard/mods/dg-dashboard/main.js`; Create `dg-dashboard/mods/dg-dashboard/newagent.js`; Modify `dg-dashboard/README.md`; Modify `dg-dashboard/RECIPE.md`; Modify `NOTICE` | T1 | 2 | V2, V3, V4 |
| T3 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-dashboard-agents.md` | T1, T2 | 3 | `python3 -I C:/Users/dougl/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-dashboard-agents.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

## Checks

```verify
V1: T=dg-dashboard/tests; D=dg-dashboard/mods/dg-dashboard; bun test $T/agents.test.mjs $T/cards.test.mjs && for n in 'kindOf: the program key first, then the app; claude-code and antigravity are aliases; anything else is null' 'uniqueLabel: the base when free, else the first free numbered name' 'agentArgv: the installed run of the agent, else its command; a model flag only for a listed model' "newAgentTab: a background tab in the space's folder; the prompt is its task; a blank prompt gives none" 'newAgentTab: no space or an unknown kind gives null' 'pendingCard: the bound card with the space and label; null while waiting; expired after two minutes' "whoOf: the agent's name and the model's label; an unknown agent shows its program name" 'AGENTS: claude, agy, codex and pi, each with its icon file in the mod'; do rg -qF "test(\"$n" $T/agents.test.mjs || { echo "missing: $n"; exit 1; }; done && rg -qF 'test("parseStore: a model is kept when it is a non-empty string, else left out' $T/cards.test.mjs && rg -qF "test(\"setModel: sets one card's model; the same array when unchanged or the card is missing" $T/cards.test.mjs && rg -qF '<title>Claude Code</title>' $D/icons/claude.svg && rg -qF '<title>Antigravity</title>' $D/icons/agy.svg && rg -qF 'viewBox="0 0 800 800"' $D/icons/pi.svg && rg -qF '<title>Codex</title>' $D/icons/codex.svg && rg -qF 'fill="currentColor"' $D/icons/codex.svg && ! rg -qF 'fill="#fff"' $D/icons/codex.svg && ! rg -qF 'linearGradient' $D/icons/codex.svg && rg -qF 'focus: false' $D/agents.js && rg -qF 'export const PENDING_MS = 120_000;' $D/agents.js && rg -qF 'export const UNKNOWN_ICON = "icons/agent.svg";' $D/agents.js && ! rg -q 'from "(herdr|gpui-kit|gpui-base)"' $D/agents.js $D/cards.js
V2: D=dg-dashboard/mods/dg-dashboard; M=$D/main.js; N=$D/newagent.js; herdr-app check $D 2>&1 | grep -q 'check passed' && bun test dg-dashboard/tests && test "$(rg -c 'InputState\.new\(' $M)" = 1 && test "$(rg -c 'InputState\.new\(' $N)" = 1 && for f in 'if (p.newAgent)' 'renderNewAgent(this)' 'openOverlay({ mod: "dg-dashboard", kind: "popup"' 'newAgent: true' 'shared("dashboard.new")' 'setShared("dashboard.new", null)' 'pendingCard(' 'setModel(' 'kindOf(' 'whoOf(' '"dash-new"' 'proj-new-${p.space}' '"agent-tab-new"' 'agent-tab-${b.card.id}' '.on_hover(' '.invisible()' '.absolute().right(-3).bottom(-3)' 'header(t, { icon: "mods/dg-dashboard/dashboard.svg", title: "Dashboard"' 'const SIDEBAR_W = 280;'; do rg -qF "$f" $M || { echo "main.js lacks: $f"; exit 1; }; done && ! rg -qF 'p.name.slice(0, 1)' $M && ! rg -qF 'row(`agent-${b.card.id}`' $M && ! rg -q 'dash-add' $M $D/cards.js && for f in 'run("tab.new", r.args)' 'setShared("dashboard.new", {' 'knownAgents({ on' 'closeOverlay(' 'newAgentTab(' 'export function initNewAgent(' 'export function renderNewAgent('; do rg -qF "$f" $N || { echo "newagent.js lacks: $f"; exit 1; }; done
V3: R=dg-dashboard/README.md; C=dg-dashboard/RECIPE.md; rg -qF 'New agent' $R && rg -qF '+ agent' $R && rg -qF 'Claude, AGY, Codex and pi' $R && ! rg -qF 'avatar letter' $R && ! rg -qF 'one indented row each' $R && for w in agents.js newagent.js kindOf newAgentTab pendingCard whoOf setModel dashboard.new icons/ tab.new knownAgents; do rg -qF "$w" $C || { echo "RECIPE lacks: $w"; exit 1; }; done && ! rg -qF '32px round avatar' $C && rg -qF 'dg-dashboard/mods/dg-dashboard/icons' NOTICE && rg -qF 'LobeHub' NOTICE
V4: run() { f=docs/tasks/$1.md; test -f "$f" || return 0; l=$(awk '/^.{3}verify/{f=1;next}/^.{3}$/{f=0}f' "$f" | rg "^$2: "); test -n "$l" || { echo "no $1 $2"; return 1; }; bash -c "${l#*: }" >/dev/null 2>&1 </dev/null || { echo "pin failed: $1 $2"; return 1; }; }; for p in plan-dashboard-chat-ui:V1 plan-dashboard-chat-ui:V2 plan-dashboard-chat-ui:V4 plan-dashboard-v2:V5 plan-dashboard-v2:V10 plan-gallery-marketing:V2 plan-gallery-marketing:V6 plan-gallery-marketing:V9; do run ${p%%:*} ${p#*:} || exit 1; done && for p in plan-dashboard-answer-blocked:V1 plan-dashboard-answer-blocked:V2 plan-dashboard-answer-blocked:V4 plan-dashboard-screen-markdown:V1 plan-dashboard-screen-markdown:V2 plan-dashboard-screen-markdown:V4; do f=docs/tasks/${p%%:*}.md; test -f $f && rg -q '^Status: draft' $f && continue; run ${p%%:*} ${p#*:} || exit 1; done
```

## Decisions

1. **The agent table** (`agents.js`, pure, no import; tested). Exact constants:
   ```js
   // Agent identity, pure (tested with bun): the four agents the Dashboard knows, how a running agent's kind is read,
   // the arguments of the tab a new one opens in, and how the Dashboard finds its card. main.js and newagent.js draw them.
   const ICONS = "mods/dg-dashboard/icons/";
   export const AGENTS = [
     { kind: "claude", label: "Claude", name: "Claude Code", color: "#e8895a", icon: ICONS + "claude.svg", cmd: "claude",
       models: [{ value: "opus", label: "Opus" }, { value: "sonnet", label: "Sonnet" }, { value: "haiku", label: "Haiku" }], modelFlag: "--model" },
     { kind: "agy", label: "AGY", name: "Antigravity", color: "#7aa2f7", icon: ICONS + "agy.svg", cmd: "agy", models: [], modelFlag: null },
     { kind: "codex", label: "Codex", name: "Codex", color: "#7bd88f", icon: ICONS + "codex.svg", cmd: "codex", models: [], modelFlag: null },
     { kind: "pi", label: "pi", name: "pi", color: "#c49bff", icon: ICONS + "pi.svg", cmd: "pi", models: [], modelFlag: null },
   ];
   export const UNKNOWN_ICON = "icons/agent.svg"; // Herdr's own bot glyph, in its home folder
   export const PENDING_MS = 120_000;
   const ALIAS = { "claude-code": "claude", antigravity: "agy" };
   export const norm = (k) => (typeof k === "string" ? ALIAS[k] ?? k : "");
   export const agentOf = (kind) => AGENTS.find((a) => a.kind === kind) ?? null;
   ```
   Colors are the mockup's foreground colors (`dashboard-agents-mockup.html:21`), fixed across themes (the person asked for orange, blue, green, purple; the theme's ANSI colors have no orange). The alias map is the one in `dg-new-tab/mods/dg-new-tab/model.js:20` (mods share code only by copy).
2. **Functions in `agents.js`** (exact behaviour; each tested in `agents.test.mjs`):
   - `kindOf(agent)`: for `k` of `[agent?.program?.key, agent?.app]`, the first `norm(k)` that `agentOf` knows; else `null`. Source fields: `AgentInfo.app` and `AgentInfo.program.key` (`gpui-kit.d.ts:22556-22558`, `Program.key` at `:22528`).
   - `uniqueLabel(base, taken)`: `base` when not in `taken`, else the first of `` `${base} 2` ``, `` `${base} 3` ``, ... not in it.
   - `agentArgv(kind, known, model)`: `null` for an unknown kind; else a copy of `run` of the first entry of `known` (an array, else `[]`) with `norm(entry.key) === kind` and a non-empty array `run`, else `[a.cmd]`; then `a.modelFlag, model` appended when `model` is one of `a.models[].value` and `a.modelFlag` is set.
   - `newAgentTab({ kind, space, model = null, prompt = "", known = [], taken = [] })`: `null` without `agentOf(kind)` or `space?.id`; else `label = uniqueLabel(kind, taken)` and `args = { name: label, space: space.id, argv: agentArgv(kind, known, model), focus: false }`, plus `folder: space.folder` when it is a non-empty string and `task: prompt.trim()` when that is non-empty; returns `{ label, args }`.
   - `pendingCard(pending, bound, now)`: `null` when `pending` is not an object; `{ expired: true }` when `pending.at` is not finite or `now - pending.at >= PENDING_MS`; `{ id }` of the first `bound` entry with `card.space === pending.space && card.label === pending.label`; else `null`.
   - `whoOf(agent, model)`: `[agentOf(kindOf(agent))?.name ?? agent?.program?.name ?? "Agent", <label of model in that agent's models, else model>]`, empty parts dropped, joined with `" · "`.
3. **Card model** (`cards.js`). `cleanSaved` adds `if (typeof c.model === "string" && c.model) out.model = c.model;` before `return out;` (no key when absent, so existing `deepEqual` tests hold). New `export function setModel(cards, id, model)`: the same array when the card is missing or already has that model; else a new array with that card's `model` set. Store version stays 2: an older build drops the unknown key on read (`cleanSaved`).
4. **Icons** (`icons/`): copies of the Herdr icons, byte for byte, `claude.svg` from `claude.svg`, `agy.svg` from `antigravity.svg`, `pi.svg` from `pi.svg`. `codex.svg` from `codex.svg` with three edits: delete the first `<path ... fill="#fff"></path>` (the background square), replace `fill="url(#lobe-icons-codex-_R_0_)"` with `fill="currentColor"`, delete the `<defs>...</defs>` element. Reason: `svg()` draws a file as a mask in the text color (`gpui-kit.d.ts:20334-20335`), so only the shape counts; codex's opaque background would draw a full square. Unknown agents use `UNKNOWN_ICON` (Herdr's `icons/agent.svg`, referenced, not copied: dg-new-menu already draws `icons/shell.svg` from Herdr's home, `dg-new-menu/mods/dg-new-menu/main.js:72`).
5. **Badge** (in `render` of `main.js`, one helper, used everywhere):
   ```js
   const badgeOf = (agent, size, iconSize, dotSize = 0) => {
     const a = agentOf(kindOf(agent));
     const el = tile(t, a?.icon ?? UNKNOWN_ICON, a?.color ?? t.muted, size, iconSize);
     return dotSize ? div().relative().flex_none().child(el)
       .child(div().absolute().right(-3).bottom(-3).size(dotSize).rounded_full().bg(stateColor[agent?.status] ?? t.dim).border(2).border_color(surface(t))) : el;
   };
   ```
   (the corner-dot pattern of `dg-agents/mods/dg-agents/main.js:336-338`). Sizes from the mockup: project row 34/20 with dot 10; stack 18/11; thread header 42/26 with dot 12; agent tab 20/12; bubble 22/13; composer 24/14. `tile` is imported from `./look.js` (already exported, `look.js:71`); look.js itself is not edited.
6. **Pending selection** (`dashboard.new`). The popup, after `run("tab.new", r.args)`, calls `setShared("dashboard.new", { space: space.id, label: r.label, model: f.model, at: Date.now() })`. In `tick`, after `this.bound = orderCards(r.bound);` and before the fallback `select`: `const pending = shared("dashboard.new"); const hit = pendingCard(pending, this.bound, now);` then, when `hit?.id`: if `pending.model`, `this.saved = setModel(this.saved, hit.id, pending.model)`, rebind `this.bound` cards by id (as `markSeenCards` does, `main.js:132-133`) and `this.queueSave(this.saved)`; then `this.select(hit.id, cx)`. When `hit` is truthy (found or expired): `setShared("dashboard.new", null)`. The `sig` array gains `b.card.model`. The tab opens with `focus: false` (`gpui-kit.d.ts:22426-22429`: keeps the shown space, tab and focus), so the Dashboard stays shown.
7. **View changes** (`main.js`):
   - Imports: `props`, `openOverlay`, `setShared` added to the `herdr` import; `tile` to the `./look.js` import; `setModel` to the `./cards.js` import; new `import { agentOf, kindOf, whoOf, pendingCard, UNKNOWN_ICON } from "./agents.js";` and `import { initNewAgent, renderNewAgent } from "./newagent.js";`. Header comment: one sentence on icons, tabs and the popup.
   - `init`: first statements `const p = props() ?? {};` and `if (p.newAgent) { initNewAgent(this, p, cx); return; }` (the `props()` pattern of `dg-changes/mods/dg-changes/main.js:186-197`). The existing `InputState.new(` stays the only one in `main.js`. `this.hoverProj = null;` joins the fields before `if (checking()) return;`.
   - `render`: first statement `if (this.form) return renderNewAgent(this);`.
   - `openNewAgent(space)`: `openOverlay({ mod: "dg-dashboard", kind: "popup", width: 360, height: 480, props: { newAgent: true, space: space ?? this.bound.find((b) => b.card.id === this.selected)?.card.space ?? "" } });` Props are flat (`docs/tasks/lessons.md:10`: nested objects are dropped).
   - Header: `right: [button(t, "dash-new", "New agent", () => this.openNewAgent(null), { kind: "accent", icon: "+" })]` added to the existing `header(t, {...})` call after `subtitle`. Empty state hint: `Start one with New agent, or in any terminal.`
   - Project row: the 32 px letter avatar (`:373-374`) becomes `badgeOf(first.agent, 34, 20, 10)`; the `dot(first.agent.status)` of `:377` goes. Under the preview line, when `p.agents.length > 1`: `h_flex().gap(3).pt(2)` of `badgeOf(b.agent, 18, 11)` for the first 5 agents, then a dim `+N` text when there are more. Last child: `iconButton(t, `proj-new-${p.space}`, "+", `New agent in ${p.name}`, () => this.openNewAgent(p.space))` with `.when(this.hoverProj !== p.space, (el) => el.invisible())`. The row gets `.on_hover((h, cx) => { const v = h ? p.space : this.hoverProj === p.space ? null : this.hoverProj; if (v !== this.hoverProj) { this.hoverProj = v; cx.notify(); } })`. The row is highlighted when the selected card's space is `p.space`. The indented agent rows (`:383-392`) and the `one` variable go.
   - Thread header: `dot(a.status)` becomes `badgeOf(a, 42, 26, 12)`; the title line becomes an `h_flex().gap(8).items_center().min_w(0)` of the space name (`c.spaceName || c.space`, 13 px semibold, truncate) and `whoOf(a, c.model)` (11.5 px, `t.muted`, `flex_none`). `titleOf` is removed (no other caller).
   - Agent tabs: a row `h_flex().id("dash-agent-tabs").flex_none().px(PAD).pt(6).gap(4).items_end().border_b(1).border_color(t.border)` between the thread header and the banner, always shown: one tab per agent of the selected card's project (`projects.find((p) => p.space === c.space)?.agents ?? [sel]`), id `` `agent-tab-${b.card.id}` ``, `h(28).px(10).gap(6).rounded_t(s.r(8))`, `t.selected` background when it is the open card else `t.hover` on hover, children `badgeOf(b.agent, 20, 12)`, `b.card.label || agentOf(kindOf(b.agent))?.label || "agent"` and the unread `badge(n)` when `n > 0`; a click selects it (`cx.stop_propagation()` first). Last, the tab `"agent-tab-new"`: text `+ agent` in `t.accent`, a click calls `this.openNewAgent(c.space)`.
   - Agent bubble: its `h_flex` gets `.items_end().gap(8)` and a first child `badgeOf(a, 22, 13)`. Your bubbles are unchanged.
   - Composer: first child `badgeOf(a, 24, 14)` before the box.
8. **Popup** (`newagent.js`; imports `InputState`, `Input`, `h_flex`, `v_flex` from `gpui-base`, `div` from `gpui-kit`, `agents`, `spaces`, `knownAgents`, `run`, `setShared`, `closeOverlay`, `theme` from `herdr`, `tile`, `segmented`, `button`, `field`, `style`, `tint` from `./look.js`, `AGENTS`, `agentOf`, `norm`, `newAgentTab` from `./agents.js`, `labelOf` from `./cards.js`):
   - `export function initNewAgent(view, p, cx)`: picks the space `spaces().find((s) => s.id === p.space)`, else the active one, else the first, else none; sets `view.form = { overlay: p.overlay, kind: "claude", space: <id or null>, model: null, known: new Map(), checking: new Set(), done: false }`; makes `view.prompt = InputState.new({ placeholder: "e.g. review PR #42" })` with `view.prompt.on("submit", (_e, cx) => openAgent(view, cx))` (the only `InputState.new(` in the file; made in `init`, like dg-changes' branch filter, `dg-changes/mods/dg-changes/main.js:194-197`); calls `loadKnown(view, space, cx)`.
   - `loadKnown(view, space, cx)`: key `space?.machine || ""`; skip when already in `known` or `checking`; else add to `checking` and `cx.spawn` an `await knownAgents({ on: space?.machine || null })` (a failure stores `[]`), store it, remove from `checking`, `cx.notify()`. Same call as `dg-new-tab/mods/dg-new-tab/main.js:42-49`.
   - `openAgent(view, cx)`: return when `done`, when the space is gone or while its machine is in `checking`; `taken` = `labelOf` of every `agents()` entry with that `space` plus the `name` of each of `space.tabs`; `r = newAgentTab({ kind, space, model, prompt: view.prompt.value(), known: known.get(key), taken })`; when `r`: `done = true`, `run("tab.new", r.args)`, `setShared("dashboard.new", { ... })` (Decision 6), `closeOverlay(f.overlay)`.
   - `export function renderNewAgent(view)`: `v_flex().id("new-agent").size_full().bg(t.popover).p(14).gap(8).text_size(12.5).text_color(t.foreground)` with: title `New agent` (13 px semibold); a row of four options (`h_flex().gap(8)`, each `v_flex().id(`new-kind-${a.kind}`).flex_1().py(10).gap(6).items_center().rounded(s.r(12)).border_1()`, accent border and `tint(t.accent, "1a")` background when chosen, else `t.border` and hover `t.hover`; `tile(t, a.icon, a.color, 34, 20)` and `a.label`; a click sets `kind`, and `model` to null when the new agent does not list it); a dim `Project` label and a list `v_flex().id("new-space-list").max_h(140).overflow_y_scrollbar()` of rows `new-space-<index>` (space name, dim folder, and the machine name when set; `t.selected` when chosen; a click sets `space` and calls `loadKnown`), or `No spaces open` when none; a dim `Model` label and `segmented(t, "new-model", [{ value: "", label: "Default" }, ...a.models], f.model ?? "", (v, cx) => { f.model = v || null; cx.notify(); })` only when the agent lists models; a dim `First message (optional)` label and `field(t).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).child(Input.new(view.prompt).w_full().text_size(12.5).text_color(t.foreground))`; a right-aligned row with `button(t, "new-cancel", "Cancel", () => closeOverlay(f.overlay))` and `button(t, "new-open", <"Checking…" while the machine is in checking, else "Open">, (cx) => openAgent(view, cx), { kind: "accent", off: <checking or no space> })`. Esc closes the popup (Herdr closes the top popup, `gpui-kit.d.ts:22841-22842`).
9. **Docs.** README: Usage bullet 1 says each project row shows the icon of its most urgent agent with the state dot on its corner, a small icon stack when it has two or more agents, and a "+" on hover that opens New agent for that project; bullet 2 says the thread header shows the agent's icon, the project and `Claude Code · <model>` (the model only for agents started from the Dashboard), and that a tab row lists the project's agents (icon, name, unread count) and ends with `+ agent`. A new Usage bullet: **New agent** (header button, row `+`, `+ agent` tab) opens a popup: Claude, AGY, Codex and pi, a project, a model (Claude only), an optional first message; Open starts it in a new background tab of that project's space with the command Herdr's New menu uses (plus `--model`), and its card opens selected. Highlights: add `- **Start agents here.** ...` only when the section has fewer than six bullets (gallery V2 caps it at six; the first three stay as they are for gallery V6). Requirements line 60: icons and colors for Claude Code, AGY, Codex and pi; others get a generic icon. Keep every string other plans pin (Prerequisites). RECIPE: replace the avatar and indented-row text, document `agents.js` (each export), `newagent.js`, `icons/`, the badge sizes, the tabs row, `tab.new` with `focus: false`, `knownAgents`, the `dashboard.new` key (read and written; the "Writes none" line changes), `setModel`, the new imports, and a `D-new` section with Decisions 5-8; keep `groupProjects`, `unreadCount`, `markSeen`, `chatItems`, `SIDEBAR_W`, `SELECTED_MS`, `ScrollHandle`, `tasks.runs`, `dashboard.json`. NOTICE: append `dg-dashboard/mods/dg-dashboard/icons/claude.svg, agy.svg, codex.svg and pi.svg are copies of Herdr's agent icons (claude.svg, antigravity.svg, codex.svg, pi.svg in ~/.config/herdr-app/icons; from LobeHub icons, MIT, and the agents' own marks). codex.svg drops its background square and gradient so it draws as one tinted glyph. The marks are their owners' trademarks.`

## Alternatives considered

- Kind from the screen text or the tab name: Herdr already reports `program.key` and `app` per agent (`gpui-kit.d.ts:22556-22558`); a tab name can be anything.
- Herdr's icons by path (`svg("icons/claude.svg")`) instead of copies: codex's file has an opaque background square, so it draws as a filled square in mask mode (`~/.config/herdr-app/icons/codex.svg`, first path `fill="#fff"`); a fixed copy is needed anyway, and copies keep all four alike.
- The mockup's hand-drawn glyphs: the mockup itself asks for the real logos (`dashboard-agents-mockup.html:125`).
- gpui-kit `Popover`/`Popup` or an absolute panel inside the view: no mod in this repo uses them (explorer-3); three triggers would need three anchored surfaces; the popup overlay is used by dg-new-menu, dg-changes and dg-ports.
- Agent commands fixed as `[cmd]` only: on another machine or a login-shell PATH the bare name may not start; `knownAgents` gives the `run` Herdr's New menu uses (`dg-new-menu/mods/dg-new-menu/main.js:70`). The bare command stays the fallback.
- Typing the first message with `hc send` after start: `tab.new` takes `task` (its first message) natively.
- Theme ANSI colors for the agents: no orange, and an agent's color would change with the theme.

## Non-goals

The "Terminal ↗" button; the agent list in `dashboard.json`; an "Other folder…" choice; graying out agents that are not installed; models for AGY, Codex and pi; detecting the model of agents not started here; a new `preview.png`; edits to look.js.

## Risks

- Tab renamed before the agent reports in: no selection (the card still appears; `dashboard.new` expires after 2 minutes).
- `program.key`/`app` values for AGY and pi are taken from `dg-new-tab/mods/dg-new-tab/model.js:2,20` and `dg-inbox/mods/dg-inbox/asks.js:197` [UNVERIFIED live]: Manual M1.
- `task` on `tab.new` for AGY and pi [UNVERIFIED]: Manual M5 checks Claude; a missing first message on another agent is cosmetic.
- The antigravity copy uses an SVG `<mask>`; drawn as a mask it should keep the arch shape [UNVERIFIED]: Manual M1.
- After this plan, plan-dashboard-screen-markdown's V3 (`git diff --quiet 2d8dbf3 -- main.js cards.js`) fails if re-run: the Gate orders the plans.
- `shared` values persist: a `dashboard.new` left by a crash is cleared on the next tick once expired.

## Rollback

Revert the commit(s). Cards saved with `model` load fine in the old build (`cleanSaved` drops unknown keys, `cards.js:46-57`); a leftover `dashboard.new` shared value is ignored by it.

## Context

- Agent fields used today: `cards.js:79` (`labelOf`), `:84-127` (`bindCards`), `:130-135` (`orderCards`), `:139-151` (`groupProjects`); no kind or model anywhere (explorer-1).
- Avatar letter and dot: `main.js:366-377`; indented agent rows `:383-392`; thread header `:413-418`; bubbles `:429-437`; composer `:461-467`; `titleOf` `:188`.
- `AgentInfo.app`/`program`: `gpui-kit.d.ts:22541-22568`; `Program`: `:22527-22539` and `~/.config/herdr-app/herdr.d.ts:163-175` (`svg(icon)` when `tint`, else `image(icon)`).
- `tab.new` args and `focus: false`: `gpui-kit.d.ts:22425-22430`; uses: `dg-tasks/mods/dg-tasks/main.js:122`, `dg-new-tab/mods/dg-new-tab/main.js:51-55`, `dg-new-menu/mods/dg-new-menu/main.js:70`.
- `knownAgents`: `gpui-kit.d.ts:22396-22399`; cached per machine in `dg-new-tab/mods/dg-new-tab/main.js:34-49`.
- Overlay instance branching on `props()`: `dg-changes/mods/dg-changes/main.js:186-197`; flat props: `docs/tasks/lessons.md:10`.
- Corner dot on an icon: `dg-agents/mods/dg-agents/main.js:336-338`; `on_hover`: `gpui-kit.d.ts:749`; `invisible`: `:5851`; `rounded_t`: `:1468`.
- look.js helpers: `tile` `:71-75`, `header(right)` `:78-87`, `iconButton` `:90-96`, `segmented` `:104-121`, `button` `:181-196`, `field` `:206-210`; byte copy checked by `dg-changes/tests/look-copies.test.js:1-14`.
- No consultant asked: the planner runs on the strong tier (planner.md, "May ask").

## Task detail

- **T1.** Write `agents.js` (Decisions 1-2), the `cards.js` change (Decision 3), the four icons (Decision 4), `tests/agents.test.mjs` and two tests appended to `tests/cards.test.mjs` (names in V1). Tests use `node:test` and `node:assert/strict` like the existing files, import `../mods/dg-dashboard/agents.js`, and the `AGENTS` test reads each icon with `readFileSync(new URL("../mods/dg-dashboard/icons/<kind>.svg", import.meta.url))`.
- **T2.** Edit `main.js` (Decisions 5-7), write `newagent.js` (Decision 8), then the docs and NOTICE (Decision 9). Re-read the current `main.js`, README and RECIPE first (the Gate may have put other plans' edits there) and keep every string the Prerequisites list. Run `bun test dg-dashboard/tests` and `herdr-app check dg-dashboard/mods/dg-dashboard`.

## Tests

- T1: kindOf (program key `claude`; app `claude-code` with key `shell`; app `antigravity`; key `nvim`; `null` agent); uniqueLabel (free; `claude` and `claude 2` taken gives `claude 3`); agentArgv (known `run` copied and not mutated; no known gives `["claude"]`; `sonnet` adds `--model sonnet`; an unlisted model and a codex model add nothing; unknown kind gives null); newAgentTab (args exact, `focus: false`, folder, trimmed task; blank prompt gives no `task`; no folder gives no `folder`; no space or kind `vim` gives null); pendingCard (match, no match gives null, expired at exactly `PENDING_MS`, non-object gives null); whoOf (`Claude Code · Sonnet`, `Codex`, unknown with `program.name` `Aider`, unknown without one gives `Agent`); AGENTS (kinds in order, each icon file non-empty and starting with `<`); parseStore keeps `model` / drops `""` and non-strings; setModel (sets, same array when equal, same array for a missing id).
- T2: n/a for new unit tests: the view and popup are gpui code with no test harness here; covered by V2 (mod check, strings, full suite) and the manual steps.

## Manual steps

- M1: with a Claude, an AGY, a Codex and a pi agent running, each shows its logo in its color in the project row, header, tab, bubble and composer; an unknown agent shows the bot glyph.
- M2: a project with two agents shows the icon stack and two tabs; clicking a tab switches the thread; the unread badge shows on a tab.
- M3: hovering a project row shows "+"; clicking it opens the popup with that project chosen, without selecting the row; "+ agent" does the same for the open project; the header button opens it with the open card's project.
- M4: choose Codex and a project, Open: a new tab named `codex` (or `codex 2`) opens in that space in the background, the Dashboard stays shown, and within a few seconds the new card is selected.
- M5: choose Claude, Sonnet, first message "say hi": the agent starts with `--model sonnet`, receives "say hi", and the header shows `Claude Code · Sonnet`.
- M6: Esc and Cancel close the popup and start nothing.

## Todo

- [ ] T1 agent table, card model, icons, tests (V1)
- [ ] T2 view, popup, docs, NOTICE (V2, V3, V4)
- [ ] T3 verify and close
- [ ] Manual M1-M6

## As built at close

(empty)
