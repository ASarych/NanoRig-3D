# P50: anatomical cortical-centric vastus layers

Persistent actual VL/VI penetration on shared planes P46/P49 is not
a longitudinal interpolation artifact. The previous VI non-star
donor slices at fractions .4301 and .4928 were rejected and replaced
by a convex ellipse; subsequent entire-section translation away from
cortex placed VI and VL source centers only 10.47 mm apart on the
actual 168 mm plane. Keeping their false filled ellipse and just
loosening packing tolerances would not solve the anatomical issue.

Primary source: [Vivekanandan & Usman, UM 2026](https://doi.org/10.22452/RD/5T6TZ7),
CC BY 4.0, one adult male donor, same archive as existing P22
quantitative lower shape. Archive metadata 61,109,803 bytes,
MD5 d7f066d2fd3fc21c21f64ad3d5a985fd; official Dataverse file 596.
Only five exact HTTP byte-range members needed (9,742,167 compressed
bytes): source VI, VL, femur, femoral head/tibial cartilage frame
landmarks. Member CRC and SHA256, ZIP central directory SHA256 and
archive metadata are documented in `um-vasti-cortical-bands.json`.
No source vertices or STL are vendored. The source frame exactly
follows the established UM source protocol.

Around the actual source femoral cortical transverse centroid,
record every radial interval of both muscles at 96 angles across
60 common anatomical planes. VI has 58 nonempty rows; mean
area reconstruction error 0.420%, max 7.283% (small terminal row
residual included); VL 60 rows, mean .251%, max 1.805%.
At corresponding fraction .45753 VI source slice 2510.80 mm2,
radial 2508.91 mm2; VL 2853.63 vs 2846.71 mm2. VI surrounds the
source cortex across 67/96 rays rather than filling a star about
a displaced muscle center. Source VI/VL both present at 1664 rays,
VI is interior in all; source segmentation contact overlaps
up to .472 mm are not treated as accepted physical intersection.
Only one secondary interval per source ray was found in VI; the
largest interval representation omits at most .725% of a row's
radial occupied area, with all original intervals retained in
source evidence. No secondary gap is filled. VL has zero
secondary interval. At distal stations VI's angular runs can
remain separate rather than making a full tube.

Runtime: register current measured independent femur length and
actual section cortex positive-ray support, including the actual
section centroid and local area scale. Generate inner and outer
surfaces of VI and VL from source cortical gap and thickness,
respecting actual cortex and the measured source inter-layer gap
where both exist. As VI's actual solved volume changes, its outer
boundary directly registers the overlying VL layer; VL volume
is solved independently from its source-conditioned target.
Use existing actual entheses and distinct tendons. No postmesh
rescale, no inflated ellipse. Numerical .45 mm cortical and .25
mm interlayer gap are conservative geometry clearances, not clinical
population fascia thickness. The source contours are quantitative
single-donor constraints; individual variation and joint pose are
still limitations. Adjacent generic muscles see the actual
nonconvex band slice loops as tissue obstacles, not their convex
hull filling the underlying cortex. Existing numerical acceptance
thresholds are not waived. Future packing tags expose each actual
axial station and rejection cause.


## Actual P50 lower-side validation

One real production left lower generator, direct female 900/600/900,
1m52.754 s quiet CPU. TypeScript lint PASS. Independent actual
contact sampling 30.095 s; no repeated full body or sport
profile generation. Actual VL target/volume
449.664907/449.664903 ml, VI 398.951843/398.951840 ml.
Both one closed component, zero nonmanifold edges; VL 3704
vertices / 7404 triangles; VI 5688 / 11372. 1664 paired actual
source angular nodes, maximum VL relative layer shift 1.590 mm.
Thirty modeled lower muscles, max absolute relative volume
residual .2962%. Source-direct layers are not generic packed
ellipses and have no per-station fallback.

Actual selected triangle-probe VL/VI mutual penetration: prior
P46 50 hits up to 18.8667 mm, now 0/160 >0.1 mm. Both respective
actual femoral cortex pairs 0/160. This is selected adaptive
probe evidence, not exact Boolean intersection. The all-lower
selected muscle/muscle ratio is 1272/15696 (8.103%), vs P46
1182/14939 (7.912%); bone/muscle 94/7024 vs 90/6991.
These different adaptive probe denominators preclude a paired
global count comparison. Worst remaining overall muscle overlap
13.930 mm at Iliacus/Psoas major, and new direct sheets retain
substantial neighbor contacts at gluteus/TFL, short biceps,
rectus and vastus medialis. Do not claim complete collision-free
anatomy. Exact actual station rejection/acceptance tags for
remaining generic groups are persisted: 303 accepted, 120 area,
207 source-shape-change, 27 neighbor-center, zero obstacle-center
out of 657 recorded muscle/station entries. This verifies the
specific severe VL/VI source-representation fault without
discarding honest remaining work. Current exterior profile remains
pending the next coherent body/whole-back preview; no new full
body result is claimed in this package.

Evidence: `p50-vasti-actual-witness.json`.
