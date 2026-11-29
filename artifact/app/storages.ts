/* eslint-disable @typescript-eslint/no-explicit-any -- the Claude artifact runtime is used without a type package */
/**
 * Storages for the artifact besides the local ones in mcpBridge.ts:
 * - "db":      the artifact's own store, a private area per signed-in person
 *              (data/users/<id>/todo.txt and archive.txt); works across devices.
 * - "drive":   a todo.txt in the person's Google Drive (claude.ai connector).
 *              The connector cannot overwrite a file's content, so a save creates
 *              a new file of the same name in the same folder and moves the
 *              previous one to the Drive trash.
 * - "browser": localStorage of this browser only (for visitors who may not
 *              write to the artifact's store).
 */
import type { FileBackend } from './mcpBridge';

export const DRIVE = 'Google Drive';
export const DRIVE_TOOLS = ['search_files', 'get_file_metadata', 'download_file_content', 'create_file', 'trash_file'];

const conflict = () => new Error('Die Datei wurde inzwischen an anderer Stelle geändert. Bitte neu laden.');

// ---------- artifact store ----------
const CHUNK = 200_000; // characters per document (documents are limited to 256 KiB)

export const dbBackend = (db: any, uid: string): FileBackend => {
  const path = (file: string, part = 0) => `data/users/${uid}/${file}${part ? `~${part}` : ''}`;
  const head = async (file: string) => {
    const snap = await db.doc(path(file)).get();
    return snap.exists ? (snap.data() as { content: string; rev: number; parts?: number }) : null;
  };
  return {
    name: 'db',
    pollMs: 5000,
    missingIsEmpty: true,
    async read(file) {
      const h = await head(file);
      if (!h) return null;
      let content = String(h.content ?? '');
      for (let i = 1; i < (h.parts ?? 1); i++) {
        const snap = await db.doc(path(file, i)).get();
        content += snap.exists ? String(snap.data()?.content ?? '') : '';
      }
      return { content, mtimeMs: Number(h.rev ?? 0) };
    },
    async stat(file) {
      const h = await head(file);
      return h ? Number(h.rev ?? 0) : null;
    },
    async write(file, content, expectedMtimeMs) {
      const h = await head(file);
      if (typeof expectedMtimeMs === 'number' && h && Number(h.rev) !== expectedMtimeMs) throw conflict();
      const rev = Number(h?.rev ?? 0) + 1;
      const chunks: string[] = [];
      for (let i = 0; i < content.length; i += CHUNK) chunks.push(content.slice(i, i + CHUNK));
      if (!chunks.length) chunks.push('');
      for (let i = 1; i < chunks.length; i++) await db.doc(path(file, i)).set({ content: chunks[i] });
      await db.doc(path(file)).set({ content: chunks[0], rev, parts: chunks.length, updatedAt: Date.now() });
      return rev;
    },
  };
};

