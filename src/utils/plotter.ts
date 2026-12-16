// An illustrative planar two-link mechanism, not a record of a physical experiment.
export const curves = ['Rosette', 'Lissajous', 'Orbit'] as const;
const linkA = 270;
const linkB = 234;

export function point(curve: number, fraction: number): [number, number] {
  const t = (fraction + .986) * Math.PI * 2;
  if (curve === 1) return [144 * Math.sin(3*t + .45), 128 * Math.sin(4*t)];
  if (curve === 2) return [99*Math.cos(13*t) + 93*Math.cos(11*t), 99*Math.sin(13*t) + 93*Math.sin(11*t)];
  return [120*Math.cos(15*t) + 74*Math.cos(22*t), 120*Math.sin(15*t) - 74*Math.sin(22*t)];
}

export function pose(curve: number, fraction: number) {
  const [x, y] = point(curve, fraction);
  const dx = 246 + x - 530;
  const dy = 270 + y - 360;
  const d = Math.hypot(dx, dy);
  const cosine = (linkA**2 + d**2 - linkB**2) / (2 * linkA * d);
  const a = Math.atan2(dy, dx) + Math.acos(Math.max(-1, Math.min(1, cosine)));
  const ex = 530 + linkA * Math.cos(a);
  const ey = 360 + linkA * Math.sin(a);
  const b = Math.atan2(270 + y - ey, 246 + x - ex);
  const deg = 180 / Math.PI;
  return {
    x, y, shoulder: -a * deg, elbow: (a - b) * deg,
    first: 'translate(530 360) rotate(' + a*deg + ')',
    second: 'translate(' + ex + ' ' + ey + ') rotate(' + b*deg + ')',
  };
}

// Parameter speed isn't constant. Walk *distance*, not time, for the ink mask.
export function trajectory(curve: number, count = 1800) {
  let path = 'M';
  const lengths = [0];
  let previous = point(curve, 0);
  for (let i = 0; i <= count; i++) {
    const p = point(curve, i / count);
    if (i) lengths.push(lengths[i - 1] + Math.hypot(p[0] - previous[0], p[1] - previous[1]));
    path += p[0].toFixed(1) + ',' + p[1].toFixed(1) + ' ';
    previous = p;
  }
  return { path: path + 'Z', lengths: lengths.map(value => value / lengths[count]) };
}
