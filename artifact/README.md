# Todo.txt als Claude-Artefakt

- `todotxt-desktop.html`: die erste, schlanke Fassung (eigener Nachbau, keine Build-Schritte).
- `app/` + `build.mjs`: die **Vollversion**, also die komplette Web-App als eine Artefakt-Seite
  (`node artifact/build.mjs` → `dist-artifact/todotxt-desktop.html`, ca. 1,4 MB).

Dateizugriff wie im Electron-Build über ein kompatibles `electronAPI` (`app/mcpBridge.ts`):
- **MCP:** lokaler Server `todotxt` (`host:todotxt`, Werkzeuge `read_todo`, `stat_todo`, `write_todo`).
  Er muss in `~/.config/Claude/claude_desktop_config.json` eingetragen sein; das Artefakt läuft
  dann in der Claude-Desktop-App dieses Rechners. Schreiben mit `expectedMtimeMs` (Konfliktschutz).
- **Desktop-App:** ist das Artefakt als App mit Vollzugriff installiert (macOS/Windows), liest es
  `~/sync/todotxt/` direkt.

Auf einer Startseite wählt man den Speicherort (gemerkt je Browser, „wechseln“ oben rechts):
- **Lokale todo.txt** (nur der Besitzer): MCP-Server `host:todotxt` bzw. die installierte Desktop-App.
- **In Claude speichern** (`app/storages.ts`, `db`): privat je Person unter `data/users/<id>/todo.txt` und
  `archive.txt`, große Dateien in Teilen. Schreiben dürfen nur der Besitzer, eingeladene Bearbeiter und
  Mitglieder seiner Organisation, nicht Besucher über einen öffentlichen Link.
- **Google Drive** (Connector „Google Drive“): Der Connector kann keine Inhalte überschreiben. Jedes
  Speichern legt die `todo.txt` neu im selben Ordner an und verschiebt die vorige in den Drive-Papierkorb.
  Andere Geräte folgen der jeweils neuesten Datei im Ordner.
- **Nur in diesem Browser** (`localStorage`), mit Import einer todo.txt.

`build.mjs` erzeugt zwei Seiten: `todotxt-desktop.html` (persönlich) und `todotxt-public.html` (ohne
persönliche Namen, `who:me`). Beide deklarieren `host:todotxt`; die Karte „Lokale todo.txt“ sehen
nur Besitzer, und lokale Server antworten ohnehin nur dem Besitzer in seiner Claude-Desktop-App.

Exporte der App (`<a download>`) laufen über die `downloads`-Fähigkeit des Artefakts.

Veröffentlichen mit den Fähigkeiten `user`, `downloads`, `db` (Regeln: Wurzel `write: owner`,
`data/users/{self}` `write: interact`), `mcp` mit „Google Drive“ (`search_files`, `get_file_metadata`,
`download_file_content`, `create_file`, `trash_file`) und `host:todotxt` (`read_todo`, `stat_todo`,
`write_todo`); die persönliche Fassung zusätzlich `desktop`.
