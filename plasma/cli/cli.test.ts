import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, utimesSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { addDays, completeLines, facets, inView, naturalLine, setPriority, setTag, toTask, iso } from './core';

const TODAY = iso(new Date());
const enc = (s: string) => encodeURIComponent(s).replace(/'/g, '%27');

describe('core', () => {
  it('applies natural dates like the web app input', () => {
    expect(naturalLine('Arbeitsblatt kopieren morgen +kurs/m/6c')).toBe(`Arbeitsblatt kopieren +kurs/m/6c due:${addDays(1)}`);
    expect(naturalLine('(B) Bericht in 3 tagen')).toBe(`(B) Bericht due:${addDays(3)}`);
    expect(naturalLine('Schon fertig due:2026-12-01')).toBe('Schon fertig due:2026-12-01');
  });

  it('sets and removes tags and priorities', () => {
    expect(setTag('A +p due:2026-01-01', 'due', '2026-02-02')).toBe('A +p due:2026-02-02');
    expect(setTag('A +p due:2026-01-01', 'due', null)).toBe('A +p');
    expect(setTag('A +p', 't', '2026-03-03')).toBe('A +p t:2026-03-03');
    expect(setPriority('(A) Eins', 'C')).toBe('(C) Eins');
    expect(setPriority('(A) Eins', null)).toBe('Eins');
    expect(setPriority('Eins', 'B')).toBe('(B) Eins');
  });

  it('completes with a recurrence follow-up and reopens', () => {
    const [done, next] = completeLines('Weekly Review rec:1w due:2026-01-01');
    expect(done).toBe(`x ${TODAY} Weekly Review rec:1w due:2026-01-01`);
    expect(next).toContain(`due:${addDays(7)}`);
    expect(completeLines(`x ${TODAY} Eins +p`)).toEqual(['Eins +p']);
  });

  it('derives view flags', () => {
    const t = toTask(`(A) Eins +p @c due:${addDays(-1)} t:2020-01-01`, 0);
    expect(t.overdue && t.today && t.week && !t.later).toBe(true);
    expect(t.text).toBe('(A) Eins +p @c'.replace('(A) ', ''));
    const later = toTask(`Später due:${addDays(-1)} t:${addDays(5)}`, 1);
    expect(later.later && !later.overdue).toBe(true);
    expect(inView(later, 'offen') || inView(later, 'ueberfaellig')).toBe(false);
    expect(inView(later, 'wiedervorlage')).toBe(true);
    const hidden = toTask('Versteckt h:1 +p', 2);
    expect(hidden.hidden && !inView(hidden, 'offen') && inView(hidden, 'alle')).toBe(true);
    expect(facets([hidden]).projects).toEqual([]);
  });
});

describe('cli', () => {
  let home: string;
  let todo: string;
  const origArgv = process.argv;
  const origHome = process.env.HOME;

  const cli = async (...args: string[]) => {
    vi.resetModules();
    process.argv = ['node', 'cli', ...args];
    let out = '';
    const spy = vi.spyOn(process.stdout, 'write').mockImplementation((s: string | Uint8Array) => { out += String(s); return true; });
    await import('./cli');
    spy.mockRestore();
    return JSON.parse(out);
  };

  beforeEach(() => {
    home = mkdtempSync(path.join(tmpdir(), 'todotxt-cli-'));
    process.env.HOME = home;
    todo = path.join(home, 'sync', 'todotxt', 'todo.txt');
    mkdirSync(path.dirname(todo), { recursive: true });
    writeFileSync(todo, `(A) Eins +p @c due:${TODAY}\nZwei +q\nx 2026-01-01 Alt +p\n`);
  });
  afterEach(() => {
    process.argv = origArgv;
    process.env.HOME = origHome;
    rmSync(home, { recursive: true, force: true });
  });

  it('lists with views, facets and counts', async () => {
    const r = await cli('list', '--view', 'heute');
    expect(r.ok).toBe(true);
    expect(r.tasks.map((t: { text: string }) => t.text)).toEqual(['Eins +p @c']);
    expect(r.counts).toMatchObject({ open: 2, today: 1, done: 1 });
    expect(r.projects).toEqual([{ name: 'p', count: 1 }, { name: 'q', count: 1 }]);
    expect(r.canUndo).toBe(false);
  });

  it('adds with natural dates, edits, completes and undoes', async () => {
    const add = await cli('add', enc('Drei morgen +q'));
    expect(add.line).toBe(`Drei +q due:${addDays(1)}`);
    expect(readFileSync(todo, 'utf8')).toContain(`Drei +q due:${addDays(1)}\n`);

    await cli('done', '1', enc('Zwei +q'));
    expect(readFileSync(todo, 'utf8')).toContain(`x ${TODAY} Zwei +q`);

    await cli('priority', '0', enc(`(A) Eins +p @c due:${TODAY}`), 'B');
    expect(readFileSync(todo, 'utf8').startsWith('(B) Eins')).toBe(true);

    await cli('due', '0', enc(`(B) Eins +p @c due:${TODAY}`), 'morgen');
    expect(readFileSync(todo, 'utf8')).toContain(`(B) Eins +p @c due:${addDays(1)}`);

    const u = await cli('undo');
    expect(u.ok).toBe(true);
    expect(readFileSync(todo, 'utf8')).toContain(`(B) Eins +p @c due:${TODAY}`);
    expect(existsSync(todo + '.plasma.bak')).toBe(true);
  });

  it('refuses a line that changed and an undo after outside changes', async () => {
    const gone = await cli('delete', '0', enc('(A) Nicht da'));
    expect(gone).toMatchObject({ ok: false, code: 'gone' });

    await cli('edit', '1', enc('Zwei +q'), enc('Zwei geändert +q'));
    writeFileSync(todo, readFileSync(todo, 'utf8') + 'Von außen\n');
    utimesSync(todo, new Date(), new Date(Date.now() + 5000));
    const u = await cli('undo');
    expect(u).toMatchObject({ ok: false, code: 'conflict' });
  });

  it('stores paths with config and creates a file with init', async () => {
    const other = path.join(home, 'neu', 'liste.txt');
    const c = await cli('config', '--todo', enc(other));
    expect(c).toMatchObject({ ok: true, todo: other, exists: false });
    const i = await cli('init');
    expect(i.ok).toBe(true);
    expect(existsSync(other)).toBe(true);
    expect((await cli('list')).path).toBe(other);
    expect(JSON.parse(readFileSync(path.join(home, '.config', 'todotxt-plasma', 'config.json'), 'utf8')).todo).toBe('~/neu/liste.txt');
  });

  it('archives done tasks to archive.txt', async () => {
    const r = await cli('archive');
    expect(r.archived).toBe(1);
    expect(readFileSync(path.join(path.dirname(todo), 'archive.txt'), 'utf8')).toBe('x 2026-01-01 Alt +p\n');
    expect(readFileSync(todo, 'utf8')).not.toContain('Alt +p');
    await cli('undo');
    expect(readFileSync(todo, 'utf8')).toContain('x 2026-01-01 Alt +p');
    expect(readFileSync(path.join(path.dirname(todo), 'archive.txt'), 'utf8')).toBe('');
  });
});
