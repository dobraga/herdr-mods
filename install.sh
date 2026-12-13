#!/usr/bin/env bash
# Install herdr-mods into Herdr: link the mods, and the herdr-tasks scheduler the Tasks panel needs.
#
#   ./install.sh                 every mod + herdr-tasks (when bun is installed)
#   ./install.sh dg-tasks dg-inbox   only these mods (herdr-tasks is installed when `dg-tasks` is among them)
#   ./install.sh --no-tasks      every mod, without the scheduler
#   ./install.sh --setup         also copy our layout (dg-workbench-layout; place its parts in Settings > Style > Layout) and link its keys, the setup the mods are built for
#   ./install.sh --check         report mods not linked and dead links; changes nothing
#   ./install.sh --uninstall     remove the links (and the herdr-tasks login service)
#
# Mods are symlinked, so `git pull` here updates them. HERDR_APP_HOME picks another Herdr home for the mods (the scheduler store stays in ~/.config/herdr-app/data/tasks unless HERDR_TASKS_DATA is set).
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
home="${HERDR_APP_HOME:-$HOME/.config/herdr-app}"
tasks_dir="$root/tools/tasks"

main() {
  local want_tasks=1 want_setup=0 uninstall=0 check=0 names=()
  for arg in "$@"; do
    case "$arg" in
      --no-tasks) want_tasks=0 ;;
      --setup) want_setup=1 ;;
      --uninstall) uninstall=1 ;;
      --check) check=1 ;;
      -h | --help) sed -n '2,11p' "$0"; return 0 ;;
      *) names+=("$arg") ;;
    esac
  done
  if [ "$check" -eq 1 ]; then check_links; return; fi
  local named=${#names[@]}
  if [ "${#names[@]}" -eq 0 ]; then while IFS= read -r n; do names+=("$n"); done < <(list_mods); fi # (mapfile needs bash 4; macOS has 3.2)
  if [ "$uninstall" -eq 1 ]; then uninstall_all "$named" "${names[@]}"; return 0; fi

  # Check every name first: an unknown one must not leave the others half installed.
  for name in "${names[@]}"; do
    [ -f "$root/$name/mods/$name/mod.json" ] || { echo "no such mod: $name" >&2; exit 1; }
  done
  for name in "${names[@]}"; do link_mod "$name"; done
  if [ "$want_tasks" -eq 1 ] && printf '%s\n' "${names[@]}" | grep -qx dg-tasks; then install_tasks; fi
  if [ "$want_tasks" -eq 1 ]; then for name in "${names[@]}"; do own_tasks "$name" add; done; fi
  if [ "$want_setup" -eq 1 ]; then install_setup; fi
  echo "Done. Restart Herdr if it does not pick the mods up."
}

# Gallery layout: <name>/mods/<name>/ (+ RECIPE.md, preview.png) per mod
list_mods() {
  for dir in "$root"/*/mods/*/; do
    [ -f "${dir}mod.json" ] && basename "$dir"
  done | sort -u
}

