# Acceptance and regression
Pin commit and exact source files, environment, grid spacing, seed, parameter set and elapsed time. Run local CPU QA before publishing claims; save transient renders and machine-readable metrics. Compare neutral, wide, long, paired vault, ridge, older, jaw+midface, narrow/wide jaw; add extremes and combined controls, blink 0/.5/1, pose and resolution convergence.
Check finite fields, closed manifold surfaces, no unintended detached solids, bone/tissue attachment consistency, globe clearance, joint limits, anatomical landmark distances, volume continuity and parameter sensitivity. Distinguish connected solid components from boundary shells of intentional cavities using volumetric labeling and exterior flood fill. Inspect shaded front/profile/three-quarter renders and internal cross sections, not just vertex scatter. Topology pass alone is insufficient. Validate against sourced anatomical ranges before claiming realism.
Known status: V16/17 preliminary local reconstructions were not exact checked-out sources; V17 reported extra surface components, cause unresolved. V17 not accepted. No engine integration or full-body validation established. Do not publish generated meshes/screenshots to repository. Next gate: exact-source baseline, separate fat field, bone landmark correction and cavity classification.

Current calibration branch: exact-source V19 CPU baseline failed two tests. See [CALIBRATION.md](CALIBRATION.md) for the corrected zero-boundary test, adaptive refinement and held-out validation. Topology is not anatomical validation.

Postcranial validation: 54 dimension combinations and 432 individual long-bone meshes, exact measured extent/midshaft dimensions and closed topology, not independent anatomical surface realism. See [POSTCRANIAL.md](POSTCRANIAL.md).

Pelvis: 108 hip-bone meshes with exactly one connected through-hole, six closed sacra, dimensional landmark consistency; see [PELVIS.md](PELVIS.md).

Ankle: fitted source two-sphere CT geometry and real distal epiphyses,
36 solid topology witnesses; 142,198 ankle-region and 108,552 full-foot
sampled vertices without penetration. Bounds, cross-cohort residuals,
stature discrepancy and limitations: [ANKLE.md](ANKLE.md).

Tibial plateau: actual intercondylar peaks, articular saddle, independent
AP dimensions and medial bowl; complete TML source endpoint definition.
450,018 sampled knee-region vertices without penetration; projected and
actual joint gaps remain separately reported in [TIBIAL_PLATEAU.md](TIBIAL_PLATEAU.md).

Wrist and distal forearm: independent radius/ulna articular surfaces,
styloid and volar/dorsal rim, true differential distal length and
registered proximal carpal row. The measured cross-protocol residuals
and independent contact witness are in [WRIST.md](WRIST.md).
After the plateau registration update, an independent repeated ankle
witness also checked 339,514 sampled vertices without penetration.

Sacrum and coccyx: [SACRUM_COCCYX.md](SACRUM_COCCYX.md).
The actual sacral neural geometry is generated from a single connected
envelope, with 16 foramina, canal and hiatus (Euler -32); the coccyx
has separate Co1 and fused Co2–4 geometry. The whole-body
[ASSEMBLY.md](ASSEMBLY.md) screen identifies still-unresolved
articular overlap in 32 pairs of each neutral sex profile. Do not
interpret the local manifold tests as completion of the global model.

Package 20: static assembly screen reduces 32 to zero credible
penetrating pairs in *each* neutral sex profile (120,335 sampled
vertices across the same protocol). SIJ and vertebral surface
registration, rib head/neck, SC, CMC and shared sternum plane
are in [ARTICULATION.md](ARTICULATION.md). This is not a
clinical or dynamic collision guarantee.

Local package-20 regression: 32/34 full CPU checks initially passed.
The remaining two strict mirror-symmetry checks detected sub-micrometre
SC triangulation discretization differences propagated into the hands.
A canonical reflected SC registration corrected the geometry without
loosening either tolerance; both affected checks then passed (972 hand
solids, original extent/link tolerances retained). Full CI still checks
the corrected immutable tree.

Package 21: the 8 affected existing/new head QA groups passed in
local runs. An independent breadth-only topology failure was traced
to two unsupported medial nose-root fragments; connected the actual
support before carving, then reran both strict production cranial
tests (2/2, including six breadth-only skulls and both maximum-open
mandibles). Six final combined cranial profiles: 12 connected
manifold meshes, no opposite-bone field penetration < -0.15 mm.
The full body audit with the two independent head objects also
remains zero credible penetration candidates in M/F (121,083
sampled actual vertices). Details and reproducers are in
[CRANIAL_CAVITIES.md](CRANIAL_CAVITIES.md) and [ASSEMBLY.md](ASSEMBLY.md).

Package 22: [SOFT_TISSUE.md](SOFT_TISSUE.md) adds the actual
bone-conditioned neutral tissue preview (126 named muscle bellies,
234 tendon meshes, regional fat shells and one connected body skin
surface in all four tested profiles). Source provenance, held-out
prediction errors, generated mesh checks and outstanding shoulder
packing/external girth residuals are recorded separately. The previous
P21 cranial and skeletal geometry is unchanged.

P23: [SOFT_TISSUE.md](SOFT_TISSUE.md#p23-correct-surface-coordinate-provenance)
documents the actual-render-discovered cervical coordinate bug and
its correction. All four repeated body skin and fat meshes are each
one closed component; sampled external muscle residual maximum
decreases 39.04 → 5.06 mm. The new regression constrains the
maximum cervical body-envelope Y and both tissue-interface topologies.

P24 independent cartilage verification and remaining anatomical gaps:
[CARTILAGE.md](CARTILAGE.md). Sampled contacts and manifold topology are
separate from clinical morphology or dynamic validation.

P25: [SKIN_SURFACE.md](SKIN_SURFACE.md) and
[skin-p25-witness.json](skin-p25-witness.json) record independent
measured regional thicknesses, neutral skin/fat topology, residuals
against external measurements, and same-body cartilage/adiposity
controlled tests. Significant shape/packing residuals are open.

P26 actual lower-limb source sections and independent body-field
separation probes: [MUSCLE_PACKING.md](MUSCLE_PACKING.md).

P27 body-conditioned trunk muscle generation and independent chest measurement: [TRUNK_SURFACE.md](TRUNK_SURFACE.md).

P28 head skin, source muscular packing and cartilage source geometries: [HEAD_SURFACE.md](HEAD_SURFACE.md).
