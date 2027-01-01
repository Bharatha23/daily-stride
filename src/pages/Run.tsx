import { useEffect, useRef, useState } from 'react';
import { monday, nice, today } from '../dates';
import { accept, type Point } from '../gpsmath';
import { clock, duplicate, fastest, paceSec, speed, total, validateRun } from '../running';
import { uid, update, useData } from '../store';
import type { Run, RunType } from '../types';
import { Card, Confirm, Field, Seg, Sheet, Stat } from '../ui';
import { useUnits } from '../units';

const TYPES: RunType[] = ['Easy', 'Long', 'Interval', 'Tempo', 'Race', 'Recovery', 'Custom'];
const save = (r: Run) => update(s => ({ ...s, runs: [...s.runs.filter(x => x.id !== r.id), r] }));

export function RunForm({ run, onDone }: { run?: Run; onDone: () => void }) {
  const u = useUnits(), data = useData();
  const [date, setDate] = useState(run?.date ?? today()), [dist, setDist] = useState(run ? String(u.fromKm(run.km)) : '');
  const [h, setH] = useState(run ? String(Math.floor(run.sec / 3600) || '') : ''), [m, setM] = useState(run ? String(Math.floor((run.sec % 3600) / 60)) : ''), [sec, setSec] = useState(run ? String(Math.round(run.sec % 60)) : '');
  const [type, setType] = useState<RunType>(run?.type ?? 'Easy'), [effort, setEffort] = useState(String(run?.effort ?? '')), [feel, setFeel] = useState(String(run?.feel ?? 3));
  const [pain, setPain] = useState(run?.pain ?? false), [note, setNote] = useState(run?.note ?? ''), [error, setError] = useState(''), [warned, setWarned] = useState(false);
  const km = u.toKm(+dist), seconds = (+h || 0) * 3600 + (+m || 0) * 60 + (+sec || 0);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const problem = validateRun(km, seconds, date);
    if (problem) return setError(problem);
    const r: Run = { ...run, id: run?.id ?? uid(), date, km: +km.toFixed(4), sec: seconds, type, effort: effort ? +effort : undefined, feel: +feel, pain, note: note.trim(), source: run?.source ?? 'manual' };
    if (!warned && duplicate(data.runs, r)) { setWarned(true); return setError('A very similar run is already saved on that date. Press save again only if this is a different run.'); }
    save(r); onDone();
  };
  return <form className="form" onSubmit={submit}>
    <Field label="Date"><input type="date" value={date} max={today()} required onChange={e => setDate(e.target.value)} /></Field>
    <Field label={`Distance (${u.unit})`}><input type="number" step="any" min="0" inputMode="decimal" value={dist} onChange={e => setDist(e.target.value)} /></Field>
    <div className="wide time"><Field label="Hours"><input type="number" min="0" inputMode="numeric" value={h} onChange={e => setH(e.target.value)} /></Field>
      <Field label="Minutes"><input type="number" min="0" inputMode="numeric" value={m} onChange={e => setM(e.target.value)} /></Field>
      <Field label="Seconds"><input type="number" min="0" max="59" inputMode="numeric" value={sec} onChange={e => setSec(e.target.value)} /></Field></div>
    <p className="wide note">{km > 0 && seconds > 0 ? `Average pace ${u.pace(seconds / km)}, average speed ${u.speed(speed({ km, sec: seconds }))}` : 'Pace and speed are calculated as you type.'}</p>
    <Field label="Run type"><select value={type} onChange={e => setType(e.target.value as RunType)}>{TYPES.map(x => <option key={x}>{x}</option>)}</select></Field>
    <Field label="Effort 1 to 10 (optional)"><input type="number" min="1" max="10" value={effort} onChange={e => setEffort(e.target.value)} /></Field>
    <Field label="How it felt"><select value={feel} onChange={e => setFeel(e.target.value)}>{['Bad', 'Hard', 'OK', 'Good', 'Great'].map((x, i) => <option key={x} value={i + 1}>{x}</option>)}</select></Field>
    <Field label="Notes" wide><input value={note} maxLength={300} onChange={e => setNote(e.target.value)} /></Field>
    <label className="check wide"><input type="checkbox" checked={pain} onChange={e => setPain(e.target.checked)} /> I had pain or worrying symptoms</label>
    {pain && <p className="error wide">Stop or ease off training. See a qualified medical professional if it persists, worsens, or you have chest pain, fainting or unusual breathlessness.</p>}
    {error && <p className="error wide" role="alert">{error}</p>}
    <button className="primary wide">Save run</button>
  </form>;
}

