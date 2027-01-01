import type {AnatomyRig, Vec3} from './anatomy.ts';
import type {FaceState} from './facePose.ts';
import {faceIndex, faceRest, orbitAperture, lipSection, lidArch, poseFace, type FaceJoint} from './faceRig.ts';

export interface SkinBinding {
  skinIndex: Uint16Array;
  skinWeight: Float32Array;
}
export type FaceBinding = SkinBinding & {meshId:string;joints:FaceJoint[]; tongue:ReturnType<typeof tongueMesh>};
const smooth = (v:number) => {
  const x=Math.max(0,Math.min(1,v));
  return x*x*(3-2*x);
};
function buffers(count:number): SkinBinding {
  return {skinIndex:new Uint16Array(count*4),skinWeight:new Float32Array(count*4)};
}

// Bind the lip and lid rims by arc coordinate. Elsewhere blend compact supports
// in rest millimetres. All regions participate in one four-influence budget.
export function skinFace(r: AnatomyRig, joints:FaceJoint[], positions:Float32Array): SkinBinding {
  if (positions.length%3) throw Error('Expected XYZ positions');
  const {midline:m,orbit:o,params:p,sx,sy,sz}=r;
  const out=buffers(positions.length/3), ids=out.skinIndex, weights=out.skinWeight;
  const jaw=faceIndex('jaw'), hinge=joints[jaw].restMm, [jx,jy,jz]=joints[jaw].radiusMm;
  const lipY=(m.upperLip[1]+m.lowerLip[1])*.5,lipZ=(m.upperLip[2]+m.lowerLip[2])*.5;
  const a=orbitAperture(0,o,p.blink,p.sexProfile)[2],archSide=lidArch(.64);
  const margins=(side:string)=>['Upper','Lower'].map(part=>({
    lip:[faceIndex('lip'+part),...[1,2,3,4].map(k=>faceIndex('lip'+part+k+side)),faceIndex('corner'+side)],
    lid:['In','Mid','Out'].map(k=>faceIndex('lid'+part+k+side))
  }));
  const left=margins('Left'),right=margins('Right');
  // Bind to the actual swept arc. A weighted translation cannot close
  // the inner and outer edges of a thick lid at the same angle.
  const shut=poseFace(r,joints,{pose:{blinkLeft:1,blinkRight:1}});
  const arc=joints.map(({restMm:[,y,z]},i)=>{
    const {rotation:[s,,,c],localMm}=shut[i];
    return {y,z,offset:localMm[1]-y,cosDelta:-2*s*s,sin:2*s*c};
  });
  function closure(i:number,y:number,z:number){
    const a=arc[i];return a.offset+a.cosDelta*(y-a.y)-a.sin*(z-a.z);
  }
  const supports=joints.map(({name,restMm:[x,y,z],radiusMm:[rx,ry,rz],strength},index)=>({
    index,x,y,z,rx,ry,rz,strength,side:name.endsWith('Left')?1:name.endsWith('Right')?-1:0,
    chin:name.startsWith('chin'),margin:/^(lid|lip|corner)/.test(name)
  })).filter(b=>!b.margin && b.index!==jaw && b.rx>0 && b.strength>0);
  const best=[0,0,0,0,0],which=[0,0,0,0,0];
  function offer(id:number,w:number){
    if(w<=best[4])return;
    let k=4;
    while(k && w>best[k-1]){best[k]=best[k-1];which[k]=which[k-1];k--;}
    best[k]=w;which[k]=id;
  }
  for(let i=0,t=0;i<positions.length;i+=3,t+=4){
    const x=positions[i],y=positions[i+1],z=positions[i+2],ax=Math.abs(x);
    if(!Number.isFinite(x+y+z))throw Error('Invalid face vertex '+i/3);
    if(z<hinge[2] || y>45*sy || y<m.menton[1]-24*sy){weights[t]=1;continue;}
    const side=x>=0?r.left:r.right,margin=x>=0?left:right;
    const dx=ax-o.separation*.5,dy=y-o.y,dz=z-o.z;
    const globe=Math.hypot(dx,dy,dz)-o.radius;
    // Only lids can move the inside of the socket.
    const guard=smooth((globe-1.35)/4.6);
    const lip=lipSection(r,x,y),v=(y-lip.line)/sy;
    const outside=Math.max(0,ax-lip.width)/sx;
    const flank=smooth((ax-lip.width+9*sx)/(31*sx));
    const depth=(lip.front-z)/sz;
    const dBack=Math.max(0,Math.min(1,(depth-.35)/10.75));
    const back=dBack<.2?dBack*dBack/.32:dBack>.8?1-(1-dBack)**2/.32:(dBack-.1)/.8;
    const oralWall=smooth((lip.width+9*sx-ax)/(7*sx))*
      smooth((16+lip.gap/sy-Math.abs(v))/10)*smooth((depth+1)/7);
    const jawShare=smooth(.5-v/(4+30*flank+19*back))*
      smooth((z-hinge[2])/jz)*smooth((y-m.menton[1]+6*sy+jy)/jy)*
      smooth((Math.abs(side.gonion[0])+4*sx+jx-ax)/jx);
    let j0=0,j1=0,w0=0,w1=0,free=1,single=0;
    if(Math.abs(dx)<a*1.35 && Math.abs(dy)<24*sy && dz>-6*sz && p.blink<.995){
      const [hi,lo]=orbitAperture(dx,o,p.blink,p.sexProfile);
      const upper=dy>=(hi+lo)*.5,rim=margin[upper?0:1].lid;
      const arch=lidArch(dx/a),outer=rim[dx>0?2:0];
      j0=rim[1];j1=outer;
      const u=Math.min(1,(1-arch)/(1-archSide));
      const height=Math.abs(dy-(upper?hi:lo));
      const spread=joints[j0].radiusMm[1]*(1-u)+joints[j1].radiusMm[1]*u;
      const stop=orbitAperture(dx,o,1,p.sexProfile)[0];
      const edge=upper?hi:lo,restY=o.y+edge;
      const move=(1-u)*closure(j0,restY,z)+u*closure(j1,restY,z);
      const limit=Math.abs(move)>1e-5?Math.max(0,(stop-edge)/move):1;
      const fade=smooth((spread-height)/(.91*spread))*smooth((dz+.9*sz)/(5.8*sz));
      const tail=smooth((a-Math.abs(dx))/Math.max(.15,a-o.radius));
      const amount=tail*fade*Math.min(1,limit,1.75*arch/archSide);
      w0=(1-u)*amount;w1=u*amount;
      free=smooth((Math.max(height/spread,Math.abs(dx)/a)-1)/.28);
    }else if(outside<65 && Math.abs(y-lipY)<50*sy && z>lipZ-50*sz){
      const turn=smooth((depth-.55)/4.7)*smooth((lip.u-.70)/.19)*smooth((7-Math.abs(v))/7);
      const rim=margin[v>=0?0:1].lip, s=(lip.u+(1-lip.u)*turn)*5;
      const k=Math.min(4,Math.floor(s)),u=s-k;
      j0=rim[k];j1=rim[k+1];
      const a=joints[j0],b=joints[j1],end=joints[rim[5]];
      // Spread the commissure excursion over the cheek. The inner lip wall
      // tapers into the jaw instead of crossing to the opposite lip.
      const vertical=Math.max(0,Math.abs(y-lip.line)-lip.gap);
      const lateral=smooth((lip.u-.33)/.67);
      const range=(a.radiusMm[1]*(1-u)+b.radiusMm[1]*u)*(1.52-.52*lateral);
      const radius=range+(end.radiusMm[1]-range)*lateral;
      const along=Math.max(0,ax-Math.abs(end.restMm[0]))/end.radiusMm[0];
      const d=Math.hypot(along,vertical/radius);
      single=smooth(outside/5);
      const amount=(1-smooth((d-.055)/.945))*(1-back);
      w0=(1-u)*amount;w1=u*amount;
      free=Math.max(smooth((d-1)/.31),smooth((depth-11.1)/3.1));
    }
    w0*=joints[j0].strength;w1*=joints[j1].strength;
    const divisor=Math.max(1,w0+w1); w0/=divisor;w1/=divisor;
    const rest=Math.max(0,1-w0-w1);
    best.fill(0);which.fill(0);
    if(rest>0){
      let coverage=0;
      for(const b of supports){
        if(b.side*x<0 || Math.abs(x-b.x)>=b.rx || Math.abs(y-b.y)>=b.ry || Math.abs(z-b.z)>=b.rz)continue;
        const d=((x-b.x)/b.rx)**2+((y-b.y)/b.ry)**2+((z-b.z)/b.rz)**2;
        if(d>=1)continue;
        const gain=(1-oralWall)*guard*(b.side?smooth(ax/(6*sx)):1)*(b.chin?jawShare:1-.82*jawShare);
        const w=(1-d)**2*gain*b.strength;
        coverage=Math.max(coverage,w);
        offer(b.index,w);
      }
      const residual=1-smooth(coverage);
      const mandible=jawShare*joints[jaw].strength;
      offer(0,residual*(1-Math.min(1,mandible)));
      offer(jaw,residual*mandible);
      if(free<1){
        const cutoff=best[2]*(1-single)+best[3]*single;
        for(let k=0;k<3;k++)if(best[k])best[k]*=1-(1-free)*(cutoff/best[k])**2;
        best[3]*=free;best[4]*=free;
      }
      const scale=rest/(best[0]+best[1]+best[2]+best[3]+best[4]||1);
      for(let k=0;k<5;k++)best[k]*=scale;
    }
    offer(j0,w0);offer(j1,w1);
    // Fade a marginal influence continuously as it passes the fifth candidate.
    let sum=0;
    for(let k=0;k<4;k++){
      if(best[4])best[k]*=1-(best[4]/best[k])**2;
      sum+=best[k];
    }
    if(!(sum>0)){weights[t]=1;continue;}
    for(let k=0;k<4;k++){ids[t+k]=which[k];weights[t+k]=best[k]/sum;}
  }
  return out;
}

