// compose.js builds the dg-workbench-layout tree from placements. The fixtures are byte copies
// of today's setup/main-folders*.json; never edit them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  PRESETS, LEGACY, LAYOUT_NAME, normalize, compose, optionsOf, presetOf, layoutText,
} from "../mods/dg-nav/compose.js";

const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8"));

const NAMES = ["workbench", "rail", "chat"];

function* combinations() {
  for (const nav of ["rail", "railR", "top", "off"])
    for (const list of ["spaces", "chat"])
      for (const header of [true, false])
        for (const switcher of ["rail", "head", "foot"])
          for (const leftStart of ["show", "hide"])
            for (const home of ["left", "right"])
              for (const git of ["left", "right", "off"])
                for (const tasks of ["left", "right", "off"])
                  for (const inbox of ["left", "right", "off"])
                    for (const skills of ["left", "right", "main", "off"])
                      for (const usage of ["main", "off"])
                        for (const dashboard of ["main", "off"])
                          yield { nav, list, header, switcher, leftStart, place: { home, git, tasks, inbox, skills, usage, dashboard } };
}

test("constants", () => {
  assert.equal(LAYOUT_NAME, "dg-workbench-layout");
  assert.deepEqual(LEGACY, {
    "dg-workbench-layout-rail": "rail",
    "dg-workbench-layout-chat": "chat",
    "dg-workbench-layout-panel": "workbench",
  });
});

test("presets rebuild today's three layouts", () => {
  for (const x of NAMES) {
    assert.deepEqual(compose(PRESETS[x]), fixture(x), x);
    assert.deepEqual(optionsOf(fixture(x)), PRESETS[x], x);
    assert.equal(presetOf(PRESETS[x]), x);
  }
});

test("layoutText is the tree as JSON with a final newline", () => {
  const t = layoutText(PRESETS.rail);
  assert.ok(t.endsWith("}\n"));
  assert.deepEqual(JSON.parse(t), fixture("rail"));
});

test("compose returns fresh objects", () => {
  const a = compose(PRESETS.workbench);
  a.children[0].id = "changed";
  a.floating.length = 0;
  assert.deepEqual(compose(PRESETS.workbench), fixture("workbench"));
});

test("every placement round-trips", () => {
  let n = 0;
  for (const o of combinations()) {
    n++;
    assert.deepEqual(optionsOf(compose(o)), normalize(o), JSON.stringify(o));
  }
  assert.equal(n, 4 * 2 * 2 * 3 * 2 * 2 * 27 * 4 * 4);
});

function walk(node, fn) {
  fn(node);
  for (const c of node.children || []) walk(c, fn);
}

function checkTree(tree, label) {
  const ids = new Map();
  const mods = new Set();
  walk(tree, (n) => {
    ids.set(n.id, (ids.get(n.id) || 0) + 1);
    if (n.type === "block") {
      assert.ok(n.content, `${label}: block ${n.id} has content`);
      const mod = n.content.mod;
      if (mod) {
        const p = n.content.props || {};
        const key = `${mod}/${p.role || p.part || ""}`;
        assert.ok(!mods.has(key), `${label}: ${key} appears twice`);
        mods.add(key);
      }
    }
    if (n.type === "stack") {
      assert.ok(n.children.some((c) => c.id === n.active), `${label}: stack ${n.id} active ${n.active} is a child`);
    }
  });
  for (const [id, count] of ids) {
    assert.ok(count === 1 || (id === "spaces" && count === 2), `${label}: id ${id} x${count}`);
  }
  const kids = tree.children.map((c) => c.id);
  const work = kids.indexOf("work");
  assert.ok(work >= 0, `${label}: work`);
  const before = kids.slice(0, work);
  const after = kids.slice(work + 1);
  assert.ok(["", "rail", "sidebar", "rail,sidebar"].includes(before.join(",")), `${label}: before ${before}`);
  assert.ok(["", "rail"].includes(after.join(",")), `${label}: after ${after}`);
  assert.ok(kids.filter((k) => k === "rail").length <= 1, `${label}: one rail`);
}

test("every placement is a valid tree", () => {
  for (const o of combinations()) checkTree(compose(o), JSON.stringify(o));
});