# Report repo mods with no entry in the app home, and links into this checkout whose target is gone. Changes nothing.
check_links() {
  local name p target missing="" dead="" problems=0
  while IFS= read -r name; do
    if [ ! -e "$home/mods/$name" ] && [ ! -L "$home/mods/$name" ]; then
      echo "  missing $name"
      missing="$missing $name"
      problems=1
    fi
  done < <(list_mods)
  for p in "$home"/mods/*; do
    [ -L "$p" ] || continue # no mods folder yet: the glob stays literal and is skipped here
    target="$(readlink "$p")"
    if ours "$p"; then
      if [ ! -e "$p" ]; then
        echo "  dead $(basename "$p") -> $target"
        dead="$dead $p"
        problems=1
      fi
    else
      echo "  other $(basename "$p") -> $target"
    fi
  done
  if [ "$problems" -eq 0 ]; then echo "All mods linked."; return 0; fi
  local fix=""
  if [ -n "$missing" ]; then fix="./install.sh$missing"; fi
  if [ -n "$dead" ]; then fix="${fix:+$fix; }remove dead links: rm$dead"; fi
  echo "Fix: $fix"
  return 1
}

link_mod() {
  local name="$1" src="$root/$1/mods/$1" dst="$home/mods/$1"
  [ -f "$src/mod.json" ] || { echo "no such mod: $name" >&2; return 1; }
  mkdir -p "$home/mods"
  if [ -e "$dst" ] && [ ! -L "$dst" ]; then
    local backup="$home/.backups/mods/$name.$(date +%Y%m%d%H%M%S)"
    mkdir -p "$(dirname "$backup")"
    mv "$dst" "$backup"
    echo "  backed up existing $dst -> $backup"
  fi
  ln -sfn "$src" "$dst"
  echo "  linked $name"
}

# Our layout and keys. The layout is a copy (the dg-settings Layout group rewrites it, so a link into the repo
# would edit the repo): copied when absent or when it is our old link, never over a real file of yours.
# Keys are linked only when you have none, otherwise merge dg-workbench-layout/keys.json by hand.
install_setup() {
  mkdir -p "$home/layouts"
  local layout="$home/layouts/dg-workbench-layout.json"
  if ours "$layout"; then rm "$layout"; fi
  if [ ! -e "$layout" ]; then
    cp "$root/dg-workbench-layout/layouts/dg-workbench-layout.json" "$layout"
    echo "  copied layout dg-workbench-layout.json (place the parts of the window in dg-settings: Style > Layout)"
  else
    echo "  kept your layout dg-workbench-layout.json"
  fi
  # the default look (compact, plain headers, card frame, chrome surface), only when you have none
  local style="$home/data/style/settings.json"
  if [ ! -e "$style" ]; then
    mkdir -p "$(dirname "$style")"
    printf '{\n  "corners": "soft",\n  "density": "compact",\n  "header": "plain",\n  "frame": "card",\n  "surface": "chrome"\n}\n' > "$style"
    echo "  wrote the default look to data/style/settings.json"
  fi
  # the old layouts (-rail, -chat, -panel): drop our link; a real file is backed up unless shared.json uses it
  local lname old active
  active="$(grep -o '"layout": *"[^"]*"' "$home/shared.json" 2> /dev/null | sed 's/.*: *"\(.*\)"/\1/' || true)"
  for lname in dg-workbench-layout-rail dg-workbench-layout-chat dg-workbench-layout-panel; do
    old="$home/layouts/$lname.json"
    if ours "$old"; then
      rm "$old" && echo "  removed old link $lname.json"
    elif [ -e "$old" ]; then
      if [ "$active" = "$lname" ]; then
        echo "  $lname.json is your active layout: open Herdr once; it moves you to dg-workbench-layout, then run --setup again"
      else
        local backup="$home/.backups/layouts/$lname.json.$(date +%Y%m%d%H%M%S)"
        mkdir -p "$(dirname "$backup")"
        mv "$old" "$backup"
        echo "  backed up old layout $old -> $backup"
      fi
    fi
  done
  if [ ! -e "$home/keys.json" ] && [ ! -L "$home/keys.json" ]; then
    ln -s "$root/dg-workbench-layout/keys.json" "$home/keys.json"
    echo "  linked keys.json"
  else
    echo "  keys.json already exists: merge $root/dg-workbench-layout/keys.json by hand"
  fi
}

# The scheduler behind the Tasks panel: bun + a login service (systemd user unit / launchd agent).
install_tasks() {
  if ! command -v bun > /dev/null 2>&1; then
    echo "  herdr-tasks: bun not found. Install bun (https://bun.sh), then run ./install.sh dg-tasks again." >&2
    return 0
  fi
  mkdir -p "$HOME/.local/bin" "$HOME/.local/state/herdr/tasks"
  if [ -e "$HOME/.local/bin/herdr-tasks" ] && [ ! -L "$HOME/.local/bin/herdr-tasks" ]; then mv "$HOME/.local/bin/herdr-tasks" "$HOME/.local/bin/herdr-tasks.bak.$(date +%Y%m%d%H%M%S)" && echo "  kept your existing herdr-tasks as herdr-tasks.bak.*"; fi
  ln -sf "$tasks_dir/bin/herdr-tasks" "$HOME/.local/bin/herdr-tasks"
  HERDR_TASKS_BIN="$tasks_dir/bin/herdr-tasks" "$tasks_dir/bin/herdr-tasks" service install \
    || echo "  herdr-tasks: service install failed; start it by hand with: herdr-tasks daemon" >&2
  case ":$PATH:" in *":$HOME/.local/bin:"*) ;; *) echo "  add ~/.local/bin to PATH so the Tasks panel finds herdr-tasks" ;; esac
}

own_tasks() {
  local name="$1" mode="$2" file="$root/$1/mods/$1/tasks.json" bin="$tasks_dir/bin/herdr-tasks"
  [ -f "$file" ] || return 0
  if ! command -v bun > /dev/null 2>&1 || [ ! -x "$bin" ]; then
    echo "  $name: bun or herdr-tasks missing; its tasks were not synced (run ./install.sh $name again)" >&2
    return 0
  fi
  if [ "$mode" = add ]; then "$bin" own "$name" "$file"; else "$bin" own "$name" --remove; fi \
    || echo "  $name: herdr-tasks own failed" >&2
}

# True when the symlink $1 points into this checkout: another clone's links are not ours to remove.
ours() { [ -L "$1" ] && case "$(readlink "$1")" in "$root"/*) return 0 ;; esac; return 1; }

uninstall_all() {
  local named="$1"; shift
  local removed_tasks=0
  for name in "$@"; do
    if ours "$home/mods/$name"; then
      rm "$home/mods/$name" && echo "  unlinked $name"
      own_tasks "$name" remove
      [ "$name" = dg-tasks ] && removed_tasks=1
    elif [ -L "$home/mods/$name" ]; then
      echo "  kept $name: it links to another checkout ($(readlink "$home/mods/$name"))"
    fi
  done
  # The layouts go only on a full uninstall: naming some mods must not pull the layout from under the others.
  for lname in dg-workbench-layout dg-workbench-layout-rail dg-workbench-layout-chat dg-workbench-layout-panel; do
    [ "$named" -eq 0 ] || break
    if ours "$home/layouts/$lname.json"; then
      rm "$home/layouts/$lname.json" && echo "  unlinked layout $lname"
    fi
  done
  # keys.json is ours only while it still points into this repo; a full uninstall drops that link.
  if [ "$named" -eq 0 ] && [ -L "$home/keys.json" ]; then
    case "$(readlink "$home/keys.json")" in
      "$root/dg-workbench-layout/"*) rm "$home/keys.json" && echo "  unlinked keys.json" ;;
    esac
  fi
  # The scheduler goes only when the tasks mod does
  if [ "$removed_tasks" -eq 1 ] && [ -x "$tasks_dir/bin/herdr-tasks" ] && command -v bun > /dev/null 2>&1; then
    "$tasks_dir/bin/herdr-tasks" service uninstall || true
    if ours "$HOME/.local/bin/herdr-tasks"; then rm "$HOME/.local/bin/herdr-tasks"; fi
  fi
}

main "$@"
