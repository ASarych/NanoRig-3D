// Independent uniform-grid reference for closed triangle meshes.
// No input vertex or edge IDs are used to construct output connectivity.
export type SurfaceMesh = { positions: Float32Array; indices: Uint32Array };

export function reconstructSurface(mesh: SurfaceMesh, resolution = 64): SurfaceMesh {
  const { positions: p, indices: t } = mesh;
  if (!Number.isInteger(resolution) || resolution < 4 || resolution > 128 ||
      !p.length || p.length % 3 || !t.length || t.length % 3 ||
      p.some(v => !Number.isFinite(v)) || t.some(i => i >= p.length / 3)) {
    throw new Error("Invalid mesh or resolution");
  }
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i++) {
    const a = i % 3;
    lo[a] = Math.min(lo[a], p[i]);
    hi[a] = Math.max(hi[a], p[i]);
  }
  const h = Math.max(...hi.map((v, a) => v - lo[a])) / (resolution - 2);
  if (!(h > 0)) throw new Error("Degenerate bounds");
  const n = resolution + 1, nn = n * n;
  const id = (x: number, y: number, z: number) => x + n * y + nn * z;
  // Shift sample lattice away from exact shared-edge coincidences.
  const origin = lo.map((v, a) => v - h * [0.91, 0.873, 0.827][a]);
  const rows = new Map<number, number[]>();
  for (let k = 0; k < t.length; k += 3) {
    const a = t[k] * 3, b = t[k + 1] * 3, c = t[k + 2] * 3;
    const uy = p[b+1]-p[a+1], uz = p[b+2]-p[a+2];
    const vy = p[c+1]-p[a+1], vz = p[c+2]-p[a+2];
    const det = uy*vz-uz*vy;
    if (Math.abs(det) < h*h*1e-12) continue;
    const ymin = Math.max(0, Math.ceil((Math.min(p[a+1],p[b+1],p[c+1])-origin[1])/h));
    const ymax = Math.min(n-1, Math.floor((Math.max(p[a+1],p[b+1],p[c+1])-origin[1])/h));
    const zmin = Math.max(0, Math.ceil((Math.min(p[a+2],p[b+2],p[c+2])-origin[2])/h));
    const zmax = Math.min(n-1, Math.floor((Math.max(p[a+2],p[b+2],p[c+2])-origin[2])/h));
    for (let z=zmin; z<=zmax; z++) for (let y=ymin; y<=ymax; y++) {
      const dy=origin[1]+y*h-p[a+1], dz=origin[2]+z*h-p[a+2];
      const u=(dy*vz-dz*vy)/det, v=(uy*dz-uz*dy)/det;
      if (u<0 || v<0 || u+v>1) continue;
      const x=p[a]+u*(p[b]-p[a])+v*(p[c]-p[a]);
      const key=y+n*z;
      let row=rows.get(key);
      if (!row) rows.set(key,row=[]);
      row.push(x);
    }
  }
  const inside = new Uint8Array(n*nn);
  for (const [key, row] of rows) {
    row.sort((a,b)=>a-b);
    const hits=row.filter((v,i)=>!i || v-row[i-1]>h*1e-7);
    if (hits.length%2) throw new Error("Open or ambiguous surface scan");
    let j=0;
    for(let x=0;x<n;x++){
      while(j<hits.length && hits[j]<origin[0]+x*h) j++;
      inside[x+n*key]=j%2;
    }
  }
  const cells=new Int32Array(n*nn).fill(-1);
  const vertices:number[]=[], faces:number[]=[];
  const offsets=[0,1,n,n+1,nn,nn+1,nn+n,nn+n+1];
  for(let z=0;z<n-1;z++) for(let y=0;y<n-1;y++) for(let x=0;x<n-1;x++){
    const i=id(x,y,z);
    let count=0, sx=0, sy=0, sz=0;
    for(let a=0;a<8;a++) for(const bit of [1,2,4]){
      if ((a&bit) || inside[i+offsets[a]]===inside[i+offsets[a|bit]]) continue;
      sx+=(a&1?1:0)+(bit===1?.5:0);
      sy+=(a&2?1:0)+(bit===2?.5:0);
      sz+=(a&4?1:0)+(bit===4?.5:0);
      count++;
    }
    if(!count) continue;
    cells[i]=vertices.length/3;
    vertices.push(origin[0]+h*(x+sx/count),origin[1]+h*(y+sy/count),origin[2]+h*(z+sz/count));
  }
  for(let z=0;z<n-1;z++) for(let y=0;y<n-1;y++) for(let x=0;x<n-1;x++){
    const i=id(x,y,z);
    for(const [d,u,v,ok] of [[1,n,nn,y>0&&z>0],[n,nn,1,x>0&&z>0],[nn,1,n,x>0&&y>0]] as const){
      if(!ok || inside[i]===inside[i+d]) continue;
      const a=cells[i], b=cells[i-u], c=cells[i-u-v], e=cells[i-v];
      if(Math.min(a,b,c,e)<0) throw new Error("Missing dual cell");
      if(inside[i]) faces.push(a,b,c,a,c,e);
      else faces.push(a,c,b,a,e,c);
    }
  }
  if(!faces.length) throw new Error("No resolvable surface");
  return {positions:Float32Array.from(vertices),indices:Uint32Array.from(faces)};
}
