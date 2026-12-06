# Plan: browser-use on the server drives the main PC's Chrome

Status: checks pass (V1, V2, V3, V4, V5, owns) on 2026-12-06; validated by checks only, NOT tested live.

## Goal

A browser-use agent on the server (scheduled or manual task, or a terminal) drives a Chrome on the main PC. Nobody has to approve "Allow remote debugging?" on the server. Nothing listens on the network.

## Approach

The main PC runs a dedicated Chrome with debugging on its own loopback port. It also keeps an ssh reverse tunnel to the server. On the server, browser-use is told to use that port, so it never touches the server's own Chrome.

```mermaid
flowchart LR
  A[agent on server] --> B[browser-use]
  B -->|127.0.0.1:9333| S[server sshd]
  S -->|ssh -R tunnel| P[main PC 127.0.0.1:9333]
  P --> C[dedicated Chrome, own profile]
```

- Tunnel: a Windows script started at logon. Not Herdr's own ssh link: hc has no port forwarding. Not a mod: mods only run commands that finish.
- Chrome: a separate profile on the main PC, logged in once. Not your everyday profile: Chrome asks "Allow" every session there (see Gate).
- Server side: one line in browser-use's own settings file, read by every agent and task. Not Claude's settings: dotfiles share them with other machines.
- Repo ships the script and a README section; setup stays documented steps.
- Main PC off: browser-use fails at once, clearly. No fallback to the server's Chrome.

## Steps

- T1 Windows script and README setup section

## Tests

- V1 Script prints a loopback-only tunnel and the dedicated-profile Chrome command
- V2 A custom port is used at both ends
- V3 Script refuses to run without a server name
- V4 Script never binds to all interfaces
- V5 README has the setup steps and keeps the existing remote section
- Manual: install on the main PC, log in once, run "avaliar passagens malta" from the server (spec Manual steps 1-7)

## Risks

- While the tunnel is up, any program on the server can drive that Chrome and its logins.
- Scheduled runs need the main PC on and logged in.
- The Windows parts are tested only by your manual steps.

## Open questions

- Gate: which Chrome on the main PC? (a) A separate profile where you log in once to the sites agents need: no prompts, works unattended (recommended). (b) Your everyday profile: Chrome asks "Allow remote debugging?" on the PC every session, so 8:00 runs fail when you are away.
- Port 9333 on both machines. Default: yes.
- Every browser-use on the server uses the main PC's Chrome, even when you sit at the server. Default: yes.
- Optional sshd setting (sudo) so a dead tunnel frees its port within 45 s; the tunnel recovers anyway. Default: yes.
- Use your existing ssh key from the PC, not a separate tunnel-only key. Default: existing key.
- If you close the dedicated Chrome, it reopens minimized within 15 s. Default: yes.
- Copy logins from your everyday profile into the new one. Default: no, log in once.

# Spec

Terms: main PC = the Windows computer running the Herdr app; server = the Linux remote it reaches with `hc machine` (this host); `browser-use` = the uv-installed CLI behind the `browser-use` skill (browser-use 1.0.9, browser-harness 0.1.13, `browser-use --version` 2026-12-06); browser-harness = its CDP daemon layer; CDP = Chrome DevTools Protocol (remote debugging); `BU_CDP_URL` = browser-harness env var naming an HTTP DevTools endpoint it resolves to a WebSocket via `/json/version`; harness .env = `~/.config/browser-harness/agent-workspace/.env`, read by browser-harness on import (`os.environ.setdefault`); dedicated Chrome = `chrome.exe --remote-debugging-port=<port> --user-data-dir=<own dir>`; Allow prompt = Chrome 144+ "Allow remote debugging?" dialog of the `chrome://inspect/#remote-debugging` toggle; reverse tunnel = `ssh -R 127.0.0.1:P:127.0.0.1:P` opened from the main PC; logon task = the Windows Task Scheduler task "Herdr main PC browser"; `main-pc-browser.ps1` = the new Windows PowerShell 5.1+ script; pwsh image = Docker image `mcr.microsoft.com/powershell:7.4-ubuntu-22.04` used to run the script's `-PrintOnly` mode on Linux; "avaliar passagens malta" = the server's daily prompt task (claude, cron `0 8 * * *`); `plan-orca-top5`, `plan-project-search`, `plan-machine-follow` = other open plans in `docs/tasks/`; `verify_plan.py` = the plan-tasks closing script; `hc` = Herdr's command line (`hc machine`, `hc exec`); Herdr app = the desktop app on the main PC; mod = a Herdr add-on under `<name>/mods/<name>` that runs inside the app; `BH_HOME` = browser-harness's home-directory env var, default `~/.config/browser-harness`; `install.sh dg-tasks` = the repo command that installs the Tasks mod and its scheduler.

