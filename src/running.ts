import { add, between, date, monday, range, today, weekday } from './dates';
import type { Goal, Run, Session } from './types';

export const MI = 1.609344;
export function clock(sec: number) {
  sec = Math.round(sec);
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = String(sec % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}
export const paceSec = (r: { km: number; sec: number }) => (r.km > 0 ? r.sec / r.km : 0);
export const speed = (r: { km: number; sec: number }) => (r.sec > 0 ? r.km / (r.sec / 3600) : 0);
export const riegel = (r: { km: number; sec: number }, km: number) => r.sec * Math.pow(km / r.km, 1.06);
export const total = (runs: Run[]) => runs.reduce((a, r) => a + r.km, 0);

/** best estimate for a distance from the last 6 weeks; null when there is too little data */
export function predict(runs: Run[], km: number, at = today()) {
  const from = add(at, -42), min = Math.min(Math.max(1, km * 0.3), 8);
  const t = runs.filter(r => r.date > from && r.date <= at && r.km >= min - 0.05).map(r => riegel(r, km));
  return t.length ? Math.min(...t) : null;
}
export const fastest = (runs: Run[], km: number) =>
  runs.filter(r => r.km >= km * 0.99).sort((a, b) => paceSec(a) - paceSec(b))[0];

export function duplicate(runs: Run[], r: Run) {
  return runs.find(x => x.id !== r.id && x.date === r.date && Math.abs(x.km - r.km) <= r.km * 0.05 && Math.abs(x.sec - r.sec) <= r.sec * 0.05);
}

export function validateRun(km: number, sec: number, d: string) {
  if (!(km > 0 && km <= 200)) return 'Enter a distance between 0 and 200 km.';
  if (!(sec > 0)) return 'Enter the running time.';
  if (sec / km < 150) return 'That is faster than 2:30 per km. Check distance and time.';
  if (sec / km > 1800) return 'That is slower than 30:00 per km. Check distance and time.';
  if (d > today()) return 'A completed run cannot be dated in the future.';
  return '';
}

const half = (x: number) => Math.max(1, Math.round(x * 2) / 2);

export interface Outlook { realistic: boolean; perWeek: number; suggestion?: number; current: number | null; note: string }
export function outlook(g: Goal, runs: Run[], at = today()): Outlook {
  const current = g.type === 'time' ? predict(runs, g.km, at) ?? g.baselineSec ?? null : null;
  const weeks = Math.max(1, between(at, g.deadline) / 7);
  if (g.type !== 'time' || !g.sec || !current) return { realistic: true, perWeek: 0, current,
    note: g.type === 'time' ? `Log a run of at least ${Math.min(Math.max(1, g.km * 0.3), 8).toFixed(1)} km to set your baseline.` : '' };
  const perWeek = ((current - g.sec) / current / weeks) * 100;
  const suggestion = Math.round(current * (1 - Math.min(0.1, 0.007 * weeks)));
  return { realistic: perWeek <= 1, perWeek, current, suggestion: perWeek > 1 ? suggestion : undefined,
    note: perWeek > 1 ? `This needs ${perWeek.toFixed(1)}% faster every week, which is not realistic or safe. The plan trains toward about ${clock(suggestion)} instead.` : '' };
}

/**
 * Plan rules: weekly distance grows at most 10%, every 4th week is lighter, the last week tapers,
 * hard days are never back to back, and training pace improves at most 1% a week.
 */
export function makePlan(g: Goal, runs: Run[], from = today()): Session[] {
  const span = between(from, g.deadline);
  if (span < 0 || !g.days.length) return [];
  const recent = runs.filter(r => r.date > add(from, -28) && r.date <= from);
  const weekBase = Math.max(total(recent) / 4, Math.min(g.days.length, 3) * 1.5);
  const beginner = weekBase < 10;
  const longest = Math.max(0, ...recent.map(r => r.km));
  const now = predict(runs, Math.max(g.km, 1), from) ?? (g.baselineSec || null);
  const nowPace = now ? now / Math.max(g.km, 1) : null;
  const goalPace = g.type === 'time' && g.sec ? g.sec / g.km : null;
  const hurt = runs.some(r => r.pain && r.date > add(from, -14));
  const peakLong = g.km > 30 ? 30 : g.km > 15 ? 19 : g.km * 1.2;
  // spread running days across the week, keeping the last weekend day for the long run
  const order = [...g.days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  const long = order[order.length - 1];
  const hard: number[] = [];
  const gap = (a: number, b: number) => Math.min((a - b + 7) % 7, (b - a + 7) % 7);
  const maxHard = order.length < 3 || beginner ? (order.length > 1 ? 1 : 0) : 2;
  for (const d of order) if (hard.length < maxHard && gap(d, long) > 1 && hard.every(h => gap(d, h) > 1)) hard.push(d);

  const plan: Session[] = [];
  let volume = weekBase;
  const days = range(from, add(g.deadline, -1)).slice(0, 182);
  days.forEach((d, n) => {
    const w = Math.floor(n / 7);
    if (n % 7 === 0 && w > 0 && w % 4 !== 3) volume *= 1.08;
    if (!g.days.includes(weekday(d))) return;
    const left = between(d, g.deadline), taper = left <= 7 && span > 10;
    const vol = volume * (w % 4 === 3 ? 0.8 : 1) * (taper ? 0.6 : 1);
    const longKm = half(Math.min(peakLong, Math.max(longest * Math.pow(1.08, w), vol * 0.38) * (taper ? 0.6 : 1)));
    const restKm = half((vol - longKm) / Math.max(1, order.length - 1));
    const progress = nowPace && goalPace ? Math.max(goalPace, nowPace * (1 - Math.min(0.01 * (w + 1), 0.15))) : nowPace;
    const easy = nowPace ? Math.round(nowPace * 1.15) : undefined;
    let kind: Session['kind'] = 'Easy', km = restKm, pace = easy, purpose = 'Build your aerobic base. You should be able to talk.';
    if (weekday(d) === long && order.length > 1) { kind = 'Long'; km = longKm; purpose = 'Build endurance. Go slowly; walking breaks are fine.'; }
    else if (hard.includes(weekday(d)) && w >= (beginner ? 2 : 1) && !hurt && left > 3) {
      kind = hard.indexOf(weekday(d)) === 0 ? 'Interval' : 'Tempo';
      pace = progress ? Math.round(progress * (kind === 'Tempo' ? 1.05 : 1)) : undefined;
      purpose = kind === 'Interval' ? 'Short efforts at goal effort with easy jogs between, after a 10 minute warm-up.' : 'Comfortably hard middle section. Practises holding pace.';
    } else if (left <= 3) { kind = 'Recovery'; km = half(restKm * 0.6); pace = easy && Math.round(easy * 1.05); purpose = 'Stay loose and arrive fresh.'; }
    else if (beginner && order.indexOf(weekday(d)) > 0 && order.length > 3) { kind = 'Recovery'; pace = easy && Math.round(easy * 1.05); purpose = 'Very gentle running to recover.'; }
    plan.push({ id: `${g.id}-${d}`, date: d, kind, km, pace, purpose, status: 'planned' });
  });
  if (span <= 182) plan.push({ id: `${g.id}-${g.deadline}`, date: g.deadline, kind: 'Race', km: g.km,
    pace: goalPace && nowPace ? Math.round(Math.max(goalPace, nowPace * (1 - Math.min(0.007 * (span / 7), 0.1)))) : undefined,
    purpose: 'Goal day. Start steady and finish strong.', status: 'planned' });
  return plan;
}

/** rebuild from today, keeping history and sessions you edited */
export function replan(g: Goal, runs: Run[]): Session[] {
  const t = today(), keep = g.plan.filter(s => s.date < t || s.manual || s.status !== 'planned');
  const taken = new Set(keep.map(s => s.date));
  return [...keep, ...makePlan(g, runs, t).filter(s => !taken.has(s.date))].sort((a, b) => a.date.localeCompare(b.date));
}

export function sessionState(s: Session, runs: Run[]): 'Done' | 'Skipped' | 'Missed' | 'Today' | 'Upcoming' {
  if (s.status === 'done' || (s.status === 'planned' && runs.some(r => r.date === s.date))) return 'Done';
  if (s.status === 'skipped') return 'Skipped';
  const t = today();
  return s.date < t ? 'Missed' : s.date === t ? 'Today' : 'Upcoming';
}

export interface Milestone { label: string; done?: string }
export function milestones(g: Goal, runs: Run[]): Milestone[] {
  const since = runs.slice().sort((a, b) => a.date.localeCompare(b.date));
  if (g.type === 'weekly' || g.type === 'monthly') return [0.25, 0.5, 0.75, 1].map(f => {
    const km = g.km * f; let sum = 0, key = '';
    const hit = since.filter(r => r.date >= g.start).find(r => {
      const k = g.type === 'weekly' ? monday(r.date) : r.date.slice(0, 7);
      if (k !== key) { key = k; sum = 0; }
      return (sum += r.km) >= km - 0.01;
    });
    return { label: `${+km.toFixed(1)} km in a ${g.type === 'weekly' ? 'week' : 'month'}`, done: hit?.date };
  });
  const out: Milestone[] = [];
  const stepKm = g.km <= 6 ? 1 : g.km <= 12 ? 2 : Math.ceil(g.km / 5);
  for (let k = stepKm; k < g.km - 0.2; k += stepKm) out.push({ label: `Run ${k} km in one session`, done: since.find(r => r.km >= k * 0.98)?.date });
  out.push({ label: `Run ${+g.km.toFixed(2)} km in one session`, done: since.find(r => r.km >= g.km * 0.98)?.date });
  if (g.type === 'time' && g.sec) {
    const base = g.baselineSec ?? predict(runs, g.km, g.start) ?? predict(runs, g.km);
    const times = base && base > g.sec ? [base - (base - g.sec) / 3, base - ((base - g.sec) * 2) / 3, g.sec] : [g.sec];
    for (const t of times) out.push({ label: `${+g.km.toFixed(2)} km in ${clock(t)}`,
      done: since.find(r => r.date >= g.start && r.km >= g.km * 0.99 && paceSec(r) * g.km <= t + 0.5)?.date });
  }
  return out;
}

export interface GoalStatus { current: number | null; best?: Run; percent: number | null; daysLeft: number; track: string; readiness: number | null; parts: string[]; done: number; due: number }
export function goalStatus(g: Goal, runs: Run[]): GoalStatus {
  const t = today(), daysLeft = between(t, g.deadline);
  const past = g.plan.filter(s => s.date <= t && s.kind !== 'Race');
  const done = past.filter(s => sessionState(s, runs) === 'Done').length;
  const due = past.filter(s => s.date < t || sessionState(s, runs) === 'Done').length;
  let current: number | null = null, percent: number | null = null;
  const best = fastest(runs, g.km);
  if (g.type === 'time' && g.sec) {
    current = predict(runs, g.km);
    const base = g.baselineSec ?? predict(runs, g.km, g.start);
    if (current !== null && current <= g.sec) percent = 100;
    else if (current !== null && base && base > g.sec) percent = Math.round(Math.max(0, Math.min(1, (base - current) / (base - g.sec))) * 100);
  } else if (g.type === 'distance') {
    current = Math.max(0, ...runs.filter(r => r.date > add(t, -42)).map(r => r.km)) || null;
    if (current !== null) percent = Math.round(Math.min(1, current / g.km) * 100);
  } else {
    current = total(runs.filter(r => (g.type === 'weekly' ? monday(r.date) === monday(t) : r.date.slice(0, 7) === t.slice(0, 7))));
    percent = Math.round(Math.min(1, current / g.km) * 100);
  }
  const elapsed = Math.min(1, Math.max(0, between(g.start, t) / Math.max(1, between(g.start, g.deadline))));
  const track = g.status === 'Achieved' ? 'Achieved' : daysLeft < 0 ? 'Deadline passed' : percent === null ? 'Need more data'
    : g.type === 'weekly' || g.type === 'monthly' ? (percent >= 100 ? 'Target met this period' : 'In progress')
    : percent / 100 >= elapsed + 0.1 ? 'Ahead' : percent / 100 >= elapsed - 0.1 ? 'On track' : 'Behind';
  let readiness: number | null = null; const parts: string[] = [];
  if (percent !== null && (g.type === 'time' || g.type === 'distance')) {
    const speedPart = g.type === 'time' && g.sec && current ? Math.max(0, Math.min(1, 1 - (current - g.sec) / (g.sec * 0.25))) : percent / 100;
    const longest = Math.max(0, ...runs.filter(r => r.date > add(t, -42)).map(r => r.km));
    const distPart = Math.min(1, longest / g.km), cons = due ? done / due : 0;
    readiness = Math.round((speedPart * 0.5 + distPart * 0.3 + cons * 0.2) * 100);
    parts.push(`${g.type === 'time' ? 'Speed' : 'Progress'} ${Math.round(speedPart * 100)}% (half of the score)`,
      `Longest recent run ${Math.round(distPart * 100)}% of the distance (30%)`, `Sessions completed ${Math.round(cons * 100)}% (20%)`);
  }
  return { current, best, percent, daysLeft, track, readiness, parts, done, due };
}

export function goalReached(g: Goal, runs: Run[]): string | undefined {
  if (g.status === 'Achieved' || g.status === 'Paused') return;
  const m = milestones(g, runs);
  const last = m[m.length - 1];
  return last?.done && last.done >= g.start ? last.done : undefined;
}

export interface Tip { data: boolean; text: string }
export function advice(runs: Run[], goal?: Goal): Tip[] {
  const t = today(), tips: Tip[] = [], data = (text: string) => tips.push({ data: true, text }), general = (text: string) => tips.push({ data: false, text });
  const between28 = (a: number, b: number) => runs.filter(r => r.date > add(t, -a) && r.date <= add(t, -b));
  const month = between28(28, 0), prior = between28(56, 28);
  if (runs.some(r => r.pain && r.date > add(t, -14))) data('You reported pain recently. Stop or ease off, skip hard sessions, and see a qualified medical professional if it persists or worsens.');
  if (!runs.length) data('No runs yet. Log one comfortable run to get a starting point.');
  if (month.length && prior.length) {
    const p = (xs: Run[]) => xs.reduce((a, r) => a + r.sec, 0) / total(xs), diff = p(prior) - p(month);
    if (Math.abs(diff) >= 5) data(`Your average pace is ${clock(Math.abs(diff))} per km ${diff > 0 ? 'faster' : 'slower'} than the previous 4 weeks.`);
    const a = Math.max(...month.map(r => r.km)), b = Math.max(...prior.map(r => r.km));
    if (a > b) data(`Your longest run grew from ${b.toFixed(1)} km to ${a.toFixed(1)} km.`);
  }
  if (runs.length) {
    const weeks = [0, 7, 14, 21].map(n => total(between28(n + 7, n)));
    if (weeks[1] > 0 && weeks[0] > weeks[1] * 1.3) data(`The last 7 days (${weeks[0].toFixed(1)} km) are over 30% above the week before. Hold or reduce next week.`);
    if (weeks.filter(w => w === 0).length && month.length) data('Some of the last 4 weeks had no running. Regular short runs beat occasional long ones.');
    else if (month.length >= 8) data(`Consistent: ${month.length} runs in the last 4 weeks.`);
    const hard = month.filter(r => r.type === 'Interval' || r.type === 'Tempo' || r.type === 'Race' || (r.effort ?? 0) >= 8);
    if (hard.some((r, i) => hard.some((x, j) => i !== j && Math.abs(between(r.date, x.date)) === 1))) data('You did hard runs on back-to-back days. Put an easy or rest day between them.');
    if (month.length >= 4 && hard.length / month.length > 0.4) data('Many recent runs were hard. Keep about 3 of every 4 comfortable.');
    if (runs.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3).filter(r => (r.feel ?? 3) <= 2).length >= 2) data('Your recent runs felt hard. Take an extra rest day.');
    if (goal && Math.max(0, ...month.map(r => r.km)) < goal.km * 0.7 && (goal.type === 'time' || goal.type === 'distance')) data(`Build endurance first: your longest run in 4 weeks is under 70% of your ${goal.km} km goal.`);
  }
  general('Endurance: add distance gradually, about 10% a week at most, with a lighter week every fourth.');
  general('Speed: one interval or tempo session a week is plenty once you can run comfortably.');
  general('Pacing: start slower than you feel you can, and speed up in the second half.');
  general('Warm up with 5 to 10 minutes of brisk walking or jogging and cool down the same way.');
  general('Recovery: sleep, fluids and at least one full rest day a week. Do not make up missed runs by doubling later ones.');
  return tips;
}
export const dateLabel = (s: string) => date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
