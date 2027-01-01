import { useState } from 'react';
import { add, monday, range, today } from '../dates';
import { itemStreak, overallStreak, scoreDay } from '../score';
import { newItem, setValue, update, useData } from '../store';
import type { Item } from '../types';
import { amount, Card, COLORS, Confirm, Days, Field, Icon, ICONS, parseHours, Seg, Sheet, Stat, ValueInput } from '../ui';

export function ItemForm({ item, onClose }: { item: Item; onClose: () => void }) {
  const [d, setD] = useState(item), [target, setTarget] = useState(String(item.target)), [error, setError] = useState('');
  const set = (p: Partial<Item>) => setD(x => ({ ...x, ...p }));
  const num = (k: keyof Item, label: string, min = 0) => <Field label={label}><input type="number" min={min} step="any" value={String(d[k] ?? '')} onChange={e => set({ [k]: +e.target.value })} /></Field>;
  const neg = d.kind === 'negative';
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const t = d.type === 'check' ? 1 : d.unit === 'hours' ? parseHours(target) : +target;
    if (!d.name.trim()) return setError('Enter a name.');
    if (t === undefined || !(t >= 0)) return setError('Enter a target, for example 2.5 or 2:30.');
    if (!neg && t === 0) return setError('A target must be above zero.');
    if (!d.weeklyTimes && !d.days.length) return setError('Pick at least one day.');
    const clean = { ...d, name: d.name.trim(), target: t, direction: neg ? 'max' as const : 'min' as const, unit: d.type === 'check' ? 'done' : d.unit,
      type: neg ? 'measure' as const : d.type, sheet: d.sheet };
    update(s => ({ ...s, items: s.items.some(i => i.id === d.id) ? s.items.map(i => i.id === d.id ? clean : i) : [...s.items, clean] }));
    onClose();
  };
  return <Sheet title={item.name ? 'Edit ' + item.name : 'New goal or habit'} onClose={onClose}>
    <form className="form" onSubmit={save}>
      <Field label="Name" wide><input autoFocus value={d.name} maxLength={40} onChange={e => set({ name: e.target.value })} placeholder="Meditation, Junk food…" /></Field>
      <Field label="Listed under"><select value={d.group} onChange={e => set({ group: e.target.value as Item['group'] })}><option value="habit">Habits</option><option value="goal">Daily goals</option></select></Field>
      <Field label="Habit type"><select value={d.kind} onChange={e => { const k = e.target.value as Item['kind']; set({ kind: k, direction: k === 'negative' ? 'max' : 'min', type: k === 'negative' ? 'measure' : d.type }); }}><option value="positive">Positive (do more)</option><option value="negative">Negative (stay under a limit)</option></select></Field>
      {!neg && <Field label="Measured as"><select value={d.type} onChange={e => set({ type: e.target.value as Item['type'], unit: e.target.value === 'check' ? 'done' : 'hours' })}><option value="check">Yes or no</option><option value="measure">Amount</option></select></Field>}
      {d.type === 'measure' && <><Field label="Unit"><input list="units" value={d.unit} onChange={e => set({ unit: e.target.value })} /><datalist id="units">{['hours', 'minutes', 'litres', 'pages', 'times', 'km', 'glasses'].map(x => <option key={x} value={x} />)}</datalist></Field>
        <Field label={neg ? 'Daily maximum' : 'Daily target'}><input value={target} onChange={e => setTarget(e.target.value)} /></Field></>}
      {!neg && num('weight', 'Importance (weight)')}
      {neg && <>
        <Field label="Penalty rule"><select value={d.penaltyMode} onChange={e => set({ penaltyMode: e.target.value as Item['penaltyMode'] })}><option value="fixed">Fixed when over the limit</option><option value="per">For every extra step</option></select></Field>
        {num('penalty', 'Penalty points')}{d.penaltyMode === 'per' && num('penaltyStep', `Step size (${d.unit})`)}{num('maxPenalty', 'Maximum penalty')}{num('warnAt', 'Warn from (0 = off)')}</>}
      <Field label="Category"><input value={d.category} onChange={e => set({ category: e.target.value })} /></Field>
      <Field label="Schedule"><select value={d.weeklyTimes ? 'weekly' : d.days.length === 7 ? 'daily' : 'custom'} onChange={e => set(e.target.value === 'weekly' ? { weeklyTimes: 3 } : { weeklyTimes: undefined, days: e.target.value === 'daily' ? [0, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5] })}><option value="daily">Every day</option><option value="custom">Chosen days</option><option value="weekly">Times per week</option></select></Field>
      {d.weeklyTimes ? num('weeklyTimes', 'Times per week', 1) : <div className="wide"><Days value={d.days} onChange={days => set({ days })} /></div>}
      {d.unit === 'km' && !neg && <label className="check wide"><input type="checkbox" checked={d.auto === 'runkm'} onChange={e => set({ auto: e.target.checked ? 'runkm' : undefined })} /> Fill automatically from logged runs</label>}
      <Field label="Reminder time"><input type="time" value={d.reminder ?? ''} onChange={e => set({ reminder: e.target.value || undefined })} /></Field>
      <div className="wide pick">{COLORS.map(c => <button type="button" key={c} aria-label={'Colour ' + c} aria-pressed={d.color === c} style={{ background: c }} onClick={() => set({ color: c })} />)}</div>
      <div className="wide pick">{ICONS.map(i => <button type="button" key={i} aria-label={i} aria-pressed={d.icon === i} onClick={() => set({ icon: i })}><Icon name={i} /></button>)}</div>
      {error && <p className="error wide" role="alert">{error}</p>}
      <button className="primary wide">Save</button>
    </form>
  </Sheet>;
}

