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
