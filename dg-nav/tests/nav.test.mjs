import { test } from "node:test";
import assert from "node:assert/strict";
import {
  VIEWS, VIEW_IDS, DEFAULT_SECTIONS, defaults, normalize, parseNav, serializeNav,
  toggleFold, moveSection, moveItem, renameSection, addSection, deleteSection,
  rows, navHeight, viewOfCommand, parseCommand, applyCommand, viewOrder, stepView, usageCritical, inboxBadge,
} from "../mods/dg-nav/nav.js";

const ids = (m) => m.sections.map((s) => s.id);
const items = (m) => m.sections.map((s) => s.items);

test("VIEWS: the eight views in decision 2's order", () => {
  assert.deepEqual(VIEW_IDS, ["terminals", "changes", "prs", "tasks", "inbox", "dashboard", "usage", "skills"]);
  for (const v of VIEWS) assert.ok(v.label && v.icon, v.id);
});

test("defaults normalize to themselves: Work, Agents, Insights", () => {
  const m = normalize({ version: 1, sections: DEFAULT_SECTIONS });
  assert.deepEqual(m, defaults());
  assert.deepEqual(m.sections.map((s) => s.name), ["Work", "Agents", "Insights"]);
  assert.deepEqual(items(m), [["terminals", "changes", "prs", "tasks"], ["inbox", "dashboard"], ["usage", "skills"]]);
  assert.ok(m.sections.every((s) => s.folded === false));
});

test("defaults() is a fresh copy each time", () => {
  const a = defaults();
  a.sections[0].items.push("x");
  assert.deepEqual(defaults().sections[0].items, ["terminals", "changes", "prs", "tasks"]);
});

test("normalize drops unknown ids and duplicates, appends missing views to the last section", () => {
  const m = normalize({ version: 1, sections: [
    { id: "a", name: "A", folded: true, items: ["prs", "nope", "prs", "terminals"] },
    { id: "b", name: "B", items: ["usage", 7, "terminals"] },
  ] });
  assert.deepEqual(ids(m), ["a", "b"]);
  assert.equal(m.sections[0].folded, true);
  assert.equal(m.sections[1].folded, false);
  assert.deepEqual(m.sections[0].items, ["prs", "terminals"]);
  assert.deepEqual(m.sections[1].items, ["usage", "changes", "tasks", "inbox", "dashboard", "skills"]);
});

test("normalize keeps terminals present when it is missing everywhere", () => {
  const m = normalize({ sections: [{ id: "a", name: "A", items: ["changes"] }] });
  assert.ok(m.sections.some((s) => s.items.includes("terminals")));
  assert.equal(m.sections.flatMap((s) => s.items).length, VIEW_IDS.length);
});

test("normalize: bad sections are skipped, duplicate section ids too, an empty name gets a default", () => {
  const m = normalize({ sections: [null, { id: "" }, { id: "a", name: "  ", items: [] }, { id: "a", name: "Again", items: ["prs"] }] });
  assert.deepEqual(ids(m), ["a"]);
  assert.equal(m.sections[0].name, "Section");
  assert.deepEqual(m.sections[0].items, VIEW_IDS);
});

test("normalize: no usable section gives the defaults", () => {
  assert.deepEqual(normalize(null), defaults());
  assert.deepEqual(normalize({ sections: [] }), defaults());
  assert.deepEqual(normalize({ sections: "x" }), defaults());
  assert.deepEqual(normalize([]), defaults());
});

test("parseNav: a broken JSON file gives the defaults", () => {
  assert.deepEqual(parseNav("{not json"), defaults());
  assert.deepEqual(parseNav(""), defaults());
  assert.deepEqual(parseNav(null), defaults());
  assert.deepEqual(parseNav("42"), defaults());
});

test("serializeNav and parseNav round-trip, with version 1", () => {
  const m = toggleFold(moveItem(defaults(), "usage", "work"), "agents");
  const text = serializeNav(m);
  assert.equal(JSON.parse(text).version, 1);
  assert.ok(text.endsWith("\n"));
  assert.deepEqual(parseNav(text), m);
});

