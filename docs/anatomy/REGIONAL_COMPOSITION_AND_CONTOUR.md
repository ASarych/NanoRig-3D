# P39: regional living body composition and independent silhouette control

## 1. What this corrects

A slender adult with a normal BMI is not an undernourished person.
P38 A (900/600/900 mm) had a conditioned 1608.6 mm stature and
52.90 kg; BMI 20.44. The earlier Deurenberg-to-military-quantile
transfer produced simultaneous adiposity and muscle residual controls
approximately −0.963 and −0.958. That mapping into unrelated regional
ultrasound and muscle volume source priors imposed low values at almost
every site. It was not a same-person measurement of fat distribution.

### Same-person DXA source

CDC/NCHS [NHANES 2017–2018](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/DXX_J.htm),
public U.S. government data, paired
[demographics](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/DEMO_J.htm),
[body measurements](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/BMX_J.htm),
whole body DXA and
[android/gynoid DXA](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/DXXAG_J.htm).
Only numerical aggregate coefficients, source SHA256s and validation
metrics are published. Source 962 F / 965 M adults aged 20–59 with
complete valid whole-body and android/gynoid DXA and required
anthropometry. No participant identifiers or records are committed.
Weighted complete-case regression uses MEC weights, not adjusted for
DXA nonresponse; it is not an estimate of nationally representative
prevalence. All 15 masked design strata are held out in turn.
Use total-body percent fat, appendicular lean mass excluding bone
mineral (ALMI in kg/m²), arm and leg fat mass fractions, trunk/gynoid
fat fractions, and separate arm/leg lean indices. DXA lean tissue
is a proxy, not measured individual muscle volume; trunk lean includes
organs and is deliberately **not** transferred to muscle controls.

Inputs: BMI from kg/m², hip circumference / stature, age, stature.
NHANES waist is at the iliac landmark, **not** the natural waist
or ANSUR omphalion, so it is not silently transferred. Sex-specific
weighted OLS, compare linear vs independent squared-BMI term and
retain quadratic only if held-out RMSE improves by more than 2%.
One source normal-BMI (18.5–25), age 20–39 / 40–59, weighted
p16 / median / p84 maps each output to its own independent source
residual control. Interpolate the two age groups; no threshold step.
Input/output estimates are bounded by empirical p01/p99; disclose
bounds, residual and source CV error. Age outside 20–59 falls back
to the earlier explicit Deurenberg prior rather than inventing an
elderly DXA extrapolation.

| Target | F held-out RMSE | M held-out RMSE |
|---|---:|---:|
| Body fat (%) | 3.812 | 3.727 |
| ALMI (kg/m²) | .574 | .708 |
| Arm fat percentage | 5.262 | 4.286 |
| Leg fat percentage | 4.960 | 4.304 |
| Trunk fat percentage | 4.439 | 4.488 |
| Gynoid fat percentage | 4.087 | 3.981 |
| Arm lean index (kg/m²) | .183 | .286 |
| Leg lean index (kg/m²) | .466 | .516 |

The model conditions independent measured ultrasound SAT site priors
by region, not a uniform offset. DXA fractions include deeper fat
and are not themselves regional SAT thickness. Fat/skin/underlying
tissue remain independent. Arm/leg index residuals condition
corresponding muscle volumes; head and trunk/pelvic muscle retain
independent source dimension-volume central estimates unless the
user specifies a separate residual muscle control. The explicit
adiposity/muscle controls remain additional bounded user deviations.
The source normal-BMI female young group n=190 has total percentage
fat median 31.10 and ALMI median 6.042. For A, same-person DXA
estimates 30.147% / 5.814; the new residuals −.191 / −.386
preserve ordinary body composition independently of the military
BMI distribution. Regional F A leg fat control approximately 0,
gynoid −.200, trunk −.189, arm −.263.

The exact output data and input hashes accompany
[body-composition-fit.json](body-composition-fit.json).
Reproduce with `tools/anatomy/fit_body_composition.py`.

## 2. Independent shoulder and hip breadth at the same girths

The ANSUR II paired conditional model from P34/P37 now supports
two additional observed input measurements, **biacromial breadth**
and **hip breadth**, independently of circumference. All 255 nonempty
subsets are validated by leaving entire source installations out
(1,985 F / 4,081 M, 11 installations each). Source dimensions,
uncertainty, clipping and Mahalanobis distance remain explicit.
The original six-input model and historical waist protocol are retained.
The normalized width controls select deviations of up to
±1.645 conditional SD (normal-p05/p95 proxy) inside observed
p01/p99. Width-only changes retain already auto-conditioned height
and mass as latent anchors, not silently reduce whole-body stature
to narrow its shoulders. The other correlated source measurements
recalculate, including pelvis BIB, buttock depth, thigh girth,
acromial heights and bone landmarks. Other body profiles retain
zero width residual by default; the requested 90/60/90 preset is
the explicit narrower-shoulder / wider-hip example. Width controls
are body-profile dependent; without an active direct exterior
profile, the shoulder control uses the source local chord prior,
while hip breadth control requires direct body conditioning.

