# P46: shared cortical-plane muscle contact (actual local witness)

P45 rectified measured polar directions and section areas but measured
real contact of the left direct-profile lower-limb/hip still had
1,289/12,298 selected penetrating muscle-muscle probes above 0.1 mm;
vastus lateralis/intermedius had a sampled depth of 19.78 mm.
The actual source chart centroids formerly scaled solely by limb-bone
length; current individually fitted lower muscle volume and its donor
reference may differ substantially. This can both spread smaller
muscles too far apart and force larger muscles to overlap.

For each direct-profile thigh or calf, build common axial physical
planes at 12 mm plus the actual individual muscle endpoints.
Interpolate the corrected source/volume rings in the current bone
frame; use actual current individual cortical triangle-plane sections.
The total target sectional muscle area relative to the source area
registered by bone length squared supplies the square-root transverse
development factor. Move each local centroid in/out relative to its
nearest real cortical surface; its displacement tapers with the
measured local area relative to its peak, preserving smaller terminal
sections. Bone dimensions do not change. Attachments stay on their
named actual bones; tendons are recalculated after the new belly.

Solve local nonconvex radial contact against actual neighboring
section polygons and conservative tangent planes of the actual
individual cortical polygons. An iterative local area solve retains
the independent target area, using minimal additive radial change
within the contact limits. Outer source-group hull capacity may expand
only when needed; this is a numerical spatial support approximation,
not an assertion of measured fascial pressure or Young's modulus.
If a candidate has unresolved center/cortical conflicts, >0.5% local
area deficit or radial change greater than the local equivalent source
radius, keep the prior source section and disclose rejection. The
integrated muscle volume is independently corrected in the area demand
before mesh extraction (at most one corrective pass), not by scaling
a finished mesh through its neighbors. Measure the real residual.

## Source-only comparison

