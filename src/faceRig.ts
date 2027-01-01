import type {AnatomyRig, OrbitSpec, SexProfile, Vec3} from './anatomy.ts';
import {FACE_BONES, FACE_SIDES, type FaceState, type FaceSide, type FaceKey} from './facePose.ts';

export interface FaceJoint {
  name: string;
  parent: number;
  restMm: Vec3;
  radiusMm: Vec3;
  strength: number;
}
export interface FaceTransform {
  localMm: Vec3;
  rotation: [number,number,number,number];
}
export const faceIndex = (name: string) => {
  const i = FACE_BONES.indexOf(name);
  if (i < 0) throw Error('Unknown facial joint ' + name);
  return i + 1;
};
const zero = (): Vec3 => [0,0,0];
const mix = (a: Vec3,b: Vec3,t: number): Vec3 =>
  [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
const sign = (s: FaceSide) => s === 'Left' ? 1 : -1;

// The generator and the lid rig share exactly the same aperture.
export function orbitAperture(dx:number,orbit:OrbitSpec,blink:number,sex:SexProfile):[number,number,number] {
  // 498-subject eyelid anthropometry: adult PFW 27.0/26.8 mm,
  // PFH 8.0/8.2 mm (M/F). The current orbital breadth bounds canthi.
  const a=Math.min((sex==='male'?27:26.8)/2,orbit.width*.43),height=sex==='male'?8:8.2;
  const q=Math.max(-1,Math.min(1,dx/a)),arch=Math.pow(Math.max(0,1-q*q),.72),center=orbit.tilt*dx,meeting=-.06*height*arch;
  return [center+height*.60*arch*(1-blink)+meeting*blink,center-height*.40*arch*(1-blink)+meeting*blink,a];
}

// Bind surface controls to the local exterior. Keep anatomical X/Y and joint pivots exact.
// Penalizing lateral distance rejects nearby protrusions such as the nose and ear.
function surfaceDepth(p: Vec3, positions: Float32Array, width: number, depth: number) {
  let best = -Infinity, z = p[2];
  for (let i=0;i<positions.length;i+=3) {
    const x=positions[i]-p[0];
    if (Math.abs(x)>width) continue;
    const y=positions[i+1]-p[1], d=positions[i+2]-p[2], d2=x*x+y*y;
    if (d2>width*width || Math.abs(d)>depth) continue;
    const score=d-d2*1.5/width;
    if (score>best) {best=score;z=positions[i+2];}
  }
  return z;
}

export function faceRest(r: AnatomyRig, positions?: Float32Array, fit: FaceState['fit'] = {}): FaceJoint[] {
  const {midline:m,orbit:o,params:p,sx,sy,sz} = r, c=r.profile.cranialScale;
  const joints: FaceJoint[] = [{name:'head',parent:-1,restMm:zero(),radiusMm:zero(),strength:1}];
  function add(name: string, anchor: Vec3, radius: Vec3 = zero(), parent = 'head') {
    const f=fit[name] ?? {}, scale=f.radius ?? 1;
    // At full opening the bony chin swings back much further than the skin envelope.
    const depth=name.startsWith('lid')?6:name.startsWith('chin')?28+24*p.jawOpen:28;
    const z=positions && radius[0] ? surfaceDepth(anchor,positions,Math.min(5,radius[0]*.45)*c,depth*sz) : anchor[2];
    joints[faceIndex(name)] = {name,parent:parent==='head'?0:faceIndex(parent),
      restMm:[anchor[0]+(f.dxMm??0),anchor[1]+(f.dyMm??0),z+(f.dzMm??0)],
      radiusMm:[radius[0]*sx*scale,radius[1]*sy*scale,radius[2]*sz*scale],strength:f.strength??1};
  }
  add('jaw',mix(r.left.condyle,r.right.condyle,.5));
  const span=fit.jaw?.radius??1;
  joints[faceIndex('jaw')].radiusMm=[18*sx*span,18*sy*span,22*sz*span];
  add('noseBridge',mix(m.nasion,m.noseTip,.4),[12,23,18]);
  add('noseTip',m.noseTip,[11,11,13]);
  add('noseBase',m.subnasale,[10,9,16]);
  add('lipUpper',m.upperLip,[8,10,17]);
  add('lipLower',m.lowerLip,[8,10,17],'jaw');
  add('chin',m.pogonion,[21,18,24],'jaw');
  for (const side of FACE_SIDES) {
    const d=sign(side), l=d>0?r.left:r.right;
    const eye: Vec3=[d*o.separation/2,o.y,o.z];
    add('eye'+side,eye);
    const span=orbitAperture(0,o,p.blink,p.sexProfile)[2];
    for (const [i,suffix] of ['In','Mid','Out'].entries()) {
      const x=(i-1)*span*.64;
      const [hi,lo]=orbitAperture(x,o,p.blink,p.sexProfile);
      for (const upper of [true,false]) {
        const y=upper?hi:lo;
        const z=Math.sqrt(Math.max(0,(o.radius+1.7*c)**2-x*x-y*y));
        add('lid'+(upper?'Upper':'Lower')+suffix+side,[eye[0]+d*x,eye[1]+y,eye[2]+z],[13,10,14]);
      }
    }
    for (const [i,part] of ['In','Inner','Mid','Outer','Tail'].entries()) {
      const t=i/4;
      add('brow'+part+side,[eye[0]+d*o.width*(t-.5)*1.13,
        o.y+o.height*.5+(3.4*Math.sin(Math.PI*t)-2*t+1.5*p.brow)*sy,
        m.glabella[2]+(1-t*t*14)*sz],[16,22,21]);
    }
    add('nostril'+side,[d*r.cranial.NLB*.34,m.noseTip[1]-7*sy,m.noseTip[2]-8*sz],[11,11,14]);
    const cheek=mix(l.zygoma,l.mouthCorner,.42);
    add('cheekHigh'+side,mix(l.zygoma,[eye[0],eye[1]-o.height*.52,eye[2]+6*sz],.75),[22,19,23]);
    add('cheekMid'+side,cheek,[25,24,26]);
    add('cheekLow'+side,mix(l.gonion,l.mouthCorner,.62),[24,26,26]);
    add('cheekOuter'+side,l.zygoma,[21,27,28]);
    for (let i=1;i<=4;i++) for (const upper of [true,false]) {
      const a=upper?m.upperLip:m.lowerLip, t=i/5;
      const pt=mix(a,l.mouthCorner,t*t);
      pt[0]=l.mouthCorner[0]*t;
      add((upper?'lipUpper':'lipLower')+i+side,pt,[8,10,17],upper?'head':'jaw');
    }
    add('corner'+side,l.mouthCorner,[13,14,19]);
    add('chin'+side,mix(l.chin,l.mentale,.32),[18,20,26],'jaw');
  }
  // A five-segment tongue in the individual's lower dental arch.
  const tip: Vec3=[0,m.lowerLip[1]+4*sy,m.lowerLip[2]-10*sz];
  const root: Vec3=[0,m.infradentale[1]-5*sy,m.infradentale[2]-39*sz];
  for (let i=0;i<5;i++) {
    const pt=mix(root,tip,i/4);
    pt[1]+=2*sy*Math.sin(i*Math.PI/4);
    add('tongue'+(i+1),pt,zero(),i?'tongue'+i:'jaw');
  }
  return joints;
}

function quaternion(x:number,y:number,z:number): FaceTransform['rotation'] {
  const a=Math.cos(x*.5), b=Math.cos(y*.5), c=Math.cos(z*.5);
  const u=Math.sin(x*.5), v=Math.sin(y*.5), w=Math.sin(z*.5);
  return [u*b*c+a*v*w,a*v*c-u*b*w,a*b*w+u*v*c,a*b*c-u*v*w];
}

// Evaluate from the rest pose every time. No integration drift or dependency on a display frame.
export function poseFace(r: AnatomyRig, joints: FaceJoint[], face: FaceState = {}): FaceTransform[] {
  const {sx,sy,sz,orbit:o,params} = r, p=face.pose??{};
  const q = (key: FaceKey) => p[key]??0;
  const jaw=joints[faceIndex('jaw')].restMm;
  const angle=.28*(1-params.jawOpen)*q('jawOpen');
  const rad=Math.PI/180;
  return joints.map(({name,parent,restMm:point}) => {
    const base=parent<0?zero():joints[parent].restMm;
    const d=name.endsWith('Left')?1:name.endsWith('Right')?-1:0;
    const side=d>0?'Left':'Right';
    const sideValue=(key:string) => d ? q((key+side) as FaceKey) : 0;
    let x=0,y=0,z=0,rx=0,ry=0,rz=0;
    if (name==='jaw') {
      rx=angle;
      x=6*q('jawSide');z=5*q('jawForward');
    } else if (name.startsWith('eye')) {
      ry=sideValue('gazeX')*32*rad; rx=-sideValue('gazeY')*24*rad;
    } else if (name.startsWith('lid')) {
      const upper=name.startsWith('lidUpper'), i=upper?0:1;
      const dx=d*point[0]-o.separation/2;
      const rest=orbitAperture(dx,o,params.blink,params.sexProfile);
      const shut=orbitAperture(dx,o,1,params.sexProfile)[i];
      const blink=sideValue('blink'), gap=rest[0]-rest[1];
      const lift=sideValue(upper?'upperLid':'lowerLid')*.36 +
        (upper?.3:-.14)*sideValue('wide') + (upper?-.14:.23)*sideValue('squint');
      const goal=rest[i]+(shut-rest[i])*blink+gap*lift*(1-blink);
      const next=upper?Math.max(goal,shut):Math.min(goal,shut);
      const arc=(h:number)=>Math.sqrt(Math.max(0,(o.radius+2*r.profile.cranialScale)**2-dx*dx-h*h));
      y=(next-rest[i])/sy;
      z=(arc(next)-arc(rest[i]))/sz;
    } else if (name.startsWith('brow')) {
      const t=name.startsWith('browInner')?.25:name.startsWith('browIn')?0:
        name.startsWith('browMid')?.5:name.startsWith('browOuter')?.75:1;
      const inner=Math.max(0,1-2*t), outer=Math.max(0,2*t-1);
      const knit=sideValue('browKnit')*(1-t);
      x=-d*4*knit;
      y=6*(inner*(sideValue('browInner')+q('browInnerUp'))+(1-inner-outer)*sideValue('browMid')+
        outer*sideValue('browOuter'))-3*knit;
    } else if (name.startsWith('nose') || name.startsWith('nostril')) {
      const lift=d?sideValue('noseSneer'):q('noseRaise'), flare=sideValue('nostrilFlare');
      x=d*2.8*flare;y=(d?4:name==='noseBridge'?1:2)*lift;z=flare*.8+lift;
    } else if (name.startsWith('cheek')) {
      const h=name.startsWith('cheekHigh')?1:name.startsWith('cheekLow')?.28:.68;
      const raise=sideValue('cheekRaise')*h;
      const fill=(sideValue('cheekPuff')-sideValue('cheekHollow'))*(1.2-h);
      x=d*(2*raise+5*fill);y=6*raise;z=2.4*raise+6*fill;
    } else if (name.startsWith('lip') || name.startsWith('corner')) {
      const corner=name.startsWith('corner'), upper=name.startsWith('lipUpper');
      const t=corner?1:(Number(name.match(/[1-4]/)?.[0])||0)*.2;
      const end=t*t, center=1-end;
      const smile=sideValue('smile'), down=sideValue('frown'), press=d?sideValue('lipPress'):q('lipPressCenter');
      x=q('mouthSide')*6+d*((smile*6+down*1.5+sideValue('stretch')*7)*end-q('pucker')*5*t);
      y=(smile*8-down*6)*end;
      z=(q('pucker')*6+(d?sideValue('lipFunnel'):q('lipFunnelCenter'))*4)*center-sideValue('dimple')*4*end;
      if (corner) {
        // Commissures follow a fraction of the mandibular hinge, as in the rest solver.
        const a=angle*.35, dy=point[1]-jaw[1], dz=point[2]-jaw[2];
        x+=2.1*q('jawSide');
        y+=(dy*(Math.cos(a)-1)-dz*Math.sin(a))/sy;
        z+=(dy*Math.sin(a)+dz*(Math.cos(a)-1))/sz+1.75*q('jawForward');
      } else {
        const roll=q(upper?'upperLipRoll':'lowerLipRoll'), direction=upper?1:-1;
        const lift=d?sideValue(upper?'upperLipRaise':'lowerLipDrop'):q(upper?'upperLipCenter':'lowerLipCenter');
        y+=direction*(lift*6-press*1.5-roll*2)*center;
        z-=center*(roll*3+press*1.6);
        rx=direction*roll*rad*18*center;
      }
    } else if (name.startsWith('chin')) {
      y=(d?3:5)*q('chinRaise');z=2*q('chinRaise');
    } else if (name.startsWith('tongue')) {
      const i=Number(name.slice(-1));
      x=q('tongueSide')*i*.7;y=q('tongueUp')*1.6;z=q('tongueOut')*5;
      rx=-rad*q('tongueCurl')*(i>=3?14:0);
    }
    const b=face.bones?.[name];
    return {localMm:[point[0]-base[0]+sx*x+(b?.dxMm??0),point[1]-base[1]+sy*y+(b?.dyMm??0),
      point[2]-base[2]+sz*z+(b?.dzMm??0)],rotation:quaternion(rx+rad*(b?.rxDeg??0),
        ry+rad*(b?.ryDeg??0),rz+rad*(b?.rzDeg??0))};
  });
}
