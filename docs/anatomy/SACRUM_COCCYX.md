# Sacrum and coccyx (package 19)

The earlier sacrum was a connected solid-envelope placeholder with no
neural apertures. That is replaced by a source-conditioned five-segment
sacral envelope, one central canal, four bilateral neural root passages
with anterior/posterior openings, a dorsal sacral hiatus, and a distinct
four-segment coccygeal construction. No anatomical mesh is imported.

## Measurements and source status

* [FAA-AM-82-9](https://www.faa.gov/data_research/research/med_humanfacs/oamtechreports/1980s/1982/198209),
  Reynolds, Snow and Young, 1982, Appendix A/C, the same group-landmark
  transcription as [PELVIS.md](PELVIS.md). Q177/216 are the anterior and
  posterior superior S1 body margins, q234 is the canal floor, q240/243/246
  dorsal spines S1–3, q255 the caudal termination of the posterior canal roof,
  q294/297/303/306 are the first four anterior fusion lines, q300 the
  anterior inflexion. Q312/249 are the caudion margins, q315 the caudal
  lateral margin, q210/213/252/318 independent lateral alar points.
  The FAA definition explicitly allows that caudion was on a fused
  sacral or coccygeal segment. That is a remaining specimen grouping
  uncertainty, not evidence that every reference had exactly five
  independent sacral bodies.
* [Saluja et al. 2018](https://doi.org/10.7860/JCDR/2018/33991.11661),
  108 adult dry sacra, Table/Fig-6–7: AP/ML superior canal 12.99±3.11 /
  29.33±2.76 mm. Anterior foraminal width/height at S1 and S2 respectively
  12.23/12.97 and 13.13/12.85 mm, posterior ML 7.66/7.30 mm.
  Medial-edge transverse separations anterior 30.10/27.33 and posterior
  37.49/30.47 mm. Reported S1 body height 29.62±2.65 and S2 height
  25.45±2.41 mm; this is an independent group reference and not a reason
  to overwrite the observed FAA fusion points.
* [Robinson et al. 2016](https://doi.org/10.1155/2016/1432074), 30 dry sacra (15 M/15 F), Table 2:
  posterior foraminal height (S1–S4) male 12.52/7.70/6.98/6.79 and
  female 11.92/7.07/6.59/6.06 mm. Prefer these sex means for posterior
  heights; Saluja's pooled first/second posterior heights 10.36/7.05 mm
  provide a contrasting Indian cohort. No sex-conditioned anterior
  heights are obtained here.
* [Virtual autopsy CT source](https://pmc.ncbi.nlm.nih.gov/articles/PMC5735430/)
  (100 evaluable CT): hiatus and narrow canal dimensions vary widely.
  The published threshold table provides lateral lower-range reference,
  not an individual regression. [Dry sacra hiatus source](https://pmc.ncbi.nlm.nih.gov/articles/PMC9632678/)
  reports apex AP male 4.57±1.46/female 4.32±1.62 mm.
  [Independent dry-bone hiatus morphometry](https://pmc.ncbi.nlm.nih.gov/articles/PMC7879354/)
  gives base ML 17.70±2.14 mm, apex ML 6.48±1.46 mm.
  These are separate protocols; hiatus length is anchored to the FAA
  dorsal roof and caudion rather than transplanted from a different person.

## Construction

Define a rigid intrinsic frame from the two observed S1 superior body
points and caudion midpoint. Axes x=ML, s=cranial-to-caudal,
v=posterior, all in mm. Interpolate ventral and dorsal profiles in s from
the named points; interpolate transverse halfwidth from the lateral
landmarks. A fourth-power rounded cross-section is an explicit local
shape prior, because full individual cross sections were not obtained.
Q234 is not a dorsal cortex point: infer the upper roof from its
floor coordinate, canal source AP diameter and a 4 mm cortical
construction thickness. The S1 endplate orientation uses q177/216;
the elevated lateral alae retain q213. No source surface is stretched.

At each of four source fusion/dorsal stations, generate an independent
elliptic anterior-to-posterior passage. Convert medial-edge separation
D and width W to lateral center x=(D+W)/2, not D/2. Its actual anterior
and posterior projected aperture planes are found against the generated
envelope. Lower S3/S4 width and ventral height are transferred from the
ratios of measured posterior heights, with centers conditioned on the
local FAA lateral extent. These are explicit shape priors, not a
multivariate fit. The shared root trunk in that transverse plane connects
to the central lumen. The lower trunk is positioned more ventrally
within the thinner envelope and uses narrower AP radius; no detached
cortical scraps are removed. The neural canal superior section uses
29.33 × 12.99 mm, lower sections taper to a source-constrained AP at the
hiatus. Midcanal cross sections remain construction values. The hiatus
opens dorsally along the measured inferior roof landmark and terminal
margin. The external topology is a single connected sacral bone with
18 openings to one communicating void, Euler characteristic
2-2×(18-1) = -32, when all openings are separate.

A previous union-of-ellipsoids trial gave detached cortical slivers
and extra or missing handles as the grid changed. It is rejected.
The final geometry defines one solid envelope and a non-cyclic
branch graph, samples in its intrinsic orthonormal frame, and rigidly
rotates vertices into the anatomical scene. This is numerical
alignment of an original implicit solid, not mesh morphing.

## Coccyx

[Woon et al. 2013](https://doi.org/10.1007/s00586-012-2595-2),
112 adult CT (50 M/62 F): straight length 39±7/36±7 mm;
curved length 44±8/40±8 mm; four segments in 76%; first-last angle
138/147°, sacrococcygeal joint angle 168/164°, first intercoccygeal
angle 156/157° (M/F). No adjusted correlation of length with stature,
age or BMI in this cohort. The common fusion distribution supports
a separate Co1 and fused Co2–4 neutral construction. The sacrococcygeal
joint and first intercoccygeal joint are not universally separate;
fusion and lateral deflection are variable and not yet user controls.

[Lee et al. 2016](https://doi.org/10.1002/ar.23300), 136 normal adult
3-D CT (60 M/76 F), gross ML 34.3±6.5/30.9±5.8, sagittal thickness
16.3±3.3/14.6±3.4 mm, independently measured straight length
37.9±6.6/34.3±6.6 mm. The thickness is a gross lateral-view dimension,
not a measured local Co1 body AP diameter: match the generated
projected thickness perpendicular to the Co1–tip chord as a
clearly identified comparable proxy. The Indian three-segment dry
cohort [Singh et al. 2022](https://doi.org/10.5958/0974-0848.2022.00110.5),
155 specimens, reports local widths 27.7/17.9/12.0 mm (M),
26.7/15.4/10.4 mm (F). Use their ratios to distribute decreasing
widths and extrapolate a fourth segment; not a fitted four-segment
population. A [3-segment engineering anthropometric abstraction](https://pmc.ncbi.nlm.nih.gov/articles/PMC10262629/)
provides a 14:12:9 mm length sequence; extrapolate a fourth shorter
segment (6) solely as a construction prior. Solve physical segment
lengths so the actual overall straight length equals Woon's
independent target, with initial 1.5 mm separate Co1/Co2 gap. The source
first and total angular turns define axes; divide the remaining turn
between the two distal joints without claiming measured individual
angles. Generate the actual widest Co1 transverse processes, paired
dorsolateral cornua and decreasing distal segments as closed loft
surfaces. The coccygeal whole is registered to the actual caudion
surface and moved rigidly only as needed for positive sacral field
clearance. No forced stature rescaling.

Woon's curved length is the mean of actual anterior and posterior
surface contours, not the centerline. The generated centerline stays
about 40.48/36.93 mm. Measuring the actual anterior/posterior emitted
sagittal ring paths gives 46.275/41.878 mm (M/F); the residuals versus
44/40 mm are 2.275/1.878 mm. The independent Lee straight lengths
37.9/34.3 mm differ from our Woon targets by 1.1/1.7 mm. We do not
force these different protocols to agree by stretching the curve. Standing-vs-supine CT in
[32 volunteers](https://doi.org/10.1038/s41598-021-86312-0) also reports
a change in coccygeal straight length with posture; the current
geometry is a neutral static construction, not a motion model.

Only numerical findings, source attribution and original implementation
are retained in Git. The CT meshes/figures/individual data are not
redistributed, including those with publisher or institution restrictions.

## Validation


A separate whole-assembly screening found no coccygeal sampled
penetration in either neutral profile, but found still-unresolved
sacrum–L5 and bilateral sacroiliac interpenetration. The measured
maximum depths are 7.731/7.384 mm (M/F) at L5 and 6.409/3.745 mm
at the sacroiliac interface. See [ASSEMBLY.md](ASSEMBLY.md).
Neural and coccygeal geometry validation is not a claim of successful
global sacropelvic articulation; these discrepancies are the next
explicit correction target.

Final focused regression: 6 sex × pelvic-breadth profiles; all six
sacra are a connected closed edge-manifold of Euler -32. All 96
named foraminal passages are patent along sampled paths; projected
actual outer-aperture width/height residuals ≤0.786/0.967 mm,
nearest emitted rim vertex ≤1.091 mm (intrinsic extraction step
1.05 mm). Twelve coccygeal solids are individually connected and
closed, Euler 2; actual source width, straight length, first-last
angles and gross thickness are retained within numerical tolerance.
The coccyx clearance field is ≥0.808 mm, not a true Euclidean
cartilage-gap claim. The same pelvic test preserves the 108
independent hemipelvis topology/BIB/IBL witnesses. Local focused
test passed 1/1 (47.7 s) on the final source; full branch CI is the
separate regression gate.

Current package-20 cross-bone articulation and independent global witness: [ARTICULATION.md](ARTICULATION.md). Earlier local measurements and their limitations above remain provenance; global contact status is [ASSEMBLY.md](ASSEMBLY.md).