// A small independent mesh. The chain never contributes weights to the outer face.
export function tongueMesh(r:AnatomyRig, joints:FaceJoint[]) {
  const segments=12, ring=12, count=(segments+1)*ring;
  const {skinIndex,skinWeight}=buffers(count);
  const positions=new Float32Array(count*3), indices:number[]=[];
  const start=faceIndex('tongue1'), w=Math.abs(r.left.mouthCorner[0])*.56;
  for (let i=0;i<=segments;i++) {
    const t=i/segments, k=Math.min(3,Math.floor(t*4)), f=t*4-k;
    const a=joints[start+k].restMm, b=joints[start+k+1].restMm;
    const radius=Math.sqrt(Math.max(.02,1-(2*t-1)**4));
    for (let j=0;j<ring;j++) {
      const v=i*ring+j, u=i*ring+(j+1)%ring, angle=j*2*Math.PI/ring;
      const p:Vec3=[a[0]+(b[0]-a[0])*f+w*radius*Math.cos(angle),
        a[1]+(b[1]-a[1])*f+4*r.sy*radius*Math.sin(angle),a[2]+(b[2]-a[2])*f];
      positions.set(p,3*v);
      skinIndex[v*4]=start+k;skinIndex[v*4+1]=start+k+1;
      skinWeight[v*4]=1-f;skinWeight[v*4+1]=f;
      if (i<segments) indices.push(v,u,u+ring,v,u+ring,v+ring);
      if (j>0 && j<ring-1) {
        if (!i) indices.push(0,u,v);
        if (i===segments) indices.push(i*ring,v,u);
      }
    }
  }
  return {positions,indices:new Uint32Array(indices),skinIndex,skinWeight};
}
// Vertex overrides belong to a specific ordered rest surface. Never transfer by index to a new face.
export function faceMeshId(positions:Float32Array) {
  let hash=2166136261;
  const words=new Uint32Array(positions.buffer,positions.byteOffset,positions.length);
  for(let i=0;i<words.length;i++) hash=Math.imul(hash^words[i],16777619);
  return positions.length/3+'-'+(hash>>>0).toString(16).padStart(8,'0');
}
export function bindFace(r:AnatomyRig, positions:Float32Array, face:FaceState = r.recipe?.face??{}): FaceBinding {
  const meshId=faceMeshId(positions);
  if (face.weights && face.weights.meshId!==meshId)
    throw Error('faceWeights.meshId mismatch. Clear faceWeights with null or use the original head mesh');
  const joints=faceRest(r,positions,face.fit);
  const skin=skinFace(r,joints,positions);
  if (face.weights) for (const [i,row] of Object.entries(face.weights.vertices)) {
    let t=Number(i)*4;
    const sum=Object.values(row).reduce((a,b)=>a+b,0);
    skin.skinIndex.fill(0,t,t+4);
    skin.skinWeight.fill(0,t,t+4);
    for(const [name,value] of Object.entries(row)) {
      skin.skinIndex[t]=name==='head'?0:faceIndex(name);
      skin.skinWeight[t++]=value/sum;
    }
  }
  return {meshId,joints,...skin,tongue:tongueMesh(r,joints)};
}