## Scope

Repo `herdr-mods`, branch `main` (as requested; no worktree). Touched:

- Create `tools/main-pc-browser.ps1` (Target text below).
- `README.md:130-131`, behaviour change: no (docs): insert the "Browser of the main PC" subsection after the last bullet of `## Remote machines` (line 130) and before `## Repository layout` (line 132).
- `README.md:141`, behaviour change: no (docs): the `tools/` line of the layout block.

Not touched: any mod, `tools/tasks`, the browser-use skill in `~/.claude/skills/browser-use` (upstream copy, outside the repo), dotfiles. The server and main PC setup is run by the person from the README (Manual steps).

Prerequisites: HEAD `c27711d` (`git rev-parse --short HEAD`, 2026-12-06). `git status --short`: `README.md` clean, `tools/main-pc-browser.ps1` absent; the only change in the tree is `docs/tasks/plan-session-hibernate.spec.md`. Tools: `docker` 29.10.1 with access for this user (`docker ps` ok 2026-12-06); the pwsh image was pulled on 2026-12-06 by the planner's pre-check (if it is gone, the session runs `docker pull mcr.microsoft.com/powershell:7.4-ubuntu-22.04` before the baseline); `grep`. Open plans naming an owned path (`README.md`): `plan-orca-top5` (not started; its T13 edits the mods table, tour and credit line, not `## Remote machines`); `plan-project-search` (implemented; edits the mods table and tour line); `plan-machine-follow` (checks pass, not archived; its V3 pins `^## Remote machines`, `install.sh dg-tasks` and `herdr-mods/forge-helper` in README.md, all kept and re-asserted by V5 here).

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 Windows script and README setup section | low | mid | Create `tools/main-pc-browser.ps1`; Modify `README.md` | – | 1 | V1, V2, V3, V4, V5 |
| T2 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-browser-via-main-pc.md` | T1 | 2 | `python3 -I /home/dobraga/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-browser-via-main-pc.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

## Checks

```verify
V1: out=$(docker run --rm -v "$PWD/tools:/t:ro" mcr.microsoft.com/powershell:7.4-ubuntu-22.04 pwsh -NoProfile -NonInteractive -File /t/main-pc-browser.ps1 -Server srv -ProfileDir 'C:\p' -Chrome 'C:\c.exe' -PrintOnly) && grep -qF -- '-R 127.0.0.1:9333:127.0.0.1:9333 srv' <<<"$out" && grep -qF -- '"C:\c.exe" --remote-debugging-port=9333 --user-data-dir="C:\p"' <<<"$out" && grep -qF -- 'ExitOnForwardFailure=yes' <<<"$out" && grep -qF -- 'BatchMode=yes' <<<"$out"
V2: out=$(docker run --rm -v "$PWD/tools:/t:ro" mcr.microsoft.com/powershell:7.4-ubuntu-22.04 pwsh -NoProfile -NonInteractive -File /t/main-pc-browser.ps1 -Server srv -Port 9444 -ProfileDir 'C:\p' -PrintOnly) && grep -qF -- '-R 127.0.0.1:9444:127.0.0.1:9444 srv' <<<"$out" && grep -qF -- '--remote-debugging-port=9444' <<<"$out" && ! grep -qF 9333 <<<"$out"
V3: if out=$(docker run --rm -v "$PWD/tools:/t:ro" mcr.microsoft.com/powershell:7.4-ubuntu-22.04 pwsh -NoProfile -NonInteractive -File /t/main-pc-browser.ps1 -PrintOnly 2>&1); then exit 1; fi; grep -qiE 'mandatory.*Server' <<<"$out"
V4: test -f tools/main-pc-browser.ps1 && ! grep -nE '0\.0\.0\.0|remote-debugging-address|GatewayPorts' tools/main-pc-browser.ps1
V5: grep -qF '### Browser of the main PC for agents on a remote' README.md && grep -qF 'BU_CDP_URL=http://127.0.0.1:9333' README.md && grep -qF 'tools\main-pc-browser.ps1' README.md && grep -qF 'ClientAliveInterval 15' README.md && grep -qE '^## Remote machines' README.md && grep -qF 'install.sh dg-tasks' README.md && grep -qF 'herdr-mods/forge-helper' README.md && grep -qF 'preview tooling, main PC browser tunnel (not mods)' README.md && ! grep -qF 'preview tooling (not mods)' README.md && awk '/^## Remote machines/{a=NR} /^### Browser of the main PC for agents on a remote/{b=NR} /^## Repository layout/{c=NR} END{exit !(a&&b>a&&c>b)}' README.md
```

