# Muscle and tendon model
Record origin and insertion as bone-local landmarks, intermediate via points, fiber direction, resting length, cross-sectional profile, tendon lengths, activation and provenance. Generate volume by swept variable elliptical sections; preserve approximate volume during contraction, avoid bone penetration and impossible detachment. Recompute after skeletal changes and pose.
Head priorities: masseter (zygomatic arch to mandibular ramus/angle), temporalis (temporal fossa to coronoid process), medial/lateral pterygoids, buccinator (alveolar regions and pterygomandibular raphe to mouth corner), orbicularis oris (perioral fiber network), orbicularis oculi, facial expression muscles, cervical muscles. Facial insertions may terminate in skin or connective tissue. V17 uses tapered segments and ellipsoids; temporalis insertion at condyle is a known incorrect proxy, replace with coronoid landmark. Perioral ellipsoid is not a complete muscle ring. Body priorities: major trunk and limb muscle groups, tendon routing across joints. Numerical attachment coordinates and physiological ranges require source calibration.

## Implemented P22 neutral body prototype
The current source-conditioned implementation and numerical evidence are
in [SOFT_TISSUE.md](SOFT_TISSUE.md). Attachment sites, volume targets,
source selection, independent validation residuals and unresolved dynamics
are explicit. This supersedes only the prior missing body preview, not
the remaining head, tendon routing and activation requirements above.
