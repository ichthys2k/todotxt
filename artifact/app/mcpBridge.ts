/* eslint-disable @typescript-eslint/no-explicit-any -- the Claude artifact runtime is used without a type package */
/**
 * File access for the app inside a Claude artifact.
 *
 * Two ways, both offered as an Electron-compatible `electronAPI`, so the web
 * app uses its existing Electron file code path:
 * - "mcp": the local MCP server `todotxt` (host:todotxt, ~/sync/claude/mcp/todotxt-mcp.mjs)
 *   with read_todo / stat_todo / write_todo. Works in the Claude desktop app on
 *   every OS where the server is configured.
 * - "desktop": the artifact installed as desktop app with full file access
 *   (macOS/Windows), reading ~/sync/todotxt/ directly.
 */
export const MCP_SERVER = 'host:todotxt';

type Listener = (type: 'todo' | 'archive') => void;

export interface FileBackend {
  name: 'mcp' | 'desktop' | 'db' | 'drive' | 'browser';
  /** How often to look for changes made elsewhere (default 3 s). */
  pollMs?: number;
  /** A missing todo.txt is an empty list (new storages) instead of an error. */
  missingIsEmpty?: boolean;
  read(file: string): Promise<{ content: string; mtimeMs: number } | null>;
  stat(file: string): Promise<number | null>;
  write(file: string, content: string, expectedMtimeMs?: number): Promise<number>;
}

const codeOf = (e: any): string => e?.result?.structuredContent?.code || e?.code || 'error';

export const mcpBackend = (mcp: any): FileBackend => ({
  name: 'mcp',
  async read(file) {
    try {
      const r = await mcp.callTool(MCP_SERVER, 'read_todo', { file }, { cache: false });
      return { content: String(r.payload?.content ?? ''), mtimeMs: Number(r.payload?.mtimeMs ?? 0) };
    } catch (e) {
      if (codeOf(e) === 'not_found') return null;
      throw e;
    }
  },
  async stat(file) {
    const r = await mcp.callTool(MCP_SERVER, 'stat_todo', { file }, { cache: false });
    return r.payload?.exists ? Number(r.payload.mtimeMs) : null;
  },
  async write(file, content, expectedMtimeMs) {
    try {
      const args: Record<string, unknown> = { file, content };
      if (typeof expectedMtimeMs === 'number') args.expectedMtimeMs = expectedMtimeMs;
      const r = await mcp.callTool(MCP_SERVER, 'write_todo', args, { cache: false });
      return Number(r.payload?.mtimeMs ?? 0);
    } catch (e) {
      if (codeOf(e) === 'conflict') throw new Error('Die Datei wurde inzwischen von außen geändert. Bitte neu laden.', { cause: e });
      if (codeOf(e) === 'cancelled') throw new Error('Speichern wurde in der Claude-App abgelehnt.', { cause: e });
      throw e;
    }
  },
});

export const desktopBackend = (fs: any, dir = '~/sync/todotxt'): FileBackend => {
  const full = (file: string) => `${dir}/${file}`;
  return {
    name: 'desktop',
    async read(file) {
      if (!(await fs.exists(full(file)))) return null;
      const content = await fs.readFile(full(file), 'utf8');
      return { content, mtimeMs: (await fs.stat(full(file))).mtimeMs };
    },
    async stat(file) {
      return (await fs.exists(full(file))) ? (await fs.stat(full(file))).mtimeMs : null;
    },
    async write(file, content, expectedMtimeMs) {
      if (typeof expectedMtimeMs === 'number' && (await fs.exists(full(file)))) {
        const now = (await fs.stat(full(file))).mtimeMs;
        if (Math.abs(now - expectedMtimeMs) > 1) throw new Error('Die Datei wurde inzwischen von außen geändert. Bitte neu laden.');
      }
      await fs.writeFile(full(file), content, 'utf8');
      return (await fs.stat(full(file))).mtimeMs;
    },
  };
};

/** The Electron-compatible API the app expects, on top of a backend. */
export const createElectronApi = (backend: FileBackend) => {
  const paths = { todo: 'todo.txt', archive: 'archive.txt' };
  const mtimes: Record<string, number> = {};
  const listeners = new Set<Listener>();
  let polling: ReturnType<typeof setInterval> | null = null;
  let busy = false;

  const poll = async () => {
    if (busy || document.visibilityState !== 'visible') return;
    for (const type of ['todo', 'archive'] as const) {
      const file = paths[type];
      try {
        const m = (await backend.stat(file)) ?? 0;
        if (mtimes[file] !== undefined && m !== mtimes[file]) {
          mtimes[file] = m;
          for (const l of listeners) l(type);
        } else mtimes[file] = m;
      } catch { /* next round */ }
    }
  };

  return {
    readFile: async (file: string) => {
      const r = await backend.read(file);
      if (!r) {
        if (file === paths.archive || backend.missingIsEmpty) { mtimes[file] = 0; return ''; } // nothing stored yet
        throw new Error('todo.txt nicht gefunden (~/sync/todotxt/todo.txt)');
      }
      mtimes[file] = r.mtimeMs;
      return r.content;
    },
    writeFile: async (file: string, content: string) => {
      busy = true;
      try {
        const expected = mtimes[file] ? mtimes[file] : undefined;
        mtimes[file] = await backend.write(file, content, expected);
      } finally {
        busy = false;
      }
    },
    selectFile: async (title: string) => (title.includes('archive') ? paths.archive : paths.todo),
    getPaths: async () => ({ ...paths }),
    setPaths: async () => { /* fixed: ~/sync/todotxt/ */ },
    onFileChanged: (cb: Listener) => {
      listeners.add(cb);
      if (!polling) polling = setInterval(poll, backend.pollMs ?? 3000);
      return () => {
        listeners.delete(cb);
        if (!listeners.size && polling) { clearInterval(polling); polling = null; }
      };
    },
    showMainWindow: async () => {},
    closeWidgetWindow: async () => {},
    checkForUpdates: async () => {},
    onUpdaterStatus: () => {},
  };
};
