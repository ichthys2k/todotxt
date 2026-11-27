/* eslint-disable @typescript-eslint/no-explicit-any, react-refresh/only-export-components -- entry point; Claude artifact runtime without types */
/**
 * The full Todo.txt web app as a Claude artifact ("Todo.txt Desktop").
 * File access: local MCP server host:todotxt, or the artifact's desktop app
 * with full file access where that is granted (see mcpBridge.ts).
 */
import { StrictMode, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import '../../src/index.css';
import { TodoApp } from '../../src/components/TodoApp';
import { applyTheme } from '../../src/services/themeService';
import { applyDensity } from '../../src/services/densityService';
import { createElectronApi, desktopBackend, mcpBackend, MCP_SERVER, type FileBackend } from './mcpBridge';

const root = createRoot(document.getElementById('root')!);
const claude = (window as any).claude;

const capability = async (name: string): Promise<any> => {
  try { return (await claude?.use?.(name)) ?? null; } catch { return null; }
};

const Box = ({ children }: { children: ReactNode }) => (
  <div style={{ padding: 20, fontFamily: 'system-ui, sans-serif', lineHeight: 1.5, maxWidth: 560 }}>{children}</div>
);

const mountApp = (backend: FileBackend) => {
  window.electronAPI = createElectronApi(backend);
  window.__todoTxtHost = { name: 'artifact' };
  try {
    localStorage.setItem('todo_txt_last_mode', 'local');
    localStorage.setItem('todo_txt_local_setup_complete', 'true');
  } catch { /* storage blocked: the app still works for this session */ }
  root.render(
    <StrictMode>
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-200 flex flex-col font-sans">
        <main className="flex-1 flex flex-col overflow-hidden">
          <TodoApp storageMode="local" username={null} onLogout={() => window.location.reload()} onSetupSync={() => window.location.reload()} />
        </main>
      </div>
    </StrictMode>,
  );
};

/** First MCP call asks the viewer for consent, so it starts from a click. */
const Connect = ({ backend, reason }: { backend: FileBackend; reason?: string }) => {
  const [state, setState] = useState<'idle' | 'busy' | string>('idle');
  const open = async () => {
    setState('busy');
    try {
      const r = await backend.read('todo.txt');
      if (!r) throw new Error('Unter ~/sync/todotxt/ liegt keine todo.txt.');
      mountApp(backend);
    } catch (e: any) {
      const code = e?.code || '';
      setState(
        code === 'server_not_connected'
          ? 'Der lokale todo.txt-Server ist nicht erreichbar. Öffne das Artefakt in der Claude-Desktop-App auf dem Rechner, auf dem der Server „todotxt“ eingerichtet ist.'
          : code === 'not_in_manifest' || code === 'approval_required' || code === 'cancelled'
            ? 'Der Zugriff auf den todo.txt-Server wurde nicht erlaubt.'
            : String(e?.message || e),
      );
    }
  };
  return (
    <Box>
      <h2 style={{ fontSize: 18, margin: '0 0 8px' }}>Todo.txt</h2>
      <p>Die App liest und schreibt deine <code>~/sync/todotxt/todo.txt</code> über den lokalen todo.txt-Server. Claude fragt beim ersten Mal nach der Erlaubnis.</p>
      {reason && <p style={{ opacity: 0.75 }}>{reason}</p>}
      <button onClick={open} disabled={state === 'busy'} style={{ padding: '8px 16px', borderRadius: 8, border: '1px solid #888', cursor: 'pointer', fontSize: 15 }}>
        {state === 'busy' ? 'Verbinde …' : 'todo.txt öffnen'}
      </button>
      {state !== 'idle' && state !== 'busy' && <p style={{ color: '#dc2626' }}>{state}</p>}
    </Box>
  );
};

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

const start = async () => {
  try { applyTheme(); applyDensity(); } catch { /* defaults */ }
  routeDownloads();

  // 1) Desktop app with full file access (macOS/Windows), when already granted
  const desktop = await capability('desktop');
  if (desktop?.fs) {
    const st = await desktop.permissions?.state?.('full-access').catch(() => 'unavailable');
    if (st === 'granted') return mountApp(desktopBackend(desktop.fs));
  }

  // 2) Local MCP server (Linux and everywhere it is configured)
  const mcp = await capability('mcp');
  if (mcp) {
    const backend = mcpBackend(mcp);
    const perms = await capability('permissions');
    const st = perms ? await perms.state('mcp:' + MCP_SERVER).catch(() => 'prompt') : 'prompt';
    if (st === 'granted') {
      try {
        if (await backend.read('todo.txt')) return mountApp(backend);
      } catch { /* fall through to the connect screen */ }
    }
    root.render(<Connect backend={backend} />);
    return;
  }

  root.render(
    <Box>
      <h2 style={{ fontSize: 18, margin: '0 0 8px' }}>Todo.txt</h2>
      <p>Diese App bearbeitet deine lokale todo.txt und läuft nur in der Claude-Desktop-App auf einem Rechner mit eingerichtetem todo.txt-Server.</p>
    </Box>,
  );
};

void start();
