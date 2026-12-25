import * as THREE from 'three';

export interface AnatomyMesh {
  positions: Float32Array;
  uv: Float32Array;
  sourceIds: Uint32Array;
  indices: Uint32Array;
}
export interface MorphDelta { index: number; x: number; y: number; z: number }
function number(s: string): number {
  const n = Number(s);
  if (!s || !Number.isFinite(n)) throw new Error('Invalid numeric field: ' + s);
  return n;
}
function objIndex(s: string, count: number): number {
  const n = number(s);
  const i = n < 0 ? count + n : n - 1;
  if (!Number.isInteger(n) || n === 0 || i < 0 || i >= count) throw new Error('Invalid OBJ index: ' + s);
  return i;
}
// Source positions remain in original order. Render vertices may split at UV seams.
export function parseAnatomyOBJ(text: string, includeGroup: (group: string) => boolean = () => true): AnatomyMesh {
  const positions: number[] = [], tex: number[] = [], uv: number[] = [], sourceIds: number[] = [], indices: number[] = [];
  const lookup = new Map<string, number>();
  let group = '';
  for (const raw of text.split(/\r?\n/)) {
    const [kind, ...fields] = raw.split('#')[0].trim().split(/\s+/);
    if (kind === 'v') positions.push(...[0,1,2].map(i => number(fields[i])));
    else if (kind === 'vt') tex.push(number(fields[0]), number(fields[1]));
    else if (kind === 'g') group = fields.join(' ');
    else if (kind === 'f' && includeGroup(group)) {
      if (fields.length < 3) throw new Error('Invalid face');
      const face = fields.map(field => {
        const [v,t] = field.split('/');
        const source = objIndex(v, positions.length / 3);
        const ti = t ? objIndex(t, tex.length / 2) : -1;
        const key = source + '/' + ti;
        let id = lookup.get(key);
        if (id === undefined) {
          id = sourceIds.length;
          lookup.set(key,id);
          sourceIds.push(source);
          uv.push(ti < 0 ? 0 : tex[2*ti], ti < 0 ? 0 : tex[2*ti+1]);
        }
        return id;
      });
      for (let i=1;i+1<face.length;i++) indices.push(face[0],face[i],face[i+1]);
    }
  }
  if (!positions.length || !indices.length) throw new Error('Empty anatomy mesh');
  return {positions:new Float32Array(positions),uv:new Float32Array(uv),sourceIds:new Uint32Array(sourceIds),indices:new Uint32Array(indices)};
}
export function parseTarget(text: string, vertexCount: number): MorphDelta[] {
  const result: MorphDelta[] = [];
  const seen = new Set<number>();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.split('#')[0].trim();
    if (!line) continue;
    const f = line.split(/\s+/);
    if (f.length !== 4) throw new Error('Invalid target row');
    const [index,x,y,z] = f.map(number);
    if (!Number.isInteger(index) || index < 0 || index >= vertexCount || seen.has(index)) throw new Error('Invalid target vertex: '+index);
    seen.add(index);
    result.push({index,x,y,z});
  }
  return result;
}
export function buildAnatomyGeometry(mesh: AnatomyMesh, morphs: readonly {delta: readonly MorphDelta[]; weight:number}[] = []): THREE.BufferGeometry {
  const source = mesh.positions.slice();
  for (const {delta,weight} of morphs) {
    if (!Number.isFinite(weight)) throw new Error('Invalid morph weight');
    for (const {index,x,y,z} of delta) {
      if (!Number.isInteger(index) || index < 0 || index*3+2 >= source.length || ![x,y,z].every(Number.isFinite)) throw new Error('Invalid morph delta');
      source[index*3]+=x*weight; source[index*3+1]+=y*weight; source[index*3+2]+=z*weight;
    }
  }
  const pos = new Float32Array(mesh.sourceIds.length*3);
  mesh.sourceIds.forEach((id,i)=>pos.set(source.subarray(id*3,id*3+3),i*3));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(pos,3));
  g.setAttribute('uv',new THREE.BufferAttribute(mesh.uv.slice(),2));
  g.setIndex(new THREE.BufferAttribute(mesh.indices.slice(),1));
  g.computeVertexNormals();
  // Merge normals across UV seams using the original source vertex ID.
  const normals = g.getAttribute('normal');
  const sums = new Float32Array(source.length);
  mesh.sourceIds.forEach((id,i)=>{for(let k=0;k<3;k++) sums[id*3+k]+=normals.array[i*3+k];});
  mesh.sourceIds.forEach((id,i)=>{const x=sums[id*3],y=sums[id*3+1],z=sums[id*3+2],l=Math.hypot(x,y,z)||1; normals.setXYZ(i,x/l,y/l,z/l);});
  normals.needsUpdate=true;
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}
