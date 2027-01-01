import { useData } from './store';
import { clock, MI } from './running';
export function useUnits() {
  const unit = useData().settings.unit, f = unit === 'mi' ? MI : 1;
  return { unit, toKm: (v: number) => v * f, fromKm: (km: number) => +(km / f).toFixed(3),
    dist: (km: number) => `${+(km / f).toFixed(2)} ${unit}`, pace: (secPerKm: number) => `${clock(secPerKm * f)}/${unit}`,
    speed: (kmh: number) => `${(kmh / f).toFixed(1)} ${unit === 'mi' ? 'mph' : 'km/h'}` };
}
