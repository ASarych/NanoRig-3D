# P34: conditional inverse of physical body measurements

> P37 correction: ANSUR II waist is the omphalion, not the natural waist. See [NATURAL_WAIST_PROTOCOL.md](NATURAL_WAIST_PROTOCOL.md) for the paired protocol conversion and superseding measurements. P34 results below are historical.

The requested adult example is 900 mm bust, 600 mm natural waist and
900 mm maximum hip circumference. These are independent physical
**input constraints**, not a promise that three numbers identify one
human skeleton or guarantee arbitrarily small achievable girths.
The normal male and female presets remain the earlier forward
source models. Direct mode allows any subset of three girths, stature,
mass and adult age, all independently editable. Zero = unknown/auto.
Existing normalized controls are independent offsets from the
conditional central estimate. The 90/60/90 preset chooses projection
40 mm for the breast, not a fixed volume or fixed skeleton.

## 1. Paired living-anthropometry inverse

Data: [official US Army ANSUR II anthropometric database](https://ph.health.mil/topics/workplacehealth/ergo/Pages/Anthropometric-Database.aspx),
[public release description](https://www.army.mil/article/188601/for_good_measure_natick_releases_raw_data_from_army_wide_anthropometric_survey),
4,082 M and 1,986 F released people. Complete positive adult rows:
4,081 M / 1,985 F, 11 installations. `weightkg` CSV integers are
converted to kg by /10, checked against plausible observed mass and
source `Weightlbs`; distances mm. No participant rows copied.

Sex-specific standardized means, covariance and empirical ranges for
38 features are calculated from *the same participant*. Known input
channels `X` condition latent targets `Y` via

`E[Y|X=x] = μY + ΣYX ΣXX^-1 (x−μX)`

and conditional covariance `ΣYY−ΣYX ΣXX^-1 ΣXY`. This is a linear
conditional prior, not a unique inverse nor a clinical probability
interval. All 63 nonempty input subsets have whole-installation-out
cross-validation. Use the conditional predictor for a target only if
holdout RMSE is at least as good as the sex-specific mean. Source
empirical Mahalanobis 95th percentile and marginal extrema expose
out-of-support inputs. Predicted latent values are bounded by source
p01/p99, active inputs remain unchanged and all clipped estimates
are reported. Conditional ages are not inferred from girths: select
age explicitly or use declared cohort median (27 years F).

Reproduce: `python tools/anatomy/fit_body_inverse.py ansur-male.csv ansur-female.csv docs/anatomy/body-inverse-fit.json src/bodyInverseFit.ts`.
Source SHA256, sample counts, coefficients, per-mask errors and selected
models are in [body-inverse-fit.json](body-inverse-fit.json).
For all 3 girths, F holdout RMSE: stature 58.96 mm, weight 3.76 kg,
femur landmark span 23.68 mm, humerus landmark span 15.91 mm,
bicristal breadth 14.76 mm, waist breadth 9.81 mm, waist depth
11.70 mm, hip breadth 8.93 mm. These are predictive uncertainties,
not the smaller forward alignment residuals.

## 2. Anatomy cascade and inverse physical feasibility

Living landmarks are not dry-bone caliper dimensions. First map
conditional femur trochanterion-to-lateral-epicondyle, upper-arm
acromion-radiale and externally palpated bicristal breadth ranks
onto the matching sex-specific prior from the already documented
[Goldman historical skeletal dataset](POSTCRANIAL.md), bounded by
source p05/p95. Cranial breadth and length have analogous explicitly
cross-cohort priors. Then generate actual initial skeletal geometry
and refine physical femur, tibia, humerus and radius lengths to their
corresponding generated anatomical landmark proxies. Fibular lateral
malleolus tip comes from actual generated fibula endpoint, not the
ankle joint center. Humerus proxy is acromion to generated radial
head; forearm is generated radial head-to-distal length. Femur
uses actual trochanter to knee-center proxy, not direct FML.

Refinement is limited to Goldman complete-case p01/p99 lengths,
crural ratio (TML/FML) and brachial ratio (RML/HML). The 5-axis
measured osteometric fit (FBL, HML, BIB, TML, RML) rebuilds dependent
bone dimensions; comparison of 5-axis, 3-axis and sex mean fits
holds out each historical geographic location. FML RMSE 3.55 mm,
FHD 2.13, HHD 2.24, IBL 6.00, AcH 2.23. Actual source counts
1164–1344 complete cases per target; report every fit choice.
Reproduce: `python tools/anatomy/fit_inverse_osteo.py Goldman.csv docs/anatomy/body-inverse-osteo-fit.json src/bodyInverseOsteoFit.ts`.

Vertebral axial heights and pedicle heights, disk heights/wedges,
are regenerated from independent cervicale-to-iliocristale span and
an observationally bounded scale prior, not from arbitrary global mesh
stretch. Distinguish the source superior iliac crest from the lower
more lateral BIB landmark. Ribs use the inferred mass, stature and
selected age within their independent published CT source bounds.
Hands, feet, shoulder girdle and wrist use conditioned stature; their
joints still use actual generated bone surfaces and integrated cartilage.
The two skeletal stature proxies and inferred living stature are
retained separately; do not force overall stature by scaling a mesh.

Body composition has no paired MRI/DXA with these ANSUR participants.
Use the [Deurenberg adult densitometry equation](https://pubmed.ncbi.nlm.nih.gov/2043597/),
BF% = 1.20 BMI + 0.23 age − 10.8 male − 5.4 (SEE 4.1 percentage
points), and relative estimated fat-free mass index as **priors** for
existing independent fat and muscle residual controls, not direct
individual body-fat or lean muscle measurements. All bone-conditioned
[Riem and DTI muscle volumes](SOFT_TISSUE.md), anatomical attachments,
measured local SAT, separate cutis and cartilaginous volumes recalculate
at the resulting actual skeletal geometry. Muscle volumes are not
silently reduced to force target outer circumference. Unselected
breast volume follows source adiposity variation; source projection
is an independent user input (40 mm here within measured 30–40 mm,
[Qiao, 125 women](https://pubmed.ncbi.nlm.nih.gov/2032167/)).

## 3. Independent skin and actual girth fit

For direct profiles all independent ANSUR breadth, depth, limb and
regional girth priors are conditioned together rather than separately
scaled by a single factor. Abdominal wall cavity registration varies
between fixed current bone origins, while actual muscles are generated
from independent measured thickness, volume and attachment constraints.
Direct mode's membrane uses local true Cartesian hard support, not
residual inflation relative to an impossible small requested contour.
A distant rigid rib or iliac crest must not chain artificial hard
obstacles into the freely curving abdominal region; longer spatial
transitions arise from the membrane energy itself. Optimise targets
at natural waist minimum / hip maximum and at the mammary landmark,
retain only corrections that reduce actual tape errors. Infeasible
support bounds are recorded rather than cutting the skeleton.

Independent lateral pelvic-to-thigh transition prior is extracted
from actual 83 horizontal sections of BodyParts3D 4.0 FJ2810 (one
male reference, CC BY 4.0; numeric measurements only). See
[hip-skin-transition-reference.json](hip-skin-transition-reference.json).
Register the actual source relative hip, crotch, knee and superior
crest to current generated landmarks. Only dimensionless lateral
breadth ratios are used; actual female breadth and anterior shape
remain independent. Actual obstacles override the lateral cap.

Natural waist definition: [NIDDK DCCT/EDIC measurement protocol](https://repository.niddk.nih.gov/media/studies/edic/Protocols_and_MOPs/DCCT%20MOOP_rev_12-23-08.pdf)
(narrowest central horizontal section between superior crest and lower
thoracic margin), distinct from navel. Bust at actual mammary landmark;
hips widest horizontal central section between crotch and crest. Use
convex hull tape proxy versus raw loop length, excluding arm-joined
sections. No apparel pressure, breathing, posture or soft tape claim.
ANSUR female waist observed minimum 611 mm, 600 lies outside this
military cohort; [Size Korea primary study](https://kftrj.org/_common/do.php?a=full&aidx=9960&b=21&bidx=732)
includes adult waist samples down to 57.4 cm. The requested combination
has conditional Mahalanobis distance 4.02 versus empirical 95th 2.87;
waist breadth/depth priors clip. Extrapolation is explicit in UI.

Neutral preview coverage is material-only classification on the
same skin triangles, zero added vertices, thickness, creases or shells.
Old physical garment generation remains solely a separate diagnostic.

### Actual 90/60/90 witness (inverse v6)

| input/quantity | actual result |
|---|---:|
| Bust / natural waist / maximum hip tape proxy | 966.13 / 626.67 / 937.88 mm |
| Target error | +66.13 / +26.67 / +37.88 mm |
| Regional ring maximum/minimum/landmark | bust 953.31, waist 625.38, hips 888.30 mm |
| Physical ring lower bounds at selected regions | bust 943.16, waist 600.08, hips 812.14 mm |
| Inferred living stature / mass | 1618.38 mm / 52.37 kg |
| Actual assembled stature proxy / Ruff independent proxy | 1594.61 / 1564.34 mm |
| FBL / TML / HML / RML / BIB | 410.01 / 366.00 / 299.42 / 241.61 / 225.48 mm |
| Generated femur/tibia/humerus/radial landmark residual | −1.18 / −0.13 / +0.19 / +0.10 mm |
| Generated torso proxy residual | −9.92 mm |
| Sampled cortical/soft tissue points outside more than 3 mm | 0/93,429 and 0/50,347 |
| Skin mesh | 266,111 vertices / 532,234 triangles, one component, no non-manifold edges |
| Breast solid volume / projection | 249.26 ml each / 40 mm |
| Mask | 158,818 colored triangles; 0 added vertices/0 mm added thickness |

Actual target still not attained, especially chest support and hip union.
The last fixed-skeleton assumption (before inverse implementation) gave
980.35 / 762.67 / 972.49 mm. The new inverse system improves all three
without deleting underlying tissues. The current chest lower support
still exceeds 900 mm; visible regional muscle/rib relief remains despite
no sampled cortical exposure. Further source-conditioned shape and tissue
packing work is required; do not claim photorealistic or clinical fit.

Actual reproduction:
`node tools/anatomy/export_soft_tissue_preview.mjs female --906090 --skin-only --color-mask | gzip > temporary-profile.json.gz`
`python tools/anatomy/check_body_profile.py temporary-profile.json.gz`

### Independent changed-girth witness (98/78/102 cm)

With the same auto controls and independently selected 40 mm breast
projection, changing only the three girths to 980/780/1020 mm gives:

| actual quantity | generated 90/60/90 | generated 98/78/102 |
|---|---:|---:|
| Unified bust / waist / hip (mm) | 966.13 / 626.67 / 937.88 | 997.09 / 781.41 / 1072.86 |
| Regional bust / waist / hip (mm) | 953.31 / 625.38 / 888.30 | 983.89 / 780.96 / 1011.56 |
| FBL / TML / HML / RML / BIB (mm) | 410.01 / 366.00 / 299.42 / 241.61 / 225.48 | 419.61 / 374.79 / 308.19 / 247.82 / 250.10 |
| Inferred living stature / weight | 1618.38 mm / 52.37 kg | 1645.58 mm / 68.09 kg |
| Actual skeletal stature proxy | 1594.61 mm | 1613.76 mm |
| Actual per-side breast volume, ml | 249.26 | 322.60 |
| Cortical samples outside >3mm | 0 / 93429 | 0 / 98011 |
| Soft tissue samples outside >3mm | 0 / 50347 | 0 / 51665 |
| Skin vertices/triangles | 266111/532234 | 292634/585288 |

Both skin surfaces are one connected manifold with no non-manifold
edges. The second input lies within the ANSUR joint support (distance
2.28 < 2.87). This demonstrates a true coupled forward regeneration,
not a resized prior mesh or a preset-only exception. The independent
regional hip estimate is close to each requested target but the global
unified hip/thigh contour retains +37.88 and +52.86 mm residuals, so
anatomical union continuity remains an explicit task.

`node tools/anatomy/export_soft_tissue_preview.mjs female --girths=980,780,1020 --skin-only --color-mask | gzip > temporary-other.json.gz`

Focused automated regression compares normal preset with two direct
profiles, asserts different actual skeletal dimensions, rib geometry,
body composition inputs and bounded landmark residuals. TypeScript lint
and the focused test passed. Full suite belongs to the branch CI.
