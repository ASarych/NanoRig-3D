# P32: independent breast volume and local anatomical skin geometry

## Measured inputs and scope

The female body already used different skeletal pelvic landmarks,
external anthropometry, SAT and cutis thickness. This package adds
independent breast soft-tissue volume control and actual small skin
surfaces, not a texture, uniform skin fill, or an imported human mesh.

* [Qiao et al., 125 young adult women](https://pubmed.ncbi.nlm.nih.gov/2032167/)
  measured a reference breast volume 325.36 ml, standard 250–350 ml
  and forward projection 30–40 mm. The reported mean bilateral nipple
  distance 200 mm, notch-to-nipple 190.5 mm, and vertical position
  change of 10 mm downward per 300 ml increased volume are distinct
  measurements. The available abstract does not specify a full
  measurement protocol. The external tape distance is not assumed
  to be a Cartesian projected coordinate.
* [Sanuki et al., 300 adult women/600 breasts](https://pubmed.ncbi.nlm.nih.gov/18626683/):
  mean directly measured 40 mm areola diameter, 13 mm nipple diameter,
  and 9 mm projection. The most frequent morphologic class in that
  clinical cohort is an elevated plateau (60.2%). These are
  source-group means, not universal values, and the C1 cap shape is
  purely a geometric interpolation, not a fitted histological model.
  [Sue et al., 49 clinic participants](https://pmc.ncbi.nlm.nih.gov/articles/PMC5636408/)
  independently report mean 43.6/11.2/9 mm. [Chang et al., 234
  premenopausal women](https://pubmed.ncbi.nlm.nih.gov/25190472/) measured
  shape variability associated with age/parity/breastfeeding; the
  model does not invent coefficients for those relationships.
* [Suwajo et al., 38 healthy adult male volunteers](https://doi.org/10.21037/gs-2025-230):
  predominant oval areolar shape; mean 24.7 × 19 mm, nipple
  diameter 5 mm and projection 1.8 mm. Their supine surface
  internipple/chest circumference ratio .228 and notch-to-nipple-level
  / notch-to-umbilicus ratio .42 provide a sex-specific positioning
  prior. Transferring these ratios to the model's standing
  skeletal-supported contour is a geometric proxy, not a validated
  position prediction. [Yue et al., 158 normal adult
  males](https://pubmed.ncbi.nlm.nih.gov/29329370/) independently
  report group means 26.6 mm areola / 6.9 mm nipple; populations
  and measurement protocols differ.
* [Lee et al., 25 women, 3-D/volume comparison](https://pmc.ncbi.nlm.nih.gov/articles/PMC5040845/)
  measured 3-D volumes 148–895 ml in a clinical cohort. [Coltman
  et al., 356 adults](https://pubmed.ncbi.nlm.nih.gov/28532249/)
  observed much greater real variability (48–3100 ml, prone 3-D).
  These aren't the model's valid geometry range. The initial
  direct control accepts 148–500 ml because the current separate
  compact tissue footprints otherwise begin to intersect; larger
  and strongly ptotic breasts need a different geometric model.
  [Vietnamese clinical cohort, 240 women](https://pmc.ncbi.nlm.nih.gov/articles/PMC9272607/)
  reports projection 20–60 mm and areolar diameter 20–60 mm.
  Those bounds describe this source, not universal limits.

Only numerical reported results are included, not article figures,
photos, source patient scans or mesh data. Source cohorts and
measurement methods remain distinct. No claim that age/body fat
determines breast size uniquely or that the external shell predicts
glandular composition.

## Forward construction

`breastVolumeMl`, `areolaDiameterMm`, `nippleDiameterMm`,
`nippleProjectionMm` are direct physical user controls. Zero
chooses a measured profile default; these do not overload the
existing normalized muscle/fat or skeletal controls. The panel
exposes millimetres and millilitres and a separate auto reset.
Operational control bounds are geometric guards, not clinical
normal ranges. Non-finite values and nipple diameter no smaller
than areolar diameter are rejected.

Female independent breast volume determines the smooth source
tissue projection using a constant-shape cubic scaling from its
reference (numerical assumption, not a learned individual
regression); the compact base radius solves the source numerical
volume integral. The independently measured standing chest
breadth/depth provide an analytic anterior section. Together
with the bilateral tissue projection, solve the physical front
arc for the 200 mm Qiao reference. Retain actual mesh arc and
chord separately; the source protocol uncertainty remains. This
avoids forcing x=100 mm and inadvertently increasing the actual
surface path and chest perimeter. Breast volume changes shift the
vertical landmark according to the published 10 mm/300 ml
relationship. The actual separate breast tissue caps follow the
current chest fascia, beneath independently computed skin.

After extracting the actual unified body skin at unchanged 5 mm
global grid spacing, each local anterior skin chart is selected
from the actual mesh around the measured source landmark.
Its tangent frame is calculated from actual skin triangle
intersections, not a fixed world-facing decal. Connected actual
faces are selected through the existing mesh adjacency. Remove
only the local interior and triangulate its exact existing
boundary to an independently dimensioned local areolar ring
(Three.js polygon-with-hole triangulation). All old boundary
edges must be present exactly once on the replacement patch.
Sample the physical skin surface for each smaller ring; actual
local nipple projection is generated along that local normal
and joined to the areolar/skin faces. Remove the old orphan
vertices. The resulting skin is one continuous indexed mesh,
with local material-region vertex labels (illustrative colors,
not a skin-pigment measurement). The base skin field and
local high-resolution geometric displacement remain separate.

For the female neutral preview, the independent top garment
bridges the small local anatomical projection with a continuous
broad ease field. It retains its own mesh and covers the actual
detail, rather than tracing every local anatomical protrusion.
A separate triangle-ray check samples the actual skin apex,
nipple-base and areolar boundary along their local normal and
detects actual positive garment clearance.

P31's six female protruding support samples were isolated to
bilateral scapular articular cartilage patch 2. Allocate actual
shoulder scapular cartilage to the shoulder and torso skin
support. This is a missing underlying cartilage constraint,
not a cosmetic mesh inflation.

## Reproduction

```sh
node tools/anatomy/export_soft_tissue_preview.mjs female --skin-only
node tools/anatomy/export_soft_tissue_preview.mjs female --breast-volume=450 --metrics-only
node tools/anatomy/export_soft_tissue_preview.mjs male --metrics-only
```

The actual body support meshes, physical volume, dimensions,
topology, coverage and independent garment ray clearances are
reported from the same generated geometry. Preview images are
temporary; no explicit uncovered female images are produced.

## Actual neutral and changed-volume evidence

| Actual emitted geometry | Female neutral | Female volume control |
|---|---:|---:|
| Independent breast target (ml each) | 325.360 | 450.000 |
| Actual separate polyhedral tissue volume (ml each) | 324.395 | 448.665 |
| Source cap projection (mm) | 35.000 | 38.996 |
| Source cap/nipple base y (mm) | 1076.044 | 1071.890 |
| Actual front regional section arc between bases (mm) | 199.424 | 191.094 |
| Actual 3-D base-center chord (mm) | 172.673 | 168.698 |
| Actual 3-D apex-center chord (mm) | 179.802 | 176.771 |
| Local physical areolar width/height (mm) | 40/40 | 40/40 |
| Local physical nipple diameter/projection (mm) | 13/9 | 13/9 |
| Actual positive garment-ray coverage | 66/66 | 66/66 |
| Minimum actual garment ray distance (mm) | 2.9995 | 2.9994 |
| Actual support samples outside >3 mm | 0/50,247 | 0/50,247 |
| Connected skin vertices | 262,840 | 263,581 |
| Connected skin triangles | 525,696 | 527,182 |

Source analytical 200 mm front arc is not forced as a post-hoc
mesh metric. The changed-volume witness retains an 8.906 mm
actual regional arc deviation; the source protocol is uncertain
and the analytic independent exterior model is not the final
actual contour. Actual left/right base Z changes from
244.339/244.278 to 252.006/252.012 mm as the separately generated
underlying tissue volume changes, with the skeletal geometry
unchanged. Actual volume discretization error ~0.30%. Both
female volumes keep separate closed breast support solids and
a single closed body skin and fat outer interface, zero
nonmanifold edges. The visible female top is a separate garment.
No body skin global grid refinement was used.

Male actual neutral: both physical local surfaces 24.7 × 19 mm,
nipple diameter 5 mm, projection 1.8 mm, no local failures;
0/53,947 support samples outside >3 mm. The surface source
cohort differs from female. The independent UI physical dimensions
remain controllable.

The neutral CPU whole-body front and three-quarter witness
shows an improved abdomen and existing female breast/hip
differences, not a completed naturally smooth silhouette.
Upper thoracic transition, knee/ankle and thigh/pelvic join
still need anatomically grounded smoothing, and the separate
head detail requires work. This packet does not claim clinical
skin or breast biomechanics, full population validation or
final natural human appearance.
