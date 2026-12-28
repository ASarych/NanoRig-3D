# Actual orbital cavity and nasal aperture (package 21)

The earlier cranial generator had measured orbital spans but the skull
surface itself still used solid orbital backing and a solid maxillary
ellipsoid. In a bone-only render that is an anatomical defect, not a
lighting issue. This package fits real hollow spaces in the generated
bone and retains a distinct soft-tissue support field.

## Evidence and measurement protocols

- [Shin et al. 2017](https://doi.org/10.5115/acb.2017.50.1.41),
  CT, 141 Korean adults (70 M / 71 F). AP distance from corneal apex
  to medial/lateral/superior/inferior rim: M 5.8/18.0/5.3/11.6 mm;
  F 5.8/17.9/6.3/12.4 mm. Non-coplanar cardinal rim points are used
  directly in the construction rather than keeping a planar ring.
- [Ji et al. 2010](https://pmc.ncbi.nlm.nih.gov/articles/PMC3035858/),
  64 Chinese adults, 3D CT. M/F orbital volume 26.02/23.32 mL,
  aperture area 1180/1110 mm², width 40.02/38.00 mm, height
  33.35/33.22 mm, perimeter 126.5/122.0 mm. The source **area ratio**
  selects a rounded superellipse exponent, not a guessed circle.
  Howells EKB/DKB and OBH set the actual vertical and transverse
  projections. The Chinese area and volume are conditional group
  references scaled by emitted aperture area, not same-person fits.
- [East-European CT cohort 2015](https://doi.org/10.1155/2015/101438),
  50 European patients (26 M / 24 F), 100 bilateral orbital scans.
  Optic canal to ALC, FZS, supraorbital notch and ZMS:
  M 40.40/46.15/46.49/45.24 mm; F 38.39/43.58/43.29/42.80.
  These locations are approximated by the cardinal rim points,
  so the fitted residual includes landmark/protocol mismatch.
- [Sthapak et al. 2023](https://doi.org/10.1186/s41984-023-00220-1),
  CT, 200 patients, 110 M / 90 F, age 1–80 (not adult-only).
  Orbital canal width 3.17/2.97, cranial width 4.34/3.99,
  length 9.81/9.38 and canal medial-wall midpoint distance to
  midsagittal plane 10.91/9.70 mm. These are width measurements,
  not sectional radii. A circular canal is an explicit prior.
  [CT anatomical measurement](https://pubmed.ncbi.nlm.nih.gov/12768704/)
  supplies axial angle 34.34 degrees; [aperture localization study](https://www.acarindex.com/en/mn-oftalmoloji/canalis-opticus-acikliklarinin-lokalizasyon-ozellikleri-341237)
  gives mean vertical inclination near 15 degrees. Independent sample,
  no population covariance estimated.
- [Moreddu et al. 2013](https://pubmed.ncbi.nlm.nih.gov/23625070/),
  170 adult CTs (91 M/79 F), piriform aperture length 36.35/32.54
  and width 25.32/24.00 mm. Use Howells NLB as actual transverse
  target; the two-source width difference remains explicit.
  [Hwang et al.](https://pubmed.ncbi.nlm.nih.gov/16163855/) Korean
  dry skulls, upper/lower widths 16.8/25.7 M, 17.0/25.4 F.
  The relative widths select a pear-shaped aperture; the chosen
  section heights are an approximation of the source protocol.
- [Kumar et al. 2023](https://doi.org/10.1007/s12024-023-00577-7),
  113 adult dry skulls (77 M/36 F), palatal length 38.84/37.22
  and internal width 31.36/29.78 mm. Distinct from Howells
  **MAB** (external alveolar breadth at the second molars).
  MAB uses the same open Howells source and group-held-out
  protocol as [CALIBRATION.md](CALIBRATION.md).

Only compact numerical facts and derived coefficients are used here;
no CT data, original mesh, figure or source article is redistributed.
The article-level publication permissions do not authorize use of
individual patient scans.

## Construction

The cavity is a rounded tapered cross-section in a sheared coordinate
frame with nonlinear rim depth. Let the actual depth coordinate be
`t=(Z_rim(x,y)-z)/D`. The center shifts toward the optic apex, and
the cross-sectional radius multiplier is
`q+(1-q)*(1-t)^p`, where q corresponds to the orbital canal width.
The open rim is at t=0; p is solved from the volume constraint by
integrating the squared radius multiplier. The shear has determinant
one, so the analytic volume is aperture area × D ×
`[q²+2q(1-q)/(p+1)+(1-q)²/(2p+1)]`.
The independent source orbital optic canal length and width create
a bony passage at the apex. Orbital wall thickness and corridor
connection to the old cranial vault remain geometric prior fields,
not micro-CT cortical thickness measurements.

The pear-width function is proportional to
`sqrt(4t(1-t))*exp(-kt)`, with k fitted to the upper/lower ratio.
Its maximum sets Howells NLB; the lower aperture endpoint follows
nasion–nasospinale distance and the upper end follows the CT
aperture length with an explicit sagittal placement prior. The
posterior nasal passage and recessed septum remain approximate.
The alveolar arch is conditioned by MAB, prosthion and independent
palatal measurements. No dentition or individual maxillary sinus
is claimed, and the old skin field is not replaced by a hollow bone.

## Mandibular condyle, fossa and real coronoid clearance

[800-person CBCT study](https://pmc.ncbi.nlm.nih.gov/articles/PMC8589592/),
395 M/405 F, right/left AP widths 9.02/8.74 M and 9.01/8.69 F;
ML widths 17.40/16.95 M and 17.14/16.93 F. The symmetric generator
uses bilateral means, with independent measured ML and AP radii,
rather than the previous spherical terminal sweep. The vertical
radius is the old condylion-to-pivot approximation; no independent
condyle height is claimed. Coronion is placed on the terminal
surface, not the center of an oversized sphere.

[Ikeda and Kawamura 2009](https://pubmed.ncbi.nlm.nih.gov/19361736/),
24 optimal joints of 22 MRI-disc-verified symptom-free subjects,
mean age 18: sagittal anterior/superior/posterior joint spaces
1.3/2.5/2.1 mm. [Coronal cohort reference](https://pmc.ncbi.nlm.nih.gov/articles/PMC5312052/)
lateral/central/medial spacing 1.8/2.6/2.3 M and 1.8/2.7/2.4 F.
These constrain the actual fossa cavity; the source covers younger
subjects and is not an individual adult TMJ fit.

The old solid sphenoid also penetrated the coronoid/anterior ramus
and, at broad cranial extremes, the posterior ramus. Construct the
infratemporal corridor from the swept intrinsic mandibular ramus
between the neutral and maximum existing hinge positions (five
sampled angles), with a 1.5 mm geometric margin. This derives from
the same neutral jaw landmarks irrespective of the visible pose:
the cranium does not change when jawOpen changes. It is not a
measured dynamic kinematic model. A localized lower posterior
maxillary surface follows the neutral mandibular body with a 1.2 mm
construction clearance, preserving the anterior prosthion and
independently fitted dimensions. The posterior alveolar floor has
a 2.2 mm geometric rise; its exact occlusal curvature and dentition
are not modeled. In the widest female extreme this local correction
moves the nearest emitted vertex to the nominal MAB landmark by
2.273 mm; the target is retained and the residual is explicit.
A separate suture measurement ZMB is estimated but **not claimed**
as a generated suture landmark in the fused cranial field.

## Fit evidence and actual emitted geometry

Howells MAB/ZMB input data and source hashes are the same as the
published cranial calibration. The new [source-fit receipt](maxillary-fit.json)
selects linear models from the 30-group held-out CV only (2,524
training subjects); the 524 external individuals remain untouched.

| target | group-held-out RMSE | external RMSE | sex-mean baseline group/external |
|---|---:|---:|---:|
| MAB | 3.366 mm | 3.754 mm | 3.594 / 4.142 mm |
| ZMB | 4.870 mm | 5.299 mm | 5.043 / 5.685 mm |

The production scene and CPU witness now build the cranium and
mandible **as two independent bone objects** from a dedicated 2 mm
bone-only field grid. Skin keeps its separate support/tissue field
and original skin extraction resolution. The compatibility packed
head buffer concatenates solids; it does not union them.

The [actual geometry receipt](cranial-cavities-witness.json)
covers 6 independent cranial profiles (male/female, combined
breadth/vault/length -1/0/+1), with both skull and mandible as
single connected, watertight, manifold surfaces (12 actual meshes).
All 11,160 sampled globe-surface points have positive skull field,
minimum field clearance 3.223 mm (not Euclidean gap).
All 126 sampled optic canal centerline points have field clearance
at least 1.2 mm; the small Boolean throat extension avoids
tangent-only voxel seams. The nominal canal center-to-center length
and widths remain sourced. All actual cranium/mandible vertices are
screened against the opposite analytic field; **zero below -0.15 mm**
in every case. This is an analytic field screen, not proof of exact
triangle intersections; the whole-body actual-triangle audit is
independent.

- Actual orbital rim nearest vertex residual ≤0.982 mm over all six
  profiles, neutral ≤0.753 mm. Field rim cardinal constraints exact.
- Neutral solved projected orbital areas 1157.01/1091.90 mm²,
  volume estimates 25.513/22.940 mL, depth 41.864/39.326 mm (M/F).
  The volume is a geometric integral of the modeled cavity, not a
  separately segmented patient CT volume. Cross-cohort rim-to-apex
  distances remain in the receipt with their source differences.
- Nasal widths 26.821/25.678 mm neutral, NLB target residual
  ≤0.002 mm across all six (analytic aperture-section measurement);
  actual anterior aperture-field centerline is open. Neutral CT
  aperture length 36.35/32.54 mm.
- Actual condylar cardinal surface nearest vertex ≤1.118 mm;
  actual coronion nearest vertex ≤0.637 mm and prosthion ≤1.392 mm.
- Actual neutral superior condyle-to-fossa nearest-vertex distances
  2.492/2.434 mm, posterior 2.349/2.201, anterior 1.295/1.404.
  These are candidate nearest vertex distances, not the identical
  source sagittal CBCT distance protocol.

Remaining: full individual facial bones/sutures, teeth/dental
occlusion, maxillary and ethmoid sinuses/turbinates, infraorbital
foramina, actual matched cranial/mandibular CT and translating
TMJ biomechanics. This package is a physically open craniofacial
reconstruction, not a complete clinical skull.

The independent breadth-only regression additionally exposed two
14-vertex unsupported medial fragments in the narrow male skull.
The central frontonasal support is now connected to the frontal
bone with its transverse extent bounded by DKB before the actual
voids are cut. The same strict connected-surface assertions pass
on all six independent breadth profiles; no fragment deletion was
used. The posed jaw volume grid follows its real extrema, and
both maximum-open jaw meshes pass manifold topology.
