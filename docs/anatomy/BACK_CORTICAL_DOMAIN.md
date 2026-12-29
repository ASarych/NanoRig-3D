# P53 candidate: cortical domain inside the transported posterior field

Base: P52 actual receipt 411ff0788c0fc28196d40e814a2933a869de6c87.
No new human geometry is generated at this source checkpoint.
P52 improved measured lumbar MF volume and continuity; its actual
cortical contact residual must not be hidden by computing new skin.

## Existing actual P52 localization

Independent 180-probe sparse triangle parity/depth on each direction
of four specific saved P52 pairs, not another body generation.
L5/MF 28 muscle vertices inside bone, of which 20 are >1 mm
from an original source axial station; worst depth 6.485 mm at
(15.444,925.343,-43.931) mm, 3.156 mm from nearest source y.
L4/MF 30, of which 26 are >1 mm from original y; however the
worst 6.098 mm is at y=946.293, effectively **exactly on** the
original L4 station. Sacrum/MF and sacrum/ES also show primarily
between-section residuals. This rules out a merely axial-density
correction: the transported chart must account for actual cortical
occupancy between source axial **and angular** rays, not just enforce
an inner/outer interval at original measured coordinates.

At both saved worst points, the existing actual generated cortical
triangle mesh's direct radial intersections give occupied intervals.
L4 radius 29.785 mm lies within [0,36.552] mm; L5 radius 37.660 mm
lies within [29.015,48.108] mm. Thus the exact current cortical
geometry has the obstacle; it was not represented as a hard field
constraint throughout P52's reconstruction. The new protected mask
computes [0,36.873] and [28.583,48.442] respectively at those exact
old points. Both would be forbidden **at those sampling positions**.
This is not a verification of a new human mesh.

## Candidate generation

Keep the original source measured axial/angular grid, positive
muscle intervals and actual cortical source identities. The additional
grid is numerical contact sampling, not an invented anatomical source.
Interpolate same-part radial bands using monotone correspondence by
the source radial centers, never the potentially discontinuous
current cortical shift. Unmatched source branches taper into an
adjacent unoccupied source sample; no artificial connection across
two separately measured radial layers.

Regenerate current physical chart samples inside source cells:
axial max spacing 2.2 mm; angular subdivision uses the actual
current occupied radial arc with a target <=1.45 mm (record realized
spacing). Intersect the **actual current indexed cortical/cartilage
and prior neighboring deep meshes** independently at the exact
interpolated physical section. Triangle normals are retained for
a local normal-based ray clearance at the existing numerical
0.32 mm bone/0.22 mm tissue reserve, capped conversion near tangency.
This is geometric clearance, not measured fascia thickness or a
guarantee of exact normal separation on curved triangles.

The actual cortical interval union is an independent obstacle in
the transported radial field, max(tissueSigned, -obstacleSigned),
before tetrahedral boundary extraction. Interpolated muscle intervals
do not silently cross it; actual earlier source-radial occupied
tissue also masks adjacent later intervals. A near-neighbor empty
chart sample receives the hard cortical field so a terminal cap
does not lose the obstacle. Keep raw interval centers as the
transport coordinates; subtracting cortex does not create a shifting
coordinate base/fake bulge. The existing whole Riem and lumbar
MRI volume corrections operate on the **emitted masked meshes**;
feasibility loss and quadrature-clipped amount are reported rather
than moving bone or re-scaling final mesh.

All MF and ES constituents use the common protected field; thin
rhomboid/levator and superficial lat/trap keep the existing P52
generator. Their residual contact limits remain separate tasks.
Exact same physical subcell grid uses a cached real cortical
interval field during the second coupled volume correction, instead
of re-intersecting thousands of identical rays. If refinement grid
actually changes, recalculate only the requisite new domain.
Finite sampling/triangulation is still not a guarantee of exact
Boolean disjointness; actual witness required.

## Source/analytic verification only

- Existing P52 mesh: four targeted localized pairs, no new model.
- Analytic protected radial band: one raw interval cut by a true
  continuous forbidden interval emitted exactly two closed components,
  1,720 vertices / 3,432 triangles, 0 non-two-incident edges and
  0 mesh vertices in the protected core. No claim of clinical shape.
