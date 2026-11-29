/**
 * Helpers the widget's QML uses directly (bundled into contents/code/core.js):
 * the input preview with natural dates and the date suggestions, using the
 * same code as the web app.
 */
import { naturalLine, dueLabel, addDays, iso } from './cli/core';

export function preview(text: string): { line: string; label: string } {
  const line = naturalLine(text);
  const due = /\bdue:(\d{4}-\d{2}-\d{2})\b/.exec(line)?.[1] ?? null;
  return { line, label: due ? dueLabel(due) : '' };
}

const WD = ['sonntag', 'montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag'];

/** Suggestions after "due:" / "t:" (label to match what is typed, value as ISO date). */
export function dateOptions(): { label: string; value: string }[] {
  const now = new Date();
  const opts = [
    { label: 'heute', value: iso(now) },
    { label: 'morgen', value: addDays(1) },
    { label: 'übermorgen', value: addDays(2) },
  ];
  for (let i = 2; i <= 7; i++) {
    const d = new Date();
    d.setDate(d.getDate() + i);
    opts.push({ label: WD[d.getDay()]!, value: iso(d) });
  }
  opts.push({ label: 'nächste woche', value: addDays(7) });
  opts.push({ label: 'monatsende', value: iso(new Date(now.getFullYear(), now.getMonth() + 1, 0)) });
  return opts;
}
