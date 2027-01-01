import { useState } from 'react';
import { add, nice, today } from '../dates';
import { advice, clock, dateLabel, goalStatus, makePlan, milestones, outlook, paceSec, predict, replan, sessionState, total } from '../running';
import { uid, update, useData } from '../store';
import type { Goal, Session } from '../types';
import { Bar, Card, Confirm, Days, Field, Sheet, Stat } from '../ui';
import { useUnits } from '../units';
import { PeriodChart } from '../PeriodChart';

const put = (g: Goal) => update(s => ({ ...s, goals: s.goals.some(x => x.id === g.id) ? s.goals.map(x => x.id === g.id ? g : x) : [...s.goals, g] }));
const parseTime = (s: string) => { const p = s.trim().split(':').map(Number); if (p.some(x => !isFinite(x) || x < 0)) return 0; return p.length === 2 ? p[0] * 60 + p[1] : p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : 0; };

function GoalForm({ goal, seed, onClose }: { goal?: Goal; seed?: Goal; onClose: () => void }) {
  const u = useUnits(), runs = useData().runs, src = goal ?? seed;
  const [name, setName] = useState(goal?.name ?? ''), [type, setType] = useState<Goal['type']>(src?.type ?? 'time'), [dist, setDist] = useState(src ? String(u.fromKm(src.km)) : '');
  const [time, setTime] = useState(goal?.sec ? clock(goal.sec) : ''), [pace, setPace] = useState('');
  const [start, setStart] = useState(goal?.start ?? today()), [deadline, setDeadline] = useState(goal?.deadline ?? add(today(), 84));
  const [base, setBase] = useState(goal?.baselineSec ? clock(goal.baselineSec) : ''), [priority, setPriority] = useState(src?.priority ?? 'Medium'), [status, setStatus] = useState(goal?.status ?? 'In progress');
  const [days, setDays] = useState(src?.days ?? [2, 4, 6]), [perWeek, setPerWeek] = useState(String(src?.days.length ?? 3)), [error, setError] = useState('');
  const km = u.toKm(+dist), fromPace = parseTime(pace) ? parseTime(pace) * +dist : 0, sec = parseTime(time) || fromPace;
  const chooseCount = (n: number) => { setPerWeek(String(n)); setDays(([[6], [3, 6], [2, 4, 6], [2, 4, 6, 0], [1, 2, 4, 6, 0], [1, 2, 3, 4, 6, 0]] as number[][])[n - 1]); };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!(km >= 0.4 && km <= 1000)) return setError('Enter a target distance.');
    if (type === 'time' && !sec) return setError('Enter a target time (mm:ss or h:mm:ss) or a target pace.');
    if (type === 'time' && (sec / km < 150 || sec / km > 900)) return setError('That time is not realistic for the distance.');
    if (deadline <= start || deadline <= today()) return setError('Pick a deadline after today and after the start date.');
    if (!days.length) return setError('Pick your running days.');
    const baseline = parseTime(base) || goal?.baselineSec || (type === 'time' ? predict(runs, km) ?? undefined : undefined);
    const g: Goal = { id: goal?.id ?? uid(), name: name.trim() || `${+u.fromKm(km)} ${u.unit}${type === 'time' ? ' in ' + clock(sec) : type === 'weekly' ? ' a week' : type === 'monthly' ? ' a month' : ''}`,
      type, km: +km.toFixed(4), sec: type === 'time' ? sec : undefined, start, deadline, baselineSec: type === 'time' ? baseline && Math.round(baseline) : undefined,
      priority, status: status === 'Achieved' && !goal?.achieved ? 'In progress' : status, days, plan: goal?.plan ?? [], achieved: status === 'Achieved' ? goal?.achieved : undefined };
    const changed = !goal || goal.km !== g.km || goal.sec !== g.sec || goal.deadline !== g.deadline || goal.type !== g.type || goal.days.join() !== g.days.join();
    if (changed && (type === 'time' || type === 'distance')) g.plan = goal ? replan({ ...g, plan: g.plan.filter(s => s.kind !== 'Race') }, runs) : makePlan(g, runs);
    put(g); onClose();
  };
  return <Sheet title={goal ? 'Edit goal' : 'New running goal'} onClose={onClose}><form className="form" onSubmit={submit}>
    <Field label="Goal name (optional)" wide><input value={name} maxLength={60} onChange={e => setName(e.target.value)} placeholder="5 km in 30 minutes" /></Field>
    <Field label="Goal type"><select value={type} onChange={e => setType(e.target.value as Goal['type'])}><option value="time">Distance in a time</option><option value="distance">Cover a distance</option><option value="weekly">Weekly total</option><option value="monthly">Monthly total</option></select></Field>
    <Field label={`Target distance (${u.unit})`}><input type="number" step="any" min="0" value={dist} onChange={e => setDist(e.target.value)} /></Field>
    <div className="wide row">{[1, 3, 5, 10, 21.0975].map(k => <button type="button" className="small" key={k} onClick={() => setDist(String(u.fromKm(k)))}>{k === 21.0975 ? 'Half' : k + ' km'}</button>)}</div>
    {type === 'time' && <><Field label="Target time"><input value={time} placeholder="30:00" onChange={e => setTime(e.target.value)} /></Field>
      <Field label={`or target pace (min/${u.unit})`}><input value={pace} placeholder="6:00" disabled={!!time} onChange={e => setPace(e.target.value)} /></Field>
      <Field label="Current best for it (optional)"><input value={base} placeholder="36:00" onChange={e => setBase(e.target.value)} /></Field></>}
    <Field label="Start date"><input type="date" value={start} max={today()} onChange={e => setStart(e.target.value)} /></Field>
    <Field label="Deadline"><input type="date" value={deadline} min={add(today(), 1)} onChange={e => setDeadline(e.target.value)} /></Field>
    <Field label="Priority"><select value={priority} onChange={e => setPriority(e.target.value as Goal['priority'])}><option>High</option><option>Medium</option><option>Low</option></select></Field>
    <Field label="Status"><select value={status} onChange={e => setStatus(e.target.value as Goal['status'])}>{['Not started', 'In progress', 'Paused', ...(goal?.achieved ? ['Achieved'] : [])].map(x => <option key={x}>{x}</option>)}</select></Field>
    <Field label="Running days per week"><select value={perWeek} onChange={e => chooseCount(+e.target.value)}>{[1, 2, 3, 4, 5, 6].map(n => <option key={n} value={n}>{n}</option>)}</select></Field>
    <div className="wide"><Days value={days} onChange={d => { setDays(d); setPerWeek(String(Math.min(6, d.length) || 1)); }} /></div>
    {error && <p className="error wide" role="alert">{error}</p>}
    <button className="primary wide">Save goal</button>
  </form></Sheet>;
}

