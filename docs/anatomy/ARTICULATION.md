# Whole-body articulation corrections (package 20)

The package-19 whole-body baseline found 32 credible penetrating pairs
in each neutral sex profile. Isolated anatomical dimensions and closed
local topology were already checked, but those are insufficient for
assembling an adult skeleton. This package changes the joint surfaces
and rest registration while retaining independent osteometric targets.

## Sacroiliac joint

[288 asymptomatic pelvic CTs](https://pubmed.ncbi.nlm.nih.gov/9817091/),
young-adult mean SIJ spacing 2.3±0.4 mm, older-adult mean 1.9±0.2 mm.
The neutral generator uses the younger adult reference; no age-specific
cartilage model is claimed. The actual transverse support of the
generated sacrum is calculated from its independent extent, sagittal
contour and S1 cap. For each adjacent posterior iliac section, sample
the Euclidean 2.3 mm offset of that cortical support at the section
and surrounding sagittal points. The medial ilium follows that
support, and its original wall thickness is retained; the correction
vanishes outside the adjacent actual sacral envelope. BIB, ASIS–PSIS,
acetabular H-point and femoral dimensions are not moved. This is a
sampled geometric gap construction, not clinical SIJ cartilage
segmentation or a dynamic load/contact model.

## Lumbar and thoracolumbar endplates and facets

[700 pathology-free young adult CTs](https://pmc.ncbi.nlm.nih.gov/articles/PMC11700277/),
350 M/350 F, Table 4, adjusted sex-specific anterior/middle/posterior
disc-space means in mm:

| disc below body | M A/M/P | F A/M/P |
|---|---|---|
| L1 | 6.48 / 6.86 / 3.25 | 4.89 / 6.36 / 2.98 |
| L2 | 7.23 / 8.19 / 4.21 | 5.83 / 7.61 / 3.82 |
| L3 | 8.32 / 9.13 / 4.88 | 7.12 / 8.53 / 4.44 |
| L4 | 9.82 / 9.62 / 5.04 | 8.69 / 8.99 / 4.73 |
| L5 | 11.14 / 8.21 / 3.83 | 10.38 / 8.07 / 3.77 |

[Machino et al. 2022](https://doi.org/10.22603/ssrr.2021-0187),
627 relatively healthy recumbent neutral radiographs (307 M/320 F),
Tables 4–5 all-decade means for T10/T11 through T12/L1:

| disc below body | M A/M/P | F A/M/P |
|---|---|---|
| T10 | 6.6 / 6.9 / 4.5 | 5.8 / 6.1 / 4.5 |
| T11 | 7.5 / 7.5 / 5.0 | 6.4 / 6.8 / 4.9 |
| T12 | 8.8 / 8.3 / 4.9 | 7.2 / 7.4 / 4.9 |

The two measured FAA superior S1 body edge points now define
the actual inclined endplate. The next lower plate of L5 is positioned
along its normal by the source central disc height. Rotate the next
independently generated vertebra so the inferior endplate's own
anterior/posterior wedge plus the source disc edge contrast are
consistent. The relative disc inclination is
atan2(A−P, mean adjacent endplate AP chord), not a height scale.
Propagate L5 through T10 with the actual upper plate center and
direction of each independently dimensioned vertebra. The central
reference and edge *contrast* are exact construction conditions,
but the three measured heights do not generally lie on a straight
line: the flat source-conditioned endplate approximation cannot
match all A/M/P simultaneously. Source nonlinear endplate concavity,
independent CT pose, and facet orientation remain separate.
Above T10, transition the pitch gradually across T9–T6 as a
neutral-pose prior, preserving central disc separation along the
previous endplate normal, then use the existing translated thoracic
AP curve. No artificial stretching to a target body height.

[Asymptomatic 3-D lumbar facet cohort](https://pmc.ncbi.nlm.nih.gov/articles/PMC3685171/)
level means L1/2–L5/S1: 1.58, 1.84, 1.88, 1.95, 1.63 mm.
[Tiwari et al. 2020](https://pmc.ncbi.nlm.nih.gov/articles/PMC7954162/),
63 CT patients / 1512 facet measurements, Table 5 asymptomatic
thoracic level-specific means (T1/2–T12/L1): 1.183, 1.265, 1.187,
1.011, 1.239, 1.364, 1.404, 1.411, 1.398, 1.470, 1.306, 1.311 mm.
Use these as local field margins at the actual reciprocal posterior
facet surfaces of the lower bone, never through the anterior
vertebral body or central neural canal. The S1 superior facets are
generated against the actual L5 inferior geometry using 1.63 mm.
The fields are not exact Euclidean SDFs; actual candidate distances
and penetration screens are separate evidence. Surface orientation
and contact patch area are still insufficient for dynamic biomechanics.

## Rib–vertebra articulation

Holcombe's independently fitted intrinsic curve, endpoint span and
demographic PH/LS/BH remain unchanged. The prior nominal rib head
anchor penetrated the adjacent vertebral body and transverse process.
A long straight proximal tangent also allowed reverse penetration
between endpoint rings. Subdivide that already solved centerline
at ≤3 mm along long intervals, preserving the entire centerline and
actual endpoints. Register the complete proximal tube including
nearby face centroids against the adjacent same/upper/lower
vertebral fields. Search bounded lateral + sagittal rigid translation,
selecting minimum displacement with a near-head support preference;
a lateral-only registration disassociated the head by several mm
when clearing the transverse process and was rejected. Apply the
common bilateral solution, preserving local source curves and
angles. The 1.2 mm field construction clearance and head support
penalty are **not** measured costal cartilage spacing or a fitted
rib-head/costotransverse joint surface. The anatomical differences
between typical two-facet heads and first/tenth/eleventh/twelfth
single-facet heads still need matched landmark measurements.
[Beyer et al. 2020](https://doi.org/10.1007/s12565-020-00544-0)
provides level-dependent facet orientation evidence, but individual
paired rib–vertebra surfaces are not available in this package.

## Sternoclavicular, sternal and CMC interfaces

[12 healthy upright 4-D CT volunteers](https://pubmed.ncbi.nlm.nih.gov/37406603/):
mean closest sternoclavicular distance 2.2±1.1 mm during arm elevation.
Use it as a neutral target proxy, not a neutral-standing exact source.
The actual manubrial triangle surface and exact point-to-triangle
distance plus independent ray parity register the proximal clavicle,
translating the independent clavicle and attached shoulder rigidly
without changing chord, local curvature, scapular or humeral geometry.
A generic ellipsoid field erroneously produced ~5.65 mm actual gap,
so that approach was rejected. A canonical left-side registration is mirrored onto the right, because
the neutral cohort supplies symmetric dimensions: independent mesh
triangulation had introduced a 0.00045–0.00056 mm artificial whole-arm
asymmetry. The source-constrained candidate
closest gap after the exact triangle registration is 2.200 mm M/F
(no sampled penetration). The actual reciprocal SC saddle geometry
and cartilage/disc remain to be further modeled.

Manubrium and sternal-body terminal faces now share the actual
bisector plane through their measured angular joint midpoint.
The independently measured segment lengths and angle are unchanged;
the two terminal surfaces share the same joint boundary rather
than crossing at different planes. Cartilage/fusion is not inferred.
The trapezium–index MC overlap found by the global audit is removed
with a facing support plane calculated from the actual independent
MC2 bone mesh. The 0.5 mm CMC local margin is a construction prior;
the metacarpal's source length, cross sections and linkage are
unchanged, and carpal extent loss remains explicitly reported.

## Validation


The final independent whole-body screen uses the same penetration
protocol as package 19, with cached AABBs and optional separately
reported candidate distances. The neutral male and female profiles
both have zero credible sampled penetrating pairs (previously 32
each). The sampled vertex counts are 60,055 / 60,280, with 365 /
367 overlapping AABBs. Raw geometry contains 955,636 / 856,630
vertices. All 24 same-level rib–vertebra candidate nearest distances
remain 1.182–2.298 mm (M), 1.190–2.295 mm (F); specifically at the
head ring/pole, 1.182–2.298 and 1.190–2.425 mm. Neither a complete
costal facet morphology nor a continuous dynamic contact proof is
claimed.

Independent candidate SIJ distance 2.112–2.115 mm (M) and
1.862–1.875 mm (F); L5/S1 candidate distance 1.630 / 1.842 mm;
S1–Co1 1.311 / 1.533 mm; Co1–Co2–4 0.798 / 0.956 mm;
trapezium–index MC 1.104 / 1.047 mm. Manubrium/body share a face,
so their candidate distance is intentionally zero without penetration.
The global limited closest-vertex candidate SC distances can
overestimate the true nearest triangle (e.g. male 3.628/3.814 mm);
the dedicated exact proximal-triangle witness is reported separately,
rather than equating different methods. Neighboring spinal
candidate gaps still range 1.4–7.25 mm; source facet contact area/
orientation and same-subject validation remain open.

Neutral stature discrepancy remains -34.79 mm (M) / -46.57 mm (F)
versus the independent femur-based stature reference. The change
arises from physical disc wedge/pose registration, rather than
post-hoc scaling. Absolute skin height and standing spine curvature
are not yet independently fitted. See the complete
[assembly receipt](assembly-p20-witness.json).
