// Independent CPU witness for the exported GLB skin. No renderer/dependencies needed.
// Reproduction (Node 24+; use new output paths):
//   node tools/bench-equipment.mjs --extract ARCHIVE_DIR CONTROLS_DIR
//   node tools/bench-equipment.mjs --bind CONTROLS_DIR NEW_DIR
//   node tools/bench-equipment.mjs ARCHIVE_DIR NEW_DIR [WITNESS_DIR]
// Baseline <name>-armor.glb, candidate <name>.glb plus <name>.json with parts and labels.
// Add --visual for contact sheets or --holdout for the other six clips at offset phases.
import fs from 'node:fs';
import path from 'node:path';
import {deflateSync} from 'node:zlib';
import {createHash} from 'node:crypto';
const names=['viconia','yoshimo','keldorn','korgan','mazzy'];
const [baseDir,newDir,outDir,...flags]=process.argv.slice(2);
const visual=flags.includes('--visual'),holdout=flags.includes('--holdout');

function extractControls(source,destination){
  fs.mkdirSync(destination,{recursive:true});
  for(const name of names){
    const input=fs.readFileSync(path.join(source,name+'-armor.glb')), oldHeader=input.readUInt32LE(12);
    const j=JSON.parse(input.subarray(20,20+oldHeader)), p=j.meshes[0].primitives[0];
    const staticAttrs=['POSITION','NORMAL','COLOR_0'];
    if(j.meshes.length!==1||j.meshes[0].primitives.length!==1||
      !staticAttrs.every((key,i)=>p.attributes[key]===i)||p.indices!==3||!j.skins||!j.animations||
      j.accessors.slice(0,4).some((a,i)=>a.bufferView!==i)||
      j.bufferViews.slice(0,4).some(v=>v.buffer!==0))throw Error('Unexpected archived GLB layout: '+name);
    const end=(Math.max(...j.bufferViews.slice(0,4).map(v=>(v.byteOffset||0)+v.byteLength))+3)&~3;
    if(j.bufferViews[4].byteOffset!==end)throw Error('Static binary is not an isolated prefix: '+name);
    j.accessors.length=4;j.bufferViews.length=4;j.buffers[0].byteLength=end;
    delete j.skins;delete j.animations;delete j.nodes[0].skin;
    j.nodes.length=1;j.scenes[j.scene??0].nodes=[0];
    delete p.attributes.JOINTS_0;delete p.attributes.WEIGHTS_0;
    if(j.meshes[0].extras?.equipment)delete j.meshes[0].extras.equipment;
    const text=Buffer.from(JSON.stringify(j)), n=(text.length+3)&~3;
    const out=Buffer.alloc(28+n+end);
    input.copy(out,0,0,20);out.writeUInt32LE(out.length,8);out.writeUInt32LE(n,12);
    out.fill(32,20,20+n);text.copy(out,20);out.writeUInt32LE(end,20+n);out.writeUInt32LE(0x004e4942,24+n);
    const staticBytes=input.subarray(28+oldHeader,28+oldHeader+end);
    staticBytes.copy(out,28+n);
    if(!staticBytes.equals(out.subarray(28+n)))throw Error('Static attributes changed: '+name);
    const file=path.join(destination,name+'.glb');
    if(fs.existsSync(file)){if(!out.equals(fs.readFileSync(file)))throw Error('Refusing to overwrite mismatched control '+file)}
    else fs.writeFileSync(file,out,{flag:'wx'});
    console.log(name,j.accessors[0].count,j.accessors[3].count/3,out.length);
  }
}
if(baseDir==='--extract'){if(!newDir||!outDir)throw Error('Usage: --extract ARCHIVE_DIR STATIC_DIR');extractControls(newDir,outDir);process.exit(0)}


