#!/bin/sh
# Starts the bundled todotxt-cli with the first Node.js found on this system.
DIR=$(cd "${0%/*}" && pwd)
for n in "$(command -v node 2>/dev/null)" "$HOME/.local/bin/node" /usr/local/bin/node /usr/bin/node \
         "$HOME/.local/share/fnm/aliases/default/bin/node" "$HOME/.volta/bin/node" "$HOME"/.nvm/versions/node/*/bin/node; do
  if [ -n "$n" ] && [ -x "$n" ]; then
    exec "$n" "$DIR/todotxt-cli.mjs" "$@"
  fi
done
printf '%s\n' '{"ok":false,"code":"no_node","error":"Node.js fehlt. Bitte installieren, z. B. sudo pacman -S nodejs (Arch), sudo apt install nodejs (Debian/Ubuntu) oder sudo dnf install nodejs (Fedora)."}'
exit 1
