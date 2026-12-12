import { test } from "node:test";
import assert from "node:assert/strict";
import { parseLsof, parseSs, parseCwds, ownerOf, groupPorts, scanMachine } from "../mods/dg-ports/scan.js";

const LSOF = ["p200", "cvite", "n[::1]:5173", "p100", "cnode", "n*:3000", "n*:3000", "p100", "n127.0.0.1:3000"].join("\n");

test("parseLsof: one entry per pid:port, sorted by port, with name and bind", () => {
  const r = parseLsof(LSOF);
  assert.deepEqual(r, [
    { pid: 100, port: 3000, name: "node", bind: "*" },
    { pid: 200, port: 5173, name: "vite", bind: "[::1]" },
  ]);
});

test("parseSs: ss -ltnpH lines give the same shape", () => {
  const text = [
    'LISTEN 0 511 127.0.0.1:5173 0.0.0.0:* users:(("node",pid=123,fd=20))',
    'LISTEN 0 4096 *:3000 *:* users:(("bun",pid=45,fd=7))',
  ].join("\n");
  assert.deepEqual(parseSs(text), [
    { pid: 45, port: 3000, name: "bun", bind: "*" },
    { pid: 123, port: 5173, name: "node", bind: "127.0.0.1" },
  ]);
});

test("ownerOf picks the deeper root; groupPorts puts a port under its space", () => {
  const owners = [{ id: "a", root: "/repo" }, { id: "b", root: "/repo/app" }];
  assert.equal(ownerOf("/repo/app/web", owners), "b");
  assert.equal(ownerOf("/repo/other", owners), "a");
  const g = groupPorts([{ pid: 1, port: 3000, name: "node", bind: "*" }], new Map([[1, "/repo/app/web"]]), owners);
  assert.deepEqual(g, { bySpace: { b: [{ port: 3000, pid: 1, name: "node", bind: "*" }] }, external: [] });
});

test("edge: a prefix without / is no owner, an unknown folder is external, empty text is []", () => {
  assert.equal(ownerOf("/repo-other", [{ id: "a", root: "/repo" }]), null);
  assert.equal(ownerOf(null, [{ id: "a", root: "/repo" }]), null);
  const g = groupPorts([{ pid: 1, port: 80, name: "nginx", bind: "*" }], new Map(), [{ id: "a", root: "/repo" }]);
  assert.equal(g.external.length, 1);
  assert.deepEqual(g.bySpace, {});
  assert.deepEqual(parseLsof(""), []);
  assert.deepEqual([...parseCwds("p1\nn/x\np2\nn")], [[1, "/x"]]);
});

test("scanMachine: a rejected lsof falls back to ss and /proc, and tags machine and reachable", async () => {
  const calls = [];
  const exec = async (cmd, args) => {
    calls.push(cmd);
    if (cmd === "lsof") throw new Error("not installed");
    if (cmd === "ss") return { code: 0, stdout: 'LISTEN 0 5 127.0.0.1:5173 0.0.0.0:* users:(("node",pid=12,fd=3))\n', stderr: "" };
    if (cmd === "sh") return { code: 0, stdout: "p12\nn/repo/app\n", stderr: "" };
    throw new Error(`unexpected ${cmd}`);
  };
  const ctx = { owners: [{ id: "s1", root: "/repo" }], cwdCache: new Map(), rootCache: new Map() };
  const r = await scanMachine(exec, null, ctx);
  assert.deepEqual(r, { bySpace: { s1: [{ port: 5173, pid: 12, name: "node", bind: "127.0.0.1", machine: null, reachable: true }] }, external: [] });
  assert.ok(calls.includes("ss") && calls.includes("sh"));
  const other = await scanMachine(exec, "box", { ...ctx, cwdCache: new Map() });
  assert.equal(other.bySpace.s1[0].reachable, false);
  assert.equal(other.bySpace.s1[0].machine, "box");
});