## Decisions

1. **The main PC opens the tunnel itself (`ssh -R`), started by a logon task.** hc has no forwarding (`hc --help`, `hc schema` grep, explorer-2, 2026-12-06), and the server has no route to the PC (`hc machine ls` on the server is empty; no `~/.ssh/config`). The Windows client already reaches the server over ssh, so the reverse direction needs no new listener on the PC. Both ends bind loopback: Chrome's debug server defaults to 127.0.0.1 (researcher, chrome-devtools-mcp troubleshooting), and the `-R` spec names `127.0.0.1` with sshd's GatewayPorts at its default `no` (no override in `/etc/ssh/sshd_config` or `sshd_config.d/`, grep 2026-12-06; man sshd_config: remote forwards bind loopback by default).
2. **Dedicated Chrome profile (`--user-data-dir`), port 9333 on both ends.** Chrome 136+ ignores `--remote-debugging-port` on the default data dir (developer.chrome.com/blog/remote-debugging-port). browser-harness itself says a dedicated non-default profile "avoids the M144 'Allow remote debugging' dialog" (`browser_harness/daemon.py:268-270`). The same port on both ends keeps the `webSocketDebuggerUrl` that Chrome builds from the Host header correct on the server [UNVERIFIED: Manual step 4 checks the `ws://127.0.0.1:9333/` prefix]. 9333 avoids 9222, the port other tools probe and a server-side Chrome might take; both are free on the server (`ss -ltn`, 2026-12-06). This depends on the Gate answer.
3. **`BU_CDP_URL=http://127.0.0.1:9333` goes in the harness .env on the server.** browser-harness loads `<BH_HOME>/agent-workspace/.env` at import with `setdefault` (`browser_harness/admin.py:108-126`, `paths.py:9-16,48-49`); BH_HOME defaults to `~/.config/browser-harness`, which exists on the server. Verified on 2026-12-06: with a scratch `BH_HOME` whose `.env` held `BU_CDP_URL=http://127.0.0.1:9`, `browser-use <<<'print(1)'` answered "BU_CDP_URL=http://127.0.0.1:9 refused the connection" and launched nothing. So the setting reaches every agent (claude, codex, pi) and every launcher (herdr-tasks unit, `systemd-run` manual runs, hc terminals) without changing them. With `BU_CDP_URL` set, browser-harness runs in `cdp` mode (`daemon.py:117`) and never opens `chrome://inspect` on the server.
4. **No fallback to the server's Chrome.** A refused port fails at once with a message (`browser_use/harness_cloud.py:162-185`); falling back would bring back the unanswered Allow prompt.
5. **The script loops instead of blocking on ssh.** Every 15 s it starts the dedicated Chrome (minimized) when no chrome.exe runs with the dedicated profile, and restarts ssh when it has exited. `ExitOnForwardFailure=yes` makes ssh exit when the server port is still held, and `ServerAliveInterval=15`/`ServerAliveCountMax=3` make it exit on a dead link, so the loop recovers from a dead link; a failed `Start-Process` is caught and retried 15 s later, and a missing Chrome path stops the script at once with a message. `BatchMode=yes` means it never waits on a password prompt in a hidden window.
6. **Optional sshd keepalive drop-in on the server** (`ClientAliveInterval 15`, `ClientAliveCountMax 3`). The default `ClientAliveInterval 0` (no override found, grep above) can keep a dead session's `127.0.0.1:9333` bound for hours after the PC sleeps, and the new tunnel would fail to bind until then [UNVERIFIED: Manual step 6].
7. **The repo ships the script and docs only; no mod, no tools/tasks change.** Mods have only run-to-completion `exec` (`dg-agents/mods/dg-agents/machine-io.js:72`, explorer-4: no spawn/detach API), and the `.env` makes a tasks env field unnecessary (`tools/tasks/src/runner.ts:50` passes the full env through anyway). The dropdown machine (`space-folders.machine`) does not matter: the agent runs on the server whichever machine the dropdown shows.

