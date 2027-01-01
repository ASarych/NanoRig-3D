import test from 'node:test';
import assert from 'node:assert/strict';
import {editAnatomy,runAnatomy,readRecipe,sameAnatomy,anatomyTool,commandForPatch} from '../src/anatomyRecipe.ts';
import {FACE_KEYS,FACE_BONES} from '../src/facePose.ts';
import {faceRest,faceIndex,poseFace,orbitAperture} from '../src/faceRig.ts';
import {bindFace} from '../src/faceSkin.ts';
import {exportFaceGLB} from '../src/faceGLB.ts';
import {previewChunks,previewFace,previewObject} from '../tools/anatomy/preview-output.mjs';

const near=(x,y,tol=1e-6)=>assert.ok(Math.abs(x-y)<tol,x+' differs from '+y);
const command=(state,change)=>editAnatomy({state,...change});
const round=x=>JSON.parse(JSON.stringify(x));
function fixture(scale=1) {
  const pt=(x,y,z)=>[x*scale,y*scale,z*scale];
  const side=d=>({condyle:pt(51*d,-28,-8),gonion:pt(d*47,-83,-4),mentale:pt(d*20,-97,53),
    chin:pt(d*12,-106,58),zygoma:pt(60*d,-32,48),mouthCorner:pt(24*d,-83,74)});
  return {sx:scale,sy:scale,sz:scale,profile:{cranialScale:scale},cranial:{NLB:26*scale},
    body:{headOrigin:[0,1560,12]},params:{sexProfile:'male',blink:0,jawOpen:0,brow:0},left:side(1),right:side(-1),
    orbit:{radius:12*scale,y:-17*scale,z:72*scale,separation:60*scale,width:38*scale,height:34*scale,tilt:.07},
    midline:{nasion:pt(0,-15,73),glabella:pt(0,0,78),noseTip:pt(0,-53,93),subnasale:pt(0,-60,73),
      upperLip:pt(0,-76,79),lowerLip:pt(0,-92,77),pogonion:pt(0,-108,64),menton:pt(0,-115,61),
      infradentale:pt(0,-87,65)}};
}

test('face schema is self-describing and both modes accept the same sparse recipe',()=>{
  const d=runAnatomy({op:'describe'}).face, p=anatomyTool.inputSchema.properties;
  assert.equal(d.bones.length,66);assert.equal(new Set(d.bones).size,66);
  assert.deepEqual(Object.keys(p.facePose.properties),d.channels);
  assert.deepEqual(p.faceBones.propertyNames.enum,d.bones);
  const plain=editAnatomy().state;
  assert.ok(!('face' in plain));
  const face=command(plain,{facePose:{smileLeft:.7,smileRight:.3,blinkRight:.1},faceBones:{browInLeft:{rxDeg:3}}});
  assert.ok(sameAnatomy(plain,face.state));
  assert.deepEqual(readRecipe(face.state),readRecipe(plain));
  const resized=editAnatomy(commandForPatch(face.state,{bodyWeightKg:83}));
  assert.deepEqual(resized.state.face,face.state.face);
  assert.equal(resized.state.reference.bodyWeightKg,83);
  for(const mode of ['detailed','implicit-outer']) {
    const plan=runAnatomy({state:round(face.state),mode,op:'plan',outputPath:'a.GLB'});
    assert.deepEqual(plan.state,face.state);
    assert.equal(plan.plan.format,'glb');assert.equal(plan.plan.scope,'head');
    assert.equal(plan.plan.facialBones,66);
    assert.equal(plan.plan.internalLayers,false);
  }
});

