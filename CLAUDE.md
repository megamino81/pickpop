# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

`text-actions@mypop/` is a **GNOME Shell extension** (GJS, ES modules) for Ubuntu 24.04 / GNOME Shell 46 on **Wayland**. Selecting text with the mouse in *any* app shows a floating action bar near the pointer: translate (DeepL, target fixed to KO), search (Google by default), dictionary (single words only), copy. There is no build system, linter, or test suite; the code can only really be exercised inside a running Shell.

## Commands

All commands run from `text-actions@mypop/`.

```sh
./install.sh                       # pack + install to ~/.local/share/gnome-shell/extensions
gnome-extensions prefs text-actions@mypop
gnome-extensions info text-actions@mypop     # State must be ACTIVE (ERROR = load/enable exception)

# Settings/schema-only changes: no relogin needed
gnome-extensions disable text-actions@mypop && gnome-extensions enable text-actions@mypop

# JS code changes: Shell caches ES modules, so disable/enable does NOT reload them.
# Test in a nested Shell (GNOME 46 syntax; 47+ uses --devkit) or log out/in:
dbus-run-session -- gnome-shell --nested --wayland
WAYLAND_DISPLAY=wayland-1 gnome-text-editor   # app to select text in (display name is printed at startup)

# Logs of the real session (requires DEBUG = true in log.js; lines are prefixed "[text-actions]")
journalctl -f -o cat /usr/bin/gnome-shell | grep -E "text-actions|JS ERROR" | grep -v Cogl

# Offline sanity checks (no Shell needed)
glib-compile-schemas --strict --dry-run schemas
for f in *.js actions/*.js; do cp "$f" "$TMPDIR/x.mjs" && node --check "$TMPDIR/x.mjs"; done
```

## Architecture

Flow: `SelectionWatcher` → `extension.js` (filters actions via `isAvailable`) → `ActionBar` → action `run(ctx)`. `extension.js` wires the pieces in `enable()` and tears them all down in `disable()`.

- **`selectionWatcher.js`** — detects "user finished a mouse selection in any app". It combines two signals: `Meta.Selection` `owner-changed` for PRIMARY, and **polling `global.get_pointer()` every 50 ms** for button state. A PRIMARY change counts only if button 1 is held or was released < 600 ms ago (this filters out keyboard selections and programmatic changes); after release + 120 ms settle it reads PRIMARY via `St.Clipboard` and reports `{text, x, y}` at the release position. The same poll also dismisses the bar on any button press outside it (buttons 1, 2, 3).
- **`actionBar.js`** — a single `St.BoxLayout` added to `Main.uiGroup`: a button row plus a result area (`St.ScrollView`, fixed 360px wide) used for async results. Its height is **measured from the label** in `_fitResultHeight()` (grows freely up to 15 lines with the scrollbar disabled; beyond that it is fixed at 15 lines and scrolls) — CSS `max-height` on `St.ScrollView` gave erratic scrollbars, so don't go back to it. Positioned below the pointer, flipped above near the bottom edge, clamped to the monitor work area. A grip handle on top lets the user drag the bar: the drag is a 16 ms timer polling `global.get_pointer()` (same reasoning as the watcher); once dragged, `_moved` makes `_place()` keep the top-left corner (it only grows downward) until the next `show()` resets it. A per-show `_token` discards results of stale async actions.
- **`actions/`** — plugin-style actions: `{id, label, async?, isAvailable(ctx), run(ctx) -> {text}|void}`. Returning `{text, note?}` renders it (`note` is a small gray hint line above the text) in the bar's result area; returning nothing leaves the bar to be dismissed. Add an action = new file + one line in `actions/registry.js` (order there = order in the bar).
- **`deepl.js`** — libsoup3 client with one shared `_post(path, body)`; `translate()` uses `/v2/translate`, `rephrase()` (the `correct` action, English grammar fixing) uses the separate Write endpoint `/v2/write/rephrase` with no `target_lang` so text is corrected in its own language. Keys ending in `:fx` go to `api-free.deepl.com`, others to `api.deepl.com`. Has an in-memory LRU-ish cache; HTTP errors are mapped to Korean messages (a 403 on the Write endpoint is reported as a plan/access problem, not an invalid key).
- **`prefs.js`** — Adw preferences window, runs in a separate process (cannot share state or imports with the Shell side). Settings live in GSettings (`schemas/`, id `org.gnome.shell.extensions.text-actions`: `deepl-api-key`, `search-url`, `max-length`).

## Gotchas learned the hard way

- **`gnome-extensions pack` only bundles `extension.js`, `prefs.js`, `stylesheet.css`, `metadata.json`, `schemas/` by default.** Every new module/directory must be added as `--extra-source=` in `install.sh`, otherwise the installed extension fails with an ImportError (State: ERROR).
- **Don't rely on stage events for pointer input over other apps on Wayland.** `captured-event` is not reliable for events over client windows and `event.get_source()` can't be trusted for hit-testing; that is why `selectionWatcher.js` polls `global.get_pointer()` and the bar hit-tests by coordinates. `captured-event` is only used for the Escape key.
- **Don't pass plain objects where `Meta.Rectangle` is expected** (e.g. `get_monitor_index_for_rect`); it throws. Monitor lookup uses `Main.layoutManager.monitors` instead. Compute position *before* `show()`, otherwise an exception leaves the bar stuck at (0,0).
- **`St.Label` only wraps when it has a width to wrap against**; hence the fixed-width scroll view for results.
- Diagnostic logging goes through `log.js` and is **off by default** (`DEBUG = false`); set it to `true`, reinstall, and relogin/nested-restart to get `[text-actions]` lines. Logs print selection *length*, never selection text or the API key; keep it that way. Real failures use `console.error` and are always logged.
- `metadata.json` targets Shell `46` only; a GNOME upgrade needs the version list and the nested-Shell command revisited.

## Known limits

Apps that don't update the PRIMARY selection (some Electron/canvas apps) are unsupported. Anchor position is the pointer release point, since selection geometry of other apps is not available.
