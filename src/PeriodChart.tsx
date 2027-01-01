import { useState } from 'react';
import { add, dayName, monday, monthDays, nice, range, today } from './dates';
import { average } from './score';
import { addMonth, Chart, DatePick, monthLabel, Seg, Stat, weekLabel } from './ui';

/** one point per day: the last 7 days, a chosen week or a chosen month */
export function PeriodChart({ value, format = v => String(+v.toFixed(1)), type = 'line', color, goal, max, total }: {
  value: (d: string) => number | null; format?: (v: number) => string; type?: 'bar' | 'line'; color?: string; goal?: number; max?: number; total?: boolean }) {
  const t = today();
  const [mode, setMode] = useState<'Daily' | 'Weekly' | 'Monthly'>('Daily'), [d, setD] = useState(t), [month, setMonth] = useState(t.slice(0, 7));
  const dates = mode === 'Daily' ? range(add(d, -6), d) : mode === 'Weekly' ? range(monday(d), add(monday(d), 6)) : monthDays(month);
  const points = dates.map(x => { const v = x <= t ? value(x) : null;
    return { label: mode === 'Monthly' ? String(+x.slice(8)) : dayName(x), value: v, tip: `${nice(x)}: ${v === null ? 'no record' : format(v)}` }; });
  const known = points.map(p => p.value).filter((v): v is number => v !== null), avg = average(known);
  return <>
    <Seg value={mode} options={['Daily', 'Weekly', 'Monthly'] as const} onChange={setMode} />
    {mode === 'Monthly'
      ? <div className="datepick"><button className="icon" aria-label="Previous month" onClick={() => setMonth(addMonth(month, -1))}>‹</button><label><b>{monthLabel(month)}</b></label><button className="icon" aria-label="Next month" disabled={month >= t.slice(0, 7)} onClick={() => setMonth(addMonth(month, 1))}>›</button></div>
      : <DatePick value={d} onChange={setD} step={mode === 'Weekly' ? 7 : 1} label={mode === 'Weekly' ? weekLabel(d) : `7 days to ${nice(d)}`} />}
    <Chart key={mode + d + month} points={points} type={type} format={format} color={color} goal={goal} max={max} />
    <div className="stats">{total && <Stat v={known.length ? format(known.reduce((a, b) => a + b, 0)) : '–'} l="Total" />}<Stat v={avg === null ? '–' : format(Math.round(avg * 10) / 10)} l="Average of recorded days" /><Stat v={known.length} l="Days with records" /></div>
  </>;
}
