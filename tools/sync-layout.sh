#!/usr/bin/env bash
# Build dg-workbench-layout/ (the gallery layout) from setup/.
# Usage: tools/sync-layout.sh        (run it after changing setup/)
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
out="$root/dg-workbench-layout"
mkdir -p "$out/layouts"
cp "$root/setup/main-folders.json" "$out/layouts/dg-workbench-layout.json"
cp "$root/setup/main-folders-rail.json" "$out/layouts/dg-workbench-layout-rail.json"
cp "$root/setup/main-folders-chat.json" "$out/layouts/dg-workbench-layout-chat.json"
# the keys of the layout bind under its name
sed -e 's/"layout:main-folders"/"layout:dg-workbench-layout"/' -e 's/"layout:main-folders-rail"/"layout:dg-workbench-layout-rail"/' -e 's/"layout:main-folders-chat"/"layout:dg-workbench-layout-chat"/' "$root/setup/keys.json" > "$out/keys.json"
echo "dg-workbench-layout: layout and keys synced"
