/**
 * Pure todo.txt logic shared by the Plasma widget (via todotxt-cli) and KRunner.
 * Parsing, natural dates and recurrence come from the web app itself.
 */
import { parseTask, completeTask, serializeTask, getTodayDate, type TodoTask } from '../../src/services/todoParser';
import { parseNaturalLanguage } from '../../src/services/nlpParser';

export type View = 'heute' | 'woche' | 'ueberfaellig' | 'wichtig' | 'offen' | 'wiedervorlage' | 'ohneprojekt' | 'erledigt' | 'alle';
export type Group = 'überfällig' | 'heute' | 'morgen' | 'diese Woche' | 'später' | 'ohne Datum';
export const GROUPS: Group[] = ['überfällig', 'heute', 'morgen', 'diese Woche', 'später', 'ohne Datum'];

const pad = (n: number) => String(n).padStart(2, '0');
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const addDays = (n: number, from = new Date()) => { const d = new Date(from); d.setDate(d.getDate() + n); return iso(d); };
const parseIso = (s?: string | null) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s ?? '');
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
};

export type Task = {
  idx: number;
  line: string;
  done: boolean;
  pri: string | null;
  text: string;
  projects: string[];
  contexts: string[];
  due: string | null;
  t: string | null;
  rec: string | null;
  doneDate: string | null;
  group: Group;
  dueLabel: string;
  overdue: boolean;
  today: boolean;
  week: boolean;
  later: boolean;
  /** h:1, hidden by todo.txt convention */
  hidden: boolean;
  /** For completed tasks: the views they belonged to while open (they stay visible there until archived). */
  was?: { today: boolean; week: boolean; overdue: boolean; later: boolean; pri: string | null };
};

export function dueLabel(due: string | null, today = getTodayDate()): string {
  const d = parseIso(due);
  const t0 = parseIso(today);
  if (!d || !t0) return '';
  const diff = Math.round((d.getTime() - t0.getTime()) / 86400000);
  if (diff < 0) return diff === -1 ? 'gestern fällig' : `seit ${-diff} Tagen überfällig`;
  if (diff === 0) return 'heute fällig';
  if (diff === 1) return 'morgen';
  const wd = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][d.getDay()];
  return `${diff < 7 ? '' : 'fällig '}${wd} ${pad(d.getDate())}.${pad(d.getMonth() + 1)}.`;
}

export function groupOf(due: string | null, today = getTodayDate()): Group {
  if (!due) return 'ohne Datum';
  if (due < today) return 'überfällig';
  if (due === today) return 'heute';
  if (due === addDays(1, parseIso(today) ?? new Date())) return 'morgen';
  if (due <= addDays(7, parseIso(today) ?? new Date())) return 'diese Woche';
  return 'später';
}

/** Text without the tokens shown separately (due:, t:, rec:, h:). */
export const plainText = (desc: string) =>
  desc.split(/\s+/).filter((w) => w && !/^(due|t|rec|h):\S+$/.test(w)).join(' ');

export function toTask(line: string, idx: number, today = getTodayDate()): Task {
  const p = parseTask(line);
  const due = p.tags['due'] ?? null;
  const t = p.tags['t'] ?? null;
  const later = !!t && t > today;
  const open = !p.isCompleted;
  return {
    idx,
    line,
    done: p.isCompleted,
    pri: p.isCompleted ? null : p.priority,
    text: plainText(p.description),
    projects: p.projects,
    contexts: p.contexts,
    due,
    t,
    rec: p.tags['rec'] ?? null,
    doneDate: p.completionDate,
    group: groupOf(due, today),
    dueLabel: open ? dueLabel(due, today) : '',
    overdue: open && !later && !!due && due < today,
    today: open && !later && ((!!due && due <= today) || p.priority === 'A'),
    week: open && !later && !!due && due <= addDays(7, parseIso(today) ?? new Date()),
    later: open && later,
    hidden: /(^|\s)h:1(\s|$)/.test(line),
    ...(open ? {} : {
      was: {
        today: !later && ((!!due && due <= today) || p.priority === 'A'),
        week: !later && !!due && due <= addDays(7, parseIso(today) ?? new Date()),
        overdue: !!due && due < today,
        later,
        pri: p.priority,
      },
    }),
  };
}

