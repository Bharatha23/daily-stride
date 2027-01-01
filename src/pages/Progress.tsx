import { useState } from 'react';
import { add, dayName, monday, monthDays, nice, range, today } from '../dates';
import { average, itemStreak, overallStreak, scoreDay, valueOf, type DayScore } from '../score';
import { clock, fastest, paceSec, total } from '../running';
import { useData } from '../store';
import { addMonth, amount, Card, Chart, DatePick, monthLabel, Seg, Stat, weekLabel } from '../ui';
import { useUnits } from '../units';
import { PeriodSummary } from './Daily';

type Area = 'Overall' | 'Score' | 'Habits' | 'Daily goals' | 'Running';
interface Metric { id: string; name: string; area: Area[]; value: (d: string, s: DayScore) => number | null; format?: (v: number) => string; total: boolean; color?: string }

export default function Progress() {
  const data = useData(), u = useUnits(), t = today();
  const [area, setArea] = useState<Area>('Score'), [mode, setMode] = useState<'Daily' | 'Weekly' | 'Monthly'>('Daily');
  const [d, setD] = useState(t), [month, setMonth] = useState(t.slice(0, 7)), [pick, setPick] = useState(''), [a, setA] = useState(add(t, -1)), [b, setB] = useState(t);
  const dayRuns = (x: string) => data.runs.filter(r => r.date === x);
  const runTotals = (x: string) => { const r = dayRuns(x); return r.length ? { km: total(r), sec: r.reduce((n, q) => n + q.sec, 0) } : null; };
  const metrics: Metric[] = [
    { id: 'score', name: 'Overall score', area: ['Overall', 'Score'], value: (_, s) => s.score, total: false },
    { id: 'daily', name: 'Daily performance score', area: ['Score', 'Daily goals'], value: (_, s) => s.daily, total: false, color: '#2f8cff' },
    { id: 'habitscore', name: 'Habit score', area: ['Score', 'Habits'], value: (_, s) => s.habit, total: false, color: '#10b981' },
    { id: 'runscore', name: 'Running score', area: ['Score', 'Running'], value: (_, s) => s.running.score, total: false, color: '#ff8a2a' },
    { id: 'completion', name: 'Completion %', area: ['Overall', 'Habits', 'Daily goals'], value: (_, s) => s.tracked ? s.completion : null, total: false, color: '#10b981' },
    { id: 'positive', name: 'Positive points', area: ['Score'], value: (_, s) => s.tracked ? Math.round(s.positive) : null, total: true, color: '#10b981' },
    { id: 'penalty', name: 'Points deducted', area: ['Score'], value: (_, s) => s.tracked ? s.penalty : null, total: true, color: '#ef4444' },
    { id: 'habitdone', name: 'Habit completion %', area: ['Habits'], value: (_, s) => { const h = s.lines.filter(l => l.item.group === 'habit'); return s.tracked && h.length ? Math.round(h.filter(l => l.ratio >= 1).length / h.length * 100) : null; }, total: false },
    ...data.items.filter(i => !i.archived).sort((x, y) => x.order - y.order).map(i => ({
      id: i.id, name: `${i.name}${i.type === 'check' ? '' : ` (${i.unit})`}`, area: [i.group === 'habit' ? 'Habits' : 'Daily goals'] as Area[],
      value: (x: string) => valueOf(data, i, x) ?? null, total: !['sleep', 'phone'].includes(i.sheet ?? ''), color: i.color,
      format: i.type === 'check' ? (v: number) => v >= 1 ? 'Yes' : v > 0 ? 'Partly' : 'No' : undefined })),
    { id: 'km', name: `Running distance (${u.unit})`, area: ['Overall', 'Running'], value: x => { const r = runTotals(x); return r ? +u.fromKm(r.km) : null; }, total: true, color: '#2563ff' },
    { id: 'time', name: 'Running duration', area: ['Running'], value: x => runTotals(x)?.sec ?? null, format: clock, total: true, color: '#2563ff' },
    { id: 'pace', name: `Running pace (min/${u.unit})`, area: ['Running'], value: x => { const r = runTotals(x); return r ? r.sec / +u.fromKm(r.km) : null; }, format: clock, total: false, color: '#8b5cf6' },
    { id: 'speed', name: 'Running speed', area: ['Running'], value: x => { const r = runTotals(x); return r ? +(u.fromKm(r.km) / (r.sec / 3600)).toFixed(2) : null; }, total: false, color: '#ff8a2a' },
  ];
  const inArea = metrics.filter(m => m.area.includes(area));
  const metric = inArea.find(m => m.id === pick) ?? inArea[0];
  // Daily: the 14 days ending on the chosen date. Weekly and monthly: every day of that period.
  const dates = mode === 'Daily' ? range(add(d, -13), d) : mode === 'Weekly' ? range(monday(d), add(monday(d), 6)) : monthDays(month);
  const past = dates.filter(x => x <= t);
  const scores = new Map(past.map(x => [x, scoreDay(data, x)]));
  const values = past.map(x => metric.value(x, scores.get(x)!));
  const fmt = metric.format ?? ((v: number) => String(+v.toFixed(2)));
  const points = dates.map(x => { const v = x <= t ? metric.value(x, scores.get(x)!) : null;
    return { label: mode === 'Weekly' ? dayName(x) : String(+x.slice(8)), value: v, tip: `${nice(x)}: ${v === null ? 'no record' : fmt(v)}` }; });
  const known = values.filter((v): v is number => v !== null);
  const avg = average(values);

  const yesterday = scoreDay(data, add(t, -1)), now = scoreDay(data, t);
  const periodAvg = (from: string, to: string) => average(range(from, to).map(x => scoreDay(data, x).score));
  const thisWeek = periodAvg(monday(t), t), lastWeek = periodAvg(add(monday(t), -7), add(monday(t), -1));
  const thisMonth = periodAvg(t.slice(0, 7) + '-01', t), lastMonth = periodAvg(addMonth(t.slice(0, 7), -1) + '-01', monthDays(addMonth(t.slice(0, 7), -1)).at(-1)!);
  const round = (v: number | null) => v === null ? '–' : Math.round(v);
  const trend = (x: number | null, y: number | null) => x === null || y === null ? 'Not enough data' : x > y + 2 ? 'Improving' : x < y - 2 ? 'Declining' : 'Steady';
  const tracked = [...scores.values()].filter(s => s.score !== null).sort((x, y) => y.score! - x.score!);
  const penalties = new Map<string, { points: number; times: number }>();
  scores.forEach(s => s.lines.filter(l => l.penalty).forEach(l => { const p = penalties.get(l.item.name) ?? { points: 0, times: 0 }; penalties.set(l.item.name, { points: p.points + l.penalty, times: p.times + 1 }); }));
  const earned = new Map<string, number>();
  scores.forEach(s => s.lines.filter(l => l.points).forEach(l => earned.set(l.item.name, (earned.get(l.item.name) ?? 0) + l.points)));
  const ov = overallStreak(data);
  const cmp = [scoreDay(data, a), scoreDay(data, b)];
  const runs = data.runs.filter(r => r.date >= dates[0] && r.date <= dates.at(-1)!);
  const longest = data.runs.slice().sort((x, y) => y.km - x.km)[0];

  return <>
    <header className="page"><div><p>Built only from your saved records</p><h1>Progress and analytics</h1></div></header>
    <Seg value={area} options={['Overall', 'Score', 'Habits', 'Daily goals', 'Running'] as const} onChange={v => { setArea(v); setPick(''); }} />
    <Seg value={mode} options={['Daily', 'Weekly', 'Monthly'] as const} onChange={setMode} />
    {mode === 'Monthly'
      ? <div className="datepick"><button className="icon" aria-label="Previous month" onClick={() => setMonth(addMonth(month, -1))}>‹</button><label><b>{monthLabel(month)}</b></label><button className="icon" aria-label="Next month" disabled={month >= t.slice(0, 7)} onClick={() => setMonth(addMonth(month, 1))}>›</button></div>
      : <DatePick value={d} onChange={setD} step={mode === 'Weekly' ? 7 : 1} label={mode === 'Weekly' ? weekLabel(d) : `14 days to ${nice(d)}`} />}
    <Card title={metric.name} right={<select aria-label="Measure" value={metric.id} onChange={e => setPick(e.target.value)}>{inArea.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select>}>
      <Chart key={metric.id + mode} points={points} type={['pace', 'speed', 'score', 'daily', 'habitscore', 'runscore'].includes(metric.id) ? 'line' : 'bar'} format={metric.format ?? undefined} color={metric.color} max={['score', 'daily', 'habitscore', 'runscore'].includes(metric.id) ? data.settings.max : undefined} />
      <div className="stats">{metric.total && <Stat v={known.length ? fmt(known.reduce((x, y) => x + y, 0)) : '–'} l="Total" />}<Stat v={avg === null ? '–' : fmt(avg)} l="Average of recorded days" /><Stat v={`${known.length}/${past.length}`} l="Days with records" /></div>
    </Card>
    {area === 'Score' && <div className="grid two">
      <Card title="Score summary"><div className="stats">
        <Stat v={now.score ?? '–'} l="Today" /><Stat v={yesterday.score ?? '–'} l="Yesterday" /><Stat v={now.score !== null && yesterday.score !== null ? (now.score >= yesterday.score ? '+' : '') + (now.score - yesterday.score) : '–'} l="Change" />
        <Stat v={round(thisWeek)} l="This week avg" /><Stat v={round(thisMonth)} l="This month avg" /><Stat v={tracked[0] ? `${tracked[0].score}` : '–'} l={tracked[0] ? 'Best: ' + nice(tracked[0].date) : 'Best day'} />
        <Stat v={tracked.length ? `${tracked.at(-1)!.score}` : '–'} l={tracked.length ? 'Lowest: ' + nice(tracked.at(-1)!.date) : 'Lowest day'} />
        <Stat v={'+' + Math.round([...scores.values()].reduce((n, s) => n + (s.tracked ? s.positive : 0), 0))} l="Points earned" /><Stat v={'−' + [...scores.values()].reduce((n, s) => n + s.penalty, 0)} l="Points lost" />
        <Stat v={tracked.length ? Math.round(tracked.filter(s => s.success).length / tracked.length * 100) + '%' : '–'} l="Successful days" />
        <Stat v={tracked.length ? Math.round(average(tracked.map(s => s.completion))!) + '%' : '–'} l="Goals achieved" /></div>
        <p>Week against last week: <b>{trend(thisWeek, lastWeek)}</b> ({round(lastWeek)} to {round(thisWeek)}).</p><p>Month against last month: <b>{trend(thisMonth, lastMonth)}</b> ({round(lastMonth)} to {round(thisMonth)}).</p></Card>
      <Card title="What moved your score">
        <h3>Points lost</h3>{penalties.size ? <ul>{[...penalties].sort((x, y) => y[1].points - x[1].points).map(([n, p]) => <li key={n}>{n}: −{p.points} over {p.times} day(s)</li>)}</ul> : <p className="muted">No penalties in this period.</p>}
        <h3>Points earned</h3>{earned.size ? <ul>{[...earned].sort((x, y) => y[1] - x[1]).map(([n, p]) => <li key={n}>{n}: +{Math.round(p)}</li>)}</ul> : <p className="muted">Nothing recorded in this period.</p>}</Card>
      <Card title="Compare two days">
        <div className="form"><label className="field"><span>First day</span><input type="date" value={a} max={t} onChange={e => e.target.value && setA(e.target.value)} /></label><label className="field"><span>Second day</span><input type="date" value={b} max={t} onChange={e => e.target.value && setB(e.target.value)} /></label></div>
        <table><thead><tr><th /><th>{nice(a)}</th><th>{nice(b)}</th></tr></thead><tbody>
          {(['score', 'daily', 'habit'] as const).map(k => <tr key={k}><td>{{ score: 'Overall', daily: 'Daily performance', habit: 'Habit score' }[k]}</td><td>{cmp[0][k] ?? '–'}</td><td>{cmp[1][k] ?? '–'}</td></tr>)}
          <tr><td>Running score</td><td>{cmp[0].running.score ?? '–'}</td><td>{cmp[1].running.score ?? '–'}</td></tr><tr><td>Penalty</td><td>{cmp[0].penalty}</td><td>{cmp[1].penalty}</td></tr>
          {[...new Map(cmp.flatMap(s => s.lines.map(l => [l.item.id, l.item]))).values()].map(i => <tr key={i.id}><td>{i.name}</td>{cmp.map((s, n) => { const v = s.lines.find(l => l.item.id === i.id)?.actual; return <td key={n}>{v === undefined ? '–' : amount(v, i.unit)}</td>; })}</tr>)}</tbody></table></Card>
      <Card title="Score history"><div className="scroll tall"><table><thead><tr><th>Date</th><th>Overall</th><th>Daily</th><th>Habit</th><th>Running</th><th>Earned</th><th>Deducted</th></tr></thead><tbody>
        {Object.keys(data.days).sort().reverse().map(x => { const s = scoreDay(data, x); return s.score === null ? null : <tr key={x}><td><a href={`#/daily/${x}`}>{nice(x)}</a></td><td><b>{s.score}</b></td><td>{s.daily ?? '–'}</td><td>{s.habit ?? '–'}</td><td>{s.running.score ?? '–'}</td><td>+{Math.round(s.positive)}</td><td>−{s.penalty}</td></tr>; })}</tbody></table></div></Card>
    </div>}
    {(area === 'Habits' || area === 'Overall') && <Card title="Habit consistency">
      <div className="stats"><Stat v={ov.current} l="Current streak" /><Stat v={ov.best} l="Best streak" /><Stat v={ov.missed} l="Missed days" /></div>
      <div className="scroll"><table><thead><tr><th>Habit</th><th>Completion</th><th>Streak</th><th>Best</th><th>Missed</th></tr></thead><tbody>
        {data.items.filter(i => !i.archived && i.group === 'habit').map(i => { const ls = [...scores.values()].flatMap(s => s.lines.filter(l => l.item.id === i.id)), s = itemStreak(data, i);
          return { i, s, rate: ls.length ? Math.round(ls.filter(l => ['done', 'within', 'warn'].includes(l.status)).length / ls.length * 100) : null }; })
          .sort((x, y) => (y.rate ?? -1) - (x.rate ?? -1)).map(({ i, s, rate }) => <tr key={i.id}><td>{i.name}</td><td>{rate === null ? '–' : rate + '%'}</td><td>{s.current}</td><td>{s.best}</td><td>{s.missed}</td></tr>)}</tbody></table></div>
      {!data.items.some(i => !i.archived && i.group === 'habit') && <p className="empty">No habits yet. <a href="#/habits">Add one</a></p>}
    </Card>}
    {(area === 'Daily goals' || area === 'Overall') && mode !== 'Daily' && <PeriodSummary dates={past} />}
    {(area === 'Running' || area === 'Overall') && <Card title="Running summary">
      <div className="stats"><Stat v={u.dist(total(runs))} l="Distance in period" /><Stat v={runs.length} l="Runs in period" /><Stat v={clock(runs.reduce((n, r) => n + r.sec, 0))} l="Time in period" />
        <Stat v={runs.length ? u.pace(runs.reduce((n, r) => n + r.sec, 0) / total(runs)) : '–'} l="Average pace" /><Stat v={runs.length ? u.speed(total(runs) / (runs.reduce((n, r) => n + r.sec, 0) / 3600)) : '–'} l="Average speed" />
        <Stat v={u.dist(total(data.runs))} l="All-time distance" /><Stat v={clock(data.runs.reduce((n, r) => n + r.sec, 0))} l="All-time duration" /><Stat v={longest ? u.dist(longest.km) : '–'} l="Longest run" />
        {[1, 5, 10].map(k => { const b = fastest(data.runs, k); return <Stat key={k} v={b ? clock(paceSec(b) * k) : '–'} l={`Best ${k} km`} />; })}
        <Stat v={data.goals.filter(g => g.achieved).length} l="Goals achieved" /></div>
    </Card>}
  </>;
}
