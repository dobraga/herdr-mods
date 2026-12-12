# Plan: gallery-ready READMEs and previews for every mod

Status: checks pass (V1, V2, V3, V4, V5, V6, V7, V8, V9, owns) on 2026-12-12; validated by checks only, NOT tested live.

## Goal

Each mod page opens with a one-line promise, a picture of its best part and its best features, all true to the code. Rail, Dashboard and Usage get a first picture, Session restore too if the demo can show it. The root README uses the same one-liners.

## Approach

Each README gets a new top (short title, tagline, picture, short pitch, 3 to 6 Highlights, best first); the reference part below stays, tightened, dropping only wrong facts. Tagline and first three Highlights feed the picture's text and the root table; checks keep them equal.

```mermaid
flowchart LR
  R[mod README: title, tagline, Highlights] --> S[slide text]
  D[demo window, fake data] --> SH[full-window shot] --> S
  S --> P[preview.png]
  R --> T[root README table]
```

- Pictures stay 1920x1080 slides (text left, app crop right). Alternative: bare crops from the crop script you named; smaller, unlabelled, a step down (Open questions).
- The shooting script stops cropping by default: a plain run overwrites the slides with crops of old-layout regions. Alternative: leave it; the next plain run undoes this work.
- The demo gets fake usage logs and saved sessions so Usage and Session restore show data. Alternative: no pictures for them.
- Text other plans' checks rely on is kept, checked automatically.
- The leftover dg-file-picker folder (not in git, no code) gets nothing.

## Steps

- T1 Rewrite seven panel READMEs (Git, files, file view, PRs, skills, tasks, inbox)
- T2 Rewrite rail, page and sidebar READMEs
- T3 Rewrite window chrome READMEs and the layout README
- T4 Demo gets fake usage and sessions; shoots four new mods
- T5 Re-shoot and re-render every preview slide
- T6 Root README tagline, one row per mod, new pictures

## Tests

- V1 Panel READMEs have the new top, Install and recipe link, no real paths.
- V2 Same for rail, page and sidebar READMEs.
- V3 Same for chrome and layout READMEs.
- V4 Text other plans' checks need is still there (or still absent).
- V5 Demo builds fake usage the scanner reads; script knows the new mods.
- V6 Slide text equals README title, tagline and first three Highlights.
- V7 Every preview is a fresh 1920x1080 slide; dg-file-picker has none.
- V8 Session restore has a preview (dropped if the demo cannot show it).
- V9 Root table matches the taglines; every pictured file exists.
- Manual: open all previews; only demo names appear.
- Manual: read a few READMEs rendered on GitHub or the gallery.

## Risks

- Draft plans that restyle the rail, Git panel or Spaces will make some pictures stale.
- Pictures are checked by eye only.

## Open questions

- Gate G1: At HEAD 7fee542 the dashboard, usage and root README work is committed, but dg-settings (README.md, RECIPE.md, main.js; dg-settings README.md and RECIPE.md are owned by T3; main.js is owned by no task) is now modified by another session (plan-live-ports). Start only after that work is committed, on that commit?
- You named the crop script; today's previews are slides. Default: keep slides.

# Spec

Terms: Herdr = the desktop terminal app these mods run in (`herdr-app`); herdrgallery = the external gallery that shows each mod folder's `README.md` and `preview.png` (no rule for it lives in this repo, explorer-1); demo = `tools/demo/` (setup.sh builds a fake home, run.sh opens a Herdr window on it, populate.sh adds spaces and fake agents, shoot.sh takes full-window shots); fake home = `/dev/shm/fh` by default; slides = `tools/slides/render.py` + `tools/slides/slides.json` + `template.html`/`template-wide.html`, which turn a full-window shot into a 1920x1080 `preview.png` with title, lead and three points; crop script = `tools/crop.py`; rail layout = `setup/main-folders-rail.json`, the layout the demo opens (`tools/demo/setup.sh:120`); tagline = line 3 of a mod README; Highlights = the `## Highlights` section; hook = the bold text at the start of a Highlights bullet, without its final period; pins = strings that `V<n>:` checks of other plans in docs/tasks grep (present or absent) in an owned README or RECIPE; dg-file-picker = a leftover folder with only git-ignored files (`git ls-files dg-file-picker` is empty, 2026-12-12). mod = a `dg-<name>/` folder with `README.md`, `RECIPE.md`, optional `preview.png` and `mods/<name>/` code (`mod.json`, JS).

## Scope

