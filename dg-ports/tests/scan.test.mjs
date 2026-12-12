import { test } from "node:test";
import assert from "node:assert/strict";
import { dropIgnored, dropMirrors, parseLsof, parseSs, parseNetstat, parseTasklist, parseCwds, ownerOf, groupPorts, scanMachine } from "../mods/dg-ports/scan.js";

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

test("Windows: netstat LISTENING rows and tasklist names, with no lsof, ss or cwd", async () => {
  const NETSTAT = ["  TCP    127.0.0.1:8000         0.0.0.0:0              LISTENING       12096", "  TCP    127.0.0.1:57113        127.0.0.1:37777        TIME_WAIT       0", "  TCP    [::1]:37777            [::]:0                 LISTENING       24004"].join("\r\n");
  assert.deepEqual(parseNetstat(NETSTAT), [
    { pid: 12096, port: 8000, name: null, bind: "127.0.0.1", win: true },
    { pid: 24004, port: 37777, name: null, bind: "[::1]", win: true },
  ]);
  assert.deepEqual([...parseTasklist('"node.exe","12096","Console","1","40,000 K"\r\n')], [[12096, "node"]]);
  const exec = async (cmd) => {
    if (cmd === "netstat") return { code: 0, stdout: NETSTAT, stderr: "" };
    if (cmd === "tasklist") return { code: 0, stdout: '"node.exe","12096","Console","1","1 K"\r\n"bun.exe","24004","Console","1","1 K"', stderr: "" };
    throw new Error("not installed");
  };
  const r = await scanMachine(exec, null, { owners: [], cwdCache: new Map(), rootCache: new Map() });
  assert.deepEqual(r.external.map((p) => [p.port, p.name, p.win]), [[8000, "node", true], [37777, "bun", true]]);
  // A remote machine without lsof and ss is a failure, not Windows.
  await assert.rejects(scanMachine(exec, "box", { owners: [], cwdCache: new Map(), rootCache: new Map() }));
});

test("Windows: only loopback listeners, not services on every interface", async () => {
  const exec = async (cmd) => {
    if (cmd === "netstat") return { code: 0, stdout: "  TCP 0.0.0.0:135 0.0.0.0:0 LISTENING 900\r\n  TCP [::]:49664 [::]:0 LISTENING 901\r\n  TCP [::1]:5173 [::]:0 LISTENING 12", stderr: "" };
    if (cmd === "tasklist") return { code: 0, stdout: '"node.exe","12","Console","1","1 K"', stderr: "" };
    throw new Error("not installed");
  };
  const r = await scanMachine(exec, null, { owners: [], cwdCache: new Map(), rootCache: new Map() });
  assert.deepEqual(r.external.map((p) => p.port), [5173]);
});

test("dropMirrors: a local ssh port that a machine also holds is dropped; other local ports stay", () => {
  const local = (port, name) => ({ port, pid: 1, name, bind: "127.0.0.1", machine: null });
  const d = { bySpace: { s1: [{ ...local(37517, "claude"), machine: "server" }] }, external: [local(37517, "ssh"), local(8000, "ssh"), local(9333, "brave"), local(37517, "bun")] };
  const r = dropMirrors(d);
  assert.deepEqual(r.external.map((p) => `${p.port}:${p.name}`), ["8000:ssh", "9333:brave", "37517:bun"]);
  assert.equal(r.bySpace.s1.length, 1);
});

test("dropIgnored: case-insensitive substring of the process name, in spaces and other", () => {
  const p = (name) => ({ port: 1, pid: 1, name });
  const r = dropIgnored({ bySpace: { s1: [p("ArmouryCrate.Service")], s2: [p("node")] }, external: [p("RiotClientServices"), p("bun")] }, ["armoury", "riot"]);
  assert.deepEqual(Object.keys(r.bySpace), ["s2"]);
  assert.deepEqual(r.external.map((x) => x.name), ["bun"]);
  assert.deepEqual(dropIgnored({ bySpace: {}, external: [p("a")] }, []).external.length, 1);
});
