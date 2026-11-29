/**
 * todotxt-cli: reads and edits todo.txt for the Plasma widget and KRunner.
 *
 * Every command prints one JSON object: { ok: true, ... } or { ok: false, error, code }.
 * Text arguments (lines, queries) are URI-encoded (encodeURIComponent, with ' as %27),
 * so they pass through a shell command line unchanged.
 *
 *   list [--view v] [--project p] [--context c] [--query q]   tasks, counts, facets, mtime
 *   stat                                                        mtime only
 *   preview <text>                                              line after natural dates
 *   add <text>                                                  add a line (natural dates applied)
 *   done|priority|due|threshold|edit|delete <idx> <line> [value]  change one line
 *   archive                                                     move done tasks to archive.txt
 *   config [--todo p] [--archive p]                             store the paths (for KRunner and the widget)
 *   init                                                        create an empty todo.txt if missing
 *   undo                                                        restore the state before the last change
 *
 * Options: --todo <path> --archive <path> (default: ~/.config/todotxt-plasma/config.json,
 * then ~/todo.txt, or an existing ~/sync/todotxt/todo.txt; archive.txt next to it).
 * Each change reads the file fresh, edits the line found by its exact text, and refuses
 * to write when the file changed in between ("conflict").
 */
import { readFileSync, writeFileSync, statSync, existsSync, mkdirSync, copyFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import {
  addDays, completeLines, counts, facets, inView, iso, naturalLine, setPriority, setTag, tasksOf, type View,
} from './core';

const HOME = homedir();
const expand = (p: string) => path.resolve(p.replace(/^~(?=\/|$)/, HOME));
const CONFIG = path.join(HOME, '.config', 'todotxt-plasma', 'config.json');
const UNDO = path.join(HOME, '.cache', 'todotxt-plasma', 'undo.json');
const UNDO_MAX = 30;

class CliError extends Error {
  constructor(message: string, public code = 'error') { super(message); }
}

// ---------- arguments ----------
const argv = process.argv.slice(2);
const opts: Record<string, string> = {};
const pos: string[] = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i]!;
  if (a.startsWith('--')) opts[a.slice(2)] = argv[++i] ?? '';
  else pos.push(a);
}
const dec = (s: string | undefined) => {
  try { return decodeURIComponent(s ?? ''); } catch { return s ?? ''; }
};

/** Without a setting: ~/todo.txt, or an existing ~/sync/todotxt/todo.txt (Syncthing setups). */
const DEFAULT_TODO = '~/todo.txt';
const defaultTodo = () =>
  existsSync(expand('~/sync/todotxt/todo.txt')) && !existsSync(expand(DEFAULT_TODO)) ? '~/sync/todotxt/todo.txt' : DEFAULT_TODO;

const readConfig = (): { todo?: string; archive?: string } => {
  try { return JSON.parse(readFileSync(CONFIG, 'utf8')); } catch { return {}; }
};

function paths() {
  const cfg = readConfig();
  const todo = expand(dec(opts.todo) || cfg.todo || defaultTodo());
  const archive = expand(dec(opts.archive) || cfg.archive || path.join(path.dirname(todo), 'archive.txt'));
  return { todo, archive };
}

const shorten = (p: string) => (p.startsWith(HOME + path.sep) ? '~' + p.slice(HOME.length) : p);

// ---------- file access ----------
type FileState = { lines: string[]; eol: string; trailing: boolean; mtime: number; text: string };

function readFile(p: string): FileState {
  if (!existsSync(p)) return { lines: [], eol: '\n', trailing: true, mtime: 0, text: '' };
  const text = readFileSync(p, 'utf8').replace(/^\uFEFF/, '');
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(/\r?\n/);
  if (text.endsWith('\n')) lines.pop();
  return { lines, eol, trailing: text.endsWith('\n') || text === '', mtime: statSync(p).mtimeMs, text };
}

const join = (f: FileState, lines: string[]) => lines.join(f.eol) + (f.trailing && lines.length ? f.eol : '');
const mtimeOf = (p: string) => (existsSync(p) ? statSync(p).mtimeMs : 0);

function backupDaily(p: string) {
  const bak = p + '.plasma.bak';
  try {
    if (!existsSync(bak) || Date.now() - statSync(bak).mtimeMs > 24 * 3600 * 1000) copyFileSync(p, bak);
  } catch { /* best effort */ }
}