// ---------- this browser only ----------
export const browserBackend = (): FileBackend => {
  const key = (file: string) => `todotxt-artifact/${file}`;
  const load = (file: string): { content: string; rev: number } | null => {
    try {
      const raw = localStorage.getItem(key(file));
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  };
  return {
    name: 'browser',
    pollMs: 2000,
    missingIsEmpty: true,
    async read(file) {
      const v = load(file);
      return v ? { content: v.content, mtimeMs: v.rev } : null;
    },
    async stat(file) {
      return load(file)?.rev ?? null;
    },
    async write(file, content, expectedMtimeMs) {
      const v = load(file);
      if (typeof expectedMtimeMs === 'number' && v && v.rev !== expectedMtimeMs) throw conflict();
      const rev = (v?.rev ?? 0) + 1;
      try {
        localStorage.setItem(key(file), JSON.stringify({ content, rev }));
      } catch {
        throw new Error('Der Browser-Speicher ist voll oder gesperrt.');
      }
      return rev;
    },
  };
};

// ---------- Google Drive ----------
export type DriveRef = { id: string; parentId: string | null };
export type DriveFile = { id: string; title: string; parentId: string | null; modifiedTime: string };

const DRIVE_STATE = 'todotxt-artifact/drive';
export const loadDriveState = (): { todo: DriveRef | null; archive: DriveRef | null } => {
  try {
    return JSON.parse(localStorage.getItem(DRIVE_STATE) || 'null') ?? { todo: null, archive: null };
  } catch {
    return { todo: null, archive: null };
  }
};
export const saveDriveState = (s: { todo: DriveRef | null; archive: DriveRef | null }) => {
  try { localStorage.setItem(DRIVE_STATE, JSON.stringify(s)); } catch { /* per visit only */ }
};

const quote = (s: string) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

const decodeBase64 = (b64: string): string => {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder('utf-8').decode(bytes).replace(/^\uFEFF/, '');
};

export const driveApi = (mcp: any) => {
  const call = async (tool: string, input: Record<string, unknown>) =>
    (await mcp.callTool(DRIVE, tool, input, { cache: false })).payload as any;
  return {
    /** todo.txt-like files the person can see, newest first. */
    async findFiles(title = 'todo.txt', parentId?: string | null): Promise<DriveFile[]> {
      const q = `title = ${quote(title)} and trashed = false` + (parentId ? ` and parentId = ${quote(parentId)}` : '');
      const r = await call('search_files', { query: q, excludeContentSnippets: true, orderBy: 'modifiedTime desc', pageSize: 20 });
      return ((r?.files ?? []) as any[]).map((f) => ({ id: f.id, title: f.title, parentId: f.parentId ?? null, modifiedTime: f.modifiedTime }));
    },
    async meta(fileId: string) {
      return call('get_file_metadata', { fileId, excludeContentSnippets: true });
    },
    async download(fileId: string): Promise<string> {
      const r = await call('download_file_content', { fileId });
      const b64 = r?.content ?? r?.base64Content ?? r?.data ?? '';
      return b64 ? decodeBase64(String(b64)) : '';
    },
    async create(title: string, content: string, parentId: string | null) {
      const input: Record<string, unknown> = { title, textContent: content, contentMimeType: 'text/plain', disableConversionToGoogleType: true };
      if (parentId) input.parentId = parentId;
      return call('create_file', input);
    },
    async trash(fileId: string) {
      return call('trash_file', { fileId });
    },
  };
};

export const driveBackend = (mcp: any): FileBackend => {
  const api = driveApi(mcp);
  const state = loadDriveState();
  const folder = () => state.todo?.parentId ?? null;

  const refOf = async (file: string): Promise<DriveRef | null> => {
    if (file === 'todo.txt') return state.todo;
    if (state.archive) return state.archive;
    const [found] = await api.findFiles(file, folder());
    if (found) { state.archive = { id: found.id, parentId: found.parentId }; saveDriveState(state); }
    return state.archive;
  };
  const setRef = (file: string, ref: DriveRef) => {
    if (file === 'todo.txt') state.todo = ref; else state.archive = ref;
    saveDriveState(state);
  };
  /** The file was replaced by a save on another device: follow it to the newest one in the folder. */
  const follow = async (file: string): Promise<{ ref: DriveRef; meta: any } | null> => {
    const ref = await refOf(file);
    if (!ref) return null;
    const meta = await api.meta(ref.id).catch(() => null);
    if (meta && !meta.trashed) return { ref, meta };
    const [newest] = await api.findFiles(file, ref.parentId);
    if (!newest) return null;
    const next = { id: newest.id, parentId: newest.parentId };
    setRef(file, next);
    return { ref: next, meta: await api.meta(next.id) };
  };

  return {
    name: 'drive',
    pollMs: 20000,
    missingIsEmpty: true,
    async read(file) {
      const f = await follow(file);
      if (!f) return null;
      return { content: await api.download(f.ref.id), mtimeMs: Date.parse(f.meta.modifiedTime) || 0 };
    },
    async stat(file) {
      const f = await follow(file);
      return f ? Date.parse(f.meta.modifiedTime) || 0 : null;
    },
    async write(file, content, expectedMtimeMs) {
      const f = await follow(file);
      if (f && typeof expectedMtimeMs === 'number' && Math.abs((Date.parse(f.meta.modifiedTime) || 0) - expectedMtimeMs) > 1000) throw conflict();
      const created = await api.create(file, content, f?.ref.parentId ?? folder());
      const next = { id: String(created.id), parentId: created.parentId ?? f?.ref.parentId ?? folder() };
      setRef(file, next);
      if (f && f.meta?.capabilities?.canTrash !== false) await api.trash(f.ref.id).catch(() => { /* stays as an older copy */ });
      const meta = created.modifiedTime ? created : await api.meta(next.id);
      return Date.parse(meta.modifiedTime) || Date.now();
    },
  };
};
