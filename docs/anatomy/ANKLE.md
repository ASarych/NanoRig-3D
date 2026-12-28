# Package 16: talar trochlea and distal tibia/fibula

The old smooth talar ellipsoid and tibial/fibular point caps are no
longer the ankle articulation. Separate continuous, procedural bones
are built from physical dimensions and relative surface registration.
Only neutral adult reference geometry is addressed; no cartilage,
ligament, load deformation or movement law is inferred.

## Individual two-sphere CT model

Yu et al. 2022, [DOI 10.1155/2022/1248990](https://doi.org/10.1155/2022/1248990),
90 healthy adult CT tali (90 **unique subjects**, 46 male/44 female,
48 left/42 right), CC BY. The article fitted medial and lateral
intersecting spheres, with lower and side cutting planes. Individual
geometrical parameters are published in supplementary file 2.
The exact public NCBI OA archive and numerical PDF hashes are in
[talar-fit.json](talar-fit.json); no individual rows or scans are
redistributed. Reproduce from the numerical PDF of the original:
```
python tools/anatomy/fit_ankle.py "Supplementary File 2.pdf" --ts src/talarFit.ts --json docs/anatomy/talar-fit.json
```
Parse/check all subject IDs, sex/side counts and column means. The
footer ordering is ambiguous; published Table 2 confirms the column
assignment. The table raw average-radius SD is 1.925 mm versus 2.09
stated in the paper; use parsed values, not a manufactured correction.

For source medial/lateral radii (R_m,R_l), sphere separation (L)
and lower-plane height (H), derive the **intersection-plane sagittal
chord** (C=2\sqrt{R_m^2-d^2-H^2}), where
(d=(R_m^2-R_l^2+L^2)/(2L)).
All 90 cases give real chords (10.135–37.452 mm).
Fit comparable mean, sex, sex+chord linear models over five folds
split by subject number modulo 5; require ≥5% relative improvement
before adding a predictor. Held-out RMSE:

| target | mean only | sex only | selected |
| --- | ---: | ---: | ---: |
| medial curvature radius | 2.179 | 1.743 | **1.585 mm**, sex + chord |
| lateral curvature radius | 1.876 | 1.562 | **1.464 mm**, sex + chord |
| center separation L | 1.829 | 1.736 | 1.736 mm, sex |
| lower plane H | 2.014 | 1.835 | 1.987 mm, reconstructed from chord |

H is derived from the predicted radii/separation and chord so the
spheres intersect at the actual chord, rather than predicting
incompatible plane height independently (0 invalid held-out cases).
Remaining medial/lateral plane offsets are sex means; angles are
overall means. The source model's own surface comparison was mean
0.43±0.06 mm and maximum 1.41±0.61 mm; **these are not our validation
errors**. Since the derived chord uses the fitted source parameters,
this is conditional geometry cross-validation, not an independent
patient prediction study. The existing dry talar trochlear length
TROL is a cross-cohort proxy for this derived chord, not an observed
equivalent measurement. Source support is expressed by the chord
range; no individual dry-to-CT pairing is available.

Generate the actual medial and lateral upper arcs on their respective
sphere surfaces, joined at x=0. The profile includes both sphere
poles and both chord endpoints, with side cutting planes derived from
the source angles. Their orientation sign, rounded shoulder and
transitions to the previously calibrated **lower talar body, neck
and head** are construction priors, not measured surfaces. Preserve
the original dry talus total AP length, lower section shape and
Auerbach talocalcaneal height. Use independent source parameters
rather than uniformly rescaling a template.

## Distal tibia and fibula

- Zhuang et al. 2025, [DOI 10.1186/s12891-025-08959-4](https://doi.org/10.1186/s12891-025-08959-4),
  50 healthy CT ankles; 23M/27F (10 left M/13 right M; 10 left F/17
  right F). Sex-specific weighted reference means for distal tibial
  width/depth, sagittal articular chord/depth, medial and lateral
  malleolar axial projections and overall malleolar breadth from
  Table 3. Transfer sizes by TML relative to each repo neutral sex
  reference: not a demonstrated within-person OLS relationship.
  The paper's sagittal talar articular length is **not** the dry TROL
  or fitted intersection chord, and must not be substituted.
- Pandit et al. 2023, [DOI 10.18203/2320-6012.ijrms20231620](https://doi.org/10.18203/2320-6012.ijrms20231620),
  50 dry tibiae, direct forward medial-lateral articular width
  (24.8+0.62(2.5/21.4)(TML-361.1)), fibular-notch AP width
  (23.0+0.30(2.7/21.4)(TML-361.1)). Source length endpoint definition
  is not identical to Goldman intercondylar spine TML; transfer is
  explicitly approximate. Uncorrelated notch height is not predicted
  from length by reversing a regression.
- [44 dry tibiae](https://pubmed.ncbi.nlm.nih.gov/39043950/): medial
  malleolus AP 25.08±2.13 mm, fibular notch depth 3.60±1.04 at plafond,
  height 48.21±10.51, posterior malleolus breadth/height 21.41±3.26 /
  6.74±1.56 mm. Distinct notch dimensions drive the actual excavation.
  The narrow-width 11.33 mm is a separate [dry osteometry study](https://www.jebmh.com/articles/morphometric-study-of-the-articular-surfaces-of-bones-forming-the-tibiofibular-mortise-in-south-indian-population.pdf.pdf#page=3)
  used as the medial ML construction width. Cross-cohort dimensions
  do not define exact attachment sites.
- [Biswas et al. 2026, 300 dry fibulae](https://pubmed.ncbi.nlm.nih.gov/41914091/),
  152 right/148 left: weighted coronal and sagittal width about
  16.97 and 23.04 mm, malleolar height 25.63 mm. Separate
  [20 CT](https://pmc.ncbi.nlm.nih.gov/articles/PMC8792703/) source
  shows distal shape transitions; different measurement definitions
  (bicortical line ratio 0.56 versus overall maximum width/height).
  No endosteal/canal width is treated as the outer contour.
- [10 unloaded CT ankles](https://doi.org/10.1186/s13047-015-0086-5):
  medial, plafond and lateral bony joint distances 1.70±.13,
  2.04±.29, 2.13±.20 mm. These are neutral **source references**,
  not predicted dynamic contacts; do not pool with weight-bearing
  CT or assume zero cartilage thickness. 50-ankle CT projected
  sagittal gaps independently agree in order (~1.8–2.0 mm).

The tibial distal patch has a genuine curved concave sagittal
plafond, enlarged metaphysis, medial and posterior malleolar
processes and lateral fibular excavation. Malleolus dimensions and
plafond width/chord/depth are independent field parameters; smooth
transitions and lobe placement remain shape priors. The exact axial
extreme is the formed medial tip; the fibula tip is projected from
the matched CT intertip offset, with its own distal cap and unchanged
overall length regression. The two patches stitch to the 80% shaft
station, preserving all five prior shaft sections. The former ankle
height used an arbitrary shaft-radius correction; the new tangent
reference is loaded heel pad + TCH + 2.04 mm. The distance from this
axis reference to the actual physical medial tip is the measured
malleolar projection. No skeleton-wide rescaling to restore a target
stature. Goldman's **proximal intercondylar spine endpoint** is still
approximated by the old proximal cap, so the anatomical TML endpoint
definition remains partially unresolved until that independent
knee repair; exact numerical axial length is not enough.

For a safe neutral placement the actual generated talar triangles
are rasterized in the canonical ankle frame (0.8 mm surface grid),
and the distal field is constrained by a continuous sampled height
envelope with a fixed 0.5 mm sampling allowance. The envelope is a
construction correction, not an exact SDF, medical joint law or
external source mesh. Actual contacts are evaluated independently
on the final assembled triangles and sampled vertices.

## Independent geometry witness

```
node tools/anatomy/export_ankle_witness.mjs | python tools/anatomy/check_elbow_contacts.py
```
Six neutral sex/FML profiles, four bones per case. 142,198 sampled
vertices, no vertices inside any other neighboring bone. Candidate
vertex-to-triangle minimum-distance ranges (mm):

| pair | min–max |
| --- | ---: |
| distal tibia–fibula | 1.416–2.006 |
| tibia–talus | 1.388–1.938 |
| fibula–talus | 2.751–3.211 |
| calcaneus–talus | 1.679–1.946 |
| tibia–calcaneus | 21.915–28.972 |
| fibula–calcaneus | 8.668–13.723 |

These are sampled candidate distances rather than exact all-triangle
or cartilage distances, and disclose discrepancy from the nominal
source gaps instead of presenting targets as measurements. There is
no claim of collision-free motion or of clinical/surgical suitability.
The talus lower articular facets, complete tibial incisura, detailed
lateral malleolar fossa, tibial spine landmarks and individual coupled
joint posture remain open. Attribution and factual numerical
measurements only; no source mesh, raw subject data, scans, licensed
figures, or temporary generated geometry committed.

Local full CPU regression: **33/33 passed**. The dedicated ankle test
checked 36 manifold, consistently oriented solid surfaces on both
sides across six adult reference profiles. The actual two dome poles
and two axial sagittal chord points coincide to <0.005 mm, actual
malleolar intertip projection differs by at most 0.055 mm. The gross
malleolar breadth residual reaches 9.614 mm against the independent
50-ankle CT group reference; this is an unresolved cross-cohort
packing/dimension mismatch, not hidden by rescaling the talus or
malleoli. All five shaft section dimensions and overall numerical
bone length remain unchanged. Neutral model/reference stature
1601.61/1619.54 mm (difference -17.93 mm, unrounded) male,
1513.86/1532.89 mm (-19.03 mm) female; six sex/FML corners range
-55.97 to +16.40 mm. No manual adjustment to force stature agreement.
Independent full-foot contact witness additionally checked all 26
solids for each of six profiles (108,552 sampled vertices), zero
vertex penetrations.

The remaining proximal TML endpoint defect documented above was
subsequently corrected in [TIBIAL_PLATEAU.md](TIBIAL_PLATEAU.md);
the metrics here refer to package 16 before that change.
