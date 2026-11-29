/* eslint-disable @typescript-eslint/no-explicit-any, react-refresh/only-export-components -- entry point; Claude artifact runtime without types */
/**
 * The full Todo.txt web app as a Claude artifact.
 *
 * Where the tasks live is chosen on a start page and remembered per browser:
 * - local todo.txt via the MCP server host:todotxt (only the artifact's owner)
 *   or the installed desktop app with full file access (macOS/Windows),
 * - the artifact's own store, private per person ("In Claude"),
 * - a todo.txt in Google Drive,
 * - this browser only (for visitors who may not write to the store).
 */
import { StrictMode, useEffect, useState, type ChangeEvent, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import '../../src/index.css';
import { TodoApp } from '../../src/components/TodoApp';
import { applyTheme } from '../../src/services/themeService';
import { applyDensity } from '../../src/services/densityService';
import { createElectronApi, desktopBackend, mcpBackend, MCP_SERVER, type FileBackend } from './mcpBridge';
import { browserBackend, dbBackend, DRIVE, driveApi, driveBackend, loadDriveState, saveDriveState, type DriveFile } from './storages';

type Mode = 'local' | 'db' | 'drive' | 'browser';
const CHOICE = 'todotxt-artifact/storage';

const root = createRoot(document.getElementById('root')!);
const claude = (window as any).claude;

const capability = async (name: string): Promise<any> => {
  try { return (await claude?.use?.(name)) ?? null; } catch { return null; }
};
const loadChoice = (): Mode | null => { try { return localStorage.getItem(CHOICE) as Mode | null; } catch { return null; } };
const saveChoice = (m: Mode | null) => { try { if (m) localStorage.setItem(CHOICE, m); else localStorage.removeItem(CHOICE); } catch { /* per visit */ } };

/**
 * The app exports files through `<a download href="blob:…">`. The artifact frame
 * blocks such downloads, so those clicks go through the `downloads` capability.
 * The blob is remembered when its URL is created, because the app revokes the
 * URL right after the click.
 */
const routeDownloads = () => {
  const blobs = new Map<string, Blob>();
  const create = URL.createObjectURL.bind(URL);
  URL.createObjectURL = (obj: Blob | MediaSource) => {
    const url = create(obj);
    if (obj instanceof Blob) blobs.set(url, obj);
    return url;
  };
  document.addEventListener('click', (e) => {
    const a = (e.target as Element | null)?.closest?.('a[download]') as HTMLAnchorElement | null;
    if (!a) return;
    const blob = blobs.get(a.href);
    if (!blob) return;
    e.preventDefault();
    const filename = a.download || 'todo.txt';
    void capability('downloads').then((downloads) => {
      if (!downloads) return window.alert?.('Speichern ist in dieser Ansicht nicht möglich.');
      return downloads.save({ filename, data: blob }).catch(() => { /* declined or unavailable */ });
    });
  }, true);
};

// ---------- what this viewer can use ----------
type Env = {
  isOwner: boolean;
  uid: string | null;
  canWriteDb: boolean;
  db: any;
  mcp: any;
  desktopFs: any;
};

async function detect(): Promise<Env> {
  const [user, db, mcp, desktop] = await Promise.all([capability('user'), capability('db'), capability('mcp'), capability('desktop')]);
  const isOwner = (await user?.isOwner?.().catch(() => false)) ?? false;
  const uid = (await user?.id?.().catch(() => null)) ?? null;
  const can = await user?.can?.('data.write').catch(() => null);
  let desktopFs = null;
  if (desktop?.fs) {
    const st = await desktop.permissions?.state?.('full-access').catch(() => 'unavailable');
    if (st === 'granted') desktopFs = desktop.fs;
  }
  return { isOwner, uid, canWriteDb: !!db && !!uid && can !== false, db, mcp, desktopFs };
}

function backendFor(mode: Mode, env: Env): FileBackend | null {
  switch (mode) {
    case 'local': return env.desktopFs ? desktopBackend(env.desktopFs) : env.mcp ? mcpBackend(env.mcp) : null;
    case 'db': return env.canWriteDb ? dbBackend(env.db, env.uid!) : null;
    case 'drive': return env.mcp && loadDriveState().todo ? driveBackend(env.mcp) : null;
    case 'browser': return browserBackend();
  }
}

const LABEL: Record<Mode, string> = {
  local: 'Lokale todo.txt',
  db: 'In Claude gespeichert',
  drive: 'Google Drive',
  browser: 'Nur in diesem Browser',
};

// ---------- the app ----------
function mountApp(mode: Mode, backend: FileBackend, env: Env) {
  saveChoice(mode);
  window.electronAPI = createElectronApi(backend);
  window.__todoTxtHost = { name: 'artifact' };
  try {
    localStorage.setItem('todo_txt_last_mode', 'local');
    localStorage.setItem('todo_txt_local_setup_complete', 'true');
  } catch { /* storage blocked: the app still works for this visit */ }
  const back = () => { saveChoice(null); root.render(<Chooser env={env} />); };
  root.render(
    <StrictMode>
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-200 flex flex-col font-sans">
        <div className="flex items-center justify-between gap-2 px-3 py-1 text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
          <span>Speicherort: {LABEL[mode]}</span>
          <button className="underline hover:text-slate-900 dark:hover:text-slate-100" onClick={back}>wechseln</button>
        </div>
        <main className="flex-1 flex flex-col overflow-hidden">
          <TodoApp storageMode="local" username={null} onLogout={back} onSetupSync={back} />
        </main>
      </div>
    </StrictMode>,
  );
}

// ---------- start page ----------
const Page = ({ children }: { children: ReactNode }) => (
  <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-200 font-sans">
    <div className="max-w-xl mx-auto p-5 flex flex-col gap-4">{children}</div>
  </div>
);

const Card = ({ title, text, children }: { title: string; text: ReactNode; children?: ReactNode }) => (
  <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col gap-2">
    <h2 className="font-semibold">{title}</h2>
    <div className="text-sm text-slate-600 dark:text-slate-400">{text}</div>
    {children && <div className="flex flex-wrap items-center gap-2 pt-1">{children}</div>}
  </section>
);

const Btn = ({ onClick, children, primary, disabled }: { onClick: () => void; children: ReactNode; primary?: boolean; disabled?: boolean }) => (
  <button
    onClick={onClick}
    disabled={disabled}
    className={`px-3 py-1.5 rounded-md text-sm border disabled:opacity-50 ${primary ? 'bg-indigo-600 border-indigo-600 text-white hover:bg-indigo-700' : 'border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
  >
    {children}
  </button>
);

const errText = (e: any): string => {
  const code = e?.code || '';
  if (code === 'server_not_connected') return 'Nicht erreichbar: Der Dienst ist für dich in dieser Ansicht nicht verbunden.';
  if (code === 'needs_reauth') return 'Bitte verbinde Google Drive in den claude.ai-Einstellungen unter „Connectors“ neu.';
  if (code === 'approval_required') return 'Der Zugriff wurde nicht erlaubt (approval_required): Die Rückfrage der Claude-App wurde abgelehnt oder nicht angezeigt. Klicke erneut auf „Öffnen“ und bestätige die Rückfrage, oder erlaube den Zugriff unter „Berechtigungen öffnen“.';
  if (code === 'not_in_manifest') return 'Der Zugriff ist für dieses Artefakt ausgeschaltet (not_in_manifest). Erlaube ihn unter „Berechtigungen öffnen“.';
  if (code === 'cancelled') return 'Der Zugriff wurde in der Claude-App abgelehnt (cancelled). Klicke erneut auf „Öffnen“ und bestätige die Rückfrage.';
  if (code === 'invalid_argument') return 'Du darfst in diesem Artefakt nichts speichern. Nutze „Nur in diesem Browser“.';
  return String(e?.message || e);
};

/**
 * Asks for a connector grant from the viewer's click, so the dialog shows
 * reliably. Answers the state after asking ("granted", "denied", "prompt",
 * "unavailable"), or "unknown" where permissions cannot be read.
 */
const ensureGrant = async (name: string): Promise<string> => {
  const perms = await capability('permissions');
  if (!perms) return 'unknown';
  const st = await perms.state(name).catch(() => 'prompt');
  if (st !== 'prompt') return st;
  const r = await perms.request([name]).catch(() => null);
  return r?.[name] ?? 'unknown';
};

const deniedText = (what: string, st: string) =>
  `Der Zugriff auf ${what} ist für dieses Artefakt nicht freigegeben (${st}). Lade die Seite neu und klicke noch einmal, oder schalte ihn unter „Berechtigungen öffnen“ ein.`;

/** Reads a picked todo.txt and stores it in a backend (replacing what is there). */
const ImportButton = ({ backend, onDone }: { backend: FileBackend; onDone: (msg: string) => void }) => {
  const [pending, setPending] = useState<string | null>(null);
  const pick = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f) void f.text().then(setPending);
  };
  const store = async () => {
    if (pending === null) return;
    try {
      const cur = await backend.read('todo.txt');
      await backend.write('todo.txt', pending, cur?.mtimeMs);
      onDone(`${pending.split(/\r?\n/).filter((l) => l.trim()).length} Aufgaben importiert.`);
    } catch (err) {
      onDone(errText(err));
    }
    setPending(null);
  };
  return pending === null ? (
    <label className="px-3 py-1.5 rounded-md text-sm border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
      todo.txt importieren …
      <input type="file" accept=".txt,text/plain" className="hidden" onChange={pick} />
    </label>
  ) : (
    <>
      <span className="text-sm">{pending.split(/\r?\n/).filter((l) => l.trim()).length} Aufgaben ersetzen den bisherigen Inhalt.</span>
      <Btn primary onClick={() => void store()}>Importieren</Btn>
      <Btn onClick={() => setPending(null)}>Abbrechen</Btn>
    </>
  );
};

const DrivePicker = ({ env, onBack }: { env: Env; onBack: () => void }) => {
  const api = driveApi(env.mcp);
  const [files, setFiles] = useState<DriveFile[] | null>(null);
  const [msg, setMsg] = useState<string>('Suche nach todo.txt in deiner Google Drive …');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.findFiles('todo.txt').then(
      (f) => { setFiles(f); setMsg(f.length ? '' : 'In deiner Google Drive liegt noch keine todo.txt.'); },
      (e) => setMsg(errText(e)),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const choose = (f: { id: string; parentId: string | null }) => {
    saveDriveState({ todo: { id: f.id, parentId: f.parentId }, archive: null });
    mountApp('drive', driveBackend(env.mcp), env);
  };
  const createNew = async () => {
    setBusy(true);
    try {
      const created = await api.create('todo.txt', '', null);
      choose({ id: String(created.id), parentId: created.parentId ?? null });
    } catch (e) {
      setMsg(errText(e));
      setBusy(false);
    }
  };

  return (
    <Page>
      <h1 className="text-xl font-semibold">todo.txt in Google Drive</h1>
      {msg && <p className="text-sm text-slate-600 dark:text-slate-400">{msg}</p>}
      {files?.map((f) => (
        <Card key={f.id} title="todo.txt" text={`zuletzt geändert ${new Date(f.modifiedTime).toLocaleString('de-DE')}`}>
          <Btn primary onClick={() => choose(f)}>Diese Datei nutzen</Btn>
        </Card>
      ))}
      <Card title="Neue todo.txt" text="Legt eine leere todo.txt in „Meine Ablage“ an. Eine archive.txt im selben Ordner wird für das Archiv genutzt.">
        <Btn onClick={() => void createNew()} disabled={busy}>Neue Datei anlegen</Btn>
      </Card>
      <p className="text-xs text-slate-500">
        Hinweis: Google Drive erlaubt über Claude kein Überschreiben. Jedes Speichern legt die todo.txt neu an und verschiebt die vorige in den Papierkorb von Drive.
      </p>
      <div><Btn onClick={onBack}>Zurück</Btn></div>
    </Page>
  );
};

const Chooser = ({ env }: { env: Env }) => {
  const [drive, setDrive] = useState(false);
  const [note, setNote] = useState('');
  const [localBusy, setLocalBusy] = useState(false);
  const db = env.canWriteDb ? dbBackend(env.db, env.uid!) : null;
  const browser = browserBackend();
  const hasDriveFile = !!loadDriveState().todo;

  if (drive) return <DrivePicker env={env} onBack={() => setDrive(false)} />;

  /** The first call to the local server asks the owner for consent, so it starts from this click. */
  const openLocal = async () => {
    const backend = backendFor('local', env);
    if (!backend) return setNote('Der lokale todo.txt-Server ist hier nicht verfügbar.');
    setLocalBusy(true);
    try {
      if (!env.desktopFs) {
        const st = await ensureGrant('mcp:' + MCP_SERVER);
        if (st === 'denied') { setNote(deniedText('den lokalen todo.txt-Server', st)); setLocalBusy(false); return; }
      }
      if (!(await backend.read('todo.txt'))) throw new Error('Unter ~/sync/todotxt/ liegt keine todo.txt.');
      mountApp('local', backend, env);
    } catch (e) {
      setNote(errText(e));
      setLocalBusy(false);
    }
  };

  const withDrive = async (go: () => void) => {
    const st = await ensureGrant('mcp:' + DRIVE);
    if (st === 'denied') return setNote(deniedText('Google Drive', st));
    go();
  };

  return (
    <Page>
      <div>
        <h1 className="text-xl font-semibold">Todo.txt</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">Aufgaben im todo.txt-Format. Wähle, wo sie gespeichert werden.</p>
      </div>
      {note && <p className="text-sm text-red-600 dark:text-red-400">{note}</p>}
      {note && /approval_required|not_in_manifest|cancelled|denied/.test(note) && (
        <div>
          <Btn onClick={() => void capability('permissions').then((p) => p?.manage?.()).catch(() => setNote('Das Berechtigungsfenster ließ sich nicht öffnen. Nutze das Menü „Berechtigungen“ des Artefakts.'))}>
            Berechtigungen öffnen
          </Btn>
        </div>
      )}

      {env.isOwner && (env.mcp || env.desktopFs) && (
        <Card title="Lokale todo.txt" text={<>Deine Datei <code>~/sync/todotxt/todo.txt</code> über den lokalen todo.txt-Server. Nur für dich als Besitzer dieses Artefakts, in der Claude-Desktop-App.</>}>
          <Btn primary onClick={() => void openLocal()} disabled={localBusy}>{localBusy ? 'Verbinde …' : 'Öffnen'}</Btn>
        </Card>
      )}

      <Card
        title="In Claude speichern"
        text={db
          ? 'Privat für dich: Nur du siehst deine Aufgaben, auf jedem Gerät, auf dem du bei Claude angemeldet bist.'
          : 'Nicht verfügbar: Speichern im Artefakt dürfen nur der Besitzer, eingeladene Bearbeiter und Mitglieder seiner Organisation.'}
      >
        {db && <Btn primary onClick={() => mountApp('db', db, env)}>Öffnen</Btn>}
        {db && <ImportButton backend={db} onDone={setNote} />}
      </Card>

      <Card
        title="Google Drive"
        text={env.mcp
          ? 'Eine todo.txt in deiner Google Drive, über den Google-Drive-Connector von claude.ai. So bleibt sie mit anderen todo.txt-Apps abgeglichen.'
          : 'Nicht verfügbar: Connectors gibt es nur für angemeldete Personen aus der Organisation des Besitzers oder eingeladene Gäste.'}
      >
        {env.mcp && hasDriveFile && <Btn primary onClick={() => void withDrive(() => mountApp('drive', driveBackend(env.mcp), env))}>Zuletzt genutzte Datei öffnen</Btn>}
        {env.mcp && <Btn onClick={() => void withDrive(() => setDrive(true))}>{hasDriveFile ? 'Andere Datei wählen' : 'Datei wählen'}</Btn>}
      </Card>

      <Card title="Nur in diesem Browser" text="Ohne Anmeldung und ohne Abgleich: Die Aufgaben bleiben in diesem Browser und gehen beim Löschen der Browserdaten verloren. Sichere sie über den Export der App.">
        <Btn onClick={() => mountApp('browser', browser, env)}>Öffnen</Btn>
        <ImportButton backend={browser} onDone={setNote} />
      </Card>
    </Page>
  );
};

// ---------- start ----------
const start = async () => {
  try { applyTheme(); applyDensity(); } catch { /* defaults */ }
  routeDownloads();
  const env = await detect();

  const saved = loadChoice();
  if (saved) {
    const backend = backendFor(saved, env);
    if (backend) {
      // The local server asks for consent on its first call; only reopen it directly when already allowed.
      const perms = saved === 'local' && !env.desktopFs ? await capability('permissions') : null;
      const st = perms ? await perms.state('mcp:' + MCP_SERVER).catch(() => 'prompt') : 'granted';
      if (st === 'granted') return mountApp(saved, backend, env);
    }
  }
  root.render(<Chooser env={env} />);
};

void start();
