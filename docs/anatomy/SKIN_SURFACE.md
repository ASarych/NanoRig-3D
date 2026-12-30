# P25: independently solved skin, adipose and chest/pelvic support

This is a neutral adult anatomy prototype, not a medical model or an
imported skin mesh. The numerical body-surface prior is conditioned on
current bone geometry, cartilage, muscle and local tissue measurements.
The previous P23 convex support/constant region increments are replaced.

## Source table and measurement definitions

* **BodyParts3D, © The Database Center for Life Science licensed under
  CC Attribution 4.0 International**, [license](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html),
  [DOI](https://doi.org/10.18908/lsdba.nbdc00837-000), 4.0 PART-OF 99%,
  skin element FJ2810 and associated skeleton in the same source atlas.
  Single male reference, not a population or a fitted female skin mesh.
  `extract_skin_profiles.py` intersects actual source triangles at
  independent skeletal levels; emits only dimensionless angular outline
  coefficients, AP depth and relative spine–surface sagittal offsets.
  `skin-shape-reference.json` includes archive hash, axes, rejected
  sections (fused torso/upper arms, groin split, proximal thigh/arm),
  62-level sagittal profile. No original source polygon is emitted.
  Unobserved proximal limb section shapes are explicitly transferred
  from adjacent isolated source sections; sex-specific dimensions come
  from independent measurements, not a scaled atlas surface.
* ANSUR II adult military cohort, same 4,082 M / 1,986 F input files used
  in P22. `fit_surface_landmarks.py` fits five landmark differences to
  actual stature/hip breadth predictors, selecting between mean,
  single predictor and combined linear models by **whole installation**
  holdout. `surface-landmark-fit.json` stores exact hashes, residual
  ranges and every candidate RMSE. For crotch-below-trochanter: mean
  55.0 M/63.0 F mm, holdout RMSE 19.5/16.0. Navel-above-trochanter
  RMSE 24.4/21.8; chest-above-trochanter 24.6/26.0. Front crotch arc
  266.4/279.0 mean, RMSE 29.9/26.1. These are source measurements of
  exterior body dimensions (not genital dimensions); the generated
  trochanter joint proxy remains distinct from the palpated landmark.
  [ANSUR II measuring handbook](https://mreed.umtri.umich.edu/Anthro/Hotzman_2011_ANSURIII_Measurements_a548497.pdf),
  chest breadth excludes breast, while chest depth and circumference
  include bust shape. Neutral female chest depth prior is reduced by
  measured 35 mm mammary projection before adding that tissue, avoiding
  silently counting the same projection twice.
* Annunziata et al. 2025, [DOI](https://doi.org/10.1186/s12967-025-06159-1),
  Table 3, 6,270 US images. Site-specific total SAT (superficial + deep
  subcutaneous adipose, **not skin**) normal mean/SD and overweight
  mean: male abdomen 12.34±7.38→22.19 mm, female 17.48±8.55→30.42;
  thigh M 6.26±2.85→8.94, F 15.53±6.89→20.26; male chest
  5.02±3.14→10.18; female hip 10.79±5.33→19.85 and triceps
  14.47±4.13→19.81. The opposite sex at the last three sites is NOT
  observed in this table. The adiposity control q=−1/0/+1 maps to
  normal mean−SD/mean/overweight mean, not a diagnosis or literal BMI.
* Störchle et al. 2018, [DOI](https://doi.org/10.1038/s41598-018-34213-0),
  Table 5 exact data (10 men measured at 216 randomized sites each,
  BMI 20.0–28.4; includes embedded fibrous tissue), supplies region
  means for neck 1.50, back 3.76, arm 3.00, forearm 1.15, hand .33,
  buttock 12.04, thigh 5.72, leg 2.80, foot .39 mm. Measured subject
  rows provide lean/heavier region interpolation. Site and whole-region
  mean are different; female missing regions use labelled male-region
  transfer with independently measured thigh or arm sex ratios, not
  fabricated sex-specific cohort data. Female anterior arm uses the
  previous MRI area-equivalent mean as a prior, distinct from observed
  female triceps. Palmar/plantar fat pads are not fully reconstructed.
* Wang et al. 2022, [DOI](https://doi.org/10.1111/srt.13219), 189 adults,
  85 M/104 F, high-frequency US Table 3 provides separate epidermis and
  dermis in 13 sites. Values around 100–3000 in tables with an erroneous
  mm header are numeric micrometres, converted once to mm (independent
  [2025 VHFUS](https://pmc.ncbi.nlm.nih.gov/articles/PMC12209672/) verifies
  comparable magnitudes and regional differences). Skin thickness is
  not adipose. Neck/hand/foot/hip use stated neighboring-site priors.
  [241 adults, 16 sites](https://doi.org/10.1111/srt.12256) confirms
  age/sex/site dependence but its Cutometer probe elasticity is not a
  simulation Young's modulus; no such conversion is made.
* [Yu et al. 80 healthy subjects](https://pubmed.ncbi.nlm.nih.gov/25695459/):
  umbilical width 23±7, height 21±6 mm, position −7±13 mm relative
  to **palpated** iliac crest. [Delpierre 70](https://pubmed.ncbi.nlm.nih.gov/22206899/)
  average depth 15 mm, positively correlated with BMI. Independent
  [834 CTs](https://pubmed.ncbi.nlm.nih.gov/39326928/) localize navel
  most commonly to vertebral body L4, and show that palpated and
  radiographic crest levels differ. Therefore registration uses actual
  generated L4, retaining crest and ANSUR residual as distinct witnesses.
  Local skin depression is geometrical and bounded by available
  subcutaneous tissue; no texture or painted navel.
* [Qiao 125 women, 1991/1997](https://pubmed.ncbi.nlm.nih.gov/2032167/),
  [volume paper](https://pubmed.ncbi.nlm.nih.gov/9299007/): average
  325.36 ml, normal 250–350 ml, projection 30–40 mm, notch-to-bust
  point 190.5 mm, bilateral span 200 mm. Cohort-specific normal adult
  means, not universally applicable. Two separately generated closed
  mammary tissue volumes are fitted to projection and volume; their
  attachment placement is conditioned on actual chest width and
  sternum, not a universal fixed nipple location. No nipple geometry
  is emitted. Internal gland/adipose proportions not calibrated.
* Deep wall muscles: [Yoshida et al. 12 healthy men](https://pmc.ncbi.nlm.nih.gov/articles/PMC6451941/)
  Table 2 resting ultrasound anterior intercostal spaces 1–6
  1.97–2.79 mm, lateral 3/6/9 3.68/3.03/3.18, posterior 4.85/4.25/4.27.
  Combined local wall thickness; do not claim each of the three
  intercostal anatomical layers was separately measured. Unmeasured
  levels and female transfer are explicit priors. [Tahan 156 healthy
  adults](https://pmc.ncbi.nlm.nih.gov/articles/PMC4995748/) Table 1,
  internal oblique and transversus abdominis M/F side-specific thicknesses
  (IO 8.5–8.9/5.8–6.1 mm, TA 3.8–4.5/3.3–3.5). Sheet extents follow
  actual rib/iliac attachment and superficial oblique guide, not an
  invented population volume regression.

## Geometry

1. Each anatomical section is independently intersected with actual
   generated bone, cartilage, muscle and mammary tissue triangles.
   Directional support is computed along the section rays; no convex
   hull spanning separate tissues. Angularly local segment-endpoint
   support bounds discretization. Source angular/sagittal priors and
   ANSUR dimensions are external references, not a ready fitted mesh.
2. Outer skin is solved as a constrained spatial membrane: deviation
   from the anatomical reference has squared magnitude, first-difference
   tension and second-difference curvature penalties, under a unilateral
   lower constraint from actual tissues and a minimum local SAT allowance.
   Dimensionless numerical regularizers vary by section radius/grid
   spacing. They are not measured elasticity, clinical stiffness, or a
   simulation of moving skin. Deep unknown volume is labelled fascial/
   visceral envelope prior, not called measured fat. Source target itself
   is smoothed; the localized measured navel and mammary features are
   retained separately and reintroduced after reference smoothing. A
   unilateral slope bound on the positive support residual prevents a
   single muscle/rib prominence imprinting as a sharply isolated band.
3. Skin normal thickness uses the actual local radial and axial slope:
   radial depth = measured normal depth / max(.55, normal·radial).
   Outer skin, adipose outer interface and fascia are retained at each
   station. Each regional skin/fat shell has two surfaces and closed
   end strips. Whole-body fields join overlapping anatomical regions
   with smooth union. Tiny isolated coarse-grid extremity fat-display
   islands (<120 vertices) are discarded; original regional fat shells
   remain intact. Skin and fat are not a single filled surface.
4. Breast volume cap is independent: an analytical smoothly tapered
   outline is regenerated from measured projected depth and target
   volume. Base interface follows actual chest wall support (bone and
   pectoral muscles), two separate closed solids feed the skin constraints.
   Its projected integral determines base radius, not a mesh scaling.
5. Neutral modest garments are separate preview meshes sampled on the
   current generated body surface. Broad anterior cloth ease is fitted
   to independent whole front crotch arc, capped at 18 mm and reported;
   no individual genital anatomy or purported organ dimension is
   inferred. Female crop top and shorts cover the relevant regions.
   Garments are a visual engineering prototype, not a clothing physics
   simulation, and do not feed the anatomical skin fit.
6. 126 existing volume-conditioned bellies and tendons stay separate;
   independent rib wall and deep abdominal solids augment support.
   This is not the complete catalogue of human muscles; major remaining
   work includes local fascial/intermuscular packing, hand/foot pads and
   fine tendons, head/neck integration and pose-dependent mechanics.

Exact runtime code: `src/skinFit.ts`, `skinSurfaceFit.ts`,
`bodyEnvelope.ts`, `bodyWall.ts`, `bodyGarment.ts`. Independent source
extraction and holdout scripts in `tools/anatomy`.

## P25 exact generated witnesses and limits

[skin-p25-witness.json](skin-p25-witness.json) records exact neutral M/F
generated geometry, regional layer depths, named residuals and controlled
perturbations from the production exporter. Both outer body skin and fat
interfaces have one connected component and zero nonmanifold edges:
M 294,698/287,666 vertices; F 261,816/256,926. All 26 independent deep
wall muscles are closed. Both mammary cap volumes = 324.395 ml each,
−0.30% against the 325.36 ml geometric target. This volume accuracy is
**not** validation of female shape: the female chest ring remains
1205.85 vs 914.90 mm independent ANSUR reference (+290.96 mm).
Male chest +60.66 mm; calf +50.17/+44.35 M/F; ankles +64.45/+65.56;
buttock ring −84.57/−52.99. The current neutral external contour still
has visible unnatural shoulder/hip/ankle transitions, a broad
underclothing anterior pelvic contour, and overly pronounced female
chest-wall detail. These residuals motivate actual support packing,
branch junction geometry, and improved independent external profiles,
not hiding defects by scaling a ready body. Craniofacial skin still
inherits V19 and is not claimed corrected here.

Of sampled actual muscle/cartilage/mammary vertices, 26/30,029 M and
19/28,062 F are >3 mm outside the combined body/head field. Max
residual 60.33 mm M/17.84 F; named groups remain rectus abdominis,
supraspinatus, thyroid and F scapular cartilage. Sparse vertex sampling,
not proof of universal tissue containment. Navel geometric radius
depression relative to adjacent angular sample is 12.94/13.61 mm.
The anterior crotch arc of the uncovered body exceeds independent
source reference by 80.61/55.62 mm, so no extra anterior garment ease
was added. A neutral modesty panel is not a genital anatomical model.

Controlled response with otherwise fixed generated bones and muscles:
local costal 6/7 perturbation 9.984 mm within 40 mm support neighborhood
changes skin near it (<90 mm) mean 3.723 mm, max 8.976 mm; far away
(>210 mm) mean .000040 mm, max .004877 mm. This purposely exceeds
initial local skin margin and is a computational stress test, not
physiological cartilage growth. With adiposity q=0→1, measured
abdominal SAT target changes 12.34→22.19 mm, waist 951.99→974.26 mm;
normal skin thickness remains 1.80882 mm. This is a separate measured
fat control rather than scaling a completed surface.

P26 improves the actual tissue support contours, independent medial
limb-separation constraints, and pre-mammary fascia calculation:
[MUSCLE_PACKING.md](MUSCLE_PACKING.md).

P27 independent vertebral-body and axillary registration, individual trunk muscle contours and actual same-height tape proxy: [TRUNK_SURFACE.md](TRUNK_SURFACE.md).

P28 independent craniofacial membrane, recorded actual facial muscle source sections and seven explicit cartilage panels: [HEAD_SURFACE.md](HEAD_SURFACE.md).

P30 abdominal wall generation and independent local thickness/whole-volume validation: [ABDOMINAL_WALL.md](ABDOMINAL_WALL.md).
