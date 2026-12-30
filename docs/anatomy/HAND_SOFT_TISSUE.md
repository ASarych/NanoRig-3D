# P36: calculated palm, wrist, digit pads and local skin resolution

The old hand envelope consisted of four symmetric palm ellipses and
finger radii proportional to phalanx length. Its global 5 mm skin grid
and 7–14 mm smooth union could weld adjacent digits and leave a blocky
palm/wrist. Those are numerical and anatomical deficiencies, not a reason
to retexture the old geometry.

## Measurements and source provenance

- BodyParts3D v4.0, PART-OF 99%, NBDC CC BY 4.0. Left skin FJ2810,
  actual capitate FJ3257 and metacarpal/phalangeal geometry in
  [hand-skin-reference.json](hand-skin-reference.json). Source capitate
  centroid, MC3 longitudinal axis, MC2→MC5 orthogonalized ulnar axis and
  dorsal AP axis give 24 actual 5 mm transverse palm stations with explicit
  thumb web separation. Source palm width proxy 86.835 mm, capitate projected
  length 21.109 mm, MCP plane proxy 68.541 mm from capitate centroid. Each
  digit is separately sampled at 25/50/75% in its own cortical frame.
  Missing independent finger sections in merged webs remain null.
  Single male atlas; absolute donor skin/bone shape is not redistributed.
