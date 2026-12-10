#!/bin/sh
# Pack and install the extension for the current user.
# NOTE: `pack` only bundles extension.js/prefs.js/stylesheet.css/schemas by default;
# every other module must be listed with --extra-source.
set -e
cd "$(dirname "$0")"
OUT="${TMPDIR:-/tmp}"
gnome-extensions pack --force --out-dir "$OUT" \
  --extra-source=selectionWatcher.js \
  --extra-source=actionBar.js \
  --extra-source=deepl.js \
  --extra-source=log.js \
  --extra-source=actions \
  .
gnome-extensions install --force "$OUT/pickpop@megamino81.shell-extension.zip"
echo "Installed. On Wayland, log out/in, then: gnome-extensions enable pickpop@megamino81"
