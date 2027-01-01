import type {AnatomyRig, Vec3} from './anatomy.ts';
import type {FaceState} from './facePose.ts';
import {faceIndex, faceRest, orbitAperture, type FaceJoint} from './faceRig.ts';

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

// Compact ellipsoids in the solved head frame. No vertex order, UV or topology assumptions.
// Keep upper/lower margins distinct, including on the inside of the aperture.
export function skinFace(r: AnatomyRig, joints:FaceJoint[], positions:Float32Array): SkinBinding {
  if (positions.length%3) throw Error('Expected XYZ positions');
  const {midline:m,orbit:o,params:p,sx,sy,sz} = r;
  const out=buffers(positions.length/3), ids=out.skinIndex, weights=out.skinWeight;
  const jaw=faceIndex('jaw'), hinge=joints[jaw].restMm, [jx,jy,jz]=joints[jaw].radiusMm;
  const lipY=(m.upperLip[1]+m.lowerLip[1])*.5, lipZ=(m.upperLip[2]+m.lowerLip[2])*.5;
  const a=orbitAperture(0,o,p.blink,p.sexProfile)[2], archSide=(1-.64**2)**.72;
  const fissure=(1.5+8.5*p.jawOpen)*r.profile.cranialScale;
  const margins=(side:string)=>[true,false].map(upper=>{
    const part=upper?'Upper':'Lower';
    const lip='lip'+part, lid='lid'+part;
    return {lip:[faceIndex(lip),...[1,2,3,4].map(k=>faceIndex(lip+k+side)),faceIndex('corner'+side)],
      lid:['In','Mid','Out'].map(k=>faceIndex(lid+k+side))};
  });
  const left=margins('Left'), right=margins('Right');
  const supports=joints.map(({name,restMm:[x,y,z],radiusMm:[rx,ry,rz],strength},index) => ({
    index,x,y,z,rx,ry,rz,strength,side:name.endsWith('Left')?1:name.endsWith('Right')?-1:0,
    lid:name.startsWith('lid'),lip:name.startsWith('lip'),corner:name.startsWith('corner'),
    upper:name.includes('Upper'),chin:name.startsWith('chin'),
  })).filter(j => j.index!==jaw && j.rx>0 && j.strength>0);
  const best=[0,0,0,0], which=[0,0,0,0];
  function offer(id:number, w:number) {
    if (w<=best[3]) return;
    let k=3;
    while (k && w>best[k-1]) {best[k]=best[k-1];which[k]=which[k-1];k--;}
    best[k]=w;which[k]=id;
  }
  // At a free edge use the aperture coordinate, not the nearest bone in space.
  // Fade back into the surface field away from the rim.
  function edge(a:number,b:number,t:number,weight:number,base:number) {
    const sum=best[0]+best[1]+best[2]+best[3];
    for (let k=0;k<4;k++) best[k]*=(1-weight)/(sum||1);
    const v=(1-t)*joints[a].strength, w=t*joints[b].strength;
    const blend=(id:number,value:number)=>{
      if (value<=0) return;
      const index=which.indexOf(id);
      if (index>=0) {
        value+=best[index];
        for(let k=index;k<3;k++){best[k]=best[k+1];which[k]=which[k+1];}
        best[3]=0;which[3]=0;
      }
      offer(id,value);
    };
    blend(a,weight*v);blend(b,weight*w);
    blend(base,weight*Math.max(0,1-v-w));
  }
  for (let i=0,t=0;i<positions.length;i+=3,t+=4) {
    const x=positions[i],y=positions[i+1],z=positions[i+2],ax=Math.abs(x);
    if (!Number.isFinite(x+y+z)) throw Error('Invalid face vertex ' + i/3);
    // Leave the vault, ear backs and the neck on the existing head bone.
    if (z<hinge[2] || y>45*sy || y<m.menton[1]-24*sy) {weights[t]=1;continue;}
    const side=x>=0?r.left:r.right, width=Math.abs(side.mouthCorner[0]);
    const dy=(y-lipY)/sy, eyeX=ax-o.separation*.5, eyeY=y-o.y-o.tilt*eyeX;
    const eyeRegion=smooth((a+5*sx-Math.abs(eyeX))/(5*sx))*
      smooth((13*sy-Math.abs(eyeY))/(6*sy))*smooth((z-o.z+3*sz)/(7*sz));
    const oral=smooth((width+10*sx-ax)/(11*sx))*
      smooth((13+Math.abs(m.upperLip[1]-m.lowerLip[1])*.5/sy-Math.abs(dy))/11)*
      smooth((z-lipZ+22*sz)/(10*sz));
    const lateral=smooth((ax-width)/(24*sx));
    const jawShare=smooth((4-dy)/(8+26*lateral))*smooth((z-hinge[2])/jz)*
      smooth((y-m.menton[1]+6*sy+jy)/jy)*smooth((Math.abs(side.gonion[0])+4*sx+jx-ax)/jx);
    best.fill(0);which.fill(0);
    let coverage=0;
    for (const b of supports) {
      if (Math.abs(x-b.x)>=b.rx || Math.abs(y-b.y)>=b.ry || Math.abs(z-b.z)>=b.rz) continue;
      if (b.side*x<0 || b.lip && b.upper!==(dy>=0) || b.lid && b.upper!==(eyeY>=-.48*sy)) continue;
      const d=((x-b.x)/b.rx)**2+((y-b.y)/b.ry)**2+((z-b.z)/b.rz)**2;
      if (d>=1) continue;
      let gate=b.lid ? eyeRegion : b.lip || b.corner ? 1 : (1-eyeRegion)*(1-oral);
      if (b.chin) gate*=jawShare;
      if (b.side) gate*=smooth(ax/(5*sx));
      const v=(1-d)**2*gate*b.strength;
      if (!v) continue;
      coverage+=v*(b.lid||b.lip?2.5:1.2);
      offer(b.index,v*v);
    }
    // Residual rigid support lets influences taper to zero without a hard radius seam.
    const residual=1-smooth(coverage);
    const mandible=jawShare*joints[jaw].strength;
    offer(0,residual*(1-jawShare+Math.max(0,jawShare-mandible)));
    offer(jaw,residual*mandible);
    const margin=x>=0?left:right;
    if (eyeRegion>0 && p.blink<.995) {
      const [hi,lo]=orbitAperture(eyeX,o,p.blink,p.sexProfile);
      const upper=y-o.y>=(hi+lo)*.5, rim=margin[upper?0:1].lid;
      const arch=Math.max(0,1-(eyeX/a)**2)**.72;
      const amount=smooth((6*sy-Math.abs(y-o.y-(upper?hi:lo)))/(4*sy))*
        smooth((a+4*sx-Math.abs(eyeX))/(4*sx))*smooth((z-o.z)/(4*sz));
      const outer=rim[eyeX>0?2:0];
      if (arch>=archSide) edge(rim[1],outer,(1-arch)/(1-archSide),amount,0);
      else edge(0,outer,arch/archSide,amount,0);
    } else if (oral>0) {
      const u=Math.min(1,ax/width), t=5*u, k=Math.min(4,Math.floor(t));
      const lip=margin[dy>=0?0:1].lip;
      const level=fissure*Math.sqrt(Math.max(0,1-(u/.92)**2));
      const amount=smooth((8*sy-Math.abs(Math.abs(y-lipY)-level))/(6*sy))*
        smooth((width+6*sx-ax)/(6*sx))*smooth((z-lipZ+16*sz)/(9*sz));
      edge(lip[k],lip[k+1],t-k,amount,dy>=0?0:jaw);
    }
    const sum=best[0]+best[1]+best[2]+best[3];
    if (!(sum>0)) {weights[t]=1;continue;}
    for (let k=0;k<4;k++) {ids[t+k]=which[k];weights[t+k]=best[k]/sum;}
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
