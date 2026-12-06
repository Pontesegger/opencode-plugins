# Links

## Preview

![Links sidebar with documentation and repository hyperlinks](../../docs/images/links.png)

Captured from the real plugin renderer with sample links. Terminal font rendering may vary.

Session-specific, agent-posted links in the right-hand sidebar for **OpenCode V2**.

## Install

From a checkout of this repository, run `npm ci --ignore-scripts` at the root.
Add the package to `plugins` in `opencode.json(c)`, preserving other entries:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["/path/to/opencode-plugins/packages/links"]
}
```

This loads both the server tool and the TUI section. **Do not also add it to
`cli.json`.** Config reloads automatically; use `/reload` to force a refresh.
The session sidebar must be visible to see the section.

## Behavior

- The header's ASCII **[-]** is gray by default and bright white when any part of
  the header is hovered, with one blank column from the right edge. Left-click
  anywhere on the header—the title, empty space, or control—to collapse all link
  rows and hover cards, leaving only the header with **[+]**; click the header
  again to expand. Right-clicks
  and drags are ignored. Links starts expanded and toggles independently of
  Favorites and Skills. Session switches, live posts, and reconnects preserve
  the collapsed state; expanding displays the latest links. Sessions with no
  links still hide the entire section, as before.
- The agent receives a `links_post` tool with `url`, `label`, and optional
  `description` and `symbol` arguments and a
  short instruction to proactively save particularly useful links. For example:
  `{"url":"https://opencode.ai/docs/build/plugins","label":"Plugin docs","description":"OpenCode plugin APIs, entrypoints, and loading instructions."}`.
- Labels contain 1–30 Unicode code points of plain text. Surrounding whitespace
  is trimmed and repeated whitespace is collapsed. Overlong labels are rejected,
  not silently truncated; the agent can retry with a shorter description.
- Only absolute HTTP(S) URLs without embedded username/password are accepted.
  Local HTTP previews are supported. The plugin never fetches a posted URL.
- Each post targets the **calling session**, not its parent, children, or whatever
  session happens to be visible. Switching sessions displays that session's links.
- Links persist in OpenCode's plugin storage across reloads and restarts. Reposting
  the same normalized URL updates its label and any supplied description in place;
  omitting the description preserves the previous one. Links display by insertion
  order, newest first and oldest last, including previously saved links. Reposting
  an existing URL does not move it to the top.
- Optional `symbol` accepts only `finished` (green `✓`), `busy` (blue Braille spinner
  cycling through `⠋ ⠙ ⠹ ⠸ ⠼ ⠴ ⠦ ⠧ ⠇ ⠏` every 200 ms), or `waiting` (static amber `z`).
  Previously saved experimental `busy-braille` indicators are read as `busy` and
  normalized in storage when reposted; new calls must use `busy`.
  Symbols occupy the first column of the link row, followed by one blank column;
  labels retain their existing two-column indentation and available width. Wrapped
  label continuations retain that indentation, with the symbol only on the first
  line. Links without symbols look unchanged. Symbol colors stay fixed on hover.
  Reposting the same URL updates a supplied symbol, omission preserves it, and
  `"symbol": null` removes it. Symbols persist across reloads; animation runs only
  while expanded with busy links in the displayed session and stops on cleanup.
  Example: `{"url":"https://example.com/issues/42","label":"Implementation","symbol":"busy"}`.
- Labels use the theme's muted gray color, changing immediately to light blue
  with an underline while the pointer is over the row. Hovering briefly opens a scrollable
  card with the label, optional longer description (up to 1000 characters), and
  full URL in the same light blue. Existing links without a description still show their full URL.
  The card stays open while the pointer is over it and dismisses on mouse leave,
  session switching, terminal resize, or focus loss.
- Entries use native terminal hyperlinks. Open them with your terminal's link
  gesture (often Ctrl+click or Cmd+click); terminal hyperlink support is required.
- Updates appear live; reconnecting or revisiting a session reloads durable state.
  Updates to the current session record (including during compaction) do not clear
  its visible links or restart link reads. Delayed or failed refreshes preserve
  already displayed links; switching sessions still clears the previous session's
  links immediately.
  Links appears below the sidebar content (including Skills), independent of
  plugin loading order. The entire section, heading and spacing included, stays
  hidden until the current session contains at least one link. There are no empty,
  loading, or error placeholders; the first post makes the section appear live.

Posting is selective and model-driven, not automatic extraction of every URL in
the conversation. You can also ask: “Post the PR link to the sidebar.”

## Privacy and limitations

URLs, labels, and descriptions are stored locally by the OpenCode server, not in this GitHub
repository. Do not post passwords, access tokens, signed URLs, or other secrets.
The tool and instructions warn the agent, but cannot detect every sensitive URL.
Entries remain in plugin storage until that storage is cleared; automatic deletion
with sessions, manual removal, and inheritance when forking are not implemented.

Uses the repository's pinned `@opencode/plugin` 2.2.7 API and OpenTUI peers. The
server plugin, tool posting, and durable RPC readback were smoke-tested on
OpenCode 2.3.2. Runtime entrypoints are TypeScript/TSX, loaded directly by OpenCode
without a build.

## Verification

```sh
npm test --workspace=opencode-links
npm run test:links
npm run check
```

Helper/server tests cover validation, symbol updates/preservation/removal, hover-card placement, session isolation, persistence, duplicate
updates, parallel writes, tool registration, proactive instructions, and cleanup.
The Bun renderer test covers placement below Skills, empty-session invisibility,
first-post visibility, gray styling, detailed hover cards and dismissal,
legacy links without descriptions, sidebar updates, hyperlinks, session switching,
stale requests, reactive session updates during compaction, delayed/failed refreshes,
reconnection, subscription cleanup, symbol colors and one-column alignment, unchanged
label width and wrapping, spinner animation, and timer cleanup on collapse, session
switches, completion, and disposal.
