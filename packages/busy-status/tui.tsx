import { Plugin } from "@opencode/plugin/tui";
import type { BoxRenderable, CliRenderer } from "@opentui/core";
import { createRenderEffect, createRoot, createSignal, For, onCleanup, onMount, Show, untrack } from "solid-js";
import { colors, trackBackground, bracketColor, width, frames, startScanner } from "./scanner.mjs";
import { isBusy } from "./busy.mjs";
import { createPromptTint } from "./prompt-tint.mjs";

const cells = Array.from({ length: width }, (_, index) => index);

function BusyIndicator(props: { renderer?: CliRenderer }) {
  let anchor: BoxRenderable | undefined;
  const tint = createPromptTint({
    supportsRGB: () => props.renderer?.capabilities?.rgb !== false,
  });
  const [frame, setFrame] = createSignal(frames[0]);
  onMount(() => tint.refresh(anchor));
  onCleanup(tint.restore);
  onCleanup(startScanner((next) => {
    setFrame(next);
    // Reuse the scanner clock to recover host theme/agent updates while busy.
    tint.refresh(anchor);
  }));
  return (
    <box ref={anchor} flexDirection="row" backgroundColor={trackBackground} paddingLeft={1} paddingRight={1} flexShrink={0}>
      <text fg={bracketColor} bg={trackBackground} width={1} flexShrink={0} selectable={false}>[</text>
      <For each={cells}>{(index) => (
        <text fg={colors[frame()[index]] ?? colors["█"]} bg={trackBackground} width={1} flexShrink={0} selectable={false}>
          {frame()[index] === " " ? " " : "▬"}
        </text>
      )}</For>
      <text fg={bracketColor} bg={trackBackground} width={1} flexShrink={0} selectable={false}>]</text>
    </box>
  );
}

export default Plugin.define({
  id: "local.busy-status",
  setup(context) {
    const [settings, updateSettings] = context.storage.store("status-bar", {
      initial: { hidden: true },
    });
    // Keep the scanner mounted independently of standard footer visibility.
    const removeIndicator = context.ui.slot({
      before: "prompt.footer",
      render: (input) => (
        <Show when={isBusy(input.sessionID, context.data, context.location)}>
          <BusyIndicator renderer={context.renderer} />
        </Show>
      ),
    });
    context.keymap.layer(() => ({
      mode: "global",
      commands: [{
        id: "local.busy-status.statusbar",
        title: settings.hidden ? "Show standard status bar" : "Hide standard status bar",
        palette: true,
        slash: { name: "statusbar" },
        async run() {
          try {
            await updateSettings((draft) => { draft.hidden = !draft.hidden; });
          } catch {
            context.ui.toast.show({ message: "Unable to save status bar preference", variant: "error" });
          }
        },
      }],
    }));
    return createRoot((dispose) => {
      onCleanup(removeIndicator);
      // Durable stores synchronize across clients, so react to external edits
      // as well as this client's command. Slot registration stays untracked.
      createRenderEffect(() => {
        if (!settings.hidden) return;
        const removeFooter = untrack(() => context.ui.slot({
          replace: "prompt.footer", render: () => null,
        }));
        onCleanup(removeFooter);
      });
      return dispose;
    });
  },
});
