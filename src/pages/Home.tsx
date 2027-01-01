import { Database, Flame, Moon, Play, Star, Sun, TriangleAlert, Trophy, CircleCheck } from 'lucide-react';
import { useState } from 'react';
import { add, monday, nice, range, today } from '../dates';
import { itemStreak, overallStreak, scoreDay } from '../score';
import { clock, goalStatus, outlook, paceSec, sessionState, total, fastest } from '../running';
import { setValue, update, useData } from '../store';
import { amount, Bar, Card, Icon, Seg, Stat } from '../ui';
import { useUnits } from '../units';
import { PeriodChart } from '../PeriodChart';

const SCORES = [['score', 'Overall'], ['daily', 'Daily'], ['habit', 'Habit'], ['run', 'Running']] as const;

export default function Home() {
  const data = useData(), t = today(), u = useUnits();
  const [which, setWhich] = useState<'Overall' | 'Daily' | 'Habit' | 'Running'>('Overall');
  const s = scoreDay(data, t), prev = scoreDay(data, add(t, -1)), streak = overallStreak(data);
  const day = data.days[t];
  const habits = s.lines.filter(l => l.item.group === 'habit'), goals = s.lines.filter(l => l.item.group === 'goal');
  const met = (st: string) => st === 'done' || st === 'within' || st === 'warn';
  const runsToday = data.runs.filter(r => r.date === t), week = data.runs.filter(r => r.date >= monday(t) && r.date <= t);
  const goal = data.goals.filter(g => g.status === 'In progress' || g.status === 'Not started').sort((a, b) => a.deadline.localeCompare(b.deadline))[0];
  const gs = goal && goalStatus(goal, data.runs);
  const next = goal?.plan.find(x => x.date >= t && ['Today', 'Upcoming'].includes(sessionState(x, data.runs)));
  const recent = data.runs.slice().sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))[0];
  const best = fastest(data.runs, 1);
  const diff = s.score !== null && prev.score !== null ? s.score - prev.score : null;
  const hour = new Date().getHours(), greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const dark = data.settings.theme === 'dark' || (data.settings.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);

  const pickScore = (d: string) => { const x = scoreDay(data, d); return which === 'Overall' ? x.score : which === 'Daily' ? x.daily : which === 'Habit' ? x.habit : x.tracked || data.runs.some(r => r.date === d) ? x.running.score : null; };

  // last 7 days review, from recorded values only
  const rates = new Map<string, { name: string; met: number; n: number }>();
  for (const d of range(add(t, -6), t)) for (const l of scoreDay(data, d).lines) if (l.actual !== undefined) {
    const r = rates.get(l.item.id) ?? { name: l.item.name, met: 0, n: 0 };
    rates.set(l.item.id, { ...r, n: r.n + 1, met: r.met + (met(l.status) ? 1 : 0) });
  }
  const ranked = [...rates.values()].sort((a, b) => b.met / b.n - a.met / a.n || b.n - a.n);
  const strongest = ranked.find(r => r.met > 0), weakest = ranked.slice().reverse().find(r => r.met < r.n);

  const rows = (lines: typeof s.lines) => <ul className="list">{lines.map(({ item, actual, status }) => {
    const ok = met(status);
    return <li key={item.id}>
      <span className="badge" style={{ background: item.color }}><Icon name={item.icon} /></span>
      <span className="grow"><b>{item.name}</b><small>{[item.type === 'check' ? '' : actual === undefined ? `${item.kind === 'negative' ? 'Limit' : 'Target'} ${amount(item.target, item.unit)}` : `${amount(actual, item.unit)}, ${item.kind === 'negative' ? 'limit' : 'target'} ${amount(item.target, item.unit)}`, item.group === 'habit' ? `${itemStreak(data, item).current}-day streak` : ''].filter(Boolean).join(' · ')}</small></span>
      {item.type === 'check' && item.kind === 'positive'
        ? <button className={'tick' + (ok ? ' on' : '')} aria-pressed={ok} aria-label={`Mark ${item.name} ${ok ? 'not done' : 'done'}`} onClick={() => { setValue(t, item.id, ok ? undefined : item.target); navigator.vibrate?.(12); }}><Icon name="Check" size={18} /></button>
        : <a className={'chip ' + status} href="#/daily">{actual === undefined ? 'Record' : status === 'over' ? 'Over' : ok ? 'Met' : 'Partly'}</a>}
    </li>;
  })}</ul>;

  const ring = (r: number, p: number, c: string) => <><circle cx="70" cy="70" r={r} className="track" stroke={c} /><circle cx="70" cy="70" r={r} className="arc" stroke={c} pathLength={100} strokeDasharray={`${p} 100`} /></>;
  const planned = goal?.plan.find(x => x.date === t);
  const tomorrow = data.items.filter(i => !i.archived && i.group === 'habit' && i.days.includes(new Date(add(t, 1) + 'T12:00').getDay()));
  const mini = { daily: s.daily, habit: s.habit, run: s.running.score };

  return <>
    <header className="page"><div><h1>{greeting}</h1><p>{nice(t)}</p></div>
      <button className="icon" aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'} onClick={() => update(x => ({ ...x, settings: { ...x.settings, theme: dark ? 'light' : 'dark' } }))}>{dark ? <Sun size={19} /> : <Moon size={19} />}</button></header>

    <a className="hero" href="#/daily">
      <div><span>Overall score</span><b data-testid="score">{s.score ?? '–'}</b>
        <span>{s.score === null ? 'Nothing tracked yet' : diff === null ? 'No score yesterday' : `${diff >= 0 ? '+' : ''}${diff} vs yesterday`}</span>
        <em><Flame size={15} /> {streak.current}-day streak</em></div>
      <dl className="minis">{SCORES.slice(1).map(([k, l]) => <div key={k}><dt>{l}{k === 'daily' ? ' performance' : ' score'}</dt><dd data-testid={k + '-score'}>{mini[k as keyof typeof mini] ?? '–'}</dd></div>)}</dl>
      <svg viewBox="0 0 140 140" aria-hidden>{ring(62, s.daily ?? 0, '#fff')}{ring(47, s.habit ?? 0, '#c8ff4d')}{ring(32, s.running.score ?? 0, '#ffb347')}</svg>
    </a>

    <div className="tiles">
      <div className="tile"><span className="badge" style={{ background: '#10b981' }}><CircleCheck size={20} /></span><div><span>Goals and habits met</span><b>{s.done}<small> / {s.total}</small></b><Bar value={s.completion} /></div></div>
      <div className="tile"><span className="badge" style={{ background: '#f59e0b' }}><Star size={20} /></span><div><span>Positive habit points</span><b className="done">+{Math.round(s.habitPoints)}</b></div></div>
      <div className="tile"><span className="badge" style={{ background: '#ef4444' }}><TriangleAlert size={20} /></span><div><span>Penalties</span><b className="over">−{s.penalty}</b></div></div>
      <div className="tile"><span className="badge" style={{ background: '#6a4bff' }}><Trophy size={20} /></span><div><span>Best streak</span><b>{streak.best}<small> days</small></b></div></div>
    </div>

    <div className="actions wrap">
      <a className="btn primary" href="#/daily">Add achievement</a>
      <a className="btn" href="#/run/add">Add run</a>
      <a className="btn" href="#/run/gps"><Play size={16} /> GPS run</a>
      <a className="btn" href="#/daily/review">Daily review</a>
      <a className="btn" href="#/goals">Running goals</a>
    </div>

    <div className="bento">
      <Card className="span2" title="Score trend" right={<a href="#/progress">Analytics</a>}>
        <Seg value={which} options={['Overall', 'Daily', 'Habit', 'Running'] as const} onChange={setWhich} />
        <PeriodChart key={which} value={pickScore} max={data.settings.max} format={v => String(Math.round(v))} />
      </Card>
      <Card title="Today's habits" right={<a href="#/habits">View all</a>}>
        {rows(habits)}
        {!habits.length && <p className="empty">No habits today. <a href="#/habits">Add a habit</a></p>}
        {tomorrow.length > 0 && <p className="muted">Tomorrow: {tomorrow.map(i => i.name).join(', ')}</p>}
      </Card>
      <Card title="Daily goals" right={<a href="#/daily">View all</a>}>
        {goals.map(l => <a key={l.item.id} className="goalrow" href="#/daily">
          <span style={{ color: l.item.color }}><Icon name={l.item.icon} size={18} /></span><span>{l.item.name}</span>
          <small>{l.item.type === 'check' ? (l.actual === undefined ? '–' : l.actual >= 1 ? 'Done' : l.actual ? 'Partly' : 'No') : `${l.actual === undefined ? '–' : amount(l.actual, l.item.unit)} / ${amount(l.item.target, l.item.unit)}`}</small>
          <Bar value={l.ratio * 100} color={l.item.color} /><b>{l.actual === undefined ? '–' : Math.round(l.ratio * 100) + '%'}</b></a>)}
        {!goals.length && <p className="empty">No daily goals today.</p>}
      </Card>
      <Card title="Running" right={<a href="#/run">History</a>}>
        <div className="stats"><Stat v={recent ? u.dist(recent.km) : '–'} l="Last run" /><Stat v={recent ? clock(recent.sec) : '–'} l="Duration" /><Stat v={recent ? u.pace(paceSec(recent)) : '–'} l="Pace" />
          <Stat v={u.dist(total(runsToday))} l="Today" /><Stat v={u.dist(total(week))} l="This week" /><Stat v={u.dist(total(data.runs))} l="All time" /><Stat v={clock(data.runs.reduce((a, r) => a + r.sec, 0))} l="Total time" /><Stat v={best ? u.pace(paceSec(best)) : '–'} l="Best pace (1 km+)" /></div>
        {goal && gs ? <><p><b>{goal.name}</b> <span className="chip">{outlook(goal, data.runs).realistic ? gs.track : 'Stretch goal'}</span></p>
          {gs.percent !== null ? <><Bar value={gs.percent} /><p className="muted">{gs.percent}% of the way, {Math.max(0, gs.daysLeft)} days left</p></> : <p className="muted">{Math.max(0, gs.daysLeft)} days left, more runs needed for progress</p>}</>
          : <p><a href="#/goals">Set a running goal</a> to get a training plan.</p>}
        {planned && <p className="note">Planned today: {planned.kind}, {u.dist(planned.km)}{planned.pace ? ` at about ${u.pace(planned.pace)}` : ''}</p>}
        {next && next.date > t && <p className="muted">Next session: {nice(next.date)}, {next.kind}, {u.dist(next.km)}</p>}
      </Card>
      <Card title="Last 7 days">
        <h3>Strongest</h3><p>{strongest ? `${strongest.name}, met ${strongest.met} of ${strongest.n} recorded days` : 'Record a few days to see this.'}</p>
        <h3>Focus next</h3><p>{weakest ? `${weakest.name}, missed ${weakest.n - weakest.met} of ${weakest.n} recorded days` : 'Nothing recorded as missed.'}</p>
        <a className="btn" href="#/progress">View details</a>
      </Card>
      <Card title="Reflection" right={<a href="#/daily/review">Edit</a>}>
        {day?.win || day?.problem || day?.priority ? <dl>{day.win && <><dt>Main win</dt><dd>{day.win}</dd></>}{day.problem && <><dt>Problem</dt><dd>{day.problem}</dd></>}{day.priority && <><dt>Tomorrow priority</dt><dd>{day.priority}</dd></>}</dl>
          : <p className="empty">Write your main win, problem and tomorrow's priority.</p>}
        {data.days[add(t, -1)]?.priority && <p className="note">Yesterday you set this priority: {data.days[add(t, -1)].priority}</p>}
        <p className="muted"><Database size={13} /> {data.settings.lastBackup ? `Last backup ${data.settings.lastBackup}` : 'Not backed up yet'}. <a href="#/settings">Backup</a></p>
      </Card>
    </div>
  </>;
}
