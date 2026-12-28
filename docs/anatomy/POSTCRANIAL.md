# Postcranial calibration, package 3
Partial adult-human long-bone geometry and pelvis measurement targets.
Not a fully articulated anatomical body; no claim that the torso, shoulder
girdle, spine, hands or feet have been osteologically calibrated.

## Evidence and fit
Auerbach BM and Ruff CB (2004/2006), [Goldman osteometric dataset and source
terms](https://volweb.utk.edu/~auerbach/GOLD.htm). See the distributor's
GoldMeasures.pdf for measurement definitions. Dataset 1538 historical
skeletons, measurements of paired humerus, radius, femur and tibia plus pelvis;
not scans of modern living patients. Research download is offered with required
citation. The CSV lacks the spreadsheet's colors marking estimated measures,
so estimated measurements cannot be separated here. Exclude uncertain sex
labels 0?/1?; average bilateral measurements when both exist, use the side
available otherwise. Do not copy raw data into Git.
```
python3 tools/anatomy/fit_postcranial.py Goldman.csv docs/anatomy/postcranial-fit.json src/postcranialFit.ts
```
The [fit record](postcranial-fit.json) contains checksum, per-target complete
case counts (1217–1404), numerical coefficients, uncertainty quantiles and
held-out errors. Model choice is minimum RMSE across groups held out by reported
historic geographic Location (45 distinct source locations), not shuffled
measurements of the same individual; all three model classes see identical
complete cases per target. Data may be historically and geographically biased.

Independent physical controls FBL (femur bicondylar length), HML (maximum humerus
length), and BIB (bi-iliac breadth), mm:

| profile | FBL p05/50/95 | HML p05/50/95 | BIB p05/50/95 |
| --- | --- | --- | --- |
| male | 389.7 / 434.0 / 483.1 | 280.8 / 315.4 / 347.5 | 237.0 / 267.0 / 294.0 |
| female | 363.0 / 399.3 / 438.0 | 260.1 / 289.8 / 315.3 | 225.5 / 257.3 / 283.0 |

The female absolute BIB sample median is lower, but BIB/FBL is higher
(0.644 vs. 0.615); this corrects the old universal female-wider-pelvis assumption
without confusing pelvic morphology with absolute breadth. These are cohort
references, not classifications or hard universal anatomical limits.

| target | proportional axis RMSE mm | selected RMSE mm |
| --- | ---: | ---: |
| TML tibia maximum length | 11.956 | 11.956 (proportional) |
| RML radius maximum length | 9.648 | 8.711 |
| FHD femoral head diameter | 2.676 | 2.215 |
| FEB femoral epicondylar breadth | 4.323 | 3.435 |
| FMLD/FAPD femoral shaft diameters | 2.190 / 2.199 | 1.857 / 2.049 |
| HHD humeral head diameter | 2.555 | 2.309 |
| HEB humeral epicondylar breadth | 3.727 | 3.334 |
| HMLD/HAPD humeral shaft diameters | 2.191 / 1.932 | 1.949 / 1.804 |
| RMLD/RAPD radial shaft diameters | 1.643 / 0.922 | 1.560 / 0.912 |
| TPB tibial plateau breadth | 4.129 | 3.408 |
| TMLD/TAPD tibial shaft diameters | 1.775 / 2.253 | 1.673 / 2.080 |
| IBL iliac blade ASIS-to-PSIS length | 7.115 | 6.070 |
| AcH acetabular internal diameter | 2.999 | 2.328 |
| FML femur maximum length | 3.533 | 3.527 |

## Geometry and constraints
Each side has separate stable IDs: femur, tibia, humerus, radius. Generate
geometry from the extreme-to-extreme measured length (FML for femur, not
FBL; HML/RML/TML), elliptical midshaft ML/AP diameters and available proximal/
distal targets. Three section rings plus caps are a coarse geometric proxy,
not the real epiphysis shape. Head diameter HHD/FHD is modeled spherically;
epicondylar breadth HEB/FEB and tibial plateau breadth TPB determine a lateral
section. Missing AP joint end diameters and joint-center offsets use explicit
shaft-radius approximations. Center-to-center span is length minus both
end offsets: it is **not** the caliper maximum length. Remaining missing
individual articular surfaces and relative orientations require paired CT
or validated data. No claim about collision, congruence or biomechanics.

The hip–knee–ankle and shoulder–elbow–wrist center chains propagate measured
lengths; in body preview existing torso/head move with pelvis position,
while soft tissue lofts still use prior profiles around the new skeleton.
BIB determines iliac crest lateral span exactly, whereas IBL/AcH remain
targets until actual pelvic shape is implemented. Hip center spacing
scales estimated reference width by BIB/reference BIB (unfitted prior).
Projected hip-to-knee lateral offsets preserve the original rest pose,
no longer use the so-called Q-angle. Actual Q-angle uses ASIS, patellar
center, and tibial tuberosity; see [radiological study](https://pmc.ncbi.nlm.nih.gov/articles/PMC6738274/).
Display the modeled femoral shaft inclination instead, clearly a proxy.
Displayed stature is the resulting model height proxy (prior axial chain
plus measured leg correction), not a validated stature regression.
Shoulder breadth, thorax, spine, feet/hand length still use engineering priors.

Studio's skeleton toggle shows generated head and long-bone mesh surfaces
attached to the existing animated hierarchy, and helper lines for unmodelled
bones; returns to unchanged skin rendering when disabled. Related UI controls
and camera use current landmark positions rather than the old fixed head
height. Source-local CPU verification: 54 independent control combinations
(432 individual long-bone meshes), exact end-to-end lengths and ML/AP shaft
diameters within 0.001mm floating rounding; closed two-sided edge incidence,
finite positions, invariant joint span, BIB right/left crest distance.
No independent anatomical surface error or full body visual validation yet.

Package 4 supersedes the fixed hipSpacing proxy and unmodeled pelvic surfaces: [PELVIS.md](PELVIS.md). The source-reference H-point now drives hip centers, with independent BIB/IBL constraints and separate procedural pelvic bones.

Package 7 supersedes the single-section femur/humerus/tibia geometry and
missing companion bones. [DIAPHYSIS.md](DIAPHYSIS.md) records CSG-derived
shaft profiles, separately calibrated ulna/fibula lengths and limitations.

Package 8 now generates a pectoral girdle, using 29 source landmarks in
each scapula and a separately measured clavicle S-curve. Shoulder
registration replaces the former fixed shoulder breadth proxy; see
[SHOULDER.md](SHOULDER.md) for the fit and remaining cross-source posture error.

Package 14 replaces the original humeral distal/radial proximal caps and
ulnar proximal cap with source-conditioned articular surfaces and their
neutral registration; see [ELBOW.md](ELBOW.md). Earlier shaft calipers
and separately fitted length targets remain intact.

Distal tibial and fibular epiphyseal anatomy, actual medial/lateral
malleoli and source-conditioned neutral talar registration are now
described by [ANKLE.md](ANKLE.md); proximal intercondylar spine endpoint
remains an explicit open definition defect.

The proximal intercondylar endpoint and the distinct articular
plateaus were subsequently corrected in [TIBIAL_PLATEAU.md](TIBIAL_PLATEAU.md).
