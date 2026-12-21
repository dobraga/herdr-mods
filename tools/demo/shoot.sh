#!/usr/bin/env bash
# Take full-window shots of the mods listed in `all` below from the demo window (run.sh + populate.sh): put the window in the mod's state, shoot.
# Usage: tools/demo/shoot.sh [mod...]   (default: all). Shots go to $OUT; tools/slides/render.py turns them into the preview slides.
# CROP=1 also runs tools/crop.py on each shot, which overwrites <mod>/preview.png with a bare crop (off by default).
set -euo pipefail
repo="$(cd "$(dirname "$0")/../.." && pwd)"
FH="${FH:-/dev/shm/fh}"
OUT="${OUT:-$FH/shots}"
export HC_SESSION=demo HERDR_APP_HOME="$FH/.config/herdr-app"
mkdir -p "$OUT"

act() { herdr-app 'do' "$@" > /dev/null; }
# With ZOOM=2.0 the UI must stay that big for every shot (Herdr can fall back to your own zoom between shots)
ensure_zoom() {
  [ -n "${ZOOM:-}" ] || return 0
  for _ in $(seq 1 30); do
    herdr-app status | python3 -I -c "import json,sys; sys.exit(0 if json.load(sys.stdin)['zoom'] >= $ZOOM - 0.05 else 1)" && return 0
    act app.zoom_in; sleep 0.3
  done
}
view() { act dg-nav.view:"$1"; sleep 2; }
# dg-session-restore reads its snapshot only when its block is created, and floating blocks have no layout.hide:
# switching to the other layout (demo-alt) and back makes it anew. Each switch also closes the focused tab, so two
# throwaway shell tabs take the focus first and the demo tabs stay.
reload_restore() {
  act tab.new --name restart --folder "$FH/acme-api"; act tab.new --name restart --folder "$FH/acme-api"; sleep 1
  act layout.switch --name demo-alt; sleep 2; act layout.switch --name dg-workbench-layout; sleep 2
}
# true once the session-restore block draws something (it is 0x0 while no session is lost)
restore_shown() {
  herdr-app status | python3 -I -c "import json,sys; sys.exit(0 if json.load(sys.stdin)['floats']['session-restore']['bounds'][2] > 0 else 1)"
}
snap() {
  herdr-app shot "$OUT/$1.png" > /dev/null
  [ -z "${CROP:-}" ] || uv run "$repo/tools/crop.py" "$1" "$OUT/$1.png" --dest "$repo" > /dev/null
  echo "ok $1"
}

# dg-desktop-toast goes last: its toast stays on screen and would cover the next shots
all=(dg-files dg-changes dg-prs dg-skills dg-tasks dg-inbox dg-tabs dg-spaces dg-agents
  dg-workspace-chrome dg-status-bar dg-file-view dg-file-picker dg-new-tab dg-settings dg-new-menu
  dg-nav dg-dashboard dg-usage dg-workbench-layout dg-session-restore dg-desktop-toast)
mods=("${@:-${all[@]}}")

for mod in "${mods[@]}"; do
  ensure_zoom
  # a known state for every shot: the first space shown
  case "$mod" in dg-desktop-toast) ;; *) act space.select --index 1 ;; esac
  case "$mod" in
    dg-desktop-toast)
      act space.new --name api-gateway --folder "$FH/web-app" --argv '["codex","blocked"]'; sleep 1; snap "$mod"
      act space.select --index 1 ;;
    dg-changes | dg-prs | dg-skills | dg-tasks | dg-inbox)
      view "${mod#dg-}"; [ "$mod" = dg-inbox ] && sleep "${INBOX_WAIT:-45}"  # PR alerts need a second sync
      snap "$mod" ;;
    dg-files)  # the Files tab lives in the Changes view; click its chip by hand for the Files shot
      view changes; snap "$mod" ;;
    dg-tabs | dg-spaces | dg-agents | dg-workspace-chrome | dg-status-bar | dg-nav)
      view terminals; snap "$mod" ;;
    dg-dashboard)
      view dashboard; sleep 3; snap "$mod" ;;
    dg-usage)  # the page scans the seeded Claude logs when it opens
      view usage; sleep "${USAGE_WAIT:-8}"; snap "$mod" ;;
    dg-session-restore)  # invented restart: a snapshot names the idle shells, the block reloads and reads it
      view terminals
      hc ls --all --json | python3 -I "$repo/tools/demo/seed.py" "$FH" --restore
      reload_restore
      for _ in $(seq 1 30); do restore_shown && break; sleep 2; done
      restore_shown || { echo "dg-session-restore: no card after 60 s" >&2; exit 1; }
      snap "$mod"
      rm -f "$HERDR_APP_HOME/data/dg-session-restore/snapshot.json"; reload_restore
      act space.select --index 1; sleep "${RESTORE_SETTLE:-30}" ;;  # the switch can raise "tab.close failed" toasts: let them expire
    dg-file-view)
      act tab.new --name README.md --mod dg-file-view --props \
        "{\"slotId\":\"demo-$(date +%s)\",\"kind\":\"file\",\"path\":\"README.md\",\"root\":\"$FH/acme-api\",\"name\":\"README.md\",\"preview\":false,\"updatedAt\":$(python3 -c "import time; print(int(time.time() * 1000))")}"
      sleep 2; snap "$mod"; act tab.close ;;
    dg-file-picker | dg-new-tab | dg-settings)
      act mod.open --name "$mod"
      sleep 2; snap "$mod"; act overlay.close ;;
    dg-workbench-layout)  # the whole layout, with the Inbox view open
      view inbox; sleep "${INBOX_WAIT:-45}"; snap "$mod" ;;
    dg-new-menu)  # opened by the tab bar's + as a popup; as a pane it shows the same menu
      act pane.split --direction right --mod dg-new-menu; sleep 2; snap "$mod"; act pane.close ;;
    *) echo "unknown mod $mod" >&2; exit 1 ;;
  esac
done