export function RouteMap({ route, tiles }: { route: Point[] | [number, number, number][]; tiles: boolean }) {
  if (route.length < 2) return <p className="empty">The route appears after a few GPS points.</p>;
  // web mercator, so the optional tiles line up with the line
  const proj = (lat: number, lon: number, z: number) => [((lon + 180) / 360) * 256 * 2 ** z, ((1 - Math.log(Math.tan(lat * Math.PI / 180) + 1 / Math.cos(lat * Math.PI / 180)) / Math.PI) / 2) * 256 * 2 ** z];
  const W = 640, H = 360;
  let z = 17, pts = route.map(p => proj(p[0], p[1], z)), xs: number[], ys: number[];
  const bounds = () => { xs = pts.map(p => p[0]); ys = pts.map(p => p[1]); return [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)]; };
  let [w, hh] = bounds();
  while ((w > W - 60 || hh > H - 60) && z > 3) { z--; pts = route.map(p => proj(p[0], p[1], z)); [w, hh] = bounds(); }
  const ox = (Math.min(...xs!) + Math.max(...xs!)) / 2 - W / 2, oy = (Math.min(...ys!) + Math.max(...ys!)) / 2 - H / 2;
  const images = [];
  if (tiles) for (let x = Math.floor(ox / 256); x <= (ox + W) / 256; x++) for (let y = Math.floor(oy / 256); y <= (oy + H) / 256; y++)
    images.push(<image key={`${x}-${y}`} href={`https://tile.openstreetmap.org/${z}/${x}/${y}.png`} x={x * 256 - ox} y={y * 256 - oy} width="256" height="256" />);
  return <figure className="map"><svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Route">{images}
    <polyline points={pts.map(p => `${p[0] - ox},${p[1] - oy}`).join(' ')} />
    <circle className="start" cx={pts[0][0] - ox} cy={pts[0][1] - oy} r="8" /><circle className="end" cx={pts.at(-1)![0] - ox} cy={pts.at(-1)![1] - oy} r="8" /></svg>
    {tiles && <figcaption>Map © OpenStreetMap contributors</figcaption>}</figure>;
}

const DRAFT = 'daily-stride-gps';
interface Live { state: 'idle' | 'running' | 'paused'; route: Point[]; m: number; ms: number; since: number; gaps: number; date: string }
const idle: Live = { state: 'idle', route: [], m: 0, ms: 0, since: 0, gaps: 0, date: '' };
const draft = (): Live => { try { const d = JSON.parse(localStorage.getItem(DRAFT) ?? 'null'); return d ? { ...d, state: 'paused' } : idle; } catch { return idle; } };

