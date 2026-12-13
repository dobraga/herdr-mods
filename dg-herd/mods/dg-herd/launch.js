// What the new-agent popover runs, as pure functions (no herdr import): the agent key aliases, the chat flag from
// herdr-chat's state.json, the model choices and `launchSpec`, which turns the form into one [command, args] for run().

const ALIAS = { "claude-code": "claude", antigravity: "agy" }; // the ALIAS of dg-new-tab/mods/dg-new-tab/model.js
export const norm = (k) => ALIAS[k] ?? k;

// herdr-chat's providers (~/.config/herdr-app/mods/new-chat/main.js): the agents that can open as a chat tab.
export const CHAT_PROVIDERS = ["claude", "codex", "agy"];

// The text of data/herdr-chat/state.json to the chat flag: true unless it says `"enabled": false`
// (a missing file, unreadable text or no boolean `enabled` count as on, as in dg-settings).
export function readChatEnabled(text) {
  if (text == null) return true;
  try {
    const v = JSON.parse(text);
    return typeof v?.enabled === "boolean" ? v.enabled : true;
  } catch {
    return true;
  }
}

// Models the popover offers; claude only (ids of dg-settings/mods/dg-settings/agent-models.js). Other agents: default only.
export const MODELS = {
  claude: [["claude-fable-5-2", "Fable 5.2"], ["claude-opus-5-5", "Opus 5.5"], ["claude-sonnet-5-5", "Sonnet 5.5"], ["claude-haiku-5-5", "Haiku 5.5"]],
};
export const modelsOf = (key) => MODELS[norm(key)] ?? [];
export const modelLabel = (key, id) => modelsOf(key).find(([i]) => i === id)?.[1] ?? null;
export const modelArgs = (key, id) => (id && modelLabel(key, id) ? ["--model", id] : []);

// Chat mode: herdr-chat is on, the project is on this computer, the agent is a chat provider and the project is an existing space.
export const chatMode = ({ enabled, machine, key, isSpace }) => Boolean(enabled) && !machine && CHAT_PROVIDERS.includes(key) && Boolean(isSpace);

// "c-" and 8 hex chars, the chat id of the launcher's own call. `rand` returns [0, 1).
export function chatId(rand = Math.random) {
  let s = "";
  for (let i = 0; i < 8; i++) s += Math.floor(rand() * 16).toString(16);
  return `c-${s}`;
}

// input = { agentKey, agent, modelId, prompt, spaceId, folder, otherFolder, sel, stateText }; returns [command, args].
export function launchSpec(input, rand = Math.random) {
  const { agent, modelId, spaceId, folder, otherFolder, sel, stateText } = input;
  const key = norm(input.agentKey);
  const machine = sel || "";
  const isSpace = Boolean(spaceId) && otherFolder == null;
  if (chatMode({ enabled: readChatEnabled(stateText), machine, key, isSpace })) {
    return ["tab.new", { name: key, space: spaceId, mod: "chat", props: { chat: chatId(rand), provider: key, cwd: folder } }];
  }
  const args = modelArgs(key, modelId);
  const label = args.length ? modelLabel(key, modelId) : null;
  const base = agent?.name ?? key;
  const name = label ? `${base} · ${label}` : base;
  const argv = [...(agent?.run ?? []), ...args];
  const task = String(input.prompt ?? "").trim();
  const common = { argv, ...(task ? { task } : {}) };
  if (isSpace) return ["tab.new", { name, space: spaceId, ...common }];
  return ["space.new", { folder: otherFolder, machine, ...common }];
}
