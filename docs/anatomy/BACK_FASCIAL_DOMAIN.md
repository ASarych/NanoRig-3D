# P55 candidate: continuous posterior paraspinal fascial domain

Current P53/P54 actual lumbar deep geometry retains the regional MRI
volume and most cortical contact improvements, but the old radial
fascial surface followed a 25-ray cross section at 8-mm axial stations.
The lateral limit was independently selected by the farthest current
paraspinal ray. Where a component starts or ends, another radial ray
can suddenly become the farthest and cause a horizontal band. On the
same actual P53 saved y/x rays, x45-mm fascia matched 3-mm-triplet
sagitta P95 was 16.07 mm (after P52's 9.99), despite the underlying
deep support improving 25.76→15.17 mm. Fascia is a shared load-bearing
cover, not the epimysium of each separate irregular muscle.

Primary evidence and limits:
- Schuenke et al., J Anat 2012, [DOI 10.1111/j.1469-7580.2012.01517.x](https://doi.org/10.1111/j.1469-7580.2012.01517.x): 12 embalmed specimens
  (4M/8F, mean age 84.1±11.9), 27 axial slabs from three women,
  37 axial MRI sequences, 449 images/898 margins; nine additional CTs.
  The continuous paraspinal retinacular sheath spans spinous to
  transverse processes, is distinct from QL and superficial lamina,
  and merges with abdominal aponeuroses laterally. Fat-filled LIFT
  between laminae varies by level. The current package does not model
  the anterior compartment or LIFT volume separately.
- Barker and Briggs 1999 [DOI 10.1097/00007632-199909010-00002](https://doi.org/10.1097/00007632-199909010-00002):
  21 cadaver thickness observations found no macroscopic segmental
  thickenings; another 20 assessed superior fascial continuity. This
  supports avoiding a numerical band at every vertebral level; it does
  not imply that actual thickness is spatially constant.
- Bogduk and Macintosh 1984 [PMID 6729580](https://pubmed.ncbi.nlm.nih.gov/6729580/),
  10 adult cadavers, and [PMID 12194001](https://pubmed.ncbi.nlm.nih.gov/12194001/)
  (two plastinated plus two gross specimens) support continuity of
  posterior lumbar fascial/aponeurotic tissues at midline/spinous
  attachment. Existing local L3 ultrasound 46 healthy adults (Pirri
  et al. 2023 [DOI 10.3390/diagnostics13081436](https://doi.org/10.3390/diagnostics13081436))
  retains measured 1.65±0.45 mm thickness there; constant extrapolation
  elsewhere is only a geometric prior. No images or source meshes copied.

The new posterior-only sheet uses actual generated triangle-plane
sections in world transverse x rather than a variable angular chart.
Its width contains actual ES/MF lateral extent; QL participates only as
an actual physical obstacle, not as a generator of the enclosed width.
Actual spinous cortex and generated PSIS position supply medial/caudal
registration. A shared geometric tension line bridges segmentation
component exits. The minimal concave posterior bridge across the bounded
paraspinal section is a numerical membrane prior, not a hull of the
entire torso. Axial relaxation uses the actual median intervertebral
spacing as a geometric length scale, preserving hard current tissue
supports; this is not a measured modulus, non-linear finite-element
model, population calibration or claim of movement fidelity. Normal
thickness correction remains independent of the skin and fat.

Witness planned: regenerate only this surface on saved actual P54
bones, discs and deep muscles; independent same-world 3-mm rays,
contact/topology and coverage against actual deep tissues. Full LD,
trapezius and calculated outer skin remain unverified under P55 until
an explicitly allowed later integration witness.

## P55 actual local witness and gap limitation

Source `fee1545a9480b451751aa6540853c6d969300810`. One fascia-only
actual calculation 43.357 seconds using unchanged saved P54 bones,
discs, and MF/ES/QL; no new skin. 114×63 physical chart, 2.145 mm
axial and ≤1.348 mm transverse; one closed 14364V/28724T component,
42.814 mL. Same-world 3-mm triplets at x1/15/30/45/59 mm P95 sagitta
5.27/1.75/1.53/16.07/0.88 → 1.68/0.78/0.66/1.45/0.39 mm. At the
same rays, 25 previous deep-tissue exposures >0.1 mm → 0; max
exposure 17.60→0 mm. Independent MF/ES contact 7/560→2/560 max
0.242 mm; sacrum 1→0. These are sampled, not proof of exact disjointness.

The new concave roof solves a real continuity failure, but its bridge
can be excessive. At x45 and x59 median outer fascia/deep distance
14.60/17.02 mm. Across 1249 sampled 3×3-mm matched rays, median
10.35 mm, P95 36.24 mm, max 64.39 mm; estimated positive bridge
integral 148.72 mL on this left posterior region, including the
fascia itself. This is geometric free volume, not measured adipose
or evidence of a physiological fascial separation. On 1359 rays the
new fascia remains inside the historical P51 exterior, but that old
skin is not a new integrated preview. P56 must reduce free volume
under actual hard constraints while retaining useful curvature;
P55 is a locally checked geometric improvement, not a clinical
fascial-packing or exterior-appearance acceptance.

## P56c slack-aware fixed Cartesian domain (local accepted tradeoff)

P55's convex roof is no longer a hard anatomical volume. P56c uses
world-x step 1.35 mm, a variable-width active mask, local actual
triangle-section targets and hard actual support. Numerical convex
Dykstra projections onto box constraints and linear three-point
physical curvature half-spaces minimize target deviation with no
variable-width neighbor interpolation. The geometric curvature
limits 1.5 mm axial/2.0 mm transverse per 3-mm triplet are engineering
shape criteria, not measured biological stiffness. The actual run
used all 1000 projection iterations; remaining chart residuals
2.023/2.522 mm are retained in the receipt, not called convergence.
Two rejected earlier formulations are recorded: P56 nonfinite
near-zero-weight amplification, P56b finite but actual severe
surface bands and protrusions. Their shapes are not used.

Source `d5e10335a32394024e0ebce2c23692a6377db15b`; one actual
fascia-only calculation 50.972 s on unchanged P54 support. Actual
11002V/22000T, one closed component, volume 54.027 mL. 1249 matched
physical 3×3-mm rays: outer fascia/deep bridge median 10.350→6.135 mm,
positive bridge integration 148.716→107.809 mL (−27.5%), P95
36.235→32.829 mm. x45/x59 median distance 14.60/17.02→9.08/11.27 mm.
Same 3-mm triplets x1/15/30/45/59 P95 1.529/2.063/1.807/2.208/1.811
mm; P53 x45 was 16.069 mm. Zero sampled deep posterior exposures;
one ES sampled contact/280 max 0.420 mm, other focused fascia pairs
zero sampled penetration. No new fascia point outside historical
P51 skin on 1366 rays. This is not measured biological filling
or a new exterior result. The current remaining free bridge can
still be excessive; the next informative step is a single integrated
engineering preview of actual recalculated skin on the new source,
not further unbounded local formula variations.
