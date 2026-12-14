import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ITEMS, SIDE_IDS, PAGE_IDS, CAPS, panelOf, groupOf, initialState, parseCommand, reduce, layoutOps,
  focusChanged, stateFromLayout, navView, sameView, tooltipOf, itemOf, inboxBadge, spacesBadge, usageCritical,
  SHAPES, shapeOf, itemsOf, STRIP_WIDTH, pagesOf, hiddenOf, visibleItems, CHAT_ITEMS, chatBadge,
  featuresOf, featuresKey, findNode, hostParts, rowActs,
} from "../mods/dg-nav/nav.js";
import { compose, PRESETS } from "../mods/dg-nav/compose.js";

const S = (over = {}) => ({ ...initialState(), ...over });
// A layout() tree with the three picks the rail reads.
const tree = ({ body = "spaces", views = "terminals", hidden = false } = {}) => ({
  id: "root", children: [
    { id: "rail" },
    { id: "sidebar", hidden, children: [{ id: "sidebar-body", active: body, children: [] }] },
    { id: "work", children: [{ id: "views", active: views, children: [] }] },
  ],
});

test("ITEMS: six side items (Git groups Changes and PRs) then three pages, keys 1..5, n, 6..8, each with an icon", () => {
  assert.deepEqual(ITEMS.map((i) => i.id), ["spaces", "files", "git", "tasks", "inbox", "notes", "dashboard", "usage", "skills"]);
  assert.deepEqual(SIDE_IDS, ["spaces", "files", "changes", "prs", "tasks", "inbox", "notes"]);
  assert.deepEqual(PAGE_IDS, ["dashboard", "usage", "skills"]);
  assert.deepEqual(ITEMS.map((i) => i.key), [1, 2, 3, 4, 5, "n", 6, 7, 8]);
  for (const i of ITEMS) assert.ok(i.label && i.icon, i.id);
  for (const id of PAGE_IDS) assert.equal(itemOf(id).icon, `mods/dg-nav/icons/${id}.svg`);
  assert.equal(itemOf("git").icon, "mods/dg-prs/pull-request.svg");
  assert.equal(itemOf("git").kind, "side");
  assert.equal(tooltipOf(itemOf("notes")), "Notes (Ctrl+Space n)");
});

test("groupOf: changes and prs are Git; the others are themselves", () => {
  assert.equal(groupOf("changes"), "git");
  assert.equal(groupOf("prs"), "git");
  assert.equal(groupOf("files"), "files");
  assert.equal(groupOf("spaces"), "spaces");
});

test("panelOf: Files and Changes share the changes panel", () => {
  assert.equal(panelOf("files"), "changes");
  assert.equal(panelOf("changes"), "changes");
  assert.equal(panelOf("prs"), "prs");
});

