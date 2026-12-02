#!/usr/bin/env node
// Claude Code SubagentStart/SubagentStop hook for dg-agents.
// Records native sub-agents per Herdr terminal (HC_TERMINAL_ID) so the mod can draw them.
// State: ~/.claude/herdr-subagents/<terminal>/<agentId>.json, merged into index.json.
const fs = require("fs");
const os = require("os");
const path = require("path");

const root = path.join(os.homedir(), ".claude", "herdr-subagents");
const terminal = process.env.HC_TERMINAL_ID;
if (process.argv[2] === "view") view();
else {
  let raw = "";
  process.stdin.on("data", (c) => (raw += c));
  process.stdin.on("end", () => {
    try {
      run(JSON.parse(raw || "{}"));
    } catch {}
    process.stdout.write("{}\n");
  });
}

// `view <file> <agent|shell> [record]`: follow a sub-agent transcript (or a shell's output) as
// readable lines. The mod runs it in a helper terminal and peeks it. Stays open 10 min after the record says done.
function view() {
  const [, , , file, kind, rec] = process.argv;
  const c = (n, t) => `\x1b[${n}m${t}\x1b[0m`;
  const short = (v, n) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
  let task = false;
  // Markdown as ANSI: headings, code fences and `code`, **bold**, quotes; line breaks kept.
  const inline = (t) => t.replace(/`([^`]+)`/g, (_, x) => `\x1b[33m${x}\x1b[0m`).replace(/\*\*([^*]+)\*\*/g, (_, x) => `\x1b[1m${x}\x1b[0m`);
  const md = (text) => {
    let code = false;
    return String(text).split("\n").map((l) => {
      if (/^\s*```/.test(l)) { code = !code; return c(2, l.trim() || "```"); }
      if (code) return c(33, "  " + l);
      const h = l.match(/^(#{1,6})\s+(.*)/);
      if (h) return c(h[1].length === 1 ? "1;36" : "1;34", `${h[1]} ${h[2]}`);
      if (/^\s*>/.test(l)) return c(2, l);
      if (/^\s*\|/.test(l)) return c(2, l);
      return inline(l);
    });
  };
  const fmt = (ln) => {
    if (kind === "shell") return [ln];
    let o; try { o = JSON.parse(ln); } catch { return []; }
    const m = o.message?.content;
    if (o.type === "user" && !task && typeof m === "string") { task = true; return [c(1, "Task: ") + short(m, 600), ""]; }
    if (!Array.isArray(m)) return [];
    return m.flatMap((b) => {
      if (o.type === "assistant" && b.type === "text" && b.text) return [...md(b.text), ""];
      // A background agent hands its report over through this tool: show it as text.
      if (b.type === "tool_use" && b.name === "SubagentHandback" && b.input?.message) return [c(2, "-- report --"), ...md(b.input.message), ""];
      if (b.type === "tool_result" && /Report delivered/.test(JSON.stringify(b.content))) return [];
      if (b.type === "tool_use") return [c(36, `> ${b.name}`) + "  " + short(b.input?.command ?? b.input?.file_path ?? b.input?.pattern ?? b.input?.description ?? JSON.stringify(b.input), 200)];
      if (b.type === "tool_result") return [c(2, "    " + short(Array.isArray(b.content) ? b.content.map((x) => x.text ?? "").join(" ") : b.content, 200))];
      return [];
    });
  };
  let pos = 0, buf = "", first = true, ended = false;
  const done = () => { try { return JSON.parse(fs.readFileSync(rec, "utf8")).status === "done"; } catch { return Boolean(rec) && kind !== "shell"; } };
  const tick = () => {
    let st; try { st = fs.statSync(file); } catch { return console.log(c(2, "(waiting for output)")); }
    if (st.size < pos) pos = 0;
    let skip = false;
    if (first && st.size > 262144) { pos = st.size - 262144; skip = true; }
    first = false;
    if (st.size > pos) {
      const fd = fs.openSync(file, "r");
      const b = Buffer.alloc(st.size - pos);
      fs.readSync(fd, b, 0, b.length, pos);
      fs.closeSync(fd);
      pos = st.size;
      const lines = (buf + b.toString("utf8")).split("\n");
      buf = lines.pop();
      if (skip) lines.shift();
      for (const l of lines) for (const o of fmt(l)) console.log(o);
    }
    // Stay open after the agent ends so the peek can still be read; a viewer nobody closes exits later.
    if (kind !== "shell" && !ended && done()) {
      ended = true;
      console.log(c(2, "-- finished (this view closes in 10 min) --"));
      setTimeout(() => process.exit(0), 10 * 60 * 1000);
    }
  };
  tick();
  setInterval(tick, 700);
}

function description(p) {
  // <session>.jsonl -> <session>/subagents/agent-<id>.meta.json (best effort)
  try {
    const dir = (p.transcript_path || "").replace(/\.jsonl$/, "");
    return JSON.parse(fs.readFileSync(path.join(dir, "subagents", `agent-${p.agent_id}.meta.json`), "utf8")).description || "";
  } catch {
    return "";
  }
}

function run(p) {
  if (process.env.DG_AGENTS_DEBUG) fs.appendFileSync(path.join(root, "debug.log"), JSON.stringify(p) + "\n");
  if (!terminal || !p.agent_id) return;
  const dir = path.join(root, terminal);
  const file = path.join(dir, `${p.agent_id}.json`);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(root, "script.path"), __filename); // so the mod can start the viewer
  // The main turn ends with a SubagentStop that has no agent_type; its background_tasks
  // is the live list of this session's background shells.
  if (p.hook_event_name === "SubagentStop" && !p.agent_type && Array.isArray(p.background_tasks)) {
    const shells = p.background_tasks.filter((b) => b.type === "shell" && b.status === "running")
      .map((b) => ({ agentId: `shell-${b.id}`, kind: "shell", type: "shell", description: b.description || b.command || "shell", file: path.join(path.dirname(p.scratchpad_dir || ""), "tasks", `${b.id}.output`), status: "working", startedAt: Date.now(), endedAt: null }));
    fs.writeFileSync(path.join(dir, "shells.list"), JSON.stringify(shells));
    return rebuild();
  }
  let prev = {};
  try { prev = JSON.parse(fs.readFileSync(file, "utf8")); } catch {}
  // A Stop with no Start and no agent_type isn't a sub-agent we saw run (it showed up as a ghost "agent" row).
  if (!p.agent_type && !prev.startedAt) return;
  const stop = p.hook_event_name === "SubagentStop";
  const now = Date.now();
  const rec = {
    agentId: p.agent_id,
    type: p.agent_type || prev.type || "agent",
    description: description(p) || prev.description || "",
    status: stop ? "done" : "working",
    file: p.transcript_path ? path.join(p.transcript_path.replace(/\.jsonl$/, ""), "subagents", `agent-${p.agent_id}.jsonl`) : prev.file || "",
    startedAt: prev.startedAt || now,
    endedAt: stop ? now : null,
  };
  fs.writeFileSync(file + ".tmp", JSON.stringify(rec));
  fs.renameSync(file + ".tmp", file);
  rebuild();
}

// index.json: { <terminal>: [records] }, dropping entries finished over 5 min ago.
function rebuild() {
  const out = {};
  const cutoff = Date.now() - 5 * 60 * 1000;
  for (const t of fs.readdirSync(root, { withFileTypes: true })) {
    if (!t.isDirectory()) continue;
    let recs = [];
    try { recs = JSON.parse(fs.readFileSync(path.join(root, t.name, "shells.list"), "utf8")); } catch {}
    for (const f of fs.readdirSync(path.join(root, t.name))) {
      if (!f.endsWith(".json")) continue; // agent records; shells.list is skipped
      const fp = path.join(root, t.name, f);
      try {
        const r = JSON.parse(fs.readFileSync(fp, "utf8"));
        if (r.endedAt && r.endedAt < cutoff) fs.unlinkSync(fp);
        else recs.push(r);
      } catch {}
    }
    if (recs.length) out[t.name] = recs;
  }
  const idx = path.join(root, "index.json");
  fs.writeFileSync(idx + ".tmp", JSON.stringify(out));
  fs.renameSync(idx + ".tmp", idx);
}
