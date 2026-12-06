import assert from "node:assert/strict";
import { test } from "node:test";
import { createPromptTint, promptColors, promptColors256 } from "./prompt-tint.mjs";

function box(items = [], border = false) {
  const node = {
    border, backgroundColor: "#181818", borderColor: "#0088ff",
    getChildren: () => items,
  };
  for (const child of items) child.parent = node;
  return node;
}

function prompt() {
  const editor = { ...box(), plainText: "Unchanged draft", insertText() {} };
  const content = box([editor]);
  const border = box([content], ["left"]);
  const bottom = box([], ["bottom"]);
  const cap = box([bottom], ["left"]);
  const anchor = box();
  const footer = box([anchor]);
  const outer = box([border, cap, footer]);
  return { editor, content, border, bottom, cap, anchor, outer };
}

function original(host) {
  assert.equal(host.content.backgroundColor, "#181818");
  assert.equal(host.border.borderColor, "#0088ff");
  assert.equal(host.cap.borderColor, "#0088ff");
  assert.equal(host.bottom.borderColor, "#0088ff");
}

test("the selected red palette colors only the prompt background and left edge", () => {
  assert.deepEqual(promptColors, { background: "#240909", accent: "#FF3333" });
  const host = prompt();
  const tint = createPromptTint();
  tint.refresh(host.anchor);
  assert.equal(host.content.backgroundColor, promptColors.background);
  assert.equal(host.border.borderColor, promptColors.accent);
  assert.equal(host.cap.borderColor, promptColors.accent);
  assert.equal(host.bottom.borderColor, promptColors.background);
  assert.equal(host.outer.backgroundColor, "#181818");
  assert.equal(host.editor.plainText, "Unchanged draft");
  assert.equal(host.editor.backgroundColor, "#181818");
  tint.restore();
  original(host);
  tint.restore();
});

test("repeated scanner ticks preserve originals without redundant color writes", () => {
  const host = prompt();
  let value = host.content.backgroundColor;
  let writes = 0;
  Object.defineProperty(host.content, "backgroundColor", {
    get: () => value,
    set(next) { writes++; value = next; },
  });
  const tint = createPromptTint();
  for (let tick = 0; tick < 20; tick++) tint.refresh(host.anchor);
  assert.equal(writes, 1);
  tint.restore();
  assert.equal(writes, 2);
  original(host);
});

test("terminals without RGB use palette-safe red for the input and bottom edge", () => {
  assert.equal(promptColors256.background, "#5F0000");
  const host = prompt();
  const tint = createPromptTint({ supportsRGB: () => false });
  tint.refresh(host.anchor);
  assert.equal(host.content.backgroundColor, promptColors256.background);
  assert.equal(host.bottom.borderColor, promptColors256.background);
  assert.equal(host.border.borderColor, promptColors.accent);
  assert.equal(host.editor.plainText, "Unchanged draft");
  tint.restore();
  original(host);
});

test("capability changes switch palettes without losing original or newer host colors", () => {
  let rgb = true;
  const host = prompt();
  const tint = createPromptTint({ supportsRGB: () => rgb });
  tint.refresh(host.anchor);
  assert.equal(host.content.backgroundColor, promptColors.background);
  rgb = false;
  tint.refresh(host.anchor);
  assert.equal(host.content.backgroundColor, promptColors256.background);
  host.content.backgroundColor = "#232323";
  rgb = true;
  tint.refresh(host.anchor);
  assert.equal(host.content.backgroundColor, promptColors.background);
  tint.restore();
  assert.equal(host.content.backgroundColor, "#232323");
  assert.equal(host.bottom.borderColor, "#0088ff");
});

test("host color updates are retinted and become the new idle colors", () => {
  const host = prompt();
  const tint = createPromptTint();
  tint.refresh(host.anchor);
  host.content.backgroundColor = "#232323";
  host.border.borderColor = "#22bbff";
  tint.refresh(host.anchor);
  assert.equal(host.content.backgroundColor, promptColors.background);
  assert.equal(host.border.borderColor, promptColors.accent);
  tint.restore();
  assert.equal(host.content.backgroundColor, "#232323");
  assert.equal(host.border.borderColor, "#22bbff");
});

test("cleanup never overwrites a newer host update", () => {
  const host = prompt();
  const tint = createPromptTint();
  tint.refresh(host.anchor);
  host.border.borderColor = "#00ff00";
  tint.restore();
  assert.equal(host.border.borderColor, "#00ff00");
  assert.equal(host.content.backgroundColor, "#181818");
});

test("switching prompt targets restores the previous prompt before tinting the next", () => {
  const first = prompt();
  const second = prompt();
  const tint = createPromptTint();
  tint.refresh(first.anchor);
  tint.refresh(second.anchor);
  original(first);
  assert.equal(second.content.backgroundColor, promptColors.background);
  tint.restore();
  original(second);
});

test("detached anchors, incomplete host structures and non-prompt rows are untouched", () => {
  const tint = createPromptTint();
  assert.doesNotThrow(() => tint.refresh(undefined));
  assert.doesNotThrow(() => tint.refresh(box()));
  const host = prompt();
  host.cap.border = false;
  tint.refresh(host.anchor);
  original(host);
  host.cap.border = ["left"];
  host.editor.insertText = undefined;
  tint.refresh(host.anchor);
  original(host);
});

test("a removed or incompatible host restores owned overrides without throwing", () => {
  const host = prompt();
  const tint = createPromptTint();
  tint.refresh(host.anchor);
  host.anchor.parent = undefined;
  tint.refresh(host.anchor);
  original(host);
  host.anchor.parent = { getChildren() { throw Error("Host changed"); } };
  assert.doesNotThrow(() => tint.refresh(host.anchor));
  assert.doesNotThrow(tint.restore);
});

test("destroyed nodes are not written during cleanup", () => {
  const host = prompt();
  const tint = createPromptTint();
  tint.refresh(host.anchor);
  host.content.isDestroyed = true;
  Object.defineProperty(host.content, "backgroundColor", {
    get() { throw Error("Destroyed element"); },
    set() { throw Error("Destroyed element"); },
  });
  assert.doesNotThrow(tint.restore);
  assert.equal(host.border.borderColor, "#0088ff");
});

test("normalized color objects work even when host getters return fresh objects", () => {
  const host = prompt();
  let value = "#181818";
  Object.defineProperty(host.content, "backgroundColor", {
    get() {
      const snapshot = value;
      return { toInts: () => [snapshot], meta: 0 };
    },
    set(next) { value = typeof next === "string" ? next : next.toInts()[0]; },
  });
  const tint = createPromptTint();
  tint.refresh(host.anchor);
  tint.refresh(host.anchor);
  assert.equal(value, promptColors.background);
  tint.restore();
  assert.equal(value, "#181818");
});
