# Knee joint and floating hyoid: anatomy calibration 12

## Scope

Separate bilateral patellae and an adult fused hyoid are now generated
from measured dimensions. A new distal femoral epiphysis and proximal
tibial plateau replace shaft-sized AP ends at the knee. The joint pivot
is no longer coincident with the two physical bone tips. All prior
osteometric long lengths, shaft stations and bilateral controls are
preserved. This is neutral rest geometry for character construction,
not a medical or dynamic biomechanical model.

## Primary observations used (all lengths mm)

Only reported numerical observations and our own equations/surface
construction are used. No source images, scanned meshes, raw patient
records or article text are redistributed. Some articles have restrictive
publisher terms (notably Zhang 2018 and Keven 2024 CC BY-NC-ND); the
citations below identify the factual measurements independently, not a
license transfer or a derivative copy of the publishers' works.

### Knee

| Source and measurement | Male | Female |
|---|---:|---:|
| Li et al. 2012 Table 2, sagittal ellipse semimajor a | 32.38±3.24 | 28.82±3.10 |
| same, semiminor b | 24.41±2.05 | 21.55±1.53 |
| same, posterior smallest flexion radius r (comparison, not fit) | 20.29±2.02 | 18.02±1.41 |
| Fischer et al. 2025 Table 1, notch AP depth | 31.1±2.1 | 28.0±1.8 |
| same, notch width | 21.7±2.1 | 19.3±1.8 |
| same, notch width index | .28±.02 | .29±.03 |
| Zhang et al. 2018 Table 1, proximal tibial 3D-CT central AP | 44.44±2.75 | 39.86±2.30 |
| same, ML plateau (cohort comparison) | 75.90±3.90 | 68.28±3.39 |
| Beattie et al. 2008, minimum medial JSW | 5.7±.8 | 4.8±.7 |
| Meier et al. 2024 (print 2025) Table 4, axial patella width PWA | 47.68±3.52 | 41.44±3.38 |
| same, sagittal patella length PLS | 47.00±3.72 | 41.21±3.04 |
| same, axial patella thickness PTA | 23.25±2.20 | 20.41±1.88 |