type UndoEntry = { file: string; before: string; afterMtime: number; label: string };
const loadUndo = (): UndoEntry[] => { try { return JSON.parse(readFileSync(UNDO, 'utf8')); } catch { return []; } };
const saveUndo = (u: UndoEntry[]) => {
  mkdirSync(path.dirname(UNDO), { recursive: true });
  writeFileSync(UNDO, JSON.stringify(u.slice(-UNDO_MAX)));
};

/** Writes a file if it is unchanged since `f` was read; records the old content for undo. */
function writeChecked(p: string, f: FileState, lines: string[], label: string, undo: UndoEntry[]) {
  if (mtimeOf(p) !== f.mtime) throw new CliError('Die Datei wurde gerade an anderer Stelle geändert. Bitte noch einmal.', 'conflict');
  if (f.mtime) backupDaily(p);
  writeFileSync(p, join(f, lines), 'utf8');
  undo.push({ file: p, before: f.text, afterMtime: mtimeOf(p), label });
}

/** Finds the task line: at its index if unchanged, else the first equal line. */
function findLine(lines: string[], idx: number, line: string): number {
  if (lines[idx] === line) return idx;
  const i = lines.indexOf(line);
  if (i < 0) throw new CliError('Diese Aufgabe steht so nicht mehr in der todo.txt. Die Liste wird neu geladen.', 'gone');
  return i;
}

