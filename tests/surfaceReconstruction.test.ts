import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { reconstructSurface } from "../src/surfaceReconstruction.ts";

const cube = {
  positions: new Float32Array([0,0,0, 1,0,0, 1,1,0, 0,1,0, 0,0,1, 1,0,1, 1,1,1, 0,1,1]),
  indices: new Uint32Array([0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7])
};

function assertClosedCube(p: Float32Array, t: Uint32Array) {
  const edges = new Map<string, number>();
  let volume = 0;
  for (let i=0;i<t.length;i+=3) {
    const a=t[i], b=t[i+1], c=t[i+2];
    assert.ok(a!==b && b!==c && a!==c);
    for (const [u,v] of [[a,b],[b,c],[c,a]]) {
      const key = [Math.min(u,v),Math.max(u,v)].join(":");
      edges.set(key,(edges.get(key)??0)+1);
    }
    const x=a*3,y=b*3,z=c*3;
    volume += (p[x]*(p[y+1]*p[z+2]-p[y+2]*p[z+1]) +
      p[x+1]*(p[y+2]*p[z]-p[y]*p[z+2]) +
      p[x+2]*(p[y]*p[z+1]-p[y+1]*p[z]))/6;
  }
  assert.ok(edges.size>0);
  for(const count of edges.values()) assert.equal(count,2);
  assert.ok(volume>0.8 && volume<1.2, String(volume));
  for(let i=0;i<p.length;i+=3) {
    const xyz=[p[i],p[i+1],p[i+2]];
    assert.ok(xyz.every(v=>v>=-0.05 && v<=1.05));
    assert.ok(Math.min(...xyz.map(v=>Math.min(Math.abs(v),Math.abs(1-v))))<0.05);
  }
}

test("reconstructed cube is closed, outward oriented and near source", () => {
  const mesh = reconstructSurface(cube, 24);
  assertClosedCube(mesh.positions, mesh.indices);
});

test("native CUDA reconstructor matches closed manifold cube invariants when built", (t) => {
  const exe = resolve("native", "adaptive_surface.exe");
  if (!existsSync(exe)) { t.skip("native/adaptive_surface.exe not built"); return; }
  const dir = mkdtempSync(join(tmpdir(), "nanorig-adc-"));
  try {
    const inPath = join(dir, "cube.smesh"), outPath = join(dir, "out.smesh");
    const hdr = Buffer.alloc(8);
    hdr.writeUInt32LE(cube.positions.length / 3, 0);
    hdr.writeUInt32LE(cube.indices.length / 3, 4);
    writeFileSync(inPath, Buffer.concat([hdr, Buffer.from(cube.positions.buffer), Buffer.from(cube.indices.buffer)]));
    execFileSync(exe, [inPath, outPath, "--res", "32", "--target-tris", "24", "--smooth", "0"], { stdio: "pipe" });
    const raw = readFileSync(outPath);
    const nv = raw.readUInt32LE(0), nf = raw.readUInt32LE(4);
    const pos = new Float32Array(raw.buffer, raw.byteOffset + 8, nv * 3);
    const idx = new Uint32Array(raw.buffer, raw.byteOffset + 8 + nv * 12, nf * 3);
    assert.equal(nf, 24);
    assertClosedCube(pos, idx);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("invalid mesh and resolution are rejected", () => {
  assert.throws(()=>reconstructSurface(cube,0));
  assert.throws(()=>reconstructSurface({...cube,indices:new Uint32Array([0,1,99])}));
});
