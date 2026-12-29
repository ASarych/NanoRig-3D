# P51: anatomically coupled posterior trunk (candidate)

The visible back of P49 has abrupt shoulder/scapular and lumbar
relief and posterior pelvic transition. It is not a texture problem.
The old four generic outlines (erector spinae, multifidus, rhomboid,
levator) do not represent their actual fascial compartments, and
the superficial latissimus was generated without these physical
deep layers. Replace those dependencies rather than smoothing a
finished skin mesh or increasing global fat.

## Numerical source and independent layer measurements

BodyParts3D v3, Database Center for Life Science, CC BY 4.0,
[primary archive](https://dbarchive.biosciencedbc.jp/data/bodyparts3d/20110915/README_e.html).
One donor numerical shape, not population. Source only selected
byte-range atomic parts: multifidus FMA22879; iliocostalis lumborum
FMA22741, iliocostalis thoracis FMA22743, longissimus thoracis
FMA22753, spinalis thoracis FMA22780; rhomboid major FMA13382,
minor FMA13384; levator scapulae FMA32541. Actual corresponding
source sacrum/spine C1-L5, left ribs, scapula, clavicle supply
posterior cortical support. Source archive central-directory
SHA-256 and every selected member CRC/SHA are retained in
`back-muscle-cortical-sections.json`. No OBJ/atlas mesh in runtime.
Reproducible selected-range acquisition, source section measurement
and compact runtime compilation in tools/anatomy.

Measured source contours at 193 half-plane radial rays and 99
anatomical planes around actual source spinal body centers,
including two sacral anchor sections, all vertebral body centers
and the atlas proxy. All occupied radial intervals, source areas,
actual nearest same-source cortical ID and radial support retained.
Mean source section area reconstruction errors: multifidus .54%,
iliocostalis lumborum 1.33%, iliocostalis thoracis 1.28%,
longissimus thoracis .49%, spinalis thoracis 4.68%, rhomboid
major 5.64%, minor 6.10%, levator 2.28%. Tiny invalid terminal
rows (>15% area discrepancy or <2 active rays) excluded; area-weighted
omission below .12% for each source part. The longissimus has
12.63% summed secondary radial occupied area, iliocostalis
lumborum 4.80%, multifidus 1.64%; retain their full multi-interval
geometry instead of filling the gap or retaining only the dominant
star. The other groups' secondary omissions <=.67% integrated
angular occupancy are explicit in the runtime source records.

Independent primary layer evidence:
* [Larivière et al. 2021, DOI 10.1111/joa.13330](https://doi.org/10.1111/joa.13330),
  30 healthy controls, 15 per sex, age 18–65, BMI<=30.
  Parasagittal L4/L5 STT at rest prone: male 5.0±1.9 mm,
  female 7.4±3.3 mm; female control body fat 32.8±6.3%.
  It is a local US path, not a whole-back fat distribution law.
* [Comparison of Skinfold Thickness..., 2022](https://doi.org/10.3390/ijerph192316230),
  58 normoweight female 19–24 yr, BMI 21.3±1.8; standing
  subscapular US 7.6±1.9 mm (site 2 cm below inferior scapular
  angle, 45° orientation), not caliper double fold.
* [Pirri et al. 2023](https://pmc.ncbi.nlm.nih.gov/articles/PMC10137552/),
  46 healthy control subjects; L3 transverse TLF thickness
  1.65±.45 mm, longitudinal 1.90±.8 mm. These are distinct
  from SAT and cutis, not a skin material modulus.
* [Creze et al. 2018](https://pubmed.ncbi.nlm.nih.gov/30171298/),
  fresh 10-cadaver dissection of fascia/aponeurosis and
  sliding compartments. [Schuenke et al. 2012](https://pubmed.ncbi.nlm.nih.gov/22582887/),
  posterior retinacular layer around actual paraspinal muscles,
  lateral raphe extending iliac crest to the twelfth rib.
  These are anatomical relationships, not a fitted fascia stiffness.

The local STT/ultrasound path is conservatively treated as a
combined path with independently modeled cutis subtracted before
SAT. Do not mix caliper values or prone and standing measurements
as identical clinical protocols. Register at actual current
L4/L5 facet-region proxy and inferior scapular landmark, smoothly
limited to neighboring physical sites. Variation uses existing
regional composition residual in source SD units, not a claimed
BMI regression. The rest of the posterior thickness priors are
unchanged; these local measurements are not a blanket inflation.

## Generated geometry

Measured source vertebral/sacral centers register to the actual
current generated spine and sacrum, with independently measured
local cortex and thoracic widths. Each source radial interval
retains its source named cortical reference where it exists
in the current physical section. Pack actual tissue layers in
observed source radial order and preserve positive source
interlayer gaps with numerical hard cortex clearance. The
current actual cortex and previously built shoulder/QL structures
bound feasible thickness. Independent population Riem targets
apply to each named group; constituent allocation follows the
measured source volume fractions. Coupled thickness iteration
solves actual group volumes instead of scaling a final mesh.
Important donor-volume/protocol mismatch remains visible,
especially source multifidus 35.91 ml versus the much larger
independent population group target. Do not call this individual
anatomical ground truth.

Multi-interval muscle domains are generated using a physical
polar-coordinate occupancy mesh with a common tetrahedral
boundary extraction, not imported atlas geometry. The other
thin contiguous parts retain exact source radial sheets with
explicit omitted tiny secondary branches. Named broad muscle
groups preserve independently generated bone attachments and
do not fabricate isolated rod tendons for broad source entheses.

Independent posterior lumbar fascia follows actual generated
paraspinal surface and spinous/sacral attachments; neutral
membrane relaxation is a numerical tension proxy over hard
actual tissue, with measured L3 transverse normal thickness
and explicitly uncalibrated extension over the lumbar region.
The fascia is a separate physical solid, not falsely called
muscle or adipose. It participates in later latissimus geometry
and computed skin. Superficial latissimus uses actual cortex
intervals and actual deeper muscle/fascial supports rather than
convexifying a concave muscle into a filled barrier.
Trapezius follows the newly generated actual underlying back.
Upper cervical cortex belongs to the back/head physical
registration, and superior posterior muscle and bone points
participate in independently solved head neck skin. No old
head trapezius proxy is simultaneously emitted.

Actual local verification and integrated external preview
results are recorded below; candidate source alone is not a pass.

## Actual unilateral candidate, before final contact refinements

The actual generated female 90/60/90-input left posterior witness
was exported in 3m26s (no full-body or regression run). Volumes,
in ml, target → generated: multifidus 161.681 → 163.233;
erector spinae 371.979 → 381.720; rhomboid 50.259 → 50.237;
levator scapulae 29.070 → 29.090; latissimus 253.814 → 253.814;
trapezius 150.218 → 150.218. The first lumbar fascia was 51.189 ml.
The small achieved group deviations do not establish in-vivo shape
accuracy. Large donor/patient volume differences, and mesh
registration shifts up to 70.60 mm for the erector group, are
explicit reasons to retain uncertainty.

Independent sparse triangle parity + actual nearest-triangle
depth: 90/13,173 posterior-layer/bone samples >.1 mm (worst
3.94 mm, T12 disc/fascia); 52/3,034 muscle/muscle (worst
5.51 mm, teres minor/latissimus); 7/320 fascia/muscle (worst
1.78 mm). Actual multilayer meshes contain separate anatomical
subdomains and some small disconnected sampled islands; this is
not a proof of anatomically correct fascicle count. Multifidus
65 components, 30 with >=100 vertices, no non-two-incident edges.
Erector 83 components, 32 >=100 vertices, two 4-incidence edges;
levator one 4-incidence edge. The three latter edges are
diagonal-only chart contacts. Before the integrated preview,
split disjoint chart vertex fans (same physical triangle
coordinates), added sacropelvic and cuff support to latissimus,
included actual T12–L5 disc support for fascia, and restricted
lateral raphe registration to actual multifidus/erector rather
than quadratus. The above **candidate** collision numbers are
not falsely relabeled as verification of those later changes.

Exact plane intersections are now shared by rays at the same
physical section; cortical geometry/ray math is unchanged.
Independent witness programs `check_back_witness.py` and
`check_back_surface.py` respectively sample contact/topology
and physically matched actual external sections. Full integrated
skin preview and actual terminal receipt are pending at this
source checkpoint, not passed by the local candidate results.

## Integrated actual receipt (source checkpoint 745a93d)

One female direct 900/600/900-input export, quiet CPU, 558.174 s;
no second full profile or local regression. Independent actual tape
bust 930.50, natural waist 734.12 (registered 734.81), hip maximum
892.54 mm. The P49 natural waist was 685.1 mm: the new back
compartments **worsen** waist feasibility. Independent skin
474,464 vertices/948,940 triangles, one component, zero nonmanifold
edges. All six reported source back muscles now have zero
nonmanifold edges; erector has 85 components and levator two after
splitting diagonal contacts. Separate fascia volumes left/right
44.340/44.232 ml, both closed. Bone coverage: 0/125,436 outside.
Soft support: 25/192,728 >3 mm outside, 12 left/11 right erector,
one fascia sample each side. Worst left erector 6.770 mm at
(x,y,z)=(59.277,929.775,-135.597) mm; not a satisfactory coverage
result. Visceral domain remains 4,939.072 ml. No final internal
contact claim based on the earlier unilateral candidate.

The actual rear/rear-3/4/close view still shows conspicuous horizontal
lumbar bands and scapular/shoulder relief; do **not** call this the
finished back. In physically matched 3-mm triplets, the central
inferior scapular ray at actual x=±94.08 mm, y=1193.01 mm retains
natural local convexity (~1.56–1.59 mm relative to adjacent rays);
P95 axial sagitta left .395→.386 mm and right .377→.368.
But the posterior pelvic transition centered on the actual iliac
crest y=894.32 mm gets worse: middle ray P95 left .046→.389 and
right .047→.425 mm. The lumbar midline's relative depth p90 rises
7.95→11.19 mm, not a measured anatomical target. Detailed
`p51-back-actual-receipt.json` retains exact actual coordinates,
valid triplet counts, full source group diagnostics, coverage and
before/after sections. No preview/raster or generated full body is
committed.

Next: independently bound the lumbar distribution against
primary MRI regional data (not by halving total Riem volume, whose
Table 5 has ~203 side observations for 102 subjects), resolve
localized deep posterior support near y=929 mm, and then recalculate
the posterior fascial/adipose/skin membrane. Keep the visible source
curvature of the scapula; do not flatten the entire back or conceal
the failure with color/texture.
