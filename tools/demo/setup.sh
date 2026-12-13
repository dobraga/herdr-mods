#!/usr/bin/env bash
# Build a throwaway "fake home" with mock data, to take Herdr mod previews without showing real data.
#   tools/demo/setup.sh            -> /dev/shm/fh   (short path: control sockets have a length limit; no username in any path)
#   tools/demo/run.sh              -> launch Herdr against it, in its own herdr-core session
set -euo pipefail
repo="$(cd "$(dirname "$0")/../.." && pwd)"
FH="${1:-/dev/shm/fh}"
real_home="$HOME"
while [ "$FH" != "/" ] && [ "${FH%/}" != "$FH" ]; do FH="${FH%/}"; done # "/tmp/" and "/tmp//" are "/tmp"
case "$FH" in
  *..*) echo "refusing to rm -rf $FH: no .. in the path" >&2; exit 1 ;;
  /dev/shm/?*|/tmp/?*) ;; # a folder under them, never /tmp or /dev/shm itself
  *) echo "refusing to rm -rf $FH: the fake home must be a folder under /dev/shm or /tmp" >&2; exit 1 ;;
esac
rm -rf "$FH"
mkdir -p "$FH/.config/herdr-app/layouts" "$FH/.config/herdr-app/mods" "$FH/.local/bin" "$FH/.local/share"

# Herdr config: our shared setup (setup/), your settings.json, and the mods (a copy, so the demo can stub network helpers)
cp "$repo/setup/keys.json" "$FH/.config/herdr-app/"
cp "$real_home/src/dotfiles/herdr-app/settings.json" "$FH/.config/herdr-app/"
# ZOOM=2.0 ./setup.sh: a bigger UI, for crisp shots of a small panel on a slide (default: your own zoom)
[ -n "${ZOOM:-}" ] && { sed -i.bak "s/\"zoom\": *[0-9.]*/\"zoom\": $ZOOM/" "$FH/.config/herdr-app/settings.json" && rm -f "$FH/.config/herdr-app/settings.json.bak"; }
# the layout comes from the builder: today's demo shape is the Rail preset, demo-alt (Workbench) is what reload_restore switches to
for pair in dg-workbench-layout:rail demo-alt:workbench; do
  node --input-type=module -e 'const { pathToFileURL } = await import("node:url"); const m = await import(pathToFileURL(process.argv[1])); process.stdout.write(m.layoutText(m.PRESETS[process.argv[2]]));' "$repo/dg-nav/mods/dg-nav/compose.js" "${pair#*:}" > "$FH/.config/herdr-app/layouts/${pair%%:*}.json"
