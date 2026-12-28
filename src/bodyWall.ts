// Separate source-measured thoracic and abdominal wall muscle supports.
// These are neutral combined-layer wall solids, not a respiratory solver.
import type {AnatomyRig,Vec3} from './anatomy.ts';
import type {TissueMesh,MuscleGeometry} from './bodySoftTissue.ts';
import type {CartilageSolid} from './bodyCartilage.ts';
import {dot,cross,difference,move,vectorUnit} from './postcranial.ts';
type Side='left'|'right';
export interface WallMuscle extends TissueMesh {id:string;name:string;side:Side;boneIds:string[];source:string;nominalThicknessMm:number;volumeMl:number;}
const add=(a:Vec3,b:Vec3)=>move(a,b,1),mul=(p:Vec3,t:number)=>move([0,0,0],p,t),lerp=(a:Vec3,b:Vec3,t:number)=>move(a,difference(b,a),t);
const norm=(p:Vec3)=>Math.hypot(...p),dist=(a:Vec3,b:Vec3)=>norm(difference(a,b)),unit=(p:Vec3)=>norm(p)>1e-8?vectorUnit(p):[0,1,0] as Vec3;
const pt=(m:TissueMesh,i:number):Vec3=>[m.positions[i*3],m.positions[i*3+1],m.positions[i*3+2]];
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
function volume(m:TissueMesh){const o=pt(m,0);let v=0;for(let i=0;i<m.indices.length;i+=3)v+=dot(difference(pt(m,m.indices[i]),o),cross(difference(pt(m,m.indices[i+1]),o),difference(pt(m,m.indices[i+2]),o)));return v/6000;}
function shell(rows:{p:Vec3;n:Vec3;th:number}[][]):TissueMesh{
 const p:number[]=[],i:number[]=[],n=rows[0].length;
 for(const row of rows)for(const q of row)p.push(...move(q.p,q.n,-q.th/2),...move(q.p,q.n,q.th/2));
 const idx=(a:number,b:number,c:number)=>(a*n+b)*2+c,quad=(a:number,b:number,c:number,d:number,rev=false)=>rev?i.push(a,d,c,a,c,b):i.push(a,b,c,a,c,d);
 for(let a=0;a<rows.length-1;a++)for(let b=0;b<n-1;b++)for(const k of [0,1])quad(idx(a,b,k),idx(a+1,b,k),idx(a+1,b+1,k),idx(a,b+1,k),k===0);
 for(let a=0;a<rows.length-1;a++)for(const b of [0,n-1])quad(idx(a,b,0),idx(a+1,b,0),idx(a+1,b,1),idx(a,b,1),b!==0);
 for(let b=0;b<n-1;b++)for(const a of [0,rows.length-1])quad(idx(a,b,0),idx(a,b+1,0),idx(a,b+1,1),idx(a,b,1),a===0);
 const m={positions:new Float32Array(p),indices:new Uint32Array(i)};if(volume(m)<0)for(let j=0;j<i.length;j+=3)[m.indices[j+1],m.indices[j+2]]=[m.indices[j+2],m.indices[j+1]];return m;
}
function pathAt(path:Vec3[],t:number){
 const d=[0];for(let i=1;i<path.length;i++)d.push(d[i-1]+dist(path[i],path[i-1]));const a=t*d.at(-1)!;
 for(let i=1;i<d.length;i++)if(a<=d[i])return lerp(path[i-1],path[i],(a-d[i-1])/Math.max(1e-6,d[i]-d[i-1]));return path.at(-1)!;
}
function actualFacing(meshes:TissueMesh[],p:Vec3,dir:Vec3,tangent:Vec3){
 let best=-Infinity,q=p;
 for(const m of meshes)for(let j=0;j<m.positions.length/3;j++){const x=pt(m,j),d=difference(x,p),s=dot(d,dir);if(norm(d)>24||Math.abs(dot(d,tangent))>5.5)continue;if(s>best){best=s;q=x;}}
 return q;
}
function levelValue(level:number,values:number[]){return level<=3?values[0]:level>=9?values[2]:level<=6?values[0]+(values[1]-values[0])*(level-3)/3:values[1]+(values[2]-values[1])*(level-6)/3;}
export function buildBodyWalls(r:AnatomyRig,bones:Map<string,TissueMesh>,cart:CartilageSolid[],muscles:MuscleGeometry[]):WallMuscle[]{
 const out:WallMuscle[]=[];
 for(const side of ['left','right'] as const){
  const s=side==='left'?1:-1;
  for(let level=1;level<=11;level++){
   const a=r.ribs.find(x=>x.side===s&&x.level===level)!,b=r.ribs.find(x=>x.side===s&&x.level===level+1)!,ca=cart.find(x=>x.id===side+'.costalCartilage'+level),cb=cart.find(x=>x.id===side+'.costalCartilage'+(level+1));
   // Floating tips do not have a false anterior attachment. The
   // common bony arc is used down to their naturally free ends.
   const pa=ca&&cb?[...a.centers,...ca.centerline.slice(1)]:a.centers,pb=ca&&cb?[...b.centers,...cb.centerline.slice(1)]:b.centers;
   const ma=[bones.get(a.id)!,...(ca&&cb?[ca]:[])],mb=[bones.get(b.id)!,...(ca&&cb?[cb]:[])];
   const rows:{p:Vec3;n:Vec3;th:number}[][]=[],nom:number[]=[];
   for(let i=0;i<=30;i++){
    const t=.07+.85*i/30,aa=pathAt(pa,t),bb=pathAt(pb,t),ta=unit(difference(pathAt(pa,Math.min(1,t+.015)),pathAt(pa,Math.max(0,t-.015)))),tb=unit(difference(pathAt(pb,Math.min(1,t+.015)),pathAt(pb,Math.max(0,t-.015))));
    const d=unit(difference(bb,aa)),q0=actualFacing(ma,aa,d,ta),q1=actualFacing(mb,bb,mul(d,-1),tb),gap=dot(difference(q1,q0),d);
    if(gap<.6)continue;
    let n=unit(cross(ta,d));if(n[0]*s<0)n=mul(n,-1);
    const post=levelValue(level,[4.85,4.25,4.27]),lat=levelValue(level,[3.68,3.03,3.18]),ant=[1.97,2.17,2.65,2.79,2.31,2.52][Math.min(5,level-1)];
    const th=t<.50?post+(lat-post)*t/.50:lat+(ant-lat)*(t-.50)/.50;nom.push(th);
    rows.push(Array.from({length:5},(_,j)=>{const u=j/4;return {p:lerp(move(q0,d,.25),move(q1,d,-.25),u),n,th:Math.max(.17,th*Math.sin(Math.PI*u)**.55)};}));
   }
   if(rows.length<4)continue;
   const m=shell(rows);out.push({id:side+'.wall.intercostal'+level,name:'Combined intercostal wall '+level,side,...m,boneIds:[a.id,b.id,...(ca&&cb?[ca.id,cb.id]:[])],source:'Yoshida et al. 2019 Table 2, 12 healthy young men resting ultrasound 1–6 anterior, 3/6/9 lateral/posterior; combined wall and female transfer prior',nominalThicknessMm:nom.reduce((a,b)=>a+b,0)/nom.length,volumeMl:Math.abs(volume(m))});
  }
  // Deep abdominal muscular wall: actual iliac crest, lower rib and
  // external oblique centerline supply spatial anchors. Thickness is
  // independently measured at the lateral abdominal wall, not a new
  // arbitrary volume fit from the external superficial muscle.
  const eo=muscles.find(m=>m.side===side&&m.name==='External oblique')!,crest=r.body[side].iliacCrest,rb=r.ribs.find(x=>x.side===s&&x.level===10)!;
  const io=r.params.sexProfile==='male'?(side==='left'?8.5:8.9):(side==='left'?5.8:6.1),ta=r.params.sexProfile==='male'?(side==='left'?3.8:4.5):(side==='left'?3.3:3.5),outer=r.params.sexProfile==='male'?(side==='left'?5.4:5.7):4.8;
  for(const [name,th,depth] of [['Internal oblique',io,outer+io/2],['Transversus abdominis',ta,outer+io+ta/2]] as const){
   const rows:{p:Vec3;n:Vec3;th:number}[][]=[];
   for(let i=0;i<=22;i++){
    const t=i/22,c=pathAt(eo.centerline,t),start=lerp(pathAt(rb.centers,.64),c,.65),end=lerp(crest,c,.75),mid=lerp(start,end,t);
    // Independent sheet follows the bony rib-to-ilium span, remaining
    // deeper than the external oblique at the lateral ultrasound site.
    rows.push(Array.from({length:9},(_,j)=>{
     const f=j/8,theta=(f-.5)*1.34,n:Vec3=[s*Math.cos(theta),0,Math.sin(theta)],width=Math.max(15,Math.abs(mid[0])),p:Vec3=[s*(width-depth)*Math.cos(theta),mid[1],mid[2]+(width-depth)*Math.sin(theta)];
     const edge=Math.sin(Math.PI*f)**.45*Math.sin(Math.PI*t)**.32;return {p,n,th:Math.max(.19,th*edge)};
    }));
   }
   const m=shell(rows);out.push({id:side+'.wall.'+name.toLowerCase().replace(' ','_'),name,side,...m,boneIds:[rb.id,side+'.osCoxae'],source:'Tahan 2016 ultrasound 156 healthy, sex- and side-specific lateral thickness, rib/iliac geometry registration and sheet extent prior',nominalThicknessMm:th,volumeMl:Math.abs(volume(m))});
  }
 }
 return out;
}