function SessionRow({ goal, s }: { goal: Goal; s: Session }) {
  const u = useUnits(), runs = useData().runs, state = sessionState(s, runs);
  const change = (p: Partial<Session>) => put({ ...goal, plan: goal.plan.map(x => x.id === s.id ? { ...x, ...p, manual: true } : x).sort((a, b) => a.date.localeCompare(b.date)) });
  return <li className={'session ' + state.toLowerCase()}>
    <span className="grow"><b>{nice(s.date)}: {s.kind}, {u.dist(s.km)}</b><small>{s.pace ? `About ${u.pace(s.pace)}` : 'Comfortable effort'} · {s.purpose}</small></span>
    <span className="chip">{state}</span>
    <span className="row">
      <button className="small" aria-pressed={s.status === 'done'} onClick={() => change({ status: s.status === 'done' ? 'planned' : 'done' })}>Done</button>
      <button className="small" aria-pressed={s.status === 'skipped'} onClick={() => change({ status: s.status === 'skipped' ? 'planned' : 'skipped' })}>Skip</button>
      <label className="small move">Move<input type="date" aria-label={`Reschedule ${s.kind} on ${nice(s.date)}`} value={s.date} onChange={e => e.target.value && change({ date: e.target.value, status: 'planned' })} /></label>
    </span></li>;
}