// ---------- commands ----------
function run(): Record<string, unknown> {
  const { todo, archive } = paths();
  const [cmd, ...rest] = pos;
  const undo = loadUndo();
  const change = (label: string, edit: (lines: string[]) => void) => {
    const f = readFile(todo);
    const lines = f.lines.slice();
    edit(lines);
    writeChecked(todo, f, lines, label, undo);
    saveUndo(undo);
    return { ok: true, mtime: mtimeOf(todo), label };
  };
  const lineArgs = () => {
    const idx = Number(rest[0]);
    const line = dec(rest[1]);
    if (!Number.isInteger(idx) || !line) throw new CliError('Aufgabe fehlt.', 'bad_request');
    return { idx, line, value: dec(rest[2]) };
  };
  const dateValue = (v: string) => {
    const w = v.trim().toLowerCase();
    if (!w || w === '-') return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(w)) return w;
    if (w === 'heute') return iso(new Date());
    if (w === 'morgen') return addDays(1);
    if (/^\+\d+$/.test(w)) return addDays(Number(w.slice(1)));
    const viaNlp = /\bdue:(\d{4}-\d{2}-\d{2})\b/.exec(naturalLine(`Termin ${w}`))?.[1];
    if (viaNlp) return viaNlp;
    throw new CliError(`Unbekanntes Datum: ${v}`, 'bad_request');
  };

  switch (cmd) {
    case 'list': {
      const f = readFile(todo);
      const tasks = tasksOf(f.lines);
      const view = (dec(opts.view) || 'alle') as View;
      const project = dec(opts.project).replace(/^\+/, '');
      const context = dec(opts.context).replace(/^@/, '');
      const q = dec(opts.query).toLowerCase();
      const shown = tasks.filter((t) =>
        inView(t, view) &&
        (!project || t.projects.some((p) => p.toLowerCase() === project.toLowerCase())) &&
        (!context || t.contexts.some((c) => c.toLowerCase() === context.toLowerCase())) &&
        (!q || t.line.toLowerCase().includes(q)));
      return {
        ok: true, today: iso(new Date()), mtime: f.mtime, exists: f.mtime > 0, path: todo,
        counts: counts(tasks), ...facets(tasks), tasks: shown, canUndo: undo.length > 0 && undo[undo.length - 1]!.file === todo,
      };
    }
    case 'stat':
      return { ok: true, mtime: mtimeOf(todo) };
    case 'config': {
      // Stores the paths for KRunner and the widget (~/.config/todotxt-plasma/config.json)
      const cfg = readConfig();
      if (opts.todo !== undefined) cfg.todo = dec(opts.todo) ? shorten(expand(dec(opts.todo))) : undefined;
      if (opts.archive !== undefined) cfg.archive = dec(opts.archive) ? shorten(expand(dec(opts.archive))) : undefined;
      mkdirSync(path.dirname(CONFIG), { recursive: true });
      writeFileSync(CONFIG, JSON.stringify(cfg, null, 2) + '\n');
      return { ok: true, ...paths(), exists: existsSync(paths().todo) };
    }
    case 'init': {
      // Creates an empty todo.txt (and its folder) if there is none yet
      if (!existsSync(todo)) {
        mkdirSync(path.dirname(todo), { recursive: true });
        writeFileSync(todo, '');
      }
      return { ok: true, path: todo, label: `todo.txt bereit: ${shorten(todo)}` };
    }
    case 'preview': {
      const line = naturalLine(dec(rest[0]));
      const due = /\bdue:(\d{4}-\d{2}-\d{2})\b/.exec(line)?.[1] ?? null;
      return { ok: true, line, due };
    }
    case 'add': {
      const line = naturalLine(dec(rest[0]));
      if (!line) throw new CliError('Leere Aufgabe.', 'bad_request');
      return { ...change(`Hinzugefügt: ${line}`, (lines) => { lines.push(line); }), line };
    }
    case 'done': {
      const { idx, line } = lineArgs();
      return change(`Erledigt: ${line}`, (lines) => { lines.splice(findLine(lines, idx, line), 1, ...completeLines(line)); });
    }
    case 'priority': {
      const { idx, line, value } = lineArgs();
      const pri = /^[A-Z]$/.test(value) ? value : null;
      return change(`Priorität: ${line}`, (lines) => { const i = findLine(lines, idx, line); lines[i] = setPriority(lines[i]!, pri); });
    }
    case 'due':
    case 'threshold': {
      const { idx, line, value } = lineArgs();
      const date = dateValue(value);
      const key = cmd === 'due' ? 'due' : 't';
      return change(`${cmd === 'due' ? 'Fällig' : 'Wiedervorlage'}: ${line}`, (lines) => { const i = findLine(lines, idx, line); lines[i] = setTag(lines[i]!, key, date); });
    }
    case 'edit': {
      const { idx, line, value } = lineArgs();
      const next = value.replace(/[\r\n]+/g, ' ').trim();
      if (!next) throw new CliError('Leere Zeile.', 'bad_request');
      return change(`Geändert: ${next}`, (lines) => { lines[findLine(lines, idx, line)] = next; });
    }
    case 'delete': {
      const { idx, line } = lineArgs();
      return change(`Gelöscht: ${line}`, (lines) => { lines.splice(findLine(lines, idx, line), 1); });
    }
    case 'archive': {
      const f = readFile(todo);
      const done = f.lines.filter((l) => /^x\s/.test(l.trim()));
      if (!done.length) throw new CliError('Keine erledigten Aufgaben zum Archivieren.', 'nothing');
      const a = readFile(archive);
      writeChecked(archive, a, [...a.lines, ...done], 'Archiv ergänzt', undo);
      writeChecked(todo, f, f.lines.filter((l) => !/^x\s/.test(l.trim())), `${done.length} archiviert`, undo);
      saveUndo(undo);
      return { ok: true, mtime: mtimeOf(todo), archived: done.length, label: `${done.length} erledigte Aufgaben archiviert` };
    }
    case 'undo': {
      const last = undo.pop();
      if (!last) throw new CliError('Nichts zum Rückgängigmachen.', 'nothing');
      if (mtimeOf(last.file) !== last.afterMtime) {
        saveUndo([]);
        throw new CliError('Die Datei wurde inzwischen an anderer Stelle geändert; Rückgängig ist nicht mehr möglich.', 'conflict');
      }
      writeFileSync(last.file, last.before, 'utf8');
      // archive writes two files: undo both
      const prev = undo[undo.length - 1];
      if (last.label.endsWith('archiviert') && prev && prev.label === 'Archiv ergänzt' && mtimeOf(prev.file) === prev.afterMtime) {
        writeFileSync(prev.file, prev.before, 'utf8');
        undo.pop();
      }
      saveUndo(undo);
      return { ok: true, mtime: mtimeOf(todo), label: `Rückgängig: ${last.label}` };
    }
    default:
      throw new CliError(`Unbekannter Befehl: ${cmd ?? '(keiner)'}`, 'bad_request');
  }
}

try {
  process.stdout.write(JSON.stringify(run()) + '\n');
} catch (e) {
  const err = e as CliError;
  process.stdout.write(JSON.stringify({ ok: false, error: err.message || String(e), code: err.code || 'error' }) + '\n');
  process.exitCode = 1;
}