done
cp -r "$repo"/*/mods/* "$FH/.config/herdr-app/mods/"
ln -s "$real_home/.local/share/fonts" "$FH/.local/share/fonts" 2>/dev/null || true

# Shell: neutral prompt, fake agent CLIs first on PATH
cat > "$FH/.zshenv" <<ZSH
export PATH="\$HOME/.local/bin:$real_home/.local/bin:/usr/local/bin:/usr/bin:/bin"
ZSH
echo "PROMPT='%F{blue}%~%f ❯ '" > "$FH/.zshrc"
# Fake agent CLIs: report a status through OSC 7501 (usage: claude working | codex blocked | pi idle | claude done)
# `claude blocked ask` also shows a question dialog, which the Inbox turns into an ask card.
for a in claude codex pi; do
  cat > "$FH/.local/bin/$a" <<'AGENT'
#!/bin/sh
app=$(basename "$0"); state=${1:-idle}
[ "$app" = claude ] && app=claude-code
if [ "${2:-}" = ask ]; then
  i=0; while [ $i -lt 45 ]; do echo; i=$((i + 1)); done
  cat <<'DIALOG'
───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
 ☐ Release notes

│ Which format should the release notes use?

  1. Keep a Changelog (Recommended)
     Group entries under Added, Changed and Fixed.
  2. Plain list
     One bullet per merged PR.
  3. Skip for now
     Do not write release notes yet.
❯ 4. Type something.
───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
  5. Chat about this

Enter to select · ↑/↓ to navigate · Esc to cancel
DIALOG
elif [ "$app" = claude-code ]; then  # a short exchange in Claude Code's shape, so the Dashboard thread shows text
  cat <<'ANSWER'
❯ Add a bye() endpoint next to greet() in acme-api

● Added bye(name) to src/greet.js and src/app.py, next to greet().
  The tests in tests/greet.test.js pass; the README has a new Deploy section.
  Next: route /bye/:name in src/index.js?
ANSWER
else
  printf 'demo %s agent (%s)\n' "$app" "$state"
fi
while true; do printf '\033]7501;state=%s:app=%s\033\\' "$state" "$app"; sleep 0.5; done
AGENT
  chmod +x "$FH/.local/bin/$a"
done

# Demo projects: a real git repo each, fake content, uncommitted changes in acme-api
git_demo() { git -c user.email=demo@example.com -c user.name=Demo "$@"; }
for p in acme-api web-app docs-site; do mkdir -p "$FH/$p"; git -C "$FH/$p" init -q -b main; done
cd "$FH/acme-api"
mkdir -p src docs tests assets .claude/skills/release-notes .claude/skills/db-migrate
cat > README.md <<'R'
# Acme API

A small demo service used for Herdr mod previews.

## Run

```sh
npm run dev
```

| Route | Purpose |
|---|---|
| `/health` | liveness check |
| `/greet/:name` | returns a greeting |
R
echo '{"name":"acme-api","version":"0.1.0","scripts":{"dev":"node src/index.js","test":"node --test","lint":"eslint src","build":"tsc"}}' > package.json
printf 'build:\n\techo building\ntest:\n\tnode --test\n' > Makefile
printf 'import { greet } from "./greet.js";\nconsole.log(greet("world"));\n' > src/index.js
printf 'export function greet(name) {\n  return `hello ${name}`;\n}\n' > src/greet.js
printf 'def greet(name: str) -> str:\n    return f"hello {name}"\n' > src/app.py
printf 'import test from "node:test";\nimport assert from "node:assert";\nimport { greet } from "../src/greet.js";\ntest("greet", () => assert.equal(greet("a"), "hello a"));\n' > tests/greet.test.js
printf '# Notes\n\n- first\n- second\n' > docs/notes.md
printf '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><circle cx="32" cy="32" r="28" fill="#4f8cff"/></svg>\n' > assets/logo.svg
printf -- '---\nname: release-notes\ndescription: Draft release notes from merged PRs\n---\nDraft notes.\n' > .claude/skills/release-notes/SKILL.md
printf -- '---\nname: db-migrate\ndescription: Create and check a database migration\n---\nMigrate.\n' > .claude/skills/db-migrate/SKILL.md
echo '{"mcpServers":{"postgres":{"command":"npx","args":["-y","pg-mcp"]},"github":{"command":"gh-mcp","args":[]}}}' > .mcp.json
git add -A
git_demo commit -qm "init acme-api"
git checkout -q -b feat/greeting
git remote add origin https://github.com/acme/acme-api.git
printf 'export function bye(name) {\n  return `bye ${name}`;\n}\n' >> src/greet.js
printf '\n## Deploy\n\nPush to main.\n' >> README.md
git add README.md
printf 'def bye(name: str) -> str:\n    return f"bye {name}"\n' >> src/app.py
printf '# Changelog\n\n- add bye()\n' > docs/CHANGELOG.md
for p in web-app docs-site; do
  cd "$FH/$p"
  echo "# $p" > README.md
  git add -A
  git_demo commit -qm init
  git remote add origin "https://github.com/acme/$p.git"
done

# No "Updated to..." toast and no "What's new" dialog in shots: this version ran, every note up to it was shown
herdr-app --version | python3 -I -c '
import json, sys
v = sys.stdin.read().split()[-1]
major, minor, patch = v.split(".")[:3]
print(json.dumps({"last_run": v, "presented": [f"{major}.{minor}.{p}" for p in range(int(patch) + 1)]}))
' > "$FH/.config/herdr-app/update-notes.json"

# First-run state: no welcome dialog, our layout, a big window
echo '{"layout":"dg-workbench-layout","frame.welcomed":"finished"}' > "$FH/.config/herdr-app/shared.json"
echo '{"state":"maximized","bounds":[0.0,0.0,1920.0,1032.0],"display":"00000000-0000-0000-0000-000000000000"}' > "$FH/.config/herdr-app/window.json"
cp -rL "$real_home/.config/herdr-app/mods/new-chat" "$FH/.config/herdr-app/mods/"  # herdr-chat's launcher, which the layout uses

# Mock usage: fake `agy`, fake Claude credentials, and the Claude usage URL pointed at tools/demo/usage_server.py
cat > "$FH/.local/bin/agy" <<'A'
#!/bin/sh
cat <<'J'
{"command":{"data":{"groups":[{"name":"Gemini Models","buckets":[{"window":"5h","remaining_fraction":0.64},{"window":"weekly","remaining_fraction":0.81}]}]}}}
J
A
chmod +x "$FH/.local/bin/agy"
mkdir -p "$FH/.claude"
echo '{"claudeAiOauth":{"accessToken":"demo-token","subscriptionType":"pro","expiresAt":4102444800000}}' > "$FH/.claude/.credentials.json"
sed -i.bak 's#https://api.anthropic.com/api/oauth/usage#http://127.0.0.1:8799/usage#' "$FH/.config/herdr-app/mods/dg-status-bar/main.js" && rm -f "$FH/.config/herdr-app/mods/dg-status-bar/main.js.bak" # (-i.bak works on GNU and BSD sed)

# Mock PRs (GitHub profile "personal"): the helper's network call is stubbed in the demo copy
echo '{"pollIntervalSec":30,"profiles":{"personal":{"github":{"enabled":true,"account":"octocat"}}}}' > "$FH/.config/herdr-forge.json"
python3 -I "$repo/tools/demo/stub_forge.py" "$FH/.config/herdr-app/mods/dg-prs/forge-helper.py"

# Invented Claude Code logs (Usage page) and dg-session-restore settings; shoot.sh adds the restore snapshot
python3 -I "$repo/tools/demo/seed.py" "$FH"
echo "fake home ready: $FH"
