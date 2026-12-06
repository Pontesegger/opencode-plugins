export const promptColors = Object.freeze({ background: "#240909", accent: "#FF3333" });
// Very dark reds can quantize to gray; use exact xterm red 52 without RGB.
export const promptColors256 = Object.freeze({ ...promptColors, background: "#5F0000" });

const children = (node) => !node?.isDestroyed && typeof node?.getChildren === "function"
  ? node.getChildren() : [];
const edge = (node, side) => Array.isArray(node?.border)
  && node.border.length === 1 && node.border[0] === side;
const editor = (node) => !node?.isDestroyed && typeof node?.plainText === "string"
  && typeof node?.insertText === "function";
const colorKey = (color) => typeof color?.toInts === "function"
  ? `${color.toInts().join(",")}:${color.meta ?? ""}` : color;

// Host renderables are private API. Keep all assumptions at this boundary and
// decline to tint when the expected prompt structure is absent.
function targets(anchor, colors) {
  let outer = anchor?.parent;
  for (let depth = 0; outer && depth < 4; depth++, outer = outer.parent) {
    const border = children(outer).find((node) => edge(node, "left")
      && children(node).some((child) => children(child).some(editor)));
    if (!border) continue;
    const content = children(border).find((node) => children(node).some(editor));
    const cap = children(outer).find((node) => node !== border && edge(node, "left"));
    const bottom = children(cap).find((node) => edge(node, "bottom"));
    if (!content || !cap || !bottom || !("backgroundColor" in content)
      || [border, cap, bottom].some((node) => !("borderColor" in node))) return [];
    return [
      { node: content, key: "backgroundColor", value: colors.background },
      { node: border, key: "borderColor", value: colors.accent },
      { node: cap, key: "borderColor", value: colors.accent },
      { node: bottom, key: "borderColor", value: colors.background },
    ];
  }
  return [];
}

/** Own only our color overrides; never restore over a newer host color. */
export function createPromptTint({ supportsRGB = () => true } = {}) {
  let overrides = [];
  const restore = () => {
    for (const entry of overrides.splice(0)) {
      if (entry.node.isDestroyed) continue;
      try {
        if (colorKey(entry.node[entry.key]) === entry.applied) {
          entry.node[entry.key] = entry.original;
        }
      } catch {
        // A removed/incompatible host element must not disrupt scanner cleanup.
      }
    }
  };
  return {
    restore,
    refresh(anchor) {
      try {
        const colors = supportsRGB() ? promptColors : promptColors256;
        const next = targets(anchor, colors);
        if (next.length !== overrides.length || next.some((entry, index) =>
          entry.node !== overrides[index]?.node || entry.key !== overrides[index]?.key)) restore();
        for (const { node, key, value } of next) {
          let entry = overrides.find((item) => item.node === node && item.key === key);
          if (!entry) {
            entry = { node, key, original: node[key], applied: undefined };
            overrides.push(entry);
          } else if (colorKey(node[key]) !== entry.applied) {
            entry.original = node[key];
          }
          if (colorKey(node[key]) !== entry.applied || entry.value !== value) node[key] = value;
          entry.value = value;
          entry.applied = colorKey(node[key]);
        }
      } catch {
        // UI compatibility failures disable the tint, not the busy indicator.
        restore();
      }
    },
  };
}
