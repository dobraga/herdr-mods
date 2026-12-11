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

// "panel" (nodes panel-body and nav), "rail" (node rail), else null.
export function layoutShape(tree) {
  if (find(tree, "panel-body") && find(tree, "nav")) return "panel";
  if (find(tree, "rail")) return "rail";
  return null;
}

// The layout name to switch to for `shape`: B = A's name + "-panel".
export function layoutTarget(name, shape) {
  const base = String(name || DEFAULT).replace(/-panel$/, "");
  return shape === "panel" ? base + "-panel" : base;
}