Unlike old P38, the actual shoulder girdle consumes the predicted
biacromial measurement, not only stature. Width solve selects an
independent clavicle chord within Fontana reported span bounds
(112.8–171.9 mm), independent source variation from
[Yang et al. 2017](https://doi.org/10.1155/2017/8149109),
50 CT clavicles per sex (F 143±13, M 156±9 mm), and upright
retraction within ±1.645 SD of the actual 23±5° standing CT cohort
([Matsumura et al. 2020](https://doi.org/10.1186/s13018-020-01934-w),
100 adults / 200 shoulders). Prior local scapula landmarks and
real SC/AC/GH registration remain intact; source chords and
angles change actual geometry, not mesh-wide scaling or moving
arms independently. ANSUR living palpated acromial breadth is
compared to the bony outer landmark as an explicitly labeled
proxy; exact outer bideltoid skin dimensions measured separately.

At unchanged A height/mass and girths, conditional shoulder target
336.410 mm vs neutral 360.360, hip external breadth 327.748
vs neutral 314.182 mm. Actual bony shoulder proxy before scapulothoracic packing 336.455 mm
(residual +.046 mm), clavicle chord 118.720 vs stature-only
136.035 mm, retraction 25.776°, no source bound hit. Predicted
buttock depth changes from 194.379 to 186.576 mm; predicted
BIB living proxy 248.253 vs 241.806 mm. Actual skeletal BIB is
a separate calibrated osteometric proxy. All physical support
constraints and source volume receipts remain authoritative over tape targets.

Narrowing the actual girdle initially caused 207 sampled rib vertices
to penetrate the scapula analytic cortical field by at least .5 mm
(max 3.450 mm). The scapulothoracic articulation is not a bony joint;
separate muscles intervene between the rib cage and scapula. Optimize
actual scapular upward rotation, anterior tilt, internal rotation
around the registered AC contact within the published standing CT
Matsumura angle SDs (5°, 5°, 6° respectively), independently of the
clavicle chord and original local landmark dimensions. Final A angles
5°, 7.5°, 35°; actual sampled intrusion 0, min field margin 1.633 mm
(analytic field, not Euclidean or measured muscle-space thickness).
Bony breadth becomes 337.345 mm, +.935 mm source residual; actual
SC, AC and glenohumeral registration is regenerated. This is a
neutral static packing solve, not a dynamic clinical shoulder model.

## 3. Physical exterior curvature, not render smoothing

[skin-curvature-fit.json](skin-curvature-fit.json) independently
derives physical section curvature from already extracted numerical
CC BY 4.0 HRA female (single reference) and BP3D adult male source
surface sections. The metric is radial-projected sagitta multiplied
by the geometric mean section radius, divided by the product of
neighbor distances. Current physical frame/spacing restores
dimensional curvature. Exact source p99/p01 shape boundaries
are distinct from stiffness or clinical skin Young's modulus.
The female source torso has 2,880 angular and 2,752 axial
witnesses; male source arm 280, leg 400 and torso 240 witnesses.
Female axial dimensionless bounds are transferred as an explicit
geometric prior in the other regions; not a measured male/limb
material parameter.

The computed skin membrane optimizes angular and axial curvature
penalties **while maintaining all actual anatomical lower supports**.
Where a single bony/muscular peak would create abrupt relief, it
fills neighboring physical coordinates from the independent layer
and source curvature rather than lowering the peak or smoothing the
final triangular mesh. Upper axillary/leg bounds and intentional
source concavities stay authoritative. The independent navel
feature remains separate. The source boundaries are soft squared-hinge penalties in a convex
coordinate-minimization solve with independent lower-supported skin
value and positive fidelity term. Incompatible geometry is not
forced to satisfy every source boundary. The solver records actual added
millimetres and residual bound conflict after iteration; no claim
of tissue constitutive calibration or individual exact curves.

## 4. Neutral lower front pelvis, hands and continuous legs

The P38 lower anterior pelvis had a pronounced inward shelf at the
transition to separate thighs. The new source contour uses independent
HRA female skin/pubic cortex, not a separate clothing mesh.
[Pelvic front numerical source](pelvic-front-fit.json): 31 horizontal
levels, 10 mm transverse samples, bilateral gross anterior average.
Actual source pubic cortical anterior band, hip center and living
crotch establish independent registration. A clinical normal-BMI
source [Seleem et al. 2023](https://doi.org/10.1093/asj/sjad106)
(n=214 women across two BMI groups) gives the gross anterior fat
pad width 113.8±12.4 mm for normal BMI and reported half-ellipsoid
volume proxy 195 ml. It is not directly a fat-only MRI segmentation;
the absolute volume is **not** blindly added to the generated body.
The HRA gross chart's required support gap is filled only where
current underlying bone/muscle/cavity + cutis do not already reach
the physical exterior reference. A smooth local SAT allowance
occupies that gap. Because the source chart is a radial intersection rather
than a normal-thickness measurement, it is a separate radial floor;
only the projected normal gap contributes to SAT. A local
source-derived abdomen SAT uncertainty allowance limits excess free
fill. The lateral hip chart is now a soft shape target; no atlas
upper cap blocks adjacent native support from bridging a local peak.
It is bound to the current pubic anatomy and
living crotch, does not produce explicit genital-specific surfaces
and does not generate an extra overlapping garment. Tiny reference
midline contour detail is deliberately averaged out.

For hands, [BP3D source hand web numerical fit](hand-web-fit.json)
registers actual separate source sections to individual MCP pairs.
Single donor posture; ±1 mm axial section precision, not a
paired clinical population fit. Measured first split planes
for index–middle, middle–ring and ring–little 90,89,81 mm in
source capitate coordinate, corresponding to .357,.457,.506
of adjacent mean proximal projected bone length beyond the
pair MCP. Clinical distinction [Tonkin et al. 2015](https://pubmed.ncbi.nlm.nih.gov/25617216/)
30 healthy adults defines a related but not identical web index.
The new palm end follows the actual **oblique MCP arc** rather
than one palm-wide horizontal shelf; each digit's blend span
follows its own pair-specific source proportion. Existing independent
bone/cartilage/muscle and cutis constraints, finger sections,
wrist tape and conforming 1.75 mm hand resolution remain unchanged.

Both upper and lower limb envelopes use the independent regional
DXA mass/fat deviations and physical curvature solve; changes
above and below knees/ankles retain actual bone and muscle support.
See actual geometric results below rather than claiming a finished
visual model from the method alone.

## 5. Actual generated P39 A evidence (90/60/90 requested)

Independent horizontal skin-section tape proxy (`check_body_profile.py`),
not the requested input or a deformed reference mesh:

| Measurement | P38 A (mm) | P39 A (mm) |
|---|---:|---:|
| Bust | 946.32 | 942.14 |
| Natural waist (global valid central minimum) | — | 690.91 |
| Registered natural waist | 672.61 | 695.61 |
| Hip maximum | 931.79 | 988.90 |
| Bidelt outer shoulder proxy | 460.87 | 421.69 |
| Largest central pelvis breadth | 318.48 | 345.12 |

The actual shoulder and hip direction is the requested one; the
three circumferences do **not** meet the requested exact values.
Actual hip tape widened because the source-curvature solve no longer
blocks bridging of existing support. That is a real residual, not
a successful 90/60/90 result. The measured normal-SAT and muscle
volume priors must be reconciled at a whole tissue-group level in
subsequent work.

Independent sparse central anterior front (8,18,...,88 mm above
crotch, relative to hip AP), P38 `[19.30,41.57,53.92,61.52,70.14,82.59,91.82,97.47,100.80]`
vs P39 `[39.95,55.28,62.40,67.64,70.14,74.02,80.04,86.39,92.73]` mm.
The previous unsupported central shelf is reduced; actual anterior
contour is still not a calibrated independent population distribution.
Actual maximum calf breadth/depth rose from 113.19/123.21 to
119.55/129.65 mm. The current leg axial contour remains uneven; for
example calf posterior axial sagitta RMS 0.65→0.90 mm. A true
source-registered female leg chart and coarse tendon routes are
needed; this package does not claim the legs or hands are finished.

Actual unified skin 381,078 vertices / 762,172 triangles, one
component, zero nonmanifold edges; 108,399 sampled bone positions
and 51,598 sampled soft positions, zero outside final coverage.
Visceral occupancy 4,992.325 ml; actual curved mammary tissue
310.970 ml per side. Mean added curvature bridge 1.403 mm torso,
0.214/0.224 arms, 0.353/0.366 legs; maximum remaining curvature
residual 5.688 mm torso. Genuine visible hip and ankle ridges
remain, so no photorealism or exact clinical calibration claim.
Actual neutral CPU rendering is verification-only, not committed.

Independent profile B, same general engine and independent width controls,
requested 980/780/1020 mm: actual 977.24 / 804.76 / 1090.80 mm
(registered natural waist; global valid minimum 799.53 mm), actual
max-section hip breadth 367.02 mm, actual bony shoulder proxy
343.918 mm (target 342.759, +1.160 residual). Actual cavity
6210.002 ml, curved mammary tissue 346.377 ml per side; zero
sampled cavity intrusions. One manifold skin component, 408,396
vertices / 816,808 triangles; 113,819 bone positions and 53,077
soft positions sampled, none outside final skin coverage. This
confirms causal whole-profile response, with openly reported tape
residuals (especially the broad hip shape) and unfinished surface.
