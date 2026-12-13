# Ports

A status-bar button that counts the TCP ports your spaces listen on; hovering it opens a card with them. Adapted from `live-ports` in VladTemp27/herdr-mods (see NOTICE).

## What you see

- The block (no `props.view`): a 56 px cell in the `status-row`, drawn like the status bar (`chrome` background, 1 px top border, 11.8 px `muted` text), a 13 px plug icon, a 6 px gap and the count of ports in spaces. Hover: `hover` background and `foreground` text. Tooltip: `N in spaces · M other`. With the switch off the cell is empty.
- The card (380 px wide, a `Popup` anchored to the button like the status-bar cards: hover opens it, leaving closes it after 260 ms, a 500 ms safety timer closes it when the pointer is outside both; opening it closes the Usage, System and Media cards): a `panel` from look.js with a `header` ("Ports", `N in spaces · M other`), one `caption` per space with its count, one `cardRow` per port (port in the font of `settings().font_family`, bold; bind address; the process name only in "Other processes"; Open in browser and Stop icon buttons, Stop in `ansi1`), folded "Other processes" and "Forwarded by ssh" captions (an ssh process on this computer is a port forwarded from a machine), and an `emptyState` ("No listening ports") when nothing listens. Every colour comes from `theme()`.

## How it behaves

- One view: it scans, publishes `ports.live` and draws the card. Card state is `ports.open|buttonHovered|cardHovered`.
- The block runs `cx.timer.every(1000, tick)`. A tick does nothing while the switch is off (it publishes `null` once and closes the popup), while the window is not active (`window()?.active === false`), while a scan runs, or before `interval` seconds since the last scan.
- Settings: `data/dg-ports/settings.json` under the app home, `{ enabled?, interval?, ignore?: string[] }` (`enabled` on unless `false`; `interval` 2, 4 or 10, default 4). The block reads the file once at start and then uses `shared("ports.settings")`, which Settings > Status bar > Ports sets on every change, so a change applies within a second. `settings.js` holds the pure parsing.
- `ports.live` is `{ bySpace: { [spaceId]: Port[] }, external: Port[] }` or `null` when off, `Port = { port, pid, name, bind, machine, reachable }`. It is published only when the JSON differs, because `setShared` redraws every mod.
- Scan (`scan.js`): listeners from `lsof -nP -iTCP -sTCP:LISTEN -F pcn`, falling back to `ss -ltnpH`; the folder of each pid from `lsof -a -d cwd -F n -p ...`, falling back to `readlink /proc/<pid>/cwd`; git roots from `git rev-parse --show-toplevel`. Folders and roots are cached per machine. A listener belongs to the space whose git root holds its folder (deepest root wins), else it is "other".
- Machines: this computer (`on` null) plus each machine in `machines()` that holds spaces and is not `"unavailable"`, in parallel (`Promise.allSettled`). A machine that fails keeps its last ports. `reachable` is true only for this computer.
- Stop runs `exec("kill", [pid], { on })`, then removes the port from `ports.live` at once; a failed kill is ignored and the next scan is the truth. Open is `cx.open_url("http://localhost:<port>")`.

## Built from

- `scan.js`: ported from upstream `scan.js` (Apache-2.0); exports `parseLsof`, `parseSs`, `parseCwds`, `ownerOf`, `groupPorts`, `spaceOwners`, `scanMachine(exec, on, ctx)`. `exec` is a parameter so tests pass a fake.
- `main.js`: the button, the popup placement and Stop follow upstream's `main.js`; the popup is built on `look.js`.
- `look.js`: a byte copy of `dg-changes/mods/dg-changes/look.js`. Never edit it here; edit the source and copy it (`dg-ports/tests/look-copy.test.mjs` fails on a difference).
- `plug.svg`, `external.svg`, `stop.svg`: upstream's icons.
- Settings page: `dg-settings` (Settings > Status bar > Ports) writes the file and sets `ports.settings`.

## Watch out

- `setShared` redraws every mod: publish only real changes.
- The popup height is computed from fixed row heights (header, 30 px captions, 54 px rows); a look.js density change can shift it by a few pixels.
- Machines run `lsof` or `ss`, `readlink`, `kill` (Stop sends SIGTERM, no confirmation). This computer on Windows has none of them: it reads `netstat -ano -p tcp` and `tasklist`, keeps only loopback listeners (Windows services listen on every interface), cannot find a folder per pid (so every port there is "other"), and Stop runs `taskkill /F`.
- After the scan, an ssh port on this computer that a machine also holds is dropped (it is that machine's port forwarded here), and ports whose process name contains an entry of `ignore` (Settings > Status bar > Ports, `data/dg-ports/settings.json`, case-insensitive) are dropped. Both are pure functions in `scan.js` (`dropMirrors`, `dropIgnored`).
- The `ports` block must be wide enough for the icon, the gap and a two-digit count (56 px).
- `exec` rejects when a program cannot start; that is how the `lsof` to `ss` fallback works.

## Done when

- `bun test dg-ports/tests` passes and `herdr-app check dg-ports/mods/dg-ports` prints "check passed".
- Starting a server in a space raises the count within the scan interval, and stopping it lowers it.
- The popup opens above the button, lists the port under its space, and Open and Stop work.
- Settings > Status bar > Ports off removes the count and stops the scan; on brings them back.
