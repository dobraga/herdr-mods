// compose.js builds the dg-workbench-layout tree from placements. The fixtures are byte copies
// of today's setup/main-folders*.json; never edit them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  PRESETS, LEGACY, LAYOUT_NAME, normalize, compose, optionsOf, hostsOf, presetOf, layoutText,
} from "../mods/dg-nav/compose.js";

const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8"));

const NAMES = ["workbench", "rail", "chat"];

function* combinations() {
  for (const nav of ["rail", "railR", "top", "off"])
    for (const list of ["spaces", "chat"])
      for (const header of [true, false])
        for (const server of ["top", "foot", "rail"])
         for (const profile of ["top", "foot", "rail"])
          for (const buttons of ["foot", "rail"])
            for (const leftStart of ["show", "hide"])
              for (const home of ["left", "right"])
                for (const git of ["left", "right", "off"])
                  for (const tasks of ["left", "right", "off"])
                    for (const inbox of ["left", "right", "off"])
                      for (const skills of ["left", "right", "main", "off"])
                        for (const usage of ["main", "off"])
                          for (const dashboard of ["main", "off"])
                            yield { nav, list, header, server, profile, buttons, leftStart, place: { home, git, tasks, inbox, notes: "right", skills, usage, dashboard } };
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
  assert.equal(n, 4 * 2 * 2 * 3 * 3 * 2 * 2 * 2 * 27 * 4 * 4);
});

const findId = (node, id) => {
  let hit = null;
  walk(node, (n) => { if (n.id === id && !hit) hit = n; });
  return hit;
};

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

test("notes placements round-trip and build valid trees", () => {
  for (const nav of ["rail", "railR", "top", "off"])
    for (const list of ["spaces", "chat"])
      for (const home of ["left", "right"])
        for (const leftStart of ["show", "hide"])
          for (const notes of ["left", "right", "off"]) {
            const o = { nav, list, header: true, server: "top", profile: "top", buttons: "rail", leftStart, place: { home, git: "right", tasks: "right", inbox: "right", notes, skills: "right", usage: "main", dashboard: "off" } };
            const tree = compose(o);
            checkTree(tree, JSON.stringify(o));
            assert.deepEqual(optionsOf(tree), normalize(o));
          }
});

