import assert from "node:assert/strict";
import { testRender } from "@opentui/solid";
import { RGBA, type BoxRenderable } from "@opentui/core";
import { createSignal, onCleanup, Show } from "solid-js";
import { createStore } from "solid-js/store";
import plugin from "./tui";
import { promptColors } from "./prompt-tint.mjs";

const [status, setStatus] = createSignal("running");
const [enabled, setEnabled] = createSignal(true);
const [settings] = createStore({ hidden: false });
let content: BoxRenderable;
let border: BoxRenderable;
let bottom: BoxRenderable;

function HostSlot() {
  let slot;
  const stop = plugin.setup({
    storage: { store: () => [settings, async () => {}] },
    keymap: { layer: () => {} },
    location: { directory: "/project" },
    data: {
      session: {
        status: () => status(),
        get: () => ({ id: "first", location: { directory: "/project" } }),
        family: () => ["first"],
      },
      shell: { list: () => [] },
      location: { default: () => ({ directory: "/project" }) },
    },
    ui: { slot: (definition) => { slot = definition; return () => {}; } },
  });
  onCleanup(stop);
  return slot.render({ sessionID: "first", mode: "normal", showDetails: false });
}

const setup = await testRender(() => (
  <box>
    <box ref={border} border={["left"]} borderColor="#0088ff">
      <box ref={content} backgroundColor="#181818" paddingLeft={1}>
        <textarea initialValue="Draft stays intact" focusedBackgroundColor="transparent" />
      </box>
    </box>
    <box border={["left"]} borderColor="#0088ff" height={1}>
      <box ref={bottom} border={["bottom"]} borderColor="#181818" height={1} width="100%" />
    </box>
    <box flexDirection="row"><Show when={enabled()}><HostSlot /></Show></box>
  </box>
), { width: 60, height: 8 });

const color = (actual, hex) => assert.deepEqual(actual.toInts(), RGBA.fromHex(hex).toInts());
const tinted = () => {
  color(content.backgroundColor, promptColors.background);
  color(border.borderColor, promptColors.accent);
  color(bottom.borderColor, promptColors.background);
};
const original = () => {
  color(content.backgroundColor, "#181818");
  color(border.borderColor, "#0088ff");
  color(bottom.borderColor, "#181818");
};

try {
  await setup.renderOnce();
  tinted();
  assert.ok(setup.captureCharFrame().includes("Draft stays intact"));
  const draftSpan = setup.captureSpans().lines.flatMap((line) => line.spans)
    .find((span) => span.text.includes("Draft stays intact"));
  assert.ok(draftSpan, "The prompt draft is visibly rendered");
  assert.deepEqual(draftSpan.bg, RGBA.fromHex(promptColors.background),
    "The visible prompt background, not only its border, must be dark red");
  assert.ok(setup.captureCharFrame().includes("▬"));
  setStatus("idle");
  await setup.renderOnce();
  original();
  assert.ok(!setup.captureCharFrame().includes("▬"));
  setStatus("running");
  await setup.renderOnce();
  tinted();
  setEnabled(false);
  await setup.renderOnce();
  original();
  setEnabled(true);
  await setup.renderOnce();
  tinted();
  setStatus("idle");
  await setup.renderOnce();
  original();
  assert.ok(setup.captureCharFrame().includes("Draft stays intact"));
  console.log("PASS: real prompt renderables tint with the scanner; idle and plugin disposal restore colors; reload and drafts are preserved.");
} finally {
  setup.renderer.destroy();
}
