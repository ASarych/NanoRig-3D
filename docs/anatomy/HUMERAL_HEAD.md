# Proximal humeral articular shape and true shoulder registration (15)

## Correct measurement definition

The original body model and shoulder-girdle package used HHD/2 as the
radius of a spherical humeral head. That is not the Goldman measurement:
[Auerbach's measurement guide, p.3](https://web.utk.edu/~auerbach/GoldMeasures.pdf#page=3)
defines HHD as the superoinferior distance between the margins of the
anatomical neck. A caliper chord is independent of the radius of curvature.
HML remains the maximum head-to-medial-trochlea length (the generated
axis extrema are still its explicit osteometric projection proxy), HEB
and separately calibrated shaft sections remain exact. No imported model
or global mesh scaling is used.

## Direct forward relationships

[Zhang et al. 2023, J Orthop Surg Res](https://pmc.ncbi.nlm.nih.gov/articles/PMC9843902/),
CC BY, 80 adult CT humeri (42 M/38 F), Tables 1,2,4.
Their coronal head plane DHH is the closest published definition to
Goldman's SI anatomical-neck chord. Use HHD as this cross-source
measurement proxy, not a curvature diameter. The paper reports
Pearson correlations between measured dimensions (not between
group averages).

For a target Y with mean m and SD s and reported correlation r:
```
x = HHD − 44.83       # source DHH(cHHP) mean, SD 3.92 mm
Y = m + r*s/3.92*x    # forward OLS from reported moments
```

| Target | source mean ±SD (mm) | Pearson r | Approx source regression residual SD (mm) |
|---|---:|---:|---:|
| coronal curvature radius Rsi | 23.36±2.08 | .968 | .522 |
| transverse curvature radius Rap | 21.81±1.88 | .880 | .893 |
| AP anatomical-neck chord | 41.77±3.44 | .913 | 1.403 |
| coronal head thickness | 17.55±1.84 | .763 | 1.189 |
| transverse thickness reference | 16.52±1.92 | .656 | 1.449 |

The residual SD formula is s*sqrt(1−r²) using rounded published
moments; not independent holdout or patient error. Use coronal
thickness as the common cap pole thickness; the separately
predicted AP thickness remains a source-comparison target
(not silently forced to match two incompatible apex thicknesses).
Coronal and transverse axes and radii are distinct.

Their anatomical inclination mean 137.69±4.92° did not vary
significantly by sex; use the mean. Medial offset MO7.34±2.47 and
posterior offset PO.08±1.72 did not have supported sex/age
differences; use these cohort means. These are projected head
center versus anatomical shaft measures, not surface edge offsets.
The anatomical shaft is shifted by MO/PO at the proximal center;
the shift decreases along the diaphysis toward the existing distal
bend reference. It is a local projected centerline construction,
not the original CT medullary cylinder or individual shaft bow.

[100 healthy volunteers/200 bilateral CT shoulders](https://pubmed.ncbi.nlm.nih.gov/21991813/):
retroversion 19.9±10.6°, NSA134.7±3.8°, MO4.0±1.1,
PO2.6±1.3 (different offset definitions).
The neutral retroversion uses its pooled measured value. Do not count
200 shoulders as 200 independent people or mix their offset definition
with Zhang's. [30 patients/60 CT shoulders with cervicoscapular pain](https://pmc.ncbi.nlm.nih.gov/articles/PMC12528265/)
report independent coronal chord41.8±3.6, sagittal39.1±4.1,
curvature diameter44.9±4.6, thickness17.2±1.8,
NSA128.4±4.2°. The cohort and angle definitions differ; numerical
relations in the main 80-CT article are preferred. The latter is a
group comparison, not a subject-level external fit.

[140 shoulder anatomy measurements](https://pubmed.ncbi.nlm.nih.gov/1583043/)
(96 cadaver shoulders/44 living MRI) have R24±2.1 mm, thickness
19±2.4, peripheral axial radius ~2 mm smaller, glenoid coronal
curvature radius ~2.3 mm larger. The articular head is more
spherical centrally than around its neck; a full sphere cannot
represent this shape. Independent [Indian cohort](https://pmc.ncbi.nlm.nih.gov/articles/PMC7738450/)
SI42.3±3, AP40.1±2.8, radius22.9±1.7, thickness17.1±1.6;
reported direct thickness equation 3.53+.32*SI. Regional differences
and cohort-specific anatomical boundaries are retained explicitly.

## Articular cap geometry

The canonical proximal frame is +X lateral, +Y distal, +Z anterior.
The outward head-normal vector N forms the measured NSA with +Y
and the measured posterior retroversion in its transverse projection.
The local SI tangent basis is the projection of the shaft axis
onto the neck plane; the other tangent is perpendicular and anterior.

Given a = HHD/2, b = AP chord/2, T = coronal thickness, and
neck-plane ordinate Rsi−T from the curvature-center proxy:
```
u = a*r*cos(theta), v = b*r*sin(theta), 0 <= r <= 1
C = (a*cos(theta))^2/(2*Rsi) + (b*sin(theta))^2/(2*Rap)
height = Rsi − C*r^2 − (T−C)*r^4
p = N*height + tangentSI*u + tangentAP*v
```
This is our geometric interpolation of independent measured chord,
thickness and central curvature values. At r=1 the neck-plane
chord is exact in each axis; at r=0 the apex thickness and Hessian
radii are exact. It is not represented as a universal biological
surface. The nominal curvature center is not a best-fit sphere
center over this asymmetric surface.

The analytical uppermost point is found by bounded radial/azimuth
search followed by local refinement, preserving HML as the
axis-extreme length. One physical vertex is anchored to that
point. A short, tapered subchondral backing connects the cap to
the anatomical neck, avoiding a disconnected shell or thin
artificial handles. Other lobes cannot overwrite the articular
domed surface; mesh witnesses sample actual pole and rim vertices.

## Greater / lesser tuberosities and intertubercular groove

[66 adult shoulder CTs](https://pubmed.ncbi.nlm.nih.gov/36214300/)
GT width31.39±2.74, height27.11±2.57, thickness11.45±1.18;
transfer gross local dimensions by HHD/44.83. This is a design
shape ratio from a different cohort, not a fitted relation to
HHD. The 140-shoulder Iannotti article found superior head
point 8±3.2 mm above the greater tuberosity; anchor that
difference explicitly. GT projected exposure is solved so the
tip remains outside the actual offset metaphysis rather than
burying the entire measured prominence inside another bone lobe.

The 80-CT Zhang article Table 2 reports HGT14.93/13.38 and
HLT9.43/8.31 M/F mm; use their separate sex-conditioned
projected shapes transferred by HHD / corresponding source sex mean
coronal chord 47.88/41.46. HGT and HLT are projected local landmark
heights, **not** the same measure as the 66-CT GT gross axial height.
Use them as actual shape-construction priors; position other
dimensions and tuberosity centroid from the source-conditioned
metaphysis, not as a claim of exact native muscle insertion.
Tuberosity lateral/posterior and anterior locations remain geometric
priors.

Same source bicipital groove depth5.34±1.36 M /4.58±.78 F,
pooled length31.28±9.61 mm and opening angle89.35±17.62°.
Depth uses the sex mean chord transfer, length uses population
mean chord transfer; derive the opening width
`2*depth*tan(openingAngle/2)` as a geometric wedge approximation.
Cut an actual elongated concavity into the anterior tuberosity/neck
surface at a measured-depth floor. The smooth elliptical cut is
not an exact triangular wedge or tendon geometry. The depth
reference uses the original local AP cortex, not a drawn texture.

## Glenohumeral and acromioclavicular registration

The old center-to-rim formula HHD/2+2 is superseded. In the
pre-existing scapula pose, retain all given intrinsic scapular
landmarks and thickness priors. Compute support of the actual
head dome toward the glenoid in the local rest arm frame, and set:
```
head center-to-rim separation = support + reference gap − glenoid depth
```
Use reference gap4.5 mm, midpoint of the observed 4–5 mm integral
bony space in [175 normal radiographic subjects](https://pubmed.ncbi.nlm.nih.gov/6846006/).
The 3-site integral radiographic gap is not an exact local 3D gap
or cartilage thickness; actual nearest-surface candidates are
independently checked. Rim depth derives from the already
source-calibrated central scapular landmark, not a sphere radius
fabricated from HHD. Shoulder binding stays at the nominal
humeral articulation center. Elbow, wrist and hand follow actual
bone length; no uniform body scale is applied.

Independent shoulder witness discovered an older registration issue:
the acromial inner landmark was exactly on the clavicle end center,
giving actual bony overlap. Keep the clavicle chord and scapula
intrinsic measurements; offset the scapular origin along the
clavicular joint direction by an actual directional contact support
plus a normal AC joint target. Sample the distal 40% of the generated
clavicle surface and centerline, intersect rays against the local
acromial field in a bounded 24-mm search, refine the last inside
intersection and retain the maximum required offset. The compact
profile cache is keyed by source geometry, never by object position.
The earlier fixed plate-radius allowance alone still left real
interpenetration, so it was not accepted as a solution.
[151 normal adult radiographs, Petersson 1983 Table 1](https://doi.org/10.3109/17453678308996596)
report mean integral space3.1±.8 mm (M3.3±.8, F2.9±.8),
use 3.3 M / 2.9 F as the source-conditioned neutral reference. [30 healthy MRI controls](https://pmc.ncbi.nlm.nih.gov/articles/PMC8895195/)
narrowest point3.51±.58 is an independent modality comparison.
The acromial angle is not an actual measured contact facet, so
the directional support is a projection prior and is tested on
actual triangles, not advertised as precisely measured posture.
The resulting landmark-to-clavicle reference offset is ~13.3 mm
M / ~12.3 mm F in the neutral controls; this is not AC surface
separation. It exposes the original scaffold registration residual,
not a source-measured shoulder-width change.

## Implementation and testing

Both humeral epiphyses are now actual generated surfaces
attached to the one 5-station calibrated shaft using independent
open-loop zipper seams. One component, one solid, no duplicate
closed caps, no separate template meshes or engine dependency.
GT/LT, cortex, neck and groove are contained in the same proximal
implicit patch as the asymmetrical head, while elbow surfaces and
positions from package 14 are retained. The actual shaft center
is offset, and the source HML, HEB and all original 5 independent
section diameters are preserved. The body UI displays SI/AP chord
and head thickness.

Six adult shape configurations on both sides, 12 full humeral
solids, topology Euler2, opposite edge winding, positive signed
volume, minimum doubled triangle area 2.963e-5 mm².
Actual pole/four neck-rim witness vertices within 1.054 mm of
analytical targets; groove floor <=.695 mm; exposed GT and
LT anchors <=.856/1.106 mm. These are generator consistency
errors, not patient prediction accuracy.
Final independent shoulder assembly witness:
```
node tools/anatomy/export_shoulder_witness.mjs | python tools/anatomy/check_elbow_contacts.py
```
Candidate vertex-to-triangle distances and sampled vertex-in-solid
checks on three actual bones. Six adult neutral profiles: 337,740
sampled vertices, no penetrations. Candidate humerus–scapula
distances 4.427–4.463 mm, humerus–clavicle 14.408–18.836 mm,
scapula–clavicle 1.715–2.412 mm. The latter are local Euclidean
candidates rather than the projected integral radiographic mean.
No all-triangle or motion proof is claimed. Full local rig, mesh
and anatomy regression after the final contact correction: 32/32 tests.

Remaining: exact CT-calibrated coupled scapular/humeral coordinate
registration, glenoid surface shape/radii and cartilage, acromial
facet inclination, exact shaft neck-section trajectory, tuberosity
insertion scars, all dynamic glenohumeral/scapulothoracic kinematics.
No claim of medical or surgical fitness. All source values are
factual numerical observations with attribution; no raw rows,
subject scans, source meshes, protected figures or large assets
are redistributed.