test("moveItem moves a view between sections", () => {
  const m = moveItem(defaults(), "usage", "work");
  assert.deepEqual(items(m), [["terminals", "changes", "prs", "tasks", "usage"], ["inbox", "dashboard"], ["skills"]]);
  assert.deepEqual(moveItem(defaults(), "usage", "insights"), defaults(), "same section: unchanged");
  assert.deepEqual(moveItem(defaults(), "nope", "work"), defaults());
  assert.deepEqual(moveItem(defaults(), "usage", "nope"), defaults());
});

test("a fold changes navHeight; folding twice gives it back", () => {
  const m = defaults();
  const h = navHeight(m);
  const folded = toggleFold(m, "work");
  assert.equal(folded.sections[0].folded, true);
  assert.ok(navHeight(folded) < h);
  assert.equal(navHeight(toggleFold(folded, "work")), h);
});

test("rows: section headers, then the items of unfolded sections; narrow shows icons only, no headers", () => {
  const r = rows(toggleFold(defaults(), "agents"));
  assert.deepEqual(r.map((x) => x.kind === "section" ? `#${x.id}` : x.id),
    ["#work", "terminals", "changes", "prs", "tasks", "#agents", "#insights", "usage", "skills"]);
  const n = rows(toggleFold(defaults(), "agents"), true);
  assert.ok(n.every((x) => x.kind !== "section"));
  assert.deepEqual(n.filter((x) => x.kind === "item").map((x) => x.id), VIEW_IDS);
  assert.equal(n.filter((x) => x.kind === "sep").length, 2);
});

test("navHeight is the sum of its rows plus padding, and narrow differs", () => {
  const m = defaults();
  assert.ok(navHeight(m) > 0 && Number.isInteger(navHeight(m)));
  assert.notEqual(navHeight(m, true), navHeight(m, false));
});

test("moveSection up and down, stops at the ends", () => {
  assert.deepEqual(ids(moveSection(defaults(), "agents", -1)), ["agents", "work", "insights"]);
  assert.deepEqual(ids(moveSection(defaults(), "agents", 1)), ["work", "insights", "agents"]);
  assert.deepEqual(ids(moveSection(defaults(), "work", -1)), ["work", "agents", "insights"]);
  assert.deepEqual(ids(moveSection(defaults(), "insights", 1)), ["work", "agents", "insights"]);
});

test("renameSection trims; an empty name changes nothing", () => {
  assert.equal(renameSection(defaults(), "work", "  Code ").sections[0].name, "Code");
  assert.deepEqual(renameSection(defaults(), "work", "   "), defaults());
});

test("addSection puts an empty section after the given one with a fresh id", () => {
  const m = addSection(defaults(), "work", "Review");
  assert.deepEqual(m.sections.map((s) => s.name), ["Work", "Review", "Agents", "Insights"]);
  assert.deepEqual(m.sections[1].items, []);
  assert.ok(!["work", "agents", "insights"].includes(m.sections[1].id));
  const m2 = addSection(m, "work", "");
  assert.equal(m2.sections[1].name, "New section");
  assert.notEqual(m2.sections[1].id, m.sections[1].id);
  assert.equal(addSection(defaults(), "nope", "X").sections.at(-1).name, "X", "unknown anchor: at the end");
});

test("an empty section survives normalize (it is the user's)", () => {
  const m = addSection(defaults(), "work", "Review");
  assert.deepEqual(normalize(m), m);
});

test("deleteSection moves its items to the section above (below for the first)", () => {
  const m = deleteSection(defaults(), "agents");
  assert.deepEqual(ids(m), ["work", "insights"]);
  assert.deepEqual(m.sections[0].items, ["terminals", "changes", "prs", "tasks", "inbox", "dashboard"]);
  const first = deleteSection(defaults(), "work");
  assert.deepEqual(ids(first), ["agents", "insights"]);
  assert.deepEqual(first.sections[0].items, ["terminals", "changes", "prs", "tasks", "inbox", "dashboard"], "on top of the section below");
});

