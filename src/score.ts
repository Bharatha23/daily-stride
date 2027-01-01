import { add, monday, range, weekday, today } from './dates';
import { predict, sessionState } from './running';
import type { Data, Day, Item, Run, Scoring } from './types';

export const runKm = (runs: Run[], d: string) => runs.filter(r => r.date === d).reduce((a, r) => a + r.km, 0);

/** recorded value, or undefined when nothing was tracked */
export function valueOf(data: Data, item: Item, d: string): number | undefined {
  if (item.auto === 'runkm') { const km = runKm(data.runs, d); if (km > 0) return +km.toFixed(2); }
  return data.days[d]?.values[item.id];
}

export function isDue(data: Data, item: Item, d: string): boolean {
  if (d < item.from || (item.archived && d >= item.archived)) return false;
  if (item.weeklyTimes) {
    if (data.days[d]?.values[item.id] !== undefined) return true;
    let met = 0;
    for (const x of range(monday(d), add(d, -1))) if ((data.days[x]?.values[item.id] ?? 0) >= item.target) met++;
    const left = 7 - ((weekday(d) + 6) % 7);
    return met < item.weeklyTimes && left <= item.weeklyTimes - met;
  }
  return item.days.includes(weekday(d));
}

/** past days keep the rules saved with them */
export function itemsFor(data: Data, d: string): Item[] {
  const saved = data.days[d]?.items;
  if (saved && d < today()) return saved;
  return data.items.filter(i => isDue(data, i, d)).sort((a, b) => a.order - b.order);
}
export const scoringFor = (data: Data, d: string): Scoring => ({ ...data.settings, ...(d < today() ? data.days[d]?.scoring : undefined) });

/** consistency over 14 days (70%) and progress towards the main goal (30%) */
export function runningScore(data: Data, d: string): { score: number | null; consistency: number; progress: number | null; why: string } {
  const runs = data.runs.filter(r => r.date <= d);
  const goal = data.goals.filter(g => g.status !== 'Paused' && g.start <= d && (!g.achieved || g.achieved >= d)).sort((a, b) => a.deadline.localeCompare(b.deadline))[0];
  if (!goal && !runs.some(r => r.date > add(d, -28))) return { score: null, consistency: 0, progress: null, why: 'No recent runs or running goal' };
  const sessions = (goal?.plan ?? []).filter(s => s.kind !== 'Race' && s.status !== 'skipped' && s.date > add(d, -14) && s.date <= d)
    .map(s => ({ s, done: sessionState(s, runs) === 'Done' })).filter(x => x.done || x.s.date < d);
  let consistency: number, why: string;
  if (sessions.length) {
    const done = sessions.filter(x => x.done).length;
    consistency = (done / sessions.length) * 100; why = `${done} of ${sessions.length} planned sessions done in 14 days`;
  } else {
    const n = new Set(runs.filter(r => r.date > add(d, -7)).map(r => r.date)).size;
    const target = goal?.days.length || 3;
    if (!runs.length) return { score: null, consistency: 0, progress: null, why: 'No session has been due yet' };
    consistency = Math.min(1, n / target) * 100; why = `${n} of ${target} run days in the last 7 days`;
  }
  let progress: number | null = null;
  if (goal?.type === 'time' && goal.sec) {
    const now = predict(runs, goal.km, d), base = goal.baselineSec ?? predict(runs, goal.km, goal.start);
    if (now !== null) progress = now <= goal.sec ? 100 : base && base > goal.sec ? Math.max(0, Math.min(1, (base - now) / (base - goal.sec))) * 100 : null;
  } else if (goal?.type === 'distance') {
    const longest = Math.max(0, ...runs.filter(r => r.date > add(d, -42)).map(r => r.km));
    if (longest) progress = Math.min(1, longest / goal.km) * 100;
  } else if (goal) {
    const sum = runs.filter(r => (goal.type === 'weekly' ? monday(r.date) === monday(d) : r.date.slice(0, 7) === d.slice(0, 7))).reduce((a, r) => a + r.km, 0);
    progress = Math.min(1, sum / goal.km) * 100;
  }
  return { score: Math.round(progress === null ? consistency : consistency * 0.7 + progress * 0.3), consistency: Math.round(consistency),
    progress: progress === null ? null : Math.round(progress), why };
}

export type Status = 'done' | 'partial' | 'missed' | 'untracked' | 'within' | 'over' | 'warn';
export interface Line { item: Item; actual?: number; ratio: number; status: Status; points: number; penalty: number; excess: number; why: string }

export function penaltyFor(item: Item, actual: number) {
  const excess = +(actual - item.target).toFixed(4);
  if (excess <= 0) return { excess: 0, penalty: 0 };
  const raw = item.penaltyMode === 'per' ? Math.ceil(excess / (item.penaltyStep || 1) - 1e-9) * item.penalty : item.penalty;
  return { excess, penalty: Math.min(raw, item.maxPenalty || raw) };
}

export function ratioFor(item: Item, actual: number | undefined) {
  if (actual === undefined) return 0;
  if (item.direction === 'max') return actual <= item.target ? 1 : item.target > 0 ? Math.max(0, 1 - (actual - item.target) / item.target) : 0;
  return item.target > 0 ? Math.min(1, Math.max(0, actual / item.target)) : actual > 0 ? 1 : 0;
}

