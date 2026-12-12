import { test, expect } from "bun:test";
import { prAttention, prTotals } from "../mods/dg-status-bar/pr-attention.js";

const sum = (o) => ({ total: 0, mine: 0, review: 0, failingCi: 0, changesRequested: 0, configured: true, ...o });
const pr = (profileId, o = {}) => ({ profileId, isMine: false, isReviewRequested: false, ciState: "success", reviewState: "none", ...o });

// work: 3 PRs (one review, one failing CI AND changes requested); home: 2 PRs (one failing CI)
const fixture = {
  summaryByProfile: {
    work: sum({ total: 3, mine: 2, review: 1, failingCi: 1, changesRequested: 1 }),
    home: sum({ total: 2, mine: 2, failingCi: 1 }),
  },
  prs: [
    pr("work", { isReviewRequested: true }),
    pr("work", { isMine: true, ciState: "failure", reviewState: "changes_requested" }),
    pr("work", { isMine: true }),
    pr("home", { isMine: true, ciState: "failure" }),
    pr("home", { isMine: true }),
  ],
};

test("prTotals returns the six fields for a profile", () => {
  expect(prTotals(fixture, "work")).toEqual({ total: 3, mine: 2, review: 1, failingCi: 1, changesRequested: 1, configured: true });
});

test("prTotals sums all profiles when the profile is null or unknown", () => {
  const all = { total: 5, mine: 4, review: 1, failingCi: 2, changesRequested: 1, configured: true };
  expect(prTotals(fixture, null)).toEqual(all);
  expect(prTotals(fixture, "ghost")).toEqual(all);
});

test("prTotals: configured is any configured profile; absent state gives zeros", () => {
  const f = { summaryByProfile: { a: sum({ configured: false }), b: sum({ total: 1, configured: true }) } };
  expect(prTotals(f).configured).toBe(true);
  expect(prTotals({ summaryByProfile: { a: sum({ configured: false }) } }).configured).toBe(false);
  for (const s of [null, undefined, {}, { prs: [] }]) {
    expect(prTotals(s, "work")).toEqual({ total: 0, mine: 0, review: 0, failingCi: 0, changesRequested: 0, configured: false });
  }
});

test("prAttention counts a PR with failing CI and changes requested once", () => {
  const a = prAttention(fixture, "work");
  expect(a).toEqual({ attention: 2, total: 3, review: 1, failingCi: 1, changesRequested: 1 });
});

test("prAttention scopes to the profile, and covers all profiles when null", () => {
  expect(prAttention(fixture, "home").attention).toBe(1);
  expect(prAttention(fixture, null).attention).toBe(3);
});

test("prAttention without forge.state.prs is the largest total", () => {
  const { prs, ...bare } = fixture;
  expect(prAttention(bare, "work").attention).toBe(1);
  expect(prAttention(bare, null).attention).toBe(2);
});

test("empty or missing forge.state gives zeros", () => {
  for (const s of [null, undefined, {}, { prs: [] }]) {
    expect(prAttention(s, "work")).toEqual({ attention: 0, total: 0, review: 0, failingCi: 0, changesRequested: 0 });
  }
});

test("prAttention and prTotals agree on whether a PR needs you", () => {
  for (const profile of ["work", "home", null]) {
    const t = prTotals(fixture, profile);
    const a = prAttention(fixture, profile);
    expect(a.review).toBe(t.review);
    expect(a.failingCi).toBe(t.failingCi);
    expect(a.changesRequested).toBe(t.changesRequested);
    expect(a.attention > 0).toBe(t.review > 0 || t.failingCi > 0 || t.changesRequested > 0);
  }
});
