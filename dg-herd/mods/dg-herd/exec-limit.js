// exec-limit.js: at most `max` exec calls of this mod run at once on each machine; the others wait their turn (FIFO).
// Herdr's core refuses a call while 16 run on that machine, counting every mod ("`herdr.exec`: 16 execs are running already"),
// so a call refused that way is tried again after a short wait, when a view lent its timer (useSleep).
// run.user(...): a click call; it waits only behind earlier click calls, never behind queued background calls.
// Source of truth: dg-changes/mods/dg-changes/exec-limit.js. The copies in other mods are byte-identical (dg-changes/tests/exec-limit-copies.test.js).

export const LIMIT = { max: 4, retries: 4, backoff: 200, wait: 20000 };
export const NO_SLOT = "exec-limit: no free slot";

const text = (e) => String(e?.message ?? e);
export const isLimitError = (e) => /execs are running already/.test(text(e));
// Busy: the core's limit, or this queue's wait ran out. Callers keep what they showed and try again later.
export const isBusy = (e) => isLimitError(e) || text(e).startsWith(NO_SLOT);

const made = new WeakMap();

// limited(exec, opts): a function with exec's signature. The same `exec` always gets the same limiter, so every file
// of a mod shares its slots; opts (max, retries, backoff ms, wait ms, now, random) update its settings.
// run.useSleep((ms) => cx.sleep(ms)) lends a view's timer (the runtime has no setTimeout) and returns the call that
// takes it back; the oldest timer still lent is used. With no timer lent, a refused call is not retried.
// A refused call gives its slot back while it waits, and goes to the front of the queue after the wait, so a timer
// that never settles loses only that call; a timer that throws rejects only that call, with the busy error.
export function limited(exec, opts = {}) {
  let hit = made.get(exec);
  if (!hit) {
    const cfg = { ...LIMIT, now: () => Date.now(), random: Math.random };
    const lanes = new Map();
    const sleepers = [];
    const next = (lane) => {
      while (lane.running < cfg.max && lane.queue.length) {
        const job = lane.queue.shift();
        if (!job.tries && cfg.now() - job.at > cfg.wait) job.reject(new Error(`${NO_SLOT} after ${cfg.wait} ms`));
        else { lane.running++; start(lane, job); }
      }
    };
    const start = async (lane, job) => {
      let value, error, failed = false;
      try { value = await exec(...job.args); } catch (e) { error = e; failed = true; }
      lane.running--;
      const sleep = sleepers[0];
      if (!failed) job.resolve(value);
      else if (isLimitError(error) && job.tries < cfg.retries && sleep) {
        const ms = cfg.backoff * 2 ** job.tries + Math.floor(cfg.random() * cfg.backoff / 2);
        job.tries++;
        new Promise((done) => done(sleep(ms))).then(() => { if (job.user) lane.queue.unshift(job); else { const i = lane.queue.findIndex((j) => !j.user); lane.queue.splice(i < 0 ? lane.queue.length : i, 0, job); } next(lane); }, () => job.reject(error));
      } else job.reject(error);
      next(lane);
    };
    const enqueue = (args, user) => new Promise((resolve, reject) => {
      const key = args[2]?.on || "";
      let lane = lanes.get(key);
      if (!lane) lanes.set(key, (lane = { running: 0, queue: [] }));
      const job = { args, resolve, reject, at: cfg.now(), tries: 0, user };
      if (user) { const i = lane.queue.findIndex((j) => !j.user); lane.queue.splice(i < 0 ? lane.queue.length : i, 0, job); }
      else lane.queue.push(job);
      next(lane);
    });
    const run = (...args) => enqueue(args, false);
    run.user = (...args) => enqueue(args, true);
    run.useSleep = (sleep) => {
      sleepers.push(sleep);
      return () => { const i = sleepers.indexOf(sleep); if (i >= 0) sleepers.splice(i, 1); };
    };
    made.set(exec, (hit = { run, cfg }));
  }
  Object.assign(hit.cfg, opts);
  return hit.run;
}
