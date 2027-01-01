import { Check, GraduationCap, Briefcase, Crown, BookOpen, Dumbbell, Moon, Droplet, Smartphone, NotebookPen, Brain, Footprints, Sun, Apple, Pizza, Cigarette, Clock, Heart, Music, Code, ChevronLeft, ChevronRight, X, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { add, date, monday, nice, today, WD, ORDER } from './dates';

export const ICONS = ['Check', 'GraduationCap', 'Briefcase', 'Crown', 'BookOpen', 'Dumbbell', 'Moon', 'Droplet', 'Smartphone', 'NotebookPen', 'Brain', 'Footprints', 'Sun', 'Apple', 'Pizza', 'Cigarette', 'Clock', 'Heart', 'Music', 'Code'] as const;
export const COLORS = ['#6a4bff', '#2f8cff', '#0ea5e9', '#10b981', '#ef4444', '#ec4899', '#ff8a2a', '#8b5cf6', '#4f46e5', '#64748b'];
const MAP: Record<string, LucideIcon> = { Check, GraduationCap, Briefcase, Crown, BookOpen, Dumbbell, Moon, Droplet, Smartphone, NotebookPen, Brain, Footprints, Sun, Apple, Pizza, Cigarette, Clock, Heart, Music, Code };
export function Icon({ name, size = 20 }: { name: string; size?: number }) {
  const C = MAP[name] ?? Check;
  return <C size={size} aria-hidden />;
}
export const Card = ({ title, right, children, className = '' }: { title?: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) =>
  <section className={'card ' + className}>{(title || right) && <header><h2>{title}</h2>{right}</header>}{children}</section>;
export const Stat = ({ v, l }: { v: ReactNode; l: string }) => <div className="stat"><b>{v}</b><span>{l}</span></div>;
export const Seg = <T extends string>({ value, options, onChange }: { value: T; options: readonly T[]; onChange: (v: T) => void }) =>
  <div className="seg" role="group">{options.map(o => <button key={o} type="button" aria-pressed={o === value} onClick={() => onChange(o)}>{o}</button>)}</div>;
export const Bar = ({ value, color, bad }: { value: number; color?: string; bad?: boolean }) =>
  <div className="bar"><i style={{ width: `${Math.max(0, Math.min(100, value))}%`, background: bad ? 'var(--bad)' : color }} /></div>;
export const Field = ({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) =>
  <label className={wide ? 'field wide' : 'field'}><span>{label}</span>{children}</label>;
export const Days = ({ value, onChange }: { value: number[]; onChange: (v: number[]) => void }) =>
  <div className="days" role="group" aria-label="Days">{ORDER.map(d => <button key={d} type="button" aria-pressed={value.includes(d)}
    onClick={() => onChange(value.includes(d) ? value.filter(x => x !== d) : [...value, d])}>{WD[d]}</button>)}</div>;

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [onClose]);
  return <div className="overlay" onMouseDown={e => e.target === e.currentTarget && onClose()}>
    <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
      <header><h2>{title}</h2><button className="icon" onClick={onClose} aria-label="Close"><X size={18} /></button></header>{children}</div></div>;
}
export function Confirm({ label, onConfirm, className = 'small' }: { label: string; onConfirm: () => void; className?: string }) {
  const [armed, set] = useState(false);
  useEffect(() => { if (!armed) return; const t = setTimeout(() => set(false), 4000); return () => clearTimeout(t); }, [armed]);
  return <button type="button" className={className + (armed ? ' danger' : '')} onClick={() => armed ? onConfirm() : set(true)}>{armed ? `Confirm ${label.toLowerCase()}` : label}</button>;
}

/** accepts 2.5, 2:30, 2h 30m or 45m and returns hours */
export function parseHours(s: string): number | undefined {
  const t = s.trim().toLowerCase().replace(',', '.');
  if (!t) return undefined;
  let m = t.match(/^(\d+):([0-5]?\d)$/);
  if (m) return +m[1] + +m[2] / 60;
  m = t.match(/^(?:(\d+(?:\.\d+)?)\s*h)?\s*(?:(\d+(?:\.\d+)?)\s*m)?$/);
  if (m && (m[1] || m[2])) return +(m[1] ?? 0) + +(m[2] ?? 0) / 60;
  return /^\d+(\.\d+)?$/.test(t) ? +t : undefined;
}
export const amount = (v: number, unit: string) => {
  if (unit === 'hours') { const m = Math.round(v * 60); return m % 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m / 60}h`; }
  return `${+v.toFixed(2)} ${unit}`;
};

/** text input that commits on blur or Enter, for numbers and durations */
export function ValueInput({ value, unit, onChange, label }: { value: number | undefined; unit: string; onChange: (v: number | undefined) => void; label: string }) {
  const show = (v: number | undefined) => v === undefined ? '' : String(+v.toFixed(3));
  const [text, set] = useState(show(value));
  const focused = useRef(false);
  useEffect(() => { if (!focused.current) set(show(value)); }, [value]);
  const commit = () => {
    const v = unit === 'hours' ? parseHours(text) : text.trim() && isFinite(+text) && +text >= 0 ? +text : undefined;
    if (text.trim() && v === undefined) return set(show(value));
    if (v !== value) onChange(v);
    set(show(v));
  };
  return <input aria-label={label} className="value" inputMode={unit === 'hours' ? 'text' : 'decimal'} placeholder="–" value={text}
    onChange={e => set(e.target.value)} onFocus={() => (focused.current = true)} onBlur={() => { focused.current = false; commit(); }}
    onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()} />;
}

export function DatePick({ value, onChange, step = 1, label }: { value: string; onChange: (d: string) => void; step?: number; label?: string }) {
  const move = (n: number) => { const d = add(value, n * step); onChange(d > today() ? today() : d); };
  return <div className="datepick"><button className="icon" onClick={() => move(-1)} aria-label="Previous"><ChevronLeft size={18} /></button>
    <label><b>{label ?? (value === today() ? 'Today, ' + nice(value) : nice(value))}</b><input type="date" aria-label="Choose date" value={value} max={today()} onChange={e => e.target.value && onChange(e.target.value)} /></label>
    <button className="icon" onClick={() => move(1)} aria-label="Next" disabled={value >= today()}><ChevronRight size={18} /></button></div>;
}

export interface Point { label: string; value: number | null; tip: string }
/** bars or line; days without data are left as gaps, never drawn as zero */
export function Chart({ points, type = 'bar', format = v => String(+v.toFixed(1)), color = 'var(--accent)', goal, max }: {
  points: Point[]; type?: 'bar' | 'line'; format?: (v: number) => string; color?: string; goal?: number; max?: number }) {
  const [sel, setSel] = useState<number | null>(null);
  const known = points.filter(p => p.value !== null).map(p => p.value!);
  if (!known.length) return <p className="empty">No records in this period yet.</p>;
  const W = 640, H = 220, left = 52, bottom = 26, top = 12;
  const lo = max === undefined && type === 'line' ? Math.max(0, Math.min(...known, goal ?? Infinity) * 0.9) : 0;
  const hi = max ?? (Math.max(...known, goal ?? 0) * 1.08 || 1);
  const step = (W - left - 6) / points.length, x = (i: number) => left + step * (i + 0.5);
  const y = (v: number) => H - bottom - ((v - lo) / (hi - lo || 1)) * (H - bottom - top);
  const every = Math.ceil(points.length / 7);
  let path = '', pen = false;
  points.forEach((p, i) => { if (p.value === null) pen = false; else { path += `${pen ? 'L' : 'M'}${x(i)} ${y(p.value)}`; pen = true; } });
  const active = sel !== null && sel < points.length ? points[sel] : null;
  return <div className="chart"><p className="tip" aria-live="polite">{active ? active.tip : 'Tap or hover a point for details.'}</p>
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Chart">
      {[0, 0.5, 1].map(f => { const v = lo + (hi - lo) * f; return <g key={f}><line x1={left} x2={W - 4} y1={y(v)} y2={y(v)} /><text x={left - 8} y={y(v) + 4} textAnchor="end">{format(v)}</text></g>; })}
      {goal !== undefined && <line className="goal" x1={left} x2={W - 4} y1={y(goal)} y2={y(goal)} />}
      {type === 'line' && <path d={path} fill="none" stroke={color} strokeWidth="3" strokeLinejoin="round" />}
      {points.map((p, i) => <g key={i} onMouseEnter={() => setSel(i)} onClick={() => setSel(i)}>
        <rect x={left + step * i} y={0} width={step} height={H - bottom} fill="transparent"><title>{p.tip}</title></rect>
        {p.value !== null && (type === 'bar'
          ? <rect x={x(i) - Math.min(step * 0.36, 22)} y={y(p.value)} width={Math.min(step * 0.72, 44)} height={Math.max(p.value === 0 ? 2 : 0, H - bottom - y(p.value))} rx={Math.min(6, step * 0.3)} fill={color} opacity={sel === null || sel === i ? 1 : 0.55} />
          : <circle cx={x(i)} cy={y(p.value)} r={sel === i ? 6 : points.length > 20 ? 3 : 4.5} fill={color} />)}
        {i % every === 0 && <text x={x(i)} y={H - 8} textAnchor="middle">{p.label}</text>}
      </g>)}
    </svg></div>;
}
export const weekLabel = (d: string) => `${nice(monday(d))} to ${nice(add(monday(d), 6))}`;
export const monthLabel = (ym: string) => date(ym + '-01').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
export const addMonth = (ym: string, n: number) => { const d = date(ym + '-01'); d.setMonth(d.getMonth() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
