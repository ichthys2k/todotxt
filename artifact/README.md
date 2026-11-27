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

Exporte der App (`<a download>`) laufen über die `downloads`-Fähigkeit des Artefakts.

Veröffentlichen mit den Fähigkeiten
`{ desktop: {}, downloads: true, mcp: { servers: [{ server: "host:todotxt", tools: ["read_todo", "stat_todo", "write_todo"] }] } }`.