test('face links propagate accepted deltas, explicit zero wins and locks are atomic',()=>{
  const a=editAnatomy({linked:false,faceLinked:true,facePose:{smileLeft:.5,smileRight:.3,cheekRaiseRight:0}});
  near(a.state.face.pose.cheekRaiseLeft,.26);
  near(a.state.face.pose.squintLeft,.26*.32);
  assert.ok(!a.state.face.pose.cheekRaiseRight);
  const saved=round(a.state);
  const b=command(a.state,{faceLinked:false,facePose:{smileLeft:.8},set:{nose:.2}});
  assert.equal(b.state.face.pose.cheekRaiseLeft,.26);
  assert.deepEqual(b.faceChanges.map(c=>c.key),['smileLeft']);
  const c=command(b.state,{faceLinked:true,faceLocks:['cheekRaiseLeft'],facePose:{smileLeft:1}});
  assert.deepEqual(c.faceBlocked,['cheekRaiseLeft']);
  assert.throws(()=>command(c.state,{set:{cheek:1},facePose:{cheekRaiseLeft:0}}),/Locked/);
  const d=command(c.state,{faceLinked:null,faceLocks:[],facePose:{smileLeft:0}});
  assert.equal(d.faceLinked,false);
  assert.equal(d.state.face.pose.cheekRaiseLeft,.26);
  assert.deepEqual(a.state,saved);
  const e=editAnatomy({faceLinks:[{from:'cheekRaiseLeft',to:'squintLeft',gain:.5},
    {from:'smileLeft',to:'cheekRaiseLeft',gain:2}],facePose:{smileLeft:.9}});
  assert.equal(e.state.face.pose.squintLeft,.5);
  assert.equal(e.faceChanges.find(c=>c.key==='cheekRaiseLeft').requested,1.8);
});

test('all single channels and bone axes remain individually writable after JSON round trips',()=>{
  const r=fixture(),j=faceRest(r),base=poseFace(r,j);
  for(const key of FACE_KEYS) {
    const {state}=editAnatomy({linked:false,facePose:{[key]:.5}});
    assert.deepEqual(state.face.pose,{[key]:.5});
    const move=poseFace(r,j,round(state.face));
    assert.notDeepEqual(move,base,key);
    const other=key.endsWith('Left')?'Right':key.endsWith('Right')?'Left':null;
    if (other) j.forEach((bone,i)=>{
      if (!bone.name.endsWith(key.endsWith('Left')?'Left':'Right')) assert.deepEqual(move[i],base[i],key);
    });
  }
  for(const name of FACE_BONES) {
    const a=editAnatomy({faceBones:{[name]:{dzMm:1,rxDeg:3}}}).state;
    const b=command(round(a),{faceBones:{[name]:{ryDeg:-4}}}).state;
    assert.deepEqual(b.face.bones[name],{dzMm:1,rxDeg:3,ryDeg:-4});
    const pose=poseFace(r,j,b.face);
    assert.deepEqual(pose.map((x,i)=>JSON.stringify(x)!==JSON.stringify(base[i])?i:0).filter(Boolean),[faceIndex(name)]);
    assert.ok(!command(b,{faceBones:{[name]:null}}).state.face);
  }
});

test('bad channels, links, transforms, weights and state cannot bypass validation',()=>{
  const arc={from:'smileLeft',to:'squintLeft',gain:1}, state=editAnatomy().state;
  for(const value of [
    {facePose:[]},{facePose:{blinkLeft:-.1}},{facePose:{smileLeft:NaN}},{facePose:{gazeXRight:1.1}},
    {facePose:{missing:0}},{faceLinked:0},{faceLocks:null},{faceLocks:['jaw']},{faceLinks:[arc,arc]},
    {faceLinks:[arc,{from:arc.to,to:arc.from,gain:.4}]},{faceLinks:[{...arc,gain:Infinity}]},
    {faceBones:{eyeLeft:{dxMm:45}}},{faceFit:{unknown:null}},{faceFit:{jaw:{radius:0}}},
    {faceFit:{tongue5:{strength:1}}},{faceWeights:false},{faceWeights:{meshId:'3-00000000',vertices:{5:{head:1}}}},
    {faceWeights:{meshId:'3-00000000',vertices:{1:{head:.3}}}},{faceBones:JSON.parse('{"__proto__":{"dxMm":1}}')},
    {state:{...state,face:null}},{state:{...state,face:{linked:null}}},{state:{...state,face:{pose:{a:5}}}},
  ]) assert.throws(()=>editAnatomy(value),JSON.stringify(value));
  for(const req of [{vertices:[1]},{op:'face',vertices:[-1]},{op:'face',vertices:[2.3]},{op:'face',vertices:Array(129).fill(0)}])
    assert.throws(()=>runAnatomy(req),/vertices/);
});

