import { useState } from 'react';
import { monthDays, nice, today, weekday } from '../dates';
import { scoreDay } from '../score';
import { clock, milestones, sessionState } from '../running';
import { useData } from '../store';
import { addMonth, amount, Card, monthLabel } from '../ui';
import { useUnits } from '../units';

export default function Calendar() {
  const data = useData(), u = useUnits(), t = today();
  const [month, setMonth] = useState(t.slice(0, 7)), [sel, setSel] = useState(t);
  const plan = data.goals.filter(g => g.status !== 'Paused').flatMap(g => g.plan);
  const marks = data.goals.flatMap(g => milestones(g, data.runs).filter(m => m.done).map(m => ({ ...m, goal: g.name })));
  const days = monthDays(month), s = scoreDay(data, sel), day = data.days[sel];
  const runs = data.runs.filter(r => r.date === sel), planned = plan.filter(p => p.date === sel), hit = marks.filter(m => m.done === sel), due = data.goals.filter(g => g.deadline === sel);
  return <>
    <header className="page"><div><p>Habits, scores and running</p><h1>Calendar</h1></div></header>
    <div className="grid two">
      <Card>
        <div className="datepick"><button className="icon" aria-label="Previous month" onClick={() => setMonth(addMonth(month, -1))}>‹</button><label><b>{monthLabel(month)}</b></label><button className="icon" aria-label="Next month" onClick={() => setMonth(addMonth(month, 1))}>›</button></div>
        <div className="cal">{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x, i) => <span key={i}>{x}</span>)}
          {Array.from({ length: (weekday(days[0]) + 6) % 7 }, (_, i) => <span key={'e' + i} />)}
          {days.map(d => {
            const x = d <= t ? scoreDay(data, d) : null, ran = data.runs.some(r => r.date === d), p = plan.find(q => q.date === d);
            const cls = x?.score == null ? '' : x.success ? 'good' : 'low';
            return <button key={d} className={cls + (d === t ? ' now' : '')} aria-pressed={d === sel} aria-label={`${nice(d)}${x?.score != null ? ', score ' + x.score : ''}${ran ? ', ran' : ''}${p ? ', planned ' + p.kind : ''}`} onClick={() => setSel(d)}>
              <b>{+d.slice(8)}</b><small>{x?.score ?? ''}</small>
              <i>{ran && <u className="ran" />}{p && !ran && <u className={'plan ' + sessionState(p, data.runs).toLowerCase()} />}{marks.some(m => m.done === d) && <u className="star" />}</i></button>;
          })}</div>
        <p className="legend"><span><u className="good" />Successful day</span><span><u className="low" />Below target</span><span><u className="ran" />Run</span><span><u className="plan" />Planned</span><span><u className="plan missed" />Missed</span><span><u className="star" />Milestone</span></p>
      </Card>
      <Card title={nice(sel)} right={sel <= t && <a className="btn small" href={`#/daily/${sel}`}>Edit day</a>}>
        {sel <= t && <p>Score <b>{s.score ?? 'not tracked'}</b>. {s.done} of {s.total} met.</p>}
        {sel <= t && <ul className="list">{s.lines.map(l => <li key={l.item.id}><span className="grow">{l.item.name}</span><span className={'chip ' + l.status}>{l.actual === undefined ? 'Not tracked' : l.item.type === 'check' ? l.status : `${amount(l.actual, l.item.unit)} (${l.status})`}</span></li>)}</ul>}
        {runs.map(r => <p key={r.id}>Run: {u.dist(r.km)} in {clock(r.sec)}, {u.pace(r.sec / r.km)} ({r.type})</p>)}
        {planned.map(p => <p key={p.id}>Training: {p.kind}, {u.dist(p.km)}. {sessionState(p, data.runs)}</p>)}
        {!planned.length && plan.length > 0 && <p className="muted">Rest day in your training plan.</p>}
        {hit.map(m => <p key={m.goal + m.label}>Milestone: {m.label} ({m.goal})</p>)}
        {due.map(g => <p key={g.id}>Deadline: {g.name}</p>)}
        {day?.win && <p>Main win: {day.win}</p>}{day?.problem && <p>Problem: {day.problem}</p>}{day?.priority && <p>Tomorrow priority: {day.priority}</p>}
      </Card>
    </div>
  </>;
}