Repo `/home/dobraga/src/herdr-mods`, branch `main` (the person commits; no PR asked). Touched: 21 mod READMEs (20 mods + the layout folder), their RECIPE.md only where a line contradicts the new README, `tools/demo/setup.sh`, `tools/demo/shoot.sh`, a new `tools/demo/seed.py`, `tools/slides/slides.json`, `tools/slides/render.py` (docstring line 15 only), every `dg-*/preview.png`, the root `README.md`. Not touched: `tools/crop.py`, templates, any mod code.

Changed ranges (line numbers at cb7f041 plus the in-flight edits; behaviour change per range):
- `dg-<mod>/README.md`: whole file restructured (top replaced, reference part tightened); behaviour change: no.
- `dg-<mod>/RECIPE.md`: only lines that contradict the new README; behaviour change: no.
- `tools/demo/shoot.sh:1-3` (header), `:21-25` (`snap`, crop only with `CROP=1`), `:28-29` (`all`), `:33-58` (new case arms); behaviour change: yes (default no longer writes `preview.png`).
- `tools/demo/setup.sh`: new lines after the usage/PR mocks (`stub_forge.py` line, currently :138) and before `echo "fake home ready"` that call `seed.py` and give the fake agents a demo answer; behaviour change: yes (demo only).
- `tools/slides/slides.json`: every entry's text and crop, new entries; behaviour change: no (data).
- `tools/slides/render.py:15`: docstring line only (replace `NOCROP=1 OUT=/dev/shm/slideshots tools/demo/shoot.sh <mod>...` with `OUT=/dev/shm/slideshots tools/demo/shoot.sh <mod>...`); behaviour change: no.
- `README.md:1-40` (tagline, summary, table), `:42-92` (tour images), `:157-175` (Development and Previews); behaviour change: no.

