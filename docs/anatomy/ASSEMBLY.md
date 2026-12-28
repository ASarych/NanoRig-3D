# Neutral whole-body assembly audit

The parameter-driven local reconstruction checks do not prove that
individually generated bones fit each other. The first complete static
check is performed on the exact rest-preview geometry, not a set of
joint-center proxies. The CPU exporter reproduces the anatomical scene
coordinates (including head origin, pelvis origin, individual vertebrae,
sternum, ribs, both pectoral girdles and both hands/feet). There are 182
rendered bone objects including the fused coccygeal variants. This is
not a declaration of all 206 adult bones: the craniofacial bone field
combines multiple anatomical bones, separate cranial sutures and the
six auditory ossicles are not modeled, and segmentation/fusion counts
are not one-to-one with mesh-object counts.

Reproduce, with Node and Python NumPy:
```
node tools/anatomy/export_assembly_witness.mjs | python3 tools/anatomy/check_assembly_contacts.py
```
The screening checks all AABB-overlapping pairs; samples up to 160
eligible vertices per direction distributed through the mesh's actual
vertex order, applies a ray-parity inside test, and computes actual
nearest triangle distances for candidate interior vertices. Distances
under 0.05 mm are excluded from credible penetration counts. This is
not an exact triangle–triangle intersection or a dynamic collision test;
a no-hit pair is not proven disjoint.

## Initial package-19 baseline

| Neutral profile | Objects | Total vertices | Candidate pairs | Eligible vertices (pair-counted) | Sampled | Credible penetrating pairs |
|---|---:|---:|---:|---:|---:|---:|
| Male | 182 | 943,608 | 352 | 726,604 | 59,957 | 32 |
| Female | 182 | 846,496 | 351 | 662,675 | 61,510 | 32 |

All hits are in the compact [machine-readable receipt](assembly-p19-witness.json).
Largest witnessed depth in each group, mm:

| Articulation | male | female | Required next correction |
|---|---:|---:|---|
| L5–sacrum | 7.731 | 7.384 | Actual inclined endplate and facet registration, source disc dimensions |
| Sacroiliac joints | 6.409 | 3.745 | Shared auricular cortical surfaces and bony spacing |
| Costovertebral joints (all 24) | 3.789 | 3.909 | Actual rib head and transverse facet fit, not a nominal attachment point |
| Sternoclavicular | 2.352 | 2.747 | Real reciprocal medial clavicular/manubrial articulation |
| Index metacarpal–trapezium | 0.726 | 0.772 | Local shared CMC clearance without changing osteometric length |
| Manubrium–body sternum | 0.230 | 0.180 | Preserve nonpenetrating joint faces |

No coccyx-related sampled penetration was detected in either neutral
profile. No other credible pair was detected with this screening. The
remaining joint overlap is **not accepted as finished anatomy**; isolated
local joint passes and dimensional validation remain useful but must not
be substituted for this assembly-level gate. The next package addresses
the observed actual interfaces and reruns the same global screen.

## Package 20 corrected static screen

| Neutral profile | Objects | Total vertices | AABB candidates | Eligible (pair-counted) | Sampled | Credible penetration pairs |
|---|---:|---:|---:|---:|---:|---:|
| Male | 182 | 955,636 | 365 | 602,203 | 60,055 | **0** |
| Female | 182 | 856,630 | 367 | 530,227 | 60,280 | **0** |

The named assembly changes, primary sources, and candidate spacing
residuals are in [ARTICULATION.md](ARTICULATION.md). Complete results
are in [assembly-p20-witness.json](assembly-p20-witness.json), not
an assertion that all triangle intersections or dynamic positions
have been ruled out. The corrected source explicitly preserves
both the package-19 baseline and this independent result.

To reproduce the same screen including the optional candidate
triangle distances and the rib head-specific distances:
```
node tools/anatomy/export_assembly_witness.mjs | python3 tools/anatomy/check_assembly_contacts.py --gaps
```
The gap option needs SciPy as well as NumPy. Candidate gap estimates
are upper bounds from a limited selection of closest vertices;
they can overestimate the true triangle-to-triangle distance.

## Package 21: independent cranial solids

The previously combined craniofacial preview has become two separate
actual objects (cranium and mandible); the fine bone-only 2 mm grid
adds detail rather than changing the body mesh resolution. The same
global triangle-based screening remains zero credible penetrations.

| Neutral profile | Objects | Total vertices | AABB candidates | Eligible (pair-counted) | Sampled | Credible penetration pairs |
|---|---:|---:|---:|---:|---:|---:|
| Male | 183 | 1,133,094 | 368 | 644,398 | 60,571 | 0 |
| Female | 183 | 1,016,260 | 367 | 563,593 | 60,512 | 0 |

[Final receipt](assembly-p21-witness.json). See also the explicit
all-vertex separate jaw/cranium field screen and source metrics
in [CRANIAL_CAVITIES.md](CRANIAL_CAVITIES.md). This does not resolve
dentition, dynamic TMJ translation or complete skull sutures.
