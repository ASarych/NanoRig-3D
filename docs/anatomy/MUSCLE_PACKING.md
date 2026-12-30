# P26: local anatomical muscle contours and bilateral separation

P25 already computed cartilage → muscle → subcutaneous adipose → skin,
but the outer silhouette had important shape errors. This package
changes the geometry that supports the skin, not the rendered image.

## Source-conditioned muscle sections

The [UM donor dataset](https://doi.org/10.22452/RD/5T6TZ7), Vivekanandan
and Usman, CC BY 4.0, has actual lower-limb muscle surfaces in the
same measured frame as their bones. P22 approximated each axial
section by a convex-hull area and an ellipse. P26 instead intersects
actual source triangles with the same transverse planes; oriented
segment area and centroid, then 32 directional radii about that
centroid, are measured. The 30 currently used named muscles supply
390 attempted source sections; 379 pass the source star-shaped/area
check. Eleven non-star, missing or discrepancy sections retain the
old explicit ellipse prior, not invented observations. Radial area
must agree with the oriented section area within 15%, with no more
than 25% multi-hit rays. These numerical filters are not medical
accuracy thresholds. Source mesh polygons are never emitted.

[um-exact-sections.json](um-exact-sections.json) contains the source
archive MD5, exact numeric contours, area, angular and source centroid
receipts. Reproduce (same licensed source input):

```sh
python tools/anatomy/extract_muscle_sections.py <UM-archive.zip> \
  docs/anatomy/um-profiles.json docs/anatomy/um-exact-sections.json \
  --used-muscles src/bodySoftTissue.ts --runtime src/lowerMuscleShape.ts
```

Each source section center and outline are registered to the current
actual bone frame; anatomical origin/insertion points remain actual
generated cortical vertices. The independent population-conditioned
volume target remains the P22 Riem/DTI model. The emitted mesh is
integrated and solved to that volume, not a copied or scaled donor
mesh.

## Individual cortical contact and surface registration

* Former combined tibia/fibula support incorrectly filled the entire
  interosseous gap with one directional convex constraint; this could
  displace a muscle outside the intended limb. P26 takes real
  triangle-plane intersections separately for each bone, then solves
  minimum separating displacement on each conservative cortical
  polygon. It retains the actual nonelliptical muscle outline, and
  re-imposes clearance after smoothing the source-axis displacement.
  Intermuscular collision and actual tissue fascial compartment
  optimization are not yet solved completely.
* The source numerical BodyParts3D skin sections already measured
  external contour center displacement independently of bone:
  calf source posterior center offset approximately 25–34 mm at
  proximal/mid stations. P25 discarded this measurement. P26 uses
  normalized center offsets from those exact sections, interpolated
  in each actual femur/tibia plane. The source calf peak occurs at
  recorded station .23 rather than the previous .36; adjacent
  source circumference ratios constrain taper but independent ANSUR
  dimensions remain the targets. Distal taper to actual ankle joint
  is an explicit registration prior.
* Exterior skin station planes follow the skeletal axis, not the
  curved line between displaced skin centers. This prevents
  nearest-centerline errors when an outboard skin point would
  incorrectly sample a neighboring axial station. For the two legs,
  a local medial skin bound maintains a numerical 2-mm half-clearance
  on the 5-mm extraction grid below the actual estimated crotch.
  Actual minimal muscle/fat/skin lower support takes precedence; any
  conflict is measured, not silently clipped. The two contralateral
  leg fields are never artificially united by the soft-union kernel
  at the midsagittal plane below the pelvic join. Same-side anatomical
  blending remains.
* Female mammary cap contact is now the independently solved,
  pre-mammary deep fascia (actual generated cartilage, bone and
  muscle obstacles), rather than a discontinuous nearby vertex
  maximum. Its own measured projection and volume are preserved; the
  broad breast feature is part of the spatial membrane solve. The
  navel remains a localized independent geometric landmark.

## Actual neutral M/F witness

[muscle-p26-witness.json](muscle-p26-witness.json) records the full
girth residuals, topology and measured independent midline probes.
M calf x=0: 0/1,802 negative field samples, min +1.101 mm;
M thigh below pelvic join: 0/1,537, min +.876 mm. F calf 0/1,643,
min +.778 mm; F thigh 0/1,325, min +.523 mm. Actual sampled lower
muscle half-clearance 4.256 M/5.329 F mm; maximum local skin ring
clearance conflict remains 1.449/1.666 mm, explicitly retained.
M/F skin and fat outer interfaces each have one component and zero
nonmanifold edges.

The female torso cap volume remains 324.395 ml each, versus source
325.36 ml independent target. Its girth improves 1205.85 → 1153.07
mm, still well above the 914.90 mm source reference. Female buttock
girth 925.45 → 961.46 mm (target 978.44), calf 403.06 → 380.21
(target 358.71); ankle 273.13 → 263.64 (target 207.58). Male buttock
883.03 → 925.75 (target 967.60), calf 426.68 → 410.29 (target
376.51), ankle 283.02 → 273.81 (target 218.57). Upper thighs and
waist remain too large; e.g. M thigh 649.12 vs 595.39, M waist
992.75 vs 894.28. Geometry is not forced to match independent
measurements through scaling.

Repeated CPU renders exposed a new bilateral skin-bridge and knee
banding during this package; final geometry corrected both. Real
skin contour is smoother but not sufficiently natural at shoulders,
pelvic joining, calves/ankles or the inherited head. The next
work is direct upper-trunk source shapes, better spine-to-skin
coordinate registration and compartment packing, rather than
declaring a clinically modeled external body from this result.

### Independent contact and tape witnesses

The actual P25/P26 left lower-limb muscle geometry on the same
female generated skeleton was independently sampled by ray parity
and closest triangle distance (`export_muscle_contacts.mjs` and
`check_muscle_contacts.py`). Only depths >0.10 mm count. P25 →
final P26 cortical hits 505/6,473 (7.80%) → 206/7,040 (2.93%);
muscle–muscle hits 2,142/10,903 (19.65%) → 1,903/15,320
(12.42%). Adaptive overlapping-AABB sample counts differ; this is not
an exact volume Boolean or matched-point accuracy claim. 19 sampled
muscle–bone and 68 muscle–muscle pairs still have credible hits.

Do not confuse raw tagged ring perimeter with ANSUR-II steel tape.
[MHNBK §6.4.25, p.101](https://mreed.umtri.umich.edu/Anthro/Hotzman_2011_ANSURIII_Measurements_a548497.pdf)
defines chest circumference at the anterior right chest-point level,
with the tape bridging hollows and slight tissue compression; female
measurement uses a bra, at maximum quiet respiration. Independent
`check_chest_measurement.py` evaluates the actual horizontal section
at our fitted chest-point height (M 1204.76, F 1076.04 mm), reports
regional loop and convex-hull taut-tape proxy (measurement only;
never a tissue generation hull). M raw 1082.59 / tape 1081.38 vs
source 1015.58 mm; F raw 1153.07 / tape 1133.76 vs source 914.90.
The previous male tagged ring is at a different height. The current
unified skin section has just one component including the upper
arms in both profiles, so its broad perimeter (1269.92/1237.93 mm)
is NOT a torso tape measurement. This reveals an unresolved excessively
low axillary skin joining. Regional horizontal widths 375.09/378.87
mm remain large (source chest breadth is a firm caliper at full
inspiration, excluding breast tissue; not a directly equivalent
external skin width). No raw ring is used as a hard clinical target.

The source approximate anterior crotch arc subtraction likewise
mixes two protocols: total tape in standing and posterior tape with
one flexed/raised leg, §6.4.29–30. The existing clothing ease is a
neutral visualization proxy, not justification to force the anterior
body geometry to the numerical subtraction.

P27 thoracic, axillary and actual trunk muscle refinements: [TRUNK_SURFACE.md](TRUNK_SURFACE.md).
