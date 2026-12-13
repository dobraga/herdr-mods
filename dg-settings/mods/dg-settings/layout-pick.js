// Which dg-workbench layout is shown, and the name of its sibling (pure; mods cannot import each other, so this copies dg-nav's rule).

const find = (node, id) => {
  if (!node || typeof node !== "object") return null;
  if (node.id === id) return node;
  for (const c of node.children ?? []) {
    const f = find(c, id);
    if (f) return f;
  }
  return null;
};

const DEFAULT = "dg-workbench-layout";

// "panel" (nodes panel-body and nav), "chat" (nodes chat and rail), "rail" (node rail), else null.
export function layoutShape(tree) {
  if (find(tree, "panel-body") && find(tree, "nav")) return "panel";
  if (find(tree, "chat") && find(tree, "rail")) return "chat";
  if (find(tree, "rail")) return "rail";
  return null;
}

// The layout name to switch to for `shape`: rail = name + "-rail", chat = name + "-chat", panel = the plain name; a legacy "-panel" name counts as its base.
export function layoutTarget(name, shape) {
  const base = String(name || DEFAULT).replace(/-(rail|panel|chat)$/, "");
  if (shape === "chat") return base + "-chat";
  return shape === "rail" ? base + "-rail" : base;
}