test("terminals cannot be deleted: its section's delete keeps it, the last section stays", () => {
  let m = defaults();
  m = deleteSection(m, "work");
  m = deleteSection(m, "agents");
  assert.deepEqual(ids(m), ["insights"]);
  assert.ok(m.sections[0].items.includes("terminals"));
  assert.deepEqual(deleteSection(m, "insights"), m, "the last section is never deleted");
  assert.equal(m.sections[0].items.length, VIEW_IDS.length);
});

test("viewOfCommand: view:usage -> usage, with or without the mod prefix; unknown -> null", () => {
  assert.equal(viewOfCommand("view:usage"), "usage");
  assert.equal(viewOfCommand("dg-nav.view:usage"), "usage");
  assert.equal(viewOfCommand("view:terminals"), "terminals");
  assert.equal(viewOfCommand("view:nope"), null);
  assert.equal(viewOfCommand("view:"), null);
  assert.equal(viewOfCommand("toggle-split"), null);
  assert.equal(viewOfCommand(undefined), null);
});

test("parseCommand splits op and args on the first colons; names keep their colons", () => {
  assert.deepEqual(parseCommand("dg-nav.toggle-split"), { op: "toggle-split", args: [] });
  assert.deepEqual(parseCommand("move-item:usage:work"), { op: "move-item", args: ["usage", "work"] });
  assert.deepEqual(parseCommand("rename:work:A: b"), { op: "rename", args: ["work", "A: b"] });
  assert.deepEqual(parseCommand("add-section:work:New: one"), { op: "add-section", args: ["work", "New: one"] });
});

test("applyCommand runs the model ops; view commands give null", () => {
  const m = defaults();
  assert.equal(applyCommand(m, "fold:work").sections[0].folded, true);
  assert.deepEqual(ids(applyCommand(m, "section-down:work")), ["agents", "work", "insights"]);
  assert.deepEqual(ids(applyCommand(m, "section-up:agents")), ["agents", "work", "insights"]);
  assert.equal(applyCommand(m, "rename:work:Code").sections[0].name, "Code");
  assert.equal(applyCommand(m, "add-section:work:Review").sections[1].name, "Review");
  assert.deepEqual(ids(applyCommand(m, "delete-section:agents")), ["work", "insights"]);
  assert.deepEqual(applyCommand(m, "move-item:usage:work").sections[0].items.at(-1), "usage");
  assert.equal(applyCommand(m, "view:usage"), null);
  assert.equal(applyCommand(m, "toggle-split"), null);
  assert.equal(applyCommand(m, "bogus:1"), null);
});

test("stepView walks the nav order and wraps", () => {
  const m = moveItem(defaults(), "terminals", "insights");
  assert.deepEqual(viewOrder(m), ["changes", "prs", "tasks", "inbox", "dashboard", "usage", "skills", "terminals"]);
  assert.equal(stepView(m, "changes", 1), "prs");
  assert.equal(stepView(m, "terminals", 1), "changes");
  assert.equal(stepView(m, "changes", -1), "terminals");
  assert.equal(stepView(m, "nope", 1), "changes");
});

test("badges: inbox count and usage critical, safe on missing data", () => {
  assert.equal(inboxBadge({ needsYou: 3, asks: 1 }), 3);
  assert.equal(inboxBadge(undefined), 0);
  assert.equal(inboxBadge({ needsYou: "x" }), 0);
  assert.equal(usageCritical(undefined), false);
  assert.equal(usageCritical({ usage: null }), false);
  assert.equal(usageCritical({ usage: [{ level: "warn" }] }), false);
  assert.equal(usageCritical({ usage: [{ level: "ok" }, { level: "critical" }] }), true);
});
