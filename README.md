# Todo.txt

Eine elegante, moderne und serverlose App zur Verwaltung von Aufgaben im standardmäßigen `todo.txt`-Format. Sie läuft im Browser, als Android- und Desktop-App, eingebettet in Obsidian, Chrome/Edge und Claude sowie als KDE-Plasma-Widget. Überall wird dieselbe `todo.txt` gelesen und geschrieben.

🌐 **Direkt im Browser nutzen (Web-App):** [https://lipponer.de/2do/](https://lipponer.de/2do/)

---

## Features

- 📑 **Klassisches todo.txt-Format:** Volle Kompatibilität mit dem Standard (Prioritäten, `+Projekte`, `@Kontexte`, `due:`, `t:`, `rec:`).
- 📁 **Lokaler Modus (Standard):** Ohne Anmeldung eine lokale `todo.txt` direkt verknüpfen.
- 🗣️ **Natürliche Datumsangaben:** „morgen“, „freitag“, „in 3 tagen“, „am 5.12.“ werden beim Eintippen zu `due:`.
- 🗂️ **Ansichten:** Liste, Kanban, Smart-Listen, gespeicherte Ansichten, Direkt-Editor und Produktivitäts-Dashboard.
- 🔄 **Experimentelle Sync-Features (optional):** OneDrive, Google Drive, WebDAV (Nextcloud, ownCloud …) und GitHub/Git.
- 🌓 **Dark Mode, Dichte und Sprachen:** Anpassbare Darstellung.
- 🧩 **Integrationen:** Obsidian-Plugin, Browser-Erweiterung für Chrome/Edge und Claude-Artefakt (siehe unten).

---

## Installation & Downloads (Endnutzer)

### 📱 Android App (Native & Offline-First)
Die native Android-App arbeitet offline und speichert die Aufgaben auf dem Gerät, wahlweise in einem selbst gewählten Ordner, zum Beispiel einem mit Syncthing abgeglichenen.

*   🧪 **[Teilnahme am Google Play Beta-Test im Web](https://play.google.com/apps/testing/de.lipponer.www.twa)** (Aktivierung des Test-Zugangs über dein Google-Konto)
*   📱 **[Teilnahme über Google Play auf dem Smartphone](https://play.google.com/store/apps/details?id=de.lipponer.www.twa)** (Download der Testversion über den Play Store)

### 💻 Desktop App (Windows / Linux, Electron)
- **Tray-Icon:** Die Anwendung läuft dezent im Hintergrund in der Infoleiste.
- **Kompakte Mobilansicht:** Ein Klick auf das Tray-Icon blendet ein schmales Aufgabenfenster an der Taskleiste ein.
- **Minimieren in den Tray:** `X` schließt das Fenster, die App läuft im Hintergrund weiter.
- **Auto-Updater** (Windows): Die Anwendung aktualisiert sich selbstständig.

👉 **[Downloads im neuesten GitHub-Release](https://github.com/ichthys2k/todotxt/releases/latest):** Windows-Installer (`TodoTxt-Windows-Setup.exe`), portable EXE (`TodoTxt-Windows-Portable.exe`) und Arch/CachyOS-Paket (`TodoTxt-Linux-*.pkg.tar.zst`).

### 🔌 Integrationen

| Integration | Was sie kann | Anleitung |
| --- | --- | --- |
| **Obsidian-Plugin** | Rechte Seitenleiste mit der vollen App, automatisch gefiltert auf das Projekt der geöffneten Notiz (Frontmatter `Kontext/Kurs` bzw. erstes Tag einer Projektdatei); volle App im eigenen Tab; übernimmt Farben und Hell/Dunkel des Obsidian-Themes. Desktop und Handy. | [`obsidian/README.md`](obsidian/README.md) |
| **Browser-Erweiterung** (Chrome, Edge, Chromium, Brave) | Volle App in der Seitenleiste; Rechtsklick „Als Aufgabe speichern“; Adressleiste `todo …`; Zahl der fälligen Aufgaben am Symbol. Dateizugriff über ein kleines Hilfsprogramm (Native Messaging). | [`browser/README.md`](browser/README.md) |
| **KDE Plasma 6** | Widget für Kontrollleiste und Desktop (Zahl der fälligen Aufgaben, Ansichten, Suche, Eingabe mit Datumserkennung und Vorschlägen, alles per Tastatur) und KRunner-Plugin (`todo …` mit Alt+Leertaste). | [`plasma/README.md`](plasma/README.md) |
| **Claude-Artefakt** | Volle App als Artefakt in Claude; speichert wahlweise privat in Claude, in einer `todo.txt` in Google Drive, nur im Browser oder (für den Besitzer) in der lokalen Datei über einen lokalen MCP-Server. | [`artifact/README.md`](artifact/README.md) |

Alle Integrationen nutzen denselben App-Code. Sie stellen der App eine Electron-kompatible Datei-Schnittstelle (`window.electronAPI`) bereit, sodass sie überall ihren erprobten Dateimodus verwendet (siehe [`src/utils/hostEnv.ts`](src/utils/hostEnv.ts)).

---

## 🛠️ Entwicklung & Build-Anleitung (Für Entwickler)

### 1. Voraussetzungen & Lokale Ausführung
Stelle sicher, dass [Node.js](https://nodejs.org/) (Version 18 oder neuer) installiert ist.

1. **Repository klonen:**
   ```bash
   git clone https://github.com/ichthys2k/todotxt.git
   cd todotxt
   ```
2. **Abhängigkeiten installieren:**
   ```bash
   npm install
   ```
3. **Konfiguration einrichten:**
   Kopiere die `.env.example` zu `.env` und pflege deine API-Schlüssel ein (siehe unten):
   ```bash
   cp .env.example .env
   ```
4. **Entwicklungsserver starten:**
   ```bash
   npm run dev
   ```
   Die App läuft lokal auf `http://localhost:5173`.
5. **Tests, Lint und Produktions-Build:**
   ```bash
   npm test
   npm run lint
   npm run build
   ```

### 2. API-Konfiguration (`.env`)
Erstelle eine `.env`-Datei im Hauptverzeichnis des Projekts.

*   **Firebase (Benutzerverwaltung/Datenbank):** Konfiguriere die Web-App-Daten (`VITE_FIREBASE_*`) in der Firebase Console.
*   **Microsoft MSAL (OneDrive):** Registriere eine SPA-Anwendung in Microsoft Entra ID mit den entsprechenden Redirect-URIs und Scopes (`Files.ReadWrite`, `offline_access`) und setze `VITE_MSAL_CLIENT_ID`.
*   **Google Drive Sync:** Aktiviere Google Drive- und Picker-APIs in der Google Cloud Console, erstelle einen OAuth-Client sowie API-Key und setze `VITE_GOOGLE_CLIENT_ID`, `VITE_GOOGLE_API_KEY` und `VITE_GOOGLE_APP_ID`.

### 3. Native Android App bauen (Capacitor)
```bash
# Kompiliert das Web-Projekt und synchronisiert alle Assets mit dem Android-Ordner
npm run cap:build

# Öffnet das native Android-Projekt in Android Studio
npm run cap:open
```

### 4. Desktop-App bauen (Electron)
```bash
# Windows: portable ZIP, portable EXE, Installer
npm run electron:portable
npm run electron:exe
npm run electron:installer

# Linux: Arch/CachyOS-Paket bzw. AppImage
npm run electron:pacman
npm run electron:appimage
```

### 5. Integrationen bauen
```bash
# Obsidian-Plugin (main.js + app.html) bauen und in Vaults kopieren
node obsidian/build.mjs --deploy <Pfad-zum-Vault> [<weiterer-Vault> …]

# Browser-Erweiterung bauen; mit --install nach ~/.local/share/todotxt-browser/extension kopieren
node browser/build.mjs --install
# Hilfsprogramm für den Dateizugriff einmal je Rechner registrieren
node browser/native/install.mjs

# KDE-Plasma-Widget, todotxt-cli und KRunner bauen und installieren
node plasma/build.mjs --install

# Claude-Artefakt bauen: dist-artifact/todotxt-desktop.html (persönlich) und todotxt-public.html (zum Teilen)
npm run artifact:build
```

### 6. Web-Deploy
```bash
# Baut die Web-App und lädt sie per SFTP hoch (Zugangsdaten in .env)
npm run deploy
```

---

## Lizenz

Dieses Projekt ist unter der **MIT-Lizenz** lizenziert. Siehe die Datei [LICENSE](LICENSE) für Details.