Source: existing UM donor numeric sections, CC BY 4.0. Source-neutral
and source-derived developed thigh groups from Fuchs et al. 2026,
[DOI 10.1249/MSS.0000000000004011](https://doi.org/10.1249/MSS.0000000000004011),
CC BY 4.0, Table 4: 15 natural competitive adult male bodybuilders
and 15 active male controls; one-side mean group volumes quadriceps
3069/2364 ml, hamstrings 1184/903, adductors 1511/1189. These are
cross-sectional cohort ratios, not training response of one person,
not a female developed-muscle prior. The source comparison uses
group area ratios under fixed longitudinal length only to stress a
shared-plane algorithm; this is not a complete athletic body profile.

`node tools/anatomy/check_source_compartments.mjs` evaluates actual
donor numerical sections at 20/40/60/80% of the lower limb, including
source-driven developed thigh areas. A convex separating-plane
candidate (rejected) could force extreme radial expansion despite
area conservation; nonconvex radial boundaries plus shared center
repositioning are closer to the measured shape. The source-only
developed control overlap was approximately 12.34/12.82/11.41/2.33%
on 1 mm point sampling. Shared center/radial candidate brought
these to 0.01/0/0/0% with preserved local areas, but isolated shape
deviation may still be too high; actual bone-constrained station
acceptance is separate and explicit. This is not a statement of
actual volumetric body mesh contact.

Full exterior skin/visual and actual selected one-side muscle
contact results remain pending at this candidate stage. No new
bodybuilder profile is applied to the direct neutral female.

The first actual one-side candidate found a specific new regression:
medial gastrocnemius/femur deepest sampled contact 7.90 mm vs 4.74 mm
P45. The prior independent calf clearance only considered the tibia
and fibula, even though the two gastrocnemius heads and popliteus
cross the actual femoral condyles. The final candidate therefore adds
the current femur as a separate proximal obstacle both in generation
of these named bellies and in the common calf chart. This is a
physical adjacent-joint dependency; the named entheses and tendons
remain actual. Recheck the same one-side contact witness before
accepting the package.


## Final actual one-side contact witness

Same direct female 900/600/900 mm rig as P45. Production lower geometry
only, actual bones, no skin/head/opposite-side muscle generation. Final
compact [contact witness](muscle-p46-contact-witness.json) and the P45
actual reference use the same independent triangle parity/depth method
with adaptive overlapping AABB samples; counts differ with geometry
and are not matched per-vertex or exact Boolean intersection volumes.

| Actual selected penetrations >0.1 mm | P45 | P46 final |
|---|---:|---:|
| Muscle/bone | 116 / 6,552 (1.77%) | 90 / 6,991 (1.29%) |
| Muscle/muscle | 1,289 / 12,298 (10.48%) | 1,182 / 14,939 (7.91%) |
| Muscle/muscle pairs with sampled hits | 50 | 48 |
| Vastus lateralis/intermedius max sampled depth | 19.78 | 18.87 mm |
| Femur/medial gastrocnemius selected hits | 10 / 142 | 3 / 141 |
| Femur/medial gastrocnemius max sampled depth | 4.737 | 0.513 mm |

The intermediate 7.90 mm gastrocnemius/femur regression was resolved by
including the real independently generated femur obstacle. All 30 named
left lower/hip muscle volume targets retained maximum relative error
0.3167%. Twenty-four thigh/calf muscles underwent the shared-plane
calculation: 751 individual section records, 378 accepted, 373 with
explicit prior fallbacks. Remaining overlaps are real; e.g. deep hip
iliacus/psoas contact and VL/intermedius near 19 mm must be addressed
separately. No claim of complete collision elimination or anatomical
shape validation. The next single unified-body extraction is required
to judge the actual exterior effect (not inferred from this proof).

## Actual P46 full neutral profile after local validation

One final direct female 900/600/900 mm whole-body generation, color-only
coverage, same requested shape/mass and standing skeleton as P45.
Actual exterior bust / registered natural waist / maximum hip tape
927.92 / 685.13 / 898.08 mm (P45 927.92 / 685.13 / 898.13).
The external effect is deliberately modest: thigh 541.92 vs 541.88,
calf 380.79 vs 382.97, ankle 214.58 vs 215.21, suprapatellar 374.41
vs 372.08 mm. Keep independent target residuals; packing is not
an exterior tape-fitting or skin rescaling operation.

128 generated muscles, max whole-body relative volume error 0.45793%.
Actual skin 471,106 vertices / 942,220 triangles, one connected
component, zero non-manifold edges, both local foot patches applied.
108,164 actual bone and 55,530 soft-tissue samples, zero outside
skin by >3 mm. Cavity 4,939.07 ml, zero selected sampled intrusions.
Lower-leg physical layer probe shortfall >0.1 mm: 0/4,928; feet 0/2,752;
pelvic chart 0/1,728. Whole-shell volume proxy 56.20 L (P45 56.27 L),
with the same mass-derived tissue-only 51.32 L caveat.

The actual preview confirms a small improvement/no major distortion
of lower contour; the displayed exterior is not transformed
after extraction. Remaining torso/back muscular protrusion,
pelvis-to-upper-thigh boundary and internal contact defects need
independent shape sources and further physics. This evidence closes
the P46 full-body check without another repeated contact calculation.


### Independent retained-geometry localization (P49, no new lower solve)
P45 prior and P46 exact generated female left thigh, identical anatomical
profile; plane position reconstructed from actual femoral joint axis
and actual emitted 32-ray ring geometry. Worst selected vastus lateralis
surface point inside vastus intermedius: 18.866693 mm depth at axial
168.000022 mm (45.753% of femur), coincident with emitted shared
station to <0.00003 mm. Further depths 17.528 mm at axial 180.000 mm,
14.973 mm at 156.000 mm; the corresponding VL rings match the prior
center and radial shape at a common scale 1.000343. 25/43 emitted VL
rings match this inferred fallback geometry; the original aggregate
24/43 rejected and 19/43 accepted is separate. An accepted unchanged
ring can also match the prior, so this is not an exact recovered
accept/reject tag. VI has an old nonpolar section residual up to
7.006 mm and its inferred tag count is not trusted. These hits occur
on actual common section planes, not between them; station feasibility
and all-or-nothing rejection are the priority hypothesis over
longitudinal interpolation. The later male development contrast did
not create the deep original contact. Read exact station evidence in
`p49-vasti-overlap-localization.json`. No RF witness or body was
regenerated to obtain it.


One constrained numerical feasibility experiment on that same
physical plane, using 12 reconstructed actual P45 prior contours
and real femur section. The old radial algorithm retains bilateral
VL/VI center conflicts, 2.257% max area residual and 1421.5 mm2
selected 0.5-mm raster VL/VI overlap. A conservative source-center
pair halfplane initialization followed by the identical radial
solver eliminates center conflict and leaves 0.5 mm2 total multiple
occupancy, 0 VL/VI overlap, but VL area residual remains 2.252%
and maximal local radial change 36.832 mm exceeds its 26.05-mm
equivalent radius. This is intentionally NOT enabled in production
or used to waive physical acceptance. The VI source exact radial
sections are rejected at donor fraction 0.4301 and 0.4928 as non-star;
the prior falls back to a filled ellipse with its center displaced
by cortex clearance. The actual prior VL/VI centers at this plane
are separated only 10.471 mm. Direct non-star tissue representation
near real cortex is required. See
`p49-vasti-station-initialization-experiment.json`, containing the
actual numerical input, candidate output and explicit limitations.
