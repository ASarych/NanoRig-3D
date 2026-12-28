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