## Alternatives considered

- Herdr's own link carrying the tunnel (`hc machine add --via 'ssh -R 127.0.0.1:9333:127.0.0.1:9333 <server>'` on the PC): no extra process or login. Rejected for now: we can't check from here whether hc opens one ssh per machine or one per call (duplicate `-R` binds fail with stderr warnings), and the tunnel would live only while the Herdr app is open. It may be worth a later try.
- sshd on Windows plus `ssh -L` from the server as a systemd --user unit: needs the OpenSSH Server feature, an open port 22 on the PC, firewall rules and inbound reachability. That is more exposure for the same result.
- Chrome on `0.0.0.0` or a LAN/Tailscale address: CDP has no auth, and Chrome rejects HTTP requests whose Host is not an IP or localhost (chrome-debugging-protocol group thread). Rejected.
- The everyday profile through the `chrome://inspect` toggle: browser-harness gets HTTP 403 "permission-blocked" until someone clicks Allow on the PC (`daemon.py:276-278`), and the port is random (`DevToolsActivePort`). Unattended runs fail. Gate option (b).
- A dedicated Chrome on the server itself, as a systemd --user unit: works while the PC is off, but the logins live on the server and it is not what the person chose ("Chrome do PC principal via CDP"). It is the fallback if this plan is dropped.
- `BU_CDP_URL` in `~/.claude/settings.json` `env`: that file is a symlink into dotfiles (`ls -la`, 2026-12-06), so other machines would get it too, and only Claude reads it.
- A `browser-use` wrapper earlier in PATH: `~/.local/bin/browser-use` is a uv tool symlink that `uv tool upgrade` rewrites.
- A mod button that starts the tunnel from the PC: mods have no detached spawn (Decision 7).

## Non-goals

- A main PC on macOS or Linux (the same idea works with `ssh -R` and a launch agent; not written).
- browser-use on the main PC itself (unchanged).
- Changing the upstream `browser-use` skill text.
- A Herdr UI for the tunnel status.

## Risks

- No CDP auth: while the tunnel is up, any local process on the server (any user) can drive the dedicated Chrome and use its logins. Accepted because the server is the person's single-user laptop. Mitigation: log in there only to what agents need.
- Unattended runs need the PC on, logged in, and the logon task running.
- The Windows behaviour (Task Scheduler cmdlets, `Get-CimInstance`, Chrome start, ssh loop) can't run on Linux; checks cover only `-PrintOnly`, parsing and argument handling. Validated by checks only, NOT tested live, until the Manual steps pass.
- Closing the dedicated Chrome reopens it within 15 s; to stop it, run `-Uninstall`.

## Rollback

`git revert` the T1 commit. On the server, delete the `BU_CDP_URL` line from the harness .env and, if you added it, `/etc/ssh/sshd_config.d/50-herdr-tunnel.conf` (then `sudo systemctl reload ssh`). On the PC, run the script with `-Uninstall` and delete `%LOCALAPPDATA%\HerdrBrowser` if the profile is no longer wanted.

## Context

