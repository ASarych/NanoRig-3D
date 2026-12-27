// Offline and browser editor for self-contained static GLBs (vertex-color or PBR-textured).
export const knobs = ['height','width','depth','head','shoulders','chest','waist','hips','legs'] as const;
type Key = typeof knobs[number];
// Ellipsoid center, radii and translation, in fractions of original height.
export type Edit = Partial<Record<Key,number>> & { moves?: number[][] };

export interface EmbeddedImage {
  bytes: Uint8Array;
  mimeType: string;
}

export interface MeshTextures {
  baseColor?: EmbeddedImage;
  normal?: EmbeddedImage;
  metallicRoughness?: EmbeddedImage;
  baseColorFactor?: number[];
  roughnessFactor?: number;
  metallicFactor?: number;
}

// Merge only for diagnostics. Hard shading edges remain split in the GLB.
function audit(p:Float32Array,idx:Uint16Array|Uint32Array) {
  const count=p.length/3;
  const ids=new Map<string,number>(), parent:number[]=[], edges=new Map<number,number>();
  const root=(a:number):number=>{while(parent[a]!==a){parent[a]=parent[parent[a]];a=parent[a]}return a};
  const map=Array.from({length:count},(_,i)=>{
    const key=p[i*3]+','+p[i*3+1]+','+p[i*3+2];
    if(!ids.has(key)){ids.set(key,i);parent[i]=i}
    return ids.get(key)!;
  });
  let collapsed=0;
  for(let i=0;i<idx.length;i+=3){
    const a=map[idx[i]],b=map[idx[i+1]],c=map[idx[i+2]];
    if(a===b||a===c||b===c){collapsed++;continue}
    for(const [u,v] of [[a,b],[b,c],[c,a]]){
      parent[root(u)]=root(v);
      const k=Math.min(u,v)*count+Math.max(u,v);
      edges.set(k,(edges.get(k)??0)+1);
    }
  }
  const parts=new Map<number,{size:number,min:number[],max:number[]}>();
  for(const i of ids.values()){
    const r=root(i);
    if(!parts.has(r))parts.set(r,{size:0,min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]});
    const part=parts.get(r)!;
    part.size++;
    for(let k=0;k<3;k++){
      part.min[k]=Math.min(part.min[k],p[3*i+k]);part.max[k]=Math.max(part.max[k],p[3*i+k]);
    }
  }
  let open=0,nonManifold=0;
  for(const n of edges.values()){if(n===1)open++;if(n>2)nonManifold++}
  const [main]=[...parts.values()].sort((a,b)=>b.size-a.size);
  return {unique:ids.size,parts:parts.size,open,nonManifold,collapsed,main};
}

