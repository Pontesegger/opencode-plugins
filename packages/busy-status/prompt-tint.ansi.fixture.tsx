import assert from "node:assert/strict";
import { Writable } from "node:stream";
import { testRender, useRenderer } from "@opentui/solid";
import { createSignal, onCleanup } from "solid-js";
import { createStore } from "solid-js/store";
import plugin from "./tui";

const output: string[] = [];
const stdout = Object.assign(new Writable({
  write(chunk, _encoding, done) { output.push(chunk.toString()); done(); },
}), { isTTY: true, columns: 60, rows: 8, getColorDepth: () => 24 });
const [status, setStatus] = createSignal("idle");
// Old saved color experiments must no longer override the fixed palette.
const [settings, updateSettings] = createStore({ hidden: false, promptColor: "#00FF00" });
let commands;

function HostSlot() {
  const renderer = useRenderer();
  let slot;
  const stop = plugin.setup({
    renderer,
    storage: { store: () => [settings, async (update) => {
      const draft = { ...settings };
      update(draft);
      updateSettings(draft);
    }] },
    keymap: { layer: (factory) => { commands = factory().commands; } },
    location: { directory: "/project" },
    data: {
      session: {
        status: () => status(), get: () => ({ id: "first" }), family: () => ["first"],
      },
      shell: { list: () => [] },
      location: { default: () => ({ directory: "/project" }) },
    },
    ui: {
      slot: (definition) => { if (definition.before) slot = definition; return () => {}; },
      toast: { show: () => {} },
    },
  });
  onCleanup(stop);
  return slot.render({ sessionID: "first", mode: "normal", showDetails: false });
}

const setup = await testRender(() => (
  <box>
    <box border={["left"]} borderColor="#0088ff">
      <box backgroundColor="#181818" paddingLeft={2} paddingRight={2} paddingTop={1}>
        <textarea initialValue="Draft stays intact" focused focusedBackgroundColor="transparent" />
        <box paddingTop={1}><text>Build · GPT-6.1 Sol</text></box>
      </box>
    </box>
    <box border={["left"]} borderColor="#0088ff" height={1}>
      <box border={["bottom"]} borderColor="#181818" height={1} width="100%" />
    </box>
    <box flexDirection="row"><HostSlot /></box>
  </box>
), {
  width: 60, height: 8, stdout,
  bufferedOutput: "stdout",
  environment: { TERM: "xterm-256color", COLORTERM: "truecolor" }, remote: false,
});

try {
  await setup.renderer.setupTerminal();
  assert.equal(setup.renderer.capabilities?.rgb, true);
  await setup.renderOnce();
  await setup.renderer.idle();
  output.length = 0;
  setStatus("running");
  await setup.renderOnce();
  await setup.renderer.idle();
  const ansi = output.join("");
  assert.ok(ansi.includes("48;2;36;9;9"), "The fixed background must be black cherry red #240909");
  assert.ok(ansi.includes("38;2;255;51;51"), "The left border must use clear red #FF3333");
  assert.deepEqual(commands.map((command) => command.slash.name), ["statusbar"],
    "The color experiment command must be removed without removing /statusbar");
  output.length = 0;
  setStatus("idle");
  await setup.renderOnce();
  await setup.renderer.idle();
  assert.ok(!output.join("").includes("48;2;36;9;9"), "Idle restores the normal background without a preview");
  assert.ok(setup.captureCharFrame().includes("Draft stays intact"));
  console.log("PASS: actual ANSI output uses fixed black cherry red and a clear-red border, ignores old color preferences, restores on idle, and exposes no /busycolor command.");
} finally {
  await setup.dispose();
}
