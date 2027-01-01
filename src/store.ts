import { openDB, type IDBPDatabase } from 'idb';
import { useSyncExternalStore } from 'react';
import { today, weekday } from './dates';
import { itemsFor, isDue } from './score';
import { goalReached } from './running';
import type { Data, Day, Item, Settings } from './types';

export const DEFAULTS: Settings = { min: 0, max: 100, partial: true, success: 70, wDaily: 50, wHabit: 30, wRun: 20, successOn: 'daily', unit: 'km', theme: 'system', tiles: false, notify: false };
const base = { group: 'goal' as const, kind: 'positive' as const, type: 'measure' as const, direction: 'min' as const, weight: 1,
  days: [0, 1, 2, 3, 4, 5, 6], penaltyMode: 'fixed' as const, penalty: 5, penaltyStep: 1, maxPenalty: 15, warnAt: 0, category: 'Daily' };
export const newItem = (p: Partial<Item>): Item => ({ ...base, id: uid(), name: '', unit: 'hours', target: 1, icon: 'Check', color: '#6a4bff', from: today(), order: Date.now(), ...p });
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export function starterItems(): Item[] {
  const s = (order: number, p: Partial<Item>) => newItem({ ...p, id: 'starter-' + p.sheet, order });
  return [
    s(1, { sheet: 'study', name: 'Study', target: 3, icon: 'GraduationCap', color: '#2f8cff' }),
    s(2, { sheet: 'work', name: 'Work', target: 8, icon: 'Briefcase', color: '#64748b' }),
    s(3, { sheet: 'chess', name: 'Chess', target: 1, icon: 'Crown', color: '#8b5cf6' }),
    s(4, { sheet: 'reading', name: 'Reading books', target: 2, icon: 'BookOpen', color: '#ff8a2a' }),
    s(5, { sheet: 'gym', name: 'Gym', type: 'check', unit: 'done', target: 1, icon: 'Dumbbell', color: '#ef4444' }),
    s(6, { sheet: 'sleep', name: 'Sleep', target: 8, icon: 'Moon', color: '#4f46e5' }),
    s(7, { sheet: 'hydration', name: 'Hydration', unit: 'litres', target: 3, icon: 'Droplet', color: '#0ea5e9' }),
    s(8, { sheet: 'phone', group: 'habit', name: 'Phone screen time', kind: 'negative', direction: 'max', target: 3, warnAt: 2.5, penaltyMode: 'per', penaltyStep: 0.5, penalty: 3, icon: 'Smartphone', color: '#ec4899' }),
    s(9, { sheet: 'review', name: 'Daily review', type: 'check', unit: 'done', target: 1, icon: 'NotebookPen', color: '#10b981' }),
  ];
}

let db: IDBPDatabase | null = null;
let state: Data = { items: [], days: {}, runs: [], goals: [], settings: DEFAULTS };
let status = { ready: false, error: '' };
const subs = new Set<() => void>();
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('daily-stride') : null;
const emit = () => subs.forEach(f => f());
const subscribe = (f: () => void) => { subs.add(f); return () => void subs.delete(f); };
export const useData = () => useSyncExternalStore(subscribe, () => state);
export const useStatus = () => useSyncExternalStore(subscribe, () => status);
export const getData = () => state;

async function read(): Promise<Data> {
  const d = db!;
  const [items, days, runs, goals, settings] = await Promise.all([d.getAll('items'), d.getAll('days'), d.getAll('runs'), d.getAll('goals'), d.get('meta', 'settings')]);
  return { items, days: Object.fromEntries(days.map((x: Day) => [x.date, x])), runs, goals, settings: { ...DEFAULTS, ...settings } };
}

