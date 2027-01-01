import { useEffect, useState } from 'react';
import { dailyCSV, download, ics, merge, parseBackup, runsCSV, toJSON } from '../backup';
import { between, today } from '../dates';
import { DEFAULTS, getData, starterItems, update, useData } from '../store';
import type { Data, Settings } from '../types';
import { Card, Confirm, Field, Seg } from '../ui';

const set = (p: Partial<Settings>) => update(s => ({ ...s, settings: { ...s.settings, ...p } }));
export function backup() {
  download(`daily-stride-backup-${today()}.json`, toJSON(getData()));
  set({ lastBackup: today() });
}

export default function SettingsPage() {
  const data = useData(), s = data.settings;
  const [msg, setMsg] = useState(''), [pending, setPending] = useState<Data | null>(null), [usage, setUsage] = useState('');
  const [install, setInstall] = useState<any>((window as any).installEvent);
  useEffect(() => { navigator.storage?.estimate?.().then(e => setUsage(`${((e.usage ?? 0) / 1e6).toFixed(1)} MB used`)); const f = () => setInstall((window as any).installEvent); addEventListener('installready', f); return () => removeEventListener('installready', f); }, []);
  const read = async (file?: File) => {
    if (!file) return;
    try { setPending(parseBackup(await file.text())); setMsg(''); } catch (e) { setPending(null); setMsg((e as Error).message); }
  };
  const apply = (mode: 'merge' | 'replace') => { update(cur => mode === 'merge' ? merge(cur, pending!) : pending!, true); setPending(null); setMsg('Import finished.'); };
  const num = (k: 'min' | 'max' | 'success' | 'wDaily' | 'wHabit' | 'wRun', label: string) => <Field label={label}><input type="number" min="0" max="1000" value={s[k]} onChange={e => set({ [k]: +e.target.value })} /></Field>;
  return <>
    <header className="page"><div><p>Everything stays on this device</p><h1>Settings and backup</h1></div></header>
    <div className="grid two">
      <div className="stack">
        <Card title="Backup and restore">
          <p className={!s.lastBackup || between(s.lastBackup, today()) > 7 ? 'warn' : 'note'}>{s.lastBackup ? `Last backup: ${s.lastBackup}.` : 'No backup yet.'} Data lives only in this browser on this device. Your phone and laptop do not sync. To move data, export here and import there.</p>
          <div className="row"><button className="primary" onClick={backup}>Export backup (JSON)</button>
            <button onClick={() => download(`daily-sheet-${today()}.csv`, dailyCSV(data), 'text/csv')}>Daily sheet CSV</button>
            <button onClick={() => download(`runs-${today()}.csv`, runsCSV(data), 'text/csv')}>Runs CSV</button></div>
          <Field label="Restore or import a backup file" wide><input type="file" accept=".json,application/json" onChange={e => { read(e.target.files?.[0]); e.target.value = ''; }} /></Field>
          {pending && <div className="note"><p>The file holds {pending.items.length} goals and habits, {Object.keys(pending.days).length} days, {pending.runs.length} runs and {pending.goals.length} running goals.</p>
            <div className="row"><button className="primary" onClick={() => apply('merge')}>Merge with my data</button><Confirm className="" label="Replace everything" onConfirm={() => apply('replace')} /><button onClick={() => setPending(null)}>Cancel</button></div></div>}
          {msg && <p role="status" className="note">{msg}</p>}
        </Card>
        <Card title="Scoring rules">
          <div className="form">{num('min', 'Lowest score')}{num('max', 'Highest score')}{num('success', 'Successful day from')}
            {num('wDaily', 'Daily performance weight')}{num('wHabit', 'Habit score weight')}{num('wRun', 'Running score weight')}
            <Field label="Streaks judged on"><select value={s.successOn} onChange={e => set({ successOn: e.target.value as Settings['successOn'] })}><option value="daily">Daily performance</option><option value="overall">Overall score</option></select></Field></div>
          <label className="check"><input type="checkbox" checked={s.partial} onChange={e => set({ partial: e.target.checked })} /> Give partial points for partly met targets</label>
          <p className="muted">Weights and penalties are set on each habit or target. Changes apply from today; earlier days keep their own rules.</p>
        </Card>
      </div>
      <div className="stack">
        <Card title="Appearance and units">
          <p>Theme</p><Seg value={s.theme} options={['system', 'light', 'dark'] as const} onChange={theme => set({ theme })} />
          <p>Distance</p><Seg value={s.unit} options={['km', 'mi'] as const} onChange={unit => set({ unit })} />
          <label className="check"><input type="checkbox" checked={s.tiles} onChange={e => set({ tiles: e.target.checked })} /> Show online map behind routes</label>
          <p className="muted">When on, OpenStreetMap receives the map area you view, and needs internet.</p>
        </Card>
        <Card title="Reminders">
          <label className="check"><input type="checkbox" checked={s.notify} onChange={async e => {
            if (!e.target.checked) return set({ notify: false });
            const p = 'Notification' in window ? await Notification.requestPermission() : 'denied';
            set({ notify: p === 'granted' }); if (p !== 'granted') setMsg('Notifications are blocked or unsupported here.');
          }} /> Notify me at habit reminder times</label>
          <p className="muted">A web app with no server can only remind you while it is open. For reliable alarms, add the reminders to your phone calendar.</p>
          <button onClick={() => download('habit-reminders.ics', ics(data.items), 'text/calendar')} disabled={!data.items.some(i => i.reminder && !i.archived)}>Export reminders to calendar</button>
        </Card>
        <Card title="Install and storage">
          {install ? <button onClick={async () => { install.prompt(); await install.userChoice; setInstall(null); (window as any).installEvent = null; }}>Add to home screen</button>
            : <p>In Chrome, open the menu and choose Add to Home screen or Install app.</p>}
          <p className="muted">{usage}. Clearing this site's data in the browser erases everything, so keep backups.</p>
        </Card>
        <Card title="Delete data">
          <p className="muted">Export a backup first. This cannot be undone.</p>
          <Confirm className="" label="Delete all my data" onConfirm={() => { update(() => ({ items: starterItems(), days: {}, runs: [], goals: [], settings: DEFAULTS }), true); localStorage.clear(); setMsg('All data deleted.'); }} />
        </Card>
      </div>
    </div>
  </>;
}
