# P42: one physical pelvis/upper-thigh chart, not competing shells

P41 corrected stance and the independent skin bound, but still produced
visible lateral/posterior ridges where independently solved torso and leg
shells were combined. Actual P41 ring geometry demonstrates the cause:
central torso lateral outer support at y=818/839/860 mm was 162.2/148.8/
153.6 mm; its skin 167.0/157.4/160.7 mm, and the independently generated
upper leg at y=809/794/780/765 mm had its own skin lateral extent 169.2/
166.9/161.8/157.0 mm. Overlapping radial charts and endcap fields create
competing contours. A smooth-min union alone cannot solve a shared source
anatomical contour. Muscle and cortical support must remain physical.

Use the exact already published HRA female atlas numeric source
`female-skin-reference.json`, CC BY 4.0, with 49 connected axial source
section sizes from the living protocol reference above source crotch to
superior crest plus transition. Preserve independent source normalized
angular shape, which is contained in `femaleSkinFit.ts`. Register source
crotch / hip / crest to current actual anatomical/living reference locations.
Absolute breadth and depth remain the current conditional living dimensions,
not source size or mesh scaling. This is one reference's exterior shape,
not a population or individual anatomical measurement.

On each current horizontal chart plane, interpolate actual separate torso
and bilateral upper-leg support polygons. Each central ray uses the furthest
positive boundary of these independently generated physical structures.
The union is used **before** solving skin, not as a post-extraction mask.
The independently source-shaped target is solved by the same physical
normal SAT/cutis lower bound, including the previously registered gross
lower anterior pelvis reference. Stronger whole-chart tension with the
physical source curvature spans the junction. Solve the requested hip tape
in the unified chart within actual support bounds. Blend chart and original
physical fields only from crotch+10 to crest+20 mm, with smooth transition
weights, preserving independent arms and legs elsewhere. No final triangular
mesh is deformed; both fat and skin fields are calculated. Legacy and male
profiles are unchanged for this source-specific chart.

One targeted local diagnostic reused the actual emitted P41 torso and left
leg support rings (right mirrored for this approximate local check, not a
second measured person). Source chart hip proxy 898.99 mm vs requested 900,
true radial lower-bound tape 862.77 mm, maximum support residual 0 mm.
This is not yet the actual globally extracted mesh. The initial chart
sampled 30 stations, including a nearly duplicated boundary sample;
final implementation excludes grid stations within 3 mm of independent
physical anchor planes to maintain numerical spacing. Final body measurements
and visual evidence must be recorded after actual extraction.

P41 also identified two tiny detached positive skin components (14 vertices
and extents below one 5 mm coarse grid cell) near a foot; neither contained
sampled routed tendon vertices. P42 removes only an isolated negative coarse
grid node below the ankle, disconnected in all 26 neighbor directions,
when no actual inner/fascial field supports it. This is a source-field
numerical repair before extraction, not blanket deletion of positive mesh
components. Record coordinates/count and preserve any supported island.

## Actual P42 extracted mesh (source tree ebb312bf)

One adult female direct profile, request 900 / 600 / 900 mm, measured
from horizontal convex tape on the actual extracted surface. No clothing
geometry (color-only mask), unchanged neutral pose and mass:

| Actual witness | P41 | P42 |
|---|---:|---:|
| Bust | 939.34 | 939.34 mm |
| Registered natural waist | 701.57 | 701.57 mm |
| Global natural waist minimum | 694.43 | 694.43 mm |
| Maximum hip/buttock tape | 919.04 | **900.72 mm** |
| Actual maximum pelvis breadth | 342.94 | 333.43 mm |

The shared chart used 27 emitted support stations and 49 source
reference sections; hip chart tape 899.36 mm, minimum supported tape
862.77 mm, largest source deviation 45.06 mm, max support violation zero.
Independent local physical clearance: 1,728 chart rays, no shortfall
greater than 0.1 mm; maximum numerical shortfall 0.000453 mm.
Actual 108,164 bone and 51,480 soft-tissue samples, zero outside skin
by more than 3 mm. Cavity unchanged 4,942.47 ml, zero sampled selected
intrusions. Skin 378,927 vertices, 757,870 triangles, three components,
zero non-manifold edges. The specific isolated-node predicate reports
zero nodes; the two small disconnected foot surfaces still require
a separate shape/field investigation, not a blanket deletion.

The actual preview confirms a more continuous lateral pelvic silhouette
and the target hip tape, but visible upper-thigh transition bands, back
and abdominal relief remain, as do coarse foot/hand shape. Source chart
does not solve them. The independently measured waist remains infeasible
with current actual muscle/fat/skin lower bounds (695.38 mm at fit
station for a 600 mm request); this is not a successful 90/60/90 model.
The next muscle-layer fit must receive the waist/proportion directly,
then recompute physical coverage. Shell volume sum proxy 57.55 L vs
mass-derived tissue-only 51.32 L; definitions differ, but it is an
important excess-volume warning rather than permission to reduce any
specific tissue without its own data.