async function bindControls(source,destination){
  // Preflight the entire batch before binding/writing any mesh; exclusive output files.
  for(const name of names){
    if(!fs.statSync(path.join(source,name+'.glb')).isFile())throw Error('Missing control '+name);
    for(const ext of ['.glb','.json']){
      const file=path.join(destination,name+ext);
      if(fs.existsSync(file))throw Error('Refusing to overwrite '+file);
    }
  }
  const {bindBody,rigGLB,library}=await import('../src/rig.mjs');
  const {cleanMesh}=await import('../src/mesh.ts');
  fs.mkdirSync(destination,{recursive:true});
  for(const [i,name] of names.entries()){
    const m=cleanMesh(Uint8Array.from(fs.readFileSync(path.join(source,name+'.glb'))).buffer);m.apply({});
    const start=performance.now(),r=bindBody(m)(),{parts,labels}=r.equipment,profile=['female','male','male','dwarf','female'][i];
    fs.writeFileSync(path.join(destination,name+'.glb'),new Uint8Array(rigGLB(m,r,library(r,profile))),{flag:'wx'});
    fs.writeFileSync(path.join(destination,name+'.json'),JSON.stringify({parts,labels:[...labels]}),{flag:'wx'});
    console.log(name,Math.round(performance.now()-start),parts.length,labels.filter(x=>x).length);
  }
}
if(baseDir==='--bind'){if(!newDir||!outDir)throw Error('Usage: --bind CONTROLS_DIR NEW_DIR');await bindControls(newDir,outDir);process.exit(0)}

