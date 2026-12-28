# P33: physically oriented acetabular opening and lunate cartilage

## Distinct source systems

* Reynolds, Snow & Young, FAA-AM-82-9, 1982,
  [source](https://www.faa.gov/data_research/research/med_humanfacs/oamtechreports/1980s/1982/198209),
  p. 5 and Appendix A pp. 13–24, with actual numerical groups
  transcribed by University of Michigan UMTRI. Existing
  [pelvis-reference.json](pelvis-reference.json) retains the
  source means and original archive hashes. Four acetabulion
  coordinates 519, 522, 525, 528 mark anterior, superior,
  posterior, inferior rim. Point 531 is the actual interior
  contact through the hemisphere H opening; 534 is its fitted
  hemisphere center. Point 432 is the anterior pubotubercle.
  Their original reference plane uses both ASIS and Symphysion
  (204), not necessarily the clinical pubic-tubercle APP.
  No source mesh is copied.
* [Normative EOS, 102 asymptomatic adult participants
  (53 F/49 M)](https://pubmed.ncbi.nlm.nih.gov/28025151/)
  measured anatomical orientation in the anterior pelvic plane
  (APP): F right/left anteversion 21.3±3.4° / 20.9±3.5°;
  M 16.1±3.3° / 15.6±4.0°. F inclination 55.3±3.7° /
  54.6±3.5°; M 52.5±3.0° / 52.7±2.8°. Our symmetric
  neutral model uses bilateral mean values 21.10/15.85°
  and 54.95/52.60° F/M. The mean of the two reported SDs
  gives a transparent single-profile ±1 SD control, not
  a pooled subject-level SD.
* [Murray 1993](https://pubmed.ncbi.nlm.nih.gov/8444942/)
  distinguishes anatomical, radiographic and operative angles.
  The output uses the anatomical angle of the axis's projection
  into the transverse APP frame relative to lateral, and the
  anatomical inclination relative to the inferior-directed
  longitudinal axis. Neither is the femoral neck anteversion.
  The [Musielak CT cohort](https://pubmed.ncbi.nlm.nih.gov/28102157/)
  measured a different sacral-base reference plane. Its
  reported 38.27° F/32.05° M values must not be substituted
  directly for APP angles. No body standing pelvic tilt or
  sex-specific spinal lordosis is inferred from these values.

Actual source plane least-squares fitting uses the smallest
eigenvector of the scatter matrix of all four measured
acetabulion points. Source H-to-contact vector is an independent
direction check. Compute actual APP axes from the generated BIB/
IBL-transformed bilateral ASIS and mirrored source pubotubercle.
The raw symphysion-frame FAA source gives approximately
21.11/18.08° F/M horizontal anteversion in neutral geometry.
After the actual APP transformation these become 17.66/20.54°,
with plane RMS 1.77/2.45 mm. This reverses the relative ordering
in these size-selected historical groups. Do not falsely claim
agreement with the larger healthy EOS cohort by mixing frames.
Use EOS for the independent orientation target and preserve
FAA measured relative AP:SI diameters, physical rim axial
offset relative to the same-side source H-point, and source
direction/landmark diagnostics.

## Physical cup generation

`acetabularVersion` and `acetabularInclination` are independent
normalized ±1 source-SD controls. They rotate the actual cup
opening, not the entire pelvic bone, H center or femoral neck.
The forward geometry remains:

* opening SI radius = independently predicted AcH/2;
* opening AP radius = SI radius × actual FAA transformed rim
  AP:SI projected diameter ratio;
* rim plane offset = actual measured same-side rim-plane centroid
  relative to its hemisphere H point, along the source plane
  normal;
* dome depth = current independent head-clearance cavity radius
  plus rim plane offset. Deepest generated point remains at
  the original cavity radius from the H point:
  `max(AcH/2,FHD/2+4.19)`.

The previous X-axis spherical clearance field remains a
conservative bound on surrounding cortical plate, not the
cup opening. A true 3-D ellipsoidal cup is generated and
stitched to the actual surrounding sagittal cortex. The physical
cup projection can overlap the projected obturator contour;
it must not close the existing anatomical through-hole. A
separate local 2-D computational chart, chosen from the actual
source contour with a measured positive boundary margin,
contains the replacement patch. Its shift and scale affect
only tessellation, not the physical rim target. The exact
64 generated rim points and independently generated dome
are actual emitted 3-D vertices. The replacement is stitched
to every original boundary edge using polygon-with-hole
triangulation. The original obturator and outer plate loops,
medial wall, pubic facet and SI geometry are otherwise retained.

Long straight bridging triangles can pass through the femoral
head even when every vertex is outside. Locally subdivide
the transition, retaining boundary edges, and project newly
inserted surface vertices outside the independently implied
minimum rim distance from H. The actual medial wall is kept
clear of the new displaced front triangles by actual X-ray
triangle intersections, not the old unrotated cavity.
The physical oriented cavity is separately excluded from the
surrounding cortical transition. Actual first-cortex ray
diagnostics exposed 1.07/1.13 mm occluding cortical bridges
M/F before this correction, despite zero femoral penetration.
Move only conflicting local cortical samples to the nearest
side outside the actual cup void, subdivide the actual
transition locally, and keep the physical source rim fixed.
The bony cup is an ellipsoidal opening approximation;
the real wave-like rim depressions, acetabular ligaments and
motion-dependent contact/loading are not yet reproduced.

The source [Lequesne radiographs](https://pubmed.ncbi.nlm.nih.gov/15308525/)
describe the **apical** joint-space width 4.19±.92 mm (range 2–7),
not a global minimum bony gap everywhere on a native rim.
The separate measured AP/SI rim diameter can imply a smaller
edge gap, especially in a small male profile. Test actual
minimum triangle-to-head distance, actual rim and dome
distances separately and actual vertex penetration. Retain the
source predicted rim-clearance residual; the .30 mm numerical
chord tolerance is local discretization, not a clinical range.

## Source-conditioned acetabular cartilage

The former generic closest-opponent patch algorithm included
multiple disconnected overlapping cartilage regions on the
newly oriented cortical transition. The actual acetabular
articular surface is lunate, not the entire cup or fossa.

* [Köhnlein et al. 2009](https://doi.org/10.1007/s11999-008-0682-9):
  66 paired adult acetabula from 33 historic pelves, 16 F /
  42 M acetabula / 8 unknown. Actual plaster mold meridian
  arc measurements in 10° increments. Notch mean 51±6°;
  female-minus-male difference 7.1° (CI3.8–10.4).
  The unknown-sex subgroup prevents exact recovery of group
  means from the pooled value. Known-sex weighted centering
  of the difference is an explicit approximation. Inferior
  meridian tilt relative to APP reported 17.9 F/19.2 M.
  Mean maximal articular arc depth 76° near 1:00; upper
  10:00–2:00 sector at least 55° in 99% M/91% F.
  The full Fig. 5 numerical curves were inaccessible through
  official archive/PMC/Springer endpoints. Do not invent
  individual measured values. Interpolate the sparse
  textually available constraints, noting that the upper
  55° figure is a lower bound, not the exact mean.
* [Šalamon et al. 2004, 30 adult specimens](https://hrcak.srce.hr/en/file/44154):
  independently measured lunate area 2294±329.5 mm², with
  limbus curvature **radius** 25.8±1.9 mm (full text corrects
  the abstract's inconsistent diameter label), dome depth
  30±3.2 mm. Use geometric normalized hemispherical area
  2294/(2π×25.8²) as an interpolation constraint. Reported
  Spearman correlations are not Pearson coefficients or
  subject-level linear regression.
* [Wyler MRI cartilage measurements](https://pubmed.ncbi.nlm.nih.gov/17174117/)
  remain the separate existing 1.4 mm acetabular / 1.6 mm
  opposing femoral nominal thickness references. Actual
  nearest opposing bone triangle distance restricts attainable
  thickness; local tissue thickness is not a bone JSW.

The new explicit single connected acetabular cartilage shell
uses rays through the actual emitted cortical triangles in
the oriented lunate domain. Its base is measured on the real
triangle, not the ideal analytic ellipsoid. Real opposing
femur ray clearance limits source-proportional thickness;
normal thickness is calculated from the actual base triangle
normal. Central fossa and inferior notch are excluded.
The angular source curve is interpolated separately from
the measured target thickness, and the two cartilage surfaces
share the same actual physical directions. This avoids
multiple overlapping generic cartilage patches.
Actual topology, area, thickness, volume and contact samples
are reported; not a clinical cartilage deformation model.
The original copyrighted article/figure is not committed;
only reported numerical measurements and independent
procedural interpolation are used.

```sh
node tools/anatomy/export_hip_witness.mjs | python tools/anatomy/check_hip_contacts.py
node tools/anatomy/export_hip_cartilage_witness.mjs | python tools/anatomy/check_cartilage_contacts.py articular
```

## Actual numerical evidence

The previous focused pelvic regression tested 108 actual
hemipelvis meshes across 54 skeletal combinations, with one
connected Euler-0 mesh and exact emitted rim dimensions/APP
angles, plus six sacra, 96 projected neural apertures and
12 coccygeal solids. Separate independent APP (±1 source SD)
control test confirms actual rim movement without changing
the skeletal H points or femoral neck; both tests PASS.

Independent final sampled hip cartilage contact witness:
4 closed connected solids per profile (two femoral/two
acetabular), no invalid topology, 3,000 samples each,
zero sampled penetrations >0.10 mm, including between
own cortex and acetabular cartilage. Previous generic patch
witness had 108 M /275 F penetrating samples and local
overlapping cartilage components. The new single lunate
shell uses actual emitted surfaces and excludes the fossa.
Residual difference between first encountered actual cortical
surface and source cap-ray intersection is at most .113 mm M
/.109 mm F after correcting the physical cup void; these are
explicit numerical geometry residuals, not clinical errors.
The independent measured source cartilage area is retained
as a reference, not forced by overlap or exaggerated thickness.

Actual neutral single acetabular cartilage per side:
area 2225.800/1682.796 mm² M/F, volume 2.430/2.073 ml,
mean normal thickness 1.097/1.244 mm vs source target 1.4.
Actual radial opposite cortical gap minimum 2.201/2.834 mm,
source ideal-to-actual base triangle residual <=.061/.055 mm.
The tapered horn ends enlarge the effective excluded clock
sector to 55.54/62.14° from approximate source 49.04/56.14°;
this is a documented geometry margin, not a measured value.

Final independent whole-hip cortical witness after the physical
void correction:

| Profile | Sampled actual vertices | Actual min gap mm | Source rim gap mm | Actual dome gap mm | Penetrations |
|---|---:|---:|---:|---:|---:|
| M FBL −1 | 28,129 | 1.8072 | 1.8674 | 4.19 | 0 |
| M neutral | 30,183 | 2.1799 | 2.2439 | 4.19 | 0 |
| M FBL +1 | 33,420 | 2.6079 | 2.6763 | 4.19 | 0 |
| F FBL −1 | 23,656 | 2.5353 | 2.5612 | 4.19 | 0 |
| F neutral | 25,400 | 2.7842 | 2.8114 | 4.19 | 0 |
| F FBL +1 | 27,067 | 2.8645 | 2.8920 | 4.19 | 0 |

167,855 independent sampled vertices, all six PASS. This is
neutral geometry only, no dynamic motion clearance claim.