- Analytic actual cube situated **between** original source stations:
  protected interval [26.68,35.32] at y=4 and 6; active masks also
  preserved at unoccupied terminal y=20, preventing an unprotected cap.
- Cache fixture: 363 actual ray evaluations initially, second
  identical refinement 0 new, 363 reused; exact masks equal.
- TypeScript typecheck passed. No actual P53 human generation, no
  full regression or GPU. Detailed existing source localization and
  analytic receipt in p53-cortical-domain-prior.json.

Next verification, if explicitly authorized: exactly one local
left posterior production witness for the same female direct profile;
compare actual L4/L5/sacrum contact and whole/region volumes and matched
physical support triplets. Do not launch a new full exterior generation
until the contact and physical continuity stage is acceptable. P52's
deltoid/lat contact and lateral x45 roughness remain known unresolved.

## Actual P53 unilateral receipt (one authorized witness)

Elapsed 244.874 s, quiet CPU, no full model or second generation.
Actual independent source-conditioned regional volumes:
MF 84.177/84.697 ml lumbar (−.61%), total 159.84/161.68 ml
(−1.14%); ES 192.323/193.617 ml lumbar (−.67%), total
368.45/371.98 ml (−.95%). The stricter existing generic 1%
whole-volume numerical target is not satisfied by MF in this profile.
Actual dense domain 322 axial ×262 angular rays from 99×193 original
source samples; realized maximum angular physical step 1.442 mm.
41,568 evaluated cortex ray intervals reused exactly during the
identical-grid second volume correction (zero fresh evaluations).
Source quadrature cortical/adjacent masking removes ~4.28 ml MF,
~5.83 ml ES before emitted-volume correction; not an exact
Boolean overlap volume.

Actual closed topology: MF 322,136 vertices/644,504 triangles,
ES 447,706/895,480. Each has zero non-two-incident edges; main MF
component 320,278 vertices (99.42%); four largest ES 438,526
(97.95%). Many tiny components remain after cortical masking,
not individual anatomically verified fascicles. Combined
769,842 vertices vs P52 188,378: increased geometric weight is
an explicit cost, requiring later topology-preserving optimization.

Independent actual contact sampling:

| Scope | P52 | P53 |
| --- | ---: | ---: |
| Bone/layer probes >0.1 mm | 159/12,678 | 38/12,727 |
| Worst bone depth | 6.485 mm | 1.670 mm (C3/MF) |
| Muscle/muscle probes | 34/2,923 | 30/2,995 |
| Fascia/soft probes | 10/320 | 7/320 |

Identical **specific** pair protocol (180 probes in each direction,
new mesh sample positions may differ): L5/MF 31/360→4/360,
max 6.485→0.185 mm; L4/MF 45→8/360, max 6.098→0.551 mm;
sacrum/MF 24→6/360, max 3.229→1.400 mm; sacrum/ES 10→2/360,
max 1.086→.731 mm. Strong localized improvement, not a
claim that all actual surfaces are disjoint.

Matched identical 3-mm deep support triplets x45 P95 sagitta
25.764→15.167 mm (55); x59 3.004→2.555 (29). Fascia x59
3.083→.890 (38), but x45 worsens 9.992→16.069 (60).
The sampled P53 posterior supports are inside the historical
P51 skin by at least ~9.13 mm on the measured x15–75 rays;
this is an old-surface comparator, **not** an actual P53 skin
coverage result. No new exterior is claimed. Deltoid/latissimus
contact still dominates the muscle/muscle sample (7.823 mm max);
the physically separate distal tendon/attachment needs its own
source-conditioned shoulder route.

Full compact numeric witness: p53-back-actual-receipt.json.
No preview image or generated mesh is committed. The next coherent
stage is the actual independent LD/TM humeral footprint and
posterior axillary tendon path; then local posterior fascia/skin
continuity and density can be addressed from the verified deep
domain without flattening real anatomy.