test("repair rules", () => {
  assert.deepEqual(normalize(null), PRESETS.workbench);
  assert.deepEqual(normalize({}), PRESETS.workbench);
  assert.deepEqual(normalize(undefined), PRESETS.workbench);
  // (a) unknown values take the workbench value; the old switcher name "sidebar" reads as foot
  assert.equal(normalize({ nav: "bottom" }).nav, "railR");
  assert.equal(normalize({ list: 3 }).list, "spaces");
  assert.equal(normalize({ switcher: "sidebar" }).switcher, "foot");
  assert.equal(normalize({ place: { skills: "bogus", tasks: "x" } }).place.skills, "right");
  assert.equal(normalize({ place: { tasks: "x" } }).place.tasks, "right");
  // (b) home is left or right
  assert.equal(normalize({ place: { home: "main" } }).place.home, "left");
  assert.equal(normalize({ place: { home: "off" } }).place.home, "left");
  assert.equal(normalize({ place: { home: "right" } }).place.home, "right");
  // (c) full-page views only main or off; git, tasks, inbox never main
  assert.equal(normalize({ place: { usage: "left" } }).place.usage, "main");
  assert.equal(normalize({ place: { dashboard: "right" } }).place.dashboard, "off");
  assert.equal(normalize({ place: { usage: "off" } }).place.usage, "off");
  assert.equal(normalize({ place: { git: "main" } }).place.git, "left");
  assert.equal(normalize({ place: { tasks: "main" } }).place.tasks, "left");
  assert.equal(normalize({ place: { inbox: "main" } }).place.inbox, "left");
  assert.equal(normalize({ place: { skills: "main" } }).place.skills, "main");
  // (d) the rail switcher needs a column
  assert.equal(normalize({ nav: "top", switcher: "rail" }).switcher, "foot");
  assert.equal(normalize({ nav: "off", switcher: "rail" }).switcher, "foot");
  assert.equal(normalize({ nav: "rail", switcher: "rail" }).switcher, "rail");
  assert.equal(normalize({ nav: "railR", switcher: "rail" }).switcher, "rail");
  // (e) header is a boolean, anything else true
  assert.equal(normalize({ header: "no" }).header, true);
  assert.equal(normalize({ header: false }).header, false);
  // (f) hidden left side bar with nothing on the left shows
  const allRight = { home: "right", git: "right", tasks: "right", inbox: "right", skills: "right" };
  assert.equal(normalize({ leftStart: "hide", place: allRight }).leftStart, "show");
  assert.equal(normalize({ leftStart: "hide", place: { ...allRight, tasks: "left" } }).leftStart, "hide");
  assert.equal(normalize({ leftStart: "hide" }).leftStart, "hide");
  // normalize is idempotent and does not mutate
  const raw = { nav: "top", switcher: "rail", place: { git: "main" } };
  const copy = JSON.parse(JSON.stringify(raw));
  const once = normalize(raw);
  assert.deepEqual(raw, copy);
  assert.deepEqual(normalize(once), once);
});

test("optionsOf reads a right rail, no icons, a head and a hidden left side bar", () => {
  const right = compose({ ...PRESETS.rail, nav: "railR" });
  assert.equal(right.children[right.children.length - 1].id, "rail");
  assert.equal(right.children[0].id, "sidebar");
  assert.equal(optionsOf(right).nav, "railR");

  const off = compose({ ...PRESETS.rail, nav: "off" });
  let seen = [];
  walk(off, (n) => seen.push(n.id));
  assert.ok(!seen.includes("rail") && !seen.includes("nav"));
  const offRead = optionsOf(off);
  assert.equal(offRead.nav, "off");
  assert.equal(offRead.switcher, "foot");

  const head = compose({ ...PRESETS.workbench, switcher: "head" });
  const spaces = head.children[0].children[0];
  assert.equal(spaces.id, "spaces");
  assert.equal(spaces.children[0].id, "sidebar-head");
  assert.equal(spaces.children[0].content.props.part, "head");
  assert.equal(spaces.children[spaces.children.length - 1].id, "sidebar-lists");
  assert.equal(optionsOf(head).switcher, "head");

  const hidden = compose({ ...PRESETS.rail, leftStart: "hide" });
  assert.equal(hidden.children.find((c) => c.id === "sidebar").hidden, true);
  assert.equal(optionsOf(hidden).leftStart, "hide");
  assert.equal(compose(PRESETS.rail).children[1].hidden, undefined);
});

test("optionsOf: not a workbench tree", () => {
  assert.equal(optionsOf({ type: "row", children: [] }), null);
  assert.equal(optionsOf(null), null);
  assert.equal(optionsOf("x"), null);
  const bare = compose(PRESETS.rail);
  bare.children = bare.children.filter((c) => c.id !== "rail");
  assert.equal(optionsOf(bare), null);
  const noWork = compose(PRESETS.rail);
  noWork.children = noWork.children.filter((c) => c.id !== "work");
  assert.equal(optionsOf(noWork), null);
  assert.equal(presetOf({ ...PRESETS.rail, nav: "railR" }), null);
  assert.equal(presetOf({ ...PRESETS.rail, place: { ...PRESETS.rail.place, git: "right" } }), null);
  assert.equal(presetOf(null), null);
});
