# Plan: pick our Workbench look or Herdr's standard look in Settings

Status: checks pass (V1, V2, V3, owns) on 2026-12-12; validated by checks only, NOT tested live.

## Goal

Settings > Style has a "Look" choice: Workbench (today's look: tile headers, cards, roomy rows) or Herdr (title-only headers, flat panels on Herdr's chrome colour, compact rows, like Herdr's own panels). One click restyles every panel that uses the shared look, live and kept after a restart.

## Approach

The Style page already has five panel settings (Corners, Density, Header, Frame, Surface) that every panel reads. "Look" is a preset on top of them: picking one writes all five at once.

- A preset, not a new stored setting: the choice is lit when the five values match it, none is lit after you change one row by hand. Alternative, a stored master switch: two sources of truth and a change to the shared settings format.
- Colours stay Herdr's theme in both looks: the shared look already takes every colour from it. Only shape, fill and size change.
- The Herdr preset copies Herdr's own panels: plain title, no frame line, chrome fill, compact height, soft corners. Alternative, also flatten the cards and tiles inside panels: needs the shared look file in eleven mods; left as an Open question.
- Row named "Look", not "Theme": "Theme" already means Herdr's colour theme on the Accent row.

## Steps

- T1 Look row with Workbench and Herdr presets, tests, docs

## Tests

- V1 Preset matching works: each preset is recognised, a changed row gives none, Workbench equals today's defaults.
- V2 The Look row is on the Style page, applies a preset, mod check passes, docs name it.
- V3 Every existing Settings test and the mod check still pass.
- Manual: pick Herdr: every panel, Spaces and the rail turn flat, title-only, chrome-filled and compact at once.
- Manual: pick Workbench: today's look comes back; change Corners: neither preset is lit.
- Manual: restart Herdr: the choice and the five rows are kept.

## Risks

- Mods that draw without the shared look (Usage, file view, tabs, status bar, menus, toasts) do not change; they already follow Herdr's colours.
- Cards, tiles and switches inside panels keep their shape in the Herdr look (Open question 2).

## Open questions

- Gate: by "Herdr's standard theme" do you mean our mods drawn flat like Herdr's own panels (this plan), or going back to Herdr's own layout and mods? The second already lives in Herdr's own Settings, Look page, and would need no code. Default: this plan.
- Should the Herdr look also flatten the cards, tiles and switches inside panels? It touches the shared look file in eleven mods; a follow-up plan. Default: no, presets only.
- Should picking a look also switch the window layout (left rail or right panel)? Default: no, Layout stays its own row.

# Spec

Terms: Herdr = the desktop terminal app these mods run in; mod = one plugin folder `dg-*/mods/dg-*`; look.js = the shared UI helpers, source `dg-changes/mods/dg-changes/look.js`, byte copies in ten other mods (checked by `dg-changes/tests/look-copies.test.js`); `style.settings` = the shared Herdr value holding the Style page's choices, set by dg-settings and read by look.js on every helper call; `styleOf(raw)` = the look.js function that turns `style.settings` into resolved values with defaults; Style page = the Settings section `style` drawn by `styleTab(t)` in `dg-settings/mods/dg-settings/main.js`; `updateStyleSettings(patch, cx)` = the dg-settings method that merges a patch into `style.settings` and writes `data/style/settings.json`; `segmented(t, id, options, value, pick)` = the look.js segmented-choice row; `theme()` / `t` = Herdr's colour table (`t.background`, `t.chrome`, ...); rail = the strip of panel icons beside the window (the Settings `navHidden` key hides some of them); Layout row = the Style page row (`st-style-layout`) that puts the panels in a left rail or a right panel; Explorer, PRs, Tasks, Inbox, Skills, Spaces = the panels these mods draw (one mod each); `cleanStyle` / `STYLE_KEYS` = the pure style.js helpers that keep the valid stored keys; preset = a fixed set of the five panel keys; Workbench = this repo's look (today's `styleOf` defaults); Herdr look = the preset matching Herdr's own panels; upstream mods = Herdr's own mods installed in `~/.config/herdr-app/mods/` (spaces, changes, agents, ...); `herdr-app check <dir>` = Herdr's mod validator, prints "check passed"; plan stems (plan-panel-style, plan-rail-style, plan-rail-layout-defaults, plan-settings-rework, plan-machine-chips, plan-machine-follow) = files `docs/tasks/<stem>.md`.

## Scope

Repo `/home/dobraga/src/herdr-mods`, branch `main` (as requested; no PR, commit only when the person asks). Changed ranges at `b247000`:

