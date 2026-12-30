# P29: source-conditioned small joint and pelvic cartilage

## Independent references, geometry versus thickness

The previously implemented large-joint, costal, vertebral, airway and
craniofacial cartilage layers are not replaced. This packet adds separately
generated cortical contact layers on the hand and third toe, plus pelvic
articular and fibrocartilage support. All geometry is newly generated. No
source paper PDF, copyrighted figure, donated scan or atlas mesh is distributed.

| Site | Primary numeric measurement | Scope and limitation |
|---|---|---|
| Metacarpal heads II–V | [Cipolletta et al., 2021, Table VI](https://doi.org/10.55563/clinexprheumatol/9kzptz) | 1,341 heads without US abnormality; sex and 18–30/31–45/46–65-year groups; local US thickness, not whole-surface map. |
| Reciprocal MCP base | [High-resolution MRI hand cartilage, 2019](https://www.oarsijournal.com/article/S1063-4584(19)30979-3/fulltext) | 0.60 ± 0.10 mm adult single-layer MCP reference, 20 young female controls, digits II/III; transferred to other opposing bases explicitly as a prior. |
| Finger PIP and third toe | [Podolsky et al., 2011](https://doi.org/10.1016/j.jhsa.2011.09.013) | Paired six adult donors, 48 finger articular surfaces: finger proximal condyle 0.43 ± 0.11 mm, middle base 0.40 ± 0.12 mm; third toe proximal condyle 0.26 ± 0.10 mm, middle base 0.28 ± 0.06 mm, middle condyle 0.20 ± 0.09 mm. Third-toe distal base 0.20 mm is a reciprocal prior, not an observed value. |
| Thumb CMC | [Koff et al., 2003](https://pubmed.ncbi.nlm.nih.gov/12877846/) | Normal fresh-frozen subgroup in a 104-specimen OA-staged study: trapezium 0.8 ± 0.2 mm, MC1 0.7 ± 0.2 mm; surface-wide mean, not regional saddle thickness. |
| Sacroiliac articular layers | [McLauchlan and Gardner, 2002](https://doi.org/10.1093/rheumatology/41.4.375) | 15 adult postmortem joints, 1.81 mm sacral and 0.80 mm iliac. Independent dry-bone area reference [PMID 12875567](https://pubmed.ncbi.nlm.nih.gov/12875567/) 1,138.3 mm² male and 992.5 mm² female iliac auricular surface; not a projected polygon area. |
| Pubic disc | [Mazura et al., 2022](https://pubmed.ncbi.nlm.nih.gov/35550443/) | CT/MRI 652, 20 healthy volunteers, 21 anatomical samples; reported adult disc ranges/measurements: M longitudinal 42–42.3, AP 18.6–19, ML 2.4–4.5 mm; F 36–37.7, 14.8–15.2, 2.2–4.2 mm. The midpoint of the ML range (3.45/3.20 mm) is a neutral prior, not a reported population mean. |
| Pubic hyaline | [Historical adult 0.2–0.4 mm, reported in Becker et al.](https://doi.org/10.1111/j.1469-7580.2010.01300.x) | 0.3 mm used as a transparent historical prior, not a new primary fit. Disc cavity, OA and pregnancy-related changes are not modelled. |

Published measurements are numeric facts transcribed from primary text/tables,
except explicitly flagged reviews or transfers. The source FAA public-domain
US government pelvis archive and its existing checksum are preserved under
the previous documented source protocol (see [PELVIS.md](PELVIS.md)).
The fit now retains measured SI margins 264, 270, 273, 279, 282 in addition
to previously retained landmarks. FAA SI midpoint 261 is an interior support
point; 267, 270, 273, 276, 279, 282, 264 are actual margin points, not
invented vertices. Pubic facet uses observed superior/inferior and anterior/
posterior points 183, 423, 426, 429. Source coordinates are group reference
geometry, not paired to the independent cartilage cohorts.

The four digit-II–V MCP head thickness arrays (mm) are:

| Sex | Age 18–30 | 31–45 | 46–65 |
|---|---|---|---|
| M | .73/.68/.65/.70 | .73/.67/.64/.67 | .69/.63/.63/.65 |
| F | .70/.64/.62/.63 | .65/.54/.53/.59 | .64/.57/.57/.57 |

The existing artistic age parameter is normalized; linear interpolation
between these group references does not estimate an individual's actual
age or cartilage disease. MCP bone separation now depends on independent
layer sum + .16 mm numerical margin, while direct measured bone lengths
and section dimensions remain independent.

## Construction

- Generate cartilage on actual cortical triangles. Use a bounded end masks
  on the hand/toe; their 18%-axial coverage remains a shape prior.
  Refine supporting triangles locally and cap thickness through actual
  opposing triangle distances; surface caps may be unconstrained where
  the opposing bone is outside the contact zone. Do not treat the
  nominal thickness as a fitted thickness distribution.
- Register the neutral thumb to its actual generated trapezium support,
  translating its unreliably registered entire chain together; preserve
  measured bone lengths, shapes, chain articulations. Target nominal
  CMC gap 0.8 + 0.7 + 0.16 mm. This is not yet reconstructed saddle
  kinematics or flexion contact.
- Reconstruct the actual seven-point auricular boundary and transverse
  support coordinates. The independently generated sacral lateral
  plate is an interpolation of these observed margins; connect it to
  the original sacral body before subtracting the existing neural
  channels. Reciprocally generate the adjacent iliac medial cortex
  from the actual sacral envelope with an independent 2.3-mm CT
  bony joint-space reference. The layer thicknesses sum to 2.61 mm
  in their independent cohort; hence the emitted layers can be capped,
  rather than forcing incompatible thicknesses into the nominal gap.
  An independent full-cortex BVH ray-parity check tests every possible
  boundary-tapered extruded vertex; a normal pointing into an adjacent
  bony fold is rejected, not treated as cartilage occupying bone.
- Preserve the symphyseal facet's relative transverse curvature from
  FAA four-point support, but recenter to the disc and two hyaline
  layers. Generate matched separate hyaline and fibrocartilage volumes
  from ray intersections with the actual opposing medial triangles.
  Shared interfaces are exactly aligned; support outside the actual
  bone or incompatible source gap is omitted rather than fabricated.
  Compare axial source dimensions both globally and in a local facet
  frame; cohort/measurement discrepancies remain visible.
- All these independently generated solids are consumed by the appropriate
  hand/foot or pelvic/torsal soft-envelope field and scene binding.
  The neutral pelvic raw-to-source volume calibration is remeasured
  from the new physical cortical generation (not manually rescaled).

## Reproducible neutral geometry witness

```sh
node tools/anatomy/export_small_joint_witness.mjs |
  python tools/anatomy/check_cartilage_contacts.py articular,fibrocartilage
```

Witness reports closed topology, emitted volumes and reference metadata,
sampled independent penetrations (>0.10 mm), and candidate triangle
clearances. These checks are numerical geometry screens, not clinical
joint validation. No source volumes or generated geometry dumps belong
in the repository.

### Neutral contact and geometric residuals

The prior CMC registration left a generated nearest-vertex gap of
8.10 mm M / 7.47 mm F and provided no actual CMC cartilage patch.
The new bilateral CMC areas per left trapezium/MC1 are 146.77/118.49
mm² M and 125.98/105.72 mm² F, with actual mean emitted thicknesses
.717/.603 mm M and .710/.599 mm F. Independent thumb bone versus
adjacent hand bone ray/triangle screening: 0/252 M, 0/266 F samples
above 0.10 mm penetration. These are candidate neutral contacts,
not a reconstructed saddle surface.

The final polyhedral pubic disc and two independently closed hyaline
layers have consistent edge orientation. M/F central disc thickness
3.616/3.057 mm, area of supported sagittal projection 251.16/244.25
mm² and positive actual disc volume .8164/.6200 ml. Mean thickness
3.248/2.706 mm; maximum 4.50/4.20 mm. Long-axis facet extent
31.64/36.17 mm, short-axis 11.61/9.77 mm, compared with independent
reference 42.15/36.85 and 18.8/15.0 mm. Thus the M length and both
short axes remain substantially underrepresented; axis definitions
and cohorts differ, so this is not a same-person validation.
No inflated unsupported disc is added to conceal the discrepancy.

The measured SI joint switched from inadequate initial supports
(M left sacral/iliac 116.2/59.8 mm²; F 205.0/184.7 mm²)
to final left 946.7/964.7 mm² M, 863.5/1032.5 mm² F. The F
sacral domain is still fragmented into three left and two right
components; small retained islands passed actual full-cortex
clearance. The area comparison is a cross-cohort check against
dry-bone auricular area, not direct shape identity. Final left
mean emitted main-sacral/iliac thickness is 1.419/.600 M and
1.352/.512 F mm, capped by the independent bony gap and taper.

[Exact neutral witness](small-joint-p29-witness.json): initial broad
regional screen 21,019 M / 21,500 F sampled point/triangle checks;
M had no penetrations, F found 9 own-sacral-cortex samples in two
secondary SI patches (up to .416 mm). The repaired final SI solids
were checked independently again: **0/3,000 M and 0/4,381 F**
samples above .10 mm, zero invalid topology. The remaining regional
geometry was unchanged; pubic triangle winding was corrected without
changing vertices or geometric support. These sample counts are not
added to imply all unique tests. Final new small-joint/pubic bodies:
51 M and 54 F, all closed physical volumes.

Old regression: all 108 generated hemipelvic profiles remain single
closed manifolds with the actual obturator opening; six sacral
solids retain all 18 communicating openings, 96 projected apertures,
source width/height residual .235/.967 mm, and 972 hand surfaces
retain direct interbone section dimensions and lengths. Whole-body
muscle attachments, skin/fat topology and anatomy response integration
also passed. The independent source volume normalization was updated
from neutral emitted pelvis 162.644584/138.112853 ml (M/F).

Open gaps: all other toe MTP and IP surfaces, thumb MCP/IP, fingers DIP,
other intercarpal/TMT articulations; physical cartilage regional maps,
individual coupled cartilage/bone data and dynamic kinematics. The source
first-MTP regional study [PMID 11197541](https://pubmed.ncbi.nlm.nih.gov/11197541/)
does not provide accessible compatible numeric means for filling every
missing foot joint. Do not extrapolate the third toe to the whole foot.
