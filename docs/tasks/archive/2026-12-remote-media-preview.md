# Plan: file previews render on the file's machine

Status: dropped 2026-12-06 (the person chose to run mmdr and python on the main PC; fix: interpreter fallback chain)

## Goal

Mermaid diagrams, images, PDFs, videos and audio waveforms of a file on a remote machine render on that machine and show on this computer. Local files behave as today, and on Windows the missing `/usr/bin/python3` falls back to `python3`.

## Approach

The preview helper is copied to the file's machine once, the same way the PR helper already is, and run there; the pictures it makes are sent back as text and saved in this computer's preview cache, where the view already looks for them.

- Reuse the shared machine helper the other panels use (byte-identical copy) instead of new remote code. Alternative: install the mods on every remote; rejected, nothing else asks for that.
- Pull the pictures with one extra command per preview, listing every picture the answer names. Alternative: have the helper put the picture inside its answer; rejected, it changes every command's output for one transport.
- A long diagram is sent as a file first, because Windows caps a command's length. Alternative: always send a file; rejected, it costs two more round trips per diagram.
- Remote audio shows waveform and length, no Play: it would sound on the remote.

## Steps

- T1 Shared helper copy, remote run and picture pull, with tests
- T2 Previews and diagrams use the file's machine; Windows fallback fixed

## Tests

- V1 Remote run, picture pull, long diagrams and the Windows rule pass unit tests.
- V2 The helper copy matches the shared source.
- V3 The helper reads a diagram from a file, then removes it.
- V4 The mod passes Herdr's check.
- V5 Existing file-view JS tests pass.
- V6 Remotes run through the shared helper; the new fallback rule is used.
- V7 Video and PDF accept remote files; audio playback still refuses.
- V8 Every media loader call passes the machine.
- V9 Markdown diagrams and images pass the machine.
- V10 The mod notes describe remote previews.
- Manual: from the Windows PC, a mermaid block in a server file draws.
- Manual: a PNG, PDF, MP4 and MP3 on the server each show; the MP3 has no Play.
- Manual: a local mermaid block on Windows no longer says "os error 3".

## Risks

- Large PDF pages travel as text through the remote command; a very large page may be slow [UNVERIFIED: Manual step 2].
- Pictures pulled from remotes stay in the local cache until the next local preview trims it.
- The remote needs python3 and the same tools as today (mmdr, ffmpeg, poppler); a missing tool shows its error under the preview.

## Open questions

- Should the root README's remote-requirements list name the preview tools? Default: no, the mod's own notes do (scope is the file-view mod only).
- Should remote audio stream to this computer for playback? Default: no, waveform and length only; playback stays for local files.

# Spec

Terms: slot = one file-view tab's state, from `props`; slot.on = the machine name that owns the file (null = this computer); machine-io.js = shared remote read/write/run helper, source `dg-prs/mods/dg-prs/machine-io.js`, byte-identical copies per mod; STAGE_DIR = its exported constant `.cache/herdr-mods` (`machine-io.js:6`); pythonRunner = machine-io.js function that stages a python script to `~/.cache/herdr-mods/<stem>-<hash>.py` on a machine and runs it there from `$HOME`; media-helper.py = the mod's preview helper (image-info, pdf-page, mermaid, ...); relPath = the helper's answer field `data/file-view-cache/<name>`, which `image()` resolves against this computer's app home; REMOTE_CACHE = `.cache/herdr-mods/file-view-cache`, the helper's cache dir on a remote, relative to its `$HOME`; mmdr = mermaid-rs-renderer CLI; Herdr = the desktop app these plugins run in; mod = one plugin folder such as `dg-file-view/mods/dg-file-view`; herdr-app check = Herdr's mod validator.

## Scope

Repo `/home/dobraga/src/herdr-mods`, branch `main` (work directly on `main`, as the request names it). Touched: dg-file-view only.

