#!/bin/sh
# Todo.txt für KDE Plasma 6 – Installation aus dem Release-Archiv.
#
#   sh install.sh            Widget installieren bzw. aktualisieren, KRunner einrichten
#   sh install.sh --remove   beides entfernen
#
# Voraussetzungen: Plasma 6, Node.js; für KRunner zusätzlich Python mit dbus-python und PyGObject.
set -e
DIR=$(cd "$(dirname "$0")" && pwd)
ID=de.lipponer.todotxt
PKGDIR="${XDG_DATA_HOME:-$HOME/.local/share}/plasma/plasmoids/$ID"

command -v kpackagetool6 >/dev/null 2>&1 || { echo "kpackagetool6 fehlt: Dieses Widget braucht KDE Plasma 6."; exit 1; }

if [ "$1" = "--remove" ]; then
  [ -f "$PKGDIR/contents/code/krunner/setup.sh" ] && sh "$PKGDIR/contents/code/krunner/setup.sh" --remove || true
  kpackagetool6 -t Plasma/Applet -r "$ID" || true
  echo "Todo.txt entfernt."
  exit 0
fi

PKG=$(ls "$DIR"/todotxt-plasma-*.plasmoid 2>/dev/null | tail -n 1)
[ -n "$PKG" ] || { echo "Keine todotxt-plasma-*.plasmoid neben diesem Skript gefunden."; exit 1; }

if kpackagetool6 -t Plasma/Applet -s "$ID" >/dev/null 2>&1; then
  kpackagetool6 -t Plasma/Applet -u "$PKG"
else
  kpackagetool6 -t Plasma/Applet -i "$PKG"
fi

command -v node >/dev/null 2>&1 || echo "Hinweis: Node.js fehlt noch (z. B. sudo pacman -S nodejs / sudo apt install nodejs). Ohne Node zeigt das Widget nur einen Hinweis."

sh "$PKGDIR/contents/code/krunner/setup.sh" || echo "KRunner wurde nicht eingerichtet (siehe Hinweis oben). Das Widget funktioniert trotzdem."

cat <<'EOF'

Fertig. Nächste Schritte:
  1. Rechtsklick auf die Kontrollleiste oder den Desktop → „Widgets hinzufügen“ → „Todo.txt“.
  2. Beim ersten Öffnen die todo.txt wählen (oder ~/todo.txt anlegen lassen).
  3. Optional: Rechtsklick aufs Widget → Einrichten → Tastenkürzel (z. B. Meta+T).
EOF
