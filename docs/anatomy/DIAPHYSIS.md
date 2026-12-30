# Paired limb bones and measured diaphyseal profiles, package 7

This package adds four distinct bone surfaces (bilateral ulna and fibula)
and replaces a single section on femur, tibia and humerus with five
source-conditioned periosteal sections at 20/35/50/65/80% of length.

## Evidence: cross-sectional geometry (CSG)

Bertsatos et al., [Zenodo record](https://doi.org/10.5281/zenodo.15460970),
release under CC BY 4.0; source commit
`183dc5e85fd7f1751e931d800fe45e53386ec98c`. Actual
`csg-properties.mat` (10,137,604 bytes), 3618 bones from 518 people across
Athens, Crete and Granada; 61 cross-sectional measurements per bone after
identifier fields. The [CSG data descriptor](https://ore.eu/article/view/986)
defines area and moment ratios. The measurement method is described in
[Forensic Science International 2019](https://doi.org/10.1016/j.forsciint.2019.01.041).
Use the source's ordered proximal-to-distal stations, external periosteal
area A in mm² and unitless Q=Ix/Iy:
```
ML_equivalent = 2 sqrt(A sqrt(Q) / pi)
AP_equivalent = 2 sqrt(A / sqrt(Q) / pi)
```
The ellipse has the measured area and axis-specific moment ratio, but is
not the actual outer contour, direct caliper breadth, cortex thickness or
strength. The shape's endosteal boundary, principal-axis rotation and
section centroid trajectories are not reproduced. These are equivalent
diameters, not new estimates of cortical material.

Match rows by collection and donor filename prefix; verify age/sex agreement,
allow missing age, average bilateral measurements within donors. The
fit script has a strict, data-only numerical reader for this exact Octave
binary file; it does not execute embedded code or copy the accompanying
GPL implementation. No raw data are committed; see SHA256 and sample
counts in [diaphysis-fit.json](diaphysis-fit.json).

For the already calibrated humerus, femur and tibia the existing Goldman
midshaft caliper measurements remain the exact 50% diameters. Each other
station uses the sex-stratified median of the *within-donor* CSG equivalent
diameter divided by its 50% counterpart. This is a cohort-shaped taper,
not an individual multivariate CSG prediction; borrowed normalized
profiles are a cross-dataset assumption. Reported donor p05–p95 ratios
describe spread, not confidence limits or validation against gold-standard
outer caliper measurements. The radius has no measurements in this CSG
dataset, so it retains its earlier single midshaft and does not borrow the
ulna profile. Distinct named surfaces are generated, not mesh-scaled.

Ulna equivalent diameters are actually fitted at all five stations against
ulna maximum length with sex-specific means and a shared slope. Whole-collection
holdout compares sex mean, proportional axis and centered linear fit using
identical 476 donors for each target. All ten select linear.

| station | ML / AP held-out RMSE (mm) |
| --- | --- |
| 20% | 1.760 / 1.371 |
| 35% | 1.027 / 0.988 |
| 50% | 1.251 / 1.351 |
| 65% | 1.020 / 1.064 |
| 80% | 0.875 / 0.924 |

## Paired maximum length and independent test

Ulna length is conditioned directly on radius length: UL = 23.7922 +
0.981 RML (mm), [Dempster, Sherr and Priest 1964](https://pubmed.ncbi.nlm.nih.gov/14210756/),
coefficients reproduced with table attribution in [Fortin et al. 1987,
Table 4](https://publications.polymtl.ca/9681/1/EPM-RT-87-35_Fortin.pdf#page=29).
The historical male-only sample and lack of sex-specific coefficients
are limitations; do not infer sex classification or disease from this
relationship. We retained a separate CSG-derived UL estimate from humerus,
femur and tibia maximum distances in the receipt (434 people; held-out
RMSE 6.49 mm versus 12.38 mean/7.69 axis), but prefer direct same-segment
coupling and test it against independent osteometry.

[Vuurberg et al. 2022](https://doi.org/10.1007/s00276-022-02940-9)
measured 20 volunteers by CT: tibia mean 400 mm, SD 26; fibula mean
393 mm, SD 29; r = .95. The reconstructed forward OLS conditional
approximation is 393 + .95*29/26*(TML-400). The reported moments are
rounded; we evaluate both that approximation and the simple mean ratio
393/400*TML. The latter is selected, not an invented universal ratio.

[Dion et al. osteometric sample](https://doi.org/10.1002/oa.70014)
public associated MIT-licensed data, commit
`982c394eb7a9bf69742837c74ce02bb2d1fd65a2`, provides external side-specific
complete original osteometric pairs; no cross-side subject ID in these tables
so not pooled as independent people. Measurement definitions (CT to dry
bone) and cohort differ; these are limited external error checks.

| model | left n / RMSE mm / bias | right n / RMSE mm / bias |
| --- | --- | --- |
| UL direct formula | 7 / 4.73 / -2.70 | 19 / 3.88 / +0.43 |
| Fibula CT-moment OLS | 14 / 9.42 / +4.29 | 13 / 6.65 / +4.49 |
| Fibula mean ratio | 14 / 7.39 / +0.22 | 13 / 3.71 / +0.27 |

Bias uses measured minus predicted mm. Historical Dempster tibia-to-fibula
formula is not used because its tibial measurement excludes the malleolus,
incompatible with Goldman TML. A larger external cohort is still needed.

Fibula midshaft maximum diameter is an independent measured target: the
Dion left complete cases (n=14) select a constant Dmax=14.137857 mm
instead of an unsupported individualized slope. Left leave-one-out RMSE
mean/ratio/linear: 1.631/1.679/1.647 mm. Right-side comparison n=16 gives
1.573/1.585/1.534 mm respectively; may contain some of the same people,
so not used as separate validation. The sample is too small to justify
sex-specific regression. Midshaft minor diameter, AP orientation, and
other fibular stations are explicitly engineering priors; the actual
fibula often has a triangular cross-section and asymmetric ridges
([Ide et al. 2015](https://doi.org/10.1186/s40463-015-0055-9)).
No claim that an ellipse faithfully reproduces this bone's anatomy.

## Geometry and rest registration

Each primary bone retains the exact old end-to-end length and Goldman
measured midshaft diameters, now with multiple generated rings. The
forearm has a distinct medially placed ulna (neutral supinated-axis
reference), the lower leg a laterally placed fibula. Terminal morphology
and 2 mm section-spacing construction are geometry priors, not fits;
a slight posterior registration is a rest-pose approximation. The ulna
extends beyond the radial proximal end, and fibula begins below the tibial
proximal end and extends near the lateral malleolus. Each pair's tip-to-tip
distance is solved exactly as its own length. Shaft rings are placed relative
to the primary's local shaft width; no claim of full-surface contact,
articular compatibility, torsion, clinical alignment, true radio-ulnar
rotation or exact olecranon/notch and lateral-malleolar morphology. Both
bones follow the same existing forearm/calf animation spine, preserving
the rig interface; no separate joint-center constraints are introduced.

Reproduce numerical evidence:
```sh
python3 tools/anatomy/fit_diaphysis.py csg-properties.mat dion-left.csv dion-right.csv docs/anatomy/diaphysis-fit.json src/diaphysisFit.ts
```
The CPU geometry test covers all 54 sex/FBL/HML/BIB reference combinations:
648 distinct surfaces (432 primary plus 216 companion), exact length and
all ring diameters within 0.001 mm, finite geometry, closed edge incidence,
medial/lateral companion placement, unchanged primary joint spans.
