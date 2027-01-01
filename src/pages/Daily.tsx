import { useEffect, useRef, useState } from 'react';
import { add, dayName, monday, monthDays, nice, range, today } from '../dates';
import { average, overallStreak, scoreDay } from '../score';
import { backfill, editDay, setValue, useData } from '../store';
import type { Day, Item } from '../types';
import { amount, Bar, Card, DatePick, Icon, monthLabel, addMonth, Seg, Stat, ValueInput, weekLabel } from '../ui';

function Text({ d, field, label }: { d: string; field: 'win' | 'problem' | 'priority'; label: string }) {
  const value = useData().days[d]?.[field] ?? '';
  const [text, set] = useState(value);
  useEffect(() => set(value), [value, d]);
  const save = () => { if (text !== value) editDay(d, day => ({ ...day, [field]: text })); };
  return <label className="field wide"><span>{label}</span><textarea rows={2} maxLength={1000} value={text} onChange={e => set(e.target.value)} onBlur={save} /></label>;
}

export function Entry({ d, item }: { d: string; item: Item }) {
  const data = useData(), line = scoreDay(data, d).lines.find(l => l.item.id === item.id)!;
  const { actual, status, ratio } = line, neg = item.kind === 'negative';
  const rest = actual === undefined ? null : neg ? Math.max(0, item.target - actual) : Math.max(0, item.target - actual);
  return <div className="entry">
    <span className="badge" style={{ background: item.color }}><Icon name={item.icon} /></span>
    <div className="grow"><b>{item.name}</b><small>{neg ? 'Limit' : 'Target'} {item.type === 'check' ? 'completed' : amount(item.target, item.unit)}</small></div>
    {item.type === 'check'
      ? <div className="row">{([['Yes', 1], ['Partly', 0.5], ['No', 0]] as const).map(([l, v]) => <button key={l} className="small" aria-pressed={actual === v} aria-label={`${item.name}: ${l}`} onClick={() => setValue(d, item.id, actual === v ? undefined : v)}>{l}</button>)}</div>
      : <div className="stepper"><ValueInput label={item.name} unit={item.unit} value={actual} onChange={v => setValue(d, item.id, v)} /><small>{item.unit}</small></div>}
    <div className="wide"><Bar value={neg ? (actual === undefined ? 0 : item.target ? (actual / item.target) * 100 : actual ? 100 : 0) : ratio * 100} color={item.color} bad={status === 'over'} />
      <small className={status}>{actual === undefined ? 'Not tracked' : neg
        ? line.excess > 0 ? `Over by ${amount(line.excess, item.unit)}, −${line.penalty} points` : `${status === 'warn' ? 'Close to the limit. ' : ''}${amount(rest!, item.unit)} left, no penalty`
        : status === 'done' ? 'Met, 100%' : `${Math.round(ratio * 100)}%, ${item.type === 'check' ? 'not completed' : amount(rest!, item.unit) + ' remaining'}`}</small></div>
  </div>;
}

function DayView({ d }: { d: string }) {
  const data = useData(), s = scoreDay(data, d), prev = scoreDay(data, add(d, -1)), st = overallStreak(data);
  const review = useRef<HTMLDivElement>(null);
  useEffect(() => { if (location.hash.endsWith('review')) review.current?.scrollIntoView(); }, []);
  return <div className="grid two">
    <div className="stack">
      <Card title="Targets and achievements">
        {s.lines.map(l => <Entry key={l.item.id} d={d} item={l.item} />)}
        {!s.total && <><p className="empty">Nothing was scheduled on this day.</p>{d < today() && <button onClick={() => backfill(d)}>Add a record for this day</button>}</>}
        <p className="muted">Hours accept 2.5, 2:30 or 45m.</p>
      </Card>
    </div>
    <div className="stack">
      <Card title="Overall score" right={<b className="big" data-testid="day-score">{s.score ?? '–'}</b>}>
        <div className="stats"><Stat v={<span data-testid="day-daily">{s.daily ?? '–'}</span>} l="Daily performance" /><Stat v={<span data-testid="day-habit">{s.habit ?? '–'}</span>} l="Habit score" /><Stat v={s.running.score ?? '–'} l="Running score" /></div>
        <div className="stats"><Stat v={'+' + Math.round(s.goalPoints)} l="Goal points" /><Stat v={'+' + Math.round(s.habitPoints)} l="Habit points" /><Stat v={'−' + s.penalty} l="Penalties" /><Stat v={s.score !== null && prev.score !== null ? (s.score - prev.score >= 0 ? '+' : '') + (s.score - prev.score) : '–'} l="vs day before" /></div>
        <p>{s.done} of {s.total} met. Overall streak {st.current}, best {st.best}.</p>
        <details><summary>How this score is calculated</summary>
          <div className="scroll"><table><thead><tr><th>Item</th><th>Points</th><th>Penalty</th><th>Why</th></tr></thead>
            <tbody>{s.lines.map(l => <tr key={l.item.id}><td>{l.item.name}</td><td>{l.item.kind === 'positive' ? '+' + l.points.toFixed(1) : ''}</td><td>{l.penalty ? '−' + l.penalty : ''}</td><td>{l.why}</td></tr>)}</tbody></table></div>
          <p>Daily performance: daily goals share 100 points by weight. Habit score: positive habits share 100 points, minus all limit penalties. Running score: {s.running.why}{s.running.progress === null ? '' : `, ${s.running.consistency}% consistency (70%) and ${s.running.progress}% goal progress (30%)`}. Overall: weighted average {data.settings.wDaily}/{data.settings.wHabit}/{data.settings.wRun}. Untracked items earn nothing and are never penalised. Scores stay between {data.settings.min} and {data.settings.max}. <a href="#/settings">Change the rules</a></p>
        </details>
      </Card>
      <div ref={review}><Card title="Daily reflection">
        <div className="form"><Text d={d} field="win" label="Main win" /><Text d={d} field="problem" label="Problem" /><Text d={d} field="priority" label="Tomorrow priority" /></div>
      </Card></div>
    </div>
  </div>;
}

