import { test, expect } from "bun:test";
import { limited, isBusy, isLimitError, NO_SLOT } from "../mods/dg-changes/exec-limit.js";

const LIMIT_MSG = "`herdr.exec`: 16 execs are running already";
const tick = () => new Promise((r) => setTimeout(r, 0));
const flush = async () => { for (let i = 0; i < 5; i++) await tick(); };

function fake() {
  const calls = [];
  const exec = (cmd, args, opts) => new Promise((resolve, reject) => calls.push({ cmd, args, opts, resolve, reject }));
  return { exec, calls };
}

test("never more than max run at once, and the rest start FIFO", async () => {
  const { exec, calls } = fake();
  const run = limited(exec, { max: 2, random: () => 0 });
  const ps = [1, 2, 3, 4].map((n) => run("c", [String(n)]));
  await flush();
  expect(calls.map((c) => c.args[0])).toEqual(["1", "2"]);
  calls[0].resolve("a");
  await flush();
  expect(calls.map((c) => c.args[0])).toEqual(["1", "2", "3"]);
  calls[1].resolve("b");
  await flush();
  expect(calls.map((c) => c.args[0])).toEqual(["1", "2", "3", "4"]);
  calls[2].resolve("c");
  calls[3].resolve("d");
  expect(await Promise.all(ps)).toEqual(["a", "b", "c", "d"]);
});

test("each machine has its own slots", async () => {
  const { exec, calls } = fake();
  const run = limited(exec, { max: 1, random: () => 0 });
  run("c", ["1"], { on: "A" });
  run("c", ["2"], { on: "B" });
  run("c", ["3"], { on: "A" });
  await flush();
  expect(calls.map((c) => c.args[0])).toEqual(["1", "2"]);
});

test("the same exec always gets the same limiter", () => {
  const { exec } = fake();
  expect(limited(exec)).toBe(limited(exec));
});

test("a refused call is retried after the lent timer, then succeeds", async () => {
  const { exec, calls } = fake();
  const run = limited(exec, { max: 4, random: () => 0, backoff: 200 });
  const waits = [];
  run.useSleep((ms) => { waits.push(ms); return Promise.resolve(); });
  const p = run("c", ["x"]);
  await flush();
  calls[0].reject(new Error(LIMIT_MSG));
  await flush();
  expect(waits).toEqual([200]);
  expect(calls.length).toBe(2);
  calls[1].resolve("ok");
  expect(await p).toBe("ok");
});

test("retries stop after the configured number and reject with the busy error", async () => {
  const { exec, calls } = fake();
  const run = limited(exec, { retries: 2, random: () => 0, backoff: 10 });
  const waits = [];
  run.useSleep((ms) => { waits.push(ms); return Promise.resolve(); });
  const p = run("c", []);
  const out = p.catch((e) => e);
  for (let i = 0; i < 3; i++) { await flush(); calls[i].reject(new Error(LIMIT_MSG)); }
  const e = await out;
  expect(isBusy(e)).toBe(true);
  expect(waits).toEqual([10, 20]);
  expect(calls.length).toBe(3);
});

test("with no timer lent, a refused call is not retried", async () => {
  const { exec, calls } = fake();
  const run = limited(exec, { random: () => 0 });
  const p = run("c", []).catch((e) => e);
  await flush();
  calls[0].reject(new Error(LIMIT_MSG));
  expect(isLimitError(await p)).toBe(true);
  expect(calls.length).toBe(1);
});

test("other errors are not retried", async () => {
  const { exec, calls } = fake();
  const run = limited(exec, { random: () => 0 });
  run.useSleep(() => Promise.resolve());
  const p = run("c", []).catch((e) => e);
  await flush();
  calls[0].reject(new Error("boom"));
  expect((await p).message).toBe("boom");
  expect(calls.length).toBe(1);
});

test("a timer that never settles loses only that call; its slot is free meanwhile", async () => {
  const { exec, calls } = fake();
  const run = limited(exec, { max: 1, random: () => 0 });
  run.useSleep(() => new Promise(() => {}));
  run("c", ["1"]);
  const second = run("c", ["2"]);
  await flush();
  calls[0].reject(new Error(LIMIT_MSG));
  await flush();
  expect(calls.length).toBe(2);
  calls[1].resolve("two");
  expect(await second).toBe("two");
});

test("a timer that throws rejects only that call, with the busy error", async () => {
  const { exec, calls } = fake();
  const run = limited(exec, { random: () => 0 });
  run.useSleep(() => { throw new Error("no timer"); });
  const p = run("c", []).catch((e) => e);
  await flush();
  calls[0].reject(new Error(LIMIT_MSG));
  expect(isBusy(await p)).toBe(true);
});

