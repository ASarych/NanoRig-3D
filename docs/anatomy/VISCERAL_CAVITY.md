# P35: a continuous occupied abdominopelvic volume

> P37 adds separately registered natural waist/omphalion, source-supported conditional exterior depth and actual connective abdominal fascia. See [NATURAL_WAIST_PROTOCOL.md](NATURAL_WAIST_PROTOCOL.md); original P35 numeric results below remain historical.

The abdominal wall is not attached directly to the spine. A separate closed
abdominopelvic occupancy is generated before the abdominal wall/skin. It
approximates the combined visceral space, **not** separately reconstructed
organs, respiration, or a diagnostic abdominal segmentation.

## Independent source

- [SAROS v2 segmentation annotations (TCIA)](https://doi.org/10.25737/SZ96-ZG60),
  CC BY 4.0; [collection descriptor](https://www.cancerimagingarchive.net/analysis-result/saros/).
  Region label 3 is the abdominal/pelvic cavity. Manual sparse axial labels
  are on every fifth resampled 5 mm slice; unannotated label 255 is not used.
  Source population is heterogeneous clinical supine CT, not a healthy,
  standing or selected slender female reference. Only the annotation archive
  and metadata were accessed; no original CT pixels or case identifiers
  were incorporated. The exact archive and metadata SHA256 hashes,
  fitting parameters, error and rejected coverage counts are in
  [visceral-cavity-reference.json](visceral-cavity-reference.json).
- 283 independent completely bracketed cavities were selected from 600
  abdomen/whole-body entries; 271 incomplete, 43 cropped/empty torso and
  3 axial-range rejects. Patient groups are separated and duplicated
  patients are not used. Female development/test 110/26, male 122/25.
  Fit 17 normalized axial stations; sex-specific conditional half-breadth,
  half-depth and anterior-posterior midpoint relative to actual body
  sections. Candidate linear/relative models are independently selected on
  development groups; test cases are not used for the selection.
- Mean interior station held-out RMSE, F/M: lateral radius 10.46/8.95 mm,
  AP radius 7.78/7.47 mm, AP-center offset normalized by torso half-depth
  .0649/.0547. Cavity volume observed p05/median/p95 F
  4.738/6.975/10.837 L, M 5.813/9.344/14.940 L. Length F
  375/425/481.25 mm, M 400/450/525 mm. Sparse slice integrals are
  approximations.
- The upper cutoff uses actual BP3D v4.0 diaphragm FJ3131 apex relative to
  its co-registered T9/T8 bodies, transferred to current thoracic joints.
  BP3D is CC BY 4.0; archive SHA256
  `1fba9424c85fafa28ccebf939fd4a6b36cce216f51ae5936f790b0419cccee11`,
  element CRC32 `4ad78564` (verify reference archive). The lower cutoff uses
  current FAA ischial tuberosity/pubic arch positions as a geometric pelvic
  floor proxy, not a measured living pelvic-floor soft-tissue surface.

## Generation and dependency

1. Generate actual pelvis, lumbar/thoracic vertebra and rib cortical surfaces,
   cartilage and deep posterior Psoas, Iliacus and Quadratus lumborum geometry.
2. Condition the sampled SAROS cross sections with the current independent
   hip/waist/chest widths and depths, and source trajectory. Use the measured
   relative-size prior outside source support, with explicit out-of-support
   station count. Use the actual bony pelvic floor and diaphragm proxy.
3. Locally constrain the loft to actual obstacle triangle intersections and
   neighboring cortical/muscle vertices; ensure conservative clearance.
   Axial intervals <=5 mm, 64 rays; neighboring numerical smoothing never
   expands through obstacles. A single closed surface is generated.
4. Generate Rectus abdominis belly anterior to the actual cavity and EO,
   IO and TA around its front and sides. Actual posterior/deep muscle bone
   attachments remain unchanged. These are physical independent tissue
   meshes, not cosmetic changes to external skin.
5. The physical cavity participates in support for the independently
   calculated fascia/fat/cutaneous membrane. External girths are still
   feasibility-tested, not blindly forced to requested numbers.

## Actual two-profile numerical verification

For 900/600/900 (strong ANSUR source extrapolation) and 980/780/1020 mm:

- Closed occupancy volumes 4487.47 / 6079.78 ml (unconstrained source
  candidate 5123.18 / 7080.42 ml), lengths 413.64 / 415.54 mm.
- Rectus abdominis achieved volume 178.763 / 210.510 ml per side.
  Measured muscle vertices, pelvic cortical surfaces, ribs, thoracic/lumbar
  vertebrae and actual deep posterior muscle vertices: zero inside the
  cavity deeper than 1 mm in both profiles. This is finite mesh-vertex
  validation; it is not organ segmentation or collision-complete proof.
- The narrow waist example is below p05 SAROS observed cavity volume;
  report it as extrapolation, do not interpret it as a normal or precise
  individual visceral measurement. Source/model errors and categorical
  uncertainty remain.

Reproduce the source fit with `tools/anatomy/fit_visceral_cavity.py`; the
actual generated occupancy and wall/skin geometry are available through
`buildBodySoftTissue`, `buildBodyEnvelope` and
`tools/anatomy/export_soft_tissue_preview.mjs --viscera-witness`.
