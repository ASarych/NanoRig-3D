# P24: separate cartilage and fibrocartilage volumes

Neutral geometry generated from solved bony registration, not a clinical
segmentation or a mechanical contact solver. The layer is independently
visible in the scene and supplies the body envelope with actual local
costal, intervertebral, laryngeal and peripheral articular supports.

## Primary references / licensing

* **BodyParts3D, © The Database Center for Life Science licensed under
  CC Attribution 4.0 International**, [license](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html),
  [DOI 10.18908/lsdba.nbdc00837-000](https://doi.org/10.18908/lsdba.nbdc00837-000),
  release 4.0 PART-OF 99%. A single adult male atlas combining MRI and
  anatomical reference illustrations, not a measured cohort. Archive
  SHA256 `1fba9424c85fafa28ccebf939fd4a6b36cce216f51ae5936f790b0419cccee11`,
  element map `3f5f6df1028eb122b30de77c711597b6bb8e5541658e5985859fd228adbf88ea`.
  Exact FMA-to-element labels, bilateral costal 1–7, their actual closest
  atlas rib and sternum points, nine numerical sections, chord, arc and
  volume are recorded in `cartilage-reference.json`. No OBJ or STL mesh
  is stored in the runtime. Source coordinate mapping is explicitly stated.
* Goh & Anderson, 2024, [DOI 10.1093/jbmrpl/ziae153](https://doi.org/10.1093/jbmrpl/ziae153),
  24 older donors aged 47–94, level/sex-specific costal cartilage area
  moments at ribs 3–6 (Table 2). Numeric moments in `src/cartilageFit.ts`;
  use independent AP and SI moments, not cross-sectional area or elastic
  modulus.
* [Park et al., PMID 25387463](https://pubmed.ncbi.nlm.nih.gov/25387463/),
  matched 19 controls: mean rib arc / cartilage length, mm, 4: 288.9/52.9,
  5: 303.2/69.2, 6: 309.4/99.1. [PMID 20735321](https://pubmed.ncbi.nlm.nih.gov/20735321/)
  covers ribs 6–8 of 120 adults; do not substitute a surgical length
  definition into other ribs. The current executable ratio is Park's,
  not a fit across both cohorts.
* Vivekanandan and Usman lower musculoskeletal source,
  [DOI 10.22452/RD/5T6TZ7](https://doi.org/10.22452/RD/5T6TZ7), CC BY 4.0,
  one adult male. Source cartilage femoral head 5.183 ml, distal femur
  12.531, tibia 3.757, patella 2.830, menisci combined 2.097. The two major
  meniscal components yield distinct angular radial profiles and observed
  vertical extents; the tiny fragment is excluded. These are one donor
  checks, not population ranges or true local cartilage thickness.
* Articular thickness evidence: healthy hip MRI [PMID17174117](https://pubmed.ncbi.nlm.nih.gov/17174117/),
  [Framingham normal knee MRI](https://pubmed.ncbi.nlm.nih.gov/20691798/) (686, tibial medial/lateral 1.73/2.09 and
  femoral medial/lateral 1.86/1.77 mm), normal patellofemoral femoral thickness 2.2 mm, [Cohen et al.](https://doi.org/10.1016/S1063-4584(03)00091-8), normal patellofemoral surfaces 14 joints 3.3 ± .6 mm; shoulder
  MRI [PMID28345405](https://pubmed.ncbi.nlm.nih.gov/28345405/) 1.2–1.5 mm;
  elbow healthy MRI .4–1.8 mm and regional cadaver
  [PMID31592501](https://pubmed.ncbi.nlm.nih.gov/31592501/); normal adult
  talus/tibia MRI [DOI 10.1016/j.joca.2013.09.011](https://doi.org/10.1016/j.joca.2013.09.011)
  1.6±.2 / 1.5±.2 mm; distal radius cadaver
  [PMID32860992](https://pubmed.ncbi.nlm.nih.gov/32860992/) .70/.75/.64 mm.
  Reciprocal small-surface thicknesses and site masks are explicit priors.
* Thyroid/cricoid: Jain & Dhall 60 CTs, [DOI 10.1016/S0003-2778(10)80005-X](https://doi.org/10.1016/S0003-2778(10)80005-X);
  [80 cadaver heights](https://doi.org/10.3390/diagnostics16050725),
  [22 cadavers thickness and epiglottis dimensions](https://doi.org/10.12688/f1000research.144481.2),
  [50 cricoids](https://pubmed.ncbi.nlm.nih.gov/23386865/),
  [126 CT cricothyroid membrane](https://pubmed.ncbi.nlm.nih.gov/26861235/),
  [paired US/CT thyrohyoid distance 10.2 mm](https://pubmed.ncbi.nlm.nih.gov/21705729/).
  Only specified morphometric data used; incompatible aggregate averages
  remain separate as measurable residuals and not independently forced.
* Premakumar, Griffin & Szarko (2018), [DOI 10.1186/s13104-018-3123-1](https://doi.org/10.1186/s13104-018-3123-1),
  ten cadavers, CC BY 4.0: 19±3 rings, ring thickness 1.83±.36 mm, height
  4.53±1.62, inter-ring 1.38±.56, lumen width 17.31±2.57, AP 17.27±2.56.
  CT [Kamel et al., PMID19544298](https://pubmed.ncbi.nlm.nih.gov/19544298/)
  sex length 105.1/98.3 mm. Only regular C-shaped rings represented;
  measured chain/ring summaries do not exactly agree so the pitch
  preserves chain length and height:gap ratio. Trajectory and posterior
  membrane opening are shape/registration priors.

## Construction

1. True 1–7 cartilages meet actual rib end rings and generated sternum
   surface sampled at atlas-conditioned attachment fractions. Sections
   have separately conditioned AP/SI half-axes. For ellipse semiaxes a
   (AP), b (SI), q=sqrt(I_AP/I_SI), a=(4 I_SI/(πq))^(1/4), b=q*a.
   Ribs 1,2,7 use numerical atlas section extents with adjacent cohort
   sex ratios. 8–10 attach to previous costal cartilage; floating 11/12
   tips absent. Lower arch shape/section is an explicit prior, not
   a measured level 9/10 length. SI packing constrains free interior
   positions against superior cartilage while preserving bone endpoints;
   the costal length control residual and interior shifts are reported.
2. Twenty-three intervertebral fibrocartilage discs fill independently
   measured registered adjacent endplates, L5/S1 to C2/C3; ring axes
   follow both endplates. The annulus fullness is a small shape prior;
   no separate nucleus pulposus, facets, ligaments or load model yet.
3. Articular patches follow actual cortical triangles; local refinement
   subdivides planar triangles without changing bone geometry. Opposite
   triangle BVH constrains source thickness to its own share of actual
   nearest separation, with .08 mm reserve and boundary taper. Patches
   close as independent solids; disconnected anatomical masks preserved
   rather than treating an entire bone surface as cartilage. Real hip,
   knee, patellofemoral, shoulder, elbow, ankle and wrist surfaces.
4. Menisci use separate source radial crescents in the actual tibial
   frame and measured plateau width/AP. Under/over ray intersections
   limit vertical section on current bone and articular surfaces.
   Source domains and emitted height/clearance remain available; this
   is not validated motion support or a ligament model.
5. Thyroid is a thick open V-shaped plate, cricoid a hollow ring with
   independently measured front/back height, epiglottis an elastic leaf.
   Nineteen hollow posterior-open tracheal rings have source lumen and
   longitudinal dimensions. A larynx is not a solid airway filler.
   Shape/position priors and source mean discrepancy remain explicit.

Independent audit: `tools/anatomy/export_cartilage_witness.mjs` followed
by `tools/anatomy/check_cartilage_contacts.py`. Actual emitted triangle
meshes only, not source atlas or analytic helper points. Sampled parity
and closest triangle distances report penetrations >0.10 mm and named
contacts. This does not prove complete triangle-triangle intersection
freedom; finite probe count and triangulation resolution remain visible.

## Neutral CPU witness and open gaps

`cartilage-p24-witness.json` records the exact source-conditioned neutral
male/female results. The full run included all structures before the
last meniscus and costal refinement; subsequent scoped actual-geometry
runs replaced the changed sectors and preserved the untouched results.

* 105 male / 109 female cartilage solids (20 costal, 23 disc, 22
  laryngeal/tracheal, 4 menisci and 36/40 articular components).
  All sampled solids one connected component, zero nonmanifold/open
  edges, nonzero triangle areas. Full run 51,112 / 54,626 probes;
  additional scoped 15,328 / 17,550 and 11,304 / 13,442 probes. These
  are counts of separate passes, not unique final-body sample counts.
* Initial 4/5 costal overlap 4.53 mm male / 4.09 mm female; actual
  triangular superior-surface packing reduced this to 0.29 mm male,
  no >0.10 mm 4/5 sampled pair female. Remaining female 5/6 candidate
  depth 0.14 mm. Lower-arch named joins intentionally touch but have
  residual candidate penetrations (male maximum 0.40 mm, female
  1.07 mm); these are distinct solids, not validated synchondrosis
  interfaces. Do not call the whole assembly penetration-free.
* Disk-to-endplate candidate distances around 0.05–0.06 mm; no >0.10 mm
  sampled disk or laryngeal penetration. Femoral condylar surface
  coverage corrected from oversized 26.3 ml to about 14.2 ml male
  (single UM reference 12.53 ml, not a population error). A female
  elbow cortical contact candidate 0.21 mm remains.
* Menisci: refining each angular station to seven radial stations with
  actual lower and upper cartilage rays reduced male maximum candidate
  penetration 1.19→0.12 mm, female 1.31→0.39 mm. Realized male medial
  volume 0.93/0.85, lateral 0.54/0.61 ml; source one-donor medial/lateral
  1.062/1.036 ml. Current bone/plateau shape and gap limit the result;
  no thickness or volume was forced through an opposing surface.
* Source-conditioned regional length residuals, target/actual thickness,
  volume, named gaps, local cartilage packing and topology are machine
  readable in the witness. Cartilage 1/2/7 and false arch variability,
  floating rib tips, sternomanubrial/symphysis fibrocartilage, small
  hand/foot joints, laryngeal horns/arytenoids and microstructure remain
  explicitly incomplete; no patient-specific calibration or dynamic
  biomechanical validation is claimed.

P29 small-joint and pelvic cartilage extension: [source and validation details](SMALL_JOINT_CARTILAGE.md).