- [ANSUR II](https://www.army.mil/article/188601/for_good_measure_natick_releases_raw_data_from_army_wide_anthropometric_survey)
  living hand/wrist circumference, 4,082 M / 1,986 F. Linear stature fits
  with whole-installation CV: hand circumference F 7.79/M 9.09 mm RMSE,
  wrist F 6.59/M 7.86 mm. Source values and empirical p01/p99 in the
  [distal anthropometry fit](distal-anthropometry.json). Direct inverse
  wrist circumference is used when independently conditioned.
- [Sgardelis & Giddins 2025](https://doi.org/10.1177/17531934241286388),
  78 clinical adult MRIs, 51 M/27 F. Table 1 measurements: trapezium
  palmar cortex to muscle M/F 10.5/7.9 mm and to skin 11.9/9.3 mm; hook
  of hamate to skin 15.8/12.8 mm. Capitate means 24.2/21.7 mm. Reported
  dimensionless ratios to capitate (muscle/skin/hamate→skin) M
  .44/.49/.66, F .37/.43/.58. The current hamate is a procedural bone
  proxy, not an explicitly verified hook shape; its palmar extremum
  is used as the reported proxy landmark. These are local cortex-to-skin
  targets, not cutis-only thickness or universal person-specific values.
- [Kerkhof et al. 2018](https://doi.org/10.1111/joa.12877), single
  60-year-old man, 7T MRI and dissection. Actual MRI volumes Table 3:
  combined APB/FPB 13.484 ml, opponens 4.292 ml, ADM 8.979 ml. Current
  thenar grouped geometry and hypothenar ADM are independently generated
  from current cortical attachments; source volume scaled by capitate
  size cubed as an explicit geometric prior, not a fitted sex-population
  volume formula. A physical metacarpal spacing cap may prevent the
  donor-scaled target from being reached. The numerical residual is
  reported, not discarded. Other intrinsic individual muscle paths,
  tendons and dynamic independent finger rigging remain unfinished.
- [Wu et al., Medical Engineering & Physics 31 (2009) 1214–1218, Table 1](https://stacks.cdc.gov/view/cdc/187758/cdc_187758_DS1.pdf#page=3):
  external female phalangeal half widths/depths based on Buchholz et al.
  measured anthropometry. [Hsiao et al. NIOSH firefighter hand
  anthropometry 2015, Table 2](https://stacks.cdc.gov/view/cdc/36887/cdc_36887_DS1.pdf):
  855 M / 88 F complete hand measurements, sex differences in digit
  breadth used for relative male width transfer. This source uses a
  fingers-open scan and occupational cohort; no direct male AP depth
  regression is claimed. The BP3D directional cortical padding ratios
  distribute the external section center, rather than copy absolute
  single-donor padding thickness onto female fingers.

## Method

The calculated palm is registered to the current capitate and actual
MCP centers. Its independent breadth and circumference condition separate
ML/AP dimensions; the wrist tape and MRI cortex-to-skin priors become local
source constraints. Actual cortical, small-joint cartilage and intrinsic
muscle geometry form hard lower support for the computed skin (cutis,
subcutaneous soft envelope and fascia remain distinct). Source target and
actual support can disagree; report that discrepancy. Digits are separately
sectioned around actual phalangeal axes, with the measured section diameters
and asymmetric palmar pads. Reduced physical blend radius limits artificial
finger fusion; palm/thumb and finger web joins remain continuous.

The body remains on its original 5 mm extraction grid. Both hands have
independent fine 1.75 mm local field extraction using the same physical
continuous section fields and skin/fat interfaces. The fine hand and
original wrist are joined through one oriented annular seam; no duplicate
skin shell or glove is added. A topology receipt reports whether the
replacement actually succeeded. Actual complete contour sections and
cortex-to-skin distances are independently checked by
`tools/anatomy/check_hand_geometry.py`.

## Actual corrected integrated witness, adult female 900/600/900

The first fine extraction exposed the atlas's abrupt thumb-web separation
as an artificial transverse step. The corrected chart uses only the
isolated wrist and separated main-palm source sections to interpolate its
hidden core; the actual thumb and independent thenar support restore the
combined shape. The distal web uses local source-root geometric blending,
not a global finger fusion radius. The common wrist chart is shared by
forearm and palm. Separate local cutis: dorsal hand 1.4 mm from
[Fornage et al.](https://pubmed.ncbi.nlm.nih.gov/3095393/); pooled palmar/sole
histology [Lee & Hwang](https://pubmed.ncbi.nlm.nih.gov/12375070/) supplies
the 1.35–1.57 mm total-skin interval derived from source epidermal thickness
and its fraction of total cutis (not a sex-specific palm-only mean).

- Current capitate 21.312 mm, independent predicted hand breadth 77.869 mm,
  tape 185.896 mm, wrist tape 149.947 mm.
- Actual left/right main palm MCP section breadth 79.301/79.325 mm,
  convex tape 190.047/190.205 mm. Previous fine attempt was
  86.336/86.352 and 206.334/206.447 mm with a visible step.
- Four independent distal finger contours between axial 87.4 and 137.4 mm
  in both hands, versus 97.4–137.4 mm before correcting the web geometry.
- Actual left/right cortex-to-skin ray (trapezium proxy) 8.852/8.815 mm
  versus conditioned 9.164 mm; hamate palmar proxy 12.897/12.878 mm versus
  12.361 mm. These are actual emitted mesh measurements.
- Thenar group 9.898 ml versus single-donor scaled target 12.141 ml,
  hypothenar ADM 6.054 versus 6.133 ml, each side. Anatomical attachment
  provenance and remaining volume mismatch are explicit.
- Both actual skin and adipose local wrist seams applied:
  skin left 147+441 oriented boundary edges, right 168+492; overall skin
  381,092 vertices, 762,196 faces, one component, zero nonmanifold edges.
  Fat 362,195 vertices, 724,390 faces, one component, zero nonmanifold.
  No sampled actual body bones or soft-tissue vertices outside the
  computed skin by more than 3 mm, including intrinsic hand supports.
- Wrist actual tape 173.587/173.436 mm remains above independent target
  149.947 mm. This is an unresolved distal forearm/carpal registration
  or external-source coupling issue; no claim of exact wrist fit. The
  neutral finger articulation bones are still one hand binding in the
  existing animation rig. Finer geometric detail is not joint mechanics.