if(outDir)fs.mkdirSync(outDir,{recursive:true});
if(!baseDir||!newDir) throw Error('Usage: BASELINE_DIR CANDIDATE_DIR [WITNESS_DIR]');
const readGLB=(filename)=>{
  const b=fs.readFileSync(filename), n=b.readUInt32LE(12), start=n+28;
  const json=JSON.parse(b.subarray(20,20+n)), mesh=json.meshes[0].primitives[0], skin=json.skins[0];
  if(skin.joints.length!==19||json.animations.length!==9) throw Error('Unexpected humanoid or animation set: '+filename);
  const access=id=>{
    const a=json.accessors[id], v=json.bufferViews[a.bufferView];
    const kind={5121:Uint8Array,5123:Uint16Array,5126:Float32Array}[a.componentType];
    const dim={SCALAR:1,VEC3:3,VEC4:4,MAT4:16}[a.type];
    const off=start+(v.byteOffset||0)+(a.byteOffset||0);
    return new kind(b.buffer,b.byteOffset+off,a.count*dim);
  };
  const attrs=mesh.attributes, P=access(attrs.POSITION), N=access(attrs.NORMAL), ix=access(mesh.indices), J=access(attrs.JOINTS_0), W=access(attrs.WEIGHTS_0), C=access(attrs.COLOR_0);
  const local=skin.joints.map(i=>json.nodes[i].translation), names=skin.joints.map(i=>json.nodes[i].name), inverse=access(skin.inverseBindMatrices), parents=skin.joints.map(i=>skin.joints.findIndex(j=>json.nodes[j].children?.includes(i))), rest=[];
  for(let i=0;i<local.length;i++) rest[i]=local[i].map((x,k)=>x+(i?rest[parents[i]][k]:0));
  const clips=json.animations.map(a=>({name:a.name,tracks:a.channels.map(ch=>{
    const s=a.samplers[ch.sampler]; return {joint:skin.joints.indexOf(ch.target.node),type:ch.target.path,interpolation:s.interpolation,times:access(s.input),values:access(s.output)};
  })}));
  return { P, N, ix, J, W, C, local, names, inverse, parents, rest, clips, bytes:b.length, sha256:createHash('sha256').update(b).digest('hex') };
};
const mul=([x,y,z,w],[a,b,c,d])=>[w*a+x*d+y*c-z*b,w*b+y*d+z*a-x*c,w*c+z*d+x*b-y*a,w*d-x*a-y*b-z*c];
const rot=(v,q)=>mul(mul(q,[...v,0]),[-q[0],-q[1],-q[2],q[3]]).slice(0,3);
function sample(tr,t){
  const {times,values,type}=tr, dim=type==='rotation'?4:3;
  let i=0; while(i+1<times.length-1&&times[i+1]<t)i++;
  const k=(t-times[i])/(times[i+1]-times[i]);
  const a=Array.from(values.subarray(i*dim,(i+1)*dim)), b=Array.from(values.subarray((i+1)*dim,(i+2)*dim));
  if(dim===3)return a.map((x,j)=>x+(b[j]-x)*k);
  let d=a.reduce((s,x,j)=>s+x*b[j],0);
  if(d<0){d=-d;for(let j=0;j<4;j++)b[j]=-b[j]}
  const theta=Math.acos(Math.min(1,d)), sin=Math.sin(theta);
  const q=a.map((x,j)=>sin>1e-4?(x*Math.sin((1-k)*theta)+b[j]*Math.sin(k*theta))/sin:x+(b[j]-x)*k);
  const len=Math.hypot(...q);return q.map(x=>x/len);
}
function pose(m,clip,f){
  const {P,J,W,parents,rest,local}=m, q=[], world=[], T=local.map(t=>t.slice()), rotations=local.map(()=>[0,0,0,1]);
  const t=clip.tracks[0].times.at(-1)*f;
  for(const tr of clip.tracks)(tr.type==='rotation'?rotations:T)[tr.joint]=sample(tr,t);
  const affine=[];
  for(let i=0;i<rest.length;i++){
    const p=parents[i];
    q[i]=p<0?rotations[i]:mul(q[p],rotations[i]);
    world[i]=p<0?T[i]:rot(T[i],q[p]).map((x,k)=>x+world[p][k]);
    const axes=[[1,0,0],[0,1,0],[0,0,1]].map(v=>rot(v,q[i])), shift=rot(rest[i],q[i]).map((v,k)=>world[i][k]-v);
    affine[i]=[...axes.flat(),...shift];
  }
  const Q=new Float64Array(P.length);
  for(let i=0;i<P.length/3;i++){
    const [x,y,z]=P.subarray(3*i,3*i+3);
    for(let a=0;a<4;a++){
      const w=W[4*i+a];if(!w)continue;
      const m=affine[J[4*i+a]];
      for(let k=0;k<3;k++)Q[i*3+k]+=w*(m[k]*x+m[k+3]*y+m[k+6]*z+m[k+9]);
    }
  }
  return Q;
}
const len=(P,u,v)=>Math.hypot(P[u*3]-P[v*3],P[u*3+1]-P[v*3+1],P[u*3+2]-P[v*3+2]);
function compareEdges(m,assignment){
  const P=m.P, ix=m.ix, n=P.length/3, seen=new Set(), edges=[];
  for(let i=0;i<ix.length;i++){
    const u=ix[i],v=ix[i%3===2?i-2:i+1], dist=len(P,u,v), key=Math.min(u,v)*n+Math.max(u,v);
    if(dist>.002&&!seen.has(key)){seen.add(key);edges.push({u,v,dist,max:0,min:Infinity,patch:assignment?.[u]===assignment?.[v]?assignment?.[u]:undefined})}
  }
  return edges;
}
function stats(es){
  if(!es.length)return {edges:0};
  const sorted=es.map(e=>e.max).sort((a,b)=>b-a), round=x=>+x.toFixed(4);
  return {edges:es.length,over50:es.filter(e=>e.max>1.5).length,under50:es.filter(e=>e.min<.5).length,
    peak:round(sorted[0]),p99:round(sorted[Math.floor(es.length*.01)]),
    meanAbsExtreme:round(es.reduce((s,e)=>s+Math.max(Math.abs(e.max-1),Math.abs(e.min-1)),0)/es.length)};
}

