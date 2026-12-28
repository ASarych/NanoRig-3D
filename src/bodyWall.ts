// Separate source-measured thoracic and abdominal wall muscle supports.
// These are neutral combined-layer wall solids, not a respiratory solver.
import type {AnatomyRig,Vec3} from './anatomy.ts';
import type {TissueMesh} from './bodySoftTissue.ts';
import type {CartilageSolid} from './bodyCartilage.ts';
import {dot,cross,difference,move,vectorUnit} from './postcranial.ts';
type Side='left'|'right';
export interface WallMuscle extends TissueMesh {id:string;name:string;side:Side;boneIds:string[];source:string;nominalThicknessMm:number;volumeMl:number;reference?:Record<string,number|string>;}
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
export function buildBodyWalls(r:AnatomyRig,bones:Map<string,TissueMesh>,cart:CartilageSolid[]):WallMuscle[]{
 const out:WallMuscle[]=[];
 for(const side of ['left','right'] as const){
  const s=side==='left'?1:-1;
  for(let level=1;level<=11;level++){
   const a=r.ribs.find(x=>x.side===s&&x.level===level)!,b=r.ribs.find(x=>x.side===s&&x.level===level+1)!,ca=cart.find(x=>x.id===side+'.costalCartilage'+level),cb=cart.find(x=>x.id===side+'.costalCartilage'+(level+1));
   // Floating tips do not have a false anterior attachment. The
   // common bony arc is used down to their naturally free ends.
   const joined=ca&&cb&&ca.reference?.attachmentMode!=='free terminal'&&cb.reference?.attachmentMode!=='free terminal';
   const pa=joined?[...a.centers,...ca.centerline.slice(1)]:a.centers,pb=joined?[...b.centers,...cb.centerline.slice(1)]:b.centers;
   const ma=[bones.get(a.id)!,...(joined?[ca]:[])],mb=[bones.get(b.id)!,...(joined?[cb]:[])];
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
   const m=shell(rows);out.push({id:side+'.wall.intercostal'+level,name:'Combined intercostal wall '+level,side,...m,boneIds:[a.id,b.id,...(joined?[ca.id,cb.id]:[])],source:'Yoshida et al. 2019 Table 2, 12 healthy young men resting ultrasound 1–6 anterior, 3/6/9 lateral/posterior; combined wall and female transfer prior',nominalThicknessMm:nom.reduce((a,b)=>a+b,0)/nom.length,volumeMl:Math.abs(volume(m))});
  }

 }
 return out;
}

/** Neutral adult female rectus medial-gap prior. Beer et al. 150
 * nulliparous women at xiphoid / +30 / -20 mm; Woxnerud et al. 71
 * at umbilicus and 3 mm linea alba thickness. Pubic taper is a
 * geometric attachment, not another measured cohort point. */
export function rectusGapMm(y:number,navel:number,xiphoid:number,pubic:number){
 const rows=[[pubic,2],[navel-20,8],[navel,10],[navel+30,13],[xiphoid,7]].sort((a,b)=>a[0]-b[0]);
 let j=1;while(j<rows.length-1&&y>rows[j][0])j++;
 const a=rows[j-1],b=rows[j],t=clamp((y-a[0])/Math.max(.1,b[0]-a[0]),0,1);return a[1]+(b[1]-a[1])*t;
}
export function buildLineaAlba(r:AnatomyRig,left:TissueMesh,right:TissueMesh,cavity:{frontZAt:(x:number,y:number)=>number},navel:number):WallMuscle|undefined{
 if(r.params.sexProfile!=='female')return;
 const bounds=(m:TissueMesh)=>{let lo=Infinity,hi=-Infinity;for(let i=1;i<m.positions.length;i+=3){lo=Math.min(lo,m.positions[i]);hi=Math.max(hi,m.positions[i]);}return [lo,hi];};
 const [la,lb]=bounds(left),[ra,rb]=bounds(right),lo=Math.max(la,ra),hi=Math.min(lb,rb),nominal=3;
 const edge=(m:TissueMesh,y:number,sign:number)=>{
  let best:Vec3|undefined,med=Infinity,front=-Infinity,attached:Vec3|undefined,attachedMed=Infinity;
  for(let i=0;i<m.indices.length;i+=3){const p=Array.from(m.indices.slice(i,i+3),j=>pt(m,j));for(let k=0;k<3;k++){
   const a=p[k],b=p[(k+1)%3],u=a[1]-y,v=b[1]-y;if((u<0)===(v<0)||Math.abs(u-v)<1e-8)continue;
   const q=lerp(a,b,u/(u-v));front=Math.max(front,q[2]);if(q[0]*sign<med){med=q[0]*sign;best=q;}
   // Choose the actual anterior-facing medial rectus edge. Its
   // fascia should not attach at the deep cavity-facing flank.
   if(q[2]>=cavity.frontZAt(q[0],y)+nominal/2+.35&&q[0]*sign<attachedMed){attachedMed=q[0]*sign;attached=q;}
  }}return best?{p:attached??best,front,deepFallback:!attached}:undefined;
 };
 const ylist=[...Array.from({length:Math.max(3,Math.ceil((hi-lo)/5))},(_,i)=>lo+(hi-lo)*(i+.5)/Math.max(3,Math.ceil((hi-lo)/5))),navel-20,navel,navel+30].filter(y=>y>lo&&y<hi).sort((a,b)=>a-b).filter((y,i,a)=>!i||y-a[i-1]>.25),rows:{p:Vec3;n:Vec3;th:number}[][]=[],measurements:Record<string,number|string>={};let packingShift=0,unmatched=0;
 for(const y of ylist){const a=edge(left,y,1),b=edge(right,y,-1);if(!a||!b)continue;const width=a.p[0]-b.p[0];if(width<.5)continue;
  const center=(a.p[2]+b.p[2])/2,z0=cavity.frontZAt(0,y),cz=Math.max(Number.isFinite(z0)?z0+nominal/2+.5:-Infinity,center);
  if(a.deepFallback||b.deepFallback)unmatched++;
  rows.push(Array.from({length:7},(_,j)=>{const t=j/6,x=b.p[0]+width*t,z=b.p[2]+(a.p[2]-b.p[2])*t+(cz-center)*Math.sin(Math.PI*t),front=cavity.frontZAt(x,y);
   const corrected=Math.max(z,front+nominal/2+.65);
   packingShift=Math.max(packingShift,corrected-z);return {p:[x,y,corrected],n:[0,0,1],th:nominal};}));
  for(const [label,offset]of [['below',-20],['navel',0],['above',30]] as const)if(Math.abs(y-(navel+offset))<.3)measurements[label+'ActualGapMm']=width;
 }
 if(rows.length<3)return;measurements.maxCavityPackingShiftMm=packingShift;measurements.rowsWithoutAnteriorMedialEdge=unmatched;const m=shell(rows);
 return {id:'center.wall.linea_alba',name:'Linea alba (connective fascia)',side:'left',...m,boneIds:['sternum.xiphoid','left.osCoxae','right.osCoxae'],source:'Beer 2009 n150 width; Woxnerud 2023 n71 thickness/umbilical gap; attached to current bilateral rectus edge',nominalThicknessMm:nominal,volumeMl:Math.abs(volume(m)),reference:measurements};
}