export const tasksOf = (lines: string[], today = getTodayDate()) =>
  lines.map((line, idx) => ({ line, idx })).filter((x) => x.line.trim()).map((x) => toTask(x.line, x.idx, today));

/** Hidden (h:1) and not-yet-due (t: in the future) tasks only show up in "alle" / "wiedervorlage". */
export function inView(t: Task, view: View): boolean {
  if (t.hidden && view !== 'alle') return false;
  switch (view) {
    case 'heute': return t.today;
    case 'woche': return t.week;
    case 'ueberfaellig': return t.overdue;
    case 'wichtig': return !t.done && !t.later && ['A', 'B', 'C'].includes(t.pri ?? '');
    case 'wiedervorlage': return t.later;
    case 'ohneprojekt': return !t.done && !t.later && t.projects.length === 0;
    case 'erledigt': return t.done;
    case 'alle': return true;
    default: return !t.done && !t.later;
  }
}

export function counts(tasks: Task[]) {
  const open = tasks.filter((t) => !t.done && !t.hidden);
  return {
    open: open.filter((t) => !t.later).length,
    today: open.filter((t) => t.today).length,
    dueToday: open.filter((t) => t.due && t.due <= getTodayDate() && !t.later).length,
    overdue: open.filter((t) => t.overdue).length,
    week: open.filter((t) => t.week).length,
    done: tasks.filter((t) => t.done).length,
  };
}

export function facets(tasks: Task[]) {
  const count = (key: 'projects' | 'contexts') => {
    const m = new Map<string, number>();
    for (const t of tasks) if (!t.done && !t.hidden && !t.later) for (const k of t[key]) m.set(k, (m.get(k) ?? 0) + 1);
    return [...m].sort((a, b) => a[0].localeCompare(b[0], 'de')).map(([name, n]) => ({ name, count: n }));
  };
  const who = new Set<string>();
  for (const t of tasks) {
    const w = /\bwho:(\S+)/.exec(t.line)?.[1];
    if (w) for (const x of w.split(',')) if (x) who.add(x);
  }
  return { projects: count('projects'), contexts: count('contexts'), who: [...who].sort() };
}

/** "Arbeitsblatt kopieren freitag" -> "Arbeitsblatt kopieren due:YYYY-MM-DD" (as the web app's input does). */
export function naturalLine(input: string): string {
  const text = input.replace(/[\r\n]+/g, ' ').trim();
  if (!text) return '';
  if (/^x\s/.test(text)) return text;
  const r = parseNaturalLanguage(text);
  let line = r.cleanText;
  if (r.dueDate && !/\bdue:\d{4}-\d{2}-\d{2}\b/.test(line)) line += ` due:${r.dueDate}`;
  if (r.priority) line = `(${r.priority}) ${line}`;
  return line.replace(/\s+/g, ' ').trim();
}

// ---------- line edits ----------
export function setTag(line: string, key: string, value: string | null): string {
  const re = new RegExp(`(^|\\s)${key}:\\S+`);
  if (re.test(line)) return (value ? line.replace(re, `$1${key}:${value}`) : line.replace(re, '')).replace(/\s+/g, ' ').trim();
  return value ? `${line.trim()} ${key}:${value}` : line;
}

export function setPriority(line: string, pri: string | null): string {
  if (/^x\s/.test(line.trim())) return line;
  const bare = line.trim().replace(/^\([A-Z]\)\s+/, '');
  return pri ? `(${pri}) ${bare}` : bare;
}

export function completeLines(line: string): string[] {
  const p: TodoTask = parseTask(line);
  if (p.isCompleted) {
    // reopen
    return [serializeTask({ ...p, isCompleted: false, completionDate: null })];
  }
  return completeTask(p).map(serializeTask);
}
