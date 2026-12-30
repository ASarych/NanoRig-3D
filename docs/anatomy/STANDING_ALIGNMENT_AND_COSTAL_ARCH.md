# P38: standing articulation, lower costal arch, anatomical waist and mammary root

## Why the earlier exterior was misleading

P37 preserved individual bones and positive local disc spacing, but
the independent cervical/thoracic disc angles compounded into an
abnormal whole-body sagittal pose (A: C7 sagittal vertical axis
approximately +161 mm, T7 relative to hip approximately +121 mm).
The earlier external contour therefore had to cover an anteriorly
displaced chest, then return to the pelvis. Neither an arbitrary skin
offset nor reducing visceral volume can correctly repair that pose.

P38 solves neutral standing alignment before assembling ribs, sternum,
shoulders, cartilage, muscles, visceral occupancy and skin. Bone
dimensions, disc central heights and actual registered S1 endplate
are retained. Individual angular changes are bounded to keep predicted
anterior and posterior disc clearance positive. This is an alignment
optimization, not deforming a template mesh.

Source references (derived aggregate moments only, no source meshes):

- Hasegawa et al., 2017, 136 asymptomatic adults, EOS standing
  3D alignment + force plate, [doi:10.1111/joa.12586](https://doi.org/10.1111/joa.12586).
  Female SVA 3 ± 23 mm; pooled T7 position −50 mm and hip-axis
  +14 mm relative to gravity line, giving T7 −64 mm relative to hip.
  L4 +6 mm relative to gravity gives −8 mm relative to hip.
  T1–T12 kyphosis F 41 ± 10.2°, M 43.7 ± 9°, C7 slope
  pooled 19.8 ± 8.6°. Published age slopes applied around 39.7 years.
  C7 SVA is C7-body reference to posterior S1, not depth of the torso.
- Hasegawa et al., 126 asymptomatic standing adults,
  [doi:10.1007/s00586-016-4702-2](https://doi.org/10.1007/s00586-016-4702-2),
  L1–S1 lordosis regression 32.9 + 0.60 PI − 0.23 age, R=.5955.
  Individual variation is substantial; not an exact target.
- Yukawa et al., 627 asymptomatic standing volunteers,
  [doi:10.31616/asj.2018.0187](https://doi.org/10.31616/asj.2018.0187).
  T12–S1 age/sex means and SD from Table 3; local lumbar disc
  angles approximately read from Fig. 3 (0.5° precision). These
  local angles are a regularization prior, not exact numeric data.
  Solver regularization coefficients are numerical, not measurements.

S1 center, S1 endplate direction and both femoral head centers are
actual current geometry. Pelvic incidence, sacral slope and pelvic tilt
are calculated before optimizing the individual discs. The solved
alignment receipt includes angles, residuals, edge feasibility and
numerically bounded levels. The sagittal targets are not claimed to
be independently calibrated for every stature or ethnicity.

## Lower costal cartilage is not a universal connected arch

Patel et al., 30 adult cadavers, 15 women/15 men
([PMID 37982795](https://pubmed.ncbi.nlm.nih.gov/37982795/)):
reported free eighth tip 45%, free ninth tip 60%, floating tenth
52%. A separate 40-cadaver study
([PMID 36121266](https://pubmed.ncbi.nlm.nih.gov/36121266/))
found interchondral contacts along the cartilage body; neither study
implies every distal tip joins the preceding midpoint. P38 exposes
three topology choices, default jointed 8/free terminal 9–10,
all-free or all-joined. These are selectable anatomical alternatives,
not an estimate of population joint probability. Body interchondral
bridges remain unregistered and are not fabricated.

| Level | Length prior (mm) | SI width/AP thickness at OCJ, midpoint, tip (mm) |
|---|---:|---|
| 8 | 89.5 ± 19.9 | seventh profile transferred then matched to actual bony end |
| 9 | 99.1 ± 25.0 | 11.8/8.4, 9.0/6.4, 2.5/2.4 |
| 10 | 69.6 ± 21.0 curved | 9.9/7.0, 7.1/5.1, 2.7/2.3 |

Level 8 is the adult endpoint of the developmental CT study
([PMID 24046275](https://pubmed.ncbi.nlm.nih.gov/24046275/));
its age transfer is a limitation. Level 9 and measured sections
are from Yeo et al., 12 fresh cadavers/24 ribs
([PMID 36877627](https://pubmed.ncbi.nlm.nih.gov/36877627/)).
The ninth reported length is used as arc-length proxy, not an
explicitly identified curved protocol. Dimensions SI/AP are an
orientation prior for those caliper sizes. Level 10 adult curved
length and independent straight 64.1 ± 19.7 mm from Hwang et al.
([PMID 25933152](https://pubmed.ncbi.nlm.nih.gov/25933152/)).
The circular-arc angle is analytically derived from 69.6/64.1,
and transferred to levels 8/9 as a dimensionless geometric prior
where no 3D curvature data were available.

Free cartilage starts at current measured rib end and its tangent,
continues along a solved superior-medial bend, then tapers. Joined
cartilage chooses a feasible contact from the parent's actual ring
geometry rather than an arbitrary midpoint. It balances the source
length against local packing, not forcibly changing the rib. The
intercostal wall follows the common bony arc where either adjacent
cartilage has a free terminal, instead of filling a false long bridge
between unrelated tips. This is bounded approximation; a detailed
interchondral ligament surface requires measured local geometry.

## External waist and mammary geometry

Waist fit now selects an anatomical region within one cross-validation
RMSE of the predicted natural-height registration (P37 protocol).
The independent global minimum is still reported; a target cannot be
met by deliberately moving its measurement into an arbitrary lower
abdominal hollow. Skin lower bounds and actual visceral occupancy
prevail over a requested tape.

Suh and Park 2022, 156 American women scanned with SizeUSA,
[doi:10.3390/app12178578](https://doi.org/10.3390/app12178578),
Table 6: smallest/upward/large clusters (30/37/41 women) supply
independent medial/lateral/superior/inferior breast-root dimensions
and volume/projection priors. These three profiles are interpolated
by volume; the separate droopy cluster is not silently averaged.
The four dimensions determine asymmetric root proportions, then
the actual volume/projection condition the area. The base is generated
on the actual solved pre-mammary fascia (not a planar global-Z cap).
A front-to-lateral arc chart locates each breast by the requested
external bustpoint X, projection follows the outward local normal,
and the closed shell independently matches its integrated volume.
Contact points derive from unsmoothed actual support; the outer
projection is blended using a separate smooth local chart. Limit
corrections and residuals are emitted. The source scan's surface
measurements are approximate morphological priors, not histological
gland-root measurements. Horizontal normal and bilateral symmetry
remain explicit limitations, as does individual texture.

## Actual generated results

Two independent direct whole-body exports (A 900/600/900, B
980/780/1020) and physical horizontal convex-tape cut of the
unified skin. The registered waist is separately restricted
to the measured source height ± CV RMSE; global minimum retained.

| Actual measure | A | B |
|---|---:|---:|
| C7 SVA (mm) | −6.879 | −6.547 |
| T7 relative hip axis (mm) | −61.556 | −61.661 |
| L1–S1 lordosis (°) | 66.752 | 66.002 |
| Thoracic kyphosis (°) | 37.439 | 36.939 |
| Min predicted disc edge gap (mm) | 2.327 | 1.689 |
| Actual / conditioned stature (mm) | 1609.134 / 1608.598 | 1630.483 / 1631.017 |
| Bust tape (mm) | 946.32 | 985.62 |
| Anatomically registered waist tape (mm) | 672.61 | 786.32 |
| Global permitted-region waist tape minimum (mm) | 671.66 | 783.79 |
| Buttock maximum tape (mm) | 931.79 | 1065.46 |
| Actual abdominal cavity occupied volume (ml) | 4934.48 | 6276.89 |
| Actual mammary tissue volume, each side (ml) | 252.791 | 327.794 |
| Mammary local root corrections | 0 | 0 |
| Body skin vertices / triangles | 378937 / 757886 | 412044 / 824100 |
| Skin components / nonmanifold edges | 1 / 0 | 1 / 0 |
| Sampled bone/soft tissue outside body skin >3 mm | 0 / 0 | 0 / 0 |
| Sampled selected muscle/bone intrusion into cavity >1 mm | 0 | 0 |

A final geometry was repeated once after a genuine integration
defect: standing rearticulation initially left 38 sampled linea
alba vertices inside the cavity. Select the **actual anterior
medial rectus edge** and constrain the entire fascia width against
current cavity front, not just its midpoint. Both final cases
have zero such intrusions, no reduced cavity; A maximum local
packing shift 2.670 mm, B 3.032 mm; all fascia rows found a real
anterior medial edge. The fascia gap measurement remains a
geometry proxy rather than an identical ultrasound protocol.
P38 A skin coordinates changed only 0.0000153 mm compared with
the preliminary render, with identical triangle indices; the
same preview remains a faithful witness.

A left lower costal arch: level 8 joined actual 90.393 mm;
level 9 free 99.086 mm, level 10 free 69.590 mm curved /
64.100 mm chord; both ends attach to actual current rib.
All-joined and all-free topology selections validated separately.
The targeted standing/costal test passed in 7.74 seconds.
No repeated local full regression suite was launched.

Residual limitations are still visible. Upright alignment and
new free lower arch remove the previous major anterior rib
displacement; A waist is 6 cm closer to requested than P37
without reducing cavity below the independent p05 4.738 L.
Neither A nor B is an exact three-girth solution. Visible
local contour creases around iliac crest, scapular shoulder,
calf and the distal palm require further physical-envelope
calibration. Do not claim a finished human skin model.