Prerequisites: HEAD 7fee542 (`git rev-parse --short HEAD`, 2026-12-12). `git status --short` on owned paths at planning time: only dg-settings `README.md`, `RECIPE.md` and `mods/dg-settings/main.js` modified, by another session (plan-live-ports); every other owned path clean. Hence the Gate: execution starts on the commit that holds that work, and Prerequisites are re-read then. Tools: `bash`, `python3`, `rg`, `file`, `git`, `uv` (pillow for render.py), `herdr-app` (`~/.local/bin`), Chromium at `~/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome`, X display `:0`, `~/src/dotfiles/herdr-app/settings.json` and `~/.config/herdr-app/mods/new-chat` (both read by setup.sh, both present). Open plans whose checks grep owned paths (explorer-3 and its follow-up, plus `rg` of every `V<n>:` line in docs/tasks/plan-*.md, 2026-12-12), with what they pin: plan-rail-git-tabs (draft): `page tab`, `ctrl-space 6/7/8/9`, `dg-nav.view:git`, `dg-nav.close`, `prs.count`, `agents.attention`, `chip` in the dg-nav, dg-dashboard, dg-usage, dg-skills, dg-tabs, dg-prs, dg-status-bar, dg-agents, dg-workbench-layout READMEs and `Spaces, Files, Git, Tasks and Inbox` in README.md; plan-dashboard-chat-ui (in progress): dg-dashboard README `project`, `unread`, `Agent is waiting for you`, `page tab`, `ctrl-space 6`, no `Ask update`; plan-usage-opus-and-powertools (in progress): `--check` in README.md, `rereads` and `source: {projects, files, scanner}` in dg-usage RECIPE; plan-git-panel-layout (approved, not built): future strings in dg-changes README; plan-spaces-picker (draft) and plan-machine-chips (checks pass): many dg-spaces README and RECIPE strings (`Machine switcher`, `machineSwitch`, `folder-plus button in the header row`, none of `new-folder and new-space`, `"+" adds one`); plan-exec-limit (draft): `exec-limit` in dg-changes, dg-status-bar, dg-spaces, dg-prs RECIPEs; plan-fork-upstream-sync (draft): owns dg-changes RECIPE, no string pin; plan-live-ports (draft): `Ports: ` in dg-settings README, `dg-ports` in dg-workbench-layout README and RECIPE (future); checks-pass plans not yet archived: plan-browser-via-main-pc, plan-machine-follow, plan-settings-rework, plan-powertools-learnings, plan-quick-open-files-tab, plan-rail-layout-defaults (README.md: `## Remote machines`, `install.sh dg-tasks`, `herdr-mods/forge-helper`, `Go to file`, `Native settings`, `dg-workbench-layout-rail`, no `Settings > Look`, no `dg-project-search`), plan-dashboard-v2 (`page tab` in dg-dashboard README, `new tab` in dg-tasks README, RECIPE file names), plan-inbox-task-approvals, plan-inbox-task-reject, plan-task-alert-steps, plan-workflow-canvas, plan-tasks-detail-look (dg-inbox and dg-tasks README: `Approve`, `Approve or Reject`, `with Approve and Reject`, `alert steps`, `**Alerts and conditions:**`, `Workflows`, `own tab`, no `no Reject`; many RECIPE strings), plan-machine-chips, plan-panel-style, plan-rail-style, plan-theme-choice (dg-settings README: `Frame`, `Surface`, `Style`, `Look (Workbench or Herdr`, `machine switcher (Auto, Chips, Dropdown)`, `rail and strip`), plan-perf-resources, plan-visual-polish-explorer-skills-inbox (RECIPE strings only), plan-project-search, plan-session-restore and plan-session-hibernate (implemented on branches; no string pin on owned paths found). Full list: 227 pin lines that pass today (scratch extraction, 2026-12-12). V4 enforces them all mechanically: every `rg`/`grep` pin in another plan's `V<n>:` line on a README or RECIPE that holds on the committed file (`git show HEAD:`) must still hold on the working file, positive and negative. V4 is valid until the session commits, which it does only after verify (SKILL.md section 5).

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 Panel mod READMEs | medium | mid | Modify `dg-changes/README.md`; Modify `dg-files/README.md`; Modify `dg-file-view/README.md`; Modify `dg-prs/README.md`; Modify `dg-skills/README.md`; Modify `dg-tasks/README.md`; Modify `dg-inbox/README.md`; Modify `dg-changes/RECIPE.md`; Modify `dg-files/RECIPE.md`; Modify `dg-file-view/RECIPE.md`; Modify `dg-prs/RECIPE.md`; Modify `dg-skills/RECIPE.md`; Modify `dg-tasks/RECIPE.md`; Modify `dg-inbox/RECIPE.md` | - | 1 | V1, V4 |
| T2 Rail, page and sidebar mod READMEs | medium | mid | Modify `dg-nav/README.md`; Modify `dg-dashboard/README.md`; Modify `dg-usage/README.md`; Modify `dg-spaces/README.md`; Modify `dg-agents/README.md`; Modify `dg-workspace-chrome/README.md`; Modify `dg-session-restore/README.md`; Modify `dg-nav/RECIPE.md`; Modify `dg-dashboard/RECIPE.md`; Modify `dg-usage/RECIPE.md`; Modify `dg-spaces/RECIPE.md`; Modify `dg-agents/RECIPE.md`; Modify `dg-workspace-chrome/RECIPE.md`; Modify `dg-session-restore/RECIPE.md` | - | 1 | V2, V4 |
| T3 Window chrome and layout READMEs | medium | mid | Modify `dg-tabs/README.md`; Modify `dg-status-bar/README.md`; Modify `dg-new-tab/README.md`; Modify `dg-new-menu/README.md`; Modify `dg-settings/README.md`; Modify `dg-desktop-toast/README.md`; Modify `dg-workbench-layout/README.md`; Modify `dg-tabs/RECIPE.md`; Modify `dg-status-bar/RECIPE.md`; Modify `dg-new-tab/RECIPE.md`; Modify `dg-new-menu/RECIPE.md`; Modify `dg-settings/RECIPE.md`; Modify `dg-desktop-toast/RECIPE.md`; Modify `dg-workbench-layout/RECIPE.md` | - | 1 | V3, V4 |
| T4 Demo data and shoot cases for new previews | high | strong | Create `tools/demo/seed.py`; Modify `tools/demo/setup.sh`; Modify `tools/demo/shoot.sh` | - | 1 | V5 |
| T5 Re-shoot and render every preview slide | medium | strong | Modify `tools/slides/slides.json`; Modify `tools/slides/render.py`; Modify `dg-agents/preview.png`; Modify `dg-changes/preview.png`; Modify `dg-desktop-toast/preview.png`; Modify `dg-files/preview.png`; Modify `dg-file-view/preview.png`; Modify `dg-inbox/preview.png`; Modify `dg-new-menu/preview.png`; Modify `dg-new-tab/preview.png`; Modify `dg-prs/preview.png`; Modify `dg-settings/preview.png`; Modify `dg-skills/preview.png`; Modify `dg-spaces/preview.png`; Modify `dg-status-bar/preview.png`; Modify `dg-tabs/preview.png`; Modify `dg-tasks/preview.png`; Modify `dg-workbench-layout/preview.png`; Modify `dg-workspace-chrome/preview.png`; Create `dg-nav/preview.png`; Create `dg-dashboard/preview.png`; Create `dg-usage/preview.png`; Create `dg-session-restore/preview.png` | T1, T2, T3, T4 | 2 | V6, V7, V8 |
| T6 Root README tagline, table and pictures | low | mid | Modify `README.md` | T5 | 3 | V4, V9 |
| T7 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-gallery-marketing.md` | T1, T2, T3, T4, T5, T6 | 4 | `python3 -I /home/dobraga/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-gallery-marketing.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