function Gps() {
  const u = useUnits(), tiles = useData().settings.tiles;
  const [live, setLive] = useState<Live>(draft), [, tick] = useState(0);
  const [acc, setAcc] = useState<number | null>(null), [error, setError] = useState(''), [wake, setWake] = useState(true), [recovered] = useState(() => draft().state === 'paused');
  const last = useRef<Point | undefined>(undefined), hidden = useRef(false);
  const elapsed = live.ms + (live.state === 'running' ? Date.now() - live.since : 0);

  useEffect(() => { if (live.state === 'idle') localStorage.removeItem(DRAFT); else localStorage.setItem(DRAFT, JSON.stringify({ ...live, ms: elapsed })); }, [live]);
  useEffect(() => {
    if (live.state !== 'running') return;
    const clockId = setInterval(() => tick(n => n + 1), 500);
    const watch = navigator.geolocation.watchPosition(pos => {
      const p: Point = [pos.coords.latitude, pos.coords.longitude, Date.now()];
      setAcc(pos.coords.accuracy); setError('');
      const m = accept(last.current, p, pos.coords.accuracy);
      if (m === null) return;
      const gap = !!last.current && p[2] - last.current[2] > 30000;
      last.current = p;
      setLive(l => ({ ...l, m: l.m + m, route: [...l.route, p], gaps: l.gaps + (gap ? 1 : 0) }));
    }, e => setError(e.code === 1 ? 'Location permission is blocked. Allow location for this site in your browser settings.' : 'No GPS signal yet. Move into the open.'),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
    let lock: any;
    const keepAwake = async () => { try { lock = await (navigator as any).wakeLock.request('screen'); setWake(true); } catch { setWake(false); } };
    keepAwake();
    const vis = () => { if (document.visibilityState === 'visible') keepAwake(); else hidden.current = true; tick(n => n + 1); };
    document.addEventListener('visibilitychange', vis);
    return () => { clearInterval(clockId); navigator.geolocation.clearWatch(watch); document.removeEventListener('visibilitychange', vis); lock?.release?.().catch(() => {}); };
  }, [live.state]);

  const start = () => {
    if (!navigator.geolocation) return setError('This browser has no location support. Add the run manually.');
    last.current = undefined; hidden.current = false; setError('');
    setLive(l => ({ ...l, state: 'running', since: Date.now(), date: l.date || today() }));
  };
  const finish = () => { localStorage.removeItem(DRAFT); latest.current = idle; setLive(idle); setError(''); };
  // leaving this screen pauses the run; keep the time run so far
  const latest = useRef(live);
  latest.current = live;
  useEffect(() => () => { const l = latest.current; if (l.state === 'running') localStorage.setItem(DRAFT, JSON.stringify({ ...l, ms: l.ms + Date.now() - l.since })); }, []);
  const pause = () => setLive(l => ({ ...l, state: 'paused', ms: l.ms + Date.now() - l.since }));
  const stop = () => {
    const sec = Math.round(elapsed / 1000), km = live.m / 1000;
    if (km < 0.05 || sec < 20) return setError('Too short to save (under 50 m or 20 seconds). Keep going or discard it.');
    save({ id: uid(), date: live.date, km: +km.toFixed(4), sec, type: 'Easy', note: '', feel: 3, source: 'gps', route: live.route, gaps: live.gaps });
    finish(); location.hash = '#/run';
  };
  // pace over the last 30 seconds of movement
  const tail = live.route.filter(p => p[2] > Date.now() - 30000);
  let recent = 0; for (let i = 1; i < tail.length; i++) recent += accept(tail[i - 1], tail[i], 5) ?? 0;
  const span = tail.length > 1 ? (tail.at(-1)![2] - tail[0][2]) / 1000 : 0;
  const km = live.m / 1000;

  return <Card title="GPS run" right={<span className="chip">{acc === null ? 'GPS off' : acc <= 15 ? `GPS good (±${Math.round(acc)} m)` : acc <= 35 ? `GPS fair (±${Math.round(acc)} m)` : `GPS weak (±${Math.round(acc)} m)`}</span>}>
    <div className="live"><b data-testid="gps-dist">{u.fromKm(km).toFixed(2)}</b><span>{u.unit}</span></div>
    <div className="stats"><Stat v={clock(elapsed / 1000)} l="Duration" /><Stat v={recent > 5 && span ? u.pace(span / (recent / 1000)) : '–'} l="Live pace" /><Stat v={km > 0.02 ? u.pace(elapsed / 1000 / km) : '–'} l="Average pace" /><Stat v={km > 0.02 ? u.speed(km / (elapsed / 3600000)) : '–'} l="Average speed" /></div>
    <div className="controls">
      {live.state === 'idle' && <button className="go" onClick={start}>Start</button>}
      {live.state === 'running' && <button className="go" onClick={pause}>Pause</button>}
      {live.state === 'paused' && <button className="go" onClick={start}>Resume</button>}
      {live.state !== 'idle' && <><button className="go stop" onClick={stop}>Stop and save</button><Confirm label="Discard" onConfirm={finish} /></>}
    </div>
    {error && <p className="error" role="alert">{error}</p>}
    {recovered && live.state === 'paused' && <p className="note">An unfinished run was recovered. Resume it, save it or discard it.</p>}
    <p className="warn"><b>Keep this screen open and unlocked. Opening another screen in the app pauses the run.</b> Browsers usually stop GPS when the screen locks or you switch apps, so distance can be lost. {wake ? 'The app asks your phone to keep the screen on.' : 'This browser could not keep the screen on; raise your screen timeout.'} Background tracking has not been verified on a real Android phone.</p>
    {hidden.current && <p className="error">The app was in the background during this run. Check the distance, and correct it afterwards if needed.</p>}
    {live.state !== 'idle' && <RouteMap route={live.route} tiles={tiles} />}
  </Card>;
}

export default function RunPage({ arg }: { arg?: string }) {
  const data = useData(), u = useUnits(), t = today();
  const [tab, setTab] = useState<'History' | 'Add manually' | 'GPS run' | 'Records'>(arg === 'add' ? 'Add manually' : arg === 'gps' || localStorage.getItem(DRAFT) ? 'GPS run' : 'History');
  const [from, setFrom] = useState(''), [to, setTo] = useState(''), [q, setQ] = useState(''), [type, setType] = useState('All');
  const [edit, setEdit] = useState<Run | null>(null), [view, setView] = useState<Run | null>(null), [cmp, setCmp] = useState<string[]>([]);
  const runs = data.runs.slice().sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  const shown = runs.filter(r => (!from || r.date >= from) && (!to || r.date <= to) && (type === 'All' || r.type === type) && `${r.date} ${r.note} ${r.type}`.toLowerCase().includes(q.toLowerCase()));
  const week = runs.filter(r => r.date >= monday(t)), month = runs.filter(r => r.date.slice(0, 7) === t.slice(0, 7));
  const pair = cmp.map(id => runs.find(r => r.id === id)).filter(Boolean) as Run[];
  const longest = runs.slice().sort((a, b) => b.km - a.km)[0];

  return <>
    <header className="page"><div><p>Manual and GPS runs in one history</p><h1>Running</h1></div><a className="btn" href="#/goals">Goals and plan</a></header>
    <Seg value={tab} options={['History', 'Add manually', 'GPS run', 'Records'] as const} onChange={setTab} />
    {tab === 'Add manually' && <Card title="Add a completed run"><RunForm onDone={() => setTab('History')} /></Card>}
    {tab === 'GPS run' && <Gps />}
    {tab === 'Records' && <Card title="Personal records">
      <div className="stats"><Stat v={u.dist(total(week))} l="This week" /><Stat v={week.length} l="Runs this week" /><Stat v={u.dist(total(month))} l="This month" /><Stat v={month.length} l="Runs this month" /><Stat v={longest ? u.dist(longest.km) : '–'} l="Longest run" /></div>
      <div className="scroll"><table><thead><tr><th>Distance</th><th>Best pace</th><th>Time for distance</th><th>Date</th></tr></thead><tbody>
        {[['1 km', 1], ['3 km', 3], ['5 km', 5], ['10 km', 10], ['Half marathon', 21.0975], ['Marathon', 42.195]].map(([name, km]) => { const b = fastest(runs, km as number);
          return <tr key={name as string}><td>{name}</td><td>{b ? u.pace(paceSec(b)) : '–'}</td><td>{b ? clock(paceSec(b) * (km as number)) : '–'}</td><td>{b ? nice(b.date) : 'No run this long yet'}</td></tr>; })}
      </tbody></table></div><p className="muted">Times are worked out from the average pace of your fastest run at least that long.</p></Card>}
    {tab === 'History' && <Card title={`${shown.length} runs`}>
      <div className="form"><Field label="From"><input type="date" value={from} onChange={e => setFrom(e.target.value)} /></Field><Field label="To"><input type="date" value={to} onChange={e => setTo(e.target.value)} /></Field>
        <Field label="Type"><select value={type} onChange={e => setType(e.target.value)}>{['All', ...TYPES].map(x => <option key={x}>{x}</option>)}</select></Field><Field label="Search notes"><input type="search" value={q} onChange={e => setQ(e.target.value)} /></Field></div>
      {pair.length === 2 && <div className="scroll"><table data-testid="compare"><thead><tr><th>Compare</th><th>{nice(pair[0].date)}</th><th>{nice(pair[1].date)}</th><th>Difference</th></tr></thead><tbody>
        <tr><td>Distance</td><td>{u.dist(pair[0].km)}</td><td>{u.dist(pair[1].km)}</td><td>{u.dist(pair[1].km - pair[0].km)}</td></tr>
        <tr><td>Time</td><td>{clock(pair[0].sec)}</td><td>{clock(pair[1].sec)}</td><td>{(pair[1].sec >= pair[0].sec ? '+' : '−') + clock(Math.abs(pair[1].sec - pair[0].sec))}</td></tr>
        <tr><td>Pace</td><td>{u.pace(paceSec(pair[0]))}</td><td>{u.pace(paceSec(pair[1]))}</td><td>{paceSec(pair[1]) <= paceSec(pair[0]) ? 'Second is faster' : 'First is faster'}</td></tr></tbody></table></div>}
      <ul className="list">{shown.map(r => <li key={r.id} className="run-row">
        <input type="checkbox" aria-label={`Compare run on ${nice(r.date)}`} checked={cmp.includes(r.id)} onChange={() => setCmp(c => c.includes(r.id) ? c.filter(x => x !== r.id) : [...c.slice(-1), r.id])} />
        <span className="grow"><b>{u.dist(r.km)} in {clock(r.sec)}</b><small>{nice(r.date)} · {r.type} · {u.pace(paceSec(r))} · {u.speed(speed(r))} · {r.source === 'gps' ? 'GPS' : 'Manual'}{r.note ? ' · ' + r.note : ''}</small></span>
        <span className="row">{r.route && <button className="small" onClick={() => setView(r)}>Route</button>}<button className="small" onClick={() => setEdit(r)}>Edit</button>
          <Confirm label="Delete" onConfirm={() => update(s => ({ ...s, runs: s.runs.filter(x => x.id !== r.id) }))} /></span></li>)}</ul>
      {!shown.length && <p className="empty">{runs.length ? 'No runs match these filters.' : 'No runs yet. Add one manually or record one with GPS.'}</p>}
      <p className="muted">Tick two runs to compare them.</p>
    </Card>}
    {edit && <Sheet title="Edit run" onClose={() => setEdit(null)}><RunForm run={edit} onDone={() => setEdit(null)} /></Sheet>}
    {view && <Sheet title={`Route, ${nice(view.date)}`} onClose={() => setView(null)}><RouteMap route={view.route!} tiles={data.settings.tiles} />{!!view.gaps && <p className="warn">{view.gaps} gap(s) in GPS. Those parts are drawn as straight lines.</p>}</Sheet>}
  </>;
}
