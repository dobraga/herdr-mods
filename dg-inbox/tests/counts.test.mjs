import { test } from "node:test";
import assert from "node:assert/strict";
import { inboxCounts } from "../mods/dg-inbox/counts.js";

// Rows as buildItems makes them: section 0 is "needs you now".
const item = (over) => ({ key: "k", group: "prs", section: 0, seen: false, dismissed: false, profile: null, ...over });

test("inboxCounts: needsYou counts unseen section-0 rows and open asks, alerts counts every card", () => {
  const items = [item({ key: "a", group: "asks" }), item({ key: "b" }), item({ key: "c", seen: true }), item({ key: "d", section: 1 })];
  const alerts = [{ id: "usage:x:" }, { id: "disk:low:" }, { id: "waiting:a:1" }, { id: "idle:b:2" }];
  assert.deepEqual(inboxCounts({ items, alerts }), { needsYou: 2, alerts: 4 });
});

test("inboxCounts: no items and no alerts, or alerts not an array", () => {
  assert.deepEqual(inboxCounts({ items: [], alerts: [] }), { needsYou: 0, alerts: 0 });
  assert.deepEqual(inboxCounts({ items: [], alerts: undefined }), { needsYou: 0, alerts: 0 });
  assert.deepEqual(inboxCounts({ items: [] , alerts: null }), { needsYou: 0, alerts: 0 });
});

test("inboxCounts: only the shape {needsYou, alerts}, a dismissed row is not counted", () => {
  const r = inboxCounts({ items: [item({ dismissed: true })], alerts: [] });
  assert.deepEqual(Object.keys(r).sort(), ["alerts", "needsYou"]);
  assert.equal(r.needsYou, 0);
});