export default function Goals() {
  const data = useData(), u = useUnits(), t = today();
  const [form, setForm] = useState<{ goal?: Goal; seed?: Goal } | null>(null), [sel, setSel] = useState(''), [all, setAll] = useState(false);
  const order = { High: 0, Medium: 1, Low: 2 };
  const goals = data.goals.slice().sort((a, b) => +(a.status === 'Achieved') - +(b.status === 'Achieved') || order[a.priority] - order[b.priority] || a.deadline.localeCompare(b.deadline));
  const goal = goals.find(g => g.id === sel) ?? goals[0];
  const st = goal && goalStatus(goal, data.runs), look = goal && outlook(goal, data.runs);
  const ms = goal ? milestones(goal, data.runs) : [];
  const shown = goal ? goal.plan.filter(s => all || (s.date >= add(t, -7) && s.date <= add(t, 14))) : [];
  const achieved = data.goals.filter(g => g.achieved);
  const celebrate = goal?.status === 'Achieved';

  return <>
    <header className="page"><div><p>Targets with a deadline</p><h1>Running goals</h1></div><button className="primary" onClick={() => setForm({})}>New goal</button></header>
    {goals.length > 1 && <div className="seg">{goals.map(g => <button key={g.id} aria-pressed={g.id === goal.id} onClick={() => setSel(g.id)}>{g.name}</button>)}</div>}
    {!goal && <Card><p className="empty">No goals yet. Create one to see your current level, milestones and a training plan.</p></Card>}
    {goal && st && look && <div className="grid two">
      <div className="stack">
        <Card className={celebrate ? 'celebrate' : ''} title={goal.name} right={<span className="chip">{!look.realistic && goal.status !== 'Achieved' ? 'Stretch goal' : st.track}</span>}>
          {celebrate && <p className="banner">Goal achieved on {dateLabel(goal.achieved!)}. Well done! <button className="small" onClick={() => setForm({ seed: goal })}>Set the next goal</button></p>}
          <p className="muted">{goal.priority} priority · {goal.status} · started {nice(goal.start)} · deadline {dateLabel(goal.deadline)}</p>
          {goal.type === 'time' && goal.sec ? <div className="stats"><Stat v={st.current ? clock(st.current) : '–'} l="Current estimate" /><Stat v={clock(goal.sec)} l="Target time" /><Stat v={st.current ? (st.current <= goal.sec ? 'Met' : clock(st.current - goal.sec)) : '–'} l="To improve" />
            <Stat v={st.current ? u.pace(st.current / goal.km) : '–'} l="Current pace" /><Stat v={u.pace(goal.sec / goal.km)} l="Target pace" /><Stat v={Math.max(0, st.daysLeft)} l="Days left" /></div>
            : <div className="stats"><Stat v={st.current ? u.dist(st.current) : '–'} l={goal.type === 'distance' ? 'Longest recent run' : 'So far this period'} /><Stat v={u.dist(goal.km)} l="Target" /><Stat v={Math.max(0, st.daysLeft)} l="Days left" /></div>}
          {st.percent !== null ? <><Bar value={st.percent} /><p>{st.percent}% goal completion</p></> : <p className="note">{look.note || 'More runs are needed before progress can be shown honestly.'}</p>}
          {st.best && <p className="muted">Best recorded pace at this distance: {u.pace(paceSec(st.best))} on {nice(st.best.date)}.</p>}
          <p>{st.due ? `Sessions completed: ${st.done} of ${st.due} due (${Math.round((st.done / st.due) * 100)}% consistency).` : 'No sessions due yet.'} Distance since start: {u.dist(total(data.runs.filter(r => r.date >= goal.start)))}</p>
          {st.readiness !== null && <p>Estimated readiness: <b>{st.readiness}%</b></p>}
          {!look.realistic && <p className="error">{look.note}</p>}
          <details><summary>How this is calculated</summary><p>Current estimate: your best run in the last 6 weeks, converted to {u.dist(goal.km)} with the Riegel formula (time × distance ratio^1.06). Completion: how far you have moved from your starting level to the target. Ahead or behind compares that with the share of time used.</p>
            <ul>{st.parts.map(p => <li key={p}>{p}</li>)}</ul><p>Readiness is a rough guide, not a prediction of race day.</p></details>
          <div className="row"><button className="small" onClick={() => setForm({ goal })}>Edit goal</button>
            <button className="small" onClick={() => put({ ...goal, status: goal.status === 'Paused' ? 'In progress' : 'Paused' })}>{goal.status === 'Paused' ? 'Resume' : 'Pause'}</button>
            <Confirm label="Delete" onConfirm={() => update(s => ({ ...s, goals: s.goals.filter(g => g.id !== goal.id) }))} /></div>
        </Card>
        <Card title="Milestones"><ol className="milestones">{ms.map(m => <li key={m.label} className={m.done ? 'done' : ''}><span>{m.label}</span><small>{m.done ? 'Done ' + nice(m.done) : 'Upcoming'}</small></li>)}</ol></Card>
        {goal.type === 'time' && <Card title="Estimated time trend"><PeriodChart value={d => data.runs.some(r => r.date === d) ? predict(data.runs, goal.km, d) : null} format={clock} goal={goal.sec} color="#ff8a2a" /><p className="muted">Shown on days you ran. Lower is better. The dashed line is your target.</p></Card>}
        <Card title={`Running distance (${u.unit})`}><PeriodChart type="bar" total value={d => { const v = total(data.runs.filter(r => r.date === d)); return v ? +u.fromKm(v) : null; }} /></Card>
      </div>
      <div className="stack">
        {(goal.type === 'time' || goal.type === 'distance') && <Card title="Training plan" right={<button className="small" onClick={() => put({ ...goal, plan: replan(goal, data.runs) })}>Update from my runs</button>}>
          <p className="muted">Days without a session are rest days. Missed sessions are not added on later. Updating keeps past sessions and any you changed.</p>
          <ul className="list">{shown.map(s => <SessionRow key={s.id} goal={goal} s={s} />)}</ul>
          {!shown.length && <p className="empty">No sessions in this window.</p>}
          {goal.plan.length > 0 && <button className="small" onClick={() => setAll(!all)}>{all ? 'Show nearby weeks' : `Show all ${goal.plan.length} sessions`}</button>}
          <p className="muted">Warm up with 5 to 10 minutes easy and cool down the same way.</p>
        </Card>}
        <Card title="How to improve">
          <h3>From your records</h3><ul>{advice(data.runs, goal).filter(x => x.data).map(x => <li key={x.text}>{x.text}</li>)}</ul>
          {!advice(data.runs, goal).some(x => x.data) && <p className="muted">Log a few more runs for feedback on your own data.</p>}
          <h3>General training advice</h3><ul>{advice(data.runs, goal).filter(x => !x.data).map(x => <li key={x.text}>{x.text}</li>)}</ul>
          <p className="muted">This is not medical advice. Stop if something hurts and seek qualified help when needed.</p>
        </Card>
      </div>
    </div>}
    {achieved.length > 0 && <Card title="Achievement history"><ul>{achieved.map(g => <li key={g.id}>{g.name}, achieved {dateLabel(g.achieved!)}</li>)}</ul></Card>}
    {form && <GoalForm {...form} onClose={() => setForm(null)} />}
  </>;
}