test("parseCommand: view:<id>, close-page:<id>, close and toggle-side, with or without the dg-nav. prefix", () => {
  assert.deepEqual(parseCommand("view:files"), { type: "view", id: "files" });
  assert.deepEqual(parseCommand("dg-nav.view:usage"), { type: "view", id: "usage" });
  assert.deepEqual(parseCommand("dg-nav.view:git"), { type: "view", id: "git" });
  assert.deepEqual(parseCommand("toggle-side"), { type: "toggle-side" });
  assert.deepEqual(parseCommand("close"), { type: "close" });
  assert.deepEqual(parseCommand("dg-nav.close"), { type: "close" });
  assert.deepEqual(parseCommand("dg-nav.close-page:usage"), { type: "close-page", id: "usage" });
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

test("view:files from a page: side files, the page stays shown, panel changes", () => {
  const next = reduce(S({ side: "prs", git: "prs", page: "usage", pages: ["usage"], focus: { space: "a", tab: "1" } }), { type: "view", id: "files" });
  assert.deepEqual(next, { side: "files", git: "prs", page: "usage", pages: ["usage"], collapsed: false, focus: { space: "a", tab: "1" } });
  assert.equal(panelOf(next.side), "changes");
});

test("a click on the current side with Terminals shown collapses; a second reopens", () => {
  const a = reduce(S({ side: "tasks" }), { type: "click", id: "tasks" });
  assert.equal(a.collapsed, true);
  assert.equal(a.side, "tasks");
  const b = reduce(a, { type: "click", id: "tasks" });
  assert.equal(b.collapsed, false);
});

test("a click on the current side under a page keeps the page and collapses the side bar", () => {
  const next = reduce(S({ side: "tasks", page: "dashboard" }), { type: "click", id: "tasks" });
  assert.equal(next.page, "dashboard");
  assert.equal(next.collapsed, true);
});

test("a click on another side icon selects it; Files and Git are different icons", () => {
  const next = reduce(S({ side: "files" }), { type: "click", id: "git" });
  assert.equal(next.side, "changes");
  assert.equal(next.collapsed, false);
});

test("view:git opens the last Git side; view:changes and view:prs set it", () => {
  const a = reduce(S({ side: "tasks", git: "prs" }), { type: "view", id: "git" });
  assert.equal(a.side, "prs");
  assert.deepEqual(layoutOps(S({ side: "tasks", git: "prs" }), a, CAPS), [["layout.select", { stack: "sidebar-body", child: "prs" }]]);
  assert.equal(reduce(S(), { type: "view", id: "git" }).side, "changes");
  assert.equal(reduce(S({ git: "changes" }), { type: "view", id: "prs" }).git, "prs");
  assert.equal(reduce(S({ git: "prs" }), { type: "view", id: "changes" }).git, "changes");
  assert.equal(reduce(S({ git: "prs" }), { type: "view", id: "tasks" }).git, "prs");
});

test("a Git click while on changes with Terminals shown collapses; on prs too; under a page it keeps the page", () => {
  const a = reduce(S({ side: "changes" }), { type: "click", id: "git" });
  assert.equal(a.collapsed, true);
  assert.equal(a.side, "changes");
  assert.equal(reduce(S({ side: "prs", git: "prs" }), { type: "click", id: "git" }).collapsed, true);
  const b = reduce(S({ side: "prs", git: "prs", page: "usage", pages: ["usage"] }), { type: "click", id: "git" });
  assert.equal(b.page, "usage");
  assert.equal(b.side, "prs");
  assert.equal(b.collapsed, true);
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
  const prev = S({ page: "skills", pages: ["skills"], focus: { space: "a", tab: "1" } });
  assert.equal(reduce(prev, { type: "click", id: "skills", focus: { space: "b", tab: "2" } }), prev);
});

test("view:usage appends to pages and shows it; a second view:usage does not duplicate it", () => {
  const a = reduce(S({ page: "dashboard", pages: ["dashboard"] }), { type: "view", id: "usage", focus: { space: "a", tab: "1" } });
  assert.deepEqual(a.pages, ["dashboard", "usage"]);
  assert.equal(a.page, "usage");
  const b = reduce(a, { type: "view", id: "usage" });
  assert.equal(b, a);
  const c = reduce(reduce(a, { type: "view", id: "terminals" }), { type: "view", id: "usage", focus: { space: "a", tab: "1" } });
  assert.deepEqual(c.pages, ["dashboard", "usage"]);
});

test("view:<page> of an open page that is not shown shows it and re-captures focus", () => {
  const prev = S({ page: "dashboard", pages: ["dashboard", "usage"], focus: { space: "a", tab: "1" } });
  const next = reduce(prev, { type: "view", id: "usage", focus: { space: "b", tab: "2" } });
  assert.equal(next.page, "usage");
  assert.deepEqual(next.pages, ["dashboard", "usage"]);
  assert.deepEqual(next.focus, { space: "b", tab: "2" });
  const back = reduce(S({ pages: ["usage"] }), { type: "view", id: "usage", focus: { space: "c", tab: "3" } });
  assert.deepEqual(back.focus, { space: "c", tab: "3" });
});

test("close-page of the shown middle page shows its left neighbour, focus kept", () => {
  const focus = { space: "a", tab: "1" };
  const next = reduce(S({ page: "usage", pages: ["dashboard", "usage", "skills"], focus }), { type: "close-page", id: "usage" });
  assert.deepEqual(next.pages, ["dashboard", "skills"]);
  assert.equal(next.page, "dashboard");
  assert.deepEqual(next.focus, focus);
});

test("close-page of the shown first page shows its right neighbour; of a hidden page keeps the shown one", () => {
  const a = reduce(S({ page: "dashboard", pages: ["dashboard", "usage"] }), { type: "close-page", id: "dashboard" });
  assert.equal(a.page, "usage");
  assert.deepEqual(a.pages, ["usage"]);
  const b = reduce(S({ page: "usage", pages: ["dashboard", "usage"] }), { type: "close-page", id: "dashboard" });
  assert.equal(b.page, "usage");
  assert.deepEqual(b.pages, ["usage"]);
  assert.deepEqual(layoutOps(S({ page: "usage", pages: ["dashboard", "usage"] }), b, CAPS), []);
});

test("closing the last page gives Terminals with page null and focus null", () => {
  const prev = S({ side: "tasks", page: "usage", pages: ["usage"], focus: { space: "a", tab: "1" } });
  const next = reduce(prev, { type: "close-page", id: "usage" });
  assert.equal(next.page, null);
  assert.equal(next.focus, null);
  assert.deepEqual(next.pages, []);
  assert.deepEqual(layoutOps(prev, next, CAPS), [["layout.select", { stack: "views", child: "terminals" }]]);
  // Pages open, Terminals shown: closing the last hidden one leaves Terminals.
  const t = reduce(S({ pages: ["skills"] }), { type: "close-page", id: "skills" });
  assert.equal(t.page, null);
  assert.deepEqual(t.pages, []);
});

test("edge: close-page of an unopened or unknown page changes nothing", () => {
  const s = S({ page: "usage", pages: ["usage"] });
  assert.equal(reduce(s, { type: "close-page", id: "skills" }), s);
  assert.equal(reduce(s, { type: "close-page", id: "nosuch" }), s);
  assert.equal(reduce(S(), { type: "close-page", id: "usage" }).pages.length, 0);
});

test("view:terminals returns from a page; side bar untouched; pages stay open", () => {
  const next = reduce(S({ side: "prs", git: "prs", page: "dashboard", pages: ["dashboard"], collapsed: true }), { type: "view", id: "terminals" });
  assert.deepEqual(next, { side: "prs", git: "prs", page: null, pages: ["dashboard"], collapsed: true, focus: null });
});

test("view:terminals with Terminals shown is idempotent: same state, no layout ops", () => {
  const prev = S({ pages: ["usage"] });
  const next = reduce(prev, { type: "view", id: "terminals" });
  assert.equal(next, prev);
  assert.deepEqual(layoutOps(prev, next, CAPS), []);
});

test("toggle-side folds and unfolds; the main area is untouched", () => {
  const a = reduce(S({ page: "usage" }), { type: "toggle-side" });
  assert.equal(a.collapsed, true);
  assert.equal(a.page, "usage");
  assert.equal(reduce(a, { type: "toggle-side" }).collapsed, false);
});

test("focus-change while a page is shown returns to Terminals and keeps pages; without a page, no change", () => {
  const next = reduce(S({ page: "dashboard", pages: ["dashboard", "usage"], focus: { space: "a", tab: "1" } }), { type: "focus-change" });
  assert.equal(next.page, null);
  assert.equal(next.focus, null);
  assert.deepEqual(next.pages, ["dashboard", "usage"]);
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

test("layoutOps: a side key from a collapsed page reopens and picks, the page stays", () => {
  const prev = S({ side: "spaces", page: "dashboard", collapsed: true });
  const next = reduce(prev, { type: "view", id: "inbox" });
  assert.deepEqual(layoutOps(prev, next, CAPS), [
    ["layout.select", { stack: "sidebar-body", child: "inbox" }],
    ["layout.show", { id: "sidebar" }],
  ]);
});

test("stateFromLayout: the picks of the tree", () => {
  assert.deepEqual(stateFromLayout(tree({ body: "prs", views: "usage", hidden: true })),
    { side: "prs", git: "prs", page: "usage", pages: ["usage"], collapsed: true, focus: null });
});

test("stateFromLayout keeps git and pages from prev; an unlisted views pick is appended", () => {
  const prev = S({ side: "tasks", git: "prs", pages: ["dashboard"] });
  const a = stateFromLayout(tree({ body: "tasks" }), prev);
  assert.equal(a.git, "prs");
  assert.deepEqual(a.pages, ["dashboard"]);
  const b = stateFromLayout(tree({ body: "tasks", views: "skills" }), prev);
  assert.equal(b.page, "skills");
  assert.deepEqual(b.pages, ["dashboard", "skills"]);
  const c = stateFromLayout(tree({ body: "tasks", views: "dashboard" }), prev);
  assert.deepEqual(c.pages, ["dashboard"]);
});

test("stateFromLayout: a Git panel picked outside the rail becomes the last Git side", () => {
  assert.equal(stateFromLayout(tree({ body: "prs" }), S({ side: "changes", git: "changes" })).git, "prs");
  assert.equal(stateFromLayout(tree({ body: "changes" }), S({ side: "prs", git: "prs" })).git, "changes");
});

test("edge: stateFromLayout with rail.state ({side, git} only) or junk as prev", () => {
  // After a restart: rail.state says Files, the layout says the changes panel.
  const a = stateFromLayout(tree({ body: "changes" }), { side: "files", git: "prs" });
  assert.equal(a.side, "files");
  assert.equal(a.git, "prs");
  assert.deepEqual(a.pages, []);
  const b = stateFromLayout(tree({ body: "nosuch" }), { side: "bogus", git: "bogus", pages: "x" });
  assert.equal(b.side, "spaces");
  assert.equal(b.git, "changes");
  assert.deepEqual(b.pages, []);
});

test("stateFromLayout: the changes panel is Files only when Files was picked", () => {
  assert.equal(stateFromLayout(tree({ body: "changes" }), S({ side: "files" })).side, "files");
  assert.equal(stateFromLayout(tree({ body: "changes" }), S({ side: "files", git: "prs" })).git, "prs");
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

test("navView: id is the page or terminals, pages the open page tabs; sameView ignores the time", () => {
  assert.deepEqual(navView(S({ side: "prs", page: "usage", pages: ["dashboard", "usage"] }), 5), {
    id: "usage", side: "prs", collapsed: false, at: 5,
    pages: [
      { id: "dashboard", label: "Dashboard", icon: "mods/dg-nav/icons/dashboard.svg" },
      { id: "usage", label: "Usage", icon: "mods/dg-nav/icons/usage.svg" },
    ],
  });
  assert.equal(navView(S(), 1).id, "terminals");
  assert.deepEqual(navView(S(), 1).pages, []);
  assert.equal(sameView(navView(S(), 1), navView(S(), 2)), true);
  assert.equal(sameView(navView(S(), 1), navView(S({ collapsed: true }), 1)), false);
  assert.equal(sameView(navView(S({ pages: ["usage"] }), 1), navView(S({ pages: ["usage", "skills"] }), 1)), false);
  assert.equal(sameView(navView(S({ pages: ["usage", "skills"] }), 1), navView(S({ pages: ["skills", "usage"] }), 1)), false);
  assert.equal(sameView(undefined, navView(S(), 1)), false);
});

test("tooltipOf: label and key", () => {
  assert.equal(tooltipOf(itemOf("files")), "Files (Ctrl+Space 2)");
  assert.equal(tooltipOf(itemOf("git")), "Git (Ctrl+Space 3)");
  assert.equal(tooltipOf(itemOf("skills")), "Skills (Ctrl+Space 8)");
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

test("spacesBadge: agents.attention.count unless the Spaces panel is on screen", () => {
  assert.equal(spacesBadge({ count: 3 }, { side: "tasks" }), 3);
  assert.equal(spacesBadge({ count: 3 }, S({ side: "tasks" })), 3);
  // Spaces picked, side bar open, Terminals shown: the agents are in view, no pin.
  assert.equal(spacesBadge({ count: 3 }, S({ side: "spaces" })), 0);
  assert.equal(spacesBadge({ count: 3 }, { side: "spaces" }), 0);
  // Collapsed, or a page in front: the pin shows.
  assert.equal(spacesBadge({ count: 3 }, S({ side: "spaces", collapsed: true })), 3);
  assert.equal(spacesBadge({ count: 3 }, S({ side: "spaces", page: "usage", pages: ["usage"] })), 3);
});

test("edge: spacesBadge with a missing agents.attention or state", () => {
  assert.equal(spacesBadge(undefined, S({ side: "tasks" })), 0);
  assert.equal(spacesBadge(null, S({ side: "tasks" })), 0);
  assert.equal(spacesBadge({ count: -1 }, S({ side: "tasks" })), 0);
  assert.equal(spacesBadge({ count: 2 }, undefined), 2);
});

test("a page opened from the rail is a preview: the next page replaces it, leaving keeps it, pin keeps it", () => {
  const a = reduce(S(), { type: "view", id: "usage", focus: { space: "a", tab: "1" } });
  assert.equal(a.preview, "usage");
  const b = reduce(a, { type: "view", id: "skills", focus: { space: "a", tab: "1" } });
  assert.deepEqual(b.pages, ["skills"]);
  assert.equal(b.preview, "skills");
  const gone = reduce(b, { type: "view", id: "terminals" });
  assert.deepEqual(gone.pages, ["skills"]);
  assert.equal(gone.preview, "skills");
  assert.deepEqual(reduce(gone, { type: "view", id: "usage" }).pages, ["usage"]);
  const pinned = reduce(a, { type: "pin-page", id: "usage" });
  assert.equal("preview" in pinned, false);
  assert.deepEqual(reduce(pinned, { type: "view", id: "terminals" }).pages, ["usage"]);
  const c = reduce(pinned, { type: "view", id: "skills" });
  assert.deepEqual(c.pages, ["usage", "skills"]);
  assert.deepEqual(parseCommand("dg-nav.pin-page:usage"), { type: "pin-page", id: "usage" });
});

// Layout B (right panel): the strip `nav` in the tab bar, the tools in `panel` > `panel-body`.
const P = (over = {}) => ({ ...initialState("panel"), ...over });
const panelTree = ({ body = "changes", views = "terminals", hidden = true } = {}) => ({
  id: "root", children: [
    { id: "sidebar", children: [{ id: "brand" }, { id: "sidebar-lists", children: [{ id: "spaces" }, { id: "agents" }] }] },
    { id: "work", children: [
      { id: "topbar", children: [{ id: "tabs" }, { id: "nav" }] },
      { id: "body", children: [
        { id: "views", active: views, children: [] },
        { id: "panel", hidden, children: [{ id: "panel-body", active: body, children: [] }] },
      ] },
      { id: "status" },
    ] },
  ],
});

test("shapeOf: panel with panel-body and nav; rail otherwise", () => {
  assert.equal(shapeOf(panelTree()), "panel");
  assert.equal(shapeOf(tree()), "rail");
  assert.equal(shapeOf({ id: "root", children: [] }), "rail");
  assert.equal(shapeOf(null), "rail");
  // edge: panel-body without the strip node is not the panel layout.
  assert.equal(shapeOf({ id: "root", children: [{ id: "panel", children: [{ id: "panel-body" }] }] }), "rail");
});

test("SHAPES, itemsOf and STRIP_WIDTH: the strip has 8 items without Spaces", () => {
  assert.deepEqual(SHAPES.rail, { stack: "sidebar-body", fold: "sidebar", sides: SIDE_IDS, pages: PAGE_IDS });
  assert.deepEqual(SHAPES.panel, { stack: "panel-body", fold: "panel", sides: ["files", "changes", "prs", "tasks", "inbox", "notes", "skills"], pages: ["dashboard", "usage"] });
  assert.equal(itemsOf("rail"), ITEMS);
  assert.equal(itemsOf(), ITEMS);
  assert.deepEqual(itemsOf("panel").map((i) => i.id), ["files", "git", "tasks", "inbox", "notes", "dashboard", "usage", "skills"]);
  assert.equal(STRIP_WIDTH, 300);
  assert.equal(STRIP_WIDTH, itemsOf("panel").length * 36 + 2 * 6);
});

test("initialState: rail as before; panel on Changes, folded", () => {
  assert.deepEqual(initialState(), { side: "spaces", git: "changes", page: null, pages: [], collapsed: false, focus: null });
  assert.deepEqual(initialState("rail"), initialState());
  assert.deepEqual(initialState("panel"), { side: "changes", git: "changes", page: null, pages: [], collapsed: true, focus: null });
});

test("panel: Files opens the panel on changes; a second Files click folds it", () => {
  const a = reduce(P(), { type: "view", id: "files" }, "panel");
  assert.equal(a.side, "files");
  assert.equal(a.collapsed, false);
  assert.deepEqual(layoutOps(P(), a, CAPS, "panel"), [
    ["layout.select", { stack: "panel-body", child: "changes" }],
    ["layout.show", { id: "panel" }],
  ]);
  const b = reduce(a, { type: "click", id: "files" }, "panel");
  assert.equal(b.collapsed, true);
  assert.deepEqual(layoutOps(a, b, CAPS, "panel"), [["layout.hide", { id: "panel" }]]);
});

test("panel: view:prs selects prs in panel-body; view:dashboard selects in views and leaves the panel", () => {
  const open = P({ side: "changes", collapsed: false });
  const a = reduce(open, { type: "view", id: "prs" }, "panel");
  assert.deepEqual(layoutOps(open, a, CAPS, "panel"), [["layout.select", { stack: "panel-body", child: "prs" }]]);
  const b = reduce(open, { type: "view", id: "dashboard" }, "panel");
  assert.deepEqual(layoutOps(open, b, CAPS, "panel"), [["layout.select", { stack: "views", child: "dashboard" }]]);
  const folded = reduce(P(), { type: "view", id: "dashboard" }, "panel");
  assert.equal(folded.collapsed, true);
  assert.deepEqual(layoutOps(P(), folded, CAPS, "panel"), [["layout.select", { stack: "views", child: "dashboard" }]]);
});

test("edge: panel view:spaces (and a Spaces click) is Terminals: from a page it returns, else no change", () => {
  const onPage = reduce(P({ side: "tasks", collapsed: false }), { type: "view", id: "usage" }, "panel");
  for (const type of ["view", "click"]) {
    const back = reduce(onPage, { type, id: "spaces" }, "panel");
    assert.equal(back.page, null);
    assert.equal(back.side, "tasks");
    assert.deepEqual(layoutOps(onPage, back, CAPS, "panel"), [["layout.select", { stack: "views", child: "terminals" }]]);
  }
  const s = P({ side: "tasks", collapsed: false });
  assert.equal(reduce(s, { type: "view", id: "spaces" }, "panel"), s);
  assert.equal(reduce(s, { type: "click", id: "spaces" }, "panel"), s);
});

test("edge: panel stateFromLayout ignores a Spaces prev side and reads panel hidden", () => {
  const a = stateFromLayout(panelTree({ body: "inbox", hidden: false }), { side: "spaces", git: "prs" });
  assert.equal(a.side, "inbox");
  assert.equal(a.git, "prs");
  assert.equal(a.collapsed, false);
  assert.equal(stateFromLayout(panelTree({ hidden: true })).collapsed, true);
  assert.equal(stateFromLayout(panelTree({ body: "changes" }), { side: "files" }).side, "files");
  assert.equal(stateFromLayout(panelTree({ body: "nosuch" })).side, "changes");
  // The shape is read from the tree unless given.
  assert.equal(stateFromLayout(panelTree({ body: "prs" }), null, "panel").side, "prs");
  // An old .state with Skills picked in `views` reads as Terminals: Skills is no page in `panel`.
  assert.equal(stateFromLayout(panelTree({ views: "skills" })).page, null);
});

test("panel: Skills is a side; pagesOf per shape; itemsOf panel turns Skills into a side", () => {
  assert.equal(SHAPES.panel.sides.at(-1), "skills");
  assert.deepEqual(pagesOf("panel"), ["dashboard", "usage"]);
  assert.equal(pagesOf(), PAGE_IDS);
  assert.equal(pagesOf("rail"), PAGE_IDS);
  assert.deepEqual(itemsOf("panel").map((i) => i.id), ["files", "git", "tasks", "inbox", "notes", "dashboard", "usage", "skills"]);
  assert.equal(itemsOf("panel").find((i) => i.id === "skills").kind, "side");
  assert.equal(itemOf("skills").kind, "page");
});

test("panel: view:notes opens the panel on Notes; a second Notes click folds it", () => {
  const a = reduce(P(), { type: "view", id: "notes" }, "panel");
  assert.equal(a.side, "notes");
  assert.equal(a.collapsed, false);
  assert.deepEqual(layoutOps(P(), a, CAPS, "panel"), [
    ["layout.select", { stack: "panel-body", child: "notes" }],
    ["layout.show", { id: "panel" }],
  ]);
  const b = reduce(a, { type: "click", id: "notes" }, "panel");
  assert.equal(b.collapsed, true);
  assert.deepEqual(layoutOps(a, b, CAPS, "panel"), [["layout.hide", { id: "panel" }]]);
});

test("panel: view:skills opens the panel on Skills, no page; a second Skills click folds it", () => {
  const a = reduce(P(), { type: "view", id: "skills" }, "panel");
  assert.equal(a.side, "skills");
  assert.equal(a.collapsed, false);
  assert.equal(a.page, null);
  assert.deepEqual(a.pages, []);
  assert.deepEqual(layoutOps(P(), a, CAPS, "panel"), [
    ["layout.select", { stack: "panel-body", child: "skills" }],
    ["layout.show", { id: "panel" }],
  ]);
  const b = reduce(a, { type: "click", id: "skills" }, "panel");
  assert.equal(b.collapsed, true);
  assert.deepEqual(layoutOps(a, b, CAPS, "panel"), [["layout.hide", { id: "panel" }]]);
  const d = reduce(a, { type: "view", id: "dashboard" }, "panel");
  assert.equal(d.page, "dashboard");
  assert.deepEqual(d.pages, ["dashboard"]);
});

test("edge: rail view:skills still opens a page tab", () => {
  const a = reduce(S(), { type: "view", id: "skills" });
  assert.equal(a.page, "skills");
  assert.deepEqual(a.pages, ["skills"]);
  assert.equal(a.side, "spaces");
  assert.deepEqual(layoutOps(S(), a), [["layout.select", { stack: "views", child: "skills" }]]);
});

test("edge: stateFromLayout reads Skills as a panel side; a rail prev side skills falls back", () => {
  assert.equal(stateFromLayout(panelTree({ body: "skills", hidden: false })).side, "skills");
  assert.equal(stateFromLayout(tree({ body: "prs" }), { side: "skills" }).side, "prs");
  assert.equal(stateFromLayout(tree({ body: "nosuch" }), { side: "skills" }).side, "spaces");
});

test("hiddenOf and visibleItems: ids from style.settings.navHidden, in ITEMS order", () => {
  assert.deepEqual(hiddenOf({ navHidden: ["usage", "spaces"] }), ["spaces", "usage"]);
  assert.equal(visibleItems("panel", ["skills"]).length, 7);
  assert.deepEqual(visibleItems("rail", ["git", "usage"]).map((i) => i.id), ["spaces", "files", "tasks", "inbox", "notes", "dashboard", "skills"]);
});

test("edge: hiddenOf of nothing, a non-array or unknown ids is []; visibleItems rail with none hidden is ITEMS", () => {
  for (const raw of [null, undefined, {}, { navHidden: "x" }, { navHidden: ["settings", "nope"] }]) assert.deepEqual(hiddenOf(raw), []);
  assert.deepEqual(visibleItems("rail", []), ITEMS);
  assert.deepEqual(visibleItems(), ITEMS);
});

test("rail defaults: reduce, layoutOps and stateFromLayout give what they did before", () => {
  const s = S({ side: "tasks" });
  assert.deepEqual(reduce(s, { type: "view", id: "spaces" }, "rail"), reduce(s, { type: "view", id: "spaces" }));
  assert.equal(reduce(s, { type: "view", id: "spaces" }).side, "spaces");
  // The rail does not re-select on unfold.
  assert.deepEqual(layoutOps(S({ collapsed: true }), S(), CAPS, "rail"), [["layout.show", { id: "sidebar" }]]);
  assert.deepEqual(stateFromLayout(tree({ body: "prs" }), null, "rail"), stateFromLayout(tree({ body: "prs" })));
  assert.equal(stateFromLayout(tree({ body: "nosuch" })).side, "spaces");
});

// The chat layout: the rail's nodes, `sidebar-body` with a `chat` child, no pages.
const chatTree = ({ body = "chat", views = "terminals", hidden = false } = {}) => ({
  id: "root", children: [
    { id: "rail" },
    { id: "sidebar", hidden, children: [{ id: "sidebar-body", active: body, children: [{ id: "chat" }, { id: "changes" }, { id: "prs" }, { id: "tasks" }] }] },
    { id: "work", children: [{ id: "views", active: views, children: [{ id: "terminals" }] }] },
  ],
});
const C = (over = {}) => ({ ...initialState("chat"), ...over });

test("chat: shapeOf gives chat for sidebar-body > chat; a chat node elsewhere is still rail", () => {
  assert.equal(shapeOf(chatTree()), "chat");
  assert.equal(shapeOf({ id: "root", children: [{ id: "x", children: [{ id: "chat" }] }, { id: "sidebar-body", children: [] }] }), "rail");
});

test("chat: SHAPES.chat, itemsOf chat ids chat, files, git, tasks; Chat icon and key 1", () => {
  assert.deepEqual(SHAPES.chat, { stack: "sidebar-body", fold: "sidebar", sides: ["chat", "files", "changes", "prs", "tasks"], pages: [] });
  assert.equal(itemsOf("chat"), CHAT_ITEMS);
  assert.deepEqual(itemsOf("chat").map((i) => i.id), ["chat", "files", "git", "tasks"]);
  assert.deepEqual(CHAT_ITEMS[0], { id: "chat", label: "Chat", kind: "side", key: 1, icon: "mods/dg-nav/icons/chat.svg" });
  assert.ok(!ITEMS.some((i) => i.id === "chat"));
  assert.deepEqual(visibleItems("chat", ["git"]).map((i) => i.id), ["chat", "files", "tasks"]);
  assert.deepEqual(pagesOf("chat"), []);
});

test("chat: initialState is Chat, open; panelOf leaves chat as is", () => {
  assert.deepEqual(initialState("chat"), { side: "chat", git: "changes", page: null, pages: [], collapsed: false, focus: null });
  assert.equal(panelOf("chat"), "chat");
});

test("chat: view:files selects changes in sidebar-body; view:chat comes back", () => {
  const a = reduce(C(), { type: "view", id: "files" }, "chat");
  assert.equal(a.side, "files");
  assert.deepEqual(layoutOps(C(), a, CAPS, "chat"), [["layout.select", { stack: "sidebar-body", child: "changes" }]]);
  const b = reduce(a, { type: "view", id: "chat" }, "chat");
  assert.equal(b.side, "chat");
  assert.deepEqual(layoutOps(a, b, CAPS, "chat"), [["layout.select", { stack: "sidebar-body", child: "chat" }]]);
});

test("chat: view:usage, view:ports, view:spaces and view:inbox change nothing", () => {
  const s = C({ side: "tasks" });
  for (const id of ["usage", "skills", "ports", "spaces", "inbox"]) {
    assert.equal(reduce(s, { type: "view", id }, "chat"), s, id);
    assert.equal(reduce(s, { type: "click", id }, "chat"), s, id);
  }
});

test("chat: a click on Chat with Chat shown folds the side bar", () => {
  const a = reduce(C(), { type: "click", id: "chat" }, "chat");
  assert.equal(a.collapsed, true);
  assert.deepEqual(layoutOps(C(), a, CAPS, "chat"), [["layout.hide", { id: "sidebar" }]]);
});

test("chat: stateFromLayout reads chat, Files over Changes from prev, and a views pick as Terminals", () => {
  assert.equal(stateFromLayout(chatTree()).side, "chat");
  assert.equal(stateFromLayout(chatTree({ body: "changes" }), { side: "files" }).side, "files");
  assert.equal(stateFromLayout(chatTree({ body: "nosuch" }), { side: "spaces" }).side, "chat");
  assert.equal(stateFromLayout(chatTree({ views: "usage" })).page, null);
  assert.equal(stateFromLayout(chatTree({ hidden: true })).collapsed, true);
});

test("chatBadge: sel null sums every machine; a named sel is that machine's count", () => {
  const map = { "": 2, vps: 3 };
  assert.equal(chatBadge(map, null), 5);
  assert.equal(chatBadge(map, undefined), 5);
  assert.equal(chatBadge(map, "vps"), 3);
  assert.equal(chatBadge(map, ""), 2);
  assert.equal(chatBadge(map, "lab"), 0);
  assert.equal(chatBadge(undefined, null), 0);
  assert.equal(chatBadge({ "": -1, vps: "x" }, null), 0);
});

// Placements (compose.js): trees built from a preset with some fields changed.
const placed = (name, over = {}, place = {}) => ({ ...PRESETS[name], ...over, place: { ...PRESETS[name].place, ...place } });
// The tree after layout ops, as Herdr applies them: select sets a stack's active, show/hide its hidden.
function applyOps(tree, ops) {
  const t = structuredClone(tree);
  for (const [command, args] of ops) {
    if (command === "layout.select") findNode(t, args.stack).active = args.child;
    else if (command === "layout.show") findNode(t, args.id).hidden = false;
    else if (command === "layout.hide") findNode(t, args.id).hidden = true;
  }
  return t;
}

test("featuresOf: every placement opens each panel where it sits", () => {
  const cases = [
    PRESETS.workbench, PRESETS.rail, PRESETS.chat,
    placed("rail", {}, { git: "right" }),
    placed("workbench", { nav: "rail" }),
    placed("rail", { nav: "railR" }),
    placed("rail", { nav: "off" }),
    placed("workbench", {}, { home: "right", git: "left" }),
    placed("chat", { header: true, server: "top", profile: "top", buttons: "foot" }),
  ];
  for (const o of cases) {
    const tree = compose(o);
    const f = featuresOf(tree);
    const label = JSON.stringify(o);
    const init = initialState(f);
    // The presets' files read as their start state (with two side bars shown, the read side may differ).
    if (Object.values(PRESETS).includes(o)) assert.deepEqual(stateFromLayout(tree, null, f), init, `${label}: the file reads as the start state`);
    for (const id of [f.home, ...f.sides]) {
      const next = reduce(init, { type: "view", id }, f);
      const ops = layoutOps(init, next, CAPS, f);
      const after = applyOps(tree, ops);
      if (id === f.home && !f.where.home.stack) {
        // The home is its side bar's only node: its key is Terminals, the side stays.
        assert.equal(next.side, init.side, label);
        assert.deepEqual(ops, [], label);
        continue;
      }
      const w = f.where[id === f.home ? "home" : panelOf(next.side)];
      assert.ok(w, `${label} ${id}`);
      assert.notEqual(findNode(after, w.fold).hidden, true, `${label} ${id}: fold shown`);
      if (w.stack) assert.equal(findNode(after, w.stack).active, id === f.home ? findNode(tree, id).id : panelOf(next.side), `${label} ${id}: selected`);
      for (const [command, args] of ops) {
        assert.ok(command === "layout.select" ? args.stack === w.stack : args.id === w.fold, `${label} ${id}: ${command} ${JSON.stringify(args)} only on its own side bar`);
      }
      const back = stateFromLayout(after, next, f);
      assert.equal(back.side, next.side, `${label} ${id}: read back`);
      assert.equal(back.collapsed, false, `${label} ${id}: read back open`);
    }
    for (const id of f.pages) {
      const next = reduce(init, { type: "view", id }, f);
      assert.deepEqual(layoutOps(init, next, CAPS, f), [["layout.select", { stack: "views", child: id }]], `${label} ${id}`);
    }
  }
});

test("featuresOf matches the string shapes", () => {
  for (const [x, s] of [["rail", "rail"], ["chat", "chat"]]) {
    const tree = compose(PRESETS[x]);
    const f = featuresOf(tree);
    assert.deepEqual(itemsOf(f), itemsOf(s), x);
    assert.deepEqual(initialState(f), initialState(s), x);
    assert.deepEqual(pagesOf(f), pagesOf(s), x);
    assert.equal(shapeOf(tree), s, x);
  }
  // The Workbench preset has the right column, so it is custom features, not the old panel strip.
  assert.equal(shapeOf(compose(PRESETS.workbench)), "custom");
  // A placement that is no preset is custom; features say where things sit.
  const right = compose(placed("rail", { nav: "railR" }));
  assert.equal(shapeOf(right), "custom");
  assert.equal(featuresOf(right).nav, "railR");
  assert.equal(featuresOf(compose(placed("rail", { nav: "off" }))).nav, "off");
  const chatTop = featuresOf(compose(placed("chat", { header: true, server: "top", profile: "top", buttons: "foot" })));
  assert.equal(chatTop.server, "head");
  assert.equal(chatTop.profile, "head");
  assert.equal(chatTop.buttons, "foot");
  assert.equal(featuresOf(compose(PRESETS.workbench)).server, "list");
  assert.equal(featuresOf(compose(PRESETS.workbench)).profile, "list");
  assert.equal(featuresOf(compose(PRESETS.workbench)).buttons, "rail");
  // A folded side bar is a click, not a layout change.
  const folded = compose(PRESETS.rail);
  findNode(folded, "sidebar").hidden = true;
  assert.equal(featuresOf(folded).leftStart, "hide");
  assert.equal(featuresKey(featuresOf(folded)), featuresKey(featuresOf(compose(PRESETS.rail))));
  assert.notEqual(featuresKey(featuresOf(right)), featuresKey(featuresOf(compose(PRESETS.rail))));
});

test("workbench preset starts on changes, folded, and the fold key acts on the right panel", () => {
  const tree = compose(PRESETS.workbench);
  const f = featuresOf(tree);
  const init = initialState(f);
  assert.deepEqual(init, { side: "changes", git: "changes", page: null, pages: [], collapsed: true, focus: null });
  // The start dg-nav reads from the window is the same.
  assert.deepEqual(stateFromLayout(tree, null, f), init);
  const a = reduce(init, { type: "toggle-side" }, f);
  assert.deepEqual(layoutOps(init, a, CAPS, f), [
    ["layout.select", { stack: "panel-body", child: "changes" }],
    ["layout.show", { id: "panel" }],
  ]);
  // edge: a second toggle folds the panel, never the side bar.
  const b = reduce(a, { type: "toggle-side" }, f);
  assert.deepEqual(layoutOps(a, b, CAPS, f), [["layout.hide", { id: "panel" }]]);
});

test("two side bars: opening one leaves the other as is", () => {
  const tree = compose(placed("rail", {}, { tasks: "right" }));
  const f = featuresOf(tree);
  assert.deepEqual(f.where.tasks, { stack: "panel-body", fold: "panel" });
  const init = initialState(f);
  assert.equal(init.side, "spaces");
  const next = reduce(init, { type: "view", id: "tasks" }, f);
  const ops = layoutOps(init, next, CAPS, f);
  assert.deepEqual(ops, [["layout.select", { stack: "panel-body", child: "tasks" }], ["layout.show", { id: "panel" }]]);
  // Both folds visible, the right stack on tasks: tasks is shown.
  const both = applyOps(tree, ops);
  assert.equal(findNode(both, "sidebar").hidden, undefined);
  const s = stateFromLayout(both, null, f);
  assert.equal(s.side, "tasks");
  assert.equal(s.collapsed, false);
  // Back to a left side: select and show on the left, nothing on the panel.
  const files = reduce(next, { type: "view", id: "files" }, f);
  assert.deepEqual(layoutOps(next, files, CAPS, f), [["layout.select", { stack: "sidebar-body", child: "changes" }], ["layout.show", { id: "sidebar" }]]);
  // edge: the right fold hidden gives the left stack's active.
  const left = applyOps(both, [["layout.hide", { id: "panel" }], ["layout.select", { stack: "sidebar-body", child: "prs" }]]);
  const l = stateFromLayout(left, null, f);
  assert.equal(l.side, "prs");
  assert.equal(l.collapsed, false);
});

test("a lone left item opens by its fold only", () => {
  const tree = compose(placed("workbench", {}, { home: "right", tasks: "left", git: "right", inbox: "right" }));
  const f = featuresOf(tree);
  assert.deepEqual(f.where.tasks, { stack: null, fold: "sidebar" });
  assert.deepEqual(f.where.home, { stack: "panel-body", fold: "panel" });
  const init = initialState(f);
  assert.equal(init.side, "spaces");
  assert.equal(init.collapsed, false);
  const next = reduce(init, { type: "view", id: "tasks" }, f);
  assert.deepEqual(layoutOps(init, next, CAPS, f), [["layout.show", { id: "sidebar" }]]);
  // The fold key then folds that side bar.
  const folded = reduce(next, { type: "toggle-side" }, f);
  assert.deepEqual(layoutOps(next, folded, CAPS, f), [["layout.hide", { id: "sidebar" }]]);
});

test("view:chat and view:spaces both open the home list", () => {
  for (const name of ["chat", "rail"]) {
    const f = featuresOf(compose(PRESETS[name]));
    const s = { ...initialState(f), side: "tasks" };
    for (const id of ["spaces", "chat"]) {
      const next = reduce(s, { type: "view", id }, f);
      assert.equal(next.side, f.home, `${name} ${id}`);
      assert.deepEqual(layoutOps(s, next, CAPS, f), [["layout.select", { stack: "sidebar-body", child: f.home }]], `${name} ${id}`);
    }
  }
  // edge: the Workbench home has no stack: both keys go to Terminals.
  const f = featuresOf(compose(PRESETS.workbench));
  assert.equal(f.where.home.stack, null);
  const onPage = reduce(initialState(f), { type: "view", id: "usage" }, f);
  for (const id of ["spaces", "chat"]) {
    const next = reduce(onPage, { type: "view", id }, f);
    assert.equal(next.page, null);
    assert.equal(next.side, "changes");
    assert.deepEqual(layoutOps(onPage, next, CAPS, f), [["layout.select", { stack: "views", child: "terminals" }]]);
  }
});

test("an item placed off is not shown", () => {
  const f = featuresOf(compose(placed("rail", {}, { inbox: "off", usage: "off" })));
  assert.deepEqual(itemsOf(f).map((i) => i.id), ["spaces", "files", "git", "tasks", "notes", "dashboard", "skills"]);
  assert.equal(f.where.inbox, undefined);
  // edge: its view: command leaves the state unchanged.
  const s = { ...initialState(f), side: "tasks" };
  assert.equal(reduce(s, { type: "view", id: "inbox" }, f), s);
  assert.equal(reduce(s, { type: "view", id: "usage" }, f), s);
  const chat = featuresOf(compose(PRESETS.chat));
  assert.deepEqual(itemsOf(chat).map((i) => i.id), ["chat", "files", "git", "tasks"]);
  assert.equal(reduce(s, { type: "view", id: "skills" }, chat), s);
  // No icons: no item is drawn, the keys still open the panels.
  const off = featuresOf(compose(placed("rail", { nav: "off" })));
  assert.deepEqual(itemsOf(off).map((i) => i.id), ["files", "git", "tasks", "inbox", "notes", "dashboard", "usage", "skills"]);
  assert.equal(reduce(initialState(off), { type: "view", id: "tasks" }, off).side, "tasks");
});

test("the home icon shows only when the home shares its side bar with a panel", () => {
  const ids = (o) => itemsOf(featuresOf(compose(o))).map((i) => i.id);
  assert.ok(!ids(PRESETS.workbench).includes("spaces"), "home alone on the left, panels on the right");
  assert.ok(ids(PRESETS.rail).includes("spaces"), "rail: panels share the left side bar");
  assert.equal(ids(PRESETS.chat)[0], "chat");
  assert.ok(ids({ ...PRESETS.workbench, place: { ...PRESETS.workbench.place, home: "right" } }).includes("spaces"));
});

test("hostParts: what each host draws", () => {
  const f = (o) => featuresOf(compose(o));
  assert.deepEqual(hostParts(f(PRESETS.chat), "rail", false), { settings: true, profile: true, server: true, plus: false });
  assert.deepEqual(hostParts(f({ ...PRESETS.workbench, buttons: "foot" }), "foot", false), { settings: true, profile: false, server: false, plus: true });
  const spacesRail = f({ ...PRESETS.rail, server: "rail", profile: "rail" });
  assert.deepEqual(hostParts(spacesRail, "rail", false), { settings: true, profile: true, server: false, plus: true });
  assert.deepEqual(hostParts(spacesRail, "rail", true), { settings: true, profile: true, server: true, plus: false });
  assert.deepEqual(hostParts(f({ ...PRESETS.workbench, buttons: "foot" }), "rail", true), { settings: false, profile: false, server: false, plus: false });
  assert.deepEqual(hostParts(f({ ...PRESETS.rail, profile: "rail" }), "rail", true), { settings: true, profile: true, server: false, plus: true });
  const chatSplit = f({ ...PRESETS.chat, server: "foot", buttons: "rail" });
  assert.deepEqual(hostParts(chatSplit, "foot", false), { settings: false, profile: false, server: true, plus: false });
  assert.deepEqual(hostParts(chatSplit, "rail", false), { settings: true, profile: true, server: false, plus: true });
});

test("rowActs: one main row without icons", () => {
  const f = (tree) => featuresOf(tree);
  const chatOff = compose({ ...PRESETS.chat, nav: "off", server: "top", profile: "top" });
  assert.ok(findNode(chatOff, "sidebar-head") && findNode(chatOff, "sidebar-foot"));
  assert.equal(rowActs(f(chatOff), "foot"), true);
  assert.equal(rowActs(f(chatOff), "head"), false);
  const chatRail = compose({ ...PRESETS.chat, nav: "rail", server: "top", profile: "top" });
  assert.equal(rowActs(f(chatRail), "foot"), false);
  assert.equal(rowActs(f(chatRail), "head"), false);
  // An old Spaces tree with one unmarked head row and no icons: that row acts, as before.
  const old = compose({ ...PRESETS.workbench, nav: "off" });
  const strip = (n) => {
    if (!Array.isArray(n.children)) return;
    n.children = n.children.filter((c) => c.id !== "sidebar-foot" && c.id !== "rail");
    n.children.forEach(strip);
  };
  strip(old);
  findNode(old, "spaces").children.unshift({ id: "sidebar-head", type: "block", size: { px: 36 }, content: { mod: "dg-nav", props: { part: "head" } } });
  assert.equal(rowActs(f(old), "head"), true);
  assert.equal(rowActs(f(old), "foot"), false);
});