* [Li, Langdale, Tashman, Harner, Zhang, J Orthop Res 2012](https://doi.org/10.1002/jor.21575),
  90 normal contralateral knee CTs, 51 M/39 F. Ellipse fitted to
  articulating sagittal profiles, not entire bone. The published residual
  .16–.17 mm is the source's own fit, **not** our procedural surface error.
* [Fischer et al. 2025](https://doi.org/10.1002/jeo2.70554),
  SHIP general population 1043 people, 2086 knees (522 M,521 F).
  Width/depth in axial plane; width measured at 2/3 notch depth.
  The source also reports empirical quantile equations conditional on
  age, stature, weight. We do not substitute their midpoint for a measured
  median. Our FEB transfer is group-level and follows a simpler width
  index prior; clinical direction/plane differs from dry maximum FEB.
* [Zhang et al. 2018](https://doi.org/10.1097/MD.0000000000011632),
  157 adult CT/radiograph examinations. Use **3D CT**, not radiographic
  AP which is larger. Source medial/lateral AP 46.66/42.44 M, 41.88/37.78 F;
  8.24°/5.70° M, 7.71°/5.52° F posterior slopes. Central gross AP is
  implemented; separate medial/lateral plateau slopes and tibial spines
  remain uncalibrated geometry, not claimed achieved.
* [Beattie et al. 2008](https://doi.org/10.1186/1471-2474-9-119),
  119 healthy radiographic adults, fixed flexion, sex means. Use as
  projected neutral reference, not a pointwise cartilage/contact model.
* [Meier et al. 2024 (print 2025)](https://doi.org/10.1007/s00256-024-04794-1)
  409 adult MRI knees (198 M,211 F). Axial PTA/PWA and sagittal PLS;
  sagittal thickness is a different section (21.27/18.95). The cohort
  includes Kellgren–Lawrence 0–2. Imaging measure is used as a gross
  cortical shape target; cartilage is not separately fitted.
* [Yoo et al. 2007](https://pubmed.ncbi.nlm.nih.gov/17898923/),
  172 MRI knees of 163 adults: whole length 44.6, facet length 32.9,
  ML width 45.8, crest 19.9 from medial border (~.43 W). Used as
  articular extent and asymmetry, not as full shape surface.
* [Kızılgöz 2023](https://doi.org/10.1038/s41598-023-49497-0),
  148 MR images: adapted Blackburne–Peel ratio .80±.09. This measures
  inferior articular height from tibial plateau, not inferior bone apex.
  [Patellar centering MRI 106 knees](https://pubmed.ncbi.nlm.nih.gov/35990177/)
  gives lateral offset .08±.04 of condylar width.
* [Agnesi et al. 2008](https://doi.org/10.1007/s00256-008-0483-y),
  100 radiographic grade-0 patellofemoral compartments within a symptomatic
  cohort: MRI JSW 3.53±.89. Use as a **plane-separation prior** only.

Independent dimensional checks: 37 CT knees (Iranpour et al.
[2008](https://doi.org/10.1007/s11999-008-0130-x)) W/T 2.0±.106;
75 adult/young MRI knees ([Bristol 2014](https://pubmed.ncbi.nlm.nih.gov/25108841/))
bony W/T 2.16±.15. The chosen patella W/T is 2.051 M,2.030 F,
between these observations (individual errors are not estimated).
Dry skeleton centering [.13±.04 in adult 428 skeletons](https://pubmed.ncbi.nlm.nih.gov/26140030/)
is higher than supine MR .08; we use the latter for the living pose.
[Japanese postmortem CT 220 adults](https://pubmed.ncbi.nlm.nih.gov/29338906/)
reported ~20 cc patellar volume separator, and [Turkish CT 2026](https://pubmed.ncbi.nlm.nih.gov/42726139/)
overall volume 9.60–30.50 cc, median16.30. Generated sex neutral
patella volumes 22.05/14.75 cc lie within the external broad range; not fitted to these data.

### Hyoid

[Dursun et al. 2021](https://doi.org/10.2399/ana.21.827696), Table 4:
216 neck CTs (104 M,112 F, ages 10–98; teen observations therefore
included). We use sex-mean adult-like reference geometry with explicit
age-cohort caveat and symmetrical mean bilateral horns.

| Target | Male | Female |
|---|---:|---:|
| A, whole AP | 39.01±4.54 | 34.08±3.47 |
| B/C, projected greater horn length | 29.64/29.34 | 26.90/26.52 |
| D/E, whole greater horn vertical height | 8.68/8.55 | 7.38/7.51 |
| F, body width | 25.08±3.29 | 20.73±2.88 |
| G, body height | 10.18±.34 | 9.70±.61 |
| H, posterior tip-midpoint span | 42.45±5.87 | 37.52±4.59 |
| I, tip to vertebral region | 4.78±3.22 | 4.34±3.21 |
| alpha, angle between greater horns | 36.42°±9.24 | 38.27°±9.31 |

[2025 Egyptian CT](https://doi.org/10.1038/s41598-025-85518-w),
300 main observations + 60 validation: separate body thickness 6.99/5.80,
lesser horn span 26.33/22.35; use these fact values as cross-cohort
shape anchors. Their body widths/heights differ modestly, AP and horn
lengths differ substantially; not an individual covariance fit.

[Keven et al. 2024](https://doi.org/10.2399/ana.24.1511467), 51 adult
CTs age 19–29, Table 1: greater horn lower end width 4.93/3.53,
height/section proxy 7.51/5.45; upper end width 2.78/2.78 and
height proxy 3.03/2.94. Use local section proxies and keep a tapered
intermediate shaft. Exact local orientation, midsection and lesser horn
heights are priors. The source uses separate linear measurements of the
lower/upper end, not normal-plane cross-sectional areas.

Independent [Fakhry et al. 2013 180 adults](https://pubmed.ncbi.nlm.nih.gov/23456326/)
AP 39.08/32.50, width 42.29/38.61, horn angle 38.78°/44.09°.
Our Dursun AP means differ .07/1.58 mm; H midpoint span and Fakhry
gross width are not identical definitions; generated overall width
43.48/38.52 differs 1.19/−.09 mm from Fakhry. The angles differ
2.36°/5.82°. [Celik and Oktay 200 adult CT](https://doi.org/10.1007/s00276-024-03538-z)
also finds C3 the modal level and reports bone volume 2609.6/1575.9
mm³. This is an independent group check, not matched specimens.
CT segmentation/slice thickness introduces substantial volumetric
protocol bias ([Werner et al.](https://doi.org/10.1002/ar.23157));
we do not enlarge measured horn/body dimensions to force agreement.

## Forward equations and constructed surface

Let k=FEB/GoldmanNeutralFEB and kt=TPB/GoldmanNeutralTPB. The
cohort transfer A=a*k, B=b*k preserves sex means and independent
body morphs; this is a proportional prior across independent sources,
not an individual paired regression. The old FAPD shaft width no
longer stands in for sagittal condyle depth. Distal mesh includes
supracondylar loft stations, a wide rim, two rounded distal load-bearing
lobes, posterior notch and anterior groove. Reference depth 2A and
axial distal reach B are honored; notch center depth follows
D*k, width scale is index*FEB. The actual 3D notch geometry,
width measurement plane, anterior groove depth and curvature are
not fully calibrated; the shape is procedural. The radius r of
the posterior smallest flexion facet is recorded as a target for
future individual articular fitting, not falsely claimed realized.

The tibial plateau is an actual broad flat proximal surface with
TPB ML and sex-specific central AP*kt. Two transition rings form the
metaphysis. Given actual femoral mesh P and tibial direction t:
    projection = max(dot(P - kneePivot, t))
    tibiaStart = kneePivot + (projection + JSW) * t
    tibiaProxy = tibiaStart + proximalOffset * t
Iterate the rest chain length because t depends on knee/ankle
height. The shared animation pivot remains at the femoral condyle
center. This preserves physical long lengths, separates two
surfaces by the reference projection, and adjusts body stature.
No post-hoc whole-body scaling is applied.

Patella:
    width,height,thickness = MRI sex means * k
    articularLength = height * 32.9 / 44.6
    ridgeFromMedial = width * .43
    lateralOffset = FEB * .08
    BPI = .80
A rounded triangular outline has convex anterior cortex and
asymmetric posterior crest/facet relief. Inferior articular landmark
is a **real surface vertex**; the AP-separated patella position is
set relative to the distal femur's actual bounding plane, then its
height is solved from the tibial plateau's plane by BPI. Clinical
indices use cartilage-defined lines and particular imaging views;
our geometric implementation is a rest proxy. The kneecap is bound to
thigh, not yet a sliding cam/ligament model. Skin knee sections now
follow bony breadth and patellar protrusion, with padding as a prior.

Hyoid:
    alphaHalf = alpha / 2
    hornRootX = tipSpan/2 - hornLength*sin(alphaHalf)
    hornRootZ = tipZ + hornLength*cos(alphaHalf)
    tipZ = C3 anterior body plane + observed gap
    body anterior = tipZ + wholeAP
The body follows its anterior U-shaped arc and measured maximum
vertical height/depth; horn centerlines taper between observed end
sections. Lesser horn peaks follow their measured bilateral span.
One fused adult mesh is generated; individual fusion states and
soft-tissue/swallowing motion are not modelled. The reference
vertebral level is modal C3, not rigid bone articulation. Hyoid is
bound to neck for preview and does not imply a joint. The reported
I measure is sagittal-view projection, not a surface contact gap.

## Validation and open residuals

CPU sweep: 18 combinations of sex, FML and pelvic breadth, both
knees plus hyoid, 126 closed connected Euler-2 meshes with finite
coordinates, positive signed volume and nondegenerate triangles.
Measured shaft stations and axial long measurements still pass
the 54 sex/length/breadth profile sweep in the legacy test.
Patella dimensions and surface landmark error <.001 mm; tibial
plateau ML/AP, posterior notch depth target, patellar BPI and
lateral offset match; femoral rim AP error <=.007 mm. Bony plane
separation 4.800–5.700 mm knee, 3.530 mm patellofemoral proxy.
No claim of exact sagittal ellipse residual, actual joint
surface congruency, ligament alignment or gait kinematics.

Independent mesh witness:
    node tools/anatomy/export_knee_witness.mjs | python tools/anatomy/check_foot_contacts.py
Six rest-profile knee cases (four bones per case including fibula)
and two neck cases (hyoid/C3/C4), 30,628 sampled vertices.
Zero interpenetrating sampled vertices. This is odd-even
point-in-solid, not a universal triangle collision proof.

Hyoid neutral generated AP 39.01/34.08 and endpoint span 42.45/37.52;
overall ML 43.485/38.517. Body central height and depth follow the
input; the overall vertical extent is 10.832/9.700 including lesser
horns. Neutral generated volumes 1819.5/1011.1 mm³, below independent
Celik/Oktay CT cohort means by 30.3%/35.8%; remaining cross-section,
fusion/threshold and shape variance is unresolved. The endpoints,
horn angle, dimensions and placement are geometric targets, not
patient accuracy.

Whole-body neutral model stature shifts from the foot package's
~1581/1495 to ~1615/1526 mm, while independent Ruff reference remains
~1620/1533 mm. The rest difference is now approximately −4.8/−7.3 mm;
this follows the corrected physical knee linkage, not size matching.
At FML extremes the neutral-other-controls reference discrepancy is
approximately +28.0 to −41.2 mm M, +20.1 to −36.6 mm F. Retain the
difference and do not normalize the individual generated height.

The proximal tibial plateau, true intercondylar spines and corrected
TML endpoint have subsequently been implemented in [TIBIAL_PLATEAU.md](TIBIAL_PLATEAU.md).