/** columns follow the requested sheet, then any extra items */
function SheetView({ dates }: { dates: string[] }) {
  const data = useData();
  const items = data.items.filter(i => !i.archived).sort((a, b) => a.order - b.order);
  const heads: Record<string, string> = { study: 'Study Hrs', work: 'Work', chess: 'Chess Hrs', reading: 'Reading Books Hrs', gym: 'Gym', sleep: 'Sleep Hrs', hydration: 'Hydration', phone: 'Phone Control', review: 'Daily Review' };
  const order = Object.keys(heads);
  items.sort((a, b) => (a.sheet ? order.indexOf(a.sheet) : 99) - (b.sheet ? order.indexOf(b.sheet) : 99));
  const [sort, setSort] = useState<'newest' | 'oldest' | 'score'>('newest'), [q, setQ] = useState('');
  let running = 0;
  const streaks = new Map(range(add(dates[0], -120), dates[dates.length - 1]).map(d => { const s = scoreDay(data, d); if (s.success) running++; else if (d < today()) running = 0; return [d, running]; }));
  const rows = dates.map(d => ({ d, s: scoreDay(data, d), day: data.days[d] as Day | undefined }))
    .filter(r => !q || `${r.d} ${r.day?.win} ${r.day?.problem} ${r.day?.priority}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => sort === 'score' ? (b.s.score ?? -1) - (a.s.score ?? -1) : sort === 'newest' ? b.d.localeCompare(a.d) : a.d.localeCompare(b.d));
  return <Card title="Daily tracking sheet" right={<div className="row"><input type="search" aria-label="Search reflections" placeholder="Search" value={q} onChange={e => setQ(e.target.value)} />
    <select aria-label="Sort" value={sort} onChange={e => setSort(e.target.value as typeof sort)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="score">Best score first</option></select></div>}>
    <div className="scroll"><table className="sheet-table"><thead><tr><th>Date</th><th>Day</th>{items.map(i => <th key={i.id}>{(i.sheet && heads[i.sheet]) || i.name}</th>)}<th>Score</th><th>Main Win</th><th>Problem</th><th>Tomorrow Priority</th><th>Streak</th></tr></thead>
      <tbody>{rows.map(({ d, s, day }) => <tr key={d}><td><a href={`#/daily/${d}`}>{nice(d)}</a></td><td>{dayName(d)}</td>
        {items.map(i => { const l = s.lines.find(x => x.item.id === i.id);
          return <td key={i.id} className={l?.status}>{!l ? <span className="muted">off</span> : i.type === 'check'
            ? <select aria-label={`${i.name} ${d}`} value={l.actual ?? ''} onChange={e => setValue(d, i.id, e.target.value === '' ? undefined : +e.target.value)}><option value="">–</option><option value="1">Yes</option><option value="0.5">Partly</option><option value="0">No</option></select>
            : <ValueInput label={`${i.name} ${d}`} unit={i.unit} value={l.actual} onChange={v => setValue(d, i.id, v)} />}</td>; })}
        <td><b>{s.score ?? '–'}</b></td><td>{day?.win}</td><td>{day?.problem}</td><td>{day?.priority}</td><td>{streaks.get(d)}</td></tr>)}</tbody></table></div>
  </Card>;
}

