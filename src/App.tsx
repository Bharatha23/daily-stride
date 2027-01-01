import { BarChart3, CalendarDays, Dumbbell, Footprints, House, ListChecks, Menu, Settings, Target } from 'lucide-react';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { between, today } from './dates';
import { isDue, valueOf } from './score';
import { getData, useData, useStatus } from './store';
import { backup } from './pages/Settings';
import Home from './pages/Home';
import Habits from './pages/Habits';
import Daily from './pages/Daily';
import RunPage from './pages/Run';
import Goals from './pages/Goals';
import Calendar from './pages/Calendar';
import Progress from './pages/Progress';
import SettingsPage from './pages/Settings';
import { Sheet } from './ui';

const NAV = [['home', 'Home', House], ['habits', 'Habits', ListChecks], ['daily', 'Daily goals', Dumbbell], ['run', 'Running', Footprints],
  ['goals', 'Run goals', Target], ['calendar', 'Calendar', CalendarDays], ['progress', 'Progress', BarChart3], ['settings', 'Settings', Settings]] as const;
const useHash = () => useSyncExternalStore(f => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, () => location.hash);

export default function App() {
  const hash = useHash(), data = useData(), status = useStatus();
  const [, page = 'home', arg] = hash.split('/');
  const [more, setMore] = useState(false), [day, setDay] = useState(today()), [dismissed, setDismissed] = useState(false);
  useEffect(() => { setMore(false); scrollTo(0, 0); }, [hash]);
  useEffect(() => { const t = data.settings.theme; if (t === 'system') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t; }, [data.settings.theme]);
  // roll over at midnight and send reminders while open
  useEffect(() => {
    const sent = new Set<string>();
    const id = setInterval(() => {
      const t = today(), d = getData(); setDay(t);
      if (!d.settings.notify || !('Notification' in window) || Notification.permission !== 'granted') return;
      const now = new Date().toTimeString().slice(0, 5);
      for (const i of d.items) if (i.reminder === now && isDue(d, i, t) && valueOf(d, i, t) === undefined && !sent.has(t + i.id)) {
        sent.add(t + i.id);
        navigator.serviceWorker?.ready.then(r => r.showNotification('Reminder: ' + i.name)).catch(() => {});
      }
    }, 20000);
    return () => clearInterval(id);
  }, []);
  if (!status.ready) return <main><p className="empty">Opening your data…</p></main>;
  const stale = !dismissed && (data.runs.length > 0 || Object.keys(data.days).length > 2) && (!data.settings.lastBackup || between(data.settings.lastBackup, day) > 7);
  const Page = { home: <Home />, habits: <Habits />, daily: <Daily key={arg} arg={arg} />, run: <RunPage key={arg} arg={arg} />, goals: <Goals />, calendar: <Calendar />, progress: <Progress />, settings: <SettingsPage /> }[page] ?? <Home />;
  return <>
    <nav className="side" aria-label="Main">{NAV.map(([id, label, I]) => <a key={id} href={'#/' + id} aria-current={page === id ? 'page' : undefined}><I size={20} /><span>{label}</span></a>)}</nav>
    <main key={day}>
      {status.error && <p className="error card" role="alert">{status.error}</p>}
      {stale && <div className="warn backup"><span>{data.settings.lastBackup ? 'Your backup is over a week old.' : 'You have no backup yet.'}</span><button className="small" onClick={backup}>Back up now</button><button className="small" onClick={() => setDismissed(true)}>Later</button></div>}
      {Page}
    </main>
    <nav className="bottom" aria-label="Main">
      {NAV.slice(0, 4).map(([id, label, I]) => <a key={id} href={'#/' + id} aria-current={page === id ? 'page' : undefined}><I size={21} /><span>{label === 'Daily goals' ? 'Daily' : label}</span></a>)}
      <button onClick={() => setMore(true)} aria-current={NAV.slice(4).some(n => n[0] === page) ? 'page' : undefined}><Menu size={21} /><span>More</span></button>
    </nav>
    {more && <Sheet title="More" onClose={() => setMore(false)}><div className="more" onClick={() => setMore(false)}>{NAV.slice(4).map(([id, label, I]) => <a className="btn" key={id} href={'#/' + id}><I size={20} />{label}</a>)}</div></Sheet>}
  </>;
}