- Create `dg-file-view/mods/dg-file-view/machine-io.js` (copy of dg-prs's), `dg-file-view/mods/dg-file-view/remote-media.js`, `dg-file-view/tests/remote-media.test.mjs`, `dg-file-view/tests/test_media_helper_remote.py`.
- `dg-file-view/mods/dg-file-view/media-helper.py:918-948` (dispatch: new `mermaid-file` subcommand), behaviour change: yes (additive).
- `dg-file-view/mods/dg-file-view/open-with-ui.js:1-38` (imports, `runPythonHelper`), behaviour change: yes.
- `dg-file-view/mods/dg-file-view/media-ui.js:1-60` (imports, `mediaCacheDir`, loaders), `:373-417` (audio transport row), behaviour change: yes.
- `dg-file-view/mods/dg-file-view/main.js:982-1045` (`loadMediaKind`), `:1233-1251` (media gate in `load`), `:1385-1395` (SVG preview), `:1748-1770` (`seekVideoFrame`), `:1810-1860` (`goToPdfPage` and page prefetch), `:1920-1935` (`ensurePdfText`), `:1978-1985` (`togglePdfSearch`), `:2262-2290` (`renderMdImages`), `:2229-2237` (`mermaidReady`), `:2306-2324` (`renderMdBlock`), `:2525-2535` (`loadPdfText` call), behaviour change: yes.
- `dg-file-view/RECIPE.md:106`, behaviour change: no (docs).
- Untouched on purpose: `dg-new-tab/*`, `docs/tasks/plan-session-hibernate.spec.md`, `docs/tasks/plan-browser-via-main-pc.md` (uncommitted, unrelated), every other mod's machine-io.js.

Prerequisites: HEAD `2866107` (descends from `c27711d`); `git status --short dg-file-view` is empty (2026-12-06), so every owned path is clean or absent; tools: bun 1.3.11, python3 (stdlib unittest), rg, herdr-app (`herdr-app check` printed `check passed: dg-file-view/mods/dg-file-view` on 2026-12-06). Open plans naming an owned path: `plan-machine-follow` (its V2 `cmp` pins every machine-io.js copy to the dg-prs source; the new copy must be identical), `plan-git-diff` (T5-T8 own `dg-file-view/mods/dg-file-view/main.js` on branch `feat/file-view-git-diff`), `plan-orca-top5` (T6 owns `main.js`, branch `feat/orca-top5`), `plan-project-search` (cites `main.js` lines 2051-2053, implemented). None pins the ranges above; a later merge of those branches may conflict in `main.js`.
Baseline: `bun test dg-file-view/tests` passes (69 tests, 0 fail, run 2026-12-06); `python3 -I -m unittest discover -s dg-file-view/tests -p 'test_*.py'` already has 3 errors (`test_image_info_png_gif_svg_and_lru_prune`, `test_pdf_info_page_and_text`, `test_reveal_dbus_uri_and_fallback`, run 2026-12-06), so no check runs that whole suite.

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 Shared helper copy, `remote-media.js` (remote run, picture pull, long mermaid args, fallback rule, result parse), `mermaid-file` subcommand, tests | medium | mid | Create `dg-file-view/mods/dg-file-view/machine-io.js`; Create `dg-file-view/mods/dg-file-view/remote-media.js`; Create `dg-file-view/tests/remote-media.test.mjs`; Modify `dg-file-view/mods/dg-file-view/media-helper.py`; Create `dg-file-view/tests/test_media_helper_remote.py` | - | 1 | V1, V2, V3 |
| T2 Wire `runPythonHelper` (remote branch, Windows fallback), media-ui loaders with `on`, remote audio without transport, main.js gates and call sites, RECIPE line | high | mid | Modify `dg-file-view/mods/dg-file-view/open-with-ui.js`; Modify `dg-file-view/mods/dg-file-view/media-ui.js`; Modify `dg-file-view/mods/dg-file-view/main.js`; Modify `dg-file-view/RECIPE.md` | T1 | 2 | V4, V5, V6, V7, V8, V9, V10 |
| T3 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-remote-media-preview.md` | T1, T2 | 3 | `python3 -I /home/dobraga/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-remote-media-preview.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

## Checks

```verify
V1: bun test dg-file-view/tests/remote-media.test.mjs
V2: cmp dg-prs/mods/dg-prs/machine-io.js dg-file-view/mods/dg-file-view/machine-io.js
V3: python3 -I -m unittest discover -s dg-file-view/tests -p test_media_helper_remote.py
V4: herdr-app check dg-file-view/mods/dg-file-view 2>&1 | grep -q 'check passed'
V5: bun test dg-file-view/tests
V6: rg -q 'runRemoteHelper\(' dg-file-view/mods/dg-file-view/open-with-ui.js && rg -q 'isMissingInterpreter\(' dg-file-view/mods/dg-file-view/open-with-ui.js && ! rg -q 'msg\.includes\("not found"\)' dg-file-view/mods/dg-file-view/open-with-ui.js
V7: ! rg -q 'slot\.on \|\| this\.mediaMode !== "(video|pdf)"' dg-file-view/mods/dg-file-view/main.js && rg -q 'Playback works only' dg-file-view/mods/dg-file-view/media-ui.js
V8: ! rg -q '(loadImagePreview|loadAudioPreview|loadVideoPreview|loadPdfPreview)\(\w+\)' dg-file-view/mods/dg-file-view/main.js && ! rg -q 'extractVideoFrame\(\w+, \w+\)' dg-file-view/mods/dg-file-view/main.js && ! rg -q 'loadPdfPage\(\w+, \w+, \w+\)' dg-file-view/mods/dg-file-view/main.js && ! rg -q 'loadPdfText\(\w+\)' dg-file-view/mods/dg-file-view/main.js
V9: rg -q 'loadMermaid\(code, colors, on\)' dg-file-view/mods/dg-file-view/main.js && rg -q 'loadImagePreview\(full, on\)' dg-file-view/mods/dg-file-view/main.js
V10: ! rg -q 'With `on` set, no media preview' dg-file-view/RECIPE.md && rg -q 'REMOTE_CACHE|\.cache/herdr-mods/file-view-cache' dg-file-view/RECIPE.md
```

## Diagram

```mermaid
flowchart LR
  V["main.js / media-ui.js loader<br/>(path, ..., on)"] --> R{"runPythonHelper<br/>on set?"}
  R -->|no| L["exec /usr/bin/python3<br/>(fallback python3 if isMissingInterpreter)"]
  R -->|yes| P["pythonRunner: stage media-helper.py<br/>~/.cache/herdr-mods on the machine"]
  P --> H["helper writes PNG to<br/>~/REMOTE_CACHE, answers relPath"]
  H --> Q["pullCache: one sh call,<br/>name TAB base64 per missing file"]
  Q --> C["write appHome/data/file-view-cache/name"]
  L --> I["image(relPath)"]
  C --> I
```

## Decisions

1. **Remote runs go through a byte-identical copy of `machine-io.js`.** `pythonRunner` already stages a script by content hash and runs it with `cd "$HOME"` (`dg-prs/mods/dg-prs/machine-io.js:7,60-85`); `dg-status-bar/mods/dg-status-bar/main.js:668-671` runs a mod's python helper on a machine this way. media-helper.py imports only the stdlib (`media-helper.py:4-15`, Pillow optional), so staging the single file works. Copying the file (not importing across mods) is the established pattern: 7 copies today, `cmp`-checked.
2. **The cache dir on a remote is `REMOTE_CACHE` = `.cache/herdr-mods/file-view-cache`, passed as the helper's cache-dir argument.** The helper writes into whatever dir argv names (`media-helper.py:853,862`) and always answers `relPath` = `data/file-view-cache/<name>` (`media-helper.py:58-59`); the view draws `image(relPath)` against the local app home (`main.js:2285,2331`, `media-ui.js:176,467,587,672`). The path is relative because PY does `cd "$HOME"` first.
3. **Pictures come back in one extra `sh` call per helper answer.** `cacheRels(result)` walks the answer for every string matching `^data/file-view-cache/[A-Za-z0-9._-]+$` (covers `relPath`, `posterRelPath`, thumbnail lists, without naming fields). Files already present locally (`fs.exists`) are skipped; the rest are fetched with `d=$1; shift; cd "$HOME/$d" || exit 3; for f; do [ -f "$f" ] || continue; printf '%s\t' "$f"; base64 < "$f" | tr -d '\n'; echo; done`, args `[REMOTE_CACHE, ...names]`, decoded by a pure-JS base64 decoder (no repo code uses `Buffer.from(…, "base64")` or `atob`, so their presence in the Herdr runtime is unproven) and written with `fs/promises` `mkdir({recursive:true})` + `writeFile(Uint8Array)` (`gpui-kit.d.ts:22297-22309`). A requested file missing from the dump throws `cannot fetch <name> from <on>`. Names are content/stat hashes, so a local name hit is the same picture.
4. **A mermaid block whose code plus theme JSON exceeds one `CHUNK` (12288 bytes, `machine-io.js:5`) is written to the machine first** with `writeOn` to `.cache/herdr-mods/mermaid-<fnv1a(code)>.mmd` and rendered with the new `mermaid-file <cache> <path> [theme]` subcommand, which reads the file as UTF-8, deletes it, then calls `cmd_mermaid`. "Exceeds" = `chunks(code + themeJson).length > 1` (reuses the byte-safe splitter). Short blocks keep `mermaid <cache> <code> [theme]`. Local runs always use `mermaid` (no Windows length issue in scope: local Windows rendering needs a local python3 and mmdr anyway).
5. **The Windows fallback is one pure predicate** `isMissingInterpreter(msg)` = `/not found|No such file|cannot start|cannot run|os error [23]\b/i`, used by `runPythonHelper`'s local branch. The Windows text `cannot run /usr/bin/python3: The system cannot find the path specified. (os error 3)` matches; a timeout or a python traceback does not.
6. **Result parsing moves to `parseHelperResult(res, scriptName)` in `remote-media.js`** (verbatim behaviour of `open-with-ui.js:22-37`) so the local and remote branches share it and bun can test it (open-with-ui.js imports `gpui-kit` and cannot be loaded by bun).
7. **Remote audio shows metadata and waveform only.** `audio-start` spawns a GStreamer daemon on the machine that runs it (`audio-daemon.py`, `media-helper.py:584-614`), so remote playback would sound on the remote. `toggleAudioPlay`/`seekAudio` keep their `slot.on` guard (`main.js:1650,1679`); `renderAudioView` replaces the seek row and transport row (`media-ui.js:373-417`) with a muted line when `slot.on` is set.
8. **Cache keys include the machine.** `mdImgCache` keys become `${on ?? ""}\0${full}` (the same path can exist on two machines); `mermaidCache` keys become `${on ?? ""}|${JSON.stringify(colors)}|${code}` so an error cached for one machine is retried on another.
9. **"Open with" and app launching stay local-only** (`main.js:1120,1475,1550`, `open-with-ui.js:140-189`): they start desktop apps.

## Alternatives considered

- Helper embeds base64 in its JSON when asked: rejected, every subcommand's output and the arg parsing (`media-helper.py:925-944`, fixed `len(args)`) would change for a transport concern; one extra round trip is cheap next to rendering.
- `Buffer.from(b64, "base64")` from the declared `buffer` module (`gpui-kit.d.ts:22228-22234`): rejected, unproven at runtime in this repo; a 20-line pure decoder is testable under bun.
- Always pass mermaid code through a file on remotes: rejected, `writeOn` costs 2 execs (write + mv) per diagram, for a limit only long diagrams hit.
- Render mermaid locally (it has no file): rejected by the request, and the Windows client has no `/usr/bin/python3` nor mmdr.
- Add a binary read helper to machine-io.js: rejected, it would force edits to 7 other mods' copies (out of scope); the pull lives in `remote-media.js`.
- Local JS prune of pulled files: rejected, `fs/promises` has no `stat` (`gpui-kit.d.ts:22297-22309`) to order by age; any local helper run prunes the dir (`media-helper.py:62`, max 90 files / 80 MB, `media-helper.py:28-29`).

## Non-goals

- Remote audio playback, remote "Open with" / reveal / app launch.
- Installing mmdr, ffmpeg, poppler or Pillow on remotes.
- Changing the other mods' machine-io.js copies or the root README.
- Rendering on Windows locally beyond the fallback fix (a Windows python3 and mmdr are the person's setup).

## Risks

- Base64 of a large PDF page or many PDF thumbnails through `exec` stdout: no size limit is documented [UNVERIFIED: Manual step 2].
- `fs/promises` `writeFile(Uint8Array)` and `exists` are declared (`gpui-kit.d.ts:22297-22309`) but no repo code runs them [UNVERIFIED: Manual step 2 shows a remote PNG].
- `pythonRunner` reads the local script with `readTextFile(localPath)` on the Windows client: proven by dg-status-bar's forge helper on the same client after machine-follow [ACK: Manual step 1 exercises it].
- Many mermaid blocks render in parallel: `pythonRunner` stages once per machine through its shared promise cache (`machine-io.js:73-79`), so the runner cache must be one module-level object in open-with-ui.js.
- Merge conflicts in `main.js` with the open `feat/file-view-git-diff` and `feat/orca-top5` branches.

## Rollback

`git revert` the commit(s); the new files are self-contained and the old gates come back. Remote caches under `~/.cache/herdr-mods/` can be deleted by hand.

## Context

- `dg-file-view/mods/dg-file-view/open-with-ui.js:8-38`: `runPythonHelper` always runs `exec("/usr/bin/python3", ...)` locally; fallback only on `not found|No such file|cannot start` (line 15).
- `dg-file-view/mods/dg-file-view/media-ui.js:9-11`: `mediaCacheDir()` = `${appHome()}/data/file-view-cache`; `:23-58` loaders, none takes a machine; `:39-43` `loadMermaid(code, colors)` passes code as argv.
- `dg-file-view/mods/dg-file-view/main.js:1096` `const on = slot.on ?? null`; `:1234-1251` media kinds only when `!on`; `:1751,1827,1981` video/pdf actions return on `slot.on`; `:2276,2318` markdown images and mermaid call loaders without a machine; `:1034-1039,1390,1766,1815,1855,1928,2531` other loader calls.
- `dg-file-view/mods/dg-file-view/media-helper.py:847-915` `cmd_mermaid` (mmdr, cache key from code+colors, answers relPath/width/height/scale); `:918-948` dispatch.
- `dg-file-view/mods/dg-file-view/gpui-kit.d.ts:22375` (herdr `exec(command, args, { cwd, on, timeout })`, string stdout), `:22390` (`readTextFile(path, { on })`), `:22297-22309` (`fs/promises`).
- `dg-prs/mods/dg-prs/machine-io.js:1-88` (source of truth; header says copies are byte-identical, cmp-checked); `dg-prs/tests/machine-io.test.mjs:1-11` (fake-exec test pattern, `bun:test`).
- `dg-file-view/RECIPE.md:106` "With `on` set, no media preview or app launching is attempted."; `:111` `bun test dg-file-view/tests`.
- Research: explorers 1, 4 and 5 answered (remote IO, helper outputs, remote-run pattern); explorers 2, 3 and 6 sent no reply (`blocked: no reply`), so the planner read `media-ui.js`, `main.js` and the tests directly for those facts. No consultant: the planner runs on the strong tier.

## Task detail

### T1

1. `cp dg-prs/mods/dg-prs/machine-io.js dg-file-view/mods/dg-file-view/machine-io.js` (no edit; V2).
2. Create `dg-file-view/mods/dg-file-view/remote-media.js`, pure ES module, imports only `./machine-io.js` (`CHUNK` unused is fine; import `STAGE_DIR, onOf, sh, writeOn, fnv1a, chunks, pythonRunner`). Header comment: one line on purpose. Exports, exactly:
   - `export const REMOTE_CACHE = ".cache/herdr-mods/file-view-cache";`
   - `export const CACHE_REL = "data/file-view-cache";`
   - `export function isMissingInterpreter(msg)`: Decision 5 regex on `String(msg ?? "")`.
   - `export function parseHelperResult(res, scriptName)`: the logic of `open-with-ui.js:22-37` unchanged (JSON-parse trimmed stdout; non-zero code throws `parsed?.error || stderr.trim() || "<script> exited with code N"`; missing or `error` throws `parsed?.error || "Invalid response from <script>"`; returns parsed).
   - `export function cacheRels(value)`: unique strings in any nested object/array matching `^data/file-view-cache/[A-Za-z0-9._-]+$`, in first-seen order.
   - `export function b64ToBytes(text)`: standard alphabet, ignores whitespace, handles `=` padding, returns `Uint8Array`.
   - `export function parseDump(stdout)`: lines `name\tbase64` to `[{ name, b64 }]`, skipping empty lines.
   - `export async function pullCache({ exec, fs, on, localHome, rels })`: Decision 3. `fs` = `{ exists, mkdir, writeFile }`, the functions of the same names exported by `fs/promises` (`gpui-kit.d.ts:22297-22309`); T2 passes `import * as fs from "fs/promises"` as is. Local path `${localHome}/${rel}`. No exec call when nothing is missing. Non-zero exit throws `cannot fetch previews from <on>: <first stderr line>`. `names` = the basename of each missing rel (the part after `data/file-view-cache/`). Fetch in batches of at most 20 names per `sh` call (keeps the command under the Windows length cap), each call with `{ on, timeout: 60000 }`; the dump of all batches is merged before the missing-name check.
   - `export async function mermaidArgs({ exec, on, localCacheDir, code, colors })`: Decision 4. `themeJson = colors ? JSON.stringify(colors) : null`. Local (`!onOf(on)`): `["mermaid", localCacheDir, code, ...(themeJson ? [themeJson] : [])]`. Remote short: same with `REMOTE_CACHE`. Remote long: `writeOn(exec, on, rel, code)` with `rel = `${STAGE_DIR}/mermaid-${fnv1a(code)}.mmd``, returns `["mermaid-file", REMOTE_CACHE, rel, ...theme]`.
   - `export async function runRemoteHelper({ exec, readTextFile, fs, on, localHome, scriptPath, args, timeout, runners })`: `run = await pythonRunner(exec, readTextFile, on, scriptPath, runners)`; `res = await run(args, { timeout })`; `result = parseHelperResult(res, scriptPath.split("/").pop())`; `await pullCache({ exec, fs, on, localHome, rels: cacheRels(result) })`; return result.
3. `media-helper.py`: add `cmd_mermaid_file(cache_dir, code_path, theme_json=None)` next to `cmd_mermaid`: read with `pathlib.Path(code_path).read_text(encoding="utf-8")` (raise `RuntimeError(f"cannot read {code_path}")` on `OSError`), then `Path(code_path).unlink(missing_ok=True)`, then `return cmd_mermaid(cache_dir, code, theme_json)`; dispatch branch `elif cmd == "mermaid-file" and len(args) in (3, 4):` after `mermaid`; add `mermaid-file` to the usage string at line 921. Keep the file's existing style otherwise.
4. Tests (below), then V1-V3.

### T2

1. `open-with-ui.js`: import `readTextFile` from "herdr", `* as fs from "fs/promises"`, `{ onOf }` from `./machine-io.js`, `{ isMissingInterpreter, parseHelperResult, runRemoteHelper }` from `./remote-media.js`. Module-level `const RUNNERS = {};`. `runPythonHelper(scriptName, args = [], { timeout = 30000, on = null } = {})`: if `onOf(on)` return `runRemoteHelper({ exec, readTextFile, fs, on, localHome: appHome(), scriptPath, args, timeout, runners: RUNNERS })`; else the local try/catch with `isMissingInterpreter(msg)` replacing the three `msg.includes` tests, then `return parseHelperResult(res, scriptName)`. `inspectFile`/`launchApp`/`setDefaultApp`/`revealInFolder` unchanged.
2. `media-ui.js`: import `exec` from "herdr" (keep `appHome, settings`), `{ onOf }` from `./machine-io.js`, `{ REMOTE_CACHE, mermaidArgs }` from `./remote-media.js`. `mediaCacheDir(on = null)` returns `REMOTE_CACHE` when `onOf(on)`, else today's path. Add a trailing `on = null` parameter to `loadImagePreview, loadAudioPreview, loadVideoPreview, extractVideoFrame, loadPdfPreview, loadPdfPage, loadPdfText`; each passes `mediaCacheDir(on)` (where it passes a cache dir today) and `{ timeout, on }`. `loadPdfPage(fullPath, page, dpi = 150, on = null)`; `loadPdfText(fullPath, page = null, on = null)`. `loadMermaid(code, colors, on = null)` becomes async: `const args = await mermaidArgs({ exec, on, localCacheDir: mediaCacheDir(), code, colors }); return runPythonHelper("media-helper.py", args, { timeout: 70000, on });`. `startAudioDaemon` unchanged. In `renderAudioView`, when `slot?.on` the two `h_flex` children at lines 373-417 are replaced by one `div().text_size(12).text_color(t.dim).child(`Playback works only for files on this computer · this file is on ${slot.on}`)`.
3. `main.js`:
   - `load()` lines 1234-1251: drop the `if (!on) { ... }` wrapper (keep the four branches) and pass `on` as a fifth argument to `loadMediaKind`.
   - `loadMediaKind(kind, fullPath, seq, cx, on = null)`; lines 1034-1039 pass `on` to the four loaders.
   - SVG preview line 1390: `loadImagePreview(fullPath, on)` (`on` is declared at line 1096 in `load()`, which spans line 1390).
   - `seekVideoFrame` (1751), `goToPdfPage` (1827), `togglePdfSearch` (1981): remove `slot.on || ` from the guard. Pass `const on = slot.on ?? null` (in a method without a `slot` variable use `this.slot()?.on ?? null`) to `extractVideoFrame` (1766), `loadPdfPage` (1815, 1855, as `loadPdfPage(fullPath, p, dpi, on)`), `loadPdfText` (1928, 2531, as `loadPdfText(fullPath, null, on)` / `loadPdfText(fullPath, page, on)`).
   - `renderMdImages`: `const on = slot.on ?? null;` key `${on ?? ""}\0${full}`; call `loadImagePreview(full, on)`.
   - `renderMdBlock`: `const on = this.slot()?.on ?? null;` key `${on ?? ""}|${JSON.stringify(colors)}|${code}`; call `loadMermaid(code, colors, on)`.
   - `mermaidReady`: `const on = this.slot()?.on ?? null;` and look up the key `${on ?? ""}|${JSON.stringify(colors)}|${code}`, the same as `renderMdBlock`.
   - Leave `openExternalPicker` (1475), `launchExternal` (1550), `toggleAudioPlay` (1650), `seekAudio` (1679), the open-with branch (1120) and the button at 3175 as they are.
4. `RECIPE.md:106`: replace with "- With `on` set, image, PDF, video and audio previews and mermaid diagrams render on that machine (media-helper.py is staged to `~/.cache/herdr-mods/`, pictures are cached in `~/.cache/herdr-mods/file-view-cache` there and copied to this computer's cache); audio playback and app launching stay local-only. The remote needs python3 plus the same tools (mmdr, ffmpeg/ffprobe, poppler)."
5. Run V4-V10.

## Tests

- T1 `dg-file-view/tests/remote-media.test.mjs` (`bun:test`, fake `exec` like `dg-prs/tests/machine-io.test.mjs:6-10`, fake `fs` recording writes):
  - `isMissingInterpreter`: the Windows os error 3 text, `os error 2`, `No such file or directory` are true; `timed out`, `Traceback ...` are false.
  - `parseHelperResult`: ok JSON returns it; code 1 with `{"error":"x"}` throws `x`; code 0 with garbage throws `Invalid response from media-helper.py`; code 2 with empty stdout throws stderr.
  - `cacheRels`: nested `{relPath, posterRelPath, thumbs:[{relPath}], other:"data/file-view-cache/../x"}` returns the three valid names once each, not the `..` one.
  - `b64ToBytes`: `"aGVsbG8="` gives the bytes of `hello`; with embedded `\n` the same; `""` gives length 0; a 3-byte binary round trip (`[0, 255, 128]` from `"AP+A"`).
  - `pullCache`: all present locally → no exec call; one missing → one `sh` call whose args end with `[REMOTE_CACHE, name]` and `opts.on === "vps"`, writes decoded bytes to `${localHome}/data/file-view-cache/name` after `mkdir` recursive; exec code 3 → throws; dump missing a requested name → throws `cannot fetch`.
  - `mermaidArgs`: local returns `["mermaid", localDir, code, theme]` with no exec call; remote short returns `REMOTE_CACHE` form with no exec call; remote with code of 13000 ASCII bytes calls writeOn (exec calls with `on`) and returns `["mermaid-file", REMOTE_CACHE, ".cache/herdr-mods/mermaid-<hash>.mmd", theme]`; no colors → no theme arg.
  - `runRemoteHelper`: fake exec answering stage check ok, helper JSON `{relPath:"data/file-view-cache/a.png"}`, then dump → returns the JSON and writes `a.png`.
- T1 `dg-file-view/tests/test_media_helper_remote.py` (`unittest`, load media-helper.py via `importlib.util` like `test_herdr_open_with.py`): `mermaid-file` with a temp code file and `find_tool` patched to return `None` → stdout JSON `error` contains `mmdr`, exit 1, and the code file no longer exists; `mermaid-file` with a missing path → JSON `error` contains `cannot read`; `mermaid-file` with too few args → `Invalid arguments`.
- T2: n/a for new unit tests (UI wiring of modules bun cannot load); runs V4-V10, where V5 re-runs every existing JS test.

## Manual steps

1. On the Windows PC, choose the server machine, open a Markdown file there with a ```` ```mermaid ```` block: the diagram draws (first time a few seconds). Theme switch redraws it.
2. Open on the server a PNG, a multi-page PDF (page with arrows, Ctrl+F search), an MP4 (scrub the slider) and an MP3: each shows; the MP3 shows waveform and length and the "Playback works only…" line, Space does nothing. Note how long a large PDF page takes.
3. A Markdown file on the server with `![x](img.png)`: the image shows.
4. On the Windows PC, a local Markdown file with a mermaid block: the error is no longer `cannot run /usr/bin/python3 ... os error 3` (it renders if python3 and mmdr are installed there, otherwise shows the python3/mmdr error).
5. On Linux, local PNG/PDF/MP3 previews and audio playback work as before.

## Todo

- [ ] T1 shared helper copy, remote-media.js, mermaid-file subcommand, tests (V1, V2, V3)
- [ ] T2 runPythonHelper remote branch and fallback, loaders with `on`, main.js call sites, RECIPE (V4, V5, V6, V7, V8, V9, V10)
- [ ] Manual steps 1-5 on the Windows PC and Linux (live)

## As built

(filled at close)
