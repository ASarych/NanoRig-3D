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