export function cleanMesh(input:ArrayBuffer) {
  const fail = ():never => { throw Error('Expected a static GLB with POSITION, NORMAL, triangles and optional COLOR_0/TEXCOORD_0/PBR textures'); };
  const v = new DataView(input);
  const u = (i:number)=>v.getUint32(i,true);
  if(input.byteLength<28 || u(0)!==0x46546c67 || u(4)!==2 || u(8)!==input.byteLength || u(16)!==0x4e4f534a) fail();
  const n=u(12), start=n+28;
  if(start>input.byteLength || u(start-4)!==0x004e4942 || u(start-8)+start!==input.byteLength) fail();
  const json=JSON.parse(new TextDecoder().decode(new Uint8Array(input,20,n)));
  const p=json.meshes?.[0]?.primitives?.[0], node=json.nodes?.[0];
  const allowedAttrs=['POSITION','NORMAL','COLOR_0','TEXCOORD_0','TANGENT'];
  if(!p || json.meshes.length!==1 || json.meshes[0].primitives.length!==1 ||
    json.nodes.length!==1 || node.mesh!==0 || node.matrix || node.rotation || node.scale || node.translation ||
    json.buffers.length!==1 || json.buffers[0].uri || json.animations?.length ||
    json.skins?.length || p.targets || (p.mode??4)!==4 || p.extensions ||
    p.attributes.POSITION===undefined || p.attributes.NORMAL===undefined || p.indices===undefined ||
    Object.keys(p.attributes).some(k=>!allowedAttrs.includes(k))) fail();

  const blocks:[number,number][]=[];
  function viewSlice(bvId:number){
    const b=json.bufferViews?.[bvId];
    if(!b || b.buffer!==0 || b.byteStride || b.extensions) fail();
    const offset=b.byteOffset??0, len=b.byteLength;
    if(![offset,len].every(x=>Number.isSafeInteger(x)&&x>=0)) fail();
    const at=start+offset, end=at+len;
    if(end>input.byteLength) fail();
    return {at,end,len};
  }
  function attr(id:number,type:string,allowedComps:number[],size:number,allowNorm=false) {
    const a=json.accessors?.[id], b=json.bufferViews?.[a?.bufferView];
    if(!a || !b || b.buffer!==0 || b.byteStride || b.extensions || a.sparse || a.type!==type ||
      !allowedComps.includes(a.componentType) || !Number.isSafeInteger(a.count) || a.count<1 ||
      (!allowNorm && a.normalized)) fail();
    const bpe=a.componentType===5126||a.componentType===5125?4:a.componentType===5123?2:1;
    const offset=b.byteOffset??0, skip=a.byteOffset??0, at=start+offset+skip;
    const length=a.count*size, end=at+length*bpe;
    if(![offset,skip,b.byteLength].every(x=>Number.isSafeInteger(x)&&x>=0) ||
      end>input.byteLength || end>start+offset+b.byteLength || blocks.some(([lo,hi])=>at<hi && end>lo)) fail();
    blocks.push([at,end]);
    return {at,length,comp:a.componentType,normalized:!!a.normalized};
  }

  const pos=attr(p.attributes.POSITION,'VEC3',[5126],3);
  const normal=attr(p.attributes.NORMAL,'VEC3',[5126],3);
  const idxInfo=attr(p.indices,'SCALAR',[5123,5125],1);
  const count=pos.length/3;

  let colors:Uint16Array;
  let hasVertexColors=false;
  if(p.attributes.COLOR_0!==undefined){
    const col=attr(p.attributes.COLOR_0,'VEC4',[5123,5121,5126],4,true);
    if(col.length!==count*4) fail();
    hasVertexColors=true;
    if(col.comp===5123){
      if(!col.normalized) fail();
      colors=new Uint16Array(input,col.at,col.length);
    }else if(col.comp===5121){
      if(!col.normalized) fail();
      const raw=new Uint8Array(input,col.at,col.length);
      colors=Uint16Array.from(raw,x=>x*257);
    }else{
      const raw=new Float32Array(input,col.at,col.length);
      colors=Uint16Array.from(raw,x=>Math.round(Math.max(0,Math.min(1,x))*65535));
    }
  }else{
    colors=new Uint16Array(count*4).fill(65535);
  }

  let uv:Float32Array|null=null;
  if(p.attributes.TEXCOORD_0!==undefined){
    const tc=attr(p.attributes.TEXCOORD_0,'VEC2',[5126],2);
    if(tc.length!==count*2) fail();
    uv=new Float32Array(input,tc.at,tc.length);
    if(!uv.every(Number.isFinite)) fail();
  }

  // Validate and expose embedded PBR images/textures transparently without rebaking.
  let textures:MeshTextures|null=null;
  if(json.images?.length){
    const extractedImages:EmbeddedImage[]=json.images.map((img:{uri?:string,bufferView?:number,mimeType?:string})=>{
      if(img.uri!==undefined || typeof img.bufferView!=='number') return fail();
      const s=viewSlice(img.bufferView);
      return {bytes:new Uint8Array(input,s.at,s.len).slice(),mimeType:img.mimeType||'image/png'};
    });
    const mat=json.materials?.[p.material??0];
    const pbr=mat?.pbrMetallicRoughness;
    const imgOf=(texRef?:{index?:number})=>{
      const tex=texRef?.index!==undefined?json.textures?.[texRef.index]:undefined;
      return tex?.source!==undefined?extractedImages[tex.source]:undefined;
    };
    const baseColor=imgOf(pbr?.baseColorTexture);
    const normalImg=imgOf(mat?.normalTexture);
    const metallicRoughness=imgOf(pbr?.metallicRoughnessTexture);
    if(baseColor||normalImg||metallicRoughness||pbr){
      textures={
        ...(baseColor?{baseColor}:{}),
        ...(normalImg?{normal:normalImg}:{}),
        ...(metallicRoughness?{metallicRoughness}:{}),
        ...(Array.isArray(pbr?.baseColorFactor)?{baseColorFactor:pbr.baseColorFactor.slice(0,4)}:{}),
        ...(typeof pbr?.roughnessFactor==='number'?{roughnessFactor:pbr.roughnessFactor}:{}),
        ...(typeof pbr?.metallicFactor==='number'?{metallicFactor:pbr.metallicFactor}:{}),
      };
    }
  }

  const original=new Float32Array(input,pos.at,pos.length);
  const normals=new Float32Array(input,normal.at,normal.length);
  const index=idxInfo.comp===5123?new Uint16Array(input,idxInfo.at,idxInfo.length):new Uint32Array(input,idxInfo.at,idxInfo.length);
  if(count>250000 || idxInfo.length%3 || normal.length!==pos.length ||
    index.some(i=>i>=count) || !original.every(Number.isFinite) || !normals.every(Number.isFinite)) fail();
  const positions=original.slice(), directions=normals.slice();
  function bounds(){
    const min=[Infinity,Infinity,Infinity],max=min.map(x=>-x);
    for(let i=0;i<positions.length;i++){
      const k=i%3;
      min[k]=Math.min(min[k],positions[i]);max[k]=Math.max(max[k],positions[i]);
    }
    return {min,max};
  }
  const quality=audit(original,index);
  const {min,max}=quality.main.size>=.9*quality.unique && quality.main.max[1]>quality.main.min[1]?quality.main:bounds();
  const h=max[1]-min[1], cx=(min[0]+max[0])/2, cz=(min[2]+max[2])/2;
  if(h<1e-6 || h>1e4 || [...min,...max].some(x=>Math.abs(x)>1e5)) fail();
  const info={vertices:count,triangles:index.length/3,min,max,quality,hasTextures:!!textures,hasUV:!!uv,hasVertexColors};
  const bell=(t:number)=>Math.exp(-t*t);
  let recipe:Edit={};

  function apply(edit:Edit) {
    if(!edit || typeof edit!=='object' || Array.isArray(edit)) throw Error('Expected a mesh edit');
    for(const [k,x] of Object.entries(edit)) if(k!=='moves' &&
      (!knobs.includes(k as Key) || typeof x!=='number' || !Number.isFinite(x) || Math.abs(x)>1))
      throw Error('Unknown control or outside [-1,1]: '+k);
    const moves=edit.moves===undefined?[]:edit.moves;
    if(!Array.isArray(moves) || moves.length>32 || moves.some(m=>!Array.isArray(m) || m.length!==9 ||
      m.some((x,i)=>!Number.isFinite(x)||Math.abs(x)>2||(i>=3&&i<6&&x<=.001)||(i>=6&&Math.abs(x)>.25))))
      throw Error('Expected up to 32 [x,y,z,rx,ry,rz,dx,dy,dz] moves');
    const {height=0,width=0,depth=0,head=0,shoulders=0,chest=0,waist=0,hips=0,legs=0}=edit;
    recipe=structuredClone(edit);
    if(!moves.length && knobs.every(k=>!edit[k])){
      positions.set(original); directions.set(normals);return;
    }
    function warp(x:number,y:number,z:number,out:number[]){
      const cap=Math.min(1,Math.max(0,(y-.79)/.10)), skull=cap*cap*(3-2*cap)*head*.23;
      const torso=bell(x/.21);
      const bulk=torso*(.2*chest*bell((y-.73)/.085)+.24*waist*bell((y-.60)/.069)+.2*hips*bell((y-.49)/.07));
      const shoulder=.19*shoulders*bell((y-.798)/.06);
      const leg=.062*legs*Math.min(1,Math.max(0,y/.5));
      out[0]=x*(1+.28*width+skull+bulk+shoulder);
      out[1]=(y+leg+(y-.85)*skull)*(1+.24*height);
      out[2]=z*(1+.28*depth+skull+bulk+.3*shoulder);
      for(const [a,b,c,r,s,t,dx,dy,dz] of moves){
        const f=Math.max(0,1-((x-a)/r)**2-((y-b)/s)**2-((z-c)/t)**2)**2;
        out[0]+=dx*f;out[1]+=dy*f;out[2]+=dz*f;
      }
    }
    // Transform the original split normals by the cofactor of the local Jacobian.
    const q=[0,0,0], ax=[...q],ay=[...q],az=[...q],e=.00005;
    for(let i=0;i<original.length;i+=3){
      const x=(original[i]-cx)/h,y=(original[i+1]-min[1])/h,z=(original[i+2]-cz)/h;
      warp(x,y,z,q);warp(x+e,y,z,ax);warp(x,y+e,z,ay);warp(x,y,z+e,az);
      positions[i]=cx+h*q[0];positions[i+1]=min[1]+h*q[1];positions[i+2]=cz+h*q[2];
      for(let k=0;k<3;k++){ax[k]-=q[k];ay[k]-=q[k];az[k]-=q[k]}
      for(let k=0;k<3;k++){
        const a=(k+1)%3,b=(k+2)%3;
        directions[i+k]=normals[i]*(ay[a]*az[b]-ay[b]*az[a])+normals[i+1]*(az[a]*ax[b]-az[b]*ax[a])+normals[i+2]*(ax[a]*ay[b]-ax[b]*ay[a]);
      }
      const len=Math.hypot(directions[i],directions[i+1],directions[i+2]);
      for(let k=0;k<3;k++) directions[i+k]=len>1e-16?directions[i+k]/len:normals[i+k];
    }
  }
  function exportGLB(){
    Object.assign(json.accessors[p.attributes.POSITION],bounds());
    const header=new TextEncoder().encode(JSON.stringify(json)), bytes=(header.length+3)&~3;
    const out=new Uint8Array(20+bytes+input.byteLength-start+8);
    out.set(new Uint8Array(input,0,20));out.fill(32,20,20+bytes);out.set(header,20);
    out.set(new Uint8Array(input,start-8),20+bytes);
    const view=new DataView(out.buffer);
    view.setUint32(8,out.length,true);view.setUint32(12,bytes,true);
    new Float32Array(out.buffer,pos.at+bytes-n,pos.length).set(positions);
    new Float32Array(out.buffer,normal.at+bytes-n,normal.length).set(directions);
    return out.buffer;
  }
  return {info,neutral:original,positions,directions,colors,uv,textures,hasVertexColors,index,apply,read:()=>structuredClone(recipe),exportGLB};
}