test('binding uses fitted anatomical pivots, normalized local support and a separate tongue',()=>{
  const r=fixture(),j=faceRest(r);
  assert.equal(j.length,67);assert.deepEqual(j[faceIndex('jaw')].restMm,[0,-28,-8]);
  assert.deepEqual(j[faceIndex('eyeLeft')].restMm,[30,-17,72]);
  const small=faceRest(fixture(.9));
  assert.notDeepEqual(j[faceIndex('cornerLeft')].restMm,small[faceIndex('cornerLeft')].restMm);
  const points=new Float32Array([...j.flatMap(b=>b.restMm),0,-40,-60,0,75,65,0,-155,12]);
  const b=bindFace(r,points),again=bindFace(r,points);
  assert.deepEqual(b,again);
  for(const s of [b,b.tongue]) for(let t=0;t<s.skinIndex.length;t+=4) {
    let w=0;
    for(let i=0;i<4;i++){
      const id=s.skinIndex[t+i];
      assert.ok(Number.isInteger(id)&&id>=0&&id<j.length);
      if(s===b) assert.doesNotMatch(j[id].name,/^eye|^tongue/);
      else if(s.skinWeight[t+i]>0) assert.match(j[id].name,/^tongue/);
      assert.ok(s.skinWeight[t+i]>=0); w+=s.skinWeight[t+i];
    }
    near(w,1);
  }
  for(const k of ['cornerLeft','cornerRight','lipUpper','lipLower','browMidRight','lidUpperMidLeft','lidLowerMidLeft']){
    const id=faceIndex(k);
    assert.equal(b.skinIndex[id*4],id,k);
  }
  for(const i of [0,1,2])assert.equal(b.skinIndex[(j.length+i)*4],0);
  const moved=bindFace(r,new Float32Array([24,-83,82]),{fit:{cornerLeft:{dyMm:1.2}}});
  assert.deepEqual(moved.joints[faceIndex('cornerLeft')].restMm,[24,-81.8,82]);
  r.params.jawOpen=1;
  r.midline.pogonion=[0,-117,38];
  r.midline.menton=[0,-122,31];
  const chin=bindFace(r,new Float32Array([0,-117,67]));
  assert.equal(chin.joints[faceIndex('chin')].restMm[2],67);
  assert.equal(chin.skinIndex[0],faceIndex('chin'));
});

test('sparse weight overrides are reversible and cannot migrate to another face',()=>{
  const r=fixture(),p=new Float32Array([25,-83,75,-25,-83,75,0,-166,22]), a=bindFace(r,p),meshId=a.meshId;
  const {state}=editAnatomy({faceWeights:{meshId,vertices:{0:{head:.25,cornerLeft:.75}}}});
  const b=bindFace(r,p,round(state.face));
  assert.deepEqual([...b.skinIndex.slice(0,2)],[0,faceIndex('cornerLeft')]);
  assert.deepEqual([...b.skinWeight.slice(0,2)],[.25,.75]);
  assert.deepEqual(a.skinWeight.slice(4),b.skinWeight.slice(4));
  const clear=command(state,{faceWeights:{meshId,vertices:{0:null}}});
  assert.deepEqual(bindFace(r,p,clear.state.face),a);
  assert.throws(()=>bindFace(r,p.map(x=>x+1),state.face),/meshId mismatch/);
});

