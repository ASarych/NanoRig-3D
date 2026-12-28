# Skeleton preview geometry size

The full-body preview is procedural and currently has no full-skeleton
GLB exporter; the existing anatomy GLB export is the craniofacial mesh,
not the complete 182-object skeleton. Do not confuse raw geometry
buffers with a compressed GLB, repository size, process RAM or VRAM.

Exact counts measured by reproducing the immutable package-19 tree
`c488476d7ace06707ee16879c7f6a2032086f6bb`,
tree `b9622848ae68b09ee9b724c79cee34c65e9081ca`, without writing
any mesh files:

| Neutral profile | Objects | Vertices | Triangles | Positions bytes | Normals bytes | Indices bytes | Head color bytes | Total raw bytes |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Male | 182 | 943,608 | 1,886,692 | 11,323,296 | 11,323,296 | 22,640,304 | 302,928 | 45,589,824 |
| Female | 182 | 846,496 | 1,692,480 | 10,157,952 | 10,157,952 | 20,309,760 | 269,600 | 40,895,264 |

Position and normal attributes each use three Float32 components per
vertex (12 bytes); the index buffer uses one Uint32 per index, and the
craniofacial color attribute uses four Uint16 components. Other preview
objects use a shared material and no vertex colors. Skin, eye geometry,
textures, CPU working fields, skeleton transforms and object overhead
are excluded. The male raw payload is 45.59 MB (43.48 MiB); the female
40.90 MB (39.00 MiB).

The current assembly exporter also supports a count-only mode
(no generated mesh JSON is stored or returned):
```
node tools/anatomy/export_assembly_witness.mjs --size-only
```
A future mesh optimization should preserve the measured raw source
geometry and named articular/foraminal features as a high-detail
reference, and compare topology, shape and joint-spacing errors under
explicit lower-detail tolerances. A percentage reduction alone is
not an anatomical validation.
