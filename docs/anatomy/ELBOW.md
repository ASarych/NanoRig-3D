# Elbow anatomy and registration (calibration 14)

## Evidence and scope

The old humerus and radius terminated in pointed axial caps; the generic
proximal ulna overlapped the humerus. This replaces all three local bone
surfaces with individual source-conditioned articular geometry. Distal
humeral trochlear ridges and groove, capitellum, medial/lateral epicondyles,
three fossae, radial head/dish/neck, and proximal ulnar olecranon/coronoid
and trochlear/lesser sigmoid notches are procedural geometry. No source
scan, mesh, image, individual record or protected expression is copied.
Published factual numeric observations are cited. The existing Goldman
HML, HEB, HHD, RML and midshaft calipers, Bertsatos periosteal-equivalent
shaft sections, length-conditioned ulna and stable skeletal bindings
remain independent. Distal radius/ulna and shoulder epiphyses are still
limited; dynamic flexion/pronation/contact is not calibrated.

### Humeral epiphysis

[Yang et al. 2024, BMC Musculoskelet Disord](https://doi.org/10.1186/s12891-024-07858-4),
CC BY, 80 independent adult CTs (45 M, 35 F), Table 2. These are
sex-group reference measurements, not individual predictions:

| parameter mm | male mean ±SD | female mean ±SD |
|---|---:|---:|
| articular width W | 47.10±2.63 | 40.88±2.66 |
| capitellum width CW | 18.64±1.78 | 16.25±1.57 |
| capitellum height CH | 22.25±1.77 | 19.62±1.24 |
| capitellum depth CD | 11.45±1.01 | 10.04±.87 |
| medial trochlear height MTH | 25.23±1.79 | 22.12±1.91 |
| groove height TH | 17.57±1.70 | 15.43±1.60 |
| lateral trochlear height LTH | 19.72±1.97 | 17.60±1.52 |
| trochlear depth TD | 17.22±1.68 | 15.08±1.58 |

Set k=HEB/Goldman neutral same-sex HEB; multiply local dimensional
group means by k. This is explicitly a cross-cohort shape transfer,
not a regression on Yang's individuals. TW = W−CW; the source's
separate TW matches exactly at rounded group means. CD and TD are
projected cross-section definitions, used as AP shape proxies
(cap radius and trochlear section diameter respectively); they
are not evidence of a constant true radius over the joint surface.

[Wang et al. 2026, Scientific Data](https://doi.org/10.1038/s41597-026-07609-1):
201 healthy elbows, age 16–86, 1 per individual; source Table 1:
H1 distal shaft angulation 9.3±2.3°, H2 vertex-to-distal tip
70.1±9.0 mm, H3 articular width 41.8±3.4 mm (range 33.9–50.1).
Use H1/H2 to estimate anterior shift
`tan(H1)*(H2−distalOffset)` of the articular centers; the
transition back to the original longitudinal shaft frame is a
geometric curve, not a patient-specific shaft angle fit. The neutral
model articular widths 47.10/40.88 are compared with their pooled
41.8 (do not mix group/pooled quantities to claim error).
Their [raw archive](https://doi.org/10.5281/zenodo.20305534)
is CC BY 4.0, individual measurement XLSX embedded in archives.
The API returned HTTP 403 when examined. Full CT collection is not
needed or downloaded; no subject-level validation from this source
is claimed.

Independent [Desai et al. 2014](https://pubmed.ncbi.nlm.nih.gov/24560468/)
50 unpaired cadaveric CTs: capitellum width17±2, height23±2;
trochlear width22±3, height18±2 (different delineation).
[Giannicola et al. 2017](https://pubmed.ncbi.nlm.nih.gov/28131685/):
39 healthy people/78 bilateral MRIs, bone ridge/groove diameters
25.1/21/16.9 and capitellum 19.6; cartilage thickness .4–1.8 mm,
not correlated with bone dimensions. Compare separately; sex,
cohort, imaging definitions differ.

### Radial head and matching

[Leclerc et al. 2013](https://doi.org/10.1016/j.jse.2013.06.014)
50 native healthy cadaveric CT elbows:
CAP-TROCHridge mean23.0±2.1, CAPwidth18.4±1.4; Dmax24.7±2.3,
Dmin23.5±2.3; r=.90 for each head diameter versus CAP-TROCHridge.
Use direct forward OLS from reported moments:
```
ridgeDistance = CW + (23.0−18.4)*k
Dmax = 24.7 + .90*2.3/2.1*(ridgeDistance−23)
Dmin = 23.5 + .90*2.3/2.1*(ridgeDistance−23)
```
The first relation transfers the **group** difference of the measured
landmarks; the next two are source within-elbow OLS with approximate
training residual SD 1.00 mm, not holdout. The exact lateral trochlear
ridge is placed at the measured same-side distance from the lateral
capitellum edge. Air/bone gap is not substituted for cartilage.

The same source dish diameters18.2±1.9 and16.8±1.7 give group ratios
18.2/24.7 and16.8/23.5; no dish regression was available.
[2001 radial head anatomy](https://pubmed.ncbi.nlm.nih.gov/11733125/)
height10.14±1.38, diameter23.36±1.14, concavity depth1.92±.32;
transfer via Dmax/23.36. [Reddy et al. 2023](https://doi.org/10.7759/cureus.41170),
fresh cadavers, CC BY, Table 1: average left/right sex-specific
external proximal neck diameters 13.90 M/11.515 F, head AP diameter
24.24 M/20.18 F, pooled neck length11.44±2.50. Transfer group
ratios using Dmax / source sex AP mean for neck diameter and length.
Use lateral/medial head asymmetry only as unimplemented comparison.
No radioulnar axis rotation inferred from these aggregate means.

Independent [78 MRI elbows/39 healthy people](https://pubmed.ncbi.nlm.nih.gov/26410345/)
native maximum/minimum bony diameter22.2/21.5 mm vs including
cartilage24.0/23.2 mm. These are **not** the same quantities.
[40 CT radii](https://pubmed.ncbi.nlm.nih.gov/14982349/)
circular diameter20.5±1.9, external neck14.7±1.0, head thickness12.9±1.4,
dish depth1.5±.4; regional and definition-qualified comparison.
[39 subject bilateral MRI equations](https://pubmed.ncbi.nlm.nih.gov/33722472/)
show same joint relationship with average residual <1 mm but include
cartilage; do not mix coefficients with bony calipers.

The generated proximal radius is an elliptical radial dish of measured
diameters/depth with rounded outer edge, separate physical neck and
shaft transition. The minor head axis is ML and major AP, an explicit
orientation prior. The forearm starts from the actual lateral
capitellar center, not the nominal central elbow pivot:
```
support = sqrt(sum((ellipsoid_axis_radius*forearm_direction_component)^2))
radiusCenter = capitellumCenter + forearmAxis *
               (support + bonyGap + radialOffset − dishDepth)
```
Use bonyGap=2.8 mm as a neutral default (not a direct humeroradial
population mean), compatible with cartilage references and checked
on actual triangles. RML stays exact; wrist and hand follow that
actual relocated radial axis. Nominal shoulder and elbow control
origins continue to drive the existing upperArm/forearm binding.

### True humeral fossae

Olecranon (posterior) reference width22.32±2.7 and depth6.73±1.3
[54 dry adult humeri](https://dergipark.org.tr/en/pub/sdusbed/article/863592),
HEB56.66±4.8; vertical diameter16.98 pooled from
[100 dry Bangladeshi humeri](https://pubmed.ncbi.nlm.nih.gov/38557510/),
43/57 right and left. The latter's larger 13.1–13.4-mm maximum
depth differs in protocol; do not combine it with the 6.73 value.
Coronoid projected width13.07±2.28, length9.56±1.78, depth4.48±.81,
HEB58.38±4.41 from [50 dried bones with radiographic comparison](https://avesis.deu.edu.tr/yayin/422ee180-def7-4ccd-95dd-740852720d1b/investigation-of-distal-humerus-morphometry).
Scale these shapes by measured HEB/source cohort reference HEB, not
by stretching a mesh. The radial fossa has preliminary group
width9.32±1.16 and length7.34±1.01 from
[69 dry humeri congress abstract](https://icas2025antropolojikongresi.ankara.edu.tr/wp-content/uploads/sites/460/2026/02/ICAS_Ozet_Kitabi.pdf#page=128),
and depth2.06 mm from side means in
[300 dry humeri paper](https://www.jcdronline.org/admin/Uploads/Files/6525951f35a787.45261511.pdf#page=1).
This last reference is lower-confidence, cross-cohort geometry prior,
not individual calibration. Use k for radial-fossa shape transfer.

Each depression is subtracted from the actual source-conditioned local
surface. Find exterior surface AP intersection at the specified
center, and build an open elliptical concavity whose floor depth
is exactly the reference. Fossa centers and ellipsoid shape are
unmeasured geometry priors. Cortical wall remains connected. The
source depth and width definitions are not necessarily equivalent
to the model's local projection; no fossa-volume fit is claimed.
Real surface depths cannot be verified by calculating only the
parameter; tests also check actual mesh vertex near each floor.

### Ulnar olecranon/coronoid and notches

[25 dry ulnae](https://dergipark.org.tr/en/pub/sdutfd/article/819033)
mean total L251.02±16.23, L excluding trochlear notch223.49±15.52,
notch depth11.57±1.73, radial notch width18.5±3.38, height12.09±1.70.
Use measured ratios with UL/251.02 as projected lobe/window design
anchors. [35 cadaver arms](https://pubmed.ncbi.nlm.nih.gov/17027786/)
coronoid height15 mm (specific baseline definitions);
[20 cadaver CTs](https://pubmed.ncbi.nlm.nih.gov/24493097/)
proximal olecranon thickness17.8, coronoid-level AP thickness35.1.
These are reference outer-lobe axes, not individually fitted landmarks
or an exact notch chord fit. The restored bony C-shaped trochlear
notch is constructed from both source-conditioned lobes and the actual
humeral articular field with medial/lateral gap targets 2.8/3.6 mm
([50 normal radiographs](https://pubmed.ncbi.nlm.nih.gov/17482001/)),
not two overlapping separate solid caps. Changing humeral ridges
changes the generated ulnar concavity in the same rest coordinate
frame. The clearance threshold is on an approximate field; actual
triangle clearances are checked independently below.

[98 cadaver upper extremities CT](https://doi.org/10.1016/j.jhsa.2018.10.010)
lesser sigmoid notch height12±2, AP18±3, curvature radius15±0
(range15–16), deepest2.2±.4, externally rotated33±2°. Use a
proximal cylindrical concavity of curvature radius
max(15,Dmax/2+1.6), with source-conditioned height at least the
actual radial head height. This is physical concentric bony
clearance. Actual AP opening width/depth and notch orientation
retain shape discrepancies; the source angles/depth are comparative
references, not claimed to be matched by the neutral surface.
The 201 CT dataset U1/U2/U3/U4/U5 mean
5.4°/47.2 mm/12.9°/81.6 mm/25.5° provides an independent future
target for ulnar diaphyseal bending and olecranon-tip chord.
No altered section-centroid trajectory is credited as this measurement.

## Implementation and validation

The humeral spool and capitellar ellipsoid and epicondyles are real
connected implicit surfaces, with three subtractive fossae.
The upper-arm field uses the last measured diaphyseal ring as a
boundary. Olecranon and coronoid are connected implicit lobes
around the independent shaft and a carved trochlear joint.
Both local surfaces use the same reusable six-tetrahedral
epiphyseal extraction as the previously validated hip (1.5–1.6-mm
grid), actual single boundary loop and zipper seam. Radius uses
analytic rings with a concave central head, not an axial pointed cap.
All are generated without copied templates, extra runtime dependencies,
stored meshes or global resizing.

36 fully stitched surfaces, six adult control configurations, both
sides: one connected Euler-2 solid each, every edge exactly twice
with opposite winding, positive signed volume, no zero-area faces,
minimum doubled triangle area 2.964e-5 mm². Physical HEB residual
<.001 mm, actual nearest fossa floor vertices <=.766 mm.
Source radial head and dish dimensions, projected registration,
head axis/body/hand integration and 5 independent shaft stations
are retained. These are generator consistency results, not
patient prediction errors.

Independent three-bone geometry witness:
```
node tools/anatomy/export_elbow_witness.mjs | python tools/anatomy/check_elbow_contacts.py
```
NumPy odd/even vertex-in-closed-mesh on each pair, both directions;
SciPy nearest-vertex candidate selection followed by exact distance
from each candidate to every opposing triangle. This is candidate
vertex-to-triangle clearance (not exhaustive triangle-to-triangle
or motion proof). Six adult neutral configurations: 110,512 sampled
vertices, zero penetrations across all three pairs. Candidate distances
2.008–2.056 mm (humerus–radius), 2.832–2.963 mm (humerus–ulna),
1.581–2.363 mm (radius–ulna). These differ from construction
thresholds because the final surfaces and dish/ridge geometry are curved.
Full local rig, mesh and anatomy regression: 31/31 tests.

Remaining: individual source held-out calibration for the full
elbow, true curved ulna axis, notch chord depth and angle, medial
head-height asymmetry, radioulnar pronation/supination, native
articular cartilage, forearm radius shaft bow, distal radius and
ulna surfaces, shoulder head/neck/tuberosities, deforming soft
tissue. No claim of medical validity or unrestricted motion.

The independent wrist ulnar-variance constraint required a continuous
posterior proximal ulnar cortical wall, preserving the actual elbow
articular cavities. See [WRIST.md](WRIST.md) for the later coupled
elbow/wrist witness.
