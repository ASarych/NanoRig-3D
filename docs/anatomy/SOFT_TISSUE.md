# P22: bone-conditioned body tissue preview

This is a first neutral adult body surface prototype, not validated clinical
anatomy or dynamic muscle simulation. Every belly and its two attachment
sites is regenerated in world millimetres from the current P21 skeleton.
There is no imported full-body mesh and no final mesh scaling.

## Evidence and calibration

| Source | Direct use | Validation / limitations |
|---|---|---|
| [Riem et al., J Appl Physiol 2025](https://doi.org/10.1152/japplphysiol.00772.2025), MRI, 102 adults (49 M, 53 F), 70 paired muscle groups | Published muscle–bone volume regressions, sex means and SDs | Table 5 has 17 rows inconsistent with the Table 3 means under the study's inferred bone reference; 53 rows retained by a reproducible 15% and 1-SD consistency screen, 17 not silently relabeled. No subject-level holdout available. |
| [Charles et al., PLOS ONE 2019](https://doi.org/10.1371/journal.pone.0223531), 10 adults (5/5), DTI | 20 lower-limb muscle volume/length tables, independent candidate predictor fits | Leave-one-subject-out; separate sex means or sex-adjusted limb-length allometry only when selected by holdout. Length metrics are source witnesses, not imposed on the UM belly path. |
| [UM 3D lower limb musculoskeletal dataset](https://doi.org/10.22452/RD/5T6TZ7), Vivekanandan and Usman, CC BY 4.0 | One adult male; 37 sectioned muscle shape profiles from source scans, 30 used per side in runtime | Single specimen shape prior, not a population fit. Source archive 61,109,803 bytes, MD5 d7f066d2fd3fc21c21f64ad3d5a985fd. No STL copied into runtime. |
| ANSUR II, 2012 survey, 4082 M / 1986 F | 17 external dimensions conditioned on stature | Eleven entire installations held out; external girths are reference targets, not enforced through clipping muscle. Flexed circumferences are not neutral girth ground truth. |
| [Yamauchi et al. 2015](https://doi.org/10.1186/s40064-015-1181-6), MRI | Arm/thigh adipose area and sex-conditioned thickness | Area-equivalent shell, not a local adipose map. Other region ratios are explicit interpolation priors. |
| [Laurent et al., ultrasound](https://doi.org/10.1016/j.vaccine.2007.05.046), 342 adults; [PMID 40606357](https://pubmed.ncbi.nlm.nih.gov/40606357/) | Skin thickness: arm 2.02 mm, waist 1.91, thigh 1.55, forearm 1.7048, calf 1.865 | Regional population means, not individual measured tissue. |

Independent checks of magnitude: [Holzbaur et al.](https://doi.org/10.1016/j.jbiomech.2006.11.011)
10 adult MRI, total upper-limb muscle volume 2554 ± 1167 ml, deltoid
380.5 ± 157.7, biceps 143.7 ± 68.7, triceps 372.1 ± 177.3 ml.
[Amabile et al.](https://sam.ensam.eu/handle/10985/17981) spinopelvic MRI
reports male/female gluteus maximus 829.2/606.1 ml, medius 341.1/236.5,
minimus 107.8/76.2 ml. These are external reference magnitudes, not
individual paired validation.

Receipts: `riem-fit.json`, `muscle-source-fit.json`, `um-profiles.json`.
Derivation scripts: `tools/anatomy/fit_riem.py`,
`fit_muscle_source.py`, `extract_um_profiles.py`,
`build_soft_tissue_data.py`. Runtime compact coefficients in
`src/bodySoftFit.ts`. Original source tables/scans are not redistributed.

## Generation

* Riem accepted: V = a × current bone predictor + b. The muscle-mass
  control uses sex-specific SD × sqrt(1 − pooled R²), an approximate
  residual scale, not measured conditional sex residuals. Nonpositive
  values are bounded. Rejected rows use held-out DTI fit when a named
  equivalent exists, otherwise a labelled sex mean × relative bone ratio.
* The actual volume of long bones is computed from the closed generated
  surfaces. For pelvis and rib aggregate, geometry/protocol disparities
  rule out direct raw MRI volume: the source mean is multiplied by the
  actual raw volume ratio relative to the corresponding generated neutral
  sex profile. Raw values, ratios and normalized values remain explicit.
  Neutral male/female raw pelvis 154.0/131.9 ml versus inferred source
  555.0/440.0 ml; raw bilateral rib aggregate 171.1/157.2 versus
  399/285 ml. This is a protocol normalization, not a correction of bones.
* UM geometry is sampled at 13 sections in source skeletal frames;
  cross-section centroids, axes and relative radii are regrown in
  the solved bone frames. Actual current cortical tangent supports
  enforce a first-pass clearance. Source UM femur axis 426.459 mm,
  tibia axis 359.465 mm; single-specimen geometry cannot define variance.
  The upper body uses named anatomical origin/insertion guide paths:
  broad sheets change thickness, fusiform bellies change radial
  dimensions; deltoid wraps the real humeral cortex. These are geometric
  priors, not measured upper-body shapes. Each target is solved using
  actual closed triangle volume.
* Origin and insertion resolve to actual generated bone-surface samples;
  a tendon connects each site to its current belly endpoint. An exact
  vertex hit proves attachment connectivity, not measured enthesis
  location accuracy. Adaptive center shifts avoid cortical support;
  separate belly shapes need further intermuscular packing.
* Subcutaneous adipose radial increment:
  t = sqrt(100(A_muscle+A_fat)/pi) − sqrt(100 A_muscle/pi), mm,
  source areas in cm². Male/female baseline arm 5.29/11.71 mm,
  thigh 7.51/17.35 mm. Adiposity modifies A_fat in source SD units.
  Regional skin thickness is a separate outer increment.
* A body-envelope section starts with the source external radius
  minus neutral fat/skin thickness, then expands to its actual local
  muscle/bone convex support. Independent regional closed fat shells are
  retained. The skin and visible outer adipose interface are extracted
  from the smooth union of the section fields with rounded endcaps;
  they are not stacked capped tubes. The fine head fields are inherited
  from the existing craniofacial model, not recalibrated here.
* Skin is blended to the existing animation hierarchy using current
  anatomical regions and nearest sections. This is rest-coordinate
  skinning; no active contractile physics, tendon routing under pose,
  measured deformable fat, fascia or detailed clinical skin atlas.

## Open measurements

Full per-subject upper-body muscle meshes and true enthesis surfaces;
intermuscular collision/packing, joint pose and motion contact validation;
body adipose thickness outside measured arm/thigh; face/neck tissue
continuity and distal hand/foot tendons; external circumference residuals.
Do not use this preview as clinical anatomy. Source target residuals must
remain visible rather than forcing a body-shaped shell through tissue.

## Actual production-geometry witness

`node tools/anatomy/check_soft_tissue.mjs --extremes`;
[full numerical receipt](soft-tissue-witness.json). Four rest profiles,
each 126 independent muscle bellies and 234 tendon mesh connections.
All regional muscle/tendon/envelope meshes passed connected manifold
and positive triangle-area checks. 252 discrete cortical attachment
samples per profile resolve exactly to the generated bone surface.
No belly crosses the model midline. Maximum emitted volume error
under 0.385%; normalized binding weights sum to one.

| Profile | Unified skin vertices / triangles | Skin components / open edges | Outer fat components / open edges | Belly vertices >3 mm outside sampled skin |
|---|---:|---:|---:|---:|
| M | 318114 / 636232 | 1 / 0 | 2 / 0 | 11 / 11332 |
| F | 277080 / 554164 | 1 / 0 | 2 / 0 | 21 / 11332 |
| M femurLength +1 | 345830 / 691664 | 1 / 0 | 1 / 0 | 12 / 11332 |
| M muscleMass +1, adiposity +1 | 323660 / 647324 | 1 / 0 | 1 / 0 | 10 / 11332 |

The sampled skin-field test is not a direct triangle-parity guarantee.
The residual outliers (maximum 39.1 mm) cluster in shoulder/back
bellies. Neutral outer-fat extraction has two components, one more than
the skin; distal interface segmentation is not yet proven. These are
explicit remaining issues rather than hidden mesh repairs.

Neutral M/F external girth example, actual sectional circumference vs
source reference (mm): chest 1065/1016 and 1056/915, biceps flexed proxy
424/345 and 410/294, calf 433/377 and 429/359, neck 387/388 and
321/321. The large shoulder/upper-arm residual demonstrates a need
for independent measured regional shapes and packing rather than
forcing a silhouette through the muscles. The emitted unified surface
is an independent smoothed rest-space preview.

For male femurLength +1, left rectus femoris belly changes 286.56 →
319.57 mm; target and emitted volume 210.55 → 289.58 ml; cortical
origin Y 886.27 → 975.78 mm and insertion Y 478.92 → 524.31 mm.
Thus the actual origin, insertion and belly are regenerated together.
For the muscle/adiposity control case, arm fat increment 5.29 → 6.65
mm and thigh 7.51 → 9.70 mm, while the same named cortical attachment
points remain fixed. The neutral male and female derive from separate
skeletal and source tissue coefficients, not a mesh scale.

Source prediction uncertainty: Charles rectus femoris volume
LOSO RMSE 42.97 ml, belly length 14.47 mm; ANSUR waist circumference
installation-held-out RMSE 109.64 mm (M). These errors quantify the
source prediction, distinct from emitted triangle-volume numerical
accuracy. See the full source receipts for each group.

## P23: correct surface coordinate provenance

The first actual P22 render exposed an inflated cervical collar and
horizontal contour steps despite otherwise closed topology. Root cause:
the torso's station rings are in horizontal anatomical planes, yet the
field selected a nearest segment along the irregular center-Z curve,
and end caps were applied only if the chosen segment was terminal.
This could project a lower chest section into the head. P23 uses true
station-Y interpolation for the torso, enforces both anatomical global
end planes independent of segment choice, uses monotone cubic radial
interpolation and three constrained axial smoothing passes on the
original support sections (no reduction of the original support
radii). The actual CPU skin and fat renders confirm removal of the
false cervical collar. The source bone and muscle generation is
unchanged from P22.

[Repeated four-profile witness](soft-tissue-p23-witness.json):

| Profile | Body skin vertices | Outer fat vertices | Skin / fat components | Muscle samples >3 mm outside skin field |
|---|---:|---:|---:|---:|
| M | 297424 | 289840 | 1 / 1 | 1 / 11332 (4.80 mm max) |
| F | 260988 | 255194 | 1 / 1 | 0 / 11332 |
| M femurLength +1 | 325256 | 318006 | 1 / 1 | 1 / 11332 (5.06 mm max) |
| M muscleMass +1, adiposity +1 | 303244 | 296070 | 1 / 1 | 0 / 11332 |

All eight emitted surfaces are closed manifolds, no open edges.
The sampled maximum residual falls from 39.04 to 5.06 mm; no
clinical or triangle-level collision guarantee. The visual skin still
has an overly schematic torso, waist and knee shape and incomplete
local breast, umbilical, groin and fat morphology. Next generation
must estimate independent skin curvature/tension and local thickness
from measured surface and tissue evidence instead of only a
section-offset envelope. Do not treat this witness as a finished
human skin model.

P24 adds independent source-conditioned [cartilage solids](CARTILAGE.md)
under the existing outer envelope. The P23 skin/fat method and measurements
above remain a historical preview, not final skin anatomy.

P25 replaces the P23 outer geometry with the independent skin and
adipose calculation described in [SKIN_SURFACE.md](SKIN_SURFACE.md).
The source and actual causal witnesses, as well as significant
remaining external shape residuals, are recorded there.

P30 abdominal wall generation and independent local thickness/whole-volume validation: [ABDOMINAL_WALL.md](ABDOMINAL_WALL.md).
