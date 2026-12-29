// Runs one thing and reports how it ended (after herdr-automations' internal/runner, MIT, see NOTICE.md).
// Commands run as `sh -c` in the task's folder; prompts run headless through the agent's print mode so their answer
// can be captured and passed to a later step.

export interface Outcome {
  exit_code: number;
  failed: boolean;
  stdout: string;
  stderr: string;
  /** For prompt steps: the agent's answer. */
  response: string;
  seconds: number;
  error?: string;
  timedOut?: boolean;
}

export interface RunOpts {
  cwd: string;
  env?: Record<string, string | undefined>;
  /** Kill the process after this many ms (SIGTERM, then SIGKILL after 5 s). Default 60 minutes. */
  timeoutMs?: number;
  /** Keep at most this many bytes of each stream (the end of it). */
  maxBytes?: number;
  /** Polled while the process runs: once true, its process group is killed. */
  stopped?(): boolean;
}

const DEFAULT_TIMEOUT = 60 * 60_000;

export const humanDuration = (ms: number) => (ms < 60_000 ? `${Math.round(ms / 1000)} seconds` : `${Math.round(ms / 60_000)} minutes`);
const DEFAULT_MAX = 256 * 1024;
const STOP_POLL_MS = 500;
const notStarted = { failed: true, stdout: "", stderr: "", response: "", seconds: 0 };

/** Reads a stream to its end, or until `halt` resolves (the process ended but a background child still holds the pipe). */
async function collect(stream: ReadableStream<Uint8Array> | null | undefined, max: number, halt: Promise<void>): Promise<string> {
  if (!stream) return "";
  const dec = new TextDecoder();
  const reader = stream.getReader();
  let text = "";
  for (;;) {
    const r = await Promise.race([reader.read(), halt.then(() => null)]);
    if (r === null) { reader.cancel().catch(() => {}); break; }
    if (r.done) break;
    text += dec.decode(r.value, { stream: true });
    if (text.length > max * 2) text = text.slice(-max); // bounded memory; the end is what matters
  }
  text += dec.decode();
  return text.length > max ? text.slice(-max) : text;
}

/** Spawn env: PATH always ends with the user bin dirs, since a run started from a GUI/service process may lack them (that is where `claude` lives). */
export function spawnEnv(extra?: Record<string, string | undefined>, base: Record<string, string | undefined> = process.env): Record<string, string> {
  const env = { ...base, ...extra } as Record<string, string>;
  const home = env.HOME;
  if (home) {
    const have = (env.PATH ?? "").split(":");
    const add = [`${home}/.local/bin`, `${home}/.bun/bin`].filter((d) => !have.includes(d));
    env.PATH = [...have.filter(Boolean), ...add].join(":");
  }
  return env;
}

export async function runArgv(argv: string[], opts: RunOpts): Promise<Outcome> {
  const started = Date.now();
  const max = opts.maxBytes ?? DEFAULT_MAX;
  let proc: ReturnType<typeof Bun.spawn>;
  if (opts.stopped?.()) return { ...notStarted, exit_code: 130, error: "stopped" };
  try {
    // detached: the command leads its own process group, so a timeout can kill it and everything it started
    // (killing only the shell would leave a child holding the output pipes open until it ends).
    proc = Bun.spawn(argv, { cwd: opts.cwd, env: spawnEnv(opts.env), stdin: "ignore", stdout: "pipe", stderr: "pipe", detached: true } as any);
  } catch (e) {
    return { exit_code: 127, failed: true, stdout: "", stderr: "", response: "", seconds: 0, error: e instanceof Error ? e.message : String(e) };
  }
  let timedOut = false, stopped = false;
  const killGroup = (sig: NodeJS.Signals) => { try { process.kill(-proc.pid, sig); } catch { try { proc.kill(sig); } catch {} } };
  const end = () => {
    killGroup("SIGTERM");
    setTimeout(() => killGroup("SIGKILL"), 5000).unref?.();
  };
  const timer = setTimeout(() => { if (stopped) return; timedOut = true; end(); }, opts.timeoutMs ?? DEFAULT_TIMEOUT);
  const poll = opts.stopped ? setInterval(() => {
    if (stopped || timedOut || !opts.stopped!()) return;
    stopped = true;
    end();
  }, STOP_POLL_MS) : undefined;
  // Once the process itself has exited, its output pipes get a short grace period: a child it left running in the
  // background keeps them open, and must not make a finished command look hung (or timed out).
  const halt = proc.exited.then(() => new Promise<void>((r) => setTimeout(r, 300)));
  const [stdout, stderr] = await Promise.all([collect(proc.stdout as ReadableStream<Uint8Array>, max, halt), collect(proc.stderr as ReadableStream<Uint8Array>, max, halt)]);
  const code = await proc.exited;
  clearTimeout(timer);
  clearInterval(poll);
  // Whatever outlived the leader goes now: this process may exit before the delayed SIGKILL.
  if (stopped) killGroup("SIGKILL");
  const exit_code = stopped ? 130 : timedOut ? 124 : code;
  return {
    exit_code, failed: exit_code !== 0, stdout, stderr, response: "", seconds: Math.round((Date.now() - started) / 1000),
    ...(stopped ? { error: "stopped" } : {}),
    ...(timedOut ? { timedOut: true, error: `timed out after ${humanDuration(opts.timeoutMs ?? DEFAULT_TIMEOUT)}` } : {}),
  };
}

export const runCommand = (command: string, opts: RunOpts) => runArgv(["sh", "-c", command], opts);

import { HEADLESS, type Permission } from "./agents.ts";

/** Headless argv for an agent's print mode, or null when we do not know how to run that agent without a terminal. */
export function promptArgv(agent: string, prompt: string, model?: string, effort?: string, permission: Permission = "read-only", locked?: boolean): string[] | null {
  return HEADLESS[agent]?.argv(prompt, { model, effort, permission, locked }) ?? null;
}

/** The agent's answer from its JSON print-mode output; falls back to the raw text. */
export function parseAnswer(stdout: string, agent = "claude"): string {
  return (HEADLESS[agent] ?? HEADLESS.claude).read(stdout).answer;
}

export async function runPrompt(step: { agent?: string; model?: string; effort?: string; permission?: Permission; locked?: boolean }, prompt: string, opts: RunOpts): Promise<Outcome> {
  const agent = step.agent ?? "claude";
  const argv = promptArgv(agent, prompt, step.model, step.effort, step.permission, step.locked);
  if (!argv) return { exit_code: 127, failed: true, stdout: "", stderr: "", response: "", seconds: 0, error: `agent "${agent}" has no headless mode here` };
  const o = await runArgv(argv, opts);
  const read = HEADLESS[agent].read(o.stdout);
  const failed = o.failed || Boolean(read.error);
  return { ...o, failed, exit_code: o.failed ? o.exit_code : read.error ? 1 : 0, response: failed ? "" : read.answer, error: o.error ?? read.error };
}