- `dg-settings/mods/dg-settings/style.js`: new exports after `STYLE_KEYS` (`:35`); behaviour change: yes (new pure helpers, nothing existing changes).
- `dg-settings/mods/dg-settings/main.js:28` (import line gains `THEMES`, `themeOf`) and `:1070-1076` (group "Panels" of `styleTab`: one row inserted before Corners); behaviour change: yes.
- `dg-settings/tests/style.test.mjs`: import line `:3` and new cases at the end; behaviour change: no.
- `dg-settings/README.md:41` (Style bullet), `dg-settings/RECIPE.md:28` (Style page bullet) and `:37` (`style.js` file entry); behaviour change: no.
- Not touched: look.js and its copies, `cleanStyle`, `STYLE_KEYS`, the settings file format, the Accent and Layout rows, every other mod.

Prerequisites: HEAD `b247000` (`git rev-parse --short HEAD`, 2026-12-12). `git status --short -- dg-settings` prints nothing (2026-12-12): every owned path is clean. Tools on PATH: `bun` 1.3.11, `herdr-app`, `rg` (`which`, 2026-12-12). Baseline: `bun test dg-settings/tests` 33 pass, 0 fail; `herdr-app check dg-settings/mods/dg-settings` prints "check passed" (2026-12-12). Open plans that name owned paths: (1) plan-rail-style pins in main.js `id: "style"`, `frame/settings/palette.svg`, `setShared("style.settings"`, `/data/style/settings.json`, `${appHome()}/settings.json`, `this.styleTab(t)`, `segmented(t, "st-style-corners"|"st-style-density"|"st-style-header"|"st-style-accent"`, `from "./style.js"`, the `styleOf` import, `header(t, {`, `segmented(t, "st-sidebar"` and the forbidden method-name regex; README `Style`, RECIPE `style.settings`, `colors.accent`: all kept. (2) plan-panel-style pins `segmented(t, "st-style-frame"|"st-style-surface"`, `pick("frame")`, `pick("surface")`, `dot: t.raised`, the forbidden method names; style.js `"raised"`, `raw.frame`, `raw.surface`; README and RECIPE `Frame`, `Surface`: all kept. (3) plan-rail-layout-defaults pins `from "./layout-pick.js"`, `toggleNavHidden(`, `st-style-nav`, `st-style-layout`, `"layout.switch"`, `id: "style"`, `st-style-corners`; RECIPE `navHidden`: all kept. (4) plan-settings-rework pins the forbidden method names, the section ids and `! rg -q '...|layout\.switch|app\.theme'` on main.js; that negative pin (also in plan-rail-style #2 and plan-panel-style #2) already fails at HEAD because of `run("layout.switch"` at `main.js:1051` (from plan-rail-layout-defaults); this plan adds neither `layout.switch` nor `app.theme`. (5) plan-machine-chips (`st-machine-switch`, `machine switcher (Auto, Chips, Dropdown)` in README), plan-machine-follow (`profilesOn(`, RECIPE `machine-io`), plan-project-search (its own Settings rows in main.js, README, RECIPE) and plan-session-hibernate (the Sessions section in main.js and RECIPE) pin other strings of these files; untouched.

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 Look row: `THEMES` and `themeOf` in style.js, the row on the Style page, tests, README and RECIPE | low | mid | Modify `dg-settings/mods/dg-settings/style.js`; Modify `dg-settings/mods/dg-settings/main.js`; Modify `dg-settings/tests/style.test.mjs`; Modify `dg-settings/README.md`; Modify `dg-settings/RECIPE.md` | - | 1 | V1, V2, V3 |
| T2 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-theme-choice.md` | T1 | 2 | `python3 -I /home/dobraga/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-theme-choice.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

## Checks

```verify
V1: bun test dg-settings/tests/style.test.mjs && S=dg-settings/mods/dg-settings/style.js && rg -qF 'export const THEMES' $S && rg -qF 'export function themeOf' $S && rg -qF 'export const STYLE_KEYS = ["corners", "density", "header", "frame", "surface", "navHidden"];' $S && rg -qF 'themeOf' dg-settings/tests/style.test.mjs && rg -qF 'dg-changes/mods/dg-changes/look.js' dg-settings/tests/style.test.mjs
V2: herdr-app check dg-settings/mods/dg-settings 2>&1 | grep -q 'check passed' && F=dg-settings/mods/dg-settings/main.js && rg -qF 'segmented(t, "st-style-theme", [{ value: "workbench", label: "Workbench" }, { value: "herdr", label: "Herdr" }], themeOf(cur), (v, cx) => this.updateStyleSettings(THEMES[v], cx))' $F && rg -q 'import \{[^}]*\bTHEMES\b[^}]*\} from "\./style\.js"' $F && rg -q 'import \{[^}]*\bthemeOf\b[^}]*\} from "\./style\.js"' $F && rg -qF 'this.row(t, "Look",' $F && ! rg -q '^  (async )?(look|keyboard|machines|loadMachines|machineAction|olderCore|machineRow|alerts|updates|privacy|report|layoutPicker|appearancePicker|themePicker|fontButton|fontList|preview|loadPreviews|change|save)\(' $F && ! rg -q 'app\.theme' $F && rg -qF 'Look (Workbench or Herdr' dg-settings/README.md && rg -qF 'THEMES' dg-settings/RECIPE.md && rg -qF '`themeOf`' dg-settings/RECIPE.md
V3: bun test dg-settings/tests && herdr-app check dg-settings/mods/dg-settings 2>&1 | grep -q 'check passed'
```

## Decisions

1. Meaning of the request. "Our theme" is the shared look.js shape every panel uses (tile header, card frame, roomy density); its colours already come only from Herdr's theme (`dg-tasks/mods/dg-tasks/look.js:8-9`, `:40`, `:48`; no hex literal, pinned by plan-panel-style V1). "Herdr's standard theme" is read as the shape of Herdr's own panels. Switching back to Herdr's own layout and mods is a different reading, already offered by Herdr's own Settings Look page (`README.md:114`); asked as the Gate.
2. A preset, no new stored key. `style.js` gains `THEMES` and `themeOf`; `STYLE_KEYS`, `cleanStyle` and the file format stay as they are. The row's value is derived: `themeOf(styleOf(shared("style.settings")))`. Rejected: a stored `look` key that look.js obeys: two sources of truth with the five rows, a schema change in `STYLE_KEYS`/`cleanStyle`, and a look.js edit across eleven copies.
3. Preset values (exact text in `style.js`, after `STYLE_KEYS`):
   ```js
   // The Look presets of the Style page: each sets the five panel keys at once. workbench = look.js styleOf defaults.
   export const THEMES = {
     workbench: { corners: "soft", density: "default", header: "tile", frame: "card", surface: "background" },
     herdr: { corners: "soft", density: "compact", header: "plain", frame: "flat", surface: "chrome" },
   };

   // The preset whose five keys all equal `s` (a resolved style, as styleOf returns), or null; other keys are ignored.
   export function themeOf(s) {
     if (!s || typeof s !== "object") return null;
     for (const [name, p] of Object.entries(THEMES)) if (Object.keys(p).every((k) => s[k] === p[k])) return name;
     return null;
   }
   ```
   Evidence: workbench = `styleOf` defaults (`dg-changes/mods/dg-changes/look.js:28-32`). Herdr: the upstream Spaces panel root is `.bg(t.chrome)` (`~/.config/herdr-app/mods/spaces/main.js:561`); upstream rows and corners are small (the `.h(` and `.rounded(` values in upstream spaces, changes and agents `main.js`; no counted figures, so judged by eye and checked at Manual M1), taken as closest to Density compact (`look.js:16`: header 38, field 24, control 20) and Corners soft (factor 1). Plain header and flat frame: upstream panels draw no header tile and no outer card line [UNVERIFIED], checked live at Manual M1.
4. The row. In `styleTab`, first row of the group `st-style-panels` (before Corners), exact text:
   ```js
   this.row(t, "Look", "Workbench: tile headers, cards with a line, roomy rows. Herdr: title-only headers, flat panels on the chrome colour, compact rows, like Herdr's own. Sets the five rows below; neither is lit once you change one of them.", segmented(t, "st-style-theme", [{ value: "workbench", label: "Workbench" }, { value: "herdr", label: "Herdr" }], themeOf(cur), (v, cx) => this.updateStyleSettings(THEMES[v], cx))),
   ```
   `segmented` lights an option only when `o.value === value` (`look.js:107`), so a null value lights none. `updateStyleSettings` merges the patch (`main.js:989`), so `navHidden`, Accent and Layout are untouched. Import line `main.js:28` gains `THEMES, themeOf`. No new method (the forbidden-name pins of plan-settings-rework and plan-rail-style).
5. Label "Look", options "Workbench" and "Herdr". Rejected "Theme": the Accent row's option "Theme" (`main.js` Accent group) and Herdr's colour theme already use the word.
6. A test pins `THEMES.workbench` to look.js's defaults by reading `dg-changes/mods/dg-changes/look.js` as text (look.js imports `herdr` and cannot load under bun), so a later default change cannot leave the preset stale.

## Alternatives considered

- Stored master switch in look.js (`look: "herdr"` overriding helpers): reaches cards and tiles too, but edits eleven byte copies and the settings schema for a first step; kept for Open question 2.
- Switch to Herdr's stock layout and mods from our Settings: our mods would vanish with it, and Herdr's own Settings already does it (`README.md:114`).
- Two buttons ("Apply Workbench", "Apply Herdr") instead of a segmented row: no state shown; the segmented row matches every other Style row.

## Rollback

Revert the T1 commit. No new key is stored, so `data/style/settings.json` keeps only the five existing keys, which the old code reads as before.

## Context

- Style page: `dg-settings/mods/dg-settings/main.js:26` (look.js imports), `:28` (style.js imports), `:38` (section `style`), `:966-967` (style file), `:988-1007` (`updateStyleSettings`), `:1040-1042` (`styleTab`, `cur`, `pick`), `:1070-1076` (Panels group).
- `dg-settings/mods/dg-settings/style.js:3-7` (allowed values), `:35` (`STYLE_KEYS`), `:38-49` (`cleanStyle`).
- look.js: `dg-changes/mods/dg-changes/look.js:14-34` (`CORNERS`, `DENSITY`, `HEADERS`, `FRAMES`, `SURFACES`, `styleOf`), `:37` (`style()` reads `shared("style.settings")`), `:104-121` (`segmented`).
- Tests: `dg-settings/tests/style.test.mjs:1-3` (node:test, imports), run by `bun test` (`README.md:160`).
- Upstream: `~/.config/herdr-app/mods/spaces/main.js:561` (`.bg(t.chrome)`).
- Explorers: 6 started (cheap tier); all replied. Consultants: none; the planner runs on the strong tier, which consults nobody. Decision facts re-read directly (style.js, main.js `:1040-1076`, look.js `:100-121`, upstream spaces).

## Task detail

### T1 Look row
1. `style.js`: add Decision 3's code after `STYLE_KEYS` (`:35`). Leave `STYLE_KEYS` and `cleanStyle` unchanged.
2. `main.js:28`: add `THEMES, themeOf` to the `./style.js` import. Insert Decision 4's row as the first item of `this.group(t, "st-style-panels", "Panels", [`.
3. `style.test.mjs`: add `THEMES, themeOf` to the import on `:3`; add the cases in Tests. For the defaults case, read the look.js source with `readFileSync(new URL("../../dg-changes/mods/dg-changes/look.js", import.meta.url), "utf8")` and match each `? o.<key> : "<value>"` default.
4. `dg-settings/README.md:41`: in the Style bullet, before "Corners, Density, ...", insert "Look (Workbench or Herdr: a preset that sets Corners, Density, Header, Frame and Surface at once; neither is lit when the five differ from both); ".
5. `dg-settings/RECIPE.md:28`: append "The Look row (`st-style-theme`) writes the five keys of `THEMES.workbench` or `THEMES.herdr` (`style.js`) in one `updateStyleSettings` call and stores no key of its own; `themeOf` lights the preset the five keys match." `:37`: in the `style.js` entry add `THEMES`, `themeOf` to the list of pure helpers.
6. Run V1, V2, V3 last and return their output.

## Tests

- T1 `dg-settings/tests/style.test.mjs` (node:test, run by bun):
  - happy: `themeOf(THEMES.workbench)` is `"workbench"`; `themeOf(THEMES.herdr)` is `"herdr"`; `themeOf({ ...THEMES.herdr, navHidden: ["git"] })` is `"herdr"` (extra keys ignored).
  - edge: `themeOf({ ...THEMES.workbench, corners: "round" })` is `null`; `themeOf(null)` and `themeOf(undefined)` are `null`; `cleanStyle(THEMES.workbench)` and `cleanStyle(THEMES.herdr)` deep-equal their input (every preset value is valid).
  - drift: for each key of `THEMES.workbench`, build `new RegExp('\\? o\\.' + key + ' : "([a-z]+)"')`, run it on the look.js text, assert the match is not null (the test fails if look.js has no such default) and that capture 1 equals `THEMES.workbench[key]`.
  - The existing 33 cases still pass (V3).

## Manual steps

Validated by build/tests only, NOT tested live. After T1 lands, `./install.sh dg-settings` is not needed (mods are symlinked); reload Herdr.
- M1: Settings > Style > Look: Herdr. Explorer, PRs, Tasks, Inbox, Skills, the Spaces panel and the rail turn flat (no outer line), title-only headers, chrome fill, compact headers, at once. Compare with a Herdr upstream panel and note what still differs (Decision 3 [UNVERIFIED]).
- M2: Look: Workbench. Today's look returns. Change Corners to Round: neither Look option is lit; set it back to Soft: Workbench is lit again.
- M3: Restart Herdr: the Look choice and the five rows are kept; Accent, Layout and hidden rail icons did not change.

## Todo

- [x] T1 Look row, presets, tests, docs (V1, V2, V3)
- [ ] Manual M1-M3 (live)

## As built at close

## Baseline
```text
b2470003b8b31fb582fd7b16e962b57ac67f241b
?? docs/tasks/plan-theme-choice.md
```

No escalations or changed checks. T1 ran on mid/medium (planned mid/low). Gate answered: this plan (our mods drawn flat like Herdr's own panels).
Planner: opus/high, 128642 tokens, explorers 6, follow-ups 0, consult 0, plan-review 0/3/4 (3 Majors applied, 4 Nits declined; round 2: 1 Nit)
