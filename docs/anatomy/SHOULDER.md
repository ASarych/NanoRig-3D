# Pectoral girdle calibration, package 8

Separate bilateral clavicles and scapulae now generate curves and cortical
surfaces from empirical dimensions/landmarks; no imported or warped bone
mesh. Clavicle and scapula anchors drive shoulder position and hence the
existing measured humerus/radius joint chain. This is a rest-pose skeletal
construction, not a fitted shoulder-motion or clinical contact model.

## Scapula: calibrated landmarks, not a mesh model

Lee, Lawrence and Rainbow (2024), [primary article](https://doi.org/10.1111/joa.14124)
and [licensed data](https://doi.org/10.5683/SP3/PHVS3D), CC BY 4.0.
Input `SubjectDemographicsAndLandmarks.xlsx` (Dataverse file 714668,
97,668 bytes, exact SHA256 in receipt). We downloaded only the original
coordinates and metadata spreadsheet; neither the source's *.ply templates nor
its R-based thin-plate-spline mesh warps are used. SubjectInfo and Landmarks
IDs match one-to-one: 125 participants, 29 three-coordinate landmarks in mm.
Exclude symptomatic shoulders, known full-thickness tears, unknown cuff
condition and absent stature; 84 complete participants (33 male, 51 female).
Inclusion does not imply absence of every shoulder pathology.

The source Table 1 describes all points. Construct local origin at the
center of glenoid extents 15–18, lateral axis along 5→25 (root of spine to
external acromial angle), superior axis by projecting 7→5 perpendicular to
lateral, and anterior sign from 16→17. This uses the TS–AA–AI landmark
triad consistent with the independent standing CT study; it removes
global translation, rotation, and side orientation but **not** physical
size. Each subject provides one coordinate array. For each sex use mean
local coordinates and source mean stature, compare four model classes.
Whole-ID-prefix groups held out (RCC, RCK, U_, O_), not separate shuffled
points or bilateral scans. Prefix grouping is conservative; independence
or population balance of these groups is not guaranteed.

| model | held-out point Euclidean RMSE mm |
|---|---:|
| sex-specific mean | 7.808 |
| sex-specific mean normalized by stature | **7.600** |
| centered shared linear slope | 7.635 |
| separate sex-specific slopes | 7.759 |

The selected model is therefore Q_i = mean_i(sex) * H/meanH(sex).
Not a claim that every dimension is individually allometric or that body
height alone predicts actual unique scapula geometry. Per-landmark and
group error in [shoulder-fit.json](shoulder-fit.json). Distance RMSE for the
selected model: blade height (3–7) 8.84 mm, glenoid SI span (18–15) 3.01,
glenoid AP span (17–16) 2.68, spine span (25–5) 7.17 and coracoid span
(21–22) 3.47. These are held-out errors on original measured coordinate
arrays; *not* validation of extracted cortical surface. Do not extrapolate
beyond the sex-specific source height ranges (male 1607–1930.4 mm, female
1549–1829 mm). Runtime conditions on existing model stature proxy, not
an actual measured stature; source-range clamping remains visible in
the equations.

Geometry: directly assemble a thin curved blade fan through the numerical
outline points, solid continuous scapular spine, acromial planes,
coracoid root/tip, and convex neck support. The glenoid is a concave
elliptical articular region derived from superior/inferior and anterior/
posterior rims and the central depth landmark, not a convex head cap.
Section thicknesses, local intermediate fossa curvature and ridge/neck
joins are engineering priors chosen to avoid holes and disconnected
fragments, not observed cortical thickness maps. A solid support is
generated behind the glenoid concavity, with region-local smooth unions
for connectivity. Detailed notch, labrum, full surface landmark
adherence and measured articular contours are still unresolved.

## Clavicle: measured radii and cross sections

Fontana et al. (2020) [primary CT study, 350 clavicles](https://doi.org/10.1016/j.jseint.2020.05.004)
published aggregate moments (article CC BY-NC-ND; no article content,
source models or original dataset are redistributed, only numerical
scientific observations and independently derived runtime formulas).
The primary study measures axial CL rather than curved centerline length;
we use it as end-to-end chord approximation, not true arc length.
Summary statistics report mean height 1690 mm, SD 110; mean CL 143.7 mm,
SD 10.7, pooled correlation r=.968. For each target, forward linear
conditional approximation from the reported moments:
```
CL(H) = 143.7 + .968*10.7/110*(H-1690)
X(CL) = Xmean + r_X * SD_X/10.7*(CL-143.7)
```
Limits are observed sample height and CL ranges, not hard universal
anatomical bounds. The midline AP/SI and maximal AP/SI apparent diameters,
plus medial and lateral centerline radii of curvature are derived from
the source's descriptive values/linear correlations; derived approximate
residual SDs in receipt. The published aggregate correlation is high and
cannot be verified without individual-level source data; the authors
report lower within-population correlations. No claimed individual
holdout-derived clavicular error.

External group check: [Yang et al. (2017)](https://doi.org/10.1155/2017/8149109),
50 male and 50 female CT clavicles, group heights 1711.4 and 1595 mm,
mean endpoint lengths 156 and 143 mm. The Fontana equation at those heights
predicts 145.72 and 134.75 mm (-10.28/-8.25 mm); different cohort and
length definitions, not a universal individual fit. Kept this mismatch
explicit rather than silently tuning the formula to the comparison cohort.

The S-shaped centerline is built analytically with two opposite arcs
of independently predicted radii Rm and Rl. For chord CL, the equal
half-angle is asin(CL/(2*(Rm+Rl))); segment chords are 2 Rm sin(angle)
and 2 Rl sin(angle), ensuring exact endpoint separation, both radii,
and tangent continuity. Arc length is 2 angle (Rm+Rl), not CL.
This construction does not model independent anterior-plane bow or
the conoid tubercle shape. As a qualitative scale comparison,
[Bernat et al. (2014), 68 cadaver clavicles](https://doi.org/10.1002/ca.22288)
measured arc/endpoint ratio 159/149.4 = 1.0643. Our two-arc geometry gives
approximately 1.047 at the center of the selected ranges; cohort/
definition mismatch retained. Actual measured apparent midshaft and maximum
AP/SI targets control the generated cross sections (stations in the
chord plane); local section shapes and positions of maxima remain proxies.

## Rest registration and explicit cross-source mismatch

[Matsumura et al. (2020)](https://doi.org/10.1186/s13018-020-01934-w)
measured 100 healthy volunteers, 200 shoulders in upright and supine CT.
Use standing cohort mean clavicular elevation (M/F 8°/6°), retraction
23°; scapular upward rotation (10°/11°), anterior tilt (10°/7°),
internal rotation (29°/31°). These values are reference rest orientation,
not shoulder dynamics. SC anchor uses the procedural manubrial superior
lateral region; SC height is derived from standing clavicular midpoint
height and source mean height (1714/1570 mm), with independent prior
lateral/AP offset. Attach AC to #26 medial inner angle of acromion,
a dorsal AC proxy, **not** a measured SC or AC facet midpoint. The
glenoid center plus outward surface normal times measured HHD/2 + 2 mm
provides the upper-arm root. That offset is a spherical-head approximation
with a geometry clearance, not verified glenohumeral congruence; no
cartilage or actual GH center measured in this combined data.

Reference position check at the standing CT source's mean stature,
coordinates (lateral, superior, anterior), mm relative to sternum top as
sternal-notch proxy:

| anatomy | sex | cohort mean | reconstruction |
|---|---|---|---|
| clavicle midpoint | male | 93.1,16.9,-26.1 | 93.05,16.9,-24.47 |
| clavicle midpoint | female | 82.4,12.5,-22.6 | 81.90,12.5,-22.35 |
| scapula TS–AA–AI centroid | male | 148.7,-19.2,-90.9 | 124.18,-35.9,-106.69 |
| scapula TS–AA–AI centroid | female | 131.7,-23.8,-76.1 | 109.65,-37.7,-94.38 |

Clavicular midpoint Y was used for calibration, not validation. Clavicle
X/Z are close at group scale. Scapula centroid residual about 32–34 mm:
this is a genuine unresolved cross-study registration problem. Different
landmark/pose definitions and cohorts, missing exact AC facet landmarks
and independently generated torso are relevant. Do not label this
anatomically correct assembled shoulder surface or optimize location by
unphysically warping the blade. The rig keeps SC–AC chord, source local
shape, mirrored orientations, and AC closure as hard geometric construction;
the group position mismatch remains documented until co-registered
thorax/clavicle/scapula/humerus CT landmarks become available.
No fit of scapulothoracic collision and no independent SC/AC or GH
kinematics. The skeleton preview uses separate clavicle/scapula parts
in the existing chest/shoulder hierarchy; current animation and soft
tissue remain approximate.

## Reproduction

```sh
python3 tools/anatomy/fit_shoulder.py SubjectDemographicsAndLandmarks.xlsx docs/anatomy/shoulder-fit.json src/shoulderFit.ts
```

CPU verification checks 162 combinations of sex and existing physical
body/spinal controls: 324 clavicle surfaces with exact chord and both
arc radii, midpoint AP/SI diameter within 0.001 mm, registration and
mirror equality, positive volume, closed manifold connected topology.
Six scapula instances (min/neutral/max model height for each sex) test the
same topology and real glenoid concavity. No clinical or full-body
visual assessment is asserted.

Package 9 separates the visible geometry-derived stature from an adult
femoral-length-conditioned stature reference and uses the latter for
shoulder/rib size. The reference formula and remaining whole-body
height discrepancy are documented in [CRANIOVERTEBRAL.md](CRANIOVERTEBRAL.md).

After introducing the independent stature reference in CRANIOVERTEBRAL,
the largest female profile exposed a grid-dependent false handle at
2.3 mm extraction. The blade preview now uses 2.1 mm; the same case
is also genus zero at 1.8 and 1.5 mm. No landmarks or anatomy
coefficients were changed to suppress the extraction artifact.

Package 15 replaces the older spherical-registration proxy by the
Goldman anatomical-neck SI chord with independent measured AP
chord, thickness and curvature relationships; [HUMERAL_HEAD.md](HUMERAL_HEAD.md).
The head is a physical articulated non-spherical surface with
neck, tuberosities and groove, joined to the measured humeral
shaft and distal articular shapes. Actual acromioclavicular
position is separated by a source-informed neutral gap instead
of overlapping the two bone centers. The source 29 landmark
coordinates and clavicular chord remain unchanged.

Current package-20 cross-bone articulation and independent global witness: [ARTICULATION.md](ARTICULATION.md). Earlier local measurements and their limitations above remain provenance; global contact status is [ASSEMBLY.md](ASSEMBLY.md).