export function PeriodSummary({ dates }: { dates: string[] }) {
  const data = useData(), scores = dates.map(d => scoreDay(data, d));
  const tracked = scores.filter(s => s.score !== null);
  const items = [...new Map(scores.flatMap(s => s.lines.map(l => [l.item.id, l.item]))).values()];
  const sorted = tracked.slice().sort((a, b) => b.score! - a.score!);
  const avg = average(scores.map(s => s.score)), st = overallStreak(data);
  let best = 0, run = 0; scores.forEach(s => { run = s.success ? run + 1 : 0; best = Math.max(best, run); });
  return <Card title="Target versus actual">
    <div className="stats"><Stat v={avg === null ? '–' : Math.round(avg)} l="Average score" /><Stat v={`${tracked.length}/${dates.length}`} l="Days tracked" />
      <Stat v={tracked.length ? Math.round((scores.filter(s => s.success).length / tracked.length) * 100) + '%' : '–'} l="Consistency" /><Stat v={best} l="Longest streak" /><Stat v={st.current} l="Current streak" />
      <Stat v={sorted[0] ? `${sorted[0].score} (${nice(sorted[0].date)})` : '–'} l="Best day" /><Stat v={sorted.length ? `${sorted.at(-1)!.score} (${nice(sorted.at(-1)!.date)})` : '–'} l="Weakest day" /></div>
    <div className="scroll"><table><thead><tr><th>Item</th><th>Total</th><th>Average</th><th>Target total</th><th>Met</th><th>Missed</th></tr></thead>
      <tbody>{items.map(i => {
        const ls = scores.flatMap(s => s.lines.filter(l => l.item.id === i.id));
        const vals = ls.filter(l => l.actual !== undefined);
        const met = ls.filter(l => ['done', 'within', 'warn'].includes(l.status)).length;
        const sum = vals.reduce((a, l) => a + l.actual!, 0);
        const planned = ls.reduce((a, l) => a + l.item.target, 0);
        return <tr key={i.id}><td>{i.name}</td><td>{i.type === 'check' ? `${met} days` : vals.length ? amount(sum, i.unit) : '–'}</td>
          <td>{i.type === 'check' ? (ls.length ? Math.round((met / ls.length) * 100) + '%' : '–') : vals.length ? amount(sum / vals.length, i.unit) : '–'}</td>
          <td>{i.type === 'check' ? `${ls.length} days` : amount(planned, i.unit)}</td><td>{met}</td><td>{ls.filter(l => ['missed', 'partial', 'over'].includes(l.status)).length}</td></tr>; })}</tbody></table></div>
    <p className="muted">Averages use only days where a value was recorded.</p>
  </Card>;
}

export default function Daily({ arg }: { arg?: string }) {
  const t = today();
  const [view, setView] = useState<'Day' | 'Week' | 'Month' | 'Sheet'>('Day');
  const [d, setD] = useState(arg && /^\d{4}-\d\d-\d\d$/.test(arg) && arg <= t ? arg : t);
  const [month, setMonth] = useState(t.slice(0, 7));
  const week = range(monday(d), add(monday(d), 6)).filter(x => x <= t);
  const mdays = monthDays(month).filter(x => x <= t);
  return <>
    <header className="page"><div><p>Set targets, record what you did</p><h1>Daily goals</h1></div><a className="btn" href="#/habits">Edit targets</a></header>
    <Seg value={view} options={['Day', 'Week', 'Month', 'Sheet'] as const} onChange={setView} />
    {view === 'Day' && <><DatePick value={d} onChange={setD} /><DayView key={d} d={d} /></>}
    {view === 'Week' && <><DatePick value={d} onChange={setD} step={7} label={weekLabel(d)} /><PeriodSummary dates={week} /><SheetView dates={week} /></>}
    {(view === 'Month' || view === 'Sheet') && <>
      <div className="datepick"><button className="icon" aria-label="Previous month" onClick={() => setMonth(addMonth(month, -1))}>‹</button><label><b>{monthLabel(month)}</b></label><button className="icon" aria-label="Next month" disabled={month >= t.slice(0, 7)} onClick={() => setMonth(addMonth(month, 1))}>›</button></div>
      {view === 'Month' && <PeriodSummary dates={mdays} />}
      {view === 'Sheet' && <SheetView dates={mdays} />}
    </>}
  </>;
}