- `~/.claude/skills/browser-use/SKILL.md:64,74-80,166,174-178`: local flow attaches to the running Chrome and opens `chrome://inspect/#remote-debugging`; connection model is default daemon, `BU_NAME`, `BU_CDP_URL` or `BU_CDP_WS`; "`BU_CDP_URL` is an HTTP DevTools endpoint; the daemon resolves it to WebSocket".
- `~/.local/share/uv/tools/browser-use/lib/python3.12/site-packages/browser_harness/daemon.py:117,264-290`: `cdp` mode when `BU_CDP_URL` is set; resolves `/json/version` `webSocketDebuggerUrl` for 30 s; 403 means the Allow popup was not accepted; the comment recommends a dedicated non-default profile.
- `.../browser_harness/admin.py:108-126`, `.../browser_harness/paths.py:9-16,48-49`: harness .env loading and its location.
- `.../browser_use/harness_cloud.py:162-185`: a refused `BU_CDP_URL` fails at once with a message.
- `.../browser_use/browser/local.py:125-129`: with no display, the CLI itself tells you to set `BU_CDP_URL`.
- `~/.local/state/herdr/tasks/runs/tmwxmabcovw0-mxc317maoun.md:55-79` (explorer-3): the 2026-12-06 run was blocked; the morning run's Allow prompt was not approved.
- `~/.config/herdr-app/data/tasks/tasks.json:42-51`: "avaliar passagens malta", cron `0 8 * * *`, in the server's own store.
- `tools/tasks/src/cli.ts:95-99`, `tools/tasks/src/runner.ts:50`: manual runs go through `systemd-run --user` with the caller's env, and steps get the full env.
- `dg-agents/mods/dg-agents/machine-io.js:5,12,72`: chunked remote writes; `""` means this computer; local runs are plain `exec`.
- `README.md:123-131,141`: the Remote machines section and the layout line.
- Researcher (2026-12-06): Chrome 136 flag change; the Windows command line; the Allow prompt belongs to the toggle/autoConnect flow; the Host check applies to HTTP only and a tunnel to 127.0.0.1 passes it; GatewayPorts and ServerAlive/ExitOnForwardFailure semantics.
- Pre-check (planner, 2026-12-06): the script Target text, copied to a scratch `tools/` dir, passed V1-V4 in the pwsh image (`-PrintOnly` output: `chrome: "C:\c.exe" --remote-debugging-port=9333 --user-data-dir="C:\p" --no-first-run --no-default-browser-check` and `ssh: ssh -N -o BatchMode=yes -o ConnectTimeout=10 -o ExitOnForwardFailure=yes -o ServerAliveInterval=15 -o ServerAliveCountMax=3 -R 127.0.0.1:9333:127.0.0.1:9333 srv`; no `-Server` gives "missing mandatory parameters: Server").
- Explorer-1 (browser-use skill) gave no reply; the planner read the skill and the installed package directly (the lines above).
- Consultants: none asked; a strong planner consults nobody, and plan-review gives the second read.

## Task detail

### T1 Windows script and README setup section

1. Create `tools/main-pc-browser.ps1` with exactly the Target text below (CRLF or LF both fine; keep ASCII only).
2. In `README.md`, insert the README Target text after the blank line 131 that follows the "Fallback:" bullet (line 130), immediately before `## Repository layout` (line 132), with one blank line on each side.
3. In `README.md:141`, replace `tools/             Tasks scheduler, fork checks, preview tooling (not mods)` with `tools/             Tasks scheduler, fork checks, preview tooling, main PC browser tunnel (not mods)`.
4. Run V1-V5 from the repo root. If V1-V3 fail on PowerShell syntax, fix the script so it keeps every behaviour of the Target text, and report each change.

Target text, `tools/main-pc-browser.ps1`:

```powershell
<#
Herdr main PC browser: lets agents on a Herdr remote (reached over ssh) drive a Chrome on this Windows PC.
It keeps a dedicated Chrome (its own profile: log in there once) listening on 127.0.0.1:<Port> and an
ssh reverse tunnel so the remote's 127.0.0.1:<Port> reaches it. Nothing listens on the network.
On the remote, browser-use reads BU_CDP_URL=http://127.0.0.1:<Port> from
~/.config/browser-harness/agent-workspace/.env (herdr-mods README, "Remote machines").

  powershell -ExecutionPolicy Bypass -File main-pc-browser.ps1 -Server <remote> -Install
  powershell -ExecutionPolicy Bypass -File main-pc-browser.ps1 -Server <remote> -Uninstall
  powershell -ExecutionPolicy Bypass -File main-pc-browser.ps1 -Server <remote> -PrintOnly
#>
param(
    [Parameter(Mandatory = $true)][string]$Server,
    [int]$Port = 9333,
    [string]$ProfileDir = "$env:LOCALAPPDATA\HerdrBrowser",
    [string]$Chrome = "${env:ProgramFiles}\Google\Chrome\Application\chrome.exe",
    [switch]$Install,
    [switch]$Uninstall,
    [switch]$PrintOnly
)
$ErrorActionPreference = 'Stop'
$TaskName = 'Herdr main PC browser'
$Forward = "127.0.0.1:${Port}:127.0.0.1:$Port"
$ChromeArgs = @("--remote-debugging-port=$Port", "--user-data-dir=`"$ProfileDir`"", '--no-first-run', '--no-default-browser-check')
$SshArgs = @('-N', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10', '-o', 'ExitOnForwardFailure=yes',
    '-o', 'ServerAliveInterval=15', '-o', 'ServerAliveCountMax=3', '-R', $Forward, $Server)

