// notify-send arguments for a toast. Pure.
const URGENCY = { error: "critical", warning: "normal", success: "normal", info: "low" };
const EXPIRE_MS = { error: 0, warning: 8000, success: 5000, info: 4000 };

/** The argv for `notify-send`, or null when the toast has no text. `--` precedes the text so a title starting with "-" is not read as an option. */
export function notifyArgs(data, homeDir) {
  const title = String(data?.title ?? "").trim();
  const body = String(data?.body ?? "").trim();
  if (!title && !body) return null;
  const level = data?.level ?? "info";
  const expire = EXPIRE_MS[level] ?? 5000;
  const args = ["--app-name=Herdr", `--urgency=${URGENCY[level] ?? "normal"}`, `--icon=${homeDir}/.local/share/herdr-app/herdr-app.svg`];
  if (expire > 0) args.push(`--expire-time=${expire}`);
  args.push("--", title || "Herdr");
  if (body) args.push(body);
  return args;
}