function chooseLandmarks(m,labels,parts){
  // Distinct geometric vertices, independent of split shade seams. No triangle-edge pairs.
  const {P,ix}=m,n=P.length/3,unique=new Map(),canonical=new Uint32Array(n), groups=parts.map(()=>[]);
  for(let i=0;i<n;i++){
    const xyz=P.subarray(3*i,3*i+3).join(',');
    if(!unique.has(xyz)){unique.set(xyz,i);if(labels[i])groups[labels[i]-1].push(i)}
    canonical[i]=unique.get(xyz);
    if(labels[i]!==labels[canonical[i]])throw Error('Inconsistent welded patch label');
  }
  const key=(u,v)=>Math.min(u,v)*n+Math.max(u,v),near=new Set();
  for(let i=0;i<ix.length;i++)near.add(key(canonical[ix[i]],canonical[ix[i%3===2?i-2:i+1]]));
  return groups.flatMap((members,patch)=>{
    if(members.length<2)return [];
    // Eight farthest-point landmarks at most; greedily select four long, nonadjacent pairs.
    let first=members[0];for(const v of members)if(len(P,members[0],v)>len(P,members[0],first))first=v;
    const picks=[first],closest=new Float64Array(members.length).fill(Infinity);
    while(picks.length<8){
      let far=0;
      for(let i=0;i<members.length;i++){
        closest[i]=Math.min(closest[i],len(P,members[i],picks.at(-1)));
        if(closest[i]>closest[far])far=i;
      }
      if(closest[far]<1e-6)break;picks.push(members[far]);
    }
    const pool=[];
    for(let i=0;i<picks.length;i++)for(let j=i+1;j<picks.length;j++){
      const u=picks[i],v=picks[j],dist=len(P,u,v);
      if(dist>=.02&&!near.has(key(u,v)))pool.push({u,v,dist,patch:patch+1});
    }
    const floor=Math.max(.02,.4*Math.max(0,...pool.map(p=>p.dist))),use=new Map(), chosen=[];
    const remaining=pool.filter(p=>p.dist>=floor);
    while(remaining.length&&chosen.length<4){
      const cost=p=>(use.get(p.u)||0)+(use.get(p.v)||0);
      remaining.sort((a,b)=>cost(a)-cost(b)||b.dist-a.dist||a.u-b.u||a.v-b.v);
      const p=remaining.shift();chosen.push(p);
      for(const v of [p.u,p.v])use.set(v,(use.get(v)||0)+1);
    }
    return chosen;
  });
}
function wideStats(pairs){
  if(!pairs.length)return {pairs:0};
  const ds=pairs.map(p=>Math.max(Math.abs(p.max-1),Math.abs(p.min-1))).sort((a,b)=>b-a),round=x=>+x.toFixed(5);
  return {pairs:pairs.length,minRestDistance:round(Math.min(...pairs.map(p=>p.dist))),
    maxWorstDeviation:round(ds[0]),p95WorstDeviation:round(ds[Math.floor(ds.length*.05)]),
    meanWorstDeviation:round(ds.reduce((s,x)=>s+x,0)/ds.length),
    over10:ds.filter(x=>x>.1).length,over25:ds.filter(x=>x>.25).length};
}
const originalPoses=[2,5,8].flatMap(id=>Array.from({length:12},(_,t)=>[id,t/12]));
// Remaining six clips, interleaved times distinct from the original twelve phase samples.
const holdoutPoses=[0,1,3,4,6,7].flatMap(id=>Array.from({length:6},(_,t)=>[id,(t+.5)/6+.013]));

function measure(m,assignment,parts,landmarks,poses=originalPoses){
  const edges=compareEdges(m,assignment),pairs=landmarks.map(p=>({...p,max:0,min:Infinity}));
  for(const [id,t] of poses){
    const Q=pose(m,m.clips[id],t);
    for(const set of [edges,pairs])for(const e of set){const r=len(Q,e.u,e.v)/e.dist;e.max=Math.max(e.max,r);e.min=Math.min(e.min,r)}
  }
  const groups={poseCount:poses.length,all:stats(edges),widePairs:wideStats(pairs)};
  groups.widePairsByPatch=Object.fromEntries(parts.map((p,i)=>[p.id,wideStats(pairs.filter(x=>x.patch===i+1))]));
  groups.widePairCoverage={parts:parts.length,partsWithPairs:parts.filter((_,i)=>pairs.some(x=>x.patch===i+1)).length,partsWithFour:parts.filter((_,i)=>pairs.filter(x=>x.patch===i+1).length===4).length};
  if(assignment){
    const patches=new Map();
    for(const e of edges)if(e.patch!=null&&e.patch>0){
      if(!patches.has(e.patch))patches.set(e.patch,[]);patches.get(e.patch).push(e);
    }
    groups.patches=Object.fromEntries([...patches].map(([id,es])=>[id,stats(es)]));
    groups.partInterior=stats([...patches.values()].flat());
    groups.unknownInterior=stats(edges.filter(e=>e.patch===0));
    if(parts){const kinds=new Map();for(const [id,es] of patches){const kind=parts[id-1]?.kind;if(!kind)continue;if(!kinds.has(kind))kinds.set(kind,[]);for(const e of es)kinds.get(kind).push(e)}groups.kinds=Object.fromEntries([...kinds].map(([kind,es])=>[kind,stats(es)]))}
    groups.boundary=stats(edges.filter(e=>assignment[e.u]!==assignment[e.v]));
  }
  return groups;
}
const equalArray=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);

