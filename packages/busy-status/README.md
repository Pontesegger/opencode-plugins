# Busy Status

## Preview

![Busy Status: saturated-red scanner with a fading trail between dark-red square brackets](../../docs/images/busy-status.gif)

The GIF shows the real plugin renderer at its actual 90 ms/frame speed, using a
running-session fixture. A [static screenshot](../../docs/images/busy-status.png)
is also available. Terminal font rendering may vary.

## Behavior

A five-character red running light sweeps continuously back and forth across a
dark, fourteen-cell track with no text label. All five characters are centered
rectangles (`▬`): a saturated bright-red head followed by four progressively darker trail cells.
Exact vertical alignment depends on the terminal font.
Dark-red square brackets (`[` and `]`, `#801010`) fence the track. With the brackets
and existing outer padding, the whole widget occupies eighteen columns. The track
is two cells wider; the five-character moving light, colors, and animation speed
are unchanged.
The bright head travels one cell per frame all the way to each edge. The four
darker shades mark its previous four positions, rather than flipping the whole
shape when reversing. After each turnaround, older trail cells briefly overlap
more recent positions, so three or four blocks are visible instead of five; newer shades
always stay on top. This avoids an edge jump while keeping the light inside
the track throughout the sweep.
It lives in the current session's prompt status row, with a fixed width so the
animation never shifts nearby text. It stays visible while the current session,
any non-archived descendant subagent, or a shell owned by any of those sessions
is running. This includes background work that outlives the main agent's turn
and nested subagents. The indicator disappears only after all of that work has
settled, including completion, cancellation, timeout, or failure. Unrelated
sessions, parents, and sibling subagents do not affect it.

Uses OpenCode V2's reactive session hierarchy, session statuses and location-scoped
shell lists, so loading the plugin during running work works without waiting for
another start event. Foreground harness/tool calls and retries are covered by the
owning session's running status; detached commands are covered by their shell
status and session ownership metadata, including shells in descendant locations.
It does not infer activity from individual text/tool events or keep stale start-event
counters. Work not exposed by OpenCode as a running session or session-owned shell
cannot be detected by this TUI-only plugin.

## Busy prompt colors

While the scanner is visible, the prompt uses a fixed black cherry red background
(`#240909`) with a clear-red left-edge accent (`#FF3333`). The bottom edge matches
the background. Terminals without true-color support use palette-safe deep red
(`#5F0000`, xterm color 52), since very dark reds can otherwise convert to gray.
The temporary color chooser and idle preview have been removed; old saved color
selections are ignored. No color configuration is needed.
Both the scanner and tint share the same activity check, including descendant
subagents and background shells. Idle, cancellation, session switching, and
plugin unload/reload restore the original colors. The standard status bar's
visibility does not affect the tint. Text, drafts, and the main session sidebar
are unchanged.

This is a plugin-only workaround: OpenCode does not expose a public prompt-style
hook. The private prompt structure is isolated in `prompt-tint.mjs`; if that
structure is unavailable, the scanner continues without tinting. Host theme or
agent color changes are picked up on the scanner's existing clock, without an
extra timer, and become the colors restored on idle. An OpenCode update that
changes the prompt structure may require updating this adapter.

## Install

Merge this entry into your global `~/.config/opencode/cli.json` (or the equivalent
under `$XDG_CONFIG_HOME`), replacing the placeholder with your checkout path:

```json
{
  "plugins": ["/path/to/opencode-plugins/packages/busy-status"]
}
```

Configuration reloads automatically; `/reload` forces a refresh. No server
plugin or credentials are required. Tested against the OpenCode **2.2.7** API.

The scanner intentionally animates independently of the global `animations`
setting. Its fully saturated bright-red head (`#ff0000`) fades through `#cc0000`,
`#880000`, `#500000`, and a faint final tail (`#300000`) on a dark red track (`#200508`). The light reverses
at each end without blank frames or pauses. It advances one cell every 90ms. Its animation
timer exists only while visible and is cleaned up on idle, session switching,
plugin disable/reload, or UI disposal. Existing status contributions are preserved.

## Standard status bar

The standard session status bar is **hidden by default**. Run `/statusbar` to
show it, then run `/statusbar` again to hide it. The command palette offers
**Show standard status bar** or **Hide standard status bar**, matching the
current state. The choice is stored durably and survives plugin reloads and
client restarts; it also synchronizes across running clients.

Hiding the bar replaces only the session's built-in prompt footer. The scanner
and Activity Status live outside that boundary permanently, so they remain
visible without remounting when the bar is toggled. Their animation, hover, and
goal state are independent of the standard bar's visibility and plugin order.
Plugins placed before/after `prompt.footer` remain
visible; prepend/append contributions and plugins inside `prompt.footer.status`
or `prompt.footer.file` are hidden with the built-in row.
The home screen is unchanged.

This replaces the temporary `/footertrial` prototype. No changes to `cli.json`
are needed; the preference belongs to Busy Status's plugin storage.

## Verify

```sh
npm test --workspace=opencode-busy-status
npm run test:busy-status
```

The renderer test requires Bun. It also checks the actual encoded ANSI output
for a true-color terminal, including the fixed background and red border, not
just the renderer's RGB frame buffer. For a live smoke test, send a prompt with a tool
call, verify the five-block light sweeps both ways while working and disappears after the final
response, then repeat with cancellation and a session switch. Reload during a
running turn and confirm there is only one indicator. Verify the prompt turns
black cherry red with the scanner and returns to its normal background and left-edge
color when idle, including with the standard status bar hidden.
