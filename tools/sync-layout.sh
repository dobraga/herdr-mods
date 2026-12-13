#!/usr/bin/env bash
# Build dg-workbench-layout/ (the gallery layout) from dg-nav/mods/dg-nav/compose.js and setup/keys.json.
# Usage: tools/sync-layout.sh        (run it after changing compose.js or setup/keys.json)
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
out="$root/dg-workbench-layout"
mkdir -p "$out/layouts"
# the shipped layout is the builder default (the Workbench preset)
node --input-type=module -e 'const { pathToFileURL } = await import("node:url"); const m = await import(pathToFileURL(process.argv[1])); process.stdout.write(m.layoutText(m.PRESETS[process.argv[2]]));' "$root/dg-nav/mods/dg-nav/compose.js" workbench > "$out/layouts/dg-workbench-layout.json"
# the keys of the layout bind under its name
sed -e 's/"layout:main-folders"/"layout:dg-workbench-layout"/' "$root/setup/keys.json" > "$out/keys.json"
echo "dg-workbench-layout: layout and keys synced"
