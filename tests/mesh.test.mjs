// node --test tests/mesh.test.mjs (Node 24)
import assert from 'node:assert/strict';
import test from 'node:test';
import {cleanMesh} from '../src/mesh.ts';

function fixture(){
  const arrays=[new Float32Array([-1,0,0,1,0,0,0,1,0]),new Float32Array([0,0,1,0,0,1,0,0,1]),
    new Uint16Array(12).fill(65535),new Uint16Array([0,1,2])];
  let size=0;
  const bufferViews=arrays.map(a=>{
    const byteOffset=size;
    size+=a.byteLength;
    return {buffer:0,byteOffset,byteLength:a.byteLength};
  });
  const json={asset:{version:'2.0'},nodes:[{mesh:0}],scenes:[{nodes:[0]}],scene:0,
    meshes:[{primitives:[{indices:3,attributes:{POSITION:0,NORMAL:1,COLOR_0:2}}]}],
    buffers:[{byteLength:size}],bufferViews,
    accessors:['VEC3','VEC3','VEC4','SCALAR'].map((type,i)=>({
      type,count:3,bufferView:i,componentType:i<2?5126:5123,normalized:i===2
    }))};
  const txt=JSON.stringify(json), n=(txt.length+3)&~3;
  const buf=Buffer.alloc(28+n+((size+3)&~3));
  [0x46546c67,2,buf.length,n,0x4e4f534a].forEach((v,i)=>buf.writeUInt32LE(v,i*4));
  buf.write(txt.padEnd(n),20);
  buf.writeUInt32LE(buf.length-28-n,20+n);buf.writeUInt32LE(0x004e4942,24+n);
  arrays.forEach((a,i)=>buf.set(new Uint8Array(a.buffer),28+n+bufferViews[i].byteOffset));
  return buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length);
}

test('static GLB edits are absolute, reversible and survive export',()=>{
  const mesh=cleanMesh(fixture()), base=mesh.positions.slice();
  assert.equal(mesh.info.quality.open,3);
  const edit={moves:[[0,1,0,.1,.1,.1,0,0,.1]]};
  mesh.apply(edit);
  assert.ok(mesh.positions[8]>.09);
  const updated=cleanMesh(mesh.exportGLB());
  mesh.apply(edit);
  for(const k of ['positions','directions','index','colors']) assert.deepEqual(mesh[k],updated[k]);
  mesh.apply({});
  assert.deepEqual(mesh.positions,base);
});

test('reject broken files and invalid edits without modifying the mesh',()=>{
  assert.throws(()=>cleanMesh(fixture().slice(0,-1)));
  const mesh=cleanMesh(fixture()),base=mesh.positions.slice();
  for(const edit of [{foo:1},{head:2},{width:NaN},{moves:[[0]]}]){
    assert.throws(()=>mesh.apply(edit));
    assert.deepEqual(mesh.positions,base);
  }
});

test('PBR-textured GLB with TEXCOORD_0, embedded PNG and uint32 indices survives edit and export',()=>{
  // Minimal valid 1x1 PNG bytes
  const png=Uint8Array.from([
    0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a,0x00,0x00,0x00,0x0d,0x49,0x48,0x44,0x52,
    0x00,0x00,0x00,0x01,0x00,0x00,0x00,0x01,0x08,0x02,0x00,0x00,0x00,0x90,0x77,0x53,
    0xde,0x00,0x00,0x00,0x0c,0x49,0x44,0x41,0x54,0x08,0xd7,0x63,0xf8,0xcf,0xc0,0x00,
    0x00,0x03,0x01,0x01,0x00,0x18,0xdd,0x8d,0xb0,0x00,0x00,0x00,0x00,0x49,0x45,0x4e,
    0x44,0xae,0x42,0x60,0x82
  ]);
  const arrays=[
    new Float32Array([-0.5,0,0, 0.5,0,0, 0,1,0]),
    new Float32Array([0,0,1, 0,0,1, 0,0,1]),
    new Float32Array([0,0, 1,0, 0.5,1]),
    new Uint32Array([0,1,2]),
    png
  ];
  let size=0;
  const bufferViews=arrays.map(a=>{
    const pad=(4-(size&3))&3; size+=pad;
    const byteOffset=size; size+=a.byteLength;
    return {buffer:0,byteOffset,byteLength:a.byteLength};
  });
  const totalBin=(size+3)&~3;
  const json={
    asset:{version:'2.0'},nodes:[{mesh:0}],scenes:[{nodes:[0]}],scene:0,
    meshes:[{primitives:[{indices:3,material:0,attributes:{POSITION:0,NORMAL:1,TEXCOORD_0:2}}]}],
    materials:[{pbrMetallicRoughness:{baseColorTexture:{index:0},roughnessFactor:0.6,metallicFactor:0.1}}],
    textures:[{source:0}],
    images:[{bufferView:4,mimeType:'image/png'}],
    buffers:[{byteLength:totalBin}],
    bufferViews,
    accessors:[
      {type:'VEC3',count:3,bufferView:0,componentType:5126},
      {type:'VEC3',count:3,bufferView:1,componentType:5126},
      {type:'VEC2',count:3,bufferView:2,componentType:5126},
      {type:'SCALAR',count:3,bufferView:3,componentType:5125}
    ]
  };
  const txt=JSON.stringify(json), n=(txt.length+3)&~3;
  const buf=Buffer.alloc(28+n+totalBin);
  [0x46546c67,2,buf.length,n,0x4e4f534a].forEach((v,i)=>buf.writeUInt32LE(v,i*4));
  buf.write(txt.padEnd(n),20);
  buf.writeUInt32LE(totalBin,20+n);buf.writeUInt32LE(0x004e4942,24+n);
  arrays.forEach((a,i)=>buf.set(new Uint8Array(a.buffer,a.byteOffset,a.byteLength),28+n+bufferViews[i].byteOffset));
  const glb=buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length);

  const mesh=cleanMesh(glb);
  assert.equal(mesh.info.hasTextures,true);
  assert.equal(mesh.info.hasUV,true);
  assert.equal(mesh.info.hasVertexColors,false);
  assert.deepEqual(Array.from(mesh.uv),Array.from(arrays[2]));
  assert.deepEqual(mesh.textures.baseColor.bytes,png);
  assert.equal(mesh.textures.roughnessFactor,0.6);

  mesh.apply({height:0.2});
  const re=cleanMesh(mesh.exportGLB());
  assert.equal(re.info.hasTextures,true);
  assert.equal(re.info.hasUV,true);
  assert.deepEqual(re.textures.baseColor.bytes,png);
  assert.deepEqual(re.positions,mesh.positions);
  assert.deepEqual(re.uv,mesh.uv);
});

