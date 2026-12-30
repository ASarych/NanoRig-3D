# P40/P41: measured leg sections and true physical skin constraints

P39 remained numerically over circumference targets and visually angular,
particularly the hips, calf, ankle and abdomen. The cloud workspace reset
before P40 export completed; this package reconstructs P40 from verified
sources and combines the planned physical membrane improvement so that the
same intermediate body need not be exported again.

## Independent lower-limb source and measurement protocol

[HRA 3D reference library](https://hubmapconsortium.github.io/ccf/pages/ccf-3d-reference-library.html)
CC BY 4.0; single female source skin v1.3 and left knee v1.1, not a
population or living-standing scan. Exact SHA256s of the restored GLBs
match the earlier independently calibrated female source. Reproduce the
136 actual horizontal 5 mm sections with `tools/anatomy/fit_female_leg.py`;
[female-leg-reference.json](female-leg-reference.json) includes numeric
measurements, not meshes/textures. Source bone-axis proxies in mm:
hip `[92.643,14.547,-62.496]`, knee articular ends `[103.509,-379.617,-74.100]`,
ankle tibial plafond `[120.491,-714.632,-77.988]`. Actual superior
patella source elevation −330.262 mm. The connected left-leg contour
provides shape, local transverse/sagittal half-extents, convex tape,
64 radial samples, center offset from bone axis and normalized curvature.
8,704 angular / 8,576 axial samples; p99/p01 angular `.95953/−.32798`,
axial `.56263/−1.09520`; single reference geometric prior, not tissue modulus.

[ANSUR-II protocol TR-11-017](https://mreed.umtri.umich.edu/Anthro/Hotzman_2011_ANSURIII_Measurements_a548497.pdf):
old lower-thigh tape was assigned to an arbitrary .72 of the leg; the
living protocol actually measures the superior patella landmark. The
calf is a maximum section and the ankle a minimum proximal to malleoli.
Source upper isolated thigh maximum fraction .19834, suprapatellar
fraction .87065, calf peak .13138 in the selected calf belly region,
ankle minimum .84777; fractions are inherited shape references, not
population averages. Absolute current tape targets independently scale
source section shapes; the actual runtime patella registers the lower
thigh. True cortical and soft-tissue obstacles remain authoritative.
The generated direct female leg uses horizontal physical sections with
consistent C1 center and radial interpolation instead of nearest-axis
jumps between oblique segments, a root of visible ridges. No male
population geometry is assumed from this one female atlas.

[McIlroy & Maki 1997](https://pubmed.ncbi.nlm.nih.gov/11415674/) observed
262 adults' comfortable standing stance: mean 170 mm between heel centers,
large variability. Direct profiles use actual calculated 170 mm heel
center spacing, accounting for ankle-to-heel horizontal shift, and the
frontal neutral mechanical axis between hip/knee/ankle. [100 asymptomatic
adults, 200 knees](https://pubmed.ncbi.nlm.nih.gov/24315446/) found 70%
neutral alignment (±3°); the remainder varus/valgus. Pose not bone length.
The study's 14° mean divergence is not applied until actual talar rotation
is registered; parallel feet currently. Legacy non-direct skeletal pose
remains unchanged.

## Tendon supports

Previous muscle bellies used separate straight distal tubes, including
three overlapping Achilles tendons. Independent closed elliptical routes
now use actual generated cortical landmarks and anatomical compartments:
anterior tibiotalar, medial/lateral retromalleolar, posterior shared
Achilles, plantar flexors and dorsal extensors. Peroneal pathway bends under
cuboid; foot and calf fields receive their relevant tendon sections.
Actual ankle distal mixed source bellies are restricted to their ankle
section and their independently estimated muscle volumes recalculated.

- [Schmidt et al., 2004](https://doi.org/10.1136/ard.2003.015081), 102
  healthy adults (54 F), ultrasound Table 5 widths/depths (mm): tibialis
  anterior 8.2×2.5, posterior 8.4×2.8, peroneus longus 6×3; Achilles F
  13.3×4.1, M 15.4×4.6 at 20 mm proximal calcaneus.
- [Sleeswijk Visser et al., 2024](https://doi.org/10.1111/sms.14665), 500
  asymptomatic adults; independent adjusted AP median formulas (height cm,
  BMI kg/m², age years, female indicator F): midportion
  `−2.1+.021 age+.032 height+.028 BMI+.05 F` (overall RI 3.8–6.9 mm),
  insertional `−.34+.010 age+.018 height+.022 BMI−.05 F` (2.8–4.8).
  The 20-mm measurement and two locations are not silently merged.
- [Ballal 2014](https://doi.org/10.1302/0301-620X.96B10.33771): 12
  fresh-frozen plus 10 embalmed legs, independent footprint. One distal
  Achilles and two joining proximal gastrocnemius branches; no claim of
  individual fascicle twist or exact irregular attachment footprints.
- [MRI patella/tendon geometry](https://pubmed.ncbi.nlm.nih.gov/17898923/):
  pooled patella width 45.8, tendon proximal/distal widths 30.3/24.0,
  length 40.2, proximal/distal depth 3.2/5.0 mm; Schmidt female/male
  mid-depth 2.9/3.5. New separate patellar strap links actual inferior
  patella to anterior proximal tibia. Tuberosity location remains cortex
  proxy; not a registered enthesis measurement.
- [Clinical MRI cohort](https://pmc.ncbi.nlm.nih.gov/articles/PMC3751327/):
  FDL 4.7×3.8 and FHL 5.1×3.8 mixed referred-cohort medians used as
  provisional, not independently paired healthy values. EDL 4.7×2.5 is
  an explicit adjacent digital/anterior geometric estimate, not measured
  EDL. [MRI anatomy](https://pmc.ncbi.nlm.nih.gov/articles/PMC7571512/)
  and [ultrasound routes](https://pmc.ncbi.nlm.nih.gov/articles/PMC5024848/).

Waypoint separation, intermediate term taper, numerical cortex offset,
not-yet-individually-split digital extensors/flexors, absent fibularis
brevis and tendon sliding are geometric priors or deferred mechanisms.
No assertion of collision-free every tendon point in motion. Only
neutral coarse physical support is modeled at this stage.

## Bidirectional skin membrane, independent physical lower boundary

P39's curvature solver treated the entire previous generated skin as a
hard lower boundary, even when excess radii were caused by that numerical
solver and not by bone, muscles, cartilage, adipose or cutis. This inflated
hip girth and left unsupported peaks. The actual lower bound now comprises
original anatomical contour lower constraints and the current underlying
support radius plus minimum SAT and cutis thickness divided by the actual
local normal cosine. Source curvature and exterior shape still enter the
convex squared-hinge energy and initial membrane fidelity. A coordinate
can decrease only as far as this independent lower bound or increase to
bridge a true anatomical support. Recompute normal-dependent boundary in
two passes and enforce the final local minimum separately before isolating
fat/cutis. Do not reduce actual bone/muscle/visceral support, do not alter the
final triangular mesh, and never force impossible target circumferences.
Geometric curvature is not a calibrated skin stiffness law. Diagnostics
record signed change, maximum outward and inward corrections separately.

Synthetic independent physical witness: initial radius 80 mm, two 100 mm
peaks. One peak is a true physical support floor 100, the other free with
independent lower bound 70. The free peak becomes 86.303 mm while the true
support remains exactly 100; all finite radii ≥70, neighboring true support
bridged as needed. This establishes regression of the actual causal mechanism,
not quality of a complete body. Actual generated geometry evidence follows.

## Actual generated A evidence

Typecheck and one focused regression pass (1/1, 1.52 s total; no full
local regression). Source checkpoint `e423ac622f9be0f6c3bd3fa3d398b8005aba7bbd`
(tree `cb71a7ee36080451808817e48d76dd5d04aae258`) was published before
full-body completion explicitly as a source checkpoint. A subsequent
independent export generated the exact neutral body; CPU rendering used
only a per-face color mask (no garment geometry). No image/raw source is
committed. The interrupted intermediate P40 was not re-exported separately.

| Actual independently measured section | P39 A (mm) | P40/P41 A (mm) |
|---|---:|---:|
| Bust | 942.14 | 939.34 |
| Registered natural waist | 695.61 | 701.57 |
| Global valid natural waist minimum | 690.91 | 694.43 |
| Hip maximum tape | 988.90 | 919.04 |
| Shoulder bideltoid proxy | 421.69 | 426.29 |
| Largest pelvis breadth | 345.12 | 342.94 |

Requested 900/600/900 mm still **not met**. Hip overshoot reduced
88.90→19.04 mm; waist remains too large and actually increased 5.96 mm
on the registered protocol. Actual shoulder is still substantially narrower
than P38 (460.87 mm); no claim of a complete female anatomy. Distinct
actual leg tape sections, not input values: thigh 551.14 vs source
524.63; suprapatella 377.11 vs 361.39; calf 395.75 vs 350.36; proximal
ankle minimum 214.66 vs 207.24 mm. Calf volumetric/packing error remains.
Actual heel spacing 170.000 mm, frontal HKA deviation 0.00332°,
no sampled negative skin field on central calf or thigh plane.

Actual body skin 378,761 vertices / 757,538 triangles, zero nonmanifold
edges, **three components**: principal 378,733 vertices and two 14-vertex
positive islands near one plantar/medial ankle (each extents ~2–4 mm).
Do not silently delete positive detached anatomy. Their cause and actual
tissue occupancy must be verified. Actual 108,164 cortical and 51,480
soft-tissue positions sampled, zero outside >3 mm threshold; visceral
volume 4,942.465 ml, zero selected intrusion. Tendon topology separately
closed coarse routes. Direct physical normal minimum evaluated independently
on actual regional emitted rings: torso 4,352 samples, 2 shortfalls >.1 mm,
max .344 mm; left arm 2,560 samples, 0 >.1 mm; left leg 4,928 samples,
0 >.1 mm. This is not a local modulus or full collision-complete proof.

Actual central lower front relative hip AP at 8,18,...,88 mm above
crotch: `[48.11,57.19,63.24,67.46,70.54,74.66,81.11,87.94,94.18]` mm,
smoother without separate explicit genital geometry. The hip join still
shows lateral/posterior ridges; the next package must reconcile torso and
leg support in one physical chart, not cover with clothes. Calves are more
separated but still have visible local protrusions and overlarge girth.

Approximate global physical volume check (not a clinical measurement):
body shell 53.859 L, separate head signed volume 3.439 L, summed upper
proxy 57.299 L vs source mass 52.903 kg, fat fraction prior 30.147%,
[Siri two-compartment volume prior](https://www.ncbi.nlm.nih.gov/books/NBK235961/)
51.316 L with assumed densities .90/1.10 kg/L. Separate head/body overlap,
respiratory and gastrointestinal gas, and lean density uncertainty make
these not directly equivalent; nonetheless the generated total volume is
likely excessive and warrants a global physical volume budget, not
forcing slender external girths at the expense of healthy tissue.

Targeted internal-only rebuild (no repeated body export) independently
checked all 7,560 vertices of the 20 newly generated routed tendons against
the already exported actual P41 skin; zero exterior >3 mm. Tiny detached
skin components were 36.39 / 39.13 mm away from the nearest sampled
routed tendon vertex; no tendon vertex in either bounding box. Left actual
muscle volumes by coarse group (not independent measured human volume):
thigh 2473.747 ml, calf 1093.754 ml, hip 1473.589 ml. At the living calf
peak reference the actual muscle section spans x=23.00–129.04 mm before
fat/skin; the old visible bulge is not explained by the outer skin alone.
Source DTI/MRI volume and compartment packing must be reconciled rather
than shrinking the final calf mesh. The P41 source checkpoint remains
unchanged in history; this receipt replaces the pending verification status.
