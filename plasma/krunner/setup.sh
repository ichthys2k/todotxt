#!/bin/sh
# Sets up (or with --remove removes) the Todo.txt KRunner plugin for the current user.
# Runs from the installed widget package: contents/code/krunner/setup.sh
set -e
DIR=$(cd "$(dirname "$0")" && pwd)
SERVICE=de.lipponer.todotxt.krunner
DATA="${XDG_DATA_HOME:-$HOME/.local/share}"
RUNNER="$DATA/krunner/dbusplugins/de.lipponer.todotxt.desktop"
DBUS="$DATA/dbus-1/services/$SERVICE.service"

reload() {
  pkill -f "$DIR/todotxt-krunner.py" 2>/dev/null || true
  dbus-send --session --dest=org.freedesktop.DBus --type=method_call /org/freedesktop/DBus org.freedesktop.DBus.ReloadConfig 2>/dev/null || true
  kquitapp6 krunner >/dev/null 2>&1 || true
}

if [ "$1" = "--remove" ]; then
  rm -f "$RUNNER" "$DBUS"
  reload
  echo "KRunner-Plugin entfernt."
  exit 0
fi

if ! python3 -c "import dbus, dbus.mainloop.glib; from gi.repository import GLib" 2>/dev/null; then
  echo "Für KRunner fehlen Python-Pakete: dbus-python und PyGObject"
  echo "  Arch:          sudo pacman -S python-dbus python-gobject"
  echo "  Debian/Ubuntu: sudo apt install python3-dbus python3-gi"
  echo "  Fedora:        sudo dnf install python3-dbus python3-gobject"
  exit 1
fi

mkdir -p "$(dirname "$RUNNER")" "$(dirname "$DBUS")"
cp "$DIR/de.lipponer.todotxt.desktop" "$RUNNER"
printf '[D-BUS Service]\nName=%s\nExec=/usr/bin/env python3 %s\n' "$SERVICE" "$DIR/todotxt-krunner.py" > "$DBUS"
reload
echo "KRunner-Plugin eingerichtet: Alt+Leertaste, dann „todo …“."