test('lid margins meet without crossing and rest jaw opening is never applied twice',()=>{
  const r=fixture(),o=r.orbit;
  for (const blink of [0,.4,.8]) {
    r.params.blink=blink;
    const xyz=[];
    for(let x=-12;x<=12;x+=2){
      const [hi,lo]=orbitAperture(x,o,blink,'male');
      for(const h of [hi,lo])xyz.push(30+x,o.y+h,o.z+Math.sqrt(14**2-x*x-h*h));
    }
    const b=bindFace(r,new Float32Array(xyz)), motion=poseFace(r,b.joints,{pose:{blinkLeft:1}});
    const posedY=i=>{
      let y=xyz[i*3+1];
      for(let t=i*4;t<i*4+4;t++){
        const j=b.skinIndex[t];
        // Apply the inverse bind and the lid's hinge, as the GLB player does.
        const rest=b.joints[j].restMm,[s,qy,qz,c]=motion[j].rotation;
        near(qy,0);near(qz,0);
        const dy=xyz[i*3+1]-rest[1],dz=xyz[i*3+2]-rest[2];
        y+=b.skinWeight[t]*(motion[j].localMm[1]-rest[1]-2*s*(s*dy+c*dz));
      }
      return y;
    };
    for(let i=0;i<xyz.length/3;i+=2) {
      const stop=o.y+orbitAperture(xyz[3*i]-o.separation/2,o,1,'male')[0];
      near(posedY(i),posedY(i+1),.0001);
      near(posedY(i),stop,.0001);
    }
  }
  r.params.jawOpen=1;
  const rest=faceRest(r);
  assert.deepEqual(poseFace(r,rest,{pose:{jawOpen:1}}),poseFace(r,rest));
});

test('JSON and GLB preserve four influences, inverse binds and posed local transforms',()=>{
  const r=fixture();
  r.recipe=editAnatomy({facePose:{jawOpen:.4,smileLeft:.6,blinkRight:.2}}).state;
  const p=new Float32Array([24,-83,75,25,-80,76,28,-79,76]),s={positions:p,indices:new Uint32Array([0,1,2]),
    normals:new Float32Array([0,0,1,0,0,1,0,0,1]),colors:new Uint16Array(12).fill(65535)};
  const b=bindFace(r,p), objects=[previewObject('head.skin','skin',s,r.body.headOrigin),previewObject('eye.-1','eye',s)];
  const preview=JSON.parse([...previewChunks({faceRig:previewFace(objects,r,b),objects})].join(''));
  assert.deepEqual(preview.objects[0].skinIndex,[...b.skinIndex]);
  assert.deepEqual(preview.objects[0].skinWeight,[...b.skinWeight]);
  assert.equal(preview.objects[1].joint,faceIndex('eyeRight'));
  assert.equal(preview.objects[2].id,'head.tongue');
  const glb=exportFaceGLB(r,s,b), v=new DataView(glb), word=i=>v.getUint32(i,true);
  assert.equal(word(0),0x46546c67);assert.equal(word(8),glb.byteLength);
  const json=JSON.parse(new TextDecoder().decode(new Uint8Array(glb,20,word(12))));
  const bin=28+word(12),skin=json.skins[0],attrs=json.meshes[0].primitives[0].attributes;
  assert.equal(json.extras.meshId,b.meshId);assert.equal(json.skins.length,1);assert.equal(skin.joints.length,67);
  const data=(id,Type,n)=>new Type(glb,bin+json.bufferViews[json.accessors[id].bufferView].byteOffset,n);
  assert.deepEqual(data(attrs.JOINTS_0,Uint16Array,12),b.skinIndex);
  assert.deepEqual(data(attrs.WEIGHTS_0,Float32Array,12),b.skinWeight);
  assert.deepEqual(json.nodes[1].rotation,preview.faceRig.pose[1].rotation);
  const inv=data(skin.inverseBindMatrices,Float32Array,67*16);
  b.joints.forEach(({restMm,parent},i)=>{
    if(parent>=0)assert.ok(json.nodes[parent].children.includes(i));
    restMm.forEach((mm,k)=>near(inv[i*16+12+k],-mm*.001));
  });
});
