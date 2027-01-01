import { DEFAULTS } from './store';
import { range, today } from './dates';
import { firstDate, scoreDay } from './score';
import { clock, paceSec, speed } from './running';
import type { Data } from './types';

export const toJSON = (d: Data) => JSON.stringify({ app: 'daily-stride', version: 1, exported: new Date().toISOString(), ...d, days: Object.values(d.days) }, null, 1);

export function parseBackup(text: string): Data {
  let j: any;
  try { j = JSON.parse(text); } catch { throw new Error('This file is not valid JSON.'); }
  if (j?.app !== 'daily-stride') throw new Error('This is not a backup from this app.');
  const list = (x: any, key: string) => { if (!Array.isArray(x) || x.some(r => typeof r?.[key] !== 'string')) throw new Error('The backup is damaged or incomplete.'); return x; };
  return { items: list(j.items, 'id'), runs: list(j.runs, 'id'), goals: list(j.goals, 'id'),
    days: Object.fromEntries(list(j.days, 'date').map((x: any) => [x.date, x])), settings: { ...DEFAULTS, ...j.settings } };
}
export function merge(a: Data, b: Data): Data {
  const by = <T>(x: T[], y: T[], k: (t: T) => string) => [...new Map([...x, ...y].map(t => [k(t), t])).values()];
  return { items: by(a.items, b.items, i => i.id), runs: by(a.runs, b.runs, r => r.id), goals: by(a.goals, b.goals, g => g.id),
    days: { ...a.days, ...b.days }, settings: a.settings };
}
const cell = (v: unknown) => {
  let s = String(v ?? '');
  if (/^[=+\-@]/.test(s) && isNaN(+s)) s = "'" + s;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const csv = (rows: unknown[][]) => rows.map(r => r.map(cell).join(',')).join('\n');
export function dailyCSV(d: Data) {
  const names = d.items.slice().sort((a, b) => a.order - b.order);
  return csv([['Date', ...names.map(i => `${i.name} (${i.unit})`), 'Overall score', 'Daily performance', 'Habit score', 'Running score', 'Points', 'Penalty', 'Main win', 'Problem', 'Tomorrow priority'],
    ...range(firstDate(d), today()).map(x => { const s = scoreDay(d, x), day = d.days[x];
      return [x, ...names.map(i => s.lines.find(l => l.item.id === i.id)?.actual), s.score, s.daily, s.habit, s.running.score, s.tracked ? Math.round(s.positive) : '', s.tracked ? s.penalty : '', day?.win, day?.problem, day?.priority]; })]);
}
export const runsCSV = (d: Data) => csv([['Date', 'Distance km', 'Time', 'Pace per km', 'Speed km/h', 'Type', 'Effort', 'Source', 'Note'],
  ...d.runs.slice().sort((a, b) => a.date.localeCompare(b.date)).map(r => [r.date, r.km.toFixed(3), clock(r.sec), clock(paceSec(r)), speed(r).toFixed(2), r.type, r.effort, r.source, r.note])]);

export function download(name: string, text: string, type = 'application/json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function ics(items: { name: string; reminder?: string; days: number[]; archived?: string }[]) {
  const t = today().replace(/-/g, ''), by = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//daily-stride//EN', ...items.filter(i => i.reminder && !i.archived).flatMap((i, n) => [
    'BEGIN:VEVENT', `UID:${n}-${t}@daily-stride`, `DTSTAMP:${t}T000000Z`, `DTSTART:${t}T${i.reminder!.replace(':', '')}00`,
    `RRULE:FREQ=WEEKLY;BYDAY=${i.days.map(d => by[d]).join(',')}`, `SUMMARY:${i.name.replace(/[\\,;]/g, '\\$&')}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Reminder', 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT']), 'END:VCALENDAR'].join('\r\n');
}
