# P37: explicitly aligned natural waist, bust and buttock measurement protocols

A user-facing natural waist girth is not the ANSUR II `waistcircumference`
measured at the omphalion. This supersedes the P34 assumption of one
waist landmark. It also separates bust tape from underbust tape and
uses a physical buttock projection landmark, rather than the femoral
head plane. Inputs remain user-selected millimetres, never overwritten.

## Paired historical living measurements

Primary data: Gordon et al., *1988 Anthropometric Survey of U.S. Army
Personnel*, publicly released U.S. government DTIC data repackaged at
[University of Michigan Transportation Research Institute](https://mreed.umtri.umich.edu/mreed/downloads.html#legacy).
The archives and U.S. Army source are identified by SHA256 in
[surface-protocol-fit.json](surface-protocol-fit.json). Source adult
sample: 2,208 women / 1,773 men. Only derived coefficients / aggregate
metrics are committed. Units are millimetres, years and kg (source
WEIGHT integer decikilograms). Target columns are from the same person:

* omphalion girth minus separately measured natural waist girth;
* natural waist height minus omphalion height;
* below-bust chest circumference;
* transverse straight bustpoint-to-bustpoint breadth;
* neck-to-bustpoint length;
* trochanterion height minus buttock point height.

All 63 nonempty subsets of chest, natural waist, buttock circumference,
stature, mass and age fit sex-specific ordinary least squares with
standardized inputs. Whole measurement-month groups are held out (12 F,
11 M), with comparison to training-group mean. Only coefficients
which improve held-out RMSE for the output are retained. Outputs are
bounded by observed historical extrema and bounds are exposed. The
historical dataset is a protocol bridge; modern morphology still comes
from the separate ANSUR II conditional population model. This is not a
claim that 1988 military bodies characterize every modern population.

For chest 900, natural waist 600, hips 900 (adult F; all other controls
auto), the bridge predicts the following. Values are **priors, not
actual generated measurements**, and RMSE is the source CV error:

| Output | Estimate mm | CV RMSE mm |
|---|---:|---:|
| Omphalion minus natural circumference | 53.31 | 37.07 |
| Natural waist height above omphalion | 50.31 | 19.43 |
| Underbust circumference | 723.94 | 22.23 |
| Straight bustpoint span | 186.54 | 13.82 |
| Neck-to-bustpoint length | 267.26 | 17.14 |
| Buttock point below trochanter | 25.31 | 11.05 |

ANSUR II then conditions on omphalion circumference 653.31 rather
than 600. The original 600 remains the geometric natural-waist target.
600 lies inside the historical female marginal natural-waist range
(minimum 568), but the **joint** modern profile remains extrapolated;
this is not a biological guarantee or a unique body. Source fit
conditional SD excludes additional protocol transfer uncertainty: the
separate RMSE above must also be considered. For 980/780/1020, omphalion
prior is 859.35 and independent underbust prior 818.26. Directly
prescribed breast projection and volume retain their separate controls.

Reproduce from the two public archives `men.zip` and `women.zip`:

```
python tools/anatomy/fit_surface_landmark_protocol.py SOURCE_DIRECTORY \
    docs/anatomy/surface-protocol-fit.json src/surfaceProtocolFit.ts
```

## Independent actual female surface and upper pelvis registration

Source: HuBMAP Human Reference Atlas female skin v1.3 (official
[NIH 3D entry](https://3d.nih.gov/entries/3DPX-020986?version=1)),
female pelvis v1.2, and left knee v1.1; [HRA CC BY 4.0 license](https://hubmapconsortium.github.io/ccf/pages/ccf-3d-reference-library.html#license).
Attribution: HuBMAP HRA anatomical 3D reference library, Visible
Human Female-derived/adapted reference. This is a single source
reference, not a healthy standing population cohort. All files are
registered in the official common coordinate space; numeric extraction
converts metres to mm. Asset SHA256, actual 168 independent height
sections, 45 symmetrized 64-angular normalized contour stations, source
landmarks, and actual mesh counts (191,322 skin vertices, 382,640
triangles) are in [female-skin-reference.json](female-skin-reference.json).
No source triangle coordinates, texture or GLB are copied into the
repository or runtime. The runtime stores only measured dimensionless
shape ratios and physical landmarks; every model is regenerated.
The extracted hip center uses a robust sphere fit to 432 actual
proximal femoral head surface vertices (radius 24.91 mm; radial RMSE
1.32 mm). Superior iliac crest sits 150.11 mm above the fitted hip
center; the independent FAA small female source provides a 119 mm
reference. The inverse estimates superior pelvic height from paired
iliocristale/trochanterion heights and bounds this separate upper wing
coordinate by those two actual reference geometries. Lower landmarks
and the H-point remain fixed relative to their current bone; ASIS–PSIS
Euclidean blade length remains exact by solving the AP component.
These are two reference bounds, not population extreme percentiles.
The superior crest, actual cavity, natural waist, shoulder/underbust,
and buttock landmark drive separately generated surfaces. The chart
supplies normalized angular shape, not final girths or a resized mesh.
The underbust angular shape is interpolated from the reference's upper
waist-to-axilla domain; it is **not** an independently identified HRA
underbust landmark or a population shape fit.

```
python tools/anatomy/extract_female_skin_reference.py SOURCE_DIRECTORY \
    docs/anatomy/female-skin-reference.json src/femaleSkinFit.ts
```

## Hand and forearm anatomical corrections

The previous thenar envelope used a full oblique thumb-index MC span
as a transverse radius, producing a prominent radial lump. Its new
width is constrained by the actual half perpendicular bone spacing.
The independently measured donor muscle volume remains an exposed
prior (and can be unmet); it does not override the real palm space.
The brachioradialis insertion is radial styloid, not thumb MC; flexor
carpi ulnaris terminates on pisiform for the primary tendon. Other
long hand tendons route through actual carpal cortical support in
palmar/dorsal anatomical channels, rather than cutting diagonally
across the wrist. Wrist ring support is now reported in four
actual relative sections. [P36 hand sources](HAND_SOFT_TISSUE.md)
remain the regional anatomy calibration; this is not a simulation of
individual pulley mechanics or full intrinsic muscle catalog.

## Positive upper abdominal volume, connected wall and measured fat

The exterior target is now a request, not justification to compress
an already calibrated abdomen a second time. The earlier additional
waist/average-girth multiplier is removed from rectus, oblique and
latissimus placement. Those tissues are located relative to their
actual skeleton, fascia and occupied cavity. Deep thorax dimensions
subtract the independently generated mammary projection from measured
bust depth; underbust is a separate source-conditioned depth station.
This avoids adding breast depth to ribs, abdominal wall or organs.

The same SAROS source subjects used in P35 also yield local conditional
outer half-depth given same-person outer half-breadth. Fit sex-specific
linear conditional depth at 17 normalized cavity stations using the
same development folds and lower empirical 5th-percentile residual.
The actual requested input stays unchanged. When direct mode would
otherwise shrink the occupied volume beyond source support, its local
outer size input is constrained by the observed p01/p99 limits and the
conditional lower depth prior, before cavity generation/clipping. Test
held-out interior mean AP prediction error is 10.50 mm female / 9.59 mm
male; the nominal source lower residual is missed in 6.4%/8.8% of held-out
patient/station combinations, respectively. This is a **statistical
clinical supine reference**, not an inviolable human minimum, diagnosis,
or standing population ground truth. Counts and depth of these corrections
are exported. Source anatomical obstacle clipping stays independent.

A particularly relevant independent source is [Saito & Tamura 1992,
 DOI 10.2114/ahs1983.11.495](https://www.jstage.jst.go.jp/article/ahs1983/11/5/11_5_495/_pdf),
10 healthy Japanese adult women (20–24 years; 150–164.3 cm,
40–57.5 kg). Table 1 observed bust 73.6–91.2 cm, underbust 64–78,
waist 58.8–73.0, hips 81–97.2. Marginals do not prove one specific
person measured 90/60/90, but this source substantially overlaps that
slender size range. Table 3 provides US thickness at 215 registered
points. Its protocol includes skin in thickness, so subtract the
independently measured local cutis; do not double-count skin or
substitute skinfold thickness. We use only numeric means and SDs from
lines 9–14 (five anatomical angular sites), explicitly mapping underbust,
waist and the approximated abdominal line onto current landmarks;
measured intermediate lines interpolate along height. Mammillary/scapular
lines use angular registration proxies, not a claim of exact source
polar coordinates. This independent source supplies a normal coverage
prior and mean−SD minimum around the anterior/lateral upper abdomen,
with smooth fade to other existing source coverage. It does not impose
an arbitrary uniform fat coat on all bones. Heavier profiles may retain
larger independent local fat targets. The membrane respects the same
regional source floor in true local normal thickness, and the adipose
layer is generated separately from cutis.

Connective abdominal fascia is also explicit: [Beer et al. 2009,
150 nulliparous healthy women](https://doi.org/10.1002/ca.20836),
mean linea alba width at xiphoid 7 mm, 30 mm above umbilicus 13 mm,
20 mm below 8 mm. [Woxnerud et al., 71 nulliparous women](https://pmc.ncbi.nlm.nih.gov/articles/PMC10831656/)
reported umbilical IRD mean 10 mm, average linea alba thickness 3 mm.
The female rectus medial separation is now a source-informed constraint
on generating actual muscle rings, and the new independent closed
midline linea alba (connective fascia, not a muscle) follows actual
bilateral rectus surface sections. Its anterior side stays outside
current cavity and thickness is 3 mm. The pubic terminal taper is an
attachment construction, not a measured independent width. Male source
calibration and full multilayer dynamic rectus sheath remain open.

## Actual P37 verification (not a final visual acceptance)

Production CPU geometries regenerated from the final P37 sources,
with input profiles 900/600/900 and 980/780/1020, all other principal
measurements auto. Independent horizontal triangle-section taut-tape
proxies on the merged skin (not tagged regional loops):

| Requested bust / waist / hips mm | Actual merged bust / waist / hips mm | Actual cavity L | Source cavity depth-floor stations / largest AP half-depth increase |
|---|---|---:|---|
| 900 / 600 / 900 | 960.72 / 733.58 / 931.85 | 4.961 | 10 / 1.54 mm |
| 980 / 780 / 1020 | 1012.58 / 810.80 / 1065.04 | 6.158 | 0 / 0 mm |

Actual cavity is one closed 5,314/10,624 vertex/triangle mesh for the
first profile; width support also changes because out-of-range outer
inputs now use measured bounds. Both profiles have zero observed
selected muscle/bone vertices >1 mm inside occupied cavity, zero sampled
body bone/soft tissue >3 mm outside unified skin, 1 connected skin and
fat surface each, 0 nonmanifold edges. Actual female linea alba
volumes 11.151/12.040 ml, 3 mm thickness prior, and first profile
actual rectus gaps below/at/above umbilicus 8.35/12.55/13.51 mm.
The first actual waist minimum is near omphalion, not the independently
registered natural-waist plane 50.3 mm higher. The requested silhouette
is therefore not met, and a larger healthy occupied abdominal volume
has priority over forcing a false 600 mm result. Wrist measurements
from the same generation method with corrected routes: actual 153.30
mm / source 149.63, MCP palm 79.01 mm / 77.59, tape 189.44 / 185.26;
four separate finger sections through the 50-mm finger span. These
hand values were measured on P37's first actual profile before the
later trunk-only cavity/SAT/fascia changes. No hand geometry changed
subsequently. Actual thenar volume 4.55 ml vs 12.01 ml donor prior is
not silently enlarged to meet the donor number.

Explicit unresolved visual cause: actual ninth/tenth costal cartilages
project forward in the anatomical waist/upper abdomen section; previous
lower-arch connection prior is insufficient. In addition the P37
neutral standing C7 body is ~161 mm anterior to the posterior S1 corner
and T7 ~121 mm anterior to the hip axis, whereas independent standing
EOS data indicate female mean SVA 3±23 mm and pooled T7 about 64 mm
posterior to the hip axis ([Hasegawa 2017](https://doi.org/10.1111/joa.12586)).
This is a genuine standing axial alignment defect, not an invitation to
hide ribs with additional cosmetic skin. P37 does not claim natural
posture or final visual acceptance. Next package corrects the actual
articulated standing chain and lower rib cartilage placement before
recalibrating the outline.

Targeted tests: TypeScript lint; two named tests, actual direct skeletal
conditioning and measured hand chart/local closed seam (2/2, 12.59 s).
Two full actual production exports and independent measured sections
are the physical validation. No repeated full local suite.
