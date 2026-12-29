# P54 candidate: separate cortical shoulder insertions and true LD terminal route

Base: validated local P53 0659eaf3227642d5a8d3406ca2a9cbf3bdb866b6.
P53 resolved the major lumbar inter-section cortical penetrations,
while the remaining highest upper-back muscle contact was the
latissimus dorsi (LD) with deltoid. Do not inflate the outer skin,
move the humerus, or push LD superficially across deltoid.

## Actual existing model and donor observations

The saved P52 model assigned **the same** LD and teres major (TM)
insertion vertex [161.81,1253.42,-14.47] mm. It left its actual
upper sheet end near [169,1249,-49] mm, a ~35.6 mm gap to that
insertion, whereas the original BodyParts3D donor numeric sheet
end is only 6.49 mm from its measured source insertion.
A focused actual old P52 deltoid contact sample found 34/72 LD
vertices inside deltoid, worst 8.248 mm at [174.00,1249.11,-54.18],
the terminal source row. P53 still has 7.823 mm maximum LD/deltoid
contact. This is a terminal registration/attachment problem,
not excess whole latissimus muscle volume.

Primary quantitative evidence:
- Moatshe et al. 2018, 10 nonpaired fresh-frozen adult shoulders
  (5F/5M, mean age 52, range 33–64), coordinate-measured actual
  landmarks and attachment footprints.
  [DOI 10.1016/j.arthro.2017.08.301](https://doi.org/10.1016/j.arthro.2017.08.301).
  LD within medial side of bicipital groove, footprint length
  37.1 mm/area 113.2 mm², center to lesser/greater tubercle
  47.5/50.0 mm and deltoid center 58.5 mm. TM medial to the
  groove, length 35.7 mm/area 131.5 mm², distances 58.8/61.1/49.4.
  PM lateral to groove, length 46.0 mm/area 148.4 mm², center
  distances 61.5/61.0/43.5. Pair center distance LD/TM 15.7,
  LD/PM 17.8, TM/PM 16.4 mm; the 4.4 mm LD/TM **perimeter**
  gap is not a center distance.
- Dancker et al. 2017, 28 shoulders from 14 elderly donors
  (6F/8M, mean age 87), distinct LD groove and TM crest
  footprints; Table 1 LD length 36.5±8.0, maximum width
  3.7±1.2 mm, area 94±37 mm²; TM length 42.4±8.7, width
  7.4±2.5, area 187±89. Proximal LD border 12.1±7.3 mm
  proximal to TM's; gap 4.4±1.7, caudocranial overlap
  24.4±12.4. Use Table 1, not the abstract's TM length
  conflating 49.6 mm tendon-cartilage distance.
  [DOI 10.1111/joa.12593](https://doi.org/10.1111/joa.12593).
- Goldberg et al. 2009, 12 cadaveric dissections, LD distal
  tendon mean width 33 mm and length 73 mm.
  [PMID 19377654](https://pubmed.ncbi.nlm.nih.gov/19377654/).
  Separate tendons most common, variable fascial links.

BodyParts3D v3 single donor, Database Center for Life Science,
CC BY 4.0. Two exact official archive ZIP ranges for LD FMA13359
and TM FMA32552, 1,064,227 compressed bytes; LD checksum matches
P27. Actual retained humerus FMA23131, scapula FMA13396. The
new source receipt contains original CRC/SHA and source numeric
normal-plane sections, not the source surfaces. Extracted all
7/7 LD terminal normal sections and 14/15 TM sections. Source
LD terminal contractile/tendon split at source Y=1234.020654 mm,
source measured centerline 73 mm from source insertion, not an
arbitrary row or inference from a single outer radius. Terminal
section widths ~9.0–31.3 mm, thickness ~3.4–8.1 mm over the
donor's final 73 mm. The actual donor centerline is described
relative to the actual humeral axial/circumferential cortex and
the source insertion, not the donor absolute arm posture. A
negative ~1 mm donor offset near one section is an explicit
segmentation discrepancy; do not transfer cortical penetration.

## Candidate runtime

The current generated humeral bicipital groove and tuberosities
(P15) are retained. Solve LD/TM/PM **independent** insertion
centers on its actual indexed cortical sections. Distances to
actual tuberosity proxies and current deltoid insertion plus
measured pair distances and medial/lateral anatomical ordering
constrain the candidates, with longitudinal/width scaling
explicitly conditioned on the actual humeral geometry. Absolute
source cohort means and cross-cohort scale are priors, not a
population-fitted individual footprint map. Beyond the actual
modeled proximal excavation, groove direction is an explicit
distal anatomical continuation prior on actual shaft cortex.
Record any incompatible residual. Embed the chosen surface
point into the real cortical triangle by subdivision if needed:
no existing cortical vertex or bone shape is moved and the exact
attachment-vertex contract is retained. Footprint areas/lengths
are measured; elliptical equivalent width is a geometric
representation, not a measured tendon thickness.

TM regrows from 14 actual numeric source sections between
actual scapular and distinct medial humeral attachments. Distinct
PM anchor remains lateral to groove. LD broad contractile sheet
stops at the source donor tendon-length transition; target
muscle volume remains the independent Riem predictor; deltoid
is an actual **outer ceiling**, never superficial support that
pushes LD outside it. Preserve infeasible cells as reported
missing support rather than forcibly fitting an overlapping
terminal sheet. New distal tendon is a separate broad ribbon
whose start comes from the actual emitted belly cap, not an
unused source-grid node; broad spinal/fascial origin is not a
fictitious isolated tendon rod. Its source relative humeral
route, donor section width/thickness/rotation and actual
footprint determine a continuous centerline constrained by
current bone, cuff/teres and actual overlying deltoid. The
cap follows the actual cortical footprint with a sampled
surface subdivision. Record route length, unavailable path
stations and sampled contact residuals. New tendon contributes
to actual torso/arm support and future body coverage.

Actual exact LD/TM/PM attachment vertex, generated volumes,
topology, actual tendon/bone/muscle contacts and P53 lumbar
continuity still need **one** local production P54 witness
under the user's express authorization. Typecheck is not
a final contact/visual pass. No full exterior or old regression.

## P54-1 actual witness: partial, route NOT accepted

Source checkpoint `fcb79cd49e68cdbf8956c0ba9bb81ade4c0eddb3`.
One left-posterior geometry run 225.264 seconds; initial syntax-only
failure was corrected before geometry ran. Exact saved compressed
witness SHA256 `f37492f58f276920a3b40d453ac1a015d3b9f0d64204f73d3a6bcfc5a66d0a93`.
Independent actual mesh confirms three exact cortical vertices,
three distinct centers separated by 15.841 / 19.695 / 14.742 mm
(LD/TM, LD/PM, TM/PM), unchanged closed humerus topology 21085
vertices / 42166 triangles. Five independently closed terminal meshes.
LD belly 253.814/253.814 mL, TM 15.973/15.973 mL, PM
184.547/184.547 mL. LD belly/deltoid 0/10 overlapping-AABB probes,
but LD tendon/deltoid 32/240 max 15.072 mm, tendon/humerus 10/240
max 5.118 mm. The distal route is **not accepted**: length 263.880 mm
vs source-scaled 93.440 mm and actual start-end chord 82.073 mm;
11/26 unresolved samples, max local conflict 11.089 mm. The first
six transitions jump 23–41 mm, a failed independent per-station
choice rather than an anatomical tendon path. The horizontal belly
cap span was also incorrectly applied as a tendon-normal diameter.
These are numerical/registration errors, not new anatomy evidence.
P54 actual receipt records the complete measured-local scope.

## P54b global route witness

Source local checkpoint `d6a74d1ab54872b8677b43378cd4b7ab132b2e1d`.
One new **tendon-only** calculation on the unchanged saved P54
bones and soft tissues, 29.917 seconds. Source normal ribbon width
21.405 mm and thickness 6.393 mm at the musculotendinous junction;
the horizontal muscle cap is reported separately. A global route
candidate graph with measured-source and chord seed, actual obstacle
intervals, physical step and turn penalties replaces isolated greedy
station decisions. Actual length 105.669 mm (previous 263.880),
source reference 93.440 mm, residual route samples 2/26 (previous
11), max local conflict 1.619 mm (previous 11.089), max route step
10.080 mm (prior 41.1). Actual tendon topology 450V/896T, one closed
component. Independent contact with deltoid 9/197 max 2.462 mm
(previous 32/240 max 15.072); no sampled intersection with scapula,
infraspinatus, serratus anterior or pectoralis major. Residual actual
humerus contact 10/240 max 4.602 mm, teres major 9/240 max 1.682
and its distal tendon 27/40 max 1.667. These are not accepted as
anatomical disjointness; the next constrained terminal surface must
include neighboring tendon geometry and current cortical curvature.

## P54c accepted local terminal boundary and deltoid support

Source local checkpoint `e44b580a9664520417a73e7dbff7c3364b5d1e5a`.
One actual two-surface calculation 58.342 seconds, no regeneration
of the underlying saved bones/other muscles. Initial missing named
export failed before geometry and was corrected. P54b's actual
cortex hits were located at ordinary terminal rings 19–21, not the
already conforming cortical cap; the deltoid covered that cap.
P54c uses 92×32 dense source-generated ring constraints against
actual humeral cortex (203 moved nodes, max 5.135 mm) and includes
actual neighboring TM tendon in route obstacles. The deltoid is a
physical overlying compartment, regenerated on its actual underlying
routed LD terminal support after the first provisional sector, not
an independently expanding cap through another attachment.

Actual independent sampled contacts for LD tendon:
- humerus 10/240 max 4.602 mm → **0/240**;
- deltoid 9/197 max 2.462 mm → **0/240**;
- scapula/infraspinatus/serratus/TM minor/PM sampled penetration all 0;
- unresolved TM belly 10/240 max 1.595 mm and TM distal tendon
  30/57 max 1.639 mm remain; the latter still uses a generic local
  rod and is explicitly not accepted as anatomically resolved.
Route length 105.669 mm vs source-scaled 93.440 mm (13.1% excess),
2/26 residual candidate probes, closed terminal mesh 3010V/6016T,
0 non-two-incident edges, one component. Deltoid 5880V/11756T,
252.977329/252.977330 mL. No full-body or exterior regeneration in
this package; other shoulder pair contacts persist. The accepted
scope is the verified local LD cortical/deltoid boundary improvement
and exact separate cortical centers; not complete shoulder anatomy.
