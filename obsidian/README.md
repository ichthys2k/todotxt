# Todo.txt für Obsidian

Obsidian-Plugin (`todotxt-kursaufgaben`) mit zwei Ansichten auf dieselbe `todo.txt`:

- **Kursaufgaben** (rechte Seitenleiste): Aufgaben zum Kurs der geöffneten Stunde. Standard ist die
  volle App im schmalen Layout, gefiltert auf `+kurs/…` oder `@kurs/…` (Filter per `HOST_FILTER_EVENT`, siehe
  `src/utils/hostEnv.ts`). Alternativ, je Gerät einstellbar: eine kompakte Liste.
  Zuordnung: Stunden über `Kontext/Kurs: @kurs/m/6c` → `+kurs/m/6c`; Projektdateien (Kategorie
  „Projekt“ oder Name „… - Projektplanung“) über ihr erstes Tag, z. B. `stvp` → `+stvp`.
  Eine Aufgabe gehört dazu, wenn sie das Projekt **oder** den gleichnamigen Kontext trägt
  (`+kurs/m/6c` oder `@kurs/m/6c`, ebenso `+stvp` oder `@stvp`).
- **Todo.txt** (Tab): die vollständige Web-App. Sie läuft in einem iframe und nutzt ihren
  Electron-Dateimodus. Das Plugin stellt dafür ein kompatibles `window.electronAPI` bereit
  (siehe `plugin/main.ts` und `src/utils/hostEnv.ts`).

## Bauen und installieren

```bash
npm run obsidian:build                                   # nur bauen -> dist-obsidian/
node obsidian/build.mjs --deploy <vault> [<vault> ...]   # bauen und in Vaults kopieren
```

Der Build erzeugt `main.js` (Plugin), `app.html` (die ganze App als eine Datei),
`manifest.json` und `styles.css`. `@capacitor/*` wird durch `app/capacitor-stub.ts` ersetzt,
weil Obsidian mobile selbst auf Capacitor läuft.

## Pfade

Die Pfade zu `todo.txt` und `archive.txt` werden je Gerät gespeichert (Obsidian-localStorage),
nicht im synchronisierten Vault. Am Rechner gehen absolute Pfade (`~/sync/todotxt/todo.txt`),
auf dem Handy nur Pfade innerhalb des Vaults. Die App darf nur diese beiden Dateien lesen und schreiben.

## Aussehen

Die App übernimmt Farben, Schrift und Hell/Dunkel des aktiven Obsidian-Themes (`app/hostTheme.ts`).
Dazu werden die Tailwind-Variablen `--color-slate-*` (Neutraltöne) und `--color-indigo-*` (Akzent)
auf Obsidian-Variablen wie `--background-primary`, `--text-normal` und `--interactive-accent` umgelegt.
Bei einem Theme-Wechsel (`css-change`) schickt das Plugin `todotxt:host-style` an alle eingebetteten Apps.
