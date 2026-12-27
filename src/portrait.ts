import type { FaceMorphs } from './sculpt';

// Signed distance from the oral fissure and the heights of both vermilion borders in face UVs.
export function lipProfile(x: number, m: FaceMorphs, out: number[]) {
  const t = Math.min(1,Math.abs(x)/(.205*(1+.34*m.lipWidth)));
  const taper = (1-t*t)**.77;
  const h = (1+.56*m.lipFullness)*taper;
  out[0] = -.415 + (.016+.042*m.mouthCurve)*t*t - .003*Math.cos(3*Math.PI*t)*taper;
  out[1] = h*(.057+.011*Math.exp(-((t-.34)**2)/.031)-.009*t);
  out[2] = h*(.075-.019*t);
  return out;
}

type Point = [number, number, number?];
const marks = {
  eyeL: [-.34, .12], eyeR: [.34, .12], nose: [0, -.14], mouthL: [-.205, -.415], mouthR: [.205, -.415],
  chin: [0, -.995], cheekL: [-1, 0], cheekR: [1, 0], jawL: [-.835, -.55], jawR: [.835, -.55],
  browL: [-.34, .29], browR: [.34, .29], bridge: [0, .1], wingL: [-.12, -.18], wingR: [.12, -.18],
  lipTop: [0, -.36], lipBottom: [0, -.48], mouth: [0, -.415],
  outerL: [-.48, .12], innerL: [-.20, .12], innerR: [.20, .12], outerR: [.48, .12],
  cheekboneL: [-.58,-.08], cheekboneR: [.58,-.08], philtrum: [0,-.28], noseBase: [0,-.218],
  jawCornerL: [-.59,-.79], jawCornerR: [.59,-.79], chinL: [-.26,-.91], chinR: [.26,-.91],
  templeL: [-.94, .34], templeR: [.94, .34], chinTip: [0, -.78],
};
type Key = keyof typeof marks | `@${number},${number}`;
export type Portrait = Partial<Record<Key, Point>>;
export const order = Object.keys(marks) as (keyof typeof marks)[];

// Extra samples use thousandths of the front unit disk, e.g. @-480,25.
function anchor(key: Key) {
  if (Object.hasOwn(marks,key)) return marks[key as keyof typeof marks];
  if (!/^@-?\d{1,3},-?\d{1,3}$/.test(key)) throw Error('Unknown point '+key);
  const [x,y] = key.slice(1).split(',').map(Number);
  if (x*x+y*y>=1000000) throw Error('Outside face '+key);
  return [x/1000,y/1000];
}

// Pixels from the top left. Remove camera roll and map pupil separation to 63 mm.
export function targets(points: Portrait) {
  if (!points || typeof points !== 'object') throw Error('Expected portrait points');
  const keys = Object.keys(points) as Key[];
  if (keys.length>64) throw Error('At most 64 portrait points');
  for (const k of keys) {
    anchor(k);
    const p = points[k as Key];
    if (!Array.isArray(p) || ![2, 3].includes(p.length) ||
        !Array.from(p).every(v => Number.isFinite(v) && Math.abs(v!) <= 1e6) || Math.abs(p[2] ?? 0) > 15)
      throw Error('Invalid point ' + k);
  }
  for (const k of order.slice(0, 6)) if (!points[k]) throw Error('Missing ' + k);
  const [x, y] = points.eyeL!;
  const dx = points.eyeR![0] - x;
  const dy = points.eyeR![1] - y;
  if (dx <= 0 || Math.abs(dy) > dx || points.mouthL![0] >= points.mouthR![0]) throw Error('Check photo L/R');
  const scale = 63 / (dx * dx + dy * dy);
  if (!Number.isFinite(scale)) throw Error('Invalid eye spacing');
  const sorted: Key[] = [...order.filter(k => points[k]), ...keys.filter(k => k.startsWith('@')).sort()];
  const result = sorted.map(k => {
    const [u, v, depth = 0] = points[k]!;
    const tx = ((u-x)*dx + (v-y)*dy)*scale - 31.5;
    const ty = 14.7 + ((u-x)*dy - (v-y)*dx)*scale;
    if (!(Math.abs(tx) < 155 && Math.abs(ty) < 195)) throw Error('Check point ' + k);
    return { k, tx, ty, depth };
  });
  if (result[2].ty <= result[3].ty || result[5].ty >= result[4].ty) throw Error('Check nose, mouth and chin');
  // Every named left landmark must lie left of its right twin, or the fit pulls the face across the midline.
  const at = new Map(result.map(r => [r.k, r.tx]));
  for (const [k, tx] of at) {
    const twin = k.endsWith('L') && !k.startsWith('@') ? at.get(k.slice(0, -1) + 'R' as Key) : undefined;
    if (twin !== undefined && tx >= twin) throw Error('Check photo L/R: ' + k.slice(0, -1));
  }
  return result;
}