if ($PrintOnly) {
    "chrome: `"$Chrome`" $($ChromeArgs -join ' ')"
    "ssh: ssh $($SshArgs -join ' ')"
    exit 0
}
if ($Uninstall) {
    Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
    Get-CimInstance Win32_Process -Filter "Name='ssh.exe'" |
        Where-Object { $_.CommandLine -like "*$Forward*" } |
        ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
    "Removed '$TaskName'. The dedicated Chrome stays open until you close it."
    exit 0
}
if ($Install) {
    $run = "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Server `"$Server`" -Port $Port -ProfileDir `"$ProfileDir`" -Chrome `"$Chrome`""
    $action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument $run
    $trigger = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
    $settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1)
    Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings -Force | Out-Null
    Start-ScheduledTask -TaskName $TaskName
    "Installed '$TaskName' (runs at logon). Log in once, in the Chrome window it opens, to the sites agents need."
    exit 0
}

function Test-ChromeRunning {
    [bool](Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" |
        Where-Object { $_.CommandLine -like "*$ProfileDir*" })
}
if (-not (Test-Path -LiteralPath $Chrome)) { throw "Chrome not found at $Chrome; pass -Chrome <path to chrome.exe>." }
$ssh = $null
while ($true) {
    try {
        if (-not (Test-ChromeRunning)) {
            Start-Process -FilePath $Chrome -ArgumentList $ChromeArgs -WindowStyle Minimized
        }
        if (-not $ssh -or $ssh.HasExited) {
            $ssh = Start-Process -FilePath 'ssh' -ArgumentList $SshArgs -WindowStyle Hidden -PassThru
        }
    } catch { }
    Start-Sleep -Seconds 15
}
```

Target text, README subsection (insert verbatim; the inner fences are part of the text):

````markdown
### Browser of the main PC for agents on a remote

The `browser-use` skill on a remote can drive a Chrome on the main PC (the computer running the Herdr app) instead of the remote's own Chrome, which stops at "Allow remote debugging?" when nobody is there to click. `tools\main-pc-browser.ps1` (Windows) keeps a dedicated Chrome listening on the PC's `127.0.0.1:9333` and an ssh reverse tunnel, so the remote's `127.0.0.1:9333` reaches it. Neither end listens on the network.

1. On the remote, point browser-use at it. Every agent and task there reads this file:
   ```sh
   f=~/.config/browser-harness/agent-workspace/.env; grep -qxF 'BU_CDP_URL=http://127.0.0.1:9333' "$f" 2>/dev/null || printf '\nBU_CDP_URL=http://127.0.0.1:9333\n' >> "$f"
   ```
2. Optional, on the remote: have sshd drop dead tunnels within 45 s. Without it the tunnel still comes back by itself, but only after the old session times out, which can take hours after the PC sleeps (sudo; it applies to every ssh session there):
   ```sh
   printf 'ClientAliveInterval 15\nClientAliveCountMax 3\n' | sudo tee /etc/ssh/sshd_config.d/50-herdr-tunnel.conf && sudo systemctl reload ssh
   ```
3. On the main PC, copy `tools\main-pc-browser.ps1` to a folder it can stay in. Check that `ssh <remote> true` works without a password, where `<remote>` is the ssh target Herdr uses for the remote. The key must have no passphrase, or be loaded in the Windows `ssh-agent` service, because the logon task has no terminal to ask. If Chrome is not in `Program Files`, add `-Chrome <path to chrome.exe>` to the command below. Then run this in PowerShell:
   ```powershell
   powershell -ExecutionPolicy Bypass -File main-pc-browser.ps1 -Server <remote> -Install
   ```
   It registers and starts the logon task "Herdr main PC browser". A Chrome window opens with an empty profile: log in there once to the sites agents need. `-Uninstall` removes the task and the tunnel.
4. Check from the remote: `curl -s http://127.0.0.1:9333/json/version` prints the Chrome version and a `ws://127.0.0.1:9333/...` URL.

While the main PC is off or asleep, browser-use on the remote fails at once with "BU_CDP_URL=http://127.0.0.1:9333 refused the connection". While the tunnel is up, any program on the remote can drive that Chrome, so log in there only to what agents need.
````

## Tests

- T1: V1 is the happy path (default port: loopback on both ends of the `-R`, the dedicated `--user-data-dir`, `ExitOnForwardFailure`, `BatchMode`). V2 is the edge case for a custom port (9444 at both ends, no 9333 left). V3 is the edge case for a missing `-Server` (non-zero exit, the error names the parameter). V4 is the static safety check (no `0.0.0.0`, `--remote-debugging-address` or `GatewayPorts`). V5 checks the README subsection, the layout line, and the `plan-machine-follow` V3 pins. Running the script in the pwsh image also parses the whole file. The Windows-only paths (`-Install`, `-Uninstall`, the loop) are covered by the Manual steps only.

## Manual steps

Validated by checks only, NOT tested live, until these pass:

1. Server: add the harness .env line (README step 1) and, optionally, the sshd drop-in (step 2). If you add the drop-in, `sudo sshd -T | grep -i clientalive` shows `clientaliveinterval 15`.
2. Main PC: in PowerShell, `ssh <remote> true` returns without a prompt. Run the README step 3 install, then confirm the "Herdr main PC browser" task in Task Scheduler is Running and a Chrome window with an empty profile opened. Running does not prove the tunnel works: step 4 does.
3. Main PC: `Get-NetTCPConnection -LocalPort 9333 -State Listen` shows only `127.0.0.1`. Log in to the sites the malta task uses in that window.
4. Server: `ss -ltn | grep 9333` shows only `127.0.0.1:9333`. `curl -s http://127.0.0.1:9333/json/version` shows a `webSocketDebuggerUrl` that starts with `ws://127.0.0.1:9333/`.
5. Server: in a plain terminal, `browser-use <<<'print(page_info())'` works and reports the URL and title of a tab you opened beforehand in the main PC's dedicated Chrome. No "Allow remote debugging?" dialog appears on either machine.
6. Put the main PC to sleep for 2+ minutes and wake it. Within about a minute the tunnel is back (step 4 passes again). If it is not back after 3 minutes, `ss -ltnp | grep 9333` on the server shows an old sshd session still holding the port: install the optional sshd drop-in (README step 2) and repeat. While the PC sleeps, step 5 on the server fails at once with "refused the connection".
7. Tasks panel on the server: run "avaliar passagens malta" manually. The run finishes without the `browser-use` block seen in the 2026-12-06 run log, and the next 8:00 run succeeds while the PC is on.

## Todo

- [x] T1 Windows script and README setup section (V1, V2, V3, V4, V5)
- [ ] Manual steps 1-7 pass (live)
- [ ] T2 Verify and close

## As built at close

Planner: strong/high, 129110 tokens, explorers 5, follow-ups 0, consult 0, plan-review 0/9/5 (round 2: 0/1/1, fixed without a third round).

T1: no deviation from the Target text; the worker removed a stray code-fence line it had copied into the script, then V1-V5 passed. Windows paths (`-Install`, `-Uninstall`, the loop) not exercised.

## Baseline
```text
a8ef1e6b10a3e522651273e615584246e0f65503
 M docs/tasks/plan-session-hibernate.spec.md
?? docs/tasks/plan-browser-via-main-pc.md
```
