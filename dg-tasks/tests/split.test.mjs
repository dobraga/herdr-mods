import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const dir = new URL("../mods/dg-tasks/", import.meta.url);
const FILES = ["main", "list", "detail", "editor", "polling", "common"];
const read = (name) => readFileSync(new URL(`${name}.js`, dir), "utf8");

// The top-level names of main.js before the split (its imports, then its top-level const, let, function and class names).
const NAMES = [
  "View", "div", "svg", "image", "PathBuilder",
  "v_flex", "h_flex", "InputState", "Input", "TextareaState", "Textarea",
  "fs",
  "exec", "home", "theme", "spaces", "panes", "focused", "run", "notify", "shared", "setShared", "watchFolder", "knownAgents", "appHome", "readTextFile", "writeTextFile", "settings", "props",
  "panel",
  "taskVisible", "profileNameFor", "TASKS_REL", "tasksNote",
  "tasksOn", "readOn", "writeOn",
  "highlight",
  "assignIds", "availableVars", "insertionFor", "validateWorkflow", "soleStep",
  "canvasModel", "centerPct", "edgesBetween", "newDraft", "normalizeParallel", "keepLayer", "insertAt", "layerEnd", "problemsByNode",
  "DETECT_SCRIPT", "parseRecords", "detect",
  "parseStore", "needsBackup", "serializeStore", "newId", "slug", "tasksFor", "upsert", "remove", "scheduled", "isPinnedScript", "togglePinScript",
  "PRESETS", "HEADLESS_AGENTS", "PERMISSIONS", "PERMISSION_NOTE", "FALLBACK_AGENTS", "STATIC_MODELS", "EFFORT_ORDER", "groupVariants", "defaultVariant", "EFFORT_FALLBACK",
  "WORKSPACES", "CATCHUP", "PAGE", "FINISHED", "BACKUP", "WHEN", "ON_FAIL", "CHIPS", "tint", "WC", "KIND_ICON", "DAYS", "FORCE_FALLBACK", "edgePaths", "paintBroken",
  "painter", "edgePath", "human", "pad2", "atText", "parseAt", "scheduleText", "tilde", "ago", "until", "duration", "location", "openFileTab", "Tasks", "activeProfile",
  "profileName", "stripRow", "colored",
];

// The code of a file: `//` and `/* */` comments, the text of "..." and '...' strings and the static text of template
// literals removed (the code inside `${...}` stays).
function code(text) {
  let out = "";
  const braces = []; // brace depth at each open `${`
  let depth = 0;
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (c === "/" && text[i + 1] === "/") { while (i < text.length && text[i] !== "\n") i++; continue; }
    if (c === "/" && text[i + 1] === "*") { const j = text.indexOf("*/", i + 2); i = j < 0 ? text.length : j + 2; continue; }
    if (c === '"' || c === "'") {
      i++;
      while (i < text.length && text[i] !== c && text[i] !== "\n") i += text[i] === "\\" ? 2 : 1;
      i++; out += '""'; continue;
    }
    if (c === "`") {
      i++;
      for (;;) {
        if (i >= text.length) break;
        if (text[i] === "\\") { i += 2; continue; }
        if (text[i] === "`") { i++; break; }
        if (text[i] === "$" && text[i + 1] === "{") { braces.push(depth); i += 2; depth++; out += " "; break; }
        i++;
      }
      out += "``"; continue;
    }
    if (c === "{") depth++;
    if (c === "}") {
      depth--;
      if (braces.length && braces[braces.length - 1] === depth) {
        braces.pop(); i++;
        // back into the template literal after the `}`
        for (;;) {
          if (i >= text.length) break;
          if (text[i] === "\\") { i += 2; continue; }
          if (text[i] === "`") { i++; break; }
          if (text[i] === "$" && text[i + 1] === "{") { braces.push(depth); i += 2; depth++; out += " "; break; }
          i++;
        }
        continue;
      }
    }
    out += c; i++;
  }
  return out;
}

// Names a file imports or declares at its top level.
function declared(text) {
  const names = new Set();
  for (const m of text.matchAll(/^import \{([^}]*)\} from /gm)) for (const n of m[1].split(",")) names.add(n.trim().split(/\s+as\s+/).pop());
  for (const m of text.matchAll(/^import \* as (\w+) from /gm)) names.add(m[1]);
  for (const m of text.matchAll(/^(?:export\s+)?(?:default\s+)?(?:const|let|function|async function|class)\s+([\w$]+)/gm)) names.add(m[1]);
  return names;
}

test("every module imports or declares the top-level names it uses", () => {
  for (const f of FILES) {
    const text = read(f);
    const have = declared(text);
    const body = code(text);
    for (const name of NAMES) {
      const used = new RegExp(`(?<![\\w$.])${name.replace(/\$/g, "\\$")}\\b(?!\\s*:)`).test(body);
      assert.ok(!used || have.has(name), `${f}.js uses ${name} but neither imports nor declares it`);
    }
  }
});

test("a name used without an import is found (the check itself)", () => {
  const body = code('import { div } from "gpui-kit";\nexport const x = () => tint(div(), `a ${ago(1)} b`); // until');
  assert.ok(/(?<![\w$.])tint\b/.test(body));
  assert.ok(/(?<![\w$.])ago\b/.test(body));
  assert.ok(!/(?<![\w$.])until\b/.test(body));
  assert.ok(!declared('import { div } from "gpui-kit";').has("tint"));
});

test("main.js installs the four method groups", () => {
  const main = read("main");
  assert.ok(main.includes("Object.assign(Tasks.prototype, pollingMethods, listMethods, detailMethods, editorMethods);"));
  for (const g of ["polling", "list", "detail", "editor"]) {
    assert.ok(main.includes(`import { ${g}Methods } from "./${g}.js";`), `main.js imports ${g}Methods`);
    assert.match(read(g), new RegExp(`^export const ${g}Methods = \\{`, "m"));
  }
});
