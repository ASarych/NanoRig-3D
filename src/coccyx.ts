// Four source-conditioned coccygeal segments, with common fused distal variant.
import type {SexProfile,Vec3} from './anatomy.ts';
import type {PelvisAnchors} from './pelvis.ts';
type Field=(x:number,y:number,z:number)=>number;
const add=(a:Vec3,b:Vec3):Vec3=>a.map((v,i)=>v+b[i]) as Vec3;
const sub=(a:Vec3,b:Vec3):Vec3=>a.map((v,i)=>v-b[i]) as Vec3;
const scale=(a:Vec3,k:number):Vec3=>a.map(v=>v*k) as Vec3;
const dot=(a:Vec3,b:Vec3)=>a.reduce((s,v,i)=>s+v*b[i],0);
const mag=(a:Vec3)=>Math.hypot(...a);
const unit=(a:Vec3)=>scale(a,1/mag(a));
const mid=(a:Vec3,b:Vec3)=>scale(add(a,b),.5);
const move=(a:Vec3,b:Vec3,l:number)=>add(a,scale(b,l));
const anterior=(a:Vec3):Vec3=>[0,a[2],-a[1]];
const rotate=(a:Vec3,deg:number)=>{const t=deg*Math.PI/180;return add(scale(a,Math.cos(t)),scale(anterior(a),Math.sin(t)));};
export function coccyxTargets(sex:SexProfile){
 const m=sex==='male',width=m?34.3:30.9,w2=m?17.9/27.7:15.4/26.7,w3=m?12/27.7:10.4/26.7;
 return {length:m?39:36,curved:m?44:40,widths:[width,width*w2,width*w3,width*w3*w3/w2],
  thickness:m?16.3:14.6,sacralAngle:m?168:164,firstAngle:m?156:157,totalAngle:m?138:147,segmentCount:4,jointGap:1.5};
}
interface Ring{center:Vec3;axis:Vec3;rx:number;rz:number;horn:number}
export interface CoccygealMesh{ id:string;positions:Float32Array;indices:Uint32Array; }
const RAD=32;
function loft(id:string,rings:Ring[],depthScale:number,ends:[Vec3,Vec3]):CoccygealMesh{
 const p:number[]=[],f:number[]=[];
 p.push(...ends[0]);
 for(const ring of rings){
  const normal=anterior(ring.axis);
  for(let j=0;j<RAD;j++){
   const a=2*Math.PI*j/RAD,c=Math.cos(a),s=Math.sin(a);
   // On Co1 the lateral transverse processes are thinner than the
   // vertebral body. Dorsolateral paired cranial elevations represent
   // the separate cornua; their local proportions are geometric priors.
   const compression=1-.36*Math.pow(Math.abs(c),3);
   const horn=ring.horn*Math.exp(-(((Math.abs(c)-.58)/.21)**2))*Math.max(0,-s);
   p.push(...move(move(move(ring.center,[1,0,0],ring.rx*c),normal,ring.rz*depthScale*s*compression),ring.axis,-horn));
  }
 }
 const tip=p.length/3;p.push(...ends[1]);
 for(let j=0;j<RAD;j++)f.push(0,1+(j+1)%RAD,1+j);
 for(let k=0;k<rings.length-1;k++)for(let j=0;j<RAD;j++){
  const a=1+k*RAD+j,b=1+k*RAD+(j+1)%RAD,c=b+RAD,d=a+RAD;
  f.push(a,b,d,b,c,d);
 }
 for(let j=0;j<RAD;j++)f.push(tip,1+(rings.length-1)*RAD+j,1+(rings.length-1)*RAD+(j+1)%RAD);
 // world points in mm; preserve winding by signed volume rather than
 // assuming a rendering handedness.
 let v=0;
 for(let i=0;i<f.length;i+=3){
  const a=sub(p.slice(3*f[i],3*f[i]+3) as Vec3,ends[0]),b=sub(p.slice(3*f[i+1],3*f[i+1]+3) as Vec3,ends[0]),c=sub(p.slice(3*f[i+2],3*f[i+2]+3) as Vec3,ends[0]);
  v+=a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]);
 }
 if(v<0)for(let i=0;i<f.length;i+=3)[f[i+1],f[i+2]]=[f[i+2],f[i+1]];
 return {id,positions:new Float32Array(p),indices:new Uint32Array(f)};
}
export function coccyxGeometry(p:PelvisAnchors,sacrum:Field){
 const q=p.points,t=coccyxTargets(p.sex),caudion=mid(q[312],q[249]),prox=mid(q[306],q[255]),sacralAxis=unit(sub(caudion,prox));
 const a0=rotate(sacralAxis,180-t.sacralAngle),turn=180-t.firstAngle,remaining=180-t.totalAngle-turn;
 const axes=[a0,rotate(a0,turn),rotate(a0,turn+remaining/2),rotate(a0,turn+remaining)];
 const weights=[14,12,9,6],sum=weights.reduce((a,b)=>a+b),gapAxis=unit(add(axes[0],axes[1]));
 let vector:Vec3=[0,0,0];for(let i=0;i<4;i++)vector=move(vector,axes[i],weights[i]/sum);
 const dist=(l:number)=>mag(move(scale(vector,l),gapAxis,t.jointGap));
 let lo=0,hi=t.length*1.5;for(let i=0;i<45;i++){let m=(lo+hi)/2;if(dist(m)<t.length)lo=m;else hi=m;}
 const lengths=weights.map(w=>w/sum*(lo+hi)/2);
 // Find the actual caudal surface along the terminal axis rather than
 // extrapolating a former atlas/mesh endpoint.
 let end=caudion;
 for(let j=-12;j<=30;j+=.2){const u=move(caudion,sacralAxis,j);if(sacrum(...u)<0)end=u;}
 // Generate in a local coordinate frame. One movable Co1 and a connected
 // fused Co2-Co4 variant (four source segment axes preserved).
 const start=move(end,sacralAxis,2),origins:Vec3[]=[start],ends:Vec3[]=[];
 for(let i=0;i<4;i++){const e=move(origins[i],axes[i],lengths[i]);ends.push(e);if(i<3)origins.push(i===0?move(e,gapAxis,t.jointGap):e);}
 const ringGroups:Ring[][]=[[],[]];
 for(let i=0;i<4;i++){
  const w=t.widths[i],l=lengths[i],a=axes[i],b=origins[i],R=ringGroups[i===0?0:1];
  const next=i<3?unit(add(a,axes[i+1])):a,prev=i>1?unit(add(axes[i-1],a)):a;
  if(i===0||i===1)R.push({center:b,axis:a,rx:w*.25,rz:w*.16,horn:0});
  else R.push({center:b,axis:prev,rx:w*.31,rz:w*.19,horn:0});
  for(const [f,r] of [[.16,.37],[.38,.5],[.66,.40],[.86,.31]]){
   R.push({center:move(b,a,f*l),axis:a,rx:w*r,rz:w*(.20+.03*Math.sin(f*Math.PI)),
    horn:i===0&&f<.2?l*.27:0});
  }
  // A continuous distal fused tail has narrowed lines at the interfaces.
  if(i===0)R.push({center:ends[i],axis:next,rx:w*.25,rz:w*.14,horn:0});
  if(i===3)R.push({center:move(ends[i],a,-.6),axis:a,rx:w*.12,rz:w*.09,horn:0});
 }
 const generate=(k:number)=>[loft('coccyx.Co1',ringGroups[0],k,[origins[0],ends[0]]),loft('coccyx.Co2-Co4',ringGroups[1],k,[origins[1],ends[3]])];
 const longAxis=unit(sub(ends[3],origins[0])),profileNormal=anterior(longAxis);
 const thickness=(meshes:CoccygealMesh[])=>{
  let lo=Infinity,hi=-Infinity;
  for(const m of meshes)for(let j=0;j<m.positions.length;j+=3){const v=dot(sub(Array.from(m.positions.slice(j,j+3)) as Vec3,start),profileNormal);lo=Math.min(lo,v);hi=Math.max(hi,v);}
  return hi-lo;
 };
 // Fit gross lateral-view thickness proxy; no claim that the study
 // measured a local Co1 AP body diameter.
 lo=.15;hi=2;
 for(let j=0;j<24;j++){const k=(lo+hi)/2;if(thickness(generate(k))<t.thickness)lo=k;else hi=k;}
 const meshes=generate((lo+hi)/2);
 // Minimal rigid placement of entire coccyx preserves angles, length and
 // bone widths while avoiding intersection with the actual sacral field.
 let clearance=Infinity,shift=0;
 const minField=()=>{let f=Infinity;for(const m of meshes)for(let i=0;i<m.positions.length;i+=3){const v=move(Array.from(m.positions.slice(i,i+3)) as Vec3,sacralAxis,shift);f=Math.min(f,sacrum(...v));}return f;};
 clearance=minField();while(clearance<.8&&shift<12){shift+=.25;clearance=minField();}
 for(const m of meshes)for(let i=0;i<m.positions.length;i++)m.positions[i]+=sacralAxis[i%3]*shift;
 const transfer=(v:Vec3)=>move(v,sacralAxis,shift);
 // Woon's curved length uses the average sagittal anterior/posterior
 // contours, not segment-center arc length. Measure emitted ring points
 // directly, including the small gap between the two anatomical solids.
 const contourLengths=[RAD/4,3*RAD/4].map(j=>{
  const q:Vec3[]=[];
  for(const m of meshes){
   const n=(m.positions.length/3-2)/RAD;
   for(let i=0;i<n;i++)q.push(Array.from(m.positions.slice(3*(1+RAD*i+j),3*(2+RAD*i+j))) as Vec3);
  }
  q.push(Array.from(meshes[1].positions.slice(-3)) as Vec3);
  return q.slice(1).reduce((d,v,i)=>d+mag(sub(v,q[i])),0);
 });
 const surfaceCurvedLength=(contourLengths[0]+contourLengths[1])/2;
 return {targets:t,meshes,origins:origins.map(transfer),ends:ends.map(transfer),axes,lengths,centerlineLength:lengths.reduce((a,b)=>a+b,0)+t.jointGap,
  straightLength:mag(sub(ends[3],origins[0])),surfaceCurvedLength,contourLengths,profileThickness:thickness(meshes),sacralClearanceField:clearance,placementShift:shift,actualSacralEndpoint:end};
}
