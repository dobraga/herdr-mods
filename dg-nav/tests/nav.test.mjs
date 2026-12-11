import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ITEMS, SIDE_IDS, PAGE_IDS, CAPS, panelOf, initialState, parseCommand, reduce, layoutOps,
  focusChanged, stateFromLayout, navView, sameView, tooltipOf, itemOf, inboxBadge, usageCritical,
} from "../mods/dg-nav/nav.js";

const S = (over = {}) => ({ ...initialState(), ...over });
// A layout() tree with the three picks the rail reads.
const tree = ({ body = "spaces", views = "terminals", hidden = false } = {}) => ({
  id: "root", children: [
    { id: "rail" },
    { id: "sidebar", hidden, children: [{ id: "sidebar-body", active: body, children: [] }] },
    { id: "work", children: [{ id: "views", active: views, children: [] }] },
  ],
});

test("ITEMS: six side ids then three pages, keys 1..9, each with an icon", () => {
  assert.deepEqual(SIDE_IDS, ["spaces", "files", "changes", "prs", "tasks", "inbox"]);
  assert.deepEqual(PAGE_IDS, ["dashboard", "usage", "skills"]);
  assert.deepEqual(ITEMS.map((i) => i.key), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  for (const i of ITEMS) assert.ok(i.label && i.icon, i.id);
  for (const id of PAGE_IDS) assert.equal(itemOf(id).icon, `mods/dg-nav/icons/${id}.svg`);
});

test("panelOf: Files and Changes share the changes panel", () => {
  assert.equal(panelOf("files"), "changes");
  assert.equal(panelOf("changes"), "changes");
  assert.equal(panelOf("prs"), "prs");
});

test("parseCommand: view:<id> and toggle-side, with or without the dg-nav. prefix", () => {
  assert.deepEqual(parseCommand("view:files"), { type: "view", id: "files" });
  assert.deepEqual(parseCommand("dg-nav.view:usage"), { type: "view", id: "usage" });
  assert.deepEqual(parseCommand("toggle-side"), { type: "toggle-side" });
  assert.equal(parseCommand("toggle-split"), null);
  assert.equal(parseCommand("next-view"), null);
  assert.equal(parseCommand(""), null);
  assert.equal(parseCommand(undefined), null);
});

test("focusChanged: true when space or tab differs", () => {
  assert.equal(focusChanged({ space: "a", tab: "1" }, { space: "b", tab: "1" }), true);
  assert.equal(focusChanged({ space: "a", tab: "1" }, { space: "a", tab: "2" }), true);
  assert.equal(focusChanged({ space: "a", tab: "1" }, { space: "a", tab: "1" }), false);
});

test("focusChanged: null or undefined on either side is no change", () => {
  assert.equal(focusChanged(null, { space: "a", tab: "1" }), false);
  assert.equal(focusChanged({ space: "a", tab: "1" }, undefined), false);
  assert.equal(focusChanged(undefined, null), false);
});

test("view:files from a page: side files, Terminals shown, panel changes", () => {
  const next = reduce(S({ side: "prs", page: "usage", focus: { space: "a", tab: "1" } }), { type: "view", id: "files" });
  assert.deepEqual(next, { side: "files", page: null, collapsed: false, focus: null });
  assert.equal(panelOf(next.side), "changes");
});

test("a click on the current side with Terminals shown collapses; a second reopens", () => {
  const a = reduce(S({ side: "tasks" }), { type: "click", id: "tasks" });
  assert.equal(a.collapsed, true);
  assert.equal(a.side, "tasks");
  const b = reduce(a, { type: "click", id: "tasks" });
  assert.equal(b.collapsed, false);
});

test("a click on the current side under a page returns to Terminals and does not collapse", () => {
  const next = reduce(S({ side: "tasks", page: "dashboard" }), { type: "click", id: "tasks" });
  assert.equal(next.page, null);
  assert.equal(next.collapsed, false);
});

test("a click on another side icon selects it; Files and Changes are different icons", () => {
  const next = reduce(S({ side: "files" }), { type: "click", id: "changes" });
  assert.equal(next.side, "changes");
  assert.equal(next.collapsed, false);
});

test("view:usage keeps the side bar and stores the focus baseline", () => {
  const prev = S({ side: "inbox", collapsed: true });
  const next = reduce(prev, { type: "view", id: "usage", focus: { space: "a", tab: "1" } });
  assert.equal(next.page, "usage");
  assert.equal(next.side, "inbox");
  assert.equal(next.collapsed, true);
  assert.deepEqual(next.focus, { space: "a", tab: "1" });
});

test("a click on the shown page does nothing more", () => {
  const prev = S({ page: "skills", focus: { space: "a", tab: "1" } });
  assert.equal(reduce(prev, { type: "click", id: "skills", focus: { space: "b", tab: "2" } }), prev);
});

test("view:terminals returns from a page; side bar untouched", () => {
  const next = reduce(S({ side: "prs", page: "dashboard", collapsed: true }), { type: "view", id: "terminals" });
  assert.deepEqual(next, { side: "prs", page: null, collapsed: true, focus: null });
});

test("toggle-side folds and unfolds; the main area is untouched", () => {
  const a = reduce(S({ page: "usage" }), { type: "toggle-side" });
  assert.equal(a.collapsed, true);
  assert.equal(a.page, "usage");
  assert.equal(reduce(a, { type: "toggle-side" }).collapsed, false);
});

test("focus-change while a page is shown returns to Terminals; without a page, no change", () => {
  const next = reduce(S({ page: "dashboard", focus: { space: "a", tab: "1" } }), { type: "focus-change" });
  assert.equal(next.page, null);
  assert.equal(next.focus, null);
  const t = S();
  assert.equal(reduce(t, { type: "focus-change" }), t);
});

test("edge: an unknown id is no change", () => {
  const s = S({ side: "prs" });
  assert.equal(reduce(s, { type: "view", id: "nosuch" }), s);
  assert.equal(reduce(s, { type: "click", id: "nosuch" }), s);
  assert.equal(reduce(s, { type: "nosuch" }), s);
});

test("edge: a side command while collapsed reopens and never collapses", () => {
  const a = reduce(S({ side: "prs", collapsed: true }), { type: "view", id: "prs" });
  assert.equal(a.collapsed, false);
  const b = reduce(a, { type: "view", id: "prs" });
  assert.equal(b.collapsed, false);
});

test("layoutOps: select in sidebar-body, hide/show sidebar, select in views", () => {
  assert.equal(CAPS.show, "select");
  assert.equal(CAPS.collapse, "hide");
  assert.deepEqual(layoutOps(S({ side: "spaces" }), S({ side: "files" }), CAPS),
    [["layout.select", { stack: "sidebar-body", child: "changes" }]]);
  assert.deepEqual(layoutOps(S({ side: "files" }), S({ side: "changes" }), CAPS), []);
  assert.deepEqual(layoutOps(S(), S({ collapsed: true }), CAPS), [["layout.hide", { id: "sidebar" }]]);
  assert.deepEqual(layoutOps(S({ collapsed: true }), S(), CAPS), [["layout.show", { id: "sidebar" }]]);
  assert.deepEqual(layoutOps(S(), S({ page: "usage" }), CAPS), [["layout.select", { stack: "views", child: "usage" }]]);
  assert.deepEqual(layoutOps(S({ page: "usage" }), S(), CAPS), [["layout.select", { stack: "views", child: "terminals" }]]);
});

test("layoutOps: a side key from a collapsed page reopens, picks and returns to Terminals", () => {
  const prev = S({ side: "spaces", page: "dashboard", collapsed: true });
  const next = reduce(prev, { type: "view", id: "inbox" });
  assert.deepEqual(layoutOps(prev, next, CAPS), [
    ["layout.select", { stack: "sidebar-body", child: "inbox" }],
    ["layout.show", { id: "sidebar" }],
    ["layout.select", { stack: "views", child: "terminals" }],
  ]);
});

test("stateFromLayout: the picks of the tree", () => {
  assert.deepEqual(stateFromLayout(tree({ body: "prs", views: "usage", hidden: true })),
    { side: "prs", page: "usage", collapsed: true, focus: null });
});

test("stateFromLayout: the changes panel is Files only when Files was picked", () => {
  assert.equal(stateFromLayout(tree({ body: "changes" }), S({ side: "files" })).side, "files");
  assert.equal(stateFromLayout(tree({ body: "changes" }), S({ side: "changes" })).side, "changes");
  assert.equal(stateFromLayout(tree({ body: "changes" }), S({ side: "prs" })).side, "changes");
  assert.equal(stateFromLayout(tree({ body: "changes" })).side, "changes");
  assert.equal(stateFromLayout(tree({ body: "tasks" }), S({ side: "files" })).side, "tasks");
});

test("stateFromLayout: the layout wins over a stale cached side (the spike's click bug)", () => {
  const cur = stateFromLayout(tree({ body: "inbox" }), S({ side: "spaces" }));
  assert.equal(cur.side, "inbox");
  assert.equal(reduce(cur, { type: "click", id: "spaces" }).collapsed, false);
});

test("edge: stateFromLayout with an old views pick changes is Terminals", () => {
  assert.equal(stateFromLayout(tree({ views: "changes" })).page, null);
  assert.equal(stateFromLayout(tree({ views: "inbox" })).page, null);
});

test("stateFromLayout keeps the focus baseline only while the same page is shown", () => {
  const focus = { space: "a", tab: "1" };
  assert.deepEqual(stateFromLayout(tree({ views: "usage" }), S({ page: "usage", focus })).focus, focus);
  assert.equal(stateFromLayout(tree({ views: "skills" }), S({ page: "usage", focus })).focus, null);
  assert.equal(stateFromLayout(tree(), S({ page: "usage", focus })).focus, null);
});

test("navView: id is the page or terminals; sameView ignores the time", () => {
  assert.deepEqual(navView(S({ side: "prs", page: "usage" }), 5), { id: "usage", side: "prs", collapsed: false, at: 5 });
  assert.equal(navView(S(), 1).id, "terminals");
  assert.equal(sameView(navView(S(), 1), navView(S(), 2)), true);
  assert.equal(sameView(navView(S(), 1), navView(S({ collapsed: true }), 1)), false);
  assert.equal(sameView(undefined, navView(S(), 1)), false);
});

test("tooltipOf: label and key", () => {
  assert.equal(tooltipOf(itemOf("files")), "Files (Ctrl+Space 2)");
  assert.equal(tooltipOf(itemOf("skills")), "Skills (Ctrl+Space 9)");
});

test("inboxBadge: needsYou + alerts; missing inbox.count is no badge", () => {
  assert.equal(inboxBadge({ needsYou: 1, alerts: 2 }), 3);
  assert.equal(inboxBadge({ needsYou: 0, alerts: 0 }), 0);
  assert.equal(inboxBadge({ needsYou: 4 }), 4);
  assert.equal(inboxBadge(undefined), 0);
  assert.equal(inboxBadge(null), 0);
  assert.equal(inboxBadge({ needsYou: "x", alerts: -1 }), 0);
});

test("usageCritical: only a usage item at level critical", () => {
  assert.equal(usageCritical(undefined), false);
  assert.equal(usageCritical({ usage: [] }), false);
  assert.equal(usageCritical({ usage: [{ level: "warning" }] }), false);
  assert.equal(usageCritical({ usage: [{ level: "warning" }, { level: "critical" }] }), true);
});
