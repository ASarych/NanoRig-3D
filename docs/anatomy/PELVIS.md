# Pelvic girdle, package 4: measured reference landmarks and geometric generation

## Source and uncertainty
Reynolds HM, Snow CC, Young JW, 1982, [FAA-AM-82-9, Spatial geometry of the
human pelvis](https://www.faa.gov/data_research/research/med_humanfacs/oamtechreports/1980s/1982/198209),
Appendix A point definitions (report pp. 13–24) and Appendix C coordinate
means. The [University of Michigan UMTRI download archive](https://mreed.umtri.umich.edu/mreed/downloads.html)
contains a transcription of those measurements in Reynolds Pelvis Data.txt.
We use only numerical group means (103 selected named coordinate triples),
explicit attribution per the distributor request; **none** of the author's
prebuilt DXF meshes, profile or triangle connectivity is imported. Data are
historic dry-bone articulated specimens, small female / medium male / large
male grouped by overall body size. This is lower-level evidence than the
subject-level fits in preceding packages. Source SHA256 and selected values
are in [pelvis-reference.json](pelvis-reference.json).
```
python3 tools/anatomy/fit_pelvic_reference.py ReynoldsPelvisArchive.zip docs/anatomy/pelvis-reference.json src/pelvisFit.ts
```

The preferred individual-level [Fischer/Mitteroecker data](https://doi.org/10.5061/dryad.2d728)
(CC0-1.0) are currently unavailable anonymously (Dryad page says login required,
API returns 401). The new [spine/pelvis/lower limb landmarks](https://doi.org/10.57745/TJJLD6)
(Etalab 2.0) endpoint returned 503. No coefficients were fabricated to stand
in for either dataset. These remain valuable independent future sources.

## Physical landmark relationships
Convert published axes (X anterior, Y lateral to left, Z superior) to
NanoRig (X lateral, Y up, Z anterior). Average bilateral ASIS (198/201),
PSIS references (192/363), and acetabular hemisphere H-points (189/534)
by mirroring their lateral coordinates. Do not call these values perfect
individual symmetry. Source group means:

| group | BIB reference | ASIS-to-PSIS IBL | vertical extent | H-point x,y,z relative ASIS frame |
|---|---:|---:|---:|---|
| small female | 246 | 142.37 | 180 | 78.5, -53.0, -43.5 |
| medium male | 266 | 158.17 | 206 | 82.5, -65.5, -48.0 |
| large male | 268 | 161.78 | 214 | 82.0, -68.0, -51.0 |

BIB uses largest lateral measured iliac crest reference, not ASIS.
Use independent Goldman physical BIB as exact lateral extent of the landmark
frame. The Goldman conditional IBL is the 3-D distance between ASIS and PSIS.
Solve anterior–posterior scale from that distance using Pythagoras after BIB
scaling; preserve source group's vertical geometry (unfitted). This is
landmark dimensional reconstruction followed by procedural generation, not
deformation of an existing mesh.

A limited group-reference test transfers the medium male group to the held-out
large male group's BIB and IBL: landmark coordinate RMSE 7.515 mm vs fixed
7.880 mm and uniform BIB scaling 7.783 mm. This modest improvement is not
individual-level validation or a claim of causality. There is not a matched
large-female group here. For general female mode the small-female reference's
vertical geometry is still a prior; no invented scaling cross-sex.
Actual CT hip center ratios from [Dandachli et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC2650052/)
were also compared as an alternative (37 hips, APP frame). Their ratio estimates
did not match the FAA group H-points reliably across all groups; in the small
female reference the center discrepancy was ~22 mm with the initial simple
coordinate transfer. We therefore retain the directly measured FAA H-points
rather than assert a universally calibrated CT ratio or a generic fixed
hip spacing. New H-point separation drives actual femoral center positioning.

## Surface generation
Stable IDs left.osCoxae, right.osCoxae, sacrum. Use source-defined sagittal
outer contour and obturator margin landmarks. Generate a clipped 2-D
triangulation of outer minus inner contour, then give it two continuous
surfaces and shared boundary side walls. Lateral shape is interpolated from
named cortical stations rather than a generic surface; the local wall is a
proxy based on distances between paired medial/lateral iliac crest measurements.
The acetabular cup is an open spherical concavity in the lateral surface,
with internal diameter target from Goldman AcH and continuous medial wall.
Real 3-D socket shape, cartilage, cup orientation and femoral contact are
not calibrated; the single-sagittal-projection representation cannot capture
all folds. Sacrum separate geometry is built by connecting measured anterior/
posterior and alar points; package 19 replaces this initial solid proxy
with a branching neural canal, 16 foramina, hiatus and distinct coccyx.
See [SACRUM_COCCYX.md](SACRUM_COCCYX.md).
No part of a pre-existing triangulated model is stretched, copied or imported.

Initial volumetric fan constructions produced unintended tunnels. Their geometry
was rejected, not cleaned by deleting islands. The direct clipped silhouette
extrusion prevents thin-shell voxel aliasing on the hip bones; its single
opening is intentionally generated from the obturator contour. The sacrum
remains volumetric and uses centerline connections from the observed station
coordinates, no detached island suppression.

CPU validation: exact ASIS–PSIS distance and lateral crest breadth across 54
combined body controls; 108 independent os coxae meshes all connected and
closed with Euler characteristic 0 (one through-hole); generated outer breadth
within 2 mm of target. The original six sacrum proxies were connected with Euler 2; the
current anatomical sacral regression instead requires Euler -32. These
are geometry/topology checks, not anatomical surface accuracy or
collision tests. Preview in studio shows the pelvis, sacrum and coccyx
only when skeleton mode is requested; skin preview remains separate.

Proximal-femur package update: [HIP.md](HIP.md) now distinguishes the
independent AcH opening-height reference from the spherical cavity
depth radius max(AcH/2,FHD/2+4.19), driven by the 223-radiograph
apical JSW observation and actual new spherical head. Hip offset
and the source-conditioned neck are generated as one bone.
Actual point/triangle clearance is checked, not assumed.

Current package-20 cross-bone articulation and independent global witness: [ARTICULATION.md](ARTICULATION.md). Earlier local measurements and their limitations above remain provenance; global contact status is [ASSEMBLY.md](ASSEMBLY.md).

P29 small-joint and pelvic cartilage extension: [source and validation details](SMALL_JOINT_CARTILAGE.md).
