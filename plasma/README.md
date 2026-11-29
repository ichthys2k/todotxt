# Todo.txt für KDE Plasma 6

Ein Widget für Kontrollleiste und Desktop sowie ein KRunner-Plugin für deine `todo.txt`. Beide nutzen den Parser und die Datumserkennung der Web-App und lassen sich vollständig per Tastatur bedienen.

## Einrichten

```bash
node plasma/build.mjs --install      # Widget, todotxt-cli und KRunner installieren bzw. aktualisieren
node plasma/build.mjs --uninstall    # alles wieder entfernen
```

Voraussetzungen: Plasma 6, Node.js (für `todotxt-cli`), Python 3 mit `dbus-python` und `PyGObject` (für KRunner).

Danach: Rechtsklick auf die Kontrollleiste → **Widgets hinzufügen** → **Todo.txt**. Unter **Einrichten → Tastenkürzel** legst du ein Kürzel zum Öffnen fest (z. B. Meta+T), unter **Allgemein** die Pfade (Standard `~/sync/todotxt/todo.txt`, `archive.txt` daneben), die Startansicht, die Zahl am Symbol und den Befehl für „Volle App öffnen“.

## Widget

- **Symbol** mit Zahl (heute fällig + überfällig, rot bei Überfälligem); Mittelklick öffnet die volle App.
- **Eine Eingabezeile für alles:** Tippen filtert, **Enter** trägt ein. „morgen“, „freitag“, „in 3 tagen“, „am 5.12.“, „wochenende“ … werden zu `due:`; eine Vorschau zeigt die Zeile vor dem Eintragen.
- **Vorschläge** nach `+`, `@`, `who:`, `due:`, `t:` (aus deiner Datei bzw. Datumswörter), **↑/↓**, **Tab/Enter**.
- **Ansichten 1–8:** Heute · Woche · Überfällig · Wichtig · Alle · Später (`t:`) · Ohne Projekt · Erledigt, gruppiert nach Fälligkeit.

| Taste | Wirkung |
| --- | --- |
| **↓** (in der Eingabe) | in die Liste |
| **↑/↓ j/k Pos1/Ende Bild↑/↓** | bewegen |
| **Leertaste / X** | erledigt bzw. wieder offen (mit `rec:`-Folgeaufgabe) |
| **A B C / 0** | Priorität setzen / entfernen |
| **E / F2** | Zeile bearbeiten |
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
- `cli/cli.ts`: Befehle `list`, `stat`, `preview`, `add`, `done`, `priority`, `due`, `threshold`, `edit`, `delete`, `archive`, `undo`; Antworten als JSON, Textargumente URI-kodiert. Jede Änderung liest frisch, findet die Zeile über ihren Text, schreibt nur bei unveränderter Datei (sonst `conflict`), legt täglich `todo.txt.plasma.bak` an und merkt sich die letzten 30 Stände für Rückgängig (`~/.cache/todotxt-plasma/undo.json`).
- `plasmoid/`: das Widget (`main.qml` Daten und Aufrufe, `FullRepresentation.qml` Liste und Tastatur, `TaskItem.qml`, `CompactRepresentation.qml`, Einstellungen). `plasmoid-core.ts` wird für Vorschau und Datumsvorschläge zu `contents/code/core.js` gebaut.
- `krunner/`: D-Bus-Runner (`org.kde.krunner1`) mit Aktivierung über `~/.local/share/dbus-1/services`.
- Tests: `npm test` (`cli/cli.test.ts`).