export default function Habits() {
  const data = useData(), t = today();
  const [edit, setEdit] = useState<Item | null>(null), [tab, setTab] = useState<'Habits' | 'Daily goals' | 'Archived'>('Habits'), [cat, setCat] = useState('All');
  const s = scoreDay(data, t), overall = overallStreak(data);
  const list = data.items.filter(i => tab === 'Archived' ? i.archived : !i.archived && i.group === (tab === 'Habits' ? 'habit' : 'goal')).sort((a, b) => a.order - b.order);
  const cats = ['All', ...new Set(list.map(i => i.category))];
  const heatStart = add(monday(t), -7 * 11), dates = range(heatStart, t), scores = new Map(dates.map(d => [d, scoreDay(data, d)]));
  const put = (item: Item, p: Partial<Item>) => update(x => ({ ...x, items: x.items.map(i => i.id === item.id ? { ...i, ...p } : i) }));

  return <>
    <header className="page"><div><p>{list.length} in this list</p><h1>Habits and targets</h1></div>
      <button className="primary" onClick={() => setEdit(newItem({ group: tab === 'Daily goals' ? 'goal' : 'habit', type: 'check', unit: 'done', category: tab === 'Daily goals' ? 'Daily' : 'Health' }))}>Add new</button></header>
    <div className="stats card"><Stat v={overall.current} l="Overall streak" /><Stat v={overall.best} l="Best streak" /><Stat v={overall.good} l="Successful days" /><Stat v={overall.missed} l="Missed days" /></div>
    <Seg value={tab} options={['Habits', 'Daily goals', 'Archived'] as const} onChange={v => { setTab(v); setCat('All'); }} />
    {cats.length > 2 && <Seg value={cat} options={cats} onChange={setCat} />}
    <div className="grid two">{list.filter(i => cat === 'All' || i.category === cat).map(item => {
      const line = s.lines.find(l => l.item.id === item.id), st = itemStreak(data, item);
      return <Card key={item.id} className="habit" title={<span className="title"><span className="badge" style={{ background: item.color }}><Icon name={item.icon} /></span>{item.name}</span>}>
        <p className="muted">{item.kind === 'negative' ? `Limit ${amount(item.target, item.unit)} a day` : item.type === 'check' ? 'Yes or no' : `Target ${amount(item.target, item.unit)}`}, {item.weeklyTimes ? `${item.weeklyTimes} times a week` : item.days.length === 7 ? 'every day' : `${item.days.length} days a week`}. {item.category}</p>
        {line && (item.type === 'check'
          ? <div className="row">{([['Done', 1], ['Partial', 0.5], ['Missed', 0]] as const).map(([label, v]) => <button key={label} className="small" aria-pressed={line.actual === v} onClick={() => setValue(t, item.id, line.actual === v ? undefined : v)}>{label}</button>)}</div>
          : <div className="row"><span>Today</span><ValueInput label={`${item.name} today`} unit={item.unit} value={line.actual} onChange={v => setValue(t, item.id, v)} /><span className="muted">{item.unit}</span>{item.auto && <span className="muted">from runs</span>}</div>)}
        {!line && !item.archived && <p className="muted">Not scheduled today.</p>}
        <p>Current streak <b>{st.current}</b>, best <b>{st.best}</b>, missed <b>{st.missed}</b></p>
        <div className="heat" aria-label={`${item.name}, last 12 weeks`}>{dates.map(d => {
          const l = scores.get(d)!.lines.find(x => x.item.id === item.id);
          const o = !l ? 0.06 : l.status === 'done' || l.status === 'within' || l.status === 'warn' ? 1 : l.status === 'partial' ? 0.5 : 0.16;
          return <i key={d} title={`${d}: ${l ? l.status : 'not scheduled'}`} style={{ background: l?.status === 'over' ? 'var(--bad)' : item.color, opacity: l?.status === 'over' ? 0.9 : o }} />; })}</div>
        <div className="row">
          <button className="small" onClick={() => setEdit(item)}>Edit</button>
          <button className="small" onClick={() => put(item, { archived: item.archived ? undefined : t })}>{item.archived ? 'Restore' : 'Archive'}</button>
          <Confirm label="Delete" onConfirm={() => update(x => ({ ...x, items: x.items.filter(i => i.id !== item.id) }))} />
        </div>
      </Card>;
    })}</div>
    {!list.length && <p className="empty card">Nothing here yet.</p>}
    <p className="muted">Archive keeps an item's history. Delete removes it from future days; past days keep what was recorded.</p>
    {edit && <ItemForm item={edit} onClose={() => setEdit(null)} />}
  </>;
}