// Software-rasterized contact sheets. 2 rows = baseline/candidate, columns = rest, walk, swagger, sprint.
// Candidate rest panel overlays the inferred regions using repeatable part colors.
function contactSheet(before,after,labels,file){
  const S=280, width=4*S,height=2*S, pix=new Uint8Array(width*height*3);
  const paint=(m,P,row,col,mask=false)=>{
    const depth=new Float64Array(S*S).fill(-Infinity), screen=new Float64Array(P.length);
    const yaw=35*Math.PI/180, pitch=.10,c=Math.cos(yaw),s=Math.sin(yaw),cy=Math.cos(pitch),sy=Math.sin(pitch),scale=S*.88;
    for(let i=0;i<P.length;i+=3){
      const x=P[i],y=P[i+1]-.5,z=P[i+2],xx=x*c-z*s,zz=x*s+z*c;
      screen[i]=S/2+xx*scale;screen[i+1]=S/2-(y*cy-zz*sy)*scale;screen[i+2]=y*sy+zz*cy;
    }
    for(let y=0;y<S;y++)for(let x=0;x<S;x++){
      const k=((y+row*S)*width+x+col*S)*3,shade=25+(S-y)*.04;
      pix.set([shade,shade+5,shade+10],k);
    }
    const rgb=(v,k)=>{
      const lin=m.C[4*v+k]/65535;
      return 255*Math.pow(lin,1/2.2);
    };
    const palette=id=>[0,1,2].map(k=>128+106*Math.sin(id*2.39996323+k*2.0943951));
    for(let t=0;t<m.ix.length;t+=3){
      const [a,b,c]=m.ix.subarray(t,t+3),[xa,ya,za]=screen.subarray(a*3,a*3+3),[xb,yb,zb]=screen.subarray(b*3,b*3+3),[xc,yc,zc]=screen.subarray(c*3,c*3+3);
      const dx1=xb-xa,dy1=yb-ya,dz1=(zb-za)*scale,dx2=xc-xa,dy2=yc-ya,dz2=(zc-za)*scale;
      const area=dx1*dy2-dy1*dx2;if(Math.abs(area)<1e-5)continue;
      const nx=dy1*dz2-dz1*dy2,ny=dz1*dx2-dx1*dz2,nz=area;
      const light=.5+.5*Math.abs((-.4*nx-.5*ny+.76*nz)/Math.hypot(nx,ny,nz));
      const color=Array.from({length:3},(_,k)=>[a,b,c].map(v=>{
        const base=rgb(v,k),id=mask?labels?.[v]:0;
        return id>0?base*.28+palette(id)[k]*.72:base;
      }));
      const minX=Math.max(0,Math.floor(Math.min(xa,xb,xc))),maxX=Math.min(S-1,Math.ceil(Math.max(xa,xb,xc)));
      const minY=Math.max(0,Math.floor(Math.min(ya,yb,yc))),maxY=Math.min(S-1,Math.ceil(Math.max(ya,yb,yc)));
      for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++){
        const u=((x+.5-xa)*dy2-(y+.5-ya)*dx2)/area, v=(dx1*(y+.5-ya)-dy1*(x+.5-xa))/area,w=1-u-v;
        if(Math.min(u,v,w)<0)continue;
        const z=w*za+u*zb+v*zc, j=y*S+x;
        if(z<=depth[j])continue;
        depth[j]=z;const p=((row*S+y)*width+col*S+x)*3;
        for(let k=0;k<3;k++)pix[p+k]=Math.min(255,(w*color[k][0]+u*color[k][1]+v*color[k][2])*light);
      }
    }
  };
  for(const [row,m] of [before,after].entries()){
    paint(m,m.P,row,0,row===1);
    for(const [col,id] of [2,5,8].entries())paint(m,pose(m,m.clips[id],.25),row,col+1);
  }
  // PNG, unfiltered RGB scanlines, stdlib compression; independent of GPU and browsers.
  const raw=Buffer.alloc((width*3+1)*height);
  for(let i=0;i<height;i++)Buffer.from(pix.buffer,i*width*3,width*3).copy(raw,i*(width*3+1)+1);
  const crc=b=>{let n=-1;for(const x of b){n^=x;for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0)}return (n^-1)>>>0};
  const chunk=(id,b)=>{const type=Buffer.from(id),buf=Buffer.alloc(b.length+12);buf.writeUInt32BE(b.length);type.copy(buf,4);b.copy(buf,8);buf.writeUInt32BE(crc(buf.subarray(4,-4)),buf.length-4);return buf};
  const h=Buffer.alloc(13);h.writeUInt32BE(width);h.writeUInt32BE(height,4);h[8]=8;h[9]=2;
  fs.writeFileSync(file,Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',h),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]));
}

