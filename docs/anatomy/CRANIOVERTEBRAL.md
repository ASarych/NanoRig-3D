# Upper cervical bones, skull base and physical craniovertebral registration (package 9)

The skeletal model formerly had 22 separate C3–L5 surfaces but left C1/C2
unmodelled. Its head-local bone field also included a single artificial
C1–C5 cylinder, overlapping the true cervical chain. This package
removes that cylinder from the bone field, adds separate C1 (atlas) and
C2 (axis) surfaces, constructs the skull's basal aperture and condyles,
and registers the head to the dens. The previous artistic neck
skin-support field is retained separately from bone for compatibility;
there is no claim of measured neck soft tissue.

## Measured references and grouping

- [Gebauer et al. 2010](https://doi.org/10.1007/s00586-009-1181-8),
  41 adult postmortem atlases (21 male, 20 female), direct/pQCT measurements.
  Outer transverse/AP, lateral mass AP/ML/height and posterior arch
  height at the artery groove use the printed sex-specific means. The
  observed groove-section width is retained as an evidence target;
  exact groove placement and cross-section are not reconstructed.
- [Kelly et al. 2014](https://doi.org/10.1097/BRS.0000000000000516),
  543 Hamann-Todd specimens, 541 complete C1/C2 rings; use directly
  measured, unmagnified sex-specific C1/C2 canal AP and ML and dens AP
  dimensions. The source explicitly found weak/moderate C1–C3 correlation
  (r=.48–.50), so no unsupported proportional formula tying C1 diameter
  to C3 is used. Means are cohort references, not a classifier.
- [Şengül and Kadioğlu 2006](https://www.turkishneurosurgery.org.tr/app/uploads/Articles/pdf_JTN_78.pdf),
  40 dried C1/C2 specimens, Tables I/II: bilateral C1 transverse foramina
  medial/outer edge spans 48.6/59.5 mm, thus centers ±27.025 mm and width
  5.45 mm; C2 transverse process span 54.6 mm, superior lateral facet
  outer distance 21.5 mm, facet AP/ML 17.5/14, inferior facet 11.6/9.5,
  pedicle width 9.5, superior-facet-plane-to-inferior-body 22.1 mm,
  dens height above that plane 14.5 mm, width 11.02 mm, sagittal
  tilt magnitude 9.7°. This is not the height of the entire axis.
- [Ventral C1–C2 primary study](https://pubmed.ncbi.nlm.nih.gov/30649780/):
  anterior arch height 13.89 mm, anterior arch outer cortex to
  ventral dens 6.43 mm; subtract 1.3 mm ADI to obtain a 5.13 mm
  anterior wall proxy. Remaining AP envelope gives posterior wall at
  midline; measurements are not from the same individuals.
- [Thai transverse foramen analysis](https://doi.org/10.31616/asj.2020.0406),
  107 distinct C1/C2 specimens, 53M/54F, measured by caliper.
  Use bilateral AP span average 6.97 mm for C1; C2 AP 5.74 and ML
  6.35 mm. Article CC BY-NC; factual numeric observations only, no
  source tables, meshes, code or images copied. C2 bore placement and
  both axes' vertical orientation are procedural priors, not the true
  oblique vascular anatomy.
- [C2 direct body measurements, 52 dry bones](https://doi.org/10.51168/sjhrafrica.v6i9.2064)
  superior body width 15.79 mm and AP body length 14.93 mm.
  [Singla et al. 2015](https://doi.org/10.7860/JCDR/2015/13118.5931),
  30 dry bones, inferior surface width 17.7±2.22 and AP 15.42±1.78 mm.
  These are kept separate from the adjacent C3 superior endplate,
  rather than scaling C2 to force equal dimensions; C3 mismatch
  retained in axis targets. C2 actual body/arch shape varies between
  studies; upper reference height and inferior-body measurements use
  different landmarks.

| C1 dimension mm | male | female |
|---|---:|---:|
| outer ML/AP | 82.8 / 49.6 | 74.2 / 44.8 |
| central canal ML/AP | 29.0 / 31.8 | 27.4 / 29.8 |
| lateral mass ML/AP/height | 15.2 / 18.3 / 11.8 | 13.9 / 17.6 / 11.3 |
| arch height at posterior groove | 4.6 | 4.1 |
| C2 canal ML/AP | 23.5 / 19.5 | 22.7 / 18.1 |
| C2 dens AP | 11.7 | 10.4 |

Independent group check (not holdout): the Thai C1 ML average 5.57 mm
is close to 5.45 from Şengül spans (difference 0.12). Singla C2 canal
22.37 ML and 18.31 AP compare with Kelly pooled 23.1/18.8 mm
(0.73/0.49 difference). Singla dens ML 9.32 versus Şengül 11.02 mm,
and total source body/odontoid height differ; retained as cross-study
uncertainty rather than claiming a uniquely fitted shape. No
individual-level C1/C2 data or joint-pose regression available.

## Skull-base relationships and surfaces

[Kalbouneh et al. 2021](https://doi.org/10.1127/anthranz/2021/1460),
500 adult CT scans, Table 3: foramen magnum (basion–opisthion/AP and
maximum perpendicular ML) 36.1/30.7 mm male and 35.4/29.3 mm female;
condylar length/width 23.6/12.0 and 21.2/11.6 mm; maximum outer
bicondylar span 52.1 and 47.5 mm. Condylar height 9 mm comes from
[71 dry-skull study](https://pmc.ncbi.nlm.nih.gov/articles/PMC4158634/),
and approximate mean convergent anterior angle 34.35° from
[304 condyle measurements](https://pmc.ncbi.nlm.nih.gov/articles/PMC3175895/).
We calculate the lateral center of each rotated elliptical condyle
from the measured maximum bicondylar span minus the projected
transverse half-extent. The condyle lobes are geometrical articular
surface proxies; their supporting basioccipital bridges and shape
are not measured. Connecting them to the skull cortical envelope
does not make facet surfaces clinically congruent.
The 3D foramen shape's width peaks posteriorly (40% of AP span, shape
prior). It is an explicitly cut opening connecting the outside to
the simplified internal neurocranial cavity. AP endpoints and max
ML diameter of the aperture field are exact source targets. Cortical
vault shell thickness is a 9 mm equivalent prior chosen for stable
preview extraction, not a measured thickness map. Other foramina,
true vault internal anatomy, spatial condylar shapes, and actual
foramen rim surface residual remain uncalibrated.

[Rojas et al. 2007](https://doi.org/10.3174/ajnr.A0660), 200 cervical
MDCT scans, BDI=5.7 mm and anterior ADI=1.3 mm means. Independent
[upper cervical anatomy CT study, 76 cases](https://doi.org/10.1016/j.spinee.2009.12.021)
reported mean lateral AA and OC joint gaps 0.6 mm. Use these as
neutral rest reference relationships, not clinical limits. C2 inferior
plane sits 4.94 mm above C3's superior body plane (same mean cervical
disc reference used in package 5). C1 lateral mass bottom is 0.6 mm
above C2 superior facet reference; its anterior ring is placed so
ADI equals the reference at the dens section through the C1 center.
Basion is placed 5.7 mm above the generated dens tip (vertical
direction assumption), head origin then follows from its actual
basion coordinate. Occipital condyle bottoms are 0.6 mm above the
atlas lateral mass upper reference. These are geometric point/plane
constraints, not verified full-surface joint gaps, relative rotations,
cartilage or clinical biomechanics. The prior C3-to-basion gap of
103–111 mm is replaced by the actual chain; neutral head origin shifts
approximately 51–59 mm downward and ~23 mm forward.

## Body-height input separation

Geometry-derived stature is now lower. Do not use that partially
calibrated body height as if it were observed stature when conditioning
the individual anthropometric formulas. Use a distinct length-conditioned
adult reference from [Ruff et al. 2012](https://doi.org/10.1002/ajpa.22087)
(501 European Holocene skeletal stature reconstructions; RMA equation
reproduced in [Rosenstock et al. Table 3](https://doi.org/10.1007/s12520-019-00850-3)):
height(mm) = 428.5 (M) or 435.6 (F) + 2.72 * FML(mm).
This is a historic group size reference with uncertainty, not a universal
prediction or a clinical stature estimate; not a substitute for actual
stature. Applied to ribs and shoulder size conditioning, while the UI
shows both the old geometry-derived height proxy and this independent
reference. Neutral model/reference are ~1568/1620 mm male and ~1489/1533
mm female. The visible difference (~51/44 mm) is a remaining whole-body
integration error; no silent scaling of spine, skull or legs to erase it.

## Provenance and tests

Published individual-level raw data were not accessible for the above
C1/C2 and skull-base studies. Values are numerical observation facts
only; no copyrighted tables, images, meshes, scripts or source prose
redistributed. This is an adult shape reference with explicit geometry
priors, not medical use. Source code: `src/upperCervical.ts`.

CPU verifies six sex/spinal reference combinations (12 distinct
C1/C2 meshes), exact hard BDI/ADI/AAI/AOI construction, open local
central and transverse canals, finite closed connected manifold meshes
with positive volume and Euler -4 (=3 through openings). Geometric
outer atlas AP/ML, axis width and dens height within 0.17 mm mesh
extraction resolution error (grid .95 mm). Six independent cranial
breadth cases have one connected manifold cranium shell with no
boundary or nonmanifold edges, and point tests confirm the hollow
vault, actual foramen cavity, bilateral condylar lobes and deleted
fake neck bone. The exact internal cranial shell topology is not
validated. Rig still binds C1/C2 to the existing neck bone, not
a separate clinical articulated C1/C2 movement solver.

The later foot pack ([FEET.md](FEET.md)) replaces the arbitrary
ankle-height prior with Auerbach's TCH(FML,TML) plus an independently
measured heel-pad reference and existing tibial cap offset. Neutral
generated/reference stature changes to ~1581/1620 mm M and
~1495/1533 mm F. The remaining 39/38 mm mismatch is still explicit;
the prior skull-base/neck constraints have not been scaled or altered.

Knee package update: correcting the prior physical overlap of femur
and tibia using actual condylar dimensions and projected joint space
changes neutral stature to ~1615/1526 mm M/F. The independent Ruff
reference remains ~1620/1533 mm, a residual ~−5/−7 mm. The correction
follows bone linkage rather than scale normalization; FML extremes
still depart from the reference. See [KNEE_HYOID.md](KNEE_HYOID.md).