test("repair rules", () => {
  assert.deepEqual(normalize(null), PRESETS.workbench);
  assert.deepEqual(normalize({}), PRESETS.workbench);
  assert.deepEqual(normalize(undefined), PRESETS.workbench);
  // (a) unknown values take the workbench value; the old switcher name "sidebar" reads as buttons at the foot
  assert.equal(normalize({ nav: "bottom" }).nav, "railR");
  assert.equal(normalize({ list: 3 }).list, "spaces");
  {
    const r = normalize({ switcher: "sidebar" });
    assert.equal(r.server, "top");
    assert.equal(r.profile, "top");
    assert.equal(r.buttons, "foot");
  }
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
  assert.equal(normalize({ place: { notes: "main" } }).place.notes, "left");
  assert.equal(normalize({ place: { notes: "x" } }).place.notes, "right");
  assert.equal(normalize({ place: { skills: "main" } }).place.skills, "main");
  // (d) the rail placements need a column
  for (const nav of ["top", "off"]) {
    const r = normalize({ nav, server: "rail", profile: "rail", buttons: "rail" });
    assert.equal(r.server, "foot", nav);
    assert.equal(r.profile, "foot", nav);
    assert.equal(r.buttons, "foot", nav);
  }
  for (const nav of ["rail", "railR"]) {
    const r = normalize({ nav, server: "rail", profile: "rail", buttons: "rail" });
    assert.equal(r.server, "rail", nav);
    assert.equal(r.profile, "rail", nav);
    assert.equal(r.buttons, "rail", nav);
  }
  // (e) header is a boolean, anything else true
  assert.equal(normalize({ header: "no" }).header, true);
  assert.equal(normalize({ header: false }).header, false);
  // (f) hidden left side bar with nothing on the left shows
  const allRight = { home: "right", git: "right", tasks: "right", inbox: "right", notes: "right", skills: "right" };
  assert.equal(normalize({ leftStart: "hide", place: allRight }).leftStart, "show");
  assert.equal(normalize({ leftStart: "hide", place: { ...allRight, notes: "left" } }).leftStart, "hide");
  assert.equal(normalize({ leftStart: "hide", place: { ...allRight, tasks: "left" } }).leftStart, "hide");
  assert.equal(normalize({ leftStart: "hide" }).leftStart, "hide");
  // normalize is idempotent and does not mutate
  const raw = { nav: "top", selector: "rail", place: { git: "main" } };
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
  assert.equal(offRead.server, "top");
  assert.equal(offRead.profile, "top");
  assert.equal(offRead.buttons, "foot");

  const head = compose({ ...PRESETS.chat, server: "top", profile: "top" });
  const headRow = findId(head, "sidebar-head");
  assert.ok(headRow);
  assert.deepEqual(headRow.content.props, { part: "head", buttons: false });
  const headRead = optionsOf(head);
  assert.equal(headRead.server, "top");
  assert.equal(headRead.profile, "top");
  assert.equal(headRead.buttons, "rail");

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

test("old switcher placements read", () => {
  const at = (raw) => { const r = normalize(raw); return `${r.server}/${r.profile}/${r.buttons}`; };
  assert.equal(at({ switcher: "rail" }), "top/top/rail");
  assert.equal(at({ switcher: "foot" }), "top/top/foot");
  assert.equal(at({ switcher: "head" }), "top/top/foot");
  assert.equal(at({ list: "chat", switcher: "rail" }), "rail/rail/rail");
  assert.equal(at({ list: "chat", switcher: "foot" }), "foot/foot/foot");
  assert.equal(at({ list: "chat", switcher: "head" }), "top/top/foot");
  assert.equal(at({ list: "chat", nav: "off", switcher: "rail" }), "foot/foot/foot");
  assert.equal(at({ switcher: "head", server: "rail", profile: "rail", buttons: "rail", nav: "rail" }), "rail/rail/rail");
});

// An old Spaces head tree: the workbench tree with its foot row replaced by an unmarked head row.
function oldSpacesHead(o = PRESETS.workbench) {
  const tree = compose(o);
  const drop = (n) => {
    if (!Array.isArray(n.children)) return;
    n.children = n.children.filter((c) => c.id !== "sidebar-foot");
    n.children.forEach(drop);
  };
  drop(tree);
  const spaces = findId(tree, "spaces");
  spaces.children.unshift({ id: "sidebar-head", type: "block", size: { px: 36 }, content: { mod: "dg-nav", props: { part: "head" } } });
  return tree;
}

test("old layout trees read", () => {
  const spacesHead = oldSpacesHead();
  const r = optionsOf(spacesHead);
  assert.equal(r.server, "top");
  assert.equal(r.profile, "top");
  assert.equal(r.buttons, "foot");
  assert.deepEqual(hostsOf(spacesHead), { server: "list", profile: "list", buttons: "head" });

  const chatOff = compose({ ...PRESETS.chat, nav: "off" });
  assert.deepEqual(hostsOf(chatOff), { server: "foot", profile: "foot", buttons: "foot" });
  const rows = findId(chatOff, "sidebar-foot");
  assert.deepEqual(rows.content.props, { part: "foot" });
  rows.id = "sidebar-head";
  rows.content.props = { part: "head" };
  assert.deepEqual(hostsOf(chatOff), { server: "head", profile: "head", buttons: "head" });
  const read = optionsOf(chatOff);
  assert.equal(read.server, "top");
  assert.equal(read.profile, "top");
  assert.equal(read.buttons, "foot");
});

test("an old selector reads as both pickers", () => {
  const sp = (raw) => { const r = normalize(raw); return `${r.server}/${r.profile}`; };
  assert.equal(sp({ selector: "foot" }), "foot/foot");
  assert.equal(sp({ selector: "foot", profile: "rail", nav: "rail" }), "foot/rail");
  assert.equal(sp({ list: "chat", selector: "rail", nav: "off" }), "foot/foot");
  const old = compose({ ...PRESETS.workbench, server: "foot", profile: "foot", buttons: "foot" });
  assert.deepEqual(findId(old, "sidebar-foot").content.props, { part: "foot", selector: true });
  assert.deepEqual(hostsOf(old), { server: "foot", profile: "foot", buttons: "foot" });
});

test("marks only where they differ", () => {
  for (const x of NAMES) {
    walk(compose(PRESETS[x]), (n) => {
      const p = n.content?.props;
      if (p) assert.ok(!("buttons" in p) && !("selector" in p) && !("server" in p) && !("profile" in p), `${x} ${n.id}`);
    });
  }
  assert.deepEqual(findId(compose({ ...PRESETS.workbench, buttons: "foot", server: "foot", profile: "foot" }), "sidebar-foot").content.props,
    { part: "foot", selector: true });
  assert.deepEqual(findId(compose({ ...PRESETS.rail, server: "rail", profile: "rail" }), "rail").content.props, { selector: true });
  assert.deepEqual(findId(compose({ ...PRESETS.chat, buttons: "foot" }), "sidebar-foot").content.props,
    { part: "foot", selector: false });
  assert.deepEqual(findId(compose({ ...PRESETS.chat, server: "foot", profile: "foot" }), "sidebar-foot").content.props,
    { part: "foot", buttons: false });
  assert.deepEqual(findId(compose({ ...PRESETS.workbench, server: "foot" }), "sidebar-foot").content.props,
    { part: "foot", buttons: false, server: true });
  assert.deepEqual(findId(compose({ ...PRESETS.rail, profile: "rail" }), "rail").content.props, { profile: true });
  const chatTop = compose({ ...PRESETS.chat, server: "top" });
  assert.deepEqual(findId(chatTop, "sidebar-head").content.props, { part: "head", buttons: false, profile: false });
  assert.equal(findId(chatTop, "sidebar-foot"), null);
  assert.deepEqual([optionsOf(chatTop).server, optionsOf(chatTop).profile], ["top", "rail"]);
  const chatFoot = compose({ ...PRESETS.chat, profile: "foot" });
  assert.deepEqual(findId(chatFoot, "sidebar-foot").content.props, { part: "foot", buttons: false, server: false });
  assert.deepEqual(hostsOf(chatFoot), { server: "rail", profile: "foot", buttons: "rail" });
});