## Checks

```verify
V1: for m in dg-changes dg-files dg-file-view dg-prs dg-skills dg-tasks dg-inbox; do f=$m/README.md; head -1 $f | rg -q '^# [A-Z][A-Za-z ]{1,13}$' && sed -n 3p $f | rg -q '^[A-Z][^*#!\[`]{8,100}\.$' && [ "$(sed -n 3p $f | wc -w)" -le 12 ] && sed -n 5p $f | rg -q '^!\[[^]]+\]\(preview\.png\)$' && n=$(sed -n '/^## Highlights$/,/^## [^H]/p' $f | rg -c '^- \*\*[^*]{3,48}\*\* ') && [ "$n" -ge 3 ] && [ "$n" -le 6 ] && rg -q '^## Install$' $f && rg -qF '(RECIPE.md)' $f && ! rg -q '/home/|/Users/' $f || { echo "bad $f"; exit 1; }; done
V2: for m in dg-nav dg-dashboard dg-usage dg-spaces dg-agents dg-workspace-chrome dg-session-restore; do f=$m/README.md; head -1 $f | rg -q '^# [A-Z][A-Za-z ]{1,13}$' && sed -n 3p $f | rg -q '^[A-Z][^*#!\[`]{8,100}\.$' && [ "$(sed -n 3p $f | wc -w)" -le 12 ] && sed -n 5p $f | rg -q '^!\[[^]]+\]\(preview\.png\)$' && n=$(sed -n '/^## Highlights$/,/^## [^H]/p' $f | rg -c '^- \*\*[^*]{3,48}\*\* ') && [ "$n" -ge 3 ] && [ "$n" -le 6 ] && rg -q '^## Install$' $f && rg -qF '(RECIPE.md)' $f && ! rg -q '/home/|/Users/' $f || { echo "bad $f"; exit 1; }; done
V3: for m in dg-tabs dg-status-bar dg-new-tab dg-new-menu dg-settings dg-desktop-toast dg-workbench-layout; do f=$m/README.md; head -1 $f | rg -q '^# [A-Z][A-Za-z ]{1,13}$' && sed -n 3p $f | rg -q '^[A-Z][^*#!\[`]{8,100}\.$' && [ "$(sed -n 3p $f | wc -w)" -le 12 ] && sed -n 5p $f | rg -q '^!\[[^]]+\]\(preview\.png\)$' && n=$(sed -n '/^## Highlights$/,/^## [^H]/p' $f | rg -c '^- \*\*[^*]{3,48}\*\* ') && [ "$n" -ge 3 ] && [ "$n" -le 6 ] && rg -q '^## Install$' $f && rg -qF '(RECIPE.md)' $f && ! rg -q '/home/|/Users/' $f || { echo "bad $f"; exit 1; }; done
V4: python3 -I -c $'import re,shlex,subprocess as s,pathlib as p\nO=re.compile(r"^(README|dg-[a-z-]+/(README|RECIPE))\\.md$")\ndef ok(n,f,i,pat,fs,ref):\n t=[s.run(["git","show","HEAD:"+x],capture_output=True,text=True).stdout if ref else p.Path(x).read_text() for x in fs]\n return any(re.search(re.escape(pat) if f else pat,x,re.I if i else 0) for x in t)!=n\nbad=[]\nfor q in sorted(p.Path("docs/tasks").glob("plan-*.md")):\n if "gallery-marketing" in q.name: continue\n for l in q.read_text().splitlines():\n  if not re.match(r"V\\d+:",l): continue\n  for g in re.split(r"&&|\\|\\||;",l.split(":",1)[1]):\n   g=g.strip();n=g.startswith("!");g=g.lstrip("! ")\n   if not g.startswith(("rg ","grep ")): continue\n   try: k=shlex.split(g)\n   except ValueError: continue\n   fl="".join(x.lstrip("-") for x in k[1:] if x.startswith("-"));r=[x for x in k[1:] if not x.startswith("-")]\n   if len(r)<2 or not all(O.match(x) and p.Path(x).exists() for x in r[1:]): continue\n   try: a=(n,"F" in fl,"i" in fl,r[0],r[1:]);hit=ok(*a,1) and not ok(*a,0)\n   except re.error: continue\n   if hit: bad.append(q.stem+": "+g)\nassert not bad,"\\n".join(bad)\nprint("pins ok")'
V5: bash -n tools/demo/setup.sh && bash -n tools/demo/shoot.sh && python3 -I -m py_compile tools/demo/seed.py && for m in dg-nav dg-usage dg-dashboard dg-workbench-layout; do sed -n '/^all=(/,/)/p' tools/demo/shoot.sh | rg -qw -- "$m" || { echo "no $m in all"; exit 1; }; done && rg -qF '${CROP:-}' tools/demo/shoot.sh && ! rg -q 'NOCROP' tools/demo/shoot.sh && F=$(mktemp -d /tmp/fhchk.XXXXXX) && tools/demo/setup.sh "$F" >/dev/null && ls "$F"/.claude/projects/*/*.jsonl >/dev/null && python3 -I dg-usage/mods/dg-usage/usage-scan.py --projects "$F/.claude/projects" --cache "$F/c.json" --max-age 0 | rg -q '"claude-'; r=$?; rm -rf "$F"; exit $r
V6: python3 -I -c "import json,itertools as i,pathlib as p;s=json.load(open('tools/slides/slides.json'));R=set('dg-agents dg-changes dg-dashboard dg-desktop-toast dg-files dg-file-view dg-inbox dg-nav dg-new-menu dg-new-tab dg-prs dg-settings dg-skills dg-spaces dg-status-bar dg-tabs dg-tasks dg-usage dg-workbench-layout dg-workspace-chrome'.split());L={m:p.Path(m,'README.md').read_text().splitlines() for m in s};H=lambda l:[x[4:].split('**')[0].rstrip('.') for x in i.takewhile(lambda x:not x.startswith('## '),l[l.index('## Highlights')+1:]) if x.startswith('- **')][:3];bad=[m for m in s if L[m][0]!='# '+s[m]['title'] or L[m][2]!=s[m]['lead'] or s[m]['points']!=H(L[m])];assert R<=set(s)<=R|{'dg-session-restore'} and not bad,(sorted(R-set(s)),bad)" && ! rg -q '/home/|/Users/|Loadout|Main Folders' tools/slides/slides.json
V7: for m in dg-agents dg-changes dg-desktop-toast dg-files dg-file-view dg-inbox dg-new-menu dg-new-tab dg-prs dg-settings dg-skills dg-spaces dg-status-bar dg-tabs dg-tasks dg-workbench-layout dg-workspace-chrome; do file -b $m/preview.png | rg -q '1920 x 1080' && ! git diff --quiet cb7f041 -- $m/preview.png || { echo "stale $m"; exit 1; }; done && for m in dg-nav dg-usage dg-dashboard; do file -b $m/preview.png | rg -q '1920 x 1080' || { echo "missing $m"; exit 1; }; done && [ ! -e dg-file-picker/preview.png ]
V8: [ ! -e dg-session-restore/preview.png ] || file -b dg-session-restore/preview.png | rg -q '1920 x 1080'
V9: python3 -I -c "import pathlib as p,re;r=p.Path('README.md').read_text();M=[d.name for d in p.Path('.').glob('dg-*') if (d/'README.md').exists()];bad=[m for m in M if '| [\x60'+m+'\x60]('+m+'/README.md) | '+p.Path(m,'README.md').read_text().splitlines()[2].rstrip('.')+' |' not in r];imgs=re.findall(r'\]\((dg-[a-z-]+/preview\.png)\)',r);miss=[x for x in imgs if not p.Path(x).exists()];need=[x for x in ('dg-nav/preview.png','dg-usage/preview.png','dg-dashboard/preview.png') if x not in imgs];assert len(M)==22 and not bad and not miss and not need and 'dg-file-picker' not in r and '/home/' not in r and 'tools/slides/render.py' in r,(bad,miss,need)"
```

## Decisions

1. **README shape (T1-T3).** Exact layout, which V1-V3 and V6 assert:
   - Line 1 `# <Title>`: the short product name, at most 14 characters, letters and spaces only, no parentheses (e.g. `# Agents`, not `# Agents (custom)`). It is also the slide title.
   - Line 2 blank; line 3 the tagline: one sentence, at most 12 words, ends with a period, no Markdown, no backticks; it says what you get, not how it works, and does not repeat the title. It is also the slide lead and the root table cell (without the period).
   - Line 4 blank; line 5 `![<Title>: <what the picture shows>](preview.png)` (for all 21, including mods whose picture T5 still has to make).
   - Then a pitch paragraph of 2 or 3 sentences, second person ("you"), the problem it removes and what you get.
   - `## Highlights`: 3 to 6 bullets `- **<Hook>.** <one sentence>`, best first. A hook is at most 48 characters, no `*` inside. The first three hooks become the slide's three points (T5 copies them, V6 compares).
   - Then the existing sections in their order: `## Quick start`, `## Install` (install block and the "Install by hand" details kept word for word, layout JSON blocks kept), `## Usage` (or the mod's own reference headings, e.g. dg-session-restore's `How it behaves`, `Limits`), `## Requirements`, any extra sections, and the closing `See [RECIPE.md](RECIPE.md) for how it is built.` line.
2. **Facts.** Every Highlights claim and every tagline is checked against the mod's code (`mods/<mod>/*.js`, `mod.json`) by the worker, who lists `claim -> file:line` for each Highlight in its report. Usage text may be shortened and reordered, but a fact is dropped only when the code shows it is wrong; a wrong fact is corrected in the README and, when the RECIPE says the same wrong thing, in the RECIPE. RECIPE.md is otherwise untouched (your instruction).
3. **Copy style.** Short sentences, active voice, second person, no emojis, no exclamation marks, no superlatives without a fact behind them ("fastest"), no internal names that the gallery reader cannot know without a link. Examples use demo names only (acme-api, web-app, docs-site, octocat, hubot). Stale names fixed on the way: `Loadout` -> Skills, `Main Folders` -> `Workbench` (the name Settings shows; `setup/main-folders-rail.json` is only the file name).
4. **Pins.** Every string another open plan's check greps in an owned README or RECIPE (Prerequisites) stays when it holds today, and a forbidden one is never added. V4 checks this generically against the committed files; a worker runs V4 before its own V line and fixes what it names. Tested on a scratch repo (2026-12-12): unchanged file passes, a removed positive pin and an added negative pin both fail.
5. **Pictures stay slides (T5).** All 17 current previews are 1920x1080 slides made by `tools/slides/render.py` (`file`, 2026-12-12; commit 326fd8a), not crop-script output. T5 follows render.py's own recipe: `ZOOM=2.0 tools/demo/setup.sh`, `run.sh`, `populate.sh`, `OUT=/dev/shm/slideshots tools/demo/shoot.sh`, then `uv run tools/slides/render.py`. Each crop box in slides.json is re-drawn for the rail layout (the boxes date from the right-panel layout, e.g. `0.585..1.0` for panels) and frames the mod's best part, i.e. what Highlight 1 describes.
6. **shoot.sh stops cropping by default (T4).** Today a run without `NOCROP=1` overwrites the slides with crop-script output for stale regions (`tools/demo/shoot.sh:23`, `tools/crop.py:24-50`). New: `snap` runs the crop script only when `CROP=1`; `NOCROP` disappears. crop.py itself is unchanged.
7. **New previews.** dg-nav: shot of the terminals view, crop of the rail and the side bar. dg-dashboard and dg-usage: `dg-nav.view:dashboard` / `dg-nav.view:usage` page tabs. dg-session-restore: its card only renders when a snapshot lists Claude sessions whose panes came back as shells (`dg-session-restore/mods/dg-session-restore/main.js:4`, `:426`); T4 seeds that state [UNVERIFIED: T4 confirms on the live demo]. If T4 cannot make the card appear within its task, it reports `session-restore: not shootable: <reason>`, leaves dg-session-restore out of `all` and the session drops V8 and the session-restore box, recording it under As built. dg-workbench-layout joins `all` (its case exists, `shoot.sh:53-54`). Expect the fallback (not shootable); T4 reports it early and T5 does not wait on it.
8. **Demo data (T4).** `tools/demo/seed.py` (stdlib only, invoked from setup.sh with the fake home as argument) writes: Claude Code session logs under `<fake home>/.claude/projects/<dir>/<uuid>.jsonl` for the three demo projects over the last 14 days with two or three models, in the format `dg-usage/mods/dg-usage/usage-scan.py` parses (worker reads `:238-258`); the session-restore snapshot under `<fake home>/.config/herdr-app/data/dg-session-restore/` in the format its main.js reads. setup.sh also makes the fake `claude` print a short demo answer (two or three lines about acme-api) so Dashboard cards show text. All content invented; nothing read from the real home.
9. **dg-file-picker** is not a mod (no tracked file, explorer-2: its mod.json and main.js were deleted in c2b51cf). No README, no preview, not in the root table. Its deletion belongs to plan-quick-open-files-tab.
10. **Root README (T6).** Line 3 becomes a value tagline for the whole set (at most 25 words); the "What you get" paragraph is cut to at most 3 sentences; the table gets one row per mod (dg-new-tab and dg-new-menu split) with the cell equal to that mod's tagline without its period, ordered as today, dg-workbench-layout last; the tour shows the new pictures (dg-nav under Rail, dg-dashboard under Dashboard, dg-usage under Usage, dg-session-restore if it exists); Development and "Previews without real data" describe the slide flow of Decision 5 and `CROP=1`. Pins kept: (pin = a string another plan's check greps for; `herdr-powertools` and `stablyai/orca` are upstream projects credited in the root README) `--check`, `herdr-powertools`, `stablyai/orca` if present, `page tab`, `Spaces, Files, Git, Tasks and Inbox`.

## Alternatives considered

- Bare crops via the crop script as `preview.png`: rejected by default (Open question), it would downgrade 17 slides to unlabelled crops and its regions are stale.
- One worker for all 21 READMEs: rejected, about 21 READMEs + RECIPEs + code is well past one worker's reading budget; three groups of seven by area.
- A new checker script in `tools/`: rejected, the checks above cover shape and consistency without new code to maintain.
- Seeding demo data in populate.sh: rejected, populate.sh drives the live window; files belong in setup.sh, which builds the fake home.
- Waiting for the draft plans that restyle the rail, Git panel and Spaces: rejected, they have no date; their own tasks touch the READMEs again.

## Non-goals

Mod code changes; crop.py and template changes; the herdrgallery site itself; deleting dg-file-picker; a README for the layout's keys.json.

## Risks

- Draft plans (rail-git-tabs, git-panel-layout, spaces-picker) will make some pictures and Usage text stale when they land; their tasks update READMEs, not pictures.
- Pictures are checked by eye (T5 and Manual); a real name in a copied settings.json or the copied `new-chat` mod (setup.sh:20, :122) could show. T5 reads every preview back and lists what text it sees.
- The demo window needs the X display `:0`; T4 and T5 cannot run headless.
- T5 is long (21 shots and renders, several crop passes).
- The Dashboard picture shows the Dashboard code in the folder at shooting time; after the Gate that is the committed chat UI.

## Rollback

`git checkout <base> -- <owned paths>` for the READMEs, RECIPEs, slides.json, previews and demo scripts; `git rm tools/demo/seed.py`. No runtime state outside `/dev/shm/fh` and `/dev/shm/slideshots`.

## Context

- `tools/demo/shoot.sh:21-25` snap and crop; `:28-29` all; `:33-58` case arms; `view` uses `dg-nav.view:<id>` (`:20`).
- `tools/demo/setup.sh:8` real home; `:20` real settings.json; `:25` fonts; `:120` rail layout; `:122` new-chat copy; `:128-138` usage and PR mocks.
- `tools/slides/render.py:7-16` recipe; `:45-73` render; `:130-133` title size by length.
- `tools/slides/slides.json`: 17 entries, `dg-skills` title `Loadout`, `dg-workbench-layout` title `Main Folders`.
- `tools/slides/template.html`: lead 40px max 700px; points 29px in 760px column.
- `dg-nav/mods/dg-nav/nav.js:25-32` view ids; `dg-nav/README.md:68-78` view table.
- `dg-usage/mods/dg-usage/usage-scan.py:10`, `:133`, `:582` logs path, `--projects`, JSON on stdout; `dg-usage/mods/dg-usage/main.js:246` empty text.
- `dg-dashboard/mods/dg-dashboard/main.js:68-70` data file, `:235` `hc read` screen, `:350` empty state.
- `dg-session-restore/mods/dg-session-restore/main.js:21-32` snapshot paths, `:130` `~/.claude/sessions/<pid>.json`, `:426` renders nothing when empty; `setup/main-folders-rail.json:247-251` floating block present.
- `install.sh:43` gallery layout comment; `README.md:13`, `:15-36` table, `:166-175` previews section.
- Explorers: explorer-1 (gallery contract: none in repo), explorer-2 (+1 follow-up: UI and data of the 5 preview-less folders), explorer-3 (+1 follow-up: open-plan pins), explorer-4 (demo data, real-home reads), explorer-5 (no README/preview checks; no lessons on it). No consultant: strong planner.

## Task detail

### T1, T2, T3 READMEs (same rules, different mods)

For each mod in the row: read its README, RECIPE, `mod.json` and the main JS files; write the new top per Decision 1; tighten the reference part per Decision 2; keep pins (Decision 4; run V4 after editing and fix every line it prints). T2: if dg-dashboard or dg-usage files are dirty when you start, stop and report (the Gate was not cleared). T3: dg-workbench-layout's title is the layout name (`Workbench`, at most 14 chars) and its pitch covers both layouts. Report per mod: the tagline, the hooks, `claim -> file:line` per Highlight, and every RECIPE line changed with the reason. Run your V line and V4 last.

### T4 Demo data and shoot cases

1. `seed.py <fake home>` per Decision 8; read `usage-scan.py` and `dg-session-restore/mods/dg-session-restore/main.js` for the formats; timestamps relative to now. Before writing `seed.py`, read `dg-usage/tests/fixtures/projects` (Claude log format) and `dg-session-restore/tests/restore.test.mjs:21-26` (snapshot shape) and copy those shapes; do not invent a format.
2. setup.sh: call `python3 -I "$repo/tools/demo/seed.py" "$FH"` after the usage/PR mocks (`stub_forge.py` line, currently :138) and before `echo "fake home ready"`; fake `claude` prints its demo answer before the OSC loop (not in `ask` mode).
3. shoot.sh: `CROP=1` per Decision 6 (header comment too); add dg-nav (view terminals), dg-dashboard (view dashboard), dg-usage (view usage, wait for the scan) and dg-workbench-layout to `all`, before dg-desktop-toast; dg-session-restore (whatever state shows the card) is added to `all` only if its card can be shown.
4. Live: `tools/demo/setup.sh`, `tools/demo/run.sh &`, `tools/demo/populate.sh`, `OUT=/dev/shm/t4 tools/demo/shoot.sh dg-nav dg-dashboard dg-usage dg-session-restore`; Read each PNG and confirm the mod shows data. Apply Decision 7's fallback for session-restore. Stop the demo window you started (its PID only). Run V5.

### T5 Slides

1. For every mod in slides.json plus dg-nav, dg-usage, dg-dashboard and (if T4 made it shootable) dg-session-restore: `title` = README H1 text, `lead` = README line 3, `points` = first three hooks (V6). Template: `template.html` except `template-wide.html` for dg-status-bar and dg-workbench-layout.
2. `ZOOM=2.0 tools/demo/setup.sh`, `run.sh &`, `populate.sh`, `OUT=/dev/shm/slideshots tools/demo/shoot.sh` (all), then set each `crop` (and `fade`, `split`) so the right side shows Highlight 1's subject large and legible; `uv run tools/slides/render.py`; Read every preview; repeat for bad crops. dg-files: the shot is the Changes view, click the Files chip by hand (shoot.sh:44).
3. Privacy: for each preview list the readable names, paths and messages; any that is not demo data (Decision 3 names, `/dev/shm/fh` paths, the fake agent text) fails the task. Stop the demo window you started. Run V6, V7, V8.

### T6 Root README

Per Decision 10; read every mod README's line 3 for the table; run V9.

## Tests

- T1-T3: V1/V2/V3 per group (shape, length, links) and V4 (pins; edge: a negative pin such as `Ask update`); edge cases: dg-session-restore has no Requirements section (allowed), dg-workbench-layout is a layout (title rule still applies).
- T4: V5 builds a fake home in `/tmp` and runs the real scanner on the seeded logs; edge: fake home path must pass setup.sh's `/tmp/?*` guard.
- T5: V6 (text consistency), V7 (fresh slides, none for dg-file-picker), V8 (session-restore, droppable per Decision 7).
- T6: V9 (table equals taglines; every pictured file exists; new pictures present) and V4 (README.md pins).

## Manual steps

1. Open every `dg-*/preview.png`: only demo names and paths; the text on the left matches the README top.
2. View dg-tasks, dg-usage and the root README rendered (GitHub or the gallery): picture, tagline and Highlights read well.

## Todo

- [x] T1 panel READMEs (V1, V4)
- [x] T2 rail, page and sidebar READMEs (V2, V4)
- [x] T3 chrome and layout READMEs (V3, V4)
- [x] T4 demo data and shoot cases (V5)
- [x] T5 slides and previews (V6, V7, V8)
- [x] T6 root README (V4, V9)
- [ ] Manual 1: previews hold only demo data
- [ ] Manual 2: rendered READMEs read well

## As built

- V9 count 21 -> 22: `dg-ports` (plan-live-ports, commit 44162df) added a README after planning. Its README and row in the root table were not reworked (T6 copied its two-sentence tagline); no preview.
- T4: dg-session-restore was shootable (seeded snapshot plus a layout round-trip in `shoot.sh`), so it is in `all` and has a preview; V5 and V8 kept the conditional wording.
- T5: previews for 10 mods were shot by hand with `herdr-app shot` (shoot.sh leaves the side bar and page tabs from the last case); dg-usage needs a 1580-wide shot at zoom 1.8, dg-dashboard needs acme-api selected, so a plain `shoot.sh` will not reproduce them.
- T5b (extra worker, opus): re-shot dg-dashboard and dg-usage after a first pass showed an empty thread and a cut-off limit bar.
- Found, not fixed (mod code, out of scope): `dg-dashboard/main.js:428` bubble too wide at UI zoom >= 1.3; `dg-desktop-toast/main.js:12,156` hardcodes "Atencao" and "Ir"; `shoot.sh` side-bar/page-tab/api-gateway leftovers.
Planner: opus/high, explorers 5, follow-ups 2, consult 0, plan-review 0/7/4 round 1, 0/3/1 round 2.

## Baseline
```text
44162df7ba1fcdc547ebb6931baf81a4e0dbbb51
?? docs/tasks/plan-gallery-marketing.md
```
