# P49: linked pelvis and thigh exterior, exact physical section pruning

The direct female chart already uses actual torso and independent thigh
raw bone/muscle support. The visible band occurred because two
independently solved thigh and pelvis surface fields differed through
the shared transition. The new model constructs the actual shared
chart, projects its contour into each thigh's physical horizontal
frame, and applies it as a **boundary target**, not a hard skin lower
bound. Smooth weight is anchored at the measured thigh-girth station
and the existing pelvis chart lower boundary. The medial rays are
feathered out to preserve independent leg separation; the AP/lateral
rays share the physical source chart. The original actual bone,
cartilage, muscle support and measured local normal SAT/cutis minima
remain independent hard constraints. Solve the original membrane
again with the exact same precomputed raw support; no postmesh
stretch, extra clothing, body fat removal, or reduction of bone size.
Direct-profile leg membrane uses adjacent physical support rather
than propagating positive residual above an incompatible target
as a hard lower surface along the full limb.

Exact section acceleration: for each finalized immutable mesh,
cache world AABB center and half extents. Skip the indexed triangle
section only if the absolute signed center-plane distance exceeds
the projected half extents (plus numerical epsilon); unindexed
points retain their original slab allowance. All potentially
intersecting triangles still run the identical original algorithm.
This is conservative culling, not approximation or mesh decimation.

## Actual single profile

One direct female 900/600/900 production envelope-only export, quiet
CPU 8m9.784s; earlier P48 full-object export 8m42.410s, not strictly
comparable. No full regression. Actual same anatomical profile and
frame support arrays P48→P49: torso 4416, left arm 2560, left leg
4928, left foot 2752 and shared pelvis 1728 rays, all exactly
0.0 mm maximum difference; all frame center differences 0.0 mm.
This validates that actual inputs were preserved and the AABB
section pruning did not change them in this profile.

Both legs six affected stations, 234 ray targets per side, max
34.668 mm target change; independent actual combined skin has
472112 vertices and 944240 triangles, one connected component,
zero nonmanifold edges. Actual sampled 117673 bone surfaces and
56166 soft tissue surfaces, zero uncovered >3 mm (the P48
head/neck integration is now independently confirmed in an
actual full body path, not merely the local correction).
Cavity unchanged 4939.072 ml, zero selected intrusion. The midline
is unjoined for selected 1749 calf and 1431 thigh probes.

Actual physical exterior convex-tape measurements:
bust 930.834, registered natural waist 685.115 (global min
681.457), max hip 898.068 mm; unchanged from P48. This is not
an exact 900/600/900 fit. The physical registered waist ring
lower support tape remains 670.744 mm, so the healthy geometry
cannot be forced to 600 by a skin operation. Left thigh actual
541.916 → 535.512 mm (source 524.631); suprapatellar
374.410 → 370.838 (source 361.391), calf 380.792 →
378.433 (source 350.356), ankle 214.584 → 213.516
(source 207.241). All 4928 left-leg measured normal-layer
witnesses meet their local minima within .1 mm.

At fixed anatomical Cartesian rays in the emitted mesh, sampled
every 5 mm around crotch, max absolute slope-change hip-center
front .478→.189, outer thigh front .430→.164, outer thigh rear
.635→.395; 90th percentile outer thigh rear .570→.147. Lateral
maximum contour unchanged (1.557), inner thigh rear still large
(.876→.852). These are physical gross contour finite-difference
metrics, not clinical curvature, and do not claim the visible
band has entirely vanished. The residual muscle compartment
contacts and central posterior contour still need anatomical work.

Evidence `p49-pelvic-continuity-witness.json` and
`p49-physical-body-witness.json`. Separately, saved-geometry
VL/VI localization and one-source-plane feasibility experiment
are recorded in LOWER_MUSCLE_COMPARTMENTS; no new muscle
geometry or athlete differential was generated for those.