const reports=[];
for(const name of names){
  const before=readGLB(path.join(baseDir,name+'-armor.glb')), after=readGLB(path.join(newDir,name+'.glb'));
  if(!equalArray(before.P,after.P)||!equalArray(before.N,after.N)||!equalArray(before.ix,after.ix)||!equalArray(before.C,after.C))throw Error('Rest geometry changed: '+name);
  const patchFile=path.join(newDir,name+'.json');
  const patch=JSON.parse(fs.readFileSync(patchFile)),assignment=patch.labels;
  if(!Array.isArray(patch.parts)||!Array.isArray(assignment)||assignment.length!==before.P.length/3||
    assignment.some(x=>!Number.isInteger(x)||x<0||x>patch.parts.length)||new Set(patch.parts.map(p=>p.id)).size!==patch.parts.length)throw Error('Invalid equipment labels/parts: '+patchFile);
  if(patch.parts.some((p,i)=>!assignment.includes(i+1)))throw Error('Empty equipment part: '+patchFile);
  const landmarks=chooseLandmarks(before,assignment,patch.parts);
  const sameMotion=JSON.stringify(before.local)===JSON.stringify(after.local)&&equalArray(before.parents,after.parents)&&equalArray(before.names,after.names)&&equalArray(before.inverse,after.inverse)&&before.clips.every((a,i)=>a.name===after.clips[i].name&&a.tracks.length===after.clips[i].tracks.length&&a.tracks.every((ta,j)=>{const tb=after.clips[i].tracks[j];return ta.joint===tb.joint&&ta.type===tb.type&&ta.interpolation===tb.interpolation&&equalArray(ta.times,tb.times)&&equalArray(ta.values,tb.values)}));
  if(!sameMotion)throw Error('Joint or animation data changed: '+name);
  const row={name,bytes:[before.bytes,after.bytes],sha256:[before.sha256,after.sha256],sameMotion,before:measure(before,assignment,patch.parts,landmarks),after:measure(after,assignment,patch.parts,landmarks)};
  row.patchInfo=patch.parts;row.landmarks=landmarks;
  if(holdout)row.holdout={before:measure(before,assignment,patch.parts,landmarks,holdoutPoses),after:measure(after,assignment,patch.parts,landmarks,holdoutPoses)};
  if(outDir&&visual)contactSheet(before,after,assignment,path.join(outDir,name+'-contact.png'));
  reports.push(row); console.log(name,JSON.stringify({before:row.before.all,after:row.after.all,bytes:row.bytes,sameMotion:row.sameMotion,widePairsBefore:row.before.widePairs,widePairsAfter:row.after.widePairs}));
}
if(outDir){fs.mkdirSync(outDir,{recursive:true});fs.writeFileSync(path.join(outDir,'strain.json'),JSON.stringify(reports,null,2))}
