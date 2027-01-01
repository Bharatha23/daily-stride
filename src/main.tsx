import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import '@fontsource-variable/plus-jakarta-sans';
import './styles.css';
import App from './App';
import { load } from './store';

addEventListener('beforeinstallprompt', e => { e.preventDefault(); (window as any).installEvent = e; dispatchEvent(new Event('installready')); });
registerSW({ immediate: true });
load();
createRoot(document.getElementById('root')!).render(<App />);
