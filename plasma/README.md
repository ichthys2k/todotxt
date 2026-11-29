# Todo.txt für KDE Plasma 6

Ein Widget für Kontrollleiste und Desktop sowie ein KRunner-Plugin für deine `todo.txt`. Beide nutzen den Parser und die Datumserkennung der Web-App und lassen sich vollständig per Tastatur bedienen.

## Installieren

**Aus dem Release** (für alle mit Plasma 6): `todotxt-plasma-<version>.plasmoid` und `install.sh` aus dem
[GitHub-Release](https://github.com/ichthys2k/todotxt/releases) herunterladen, in denselben Ordner legen und

```bash
sh install.sh            # Widget installieren bzw. aktualisieren, KRunner einrichten
sh install.sh --remove   # wieder entfernen
```

**Nur das Widget:** Die `.plasmoid`-Datei lässt sich auch über „Widgets hinzufügen → Neue Widgets herunterladen →
Aus lokaler Datei installieren“ einspielen (bzw. aus dem KDE Store). KRunner richtet man dann im Widget unter
**Einrichten → Allgemein → KRunner: Einrichten** ein.

**Aus dem Repository:**

```bash
node plasma/build.mjs --install      # bauen, installieren bzw. aktualisieren, KRunner einrichten
node plasma/build.mjs --uninstall    # alles wieder entfernen
```

Voraussetzungen: Plasma 6 und **Node.js**; für KRunner zusätzlich Python mit `dbus-python` und `PyGObject`
(Arch: `nodejs python-dbus python-gobject`, Debian/Ubuntu: `nodejs python3-dbus python3-gi`).

Danach: Rechtsklick auf die Kontrollleiste **oder den Desktop** → **Widgets hinzufügen** → **Todo.txt**. Beim ersten
Öffnen fragt das Widget nach der todo.txt (Vorschlag `~/todo.txt`, eine vorhandene `~/sync/todotxt/todo.txt` wird
automatisch genutzt). Unter **Einrichten → Tastenkürzel** legst du ein Kürzel zum Öffnen fest (z. B. Meta+T), unter
**Allgemein** Pfade, Startansicht, die Zahl am Symbol und den Befehl für „Volle App öffnen“.

**Auf dem Desktop** (statt in der Kontrollleiste) und groß genug gezogen zeigt das Widget die Übersicht direkt an –
Liste, Ansichten und Eingabezeile –, ohne erst aufgeklappt zu werden.

## Widget

- **Symbol** mit Zahl (heute fällig + überfällig, rot bei Überfälligem); Mittelklick öffnet die volle App.
- **Eine Eingabezeile für alles:** Tippen filtert, **Enter** trägt ein. „morgen“, „freitag“, „in 3 tagen“, „am 5.12.“, „wochenende“ … werden zu `due:`; eine Vorschau zeigt die Zeile vor dem Eintragen.
- **Vorschläge** nach `+`, `@`, `who:`, `due:`, `t:` (aus deiner Datei bzw. Datumswörter), **↑/↓**, **Tab/Enter**.
- **Ansichten 1–8:** Heute · Woche · Überfällig · Wichtig · Alle · Später (`t:`) · Ohne Projekt · Erledigt, gruppiert nach Fälligkeit. Beim Öffnen zeigt das Widget **alle offenen Aufgaben** (einstellbar). Abgehakte Aufgaben bleiben **durchgestrichen** in ihrer Ansicht stehen (Gruppe „erledigt“ am Ende), bis du sie mit Strg+Umschalt+A archivierst.
- **Ausgeblendet:** Aufgaben, deren Wiedervorlage (`t:`) noch nicht erreicht ist, erscheinen nur unter „Später“; Aufgaben mit `h:1` gar nicht (auch nicht in den Zahlen). Unter **Einrichten → Allgemein → Ausgeblendete** lassen sich beide wieder einblenden. KRunner zeigt sie ebenfalls nicht.
- **Seitenleiste**, sobald das Widget breit genug ist (etwa auf dem Desktop): Ansichten, Kontexte und Projekte mit Anzahl zum Anklicken Symbole und Farben wie in der Web-App (lucide, ISC-Lizenz; beim Bauen nach `contents/icons/` erzeugt).

| Taste | Wirkung |
| --- | --- |
| **↓** (in der Eingabe) | in die Liste |
| **↑/↓ j/k Pos1/Ende Bild↑/↓** | bewegen |
| **Leertaste / X** | erledigt bzw. wieder offen (mit `rec:`-Folgeaufgabe) |
| **A B C / 0** | Priorität setzen / entfernen |
| **E / F2** oder **Klick** auf die Aufgabe | Zeile bearbeiten (Enter speichert, Esc bricht ab) |
| **D / T** | Fälligkeit / Wiedervorlage: tippen (natürliche Angaben) oder **Alt+1…4** (heute, morgen, +1 Woche, entfernen) |
| **Entf** | löschen (bestätigen mit Entf/Enter) |
| **+ / @** | nach Projekt / Kontext filtern |
| **1–8**, **Strg+1…8** | Ansicht |
| **Strg+0** | Filter zurücksetzen |
| **Strg+F** | Suche |
| **Strg+Z** | rückgängig |
| **Strg+Umschalt+A** | Erledigte nach `archive.txt` |
| **Strg+O** | volle App |
| **? / F1** | Tastenübersicht |
| **Esc** | Modus abbrechen, Eingabe leeren, schließen |

## KRunner (Alt+Leertaste)

| Eingabe | Ergebnis |
| --- | --- |
| `todo Arbeitsblatt kopieren freitag +kurs/m/6c` | „Eintragen: … due:…“, Enter trägt ein; darunter passende offene Aufgaben |
| `todo` / `todo heute` | heute fällige und überfällige Aufgaben |
| `todo woche` · `überfällig` · `wichtig` · `alle` · `später` · `erledigt` | die jeweilige Ansicht |
| `todo +projekt` / `todo @kontext` | offene Aufgaben des Projekts / Kontexts |

Auf einer Aufgabe: **Enter** hakt ab; über die Aktionsknöpfe verschiebst du sie auf morgen oder öffnest die volle App. Eine Benachrichtigung bestätigt jede Änderung.

## Aufbau

```
Widget (QML)  ─┐
               ├─►  todotxt-cli (Node, aus cli/cli.ts)  ─►  todo.txt / archive.txt
KRunner (Py)  ─┘
```

- `cli/core.ts`: Ansichten, Gruppen, Datumsangaben, Zeilenänderungen auf Basis von `src/services/todoParser.ts` und `nlpParser.ts`.
- `cli/cli.ts`: Befehle `list`, `stat`, `preview`, `config`, `init`, `add`, `done`, `priority`, `due`, `threshold`, `edit`, `delete`, `archive`, `undo`; Antworten als JSON, Textargumente URI-kodiert. Jede Änderung liest frisch, findet die Zeile über ihren Text, schreibt nur bei unveränderter Datei (sonst `conflict`), legt täglich `todo.txt.plasma.bak` an und merkt sich die letzten 30 Stände für Rückgängig (`~/.cache/todotxt-plasma/undo.json`).
- `plasmoid/`: das Widget (`main.qml` Daten und Aufrufe, `FullRepresentation.qml` Liste und Tastatur, `TaskItem.qml`, `CompactRepresentation.qml`, Einstellungen). `plasmoid-core.ts` wird für Vorschau und Datumsvorschläge zu `contents/code/core.js` gebaut.
- `krunner/`: D-Bus-Runner (`org.kde.krunner1`) und `setup.sh`, das ihn über `~/.local/share/dbus-1/services` aktiviert.
- Das `.plasmoid`-Paket ist eigenständig: `contents/code/` enthält `todotxt-cli.mjs` (mit `todotxt-cli.sh`, das Node sucht) und `krunner/`.
- Tests: `npm test` (`cli/cli.test.ts`).
