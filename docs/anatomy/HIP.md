# Proximal femur, neck and acetabular registration (calibration 13)

## Why replace the proximal cap

The former hip was a shaft terminating in an axial elliptical pointed
cap. It could not represent a femoral head separate in space from the
anatomical diaphyseal axis, a femoral neck angle, or the greater and
lesser trochanters. The new structure is generated from actual head
diameter, anatomical offsets, independent landmark distances and
measured neck cross sections. Only published numeric observations and our own equations are implemented;
no source scans, source images, NMMDID restricted raw records, figures
or patient-level data are redistributed. The hip pivot remains the source FAA
H-point, the knee pivot retains its source-conditioned condylar shape.
Existing FML/shaft physical measurements and knee clearances are not
lost. No registered anatomical asset or triangulation is imported.

## Forward formula source

[Stergiadou et al., 2026, J Exp Orthop](https://doi.org/10.1002/jeo2.71001),
CC BY open article, Tables 3–7: 195 independent femora from NMMDID postmortem CTs, one
randomly chosen bone per subject (121 M,74 F), age 45–75, excluded
hip OA/surgery/fracture. The researchers measured 3D landmark distances
and fit forward multivariable models, not stature-from-bone regressions.
Landmark localization agreement with two clinicians 2.79–4.30 mm
mean Euclidean discrepancy. Use their direct length and sex terms:

    Y = female_mean + sex_coefficient*M + length_coefficient*(L-390.86)

where M=1 male/0 female, L uses the Goldman maximum FML as a
cross-cohort length-definition proxy (not a patient measurement).
An OLS model with a group indicator has zero mean residual in each
group, so the given female length/target mean determines its intercept.
The published rounded coefficients reproduce the male group means
at L=422.56 mm within .02 mm.

| Target | Female mean | Sex coefficient | Length slope | External SD (all) |
|---|---:|---:|---:|---:|
| offset | 32.20 | 1.33 | .045 | 6.50 |
| anteversion (degrees) | 16.03 | −3.21 | −.070 | 9.56 |
| GT–FHC | 48.04 | 2.89 | .054 | 5.04 |
| DF–FHC | 40.61 | 3.11 | .045 | 4.17 |
| LT–FHC | 57.57 | 3.11 | .061 | 4.88 |
| GT–LT | 60.54 | 3.85 | .101 | 5.92 |

GT = tip of greater trochanter, LT = midpoint of prominence height
on lesser-trochanter surface, DF = lowest point at root beneath GT
in digital/trochanteric fossa, FHC = head center (largest internal
sphere). All distances in mm. The R² of their four landmark models
is .253/.337/.328/.473. Corresponding training-scale residual
standard deviations estimated from reported total SD and R² are
~4.36/3.40/4.00/4.30 mm (not independent held-out errors). Offset
and anteversion slopes are statistically significant after FDR
adjustment, but sex terms are not; retain the published model as
a group reference, not a causal sex difference. NSA has no supported
length or sex association in this dataset; use the measured all-cohort
mean 130.10°±6.30, not the nonsignificant fitted slopes.

## Independent complementary measurements

* [Soodmand et al. 2019](https://doi.org/10.1111/os.12416), 169
  healthy CT femora, Tables 1–2. TFL mean 439.22±29.62, FHD46.29±4.02,
  head-to-LT axial distance OSV54.37±5.14, r(TFL,OSV)=.75.
  Forward OLS from reported moments:
  `OSV = 54.37 + .75*5.14/29.62*(L-439.22)`.
  Residual SD ~3.40 mm in source, no individual holdout.
  Greater trochanter is on average 7.44±5.06 mm above FHC along
  the anatomical shaft reference; independent
  [116 subjects/232 PET-CT hips](https://pubmed.ncbi.nlm.nih.gov/31316238/)
  mean 8.53±4.97 mm. No forced equal GT and FHC heights.
  Soodmand's absolute offset mean42.39±5.98 and frontal projected
  offset37.90±6.95 differ: do not treat their two definitions as
  interchangeable. Newer 195 model used as primary for 3D offsets;
  Soodmand is comparison, not a pooled fit.
* [96 dry adult femora, 2022](https://pmc.ncbi.nlm.nih.gov/articles/PMC9532221/),
  Tables 1–2: actual outer caliper AP neck thickness27.61±2.71,
  SI diameter29.45±3.33, FHD41.59±3.25. Paired correlations r=.250
  AP/.498 SI with head diameter. Forward OLS:
  `AP = 27.61+.250*2.71/3.25*(FHD−41.59)`;
  `SI = 29.45+.498*3.33/3.25*(FHD−41.59)`.
  Source residual SD ~2.62/2.89 mm. Orientation of plane is a
  geometric projection proxy. Independent [82 dry adult femora](https://pmc.ncbi.nlm.nih.gov/articles/PMC8921468/) midneck AP
  26.9±2.5, SI33.7±3.4, head AP45.7/SI45.98; forward estimates
  ~28.47/31.69, group differences +1.57/−2.01 mm. Do not use
  [Kulkarni 50 CT femora](https://pmc.ncbi.nlm.nih.gov/articles/PMC7000424/)
  neck widths23.45/22.20 AP,26.50/22.36 SI as exterior: their
  Annexure II explicitly defines ENDOSTEAL width. This is an
  important measurement distinction. Their independent reported
  horizontal offsets37.45/37.13 at source lengths433.09/400.80
  provide only a definition-qualified comparison to model
  35.43/32.65 (length from GT, not FML). The
  [100 Chinese CT projected minimum neck widths](https://pmc.ncbi.nlm.nih.gov/articles/PMC4235604/)
  35.71/31.20 are another projection definition, not mixed
  into outer section targets.
* [144 dry femora, trochanter morphology](https://annalsmedres.org/index.php/aomr/article/view/4767):
  aggregate maximum GT dimensions45.27×38.66 and LT24.89×17.78.
  Source CC BY-NC-ND; only factual scalar measurements are cited,
  no original figure, dataset or source expression is reused.
  Use gross maximum extents via FHD/46.29 group transfer as
  shape references; their projected directions do not establish
  exact orthogonal 3D sections. Specific GT medial-lateral
  thickness, LT prominence direction and local curvature remain priors.
* [External obturator footprint mapping](https://pmc.ncbi.nlm.nih.gov/articles/PMC7899571/)
  3D CT digital/radiographic region at ~22 mm distal to GT tip.
  Use nearby DF placement orientation as a prior, constrained
  by its direct 3D distance. Not identical landmarks;
  precise local fossa geometry remains open.
* [223 normal pelvic radiographs, Lequesne et al. 2004](https://pubmed.ncbi.nlm.nih.gov/15308525/):
  446 hips, apical bony joint space 4.19±.92 mm, range2–7;
  gap varies along acetabular rim. Use only sphere-cavity depth
  reference, not a cartilage thickness model.

## Fovea capitis

[Ceynowa et al. 2019](https://doi.org/10.1007/s00276-018-2097-y)
107 subjects, one hip per person values from Tables 1–2:
semi-coronal fovea/head ratio .2246 M/.2433 F,
transverse ratio .2698/.2864; upper-border angle below the neck axis
12.23°/6.53°, fraction of transverse diameter posterior to the neck
axis .7176/.7666. Use neck-relative angular placement; not necessarily
posterior/inferior in the world's fixed standing coordinate system.
The source reports weak correlations of shape to head size and no
reliable within-person correlation of location with neck-shaft angle.
[96 dry femora, 2022](https://pmc.ncbi.nlm.nih.gov/articles/PMC9532221/):
FHD mean41.59±3.25, fovea depth2.95±.75, r=.213 (Table 2).
Forward depth:
    2.95+.213*.75/3.25*(FHD−41.59)
Source residual SD ~.73 mm. Semi-coronal angle and transverse
fraction are converted into a local spherical tangent frame; use
an oval depression of exact central depth and the projected
source size anchors. This is a geometric proxy, not a CT
surface fit, nor a calibrated vascular foramina or ligament.

## Geometry from the measurements

The mechanical head–knee axis is the existing rest chain.
Given span S, offset O, define sin(alpha)=O/S and anatomical
shaft direction tilted by alpha toward its distal center. The
distance from FHC to the resulting anatomical shaft line is
exactly O. In the transverse frame the neck direction is set by
anteversion, and its direction to the shaft by supplementary angle
180−NSA. Its intersection with the anatomical shaft is at
O/sin(180−NSA) from FHC. This is an actual offset neck, not
a scaled head-radius cap.

Construct GT with its direct FHC distance and independent axial
height. LT lies on the intersection circle of the two spheres
with radii LT–FHC and GT–LT. Choose the remaining 3D rotation
nearest the independent OSV, constrained to posterior prominence
outside the measured proximal shaft. This is required because
independently measured source relationships do not always yield a
compatible surface: preserve all three sides of the triangle,
retain the unfulfilled OSV residual (worst 3.14 mm in tested
controls). Do not force the bone shorter or stretch the mesh.
DF is placed on posteromedial side of GT, with direct head distance.
The proximal femoral skin landmark now follows the physical GT.

A sphere of measured FHD, an elliptical neck with measured local
section, GT and LT lobes, and anatomical fossa/fovea depressions
are combined in a procedural implicit field. Distinct proximal
surface is extracted at 1.75 mm grid; its one boundary loop is
analytically projected onto the shaft ellipse. A zipper seam
connects the open implicit surface with the measured 20% axial
shaft ring (1-mm transition), sharing actual mesh edges and
opposite face winding. No duplicate caps, overlapping parts, welded
template, or deletion of components. The head pole is sampled
and projected onto the exact analytical sphere within one cell;
measured shaft ring dimensions remain exact. Anatomical shaft
centers follow offset line; FML projection in existing mechanical
reference is preserved, not a claim of exact osteometer orientation.
Local geometry is left/right reflected with outward winding and
bounded six-shape cache; no additional dependencies or stored mesh.
Knee registration calls the inexpensive distal-only proxy because
the proximal surface cannot change the distal clearance.

The acetabular rim height remains independently calibrated AcH.
Internal spherical concavity radius is distinct from rim radius:
    socketRadius = max(AcH/2, FHD/2+4.19)
This deepens the existing curved pelvic plate near H-point without
resizing the hemisphere or altering pelvic landmarks. Opening rim
height remains the independent design anchor; exact anatomy of
acetabular lunate surface, fossa, inclination and anteversion
is not reconstructed by its current single-projection pelvic plate.

## Validation

Source group reproduction error <.02 from rounded coefficients.
18 sex/FML/pelvis configurations: all triangle side lengths,
shaft offset, 3D NSA and anteversion, GT height, AcH and
FHD relationships match their geometric targets. The actual
implicit neck normal-plane diameter residual <=.001 mm.
12 fully stitched femora (six source-shape configurations,
both sides): one connected Euler-2 surface, every undirected
edge occurs twice with opposite winding, positive signed volume,
no degenerate triangles. The measured source landmarks GT/LT/DF
have a nearest actual vertex <=.826 mm, fovea depression base
<=.542 mm, untouched head sphere radius residual <=.058 mm.
These are mesh-generation errors, not patient prediction errors;
published cohort scatter and transfer errors are much larger.

Independent sampled triangle test:
    node tools/anatomy/export_hip_witness.mjs | python tools/anatomy/check_hip_contacts.py
It computes exact closest distance to every pelvic triangle from
the head center, less source sphere radius, and odd-even point-in-solid
on both meshes. This is not all-triangle contact or a complete
motion proof; results are neutral/rest geometry only. Six adult control
configurations: 155,476 sampled vertices, zero vertex penetrations;
head-sphere clearance to closest actual pelvic triangle 3.289–3.548 mm.
Full local rig, mesh and anatomy regression: 30/30 tests.

Future unresolved: individual CT covariance, exact native
trochanteric fossa/neck offsets, cortical thickness, acetabular
orientation/lunate surface, ligament/tissue deformation and contact
in motion. Other articulations (elbow, ankle, shoulders) still have
simplified articular caps. No claim of medically faithful geometry.
