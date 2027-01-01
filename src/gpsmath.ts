export type Point = [number, number, number];
export function metres(a: Point, b: Point) {
  const rad = Math.PI / 180, dLat = (b[0] - a[0]) * rad, dLon = (b[1] - a[1]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLon / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(h));
}
/** ignore poor fixes, jitter while standing still and impossible jumps */
export function accept(last: Point | undefined, p: Point, accuracy: number): number | null {
  if (accuracy > 35) return null;
  if (!last) return 0;
  const m = metres(last, p), s = (p[2] - last[2]) / 1000;
  if (m < Math.max(4, accuracy * 0.35)) return null;
  if (s <= 0 || m / s > 9) return null;
  return m;
}