export async function load() {
  try {
    db = await openDB('daily-stride', 1, { upgrade(d) {
      d.createObjectStore('items', { keyPath: 'id' }); d.createObjectStore('days', { keyPath: 'date' });
      d.createObjectStore('runs', { keyPath: 'id' }); d.createObjectStore('goals', { keyPath: 'id' }); d.createObjectStore('meta');
    } });
    const first = !(await db.get('meta', 'settings'));
    state = await read();
    status = { ready: true, error: '' };
    emit();
    if (first) update(s => ({ ...s, items: starterItems() }), true);
    navigator.storage?.persist?.();
    channel && (channel.onmessage = async () => { state = await read(); emit(); });
  } catch {
    status = { ready: true, error: 'This browser blocked local storage, so nothing can be saved. Leave private browsing and reload.' };
    emit();
  }
}

async function persist(prev: Data, next: Data, all: boolean) {
  if (!db) return;
  const tx = db.transaction(['items', 'days', 'runs', 'goals', 'meta'], 'readwrite');
  for (const [store, a, b, key] of [['items', prev.items, next.items, 'id'], ['days', Object.values(prev.days), Object.values(next.days), 'date'],
    ['runs', prev.runs, next.runs, 'id'], ['goals', prev.goals, next.goals, 'id']] as const) {
    const old = new Map((a as any[]).map(x => [x[key], x])), os = tx.objectStore(store);
    for (const x of b as any[]) { if (all || old.get(x[key]) !== x) os.put(x); old.delete(x[key]); }
    for (const k of old.keys()) os.delete(k);
  }
  tx.objectStore('meta').put(next.settings, 'settings');
  // commit at once: a reload or app close right after a change must not drop it
  tx.commit();
  await tx.done;
  channel?.postMessage(1);
}

export function update(fn: (s: Data) => Data, all = false) {
  const prev = state;
  let next = fn(prev);
  // keep today's saved rules current, and mark goals reached by new runs
  const t = today();
  if (next.days[t] && (next.items !== prev.items || next.settings !== prev.settings)) {
    const { items: _i, ...bare } = next.days[t];
    const live = { ...next, days: { ...next.days, [t]: bare } };
    next = { ...next, days: { ...next.days, [t]: { ...bare, items: itemsFor(live, t), scoring: scoringOf(next.settings) } } };
  }
  if (next.runs !== prev.runs) next = { ...next, goals: next.goals.map(g => { const when = goalReached(g, next.runs); return when ? { ...g, status: 'Achieved' as const, achieved: when } : g; }) };
  state = next; emit();
  // started synchronously; IndexedDB applies overlapping transactions in the order they were created
  persist(prev, next, all).catch(() => { status = { ready: true, error: 'The last change could not be saved. Free some storage space and export a backup.' }; emit(); });
}
const scoringOf = ({ min, max, partial, success, wDaily, wHabit, wRun, successOn }: Settings) => ({ min, max, partial, success, wDaily, wHabit, wRun, successOn });

/** change one day's record, saving the rules that apply to it */
export function editDay(d: string, patch: (day: Day) => Day) {
  update(s => {
    const old = s.days[d] ?? { date: d, values: {} };
    const day = patch({ ...old, values: { ...old.values } });
    const items = old.items && d < today() ? old.items : s.items.filter(i => isDue({ ...s, days: { ...s.days, [d]: day } }, i, d)).sort((a, b) => a.order - b.order);
    const scoring = old.scoring && d < today() ? old.scoring : scoringOf(s.settings);
    return { ...s, days: { ...s.days, [d]: { ...day, items, scoring } } };
  });
}
/** start a record for a day from before tracking began */
export function backfill(d: string) {
  update(s => ({ ...s, days: { ...s.days, [d]: { ...(s.days[d] ?? { date: d, values: {} }), scoring: scoringOf(s.settings),
    items: s.items.filter(i => !i.archived && (i.weeklyTimes || i.days.includes(weekday(d)))).sort((a, b) => a.order - b.order) } } }));
}
export function setValue(d: string, id: string, v: number | undefined) {
  editDay(d, day => { if (v === undefined) delete day.values[id]; else day.values[id] = v; return day; });
}
