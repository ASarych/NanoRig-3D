# P30: three independent source-conditioned muscular abdominal layers

This package replaces the former approximate external-oblique fusiform
guide and two generic deep radial ribbons with generated anatomical
muscular wall surfaces. The rectus abdominis remains its separate
P27 source-conditioned profile. The skin is a separate computed
cutaneous/SAT/membrane layer; it reacts to the actual changed muscle
supports, not to a rescaled premade body.

## Actual source data and measurement constraints

* [BodyParts3D v3, The Database Center for Life Science](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html),
  CC BY 4.0, one adult male atlas. Actual left external oblique FMA13337,
  internal oblique FMA13893 and transversus abdominis FMA22345 are
  intersected on 22 source axial levels each. At each level retain
  the observed dominant contiguous angular band and 17 measured
  inner-radius/thickness pairs. Mean angular cross-sectional support
  retained 97.71/97.87/97.77%; minimum 76.87/58.35/76.04%.
  Where multiple radial intervals exist, the outermost is retained:
  this is not a complete anatomical reconstruction of aponeuroses or
  individual digitations. Source donor volumes 257.95/166.27/292.98 ml
  are recorded, not population targets.
* [Tahan et al. 2016](https://doi.org/10.1186/s40101-016-0106-6)
  primary open CC BY 4.0 ultrasound study, 156 healthy adults
  (75 M/81 F), 18–44 years, crook-lying, end-expiration, relaxed.
  The site is the anterior axillary line halfway from rib XII to
  iliac crest, not a generic lateral body point. Table 1 mean ± SD
  in mm, side-specific:

| Site | M left | M right | F left | F right |
|---|---:|---:|---:|---:|
| TA | 3.8 ± 1.0 | 4.5 ± .9 | 3.3 ± .7 | 3.5 ± .8 |
| IO | 8.5 ± 2.0 | 8.9 ± 2.3 | 5.8 ± 1.2 | 6.1 ± 1.3 |
| EO | 5.4 ± 1.3 | 5.7 ± 1.2 | 4.8 ± 1.1 | 4.8 ± 1.1 |
| RA (independent anterior site) | 10.4 ± 1.9 | 10.3 ± 1.8 | 8.3 ± 1.3 | 8.7 ± 1.2 |

  Local TA/IO thickness is the fit target. EO local thickness is
  an independent witness, not forced simultaneously with the direct
  Riem total volume. Existing normalized muscleMass is interpreted
  as one source SD above/below the group mean, not an individual
  calibrated BMI, aging or exercise prediction. The paper's distinct
  RA local site is 2–3 cm above and lateral to the umbilicus and
  is not silently treated as the lateral wall site.
* [Riem et al. 2025](https://doi.org/10.1152/japplphysiol.00772.2025)
  Table 5 retained EO volume row: M/F slope .37 × independently
  normalized rib bone volume, intercept 55.08/40.61 ml, pooled
  R² .69. Existing neutral model target 202.71/146.0776 ml.
  Source study has no accessible same-person geometry/ultrasound
  pairs for this runtime; the compatibility check remains cross-cohort.
* Actual source v3 pelvic, femoral, lumbar/upper-thoracic and rib VI
  anchors provide numerical registration: source superior pubic
  proxy 814.363, iliac crest 964.151, hip-axis proxy 823.929 mm.
  The source mesh-specific origin and source protocol are recorded
  in [abdominal-wall-reference.json](abdominal-wall-reference.json),
  with CRC32/SHA256 of each selected licensed source archive entry.
  No source polygons enter the runtime or repository.

## Construction

The common source grid preserves actual regional distribution instead
of expressing each layer as a scaled ellipsoid. Separate medial and
lateral axial interpolation maps pubis/L5/L3/T12 and iliac crest/T12
to actual generated bony landmarks. This is necessary because the
relative crest/L5 height differs between the source male donor and
generated female anatomy. Actual pelvic and rib VI physical extent
ratios, separately transverse and AP, condition the radial coordinate.
The actual source torso center is registered to vertebral-body
positions and the independent sagittal skin profile.

The three layers are generated on common angular/axial grid coordinates
in order TA → IO → EO. Each layer has its own measured source angular
extent, thickness field, closed mesh and volume. A source ray
intersects actual named closed bone triangles separately; paired
radial crossings are distinct occupied intervals. Conservative
neighboring bone cells account for a thin rib crossing between two
numerical rays. Actual adjacent generated rectus abdominis, quadratus
lumborum, pectoralis, latissimus, serratus and gluteal surfaces also
provide occupied intervals. The solver selects a feasible inner radius
near the source prior, with anatomical inward/outward preferences;
the previous layer's outer radius forms a separate lower constraint.
The geometric clearances and angular/axial resolution are numerical
engineering choices, not measured fascia thickness.

At the generated ultrasound site, actual lateral rib XII cortex and
iliac crest set height; the actual anterior pectoral fold estimates
the anterior axillary direction. Native emitted tangent vectors give
the local sheet normal. Physical normal thickness is radial thickness
times its directional cosine; nearest actual support samples and
their distances are reported. If no compatible local source support
is present, do not force an unobserved fit. The runtime is standing
neutral, not the source relaxed supine pose.

TA/IO solve local source mean/SD thickness; EO solves the separately
derived target volume via actual closed polyhedral integration.
The independently computed torso support, fat and skin receive
all three real meshes and therefore respond to the tissue changes.
No skin vertex or body mesh is scaled to produce a desired waist;
any residual is retained. Respiratory movement, intra-abdominal
pressure, visceral organs, individual fascia/linea alba segmentation
and full local tissue-material mechanics remain outside this packet.

## Reproduction

```sh
python tools/anatomy/extract_abdominal_wall.py <v3-selected-dir> \
  docs/anatomy/vertebral-body-registration.json \
  docs/anatomy/abdominal-wall-reference.json src/abdominalWallFit.ts
node tools/anatomy/export_abdominal_witness.mjs > /tmp/abdomen.jsonl
python tools/anatomy/filter_abdominal_witness.py < /tmp/abdomen.jsonl |
  python tools/anatomy/check_cartilage_contacts.py abdominal
```

The generated witness also supplies skin sections for
`check_chest_measurement.py --landmark waist`; raw tagged loop and
convex-hull tape proxy are not interchangeable, and the actual
unified mesh's central component can include arms at some heights.

## Actual neutral witness and residuals

The compact [P30 exact witness](abdominal-p30-witness.json) retains
both the initial direct-layer contact screen (before neighboring
tissue packing) and the final independently measured triangle
screen. No generated geometry dumps or screenshots belong in Git.

| Neutral metric | Male | Female |
|---|---:|---:|
| Final EO volume per side (ml) | 202.710 | 146.078 |
| Final TA local normal L/R (mm) | 3.7999 / 4.5000 | 3.3000 / 3.5001 |
| Final IO local normal L/R (mm) | 8.5000 / 8.9000 | 5.8000 / 6.1000 |
| EO local normal L/R (mm; independent reference) | 4.302 / 4.116 (5.4 / 5.7) | 3.059 / 3.068 (4.8 / 4.8) |
| Actual sampled site height (mm) | 987.648 | 902.008 |
| Actual anterior fold radial angle (rad) | .379 | .280 |
| Initial → final penetrating samples (> .10 mm) | 515 → 74 | 408 → 60 |
| Initial → final maximum depth (mm) | 9.015 → 1.937 | 6.256 → 1.073 |
| Initial → final maximum bone-specific depth (mm) | 2.389 → 1.131 | 1.784 → .739 |
| Final broad regional samples | 26,654 | 26,994 |
| New-layer-to-new-layer hit pairs | 0 | 0 |
| New layer vertices outside skin by >3 mm | 0 / 17,416 | 0 / 17,416 |

All six new wall objects per profile are single closed manifolds;
actual unified skin and fat are each single closed manifolds.
The F body skin topology still contains handles from joined
regions; single manifold is not evidence of correct anatomical
axilla or finger separation. Remaining bone and neighboring
muscle penetration samples are explicitly retained in the
receipt. Maximum actual packing shifts of some deep source
rays reach 26–31 mm, showing that generated adjacent anatomy
still differs substantially from the donor. The initial and final
sample counts refer to different geometries, not paired individual
clinical measurements.

The local TA/IO thickness residual is a numerical fit to their
reference, not independent validation. EO thickness is not forced:
the independently determined EO volume is maintained even when
the local measurement remains below the ultrasound reference.
Tissue volumes other than EO are actual generated quantities,
not fitted population volumes.

| External surface | Male | Female |
|---|---:|---:|
| P27 historical tagged waist loop (mm) | 1034.47 | 958.83 |
| P30 actual tagged waist loop (mm) | 995.46 | 883.67 |
| P30 actual unified horizontal waist tape proxy (mm) | 988.56 | 876.40 |
| Independent ANSUR waist reference (mm) | 894.28 | 826.81 |
| P30 regional chest tape / independent target (mm) | 1036.56 / 1015.58 | 1008.79 / 914.90 |

The P30 waist horizontal sections have separate torso and arm
components. Chest unified sections still merge the arms; their
1265.45/1203.22-mm convex-hull perimeter is not a valid chest
tape measurement. The historical P27 loop is an earlier package
(reference P29 also changed the pelvic bone supports), not an
isolated same-site before/after tape experiment. The actual P30
external CPU witness retains visible horizontal bands under the
chest and around the navel, and shoulder/crotch contour problems.
Anatomical tissue improvements do not establish natural rendered
skin; absolute physical-coordinate membrane regularization,
rather than merely smoothing deviations from an uneven radial
reference, remains the next surface task.

**Causal check, not just reference values.** With actual bones and other
body tissues fixed, regenerate only the left abdominal group using
source muscleMass +1 SD. EO actual volume increases 202.710 → 221.707
ml; the two local deep thicknesses increase as specified by their
independent source SD. Recompute the same skin: maximum actual local
support change 16.351 mm, local skin radius change 3.284 mm, remote
upper contour change 0.000 mm. This is a controlled tissue-to-skin
dependency test, not a clinical change forecast. The existing
whole-body anatomical/skin/fat regression and new source test passed
2/2, TypeScript lint and Vite production build passed.
