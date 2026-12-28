# Craniofacial calibration, package 1 (adult human)
Base: feature/anatomy-v19, a942266f268468eb9b74c4bd9b8f45d5fb5a69d4.
Retains V19 muscle geometry; no imported mesh or new runtime dependency.
This is a measurement-conditioned procedural generator, not a medical model or a
claim that all named bones/landmarks are physically accurate.

## Evidence
Howells WW (1973, 1989, 1995), [University of Tennessee dataset and citation terms](https://volweb.utk.edu/~auerbach/HOWL.htm).
The author's distributor permits research download and requires citation; the raw
files are not redistributed here. `Howell.csv` contains 2524 crania (1368 M, 1156 F);
although the page describes 28 populations, its actual current CSV encodes 30
distinct PopNum/Population samples (including two small Maori groups).
`HowellTest.csv` contains 524 additional specimens, intentionally heterogeneous:
some have abnormal conditions/uncertain sex, so this is an external stress test,
not a modern representative clinical cohort. Sex is the observer's estimate.
The data are historical dry-bone caliper measurements, not soft tissue or CT.
Checksums, row counts, coefficients, intervals, and errors are in
[cranial-fit.json](cranial-fit.json). To reproduce, take the original CSV links
from the cited page (not a mirror), then:
```
python3 tools/anatomy/fit_cranial.py Howell.csv HowellTest.csv docs/anatomy/cranial-fit.json --runtime src/cranialFit.ts
```
No training specimen, skull mesh or personal data is embedded in the studio.
Measurement nomenclature follows Howells and [CoRA measurement definitions](https://docs.coracore.org/en/latest/forensics-anthro-guide/measurements/).

## independent controls and measured targets
The existing breadth/vault/length sliders control XCB (max cranial breadth),
BBH (basion-bregma height), GOL (glabella-occiput length), independently in mm.
Mapping [-1,0,+1] to within-profile empirical 5th/50th/95th percentiles:

| profile | XCB | BBH | GOL |
| --- | --- | --- | --- |
| male | 128 / 139 / 151 | 124 / 134 / 146 | 170 / 183 / 195 |
| female | 124 / 134 / 146 | 119 / 128 / 139 | 162 / 175 / 186 |

These are sample percentiles, not hard anatomical bounds and not predictions
of sex. Combinations may be rare. The other identity controls remain explicitly
unfitted unless described below. For each target below the candidates are
within-profile mean, single-axis proportional scaling about its training mean,
and three-axis least-squares with profile-centered intercept. Select minimum
RMSE using held-out PopNum groups only, then refit on all main records. Raw
external data are evaluated but never used to select or fit the regression.

| target | meaning | selected | group-CV RMSE mm (axis baseline -> selected) | external RMSE mm (axis -> selected) |
| --- | --- | --- | --- | --- |
| OBB | orbital breadth (left, oblique) | linear | 2.52 -> 1.71 | 2.55 -> 1.88 |
| OBH | orbital height | linear | 2.47 -> 2.14 | 2.83 -> 2.36 |
| DKB | medial interorbital span | mean | 2.63 -> 2.37 | 2.56 -> 2.45 |
| EKB | external biorbital span | linear | 5.70 -> 3.38 | 5.63 -> 3.92 |
| ZYB | bizygomatic breadth | linear | 6.67 -> 5.18 | 6.68 -> 5.51 |
| NPH | nasion-prosthion distance | linear | 5.05 -> 4.55 | 5.86 -> 4.77 |
| NLB | bony nasal breadth | mean | 2.67 -> 2.29 | 2.79 -> 2.70 |
| NLH | bony nasal height | linear | 3.61 -> 3.21 | 4.01 -> 3.30 |
| BPL | basion-prosthion distance | linear | 5.28 -> 5.09 | 5.60 -> 5.74 |
| BNL | basion-nasion distance | linear | 4.12 -> 3.43 | 4.69 -> 4.11 |

Do not interpret regression as biological causation (correlation only).
The BPL external stress test is slightly worse than axis scaling; this is
reported, not hidden. Selection used only held-out main study groups. Residual
quantiles retained as uncertainty, not guaranteed population bounds.
The midface normalized slider applies held-out BPL residual p05/p95 on top of the
conditional estimate. It moves the maxilla and its attached buccinator and lips.

## geometry wiring and remaining gaps
- XCB scales the vault proxy radius exactly on its unwarped width. BBH/GOL
  scale existing skeletal geometry against documented reference values, but
  these are *not* exact global mesh dimensions. Separate bregma/occiput
  geometry and an independently defined cranial frame are still required.
- Orbital projected width = (EKB - DKB)/2, center separation = (EKB + DKB)/2;
  assumes symmetric coplanar rims. OBB is retained separately, not equated with
  this projection. OBH sets rim height. True 3-D orbit depth/orientation and
  globe dimensions lack data here and retain engineering priors.
- Nasion, basion, prosthion are constrained by the triangle of BNL/NPH/BPL.
  With nasion at its existing proxy location, orient basion along the old
  reference direction (not measured). Solve the triangle exactly by cosine
  rule, choose the inferior prosthion intersection, then place the maxilla and
  alveolar/mouth anchors relative to it. This yields exact distances for those
  named landmarks without stretching a surface; local attachment offsets are
  still proxies. Lower mandible is not fitted by this source.
- ZYB drives the lateral zygoma target minus the radius of its procedural
  bone cross-section. Exact surface-wide zygion identity needs separate bone
  surfaces. NLB/NLH and OBB remain reported measurement targets; mapping them to
  full nasal/orbital cavity construction is future work.
- No joint-motion data, tissue-thickness calibration, or complete individual
  osteological fields here. Do not silently replace them with these regressions.
- CPU test baseline V19 had 2/4 failing tests: center of anisotropic muscle
  field is not a size witness (constant tendon metric), old 6 mm head grid
  produced detached eyelid fragments. Correct test probes zero-boundary movement;
  runtime retries invalid coarse skin at 3 mm on the same fields, no polygon
  removal. Local calibrated case at 3 and 2 mm both yielded one component.
- Local Node 24 verified the anatomy suite 5/5 including 162 combinations of
  coupled dimensions/pose-independent exact distances, 12 QA head cases and GLB
  round-trip. Rig and mesh tests 14/14; browser build and portrait initially
  require existing dependencies. Frozen lockfile restored from
  55f23a1dd9fd22762206312506fc67c62b91ccd4 (identical package manifest before
  this test-script change); CI will exercise actual browser build and type check.

Package 21 supersedes the early solid orbital/maxillary field limitation: see [CRANIAL_CAVITIES.md](CRANIAL_CAVITIES.md) for actual apertures, condylar surfaces, MAB/ZMB source fits and remaining limits.
