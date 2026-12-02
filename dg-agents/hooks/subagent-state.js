#!/usr/bin/env node
// Claude Code SubagentStart/SubagentStop hook for dg-agents.
// Records native sub-agents per Herdr terminal (HC_TERMINAL_ID) so the mod can draw them.
// State: ~/.claude/herdr-subagents/<terminal>/<agentId>.json, merged into index.json.
const fs = require("fs");
const os = require("os");
const path = require("path");

const root = path.join(os.homedir(), ".claude", "herdr-subagents");
const terminal = process.env.HC_TERMINAL_ID;
let raw = "";
process.stdin.on("data", (c) => (raw += c));
process.stdin.on("end", () => {
  try {
    run(JSON.parse(raw || "{}"));
  } catch {}
  process.stdout.write("{}\n");
});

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