// Sample the same surface for fitting, eyelids and landmarks. Unit coordinates follow the face UV map.
export function surface(pos: Float32Array, cols: number, rows: number, u: number, v: number) {
  const col = cols * (.5 + Math.asin(Math.max(-1, Math.min(1, u / Math.sqrt(1-v*v)))) / (2*Math.PI));
  const row = rows * Math.acos(v) / Math.PI;
  const i = 3 * (Math.floor(row)*(cols+1) + Math.floor(col));
  const a = col % 1;
  const b = row % 1;
  const sample = (j: number) => pos[j]*(1-a) + pos[j+3]*a;
  const axis = (j: number) => sample(i+j)*(1-b) + sample(i+j+3*(cols+1))*b;
  return [axis(0), axis(1), axis(2)];
}

// Sample the generated UV surface, including the current morphs. All fitting math uses mm.
export function fit(points: Portrait, m: FaceMorphs, pos: Float32Array, cols: number, rows: number) {
  const pins = targets(points).map(({ k, tx, ty, depth }) => {
    let [u, v] = anchor(k);
    if (k.startsWith('mouth')) u *= 1 + m.lipWidth * .34;
    if (k.startsWith('wing')) u *= 1 + m.noseWidth * .44;
    if (k === 'nose' || k.startsWith('wing')) v -= .018 * m.noseSize;
    if (k === 'lipTop' || k === 'lipBottom') v += (v + .415) * m.lipFullness * .56;
    if (k.startsWith('inner')) u = Math.sign(u)*(.176-.031*m.eyeWidth);
    if (k.startsWith('outer')) u = Math.sign(u)*(.504+.031*m.eyeWidth);
    if (k.startsWith('brow')) v += .061*m.browHeight;
    const [px,py] = surface(pos,cols,rows,u,v);
    const x = 1000*px, y = 1000*py;
    return { k, x, y, delta: [tx-x, ty-y, depth], weight: [0, 0, 0] };
  });

  // Regularized Gaussian interpolation. Nearby, inconsistent observations share the error.
  const kernel = (x: number, y: number) => Math.exp(-(x*x+y*y) / (2*23*23));
  const matrix = pins.map(p => pins.map(q => kernel(p.x-q.x, p.y-q.y)));
  for (let pass = 0; pass < 32; pass++) {
    for (const [i, p] of pins.entries()) {
      for (let d = 0; d < 3; d++) {
        let r = p.delta[d];
        for (let j = 0; j < pins.length; j++) if (j !== i) r -= matrix[i][j]*pins[j].weight[d];
        p.weight[d] = r / 1.036;
      }
    }
  }
  const out = [0, 0, 0];
  function move(x: number, y: number, z: number) {
    out.fill(0);
    for (let i = 0; i < pins.length; i++) {
      const p = pins[i];
      const f = kernel(x-p.x, y-p.y);
      for (let d = 0; d < 3; d++) out[d] += f*p.weight[d];
    }
    const t = Math.max(0, Math.min(1, 1 + z/70));
    for (let d = 0; d < 3; d++) out[d] = Math.max(-24, Math.min(24, out[d]))*t*t*(3-2*t);
    return out;
  }
  for (let i = 0; i < pos.length; i += 3) {
    move(pos[i]*1000, pos[i+1]*1000, pos[i+2]*1000);
    for (let d = 0; d < 3; d++) pos[i+d] += out[d]/1000;
  }
  const error = Object.fromEntries(pins.map(p => {
    move(p.x, p.y, 0);
    return [p.k, +Math.hypot(p.delta[0]-out[0], p.delta[1]-out[1]).toFixed(2)];
  }));
  return { move, error };
}
