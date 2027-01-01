// Head-local metres. Rest vertices and inverse binds are exported independently of the current pose.
import type {AnatomyRig,ExtractedMesh} from './anatomy.ts';
import {faceIndex,poseFace} from './faceRig.ts';
import type {FaceBinding,SkinBinding} from './faceSkin.ts';

type Surface = {positions:Float32Array;indices:Uint32Array;normals?:Float32Array;colors?:Uint16Array};
type BufferData = Float32Array | Uint32Array | Uint16Array;
type Node = {name:string;translation?:number[];rotation?:number[];children?:number[];mesh?:number;skin?:number};

// Share one globe mesh. Colour rings make independent gaze visible outside Three.js.
function globe(radius:number): Surface {
  const n=28, p:number[]=[], normals:number[]=[], color:number[]=[], indices:number[]=[];
  const rings=[0,.14,.156,.39,.46,.48,...Array.from({length:16},(_,i)=>.48+(Math.PI-.48)*(i+1)/16)];
  for (const [i,a] of rings.entries()) {
    const count=i===0||i===rings.length-1?1:n;
    const rgb=i<=1?[.008,.008,.01]:i<=4?[.068,.153,.119]:[.82,.79,.75];
    for (let k=0;k<count;k++) {
      const q=2*Math.PI*k/n,x=Math.cos(q)*Math.sin(a),y=Math.sin(q)*Math.sin(a),z=Math.cos(a);
      p.push(x*radius,y*radius,z*radius);
      normals.push(x,y,z);
      color.push(...rgb.map(v=>Math.round(v*65535)),65535);
    }
  }
  const last=p.length/3-1;
  for (let k=0;k<n;k++) {
    const u=(k+1)%n;
    indices.push(0,k+1,u+1,last,last-n+u,last-n+k);
    for (let i=0;i<rings.length-3;i++) {
      const left=1+i*n+k,right=1+i*n+u;
      indices.push(left,left+n,right,left+n,right+n,right);
    }
  }
  return {positions:new Float32Array(p),indices:new Uint32Array(indices),normals:new Float32Array(normals),
    colors:new Uint16Array(color)};
}
const align = (n:number) => Math.ceil(n/4)*4;
export function exportFaceGLB(rig:AnatomyRig, head:ExtractedMesh, face:FaceBinding):ArrayBuffer {
  const {joints,tongue}=face;
  const pose=poseFace(rig,joints,rig.recipe?.face);
  const views:{buffer:number;byteLength:number;byteOffset:number;target?:number}[]=[];
  const data:BufferData[]=[], accessors:object[]=[], meshes:object[]=[];
  let length=0;
  function accessor(a:BufferData,type:string,size:number,target?:number,extra={}) {
    const id=views.length;
    views.push({buffer:0,byteLength:a.byteLength,byteOffset:length,target});
    length+=align(a.byteLength);
    data.push(a);
    const componentType=a instanceof Float32Array?5126:a instanceof Uint16Array?5123:5125;
    accessors.push({bufferView:id,componentType,count:a.length/size,type,...extra});
    return id;
  }
  function addMesh(name:string,s:Surface,skin?:SkinBinding,material=0) {
    const count=s.positions.length/3;
    if (!Number.isInteger(count) || !count || !s.indices.length || s.indices.length%3 ||
        s.indices.some(i=>i>=count) || (skin && (skin.skinIndex.length!==count*4 || skin.skinWeight.length!==count*4)))
      throw Error('Invalid facial geometry '+name);
    const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
    const pos=new Float32Array(s.positions.length);
    for (let i=0;i<pos.length;i++) {
      const v=pos[i]=Math.fround(s.positions[i]*.001);
      if (!Number.isFinite(v)) throw Error('Invalid position in '+name);
      min[i%3]=Math.min(min[i%3],v);max[i%3]=Math.max(max[i%3],v);
    }
    const attributes:Record<string,number>={POSITION:accessor(pos,'VEC3',3,34962,{min,max})};
    if (s.normals) attributes.NORMAL=accessor(s.normals,'VEC3',3,34962);
    if (s.colors) attributes.COLOR_0=accessor(s.colors,'VEC4',4,34962,{normalized:true});
    if (skin) {
      attributes.JOINTS_0=accessor(skin.skinIndex,'VEC4',4,34962);
      attributes.WEIGHTS_0=accessor(skin.skinWeight,'VEC4',4,34962);
    }
    const indices=accessor(s.indices,'SCALAR',1,34963);
    return meshes.push({name,primitives:[{attributes,indices,material}]})-1;
  }
  const inverse=new Float32Array(joints.length*16);
  const nodes:Node[]=joints.map(({name,restMm:[x,y,z]},i)=>{
    inverse.set([1,0,0,0,0,1,0,0,0,0,1,0,-x*.001,-y*.001,-z*.001,1],i*16);
    return {name,translation:pose[i].localMm.map(v=>v*.001),rotation:pose[i].rotation};
  });
  joints.forEach(({parent},i)=>{
    if (parent>=0) (nodes[parent].children??=[]).push(i);
  });
  const skin={name:'NanoRig.face',skeleton:0,joints:joints.map((_,i)=>i),
    inverseBindMatrices:accessor(inverse,'MAT4',16)};
  const roots=[0,nodes.length,nodes.length+1];
  nodes.push({name:'head.skin',skin:0,mesh:addMesh('head.skin',head,face)},
    {name:'head.tongue',skin:0,mesh:addMesh('head.tongue',tongue,tongue,1)});
  const eye=addMesh('globe',globe(rig.orbit.radius),undefined,2);
  for (const side of ['Left','Right']) {
    const parent=nodes[faceIndex('eye'+side)];
    (parent.children??=[]).push(nodes.push({name:'globe'+side,mesh:eye})-1);
  }
  const materials=[[1,1,1,1],[.46,.098,.12,1],[1,1,1,1]].map((baseColorFactor,i)=>({
    pbrMetallicRoughness:{baseColorFactor,metallicFactor:0,roughnessFactor:i===2?.16:.64}}));
  const json=new TextEncoder().encode(JSON.stringify({
    asset:{version:'2.0',generator:'NanoRig-3D P61 face'},scene:0,scenes:[{nodes:roots}],nodes,
    meshes,materials,skins:[skin],accessors,bufferViews:views,buffers:[{byteLength:length}],
    extras:{meshId:face.meshId,face:rig.recipe?.face,restMm:joints.map(j=>j.restMm)},
  }));
  const end=20+align(json.length);
  const buffer=new ArrayBuffer(end+8+length), u8=new Uint8Array(buffer), view=new DataView(buffer);
  function word(offset:number,value:number){view.setUint32(offset,value,true);}
  word(0,0x46546c67);word(4,2);word(8,buffer.byteLength);word(12,end-20);word(16,0x4e4f534a);
  u8.fill(32,20,end);u8.set(json,20);
  word(end,length);word(end+4,0x004e4942);
  data.forEach((a,i)=>u8.set(new Uint8Array(a.buffer,a.byteOffset,a.byteLength),end+8+views[i].byteOffset));
  return buffer;
}