test("the oldest lent timer is used, and giving it back falls to the next", async () => {
  const { exec, calls } = fake();
  const run = limited(exec, { random: () => 0, backoff: 1 });
  const used = [];
  const off1 = run.useSleep(() => { used.push(1); return Promise.resolve(); });
  run.useSleep(() => { used.push(2); return Promise.resolve(); });
  run("c", ["a"]);
  await flush();
  calls[0].reject(new Error(LIMIT_MSG));
  await flush();
  off1();
  run("c", ["b"]);
  await flush();
  calls[2].reject(new Error(LIMIT_MSG));
  await flush();
  expect(used).toEqual([1, 2]);
});

test("a call that waited longer than `wait` in the queue is refused as no free slot", async () => {
  const { exec, calls } = fake();
  let t = 0;
  const run = limited(exec, { max: 1, wait: 1000, now: () => t, random: () => 0 });
  run("c", ["1"]);
  const second = run("c", ["2"]).catch((e) => e);
  await flush();
  t = 5000;
  calls[0].resolve("x");
  const e = await second;
  expect(e.message.startsWith(NO_SLOT)).toBe(true);
  expect(isBusy(e)).toBe(true);
  expect(isLimitError(e)).toBe(false);
  expect(calls.length).toBe(1);
});

test("isBusy and isLimitError", () => {
  expect(isLimitError(new Error(LIMIT_MSG))).toBe(true);
  expect(isLimitError(LIMIT_MSG)).toBe(true);
  expect(isBusy(new Error("nope"))).toBe(false);
  expect(isBusy(undefined)).toBe(false);
});

test("click calls start before queued background calls", async () => {
  const { exec, calls } = fake();
  const run = limited(exec, { max: 1, random: () => 0 });
  run("c", ["a"]); run("c", ["b"]); run("c", ["c"]);
  await flush();
  run.user("c", ["u"]);
  await flush();
  expect(calls.map((c) => c.args[0])).toEqual(["a"]);
  calls[0].resolve("x");
  await flush();
  expect(calls.map((c) => c.args[0])).toEqual(["a", "u"]);
  calls[1].resolve("x");
  await flush();
  calls[2].resolve("x");
  await flush();
  expect(calls.map((c) => c.args[0])).toEqual(["a", "u", "b", "c"]);
});

test("click calls keep their own order", async () => {
  const { exec, calls } = fake();
  const run = limited(exec, { max: 1, random: () => 0 });
  run("c", ["a"]);
  run.user("c", ["u1"]); run.user("c", ["u2"]);
  await flush();
  calls[0].resolve("x");
  await flush();
  calls[1].resolve("x");
  await flush();
  expect(calls.map((c) => c.args[0])).toEqual(["a", "u1", "u2"]);
});

test("a click call is retried on the busy error like any other", async () => {
  const { exec, calls } = fake();
  const run = limited(exec, { max: 1, random: () => 0, backoff: 5 });
  run.useSleep(() => Promise.resolve());
  const p = run.user("c", ["u"]);
  await flush();
  calls[0].reject(new Error(LIMIT_MSG));
  await flush();
  expect(calls.length).toBe(2);
  calls[1].resolve("ok");
  expect(await p).toBe("ok");
});

test("a retried background call goes behind queued click calls", async () => {
  const { exec, calls } = fake();
  const run = limited(exec, { max: 1, random: () => 0, backoff: 5 });
  let release;
  run.useSleep(() => new Promise((r) => { release = r; }));
  run("c", ["a"]);
  await flush();
  calls[0].reject(new Error(LIMIT_MSG));
  await flush();
  run.user("c", ["u"]);
  await flush();
  expect(calls.map((c) => c.args[0])).toEqual(["a", "u"]);
  calls[1].resolve("x");
  await flush();
  release();
  await flush();
  expect(calls.map((c) => c.args[0])).toEqual(["a", "u", "a"]);
});

test("run.user shares the slots of run", async () => {
  const { exec, calls } = fake();
  const run = limited(exec, { max: 1, random: () => 0 });
  run("c", ["a"]);
  run.user("c", ["u"]);
  await flush();
  expect(calls.map((c) => c.args[0])).toEqual(["a"]);
  calls[0].resolve("x");
  await flush();
  expect(calls.map((c) => c.args[0])).toEqual(["a", "u"]);
});