export interface DayScore {
  date: string; lines: Line[]; tracked: boolean; /** overall */ score: number | null; daily: number | null; habit: number | null;
  running: ReturnType<typeof runningScore>; goalPoints: number; habitPoints: number;
  positive: number; penalty: number; done: number; total: number; completion: number; success: boolean;
}

export function scoreDay(data: Data, d: string): DayScore {
  const items = itemsFor(data, d), rules = scoringFor(data, d);
  const poolOf = (group: Item['group']) => items.filter(i => i.kind === 'positive' && i.group === group).reduce((a, i) => a + i.weight, 0);
  const pools = { goal: poolOf('goal'), habit: poolOf('habit') };
  const lines: Line[] = items.map(item => {
    const actual = valueOf(data, item, d);
    if (item.kind === 'negative') {
      if (actual === undefined) return { item, ratio: 0, status: 'untracked', points: 0, penalty: 0, excess: 0, why: 'Not tracked, so no penalty' };
      const { excess, penalty } = penaltyFor(item, actual);
      const status: Status = excess > 0 ? 'over' : item.warnAt && actual >= item.warnAt ? 'warn' : 'within';
      return { item, actual, ratio: excess > 0 ? 0 : 1, status, points: 0, penalty, excess,
        why: excess > 0 ? `${excess} ${item.unit} over the limit of ${item.target}` : status === 'warn' ? 'Close to the limit' : 'Within the limit' };
    }
    const ratio = ratioFor(item, actual);
    const counted = rules.partial ? ratio : ratio >= 1 ? 1 : 0;
    const status: Status = actual === undefined ? 'untracked' : ratio >= 1 ? 'done' : ratio > 0 ? 'partial' : 'missed';
    const points = pools[item.group] ? (counted * item.weight * 100) / pools[item.group] : 0;
    return { item, actual, ratio, status, points, penalty: 0, excess: 0, why: `${Math.round(ratio * 100)}% of target, weight ${item.weight}` };
  });
  const tracked = lines.some(l => l.actual !== undefined);
  const sum = (f: (l: Line) => number) => lines.reduce((a, l) => a + f(l), 0);
  const goalPoints = sum(l => (l.item.group === 'goal' ? l.points : 0)), habitPoints = sum(l => (l.item.group === 'habit' ? l.points : 0));
  const penalty = sum(l => l.penalty), positive = goalPoints + habitPoints;
  const clamp = (v: number) => Math.round(Math.min(rules.max, Math.max(rules.min, v)));
  // each score counts only its own items, so running never changes the daily or habit score
  const has = (f: (l: Line) => boolean) => lines.some(l => f(l) && l.actual !== undefined);
  const daily = has(l => l.item.group === 'goal' && l.item.kind === 'positive') ? clamp(goalPoints) : null;
  const habitTracked = has(l => l.item.kind === 'negative' || l.item.group === 'habit');
  const habit = habitTracked ? clamp((pools.habit ? habitPoints : 100) - penalty) : null;
  const running = runningScore(data, d);
  const parts = ([[daily, rules.wDaily], [habit, rules.wHabit], [running.score, rules.wRun]] as const).filter(p => p[0] !== null && p[1] > 0);
  const weight = parts.reduce((a, p) => a + p[1], 0);
  // a day with nothing recorded and no run has no overall score
  const score = (tracked || data.runs.some(r => r.date === d)) && weight ? clamp(parts.reduce((a, p) => a + p[0]! * p[1], 0) / weight) : null;
  const done = lines.filter(l => l.status === 'done' || l.status === 'within' || l.status === 'warn').length;
  const judged = rules.successOn === 'overall' ? score : daily ?? habit;
  return { date: d, lines, tracked, score, daily, habit, running, goalPoints, habitPoints, positive, penalty, done, total: lines.length,
    completion: lines.length ? Math.round((done / lines.length) * 100) : 0, success: judged !== null && judged >= rules.success };
}

export function firstDate(data: Data) {
  const all = [today(), ...Object.keys(data.days), ...data.runs.map(r => r.date), ...data.items.map(i => i.from)];
  return all.sort()[0];
}

/** current and best run of successes; an unfinished today never breaks a streak */
export function streak(flags: (boolean | null)[]) {
  let best = 0, run = 0, good = 0, missed = 0;
  flags.forEach((f, i) => {
    if (f === null) return;
    if (f) { run++; good++; best = Math.max(best, run); } else if (i < flags.length - 1) { run = 0; missed++; }
  });
  return { current: run, best, good, missed };
}
export const overallStreak = (data: Data) => streak(range(firstDate(data), today()).map(d => {
  const s = scoreDay(data, d); return s.total ? s.success : null;
}));
export const itemStreak = (data: Data, item: Item) => streak(range(firstDate(data), today()).map(d => {
  const line = scoreDay(data, d).lines.find(l => l.item.id === item.id);
  return line ? line.status === 'done' || line.status === 'within' || line.status === 'warn' : null;
}));
export const average = (xs: (number | null | undefined)[]) => {
  const v = xs.filter((x): x is number => x !== null && x !== undefined);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};
export type { Day };
