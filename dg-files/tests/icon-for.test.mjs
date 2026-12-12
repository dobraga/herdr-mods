import { test } from "node:test";
import assert from "node:assert/strict";
import { iconFor } from "../mods/dg-files/icon-for.js";

test("iconFor: names that are Object.prototype members get the default icon", () => {
  for (const n of ["constructor", "__proto__", "toString", "a.constructor"]) {
    assert.equal(typeof iconFor(n, false, false), "string", n);
    assert.equal(typeof iconFor(n, true, false), "string", n);
  }
});
