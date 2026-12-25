import { buildRiggedHuman, type RigAsset } from './rig';
import type { Material } from 'three';
import { parseAnatomyOBJ, parseTarget, buildAnatomyGeometry, type MorphDelta } from './mesh';

const pairs = {
  faceWidth: 'head-scale-horiz',
  noseWidth: 'nose-width1',
  jawWidth: 'chin-width',
  lipWidth: 'mouth-scale-horiz',
  torsoWidth: 'torso-scale-horiz',
  chestMuscle: 'torso-muscle-pectoral',
} as const;
export type AnatomyParameter = keyof typeof pairs;
export type AnatomyParameters = Partial<Record<AnatomyParameter, number>>;
async function checkedFetch(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Anatomy asset unavailable: '+url);
  return response;
}
async function inflate(encoded: string): Promise<string> {
  const bytes = Uint8Array.from(atob(encoded), c=>c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).text();
}
export async function loadHumanAnatomy(base = import.meta.env.BASE_URL + 'anatomy/') {
  const [obj, manifest, rig] = await Promise.all([
    checkedFetch(base+'hm08-body.obj').then(r=>r.text()),
    checkedFetch(base+'morphs.json').then(r=>r.json()) as Promise<{assets:Record<string,{gzipBase64:string}>}>,
    checkedFetch(base+'game-rig.json').then(r=>r.json()) as Promise<RigAsset>
  ]);
  const mesh = parseAnatomyOBJ(obj, group=>group==='body');
  if (mesh.positions.length/3 !== 19158) throw new Error('Unexpected HM08 vertex count');
  const targets = new Map<string,MorphDelta[]>();
  await Promise.all(Object.values(pairs).flatMap(name=>['decr','incr'].map(async sign=>{
    const id = name+'-'+sign;
    targets.set(id,parseTarget(await inflate(manifest.assets[id].gzipBase64),mesh.positions.length/3));
  })));
  function resolve(parameters: AnatomyParameters) {
      return (Object.keys(pairs) as AnatomyParameter[]).map(key=>{
        const v = parameters[key] ?? 0;
        if (!Number.isFinite(v) || Math.abs(v)>1) throw new Error('Morph outside [-1,1]: '+key);
        return {delta:targets.get(pairs[key]+'-'+(v<0?'decr':'incr'))!,weight:Math.abs(v)};
      });
  }
  return {
    mesh,
    rigged(parameters: AnatomyParameters, material: Material) { return buildRiggedHuman(mesh,rig,resolve(parameters),material); },
    geometry(parameters: AnatomyParameters = {}) {
      const g = buildAnatomyGeometry(mesh,resolve(parameters));
      // HM08 coordinates are in decimeters; Three.js studio uses meters.
      g.scale(0.1,0.1,0.1);
      g.computeBoundingBox();
      g.computeBoundingSphere();
      return g;
    }
  };
}
