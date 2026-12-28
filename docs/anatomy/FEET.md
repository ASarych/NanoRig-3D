# Adult foot skeleton and femur/tibia-to-ankle dependency

The standing foot preview has 26 separate named bones per side: seven
tarsals, five metatarsals, five proximal, four middle and five distal
phalanges. Each is generated independently from measurement targets,
not an imported atlas mesh. The existing foot bone hierarchy binds all
26 surfaces per side; it does not implement toe-specific motion, subtalar
kinematics, cartilage or ligaments. Hallucial sesamoids and accessory or
fused variants remain unimplemented.

## Ground–ankle height is an anatomical dependency

[Auerbach 2011](https://doi.org/10.1002/ajpa.21469) developed estimation
methods from 2,717 Indigenous North and South American skeletons, with
subsets having the relevant observed measurements. The gender-specific
forward regressions for articulated talocalcaneal skeletal height (TCH)
from femur maximum length FML and tibia maximum length TML were also
reprinted explicitly in [Axelsson 2025, section 8.2.4](https://orca.cardiff.ac.uk/id/eprint/176092/1/2025axelssonaphd.pdf#page=141):

    TCH_M = 0.100*FML - 0.018*TML + 28.775 mm    SEE 3.35 mm
    TCH_F = 0.074*FML - 0.004*TML + 27.745 mm    SEE 3.26 mm

These are forward predictions from physical bone measurements, not
inversions of stature regressions. The heights are historic population
references, not universal measurements of an individual. Existing
Goldman TML/FML morphs drive this relationship.

[Prichasuk et al. 1994](https://pubmed.ncbi.nlm.nih.gov/8131335/) measured
loaded/unloaded heel pads in 400 normal subjects. The loaded neutral
reference uses mean unloaded thickness * mean compressibility index
(18.70 * .53 = 9.911 mm), not an individually observed plantar pad.
The new bony top is heelPad+TCH. The ankle center proxy additionally
includes the pre-existing tibial distal cap offset plus 1 mm
construction clearance. This replaces an arbitrary fixed 78 mm
ankle center height; the real tibial plafond/malleolae are not solved.

After this physical ankle correction the male neutral generated
stature/reference is ~1581/1620 mm; female ~1495/1533 mm. The remaining
difference is ~39/38 mm (and depends on morph choice); no physical
bone length is stretched to hide it.

## External anthropometric dimensions and bone sizes

External foot length, width, heel width, ball length and bimalleolar
breadth are independently predicted from the ANSUR II 6,068-record
sex-specific regressions in [HANDS.md](HANDS.md). The [ANSUR II
measurement handbook](https://mreed.umtri.umich.edu/Anthro/Hotzman_2011_ANSURIII_Measurements_a548497.pdf#page=94)
defines ball length from posterior heel to first MTP protrusion.
It is an external landmark, not a bony surface; use its AP projection
as the first distal MT reference and retain soft-toe residual.

Direct group measurements in the skeletal literature belong to
different cohorts. Apply a transparent cross-cohort size-conditioning
prior: length ratios from sex-specific ANSUR predicted foot length /
ANSUR mean, width ratios from predicted external breadth / mean,
height ratios from predicted TCH / sex-specific Auerbach group
reference (65.78, 59.60 mm, respectively). These ratios are not
claims of individual-level osteometric regression. The shape engine
generates each surface directly from its own targets.

## Metatarsals: interbone length equations and direct section dimensions

[Jeong et al. 2010, Tables 1–6](https://doi.org/10.11637/aba.2010.23.3.141)
([full primary paper](https://journal.kci.go.kr/aba/archive/articlePdf?artiId=ART001483610))
measured 54 feet from 27 dry/dissected cadavers (15M,12F); fewer bones
where damaged. The translated abstract has a typo in the female foot
count; the Korean methods confirm 30M/24F feet, not 224F. The data
distinguish whole lengths from articular-surface lengths and provide
sex-specific transverse and dorsoplantar cross-sections at base
(including separate base articular facet), midshaft, and head. All five
MTs use their own numeric lengths and sections, including MT1's large
shaft and MT5's wide basal protrusion.

Use a single independently conditioned MT3 whole length, with reference
from Case & Ross (below). Then Jeong's equations give:

    MT2 = 6.050 + 0.976*MT3
    MT4 = 4.617 + 0.917*MT3
    MT1 = 7.780 + 0.770*(MT2_articular)
    MT5 = 7.972 + 0.901*MT4
    MT2_articular = MT2 - (72.65-69.78 M / 67.46-64.72 F)

Note the conflict in Table 6's MT4 intercept (4.617) vs paper text
(4.167). Using the detailed table is consistent with the source group
means and the independent group check. R² reported by source for
MT1,2,4,5 respectively .725,.835,.916,.684; those are source fits,
not held-out subject errors.

Independent [Case & Ross 2007](https://doi.org/10.1111/j.1556-4029.2006.00365.x),
Table 3, 136M/123F Terry Collection dry skeletons:
condition on their measured group mean MT3 (71.48/66.85 mm),
predict other four lengths using the Korean equations. Mean-level
RMSE 0.813/0.371 mm M/F; comparison is **two group means, not
259 subject holdouts**. Native shape uses exact formula relations and
separate whole vs articular targets. No fifth-MT styloid-excluded
radiographic distance is substituted for total dry length.

The 332 standing feet (83M/83F subjects) of
[Barrôco et al.](https://pubmed.ncbi.nlm.nih.gov/27027034/) provide the
five relative head projections and bony forefoot width, not individual
MT whole lengths. Subtract the first projection from each source mean
(125.4,127.8,123.4,114.2,99.5 M; 115.1,117.3,113.5,105.3,91.7 F)
and project into the preview foot axis. The Chopart baseline in the
source is oblique; this conversion is a pose approximation. Bony
transverse extent = 87.1/80.8 mm group reference conditioned by width;
adjacent heads placed using their actual distinct width targets.
[Simonsen et al. 2009](https://doi.org/10.1016/j.fas.2008.04.004)
measured transverse forefoot arch in 134 people under load (mean
3.91 mm, range -1..10); use a parabolic height profile scaled by width,
without claiming the exact individual articular center coordinates.
Standing pitch reference: first MT 20.96° from a
[137 normal lateral radiograph study](https://www.acfas.org/getattachment/4b12077b-5d90-4543-9dd6-6859ae4e57ab/POST2018_SCI-503.pdf?lang=en-US),
fifth MT 9.2° and calcaneal pitch 23.1° from [Broos et al. 2021, WBCT](https://doi.org/10.1016/j.ejrad.2021.109674).
Intermediate ray slopes interpolate between those values, explicitly
a relative pose prior. With fixed bone length, transverse base/head
displacement and pitch, solve longitudinal displacement by Pythagoras.
No forced stretching of any MT to fit an external foot length.

## Tarsals and phalanges: independently observed measurements

- [Mizoguchi 2004](https://www.kahaku.go.jp/albums/abm.php?d=1397&f=abm00002653.pdf&n=BNSM_D300402.pdf)
  reanalyzed direct right-foot measurements of 29M/20F Japanese
  dry skeletons by Hirai & Tabata (1928). The actual caliper means
  for calcaneus, talus, navicular and cuboid supply each distinct
  length, width, height, tuber dimensions, talar trochlea/neck/head,
  calcaneal cuboid facet, measured navicular proximal bowl depth,
  and cuboid medial vs lateral length. Historical cohort, not a
  universal modern normative sample. The calcaneal section height
  is restricted by independently predicted TCH and talus height;
  an explicit loss, not an exact patient-specific surface match.
- [Claaßen et al. **2021 erratum**](https://doi.org/10.4081/or.2021.9156)
  corrected the source tables for 100 adult foot CTs (72M/28F).
  Use corrected central length/width/height and proximal/distal
  articular width/height for each of the three cuneiforms. Do not
  reuse incorrect original 2019 abstract or table.
- [103 dry cuboid measurements, 2024](https://pubmed.ncbi.nlm.nih.gov/38313952/)
  give mean overall breadth 25.43 and height 23.03 mm. The article's
  calcaneal articular facet diameter is a distinct metric, so use
  the overall breadth, not a smaller facet width for the whole bone.
- Case & Ross Table 3 provides direct maximum PP1–5 / DP1 lengths,
  use sex-specific source group means. For MP2–4 and DP2–4 use
  Mizoguchi's direct measurements. Historical fifth-toe distal
  phalangeal means are unusually low (possible fused phenotypes);
  instead choose a *separate* MP5/DP5 variant using the
  [60-adult 2017 radiographic cohort](https://www.jcdr.net/ReadXMLFile.aspx?id=10589),
  which measures projected articular-center lengths. These two
  are explicitly less reliable shape-axis proxies, not direct
  caliper extremes. Do not use those radiographic measurements
  as direct lengths for all toes.
- [Morales-Orcajo et al. 2015](https://enriquemoralesorcajo.com/wp-content/uploads/Morales-Orcajo-et-al.-2015-Influence-of-first-proximal-phalanx-geometry-on-hallux-valgus-deformity-a-finite-element-analysis2.pdf),
  43 cadaver feet, selected representative PPH specimens (Table 1):
  sex-specific middle representative base width/height used as
  shape priors; not population means. [Munuera et al. 2007](https://departamento.us.es/depodologia/images/documentos/produccion-cientifica/Size_of_first_metatarso-digital_segment_in_hallux_limitus.pdf),
  47 control adults, 94 feet: measured PP1 midshaft width and length
  ratio, source mean hallux abductus angle 9.76°. The remaining
  phalangeal section widths/heights are uncalibrated adjacency
  priors tied to corresponding measured MT head sizes. No imported
  template or clinical contact model.

CC0 [Dryad 100-foot osteometry workbook](https://doi.org/10.5061/dryad.9s4mw6mxp),
latest corrected version 6, metadata verified, but public file links
returned HTTP 403 and API file endpoint 401. No raw values made up.
OpenSkeleton full source mirror is ~3.61 GB and its direct API was
blocked, and VSD foot surface models are CC BY-NC-SA. Avoided copying
large or NC-licensed datasets into the project. Only numerical
measurement facts from the primary papers are used here, with links;
article prose, tables/figures, source model geometry and meshes are
not redistributed, and no later clinical/stature claim is warranted.

## Anatomical construction/registration

- Forefoot projections are estimated from measured external foot
  references plus group head relationships. Independently generated
  3D MT head and base points obey physical bone length and sagittal
  pitch. Toe chains use individual lengths plus .65 mm construction
  gap. The tip residual relative to the external ANSUR foot length
  is retained for the soft tissue preview, not added to bone lengths.
- Cuneiforms back-project from the respective MT base, using their
  separate central lengths and cross-sections. Fit navicular face
  yaw to the three proximal centers, rotate both faces together to
  preserve local thickness, move posteriorly for a .5 mm minimum
  face-center clearance. Talar head follows the navicular posterior
  face without altering talus length; ankle projection derives from
  talar trochlea. Calcaneus distal lateral position follows cuboid;
  solve posterior heel allowance from lateral column closure, capped
  at 4–20 mm (unvalidated external-to-bone placement prior).
- Talus and calcaneus formed by named sectional rings (body,
  neck/head/tuber/facet). Calcaneal inferior line construction uses
  observed pitch angle; talus top/heel pad independently constrained
  by TCH. A local cup uses navicular concavity depth. Each cuneiform
  body and its two facetal sections have separate measured sizes;
  cuboid is an oblique wedge rather than a scaled ellipsoid.
- Adjacent MT/cuneiform column contours can interpenetrate when
  combining cohorts' raw section figures. Shared weighted separating
  planes clip only necessary portions; metatarsal base facets are
  explicitly separate from largest basal section. Tarsal distal
  surfaces are shaped in the longitudinal axis to satisfy their
  metatarsal base reference plane, preserving sectional width/height
  better than shrinking the entire ring. Cuboid's separate medial/
  lateral AP length inputs can therefore have a residual after
  trimming: precise surface shape/facet geometry remains open.
- Skin has separate foot-width/heel/ball/ankle envelope and each toe,
  registered to actual bones plus uncalibrated tissue shape padding.
  Not a validated biomechanical or soft-tissue simulation.

## Reproducible QA and residuals

CPU sweep of 18 sex/FML/pelvic-width configurations and both sides:
936 named individual bone meshes, all finite, positive signed volume,
closed Euler 2, no degenerates, consistent bilateral rest placement.
All physical MT/phalangeal axial lengths and nonbasal measured ring
dimensions match within .001 mm; tarsal projected axes also match
their respective AP targets except the cuboid's oblique packing.
Talar top minus actual calcaneal minimum equals the independent
TCH formula, heel minimum equals loaded pad. All surfaces lie above
ground (minimum ~4.40 mm across all bones).

The geometrical closure proxies (not measured cartilage gaps):
calcaneus-to-cuboid 0.50 mm, talus-to-navicular 0.50 mm, maximum
navicular-to-cuneiform face-center separation 2.389 mm. External
toe length minus longest bony toe reference ≤7.193 mm retained
for skin. Calcaneal body vertical section deficit ≤4.673 mm.
Worst whole MT basal-section width loss from packing 16.75%;
tarsal transverse section loss 12.32%; cuboid AP length after
oblique packing can be 17.22% shorter than measured medial length
target. These are explicit open quantitative deficits, not a
claim of exact articular anatomy.

Independent witness:

    node tools/anatomy/export_foot_witness.mjs | python tools/anatomy/check_foot_contacts.py

Six sex/FML corners, 26 closed meshes per case; 16,672 vertices each
(100,032 total). A NumPy ray/triangle odd-even point-in-solid
test found zero vertices of one bone inside another in all six
cases. This is a sampled vertex penetration test, **NOT** a complete
triangle intersection proof, not a patient-specific contact/collision
model and not evidence of clinically accurate joint clearance.
The all-pairs test evaluates geometry independent of the solver and
the mesh integrity assertions; it does not hide residual measurement
losses from packing.

The upper talar sphere cap and distal ankle assembly were subsequently
replaced by source-conditioned geometry in [ANKLE.md](ANKLE.md).

P29 small-joint and pelvic cartilage extension: [source and validation details](SMALL_JOINT_CARTILAGE.md).
