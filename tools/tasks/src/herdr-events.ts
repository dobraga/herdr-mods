// Herdr as an event source: `hc events` prints one JSON line per change, and an agent that turns done, blocked or error
// becomes an event. Terminals started by another terminal (sub-agents) are ignored.

import { spawnEnv } from "./runner.ts";
import type { EventInput } from "./events.ts";
import type { Task } from "./tasks.ts";

interface Terminal { cwd?: string; created_ms?: number; parent?: unknown; title?: string; state?: string; status_ms?: number }

const WANTED = new Set(["done", "blocked", "error"]);
const RESTART_MS = 10_000;

/** Whether any hook that is not paused listens to Herdr. */
export const wantsHerdr = (tasks: Task[]) => tasks.some((t) => !t.paused && t.schedule?.on?.source === "herdr");

const terminalOf = (t: any): Terminal => ({ cwd: t?.cwd, created_ms: t?.created_ms, parent: t?.parent, title: t?.status?.title || t?.title, state: t?.status?.state, status_ms: t?.status_ms });

/** Reads the lines of one `hc events` process: a snapshot only fills the table of terminals, later changes can be events. */
export function lineReader(): (line: string) => EventInput | null {
  let terminals = new Map<string, Terminal>();
  return (line) => {
    let j: any;
    try { j = JSON.parse(line); } catch { return null; }
    if (Array.isArray(j?.terminals)) { terminals = new Map(j.terminals.map((t: any) => [t?.address, terminalOf(t)])); return null; }
    if (j?.method !== "event") return null;
    const { type, terminal: address, data } = j.params ?? {};
    if (type === "created") terminals.set(address, terminalOf(data));
    else if (type === "removed") terminals.delete(address);
    const t = type === "status" ? terminals.get(address) : undefined;
    if (!t) return null;
    const state = data?.status?.state;
    // A line can repeat a status for another reason: only a new one counts.
    const changed = state !== t.state || data?.status_ms !== t.status_ms;
    Object.assign(t, { state, status_ms: data?.status_ms, title: data?.status?.title || t.title });
    if (!changed || t.parent || !WANTED.has(state)) return null;
    return { source: "herdr", kind: state, key: `${address}:${t.created_ms}:${t.status_ms}`, title: t.title ?? "", body: data.status.msg ?? "", ref: address, folder: t.cwd ?? "" };
  };
}

/** Runs `hc events` while wanted, restarting it 10 s after it ends. `argv` and `restartMs` are for tests. */
export function herdrWatcher(o: { onEvent(e: EventInput): void; log(msg: string): void; argv?: string[]; restartMs?: number }) {
  let wanted = false;
  let proc: ReturnType<typeof Bun.spawn> | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const retry = () => { if (wanted && !timer) timer = setTimeout(start, o.restartMs ?? RESTART_MS); };
  const fail = (what: string) => o.log(`herdr events: ${what}`);

  async function pump(stream: ReadableStream<Uint8Array>) {
    const readLine = lineReader();
    const dec = new TextDecoder();
    let rest = "";
    for await (const chunk of stream as any) {
      const lines = (rest + dec.decode(chunk, { stream: true })).split("\n");
      rest = lines.pop()!;
      for (const line of lines) {
        try { const event = readLine(line); if (event && wanted) o.onEvent(event); }
        catch (e) { fail(e instanceof Error ? e.message : String(e)); }
      }
    }
  }

  function start() {
    timer = undefined;
    const env = spawnEnv();
    let child: ReturnType<typeof Bun.spawn>;
    try { child = Bun.spawn(o.argv ?? [Bun.which("hc", { PATH: env.PATH }) ?? "hc", "events"], { env, stdin: "ignore", stdout: "pipe", stderr: "ignore" }); }
    catch (e) { fail(e instanceof Error ? e.message : String(e)); retry(); return; }
    proc = child;
    void pump(child.stdout as ReadableStream<Uint8Array>).catch((e) => { fail(String(e)); child.kill(); }).then(() => child.exited).then((code) => {
      if (proc !== child) return; // stopped on purpose
      proc = undefined;
      fail(`hc ended (exit ${code}), restarting`);
      retry();
    });
  }

  return {
    want(on: boolean) {
      if (on === wanted) return;
      wanted = on;
      if (on) return start();
      clearTimeout(timer);
      timer = undefined;
      proc?.kill();
      proc = undefined;
    },
  };
}
