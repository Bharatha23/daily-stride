import { describe, expect, it } from 'vitest';
import { add, today, monthDays } from './dates';
import { scoreDay, streak, penaltyFor, isDue } from './score';
import { newItem, DEFAULTS } from './store';
import { clock, paceSec, speed, makePlan, outlook, goalStatus, milestones, duplicate, validateRun, predict } from './running';
import { accept, metres } from './gpsmath';
import { toJSON, parseBackup, dailyCSV } from './backup';
import type { Data, Goal, Run } from './types';

const t = today(), y = add(t, -1);
const data = (p: Partial<Data> = {}): Data => ({ items: [], days: {}, runs: [], goals: [], settings: DEFAULTS, ...p });
const run = (p: Partial<Run>): Run => ({ id: 'r' + Math.random(), date: t, km: 2, sec: 932, type: 'Easy', note: '', source: 'manual', ...p });
const study = newItem({ id: 's', name: 'Study', target: 3, from: add(t, -5) });
const phone = newItem({ id: 'p', name: 'Phone', kind: 'negative', direction: 'max', target: 3, penaltyMode: 'per', penaltyStep: 0.5, penalty: 3, maxPenalty: 10, from: add(t, -5) });

describe('score', () => {
  it('is null, not zero, when nothing is tracked', () => expect(scoreDay(data({ items: [study, phone] }), t).score).toBeNull());
  it('gives partial credit and subtracts penalties', () => {
    const s = scoreDay(data({ items: [study, phone], days: { [t]: { date: t, values: { s: 1.5, p: 4 } } } }), t);
    expect([s.daily, s.penalty, s.habit, s.score]).toEqual([50, 6, 94, 67]);
  });
  it('keeps running out of the daily and habit scores', () => {
    const base = data({ items: [study, phone], days: { [t]: { date: t, values: { s: 3, p: 1 } } } });
    const before = scoreDay(base, t), after = scoreDay({ ...base, runs: [run({})] }, t);
    expect([before.daily, before.habit, before.running.score]).toEqual([100, 100, null]);
    expect([after.daily, after.habit, after.running.score]).toEqual([100, 100, 33]);
    expect(after.score).toBeLessThan(before.score!);
  });
  it('does not penalise blank limits', () => expect(scoreDay(data({ items: [study, phone], days: { [t]: { date: t, values: { s: 3 } } } }), t).score).toBe(100));
  it('caps penalties', () => expect(penaltyFor(phone, 20).penalty).toBe(10));
  it('weights goals', () => {
    const chess = newItem({ id: 'c', target: 1, weight: 3, from: t });
    expect(scoreDay(data({ items: [study, chess], days: { [t]: { date: t, values: { c: 1 } } } }), t).score).toBe(75);
  });
  it('keeps the target saved with a past day', () => {
    const d = data({ items: [{ ...study, target: 10 }], days: { [y]: { date: y, values: { s: 3 }, items: [study], scoring: DEFAULTS } } });
    expect(scoreDay(d, y).score).toBe(100);
  });
  it('counts streaks without breaking on an unfinished today', () => expect(streak([true, false, true, true, false])).toMatchObject({ current: 2, best: 2, missed: 1 }));
  it('makes a weekly habit due only when it must be done', () => {
    const w = newItem({ weeklyTimes: 2, from: '2026-01-01' });
    expect([isDue(data(), w, '2027-01-04'), isDue(data(), w, '2027-01-09'), isDue(data(), w, '2027-01-10')]).toEqual([false, true, true]);
  });
  it('knows month lengths', () => expect(monthDays('2028-02')).toHaveLength(29));
});

describe('running', () => {
  it('computes pace and speed', () => {
    expect(clock(paceSec({ km: 5, sec: 32 * 60 }))).toBe('6:24');
    expect(speed({ km: 3, sec: 21 * 60 }).toFixed(2)).toBe('8.57');
    expect(clock(3661)).toBe('1:01:01');
  });
  it('validates and finds duplicates', () => {
    expect(validateRun(5, 60, t)).toMatch(/faster/);
    expect(duplicate([run({ id: 'a' })], run({ id: 'b', km: 2.02, sec: 940 }))?.id).toBe('a');
  });
  const goal: Goal = { id: 'g', name: '5K', type: 'time', km: 5, sec: 1200, start: t, deadline: add(t, 22), priority: 'High', status: 'In progress', days: [1, 2, 3, 4, 5, 6], plan: [] };
  it('flags an unrealistic goal and never prescribes goal pace', () => {
    const runs = [run({})], plan = makePlan(goal, runs), now = predict(runs, 5)! / 5;
    expect(outlook(goal, runs).realistic).toBe(false);
    expect(Math.min(...plan.map(s => s.pace ?? 9999))).toBeGreaterThan(now * 0.85);
  });
  it('limits hard days and keeps them apart', () => {
    const many = Array.from({ length: 16 }, (_, i) => run({ date: add(t, -i), km: 5, sec: 1800 }));
    const hard = makePlan({ ...goal, deadline: add(t, 70) }, many).filter(s => s.kind === 'Interval' || s.kind === 'Tempo').map(s => s.date);
    expect(hard.length).toBeGreaterThan(0);
    hard.forEach((d, i) => i && expect(hard[i - 1]).not.toBe(add(d, -1)));
  });
  it('shows no percentage without a baseline', () => expect(goalStatus(goal, []).percent).toBeNull());
  it('marks milestones', () => expect(milestones(goal, [run({})]).filter(m => m.done).length).toBe(2));
});

describe('gps and backup', () => {
  it('measures distance and rejects bad fixes', () => {
    expect(metres([0, 0, 0], [0, 0.001, 0])).toBeCloseTo(111.2, 0);
    expect(accept([0, 0, 0], [0, 0.001, 1000], 5)).toBeNull();
    expect(accept([0, 0, 0], [0, 0.001, 60000], 100)).toBeNull();
    expect(accept([0, 0, 0], [0, 0.001, 60000], 5)).toBeGreaterThan(100);
  });
  it('round-trips a backup and rejects junk', () => {
    const d = data({ items: [study], runs: [run({})], days: { [t]: { date: t, values: { s: 2 }, win: '=1+1' } } });
    expect(parseBackup(toJSON(d)).days[t].values.s).toBe(2);
    expect(() => parseBackup('{"app":"x"}')).toThrow();
    expect(dailyCSV(d)).toContain("'=1+1");
  });
});
