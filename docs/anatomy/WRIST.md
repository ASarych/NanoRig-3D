# Package 18: measured wrist epiphyses, distal forearm and hand registration

The distal radius and ulna are no longer generic shaft-radius
caps. The radius has distinct inclined articular rim landmarks,
radioscaphoid/radiolunate fossae, real sigmoid notch and Lister/EPL
dorsal cortical relief. The ulna has an independent eccentric
head, articular seat, styloid and foveal recess. Both are stitched
to the existing independently measured shafts and proximal
epiphyses. This is neutral adult procedural anatomy, not
patient-specific motion, ligament or surgical geometry.

## Forward maximum distal breadth versus radius length

[Baumbach et al. 2012](https://doi.org/10.1016/j.ejrad.2011.02.030),
Tables 2–3, two independent original cohorts. Do not invert their
published radius-length-from-width regression. Their sex-adjusted
linear model has a common slope b for length as the outcome and
separate sex intercepts. Let SLL and SWW be sums of within-sex
squared deviations from the reported SDs, using (n−1) weights.
Then covariance SLW=b*SWW, so the **forward** width-on-length
slope is:

    beta = b * SWW / SLL
    width = sex_mean_width + beta * (RML - sex_mean_length)

| cohort | n M/F | RML mean (SD) M/F mm | width mean (SD) M/F mm | b length-on-width | recovered forward beta |
| --- | --- | --- | --- | ---: | ---: |
| B osteometric board/caliper | 59/76 | 245.7 (12.6) / 220.4 (10.4) | 36.28 (3.56) / 32.11 (2.25) | 1.3404 | .08627093 |
| A normal radiographs | 49/51 | 260.4 (15.3) / 233.2 (13.3) | 33.44 (2.03) / 28.73 (2.04) | 3.4172 | .06907009 |

This reconstructs a sex-conditioned common forward slope from
rounded sufficient statistics, not the reciprocal slope and not
a new fit to raw scans. Within-sex R² approximately .116/.236;
pooled residual SD 2.723/1.779 mm (in-sample estimates, not
held-out individual results). Cohort B uses board/caliper measures
and is more compatible with the Goldman maximum dry radius
length; older German source population. A uses radiographic
head center-to-styloid and width definitions, younger Austrian
cohort; independent protocol comparison. The B prediction at
the A cohort's mean radii is about 4.1/4.5 mm greater than A
observed width, so do not pool the two definitions into false
precision. Both are retained in the target receipt.

## Independent articular shape measurements

- [Asai et al. 2024](https://doi.org/10.3390/diagnostics14182005),
  79 unaffected wrist CTs (38M/41F). Sex-specific direct Pearson
  height-to-articular-transverse-chord formula, height in cm:
  male 27.8 + .33(2.3/7.5)(h−167.4), female
  24.2 + .47(1.7/5.7)(h−155.7). The source within-sex
  correlations .33/.47 have in-sample approximate residual
  2.17/1.50 mm; no individual validation. Height is the existing
  independent FML stature reference, **not** a forced geometry
  height. AP articular chord 14.5±1.3 / 12.9±1.0 mm uses sex
  means because within-sex height correlation .23/−.04 is weak
  and nonsignificant. The articular transverse chord is
  styloid-to-volar sigmoid edge, not overall caliper width.
- [Ikumi et al. 2022](https://doi.org/10.3390/diagnostics12123212),
  100 untreated contralateral wrists, 50M/50F: 3D radial inclination
  24.2±4.0 / 25.7±3.1°, palmar tilt 10.9±5.1 / 13.2±4.4°.
  Explicit source rim landmarks: radial styloid, volar and dorsal
  sigmoid-notch edge. Source reported 3D distances from shaft
  articular origin, but numerical vector components were not
  tabulated. Do not interpret Euclidean distance as an axial length;
  source 3D landmarks in code are reconstructed from independent
  measured chords and tilt angles. Axis-intersection position
  inside articular chord and styloid AP offset remain shape priors.
- [Thom et al. 2019/2020](https://doi.org/10.1177/1558944719831239),
  74 older cadaver CT forearms. Methods claim 37 male while
  abstract gives 40M/34F; retain this source discrepancy. Direct
  sex means: scaphoid AP fossa 13.92/11.65 mm, lunate AP
  17.48/14.65, sigmoid notch ROC 17.51±5.75/18.91±6.44.
  Their Pearson/PCA relations are log-transformed and pooled
  across sexes; do not apply those r values to raw SDs.
  Fossa chord size transfer by RML relative to repository
  sex-neutral RML is a cross-cohort prior, not fitted individual
  covariance.
- [Peymani et al. 2019](https://doi.org/10.1177/1753193419876203),
  healthy control subset 35 people/56 wrists (exclude 28
  pathological wrists). Selected scaphoid/lunate surface
  concavity .7/.8 cm^-1; use inverse group values 14.286/12.5 mm
  as representative curvature radii, not averages of individual
  reciprocal radii. Separate local cup graphs model their
  independent AP chord and curvature; quarter-width ML and
  smooth rim transition are shape priors. [Suojärvi et al. 2020](https://doi.org/10.1002/ca.23615)
  describes triangular scaphoid vs quadrilateral lunate facets,
  with radial scaphoid part convex; that mixed convex/concave
  detail and actual facet area remain open.

## Distal cortical sections and true radioulnar joint

- [Baumbach et al. 2017](https://doi.org/10.1186/s12880-017-0193-9),
  86 CT radii, CC BY 4.0; actual Table 1 section widths/depths
  at Lister, middle and proximal planes: M (33/23.8),
  (31.2/21.6), (28.6/18.6); F (29/21), (28.2/19.5),
  (26.3/17.2) mm. Mean planes 3.5±.6 mm apart; the source
  proximal plane is half the styloid-to-Lister axial distance
  proximal to Lister, thus implied mean source styloid-to-Lister
  14 mm. Use measured dimensions as independent section targets,
  not a single rescaled geometry. Radius lacks measured CSG
  5-station diaphysis in the earlier dataset; its actual measured
  midshaft section is retained, no invented station data.
- [Pichler et al. 2009](https://doi.org/10.1177/1753193409101471),
  30 CT forearms: Lister prominence height3.3, length13.2 mm.
  [198 CT/26 cadaver forearms](https://pubmed.ncbi.nlm.nih.gov/39469874/)
  report Lister width5.4, length12.6, peak 54% from radial side.
  [100 dry radii](https://pubmed.ncbi.nlm.nih.gov/19084168/) EPL
  groove depth2.8. Lister prominence is generated within the
  measured AP depth, not added twice. The EPL channel is open
  on the dorsal cortex (no artificial through hole).
- [Li et al. 2023](https://doi.org/10.3389/fsurg.2023.1120030),
  100 healthy adults (200 bilateral wrists; **not** 200 independent
  people). No significant sex difference in the reported values,
  so use overall means: ulnar head transverse/AP 18.815/16.44 mm;
  styloid length4.52; neutral DRUJ gap .905; sigmoid notch AP
  12.885 and proximal-distal height7.75. Independent source
  notch ROC17.51/18.91 derives local sagittal chord sag
  R−sqrt(R²−(AP/2)²); source [Daneshvar et al. 2016](https://doi.org/10.1016/j.jhsa.2016.08.012)
  100 cadaver forearms independently reports notch radius
  ~18.2 vs ulnar head ~8.2 mm. Do not force matching radii.
- [Sharma et al. 2011](https://pubmed.ncbi.nlm.nih.gov/21947145/),
  100 dry ulnae: mean maximum seat height 6.4 mm from left/right
  means, pole width5.75, styloid length5.1 (comparison to Li
  CT). [Independent distal ulna anthropometry](https://www.sciencedirect.com/science/article/pii/S0363502302428833)
  reports head eccentricity2.5±1.4 mm anterior and medial;
  equal diagonal components are an unmeasured direction prior.
  Foveal depth and exact styloid orientation remain local shape
  priors.
- [121 asymptomatic neutral CBCT wrists](https://pubmed.ncbi.nlm.nih.gov/37774688/):
  sex means ulnar variance −1.9/−1.1 mm, overall −1.6±1.5
  (range −5.3…+2.4). Radiographic means differ by projection
  and grip; do not pool with dynamic poses. Place independent
  styloid tip from actual radial volar sigmoid landmark, source
  neutral UV and measured ulnar styloid length:

      s1 = RML - radialOffset - yVolar + UV + ulnarStyloidLength

  This retains the previously calibrated independent ulna length
  and determines its different proximal placement. The old
  assumption UL tip ≈ radial tip−1 mm gave a distal-position
  discrepancy of roughly 8 mm. Moving the proximal ulna exposed
  a disconnected posterior cortical wall in the old local
  ellipsoid approximation; a continuous posterior olecranon
  cortex now bridges to the coronoid while the humeral/radial
  articular cavities are genuinely subtracted. No new source
  length adjustment. The UV value measured in QA is a projected
  head-pole-to-distal-sigmoid-rim proxy, not the entire published
  curvature-landmark imaging algorithm.

## Hand placement relative to actual wrist

[Foumani et al. 2013](https://doi.org/10.1016/j.clinbiomech.2012.11.005),
10 healthy neutral wrists: static CT distance-map means at
parallelism 15° radioscaphoid1.37±.37 and radiolunate1.48±.33 mm.
Dynamic minimum means .91/1.17 are NOT substituted for neutral.
The previous construction aligned proximal carpal geometry beyond
a generic radial tip rather than the actual articular surface.
Now the hand is placed relative to the fossa centers, with a
bounded independent proximal-row axial adjustment (±3 mm) from
the sagittal articular height differential and a common axial
clearance solve using sampled generated bone vertices. All 27
bone lengths, local CMC/MCP links and the eight carpal dimensional
targets remain independent and unchanged. Pairwise carpal packing
planes are recomputed from the new centers. The field clearance
is not an exact Euclidean SDF or motion law; actual candidate
distance witnesses are reported independently. Ulna does not
directly articulate with the carpus: TFCC and subject-specific
ulnocarpal distances remain unresolved.

Only factual source measurements and original equations/surfaces
are incorporated. No primary scan, source mesh, source article
figures or individual patient data are redistributed, including
sources with restricted publisher terms.

## Validation

The complete initial local suite executed 34 tests; 33 passed, and the
existing elbow face-area test found a 6.75e-8 mm² doubled-area triangle
on the distal ulna after Float32 conversion. A tangential sampling-grid
phase offset for the distal ulna (not a change to its field or anatomical
anchors) removed that artifact. Both the existing elbow and new wrist
regressions were then rerun on the corrected source: 2/2 passed.
The elbow test covers 36 complete solid surfaces, all Euler 2,
consistently directed manifold edges and positive volume; minimum doubled
triangle area 2.964e-5 mm². No triangle removal was used.

For the six crossed male/female arm/leg controls, actual radial rim
landmarks were exact within 0.005 mm; residual against dry-bone gross
width up to 3.555 mm, against the CT section ML/AP dimensions up to
1.453/0.143 mm, against ulnar head diameters 0.030 mm, and the UV-like
projection 0.024 mm. Nearest sampled surface points to the named
notch/fossa/Lister/groove targets were within 0.255/0.375/0.490/0.753 mm.
These are internal reconstruction metrics against distinct source
protocols, not an independent individual CT reconstruction.

Independent final contact witness:
```
node tools/anatomy/export_wrist_witness.mjs | python3 tools/anatomy/check_wrist_contacts.py
```
The six crossed body profiles contained 369,404 sampled vertices from
the complete humerus, radius, ulna and eight carpal bones on the left.
No sampled vertex penetrated any of the other solids. Actual candidate
surface-distance ranges (mm): humerus–radius 2.009–2.052,
humerus–ulna 2.848–2.883, proximal radioulnar 1.943–2.822,
distal radioulnar 1.845–2.133, radiocarpal scaphoid 1.948–2.831 and
lunate 1.364–1.444. Ulnocarpal gaps were 7.435–9.357 (lunate) and
10.999–12.478 (triquetrum). In particular the distal radioulnar
candidate gap remains larger than the separately measured 0.905 mm
reference; a static TFCC-preserving wrist is not claimed. These are
vertex-in-triangle-solid and candidate triangle-distance witnesses, not
all-triangle continuous collision detection or dynamic joint validation.
