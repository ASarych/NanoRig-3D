# Package 17: tibial plateaus, intercondylar spines and TML endpoint

The [Goldman measurement definition](https://web.utk.edu/~auerbach/GoldMeasures.pdf#page=4)
defines maximum tibial length from the superior intercondylar spines
to the distal aspect of the medial malleolus, projected along the
diaphyseal axis. Packages 3–15 used generic terminal caps; package
16 formed the actual distal medial malleolus. This package corrects
the other physical endpoint: the two actual proximal spine peaks
are generated above two distinct tibial articular surfaces rather
than counting the plateau plane as the most superior bony point.

## Independent source measurements

All values below are factual numerical references from primary
studies, not patient meshes or a pasted atlas. No raw subject data,
source figures or clinical scans are distributed.

- [Akcaalan et al. 2024](https://doi.org/10.1186/s12891-024-07999-6),
  Table 1, verified in the author's open access article XML:
  200 adult MRIs with intact ACL (97M/103F); a separate 200 injured
  subjects are **not** included. Medial/lateral spine height
  8.2±1.3 / 7.5±1.5 mm measured perpendicularly from the line through
  the lowest articular surfaces of medial/lateral tibial condyles;
  coronal peak-to-peak distance 13.0±2.0 mm; plateau line length
  73.6±5.8 mm; intereminence angle 116.9±12.0°; line joining peaks
  relative to joint line 5.5±3.4°. Last angle is an independent
  comparison, not forced into mutually inconsistent group means.
  Use actual predicted Goldman TPB / 73.6 as a **group transfer**
  for size-related heights/distances; source MRI line width and dry
  maximum breadth differ by measurement definition.
- [Zhang et al. 2018](https://doi.org/10.1097/MD.0000000000011632),
  157 adult 3D-CT/radiograph examinations, Table 1: use 3D-CT only.
  Central/medial/lateral AP 44.44/46.66/42.44 mm male,
  39.86/41.88/37.78 female. Posterior medial/lateral slope
  8.24/5.70° male, 7.71/5.52° female. Independent AP sizes
  conditioned via the existing TPB / sex-neutral TPB transfer.
- [Hashemi et al. 2008](https://doi.org/10.2106/JBJS.G.01358):
  55 skeletally mature MRI subjects (22M/33F). Medial subchondral
  concavity depth 3.1±.99 / 2.7±.76 mm; no statistically significant
  sex difference, pool 2.86 mm. Lateral articular region mostly flat,
  despite convex outer contour. Coronal slope 3.5±1.9 / 2.5±1.9°.
  Their different sagittal slope measurements are retained as a
  protocol comparison, not pooled with CT. The joint-line tilt
  applies to articular rim reference; transferring it to the lower
  articular line used by Akcaalan is a definition-qualified prior.
- [Grammens et al. 2021](https://doi.org/10.1007/s00167-020-06218-8),
  Table 1, 16 control knees normalized by the authors to compare
  shape across sizes. Medial/lateral spine AP position 20/18 mm
  from the posterior plane for AP 52 mm; medial/lateral heights
  8/7 mm, peak separation 11 mm. Use the AP position fractions only
  as a cross-study placement prior, not raw unscaled data. Independent
  control heights and width are consistent in order with the
  higher-n intact-ACL measurements.
- The prior radiographic minimum medial JSW source
  [Beattie et al. 2008](https://doi.org/10.1186/1471-2474-9-119)
  (119 healthy adults, male/female 5.7/4.8 mm) is retained as the
  projected reference plane separation, not a universal closest
  3D bone distance.

## Geometry

Canonical X lateral, Y distal, Z anterior. Construct the lower
articular line tangent and proximal normal from coronal slope.
Place both spine peaks at the independent perpendicular source
heights and solve the along-line separation from the measured
coronal Euclidean peak distance. Subtract the minimum of the two
axial Y coordinates to put the physical superior TML endpoint
exactly at Y=0. The coronal angle between the two peaks and central
valley is solved by bisection using the measured 116.9°; valley
AP and base widths remain shape priors. The independently averaged
heights and widths predict about 3.1° for the peak-to-joint line
angle versus the 5.5° source mean; averages need not preserve a
nonlinear individual angle. No artificial change to match both.

An independent medial bowl and lateral near-flat articular graph
have the source posterior slopes and medial depth; the planform
interpolates all three AP chords at the central and quarter-width
lines, with measured TPB at the ML poles. Their connections and
metaphyseal shape use a smooth local construction, not a measured
distribution of cortex thickness. A closed solid with an actual
intercondylar saddle is stitched to the 20% shaft station and the
already calibrated distal ankle patch; all five shaft stations
and exact numerical TML remain unchanged.

The body solver now offsets the patellar and tibiofemoral
registration using the **actual articular line reference** rather
than the more superior physical spine tip. No artificial length
or stature correction. The previous generic proximal pivot is
retained as a virtual articulation reference, not an assertion
that all bony rotation centers lie on one axial line.

## Validation

Full local rig/mesh/anatomy CPU regression **33/33 passed**.
The existing 126-solid knee/hyoid witness now checks actual
spine peaks and valley, the two ML poles, all three independent
AP chord endpoints, and medial/lateral slopes. Every explicit
source-conditioned landmark coincides with an actual mesh vertex
within 0.005 mm; sampled medial basin depth error ≤0.026 mm.
The 54 combined stature/arm/pelvis cases still preserve exact
numeric maximum bone lengths and all five shaft stations. The
source medial/lateral height and coronal angle constraints are
tested on actual vertices, not only in the target parameter object.

Independent neutral knee contact:
```
node tools/anatomy/export_knee_witness.mjs --knee-only | python tools/anatomy/check_elbow_contacts.py
```
Six adult profiles, four complete bones per case, 450,018 sampled
vertices, zero vertex penetrations. Candidate actual 3D closest
vertex-to-triangle distances (mm): femur–tibia 2.691–3.544,
femur–fibula 25.784–29.982, femur–patella 6.107–7.576,
tibia–fibula 1.416–2.006, tibia–patella 22.115–26.379,
fibula–patella 57.416–67.012. The 4.8/5.7 mm radiographic
tibiofemoral and 3.53 mm patellar plane references must not be
confused with actual candidate Euclidean gaps. The patellar
contact discrepancy remains an explicit open registration task.
This witness is not an exhaustive triangle intersection or
motion/ligament test.

With the two true tibial endpoints, neutral model / independent
Ruff stature is 1593.87 / 1619.54 mm (male, difference -25.67 mm)
and 1506.95 / 1532.89 mm (female, -25.94 mm); across six sex/FML
corners the difference spans -63.97 to +8.88 mm. This is preserved,
not corrected by changing the calibrated lengths. Remaining:
proximal tibial tuberosity and specific proximal tibiofibular
articular facet, coupled subject-specific pose, articular cartilage
and menisci, precise femoral trochlea contact, dynamics and
independent 3D patient validation. Not for clinical use.
