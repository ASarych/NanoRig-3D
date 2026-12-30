# P47: independent measured natural male muscle development

Normal muscleMass is the existing population variation/residual.
A separate 0..1 muscleDevelopment coordinate interpolates measured
male natural bodybuilding group volume contrast rather than applying a
global sphere/skin scale or conflating fat with muscle. Default zero,
all existing neutral profiles unchanged. The female neutral and direct
90/60/90 profiles are not extrapolated to a male athlete cohort.

Primary [Fuchs et al., 2026 DOI 10.1249/MSS.0000000000004011](https://doi.org/10.1249/MSS.0000000000004011),
CC BY 4.0, Table 4. Adult male natural competitive bodybuilders (15)
compared with age-matched recreationally active male controls (15),
22–41 yr overall. Mean height 1.80 ± .06 vs 1.81 ± .06 m; similar bone
mineral content. These are cross-sectional phenotype means, not a
within-person exercise response or muscle-fiber growth law.
Table 4 single-side measured muscle group volumes:

| Group | Control ml | Natural ml |
|---|---:|---:|
| Quadriceps | 2364 | 3069 |
| Hamstrings | 903 | 1184 |
| Adductors | 1189 | 1511 |
| Pectoralis major | 458 | 832 |
| Latissimus/teres major | 492 | 899 |
| Erector spinae | 782 | 979 |
| Trapezius | 275 | 383 |
| Deltoid | 514 | 747 |
| Biceps brachii | 269 | 442 |
| Triceps brachii | 538 | 896 |

Apply linear volume-ratio interpolation between the two measured
phenotype means to the independent normal Riem/DTI local muscle target.
For group observations, retain the current independently measured
partition among named constituent muscles, not invent trained
individual partitions. Unmeasured groups retain their normal target.
The current generated musculoskeletal attachments and common
section-contact packing determine the new contour; computed SAT/cutis
reacts to the actual generated tissue. Development does not force the
cavity to enlarge (natural cohort organs did not differ by measured
volumes). Body weight and regional adiposity remain separate choices;
a fixed external girth/weight can be incompatible with adding these
volumes. A receipt exposes the modeled additional muscle volume and
regional targets, not a false guarantee of fixed living mass.

## Regional longitudinal evidence and differential validation

[Wakahara et al., 2017](https://doi.org/10.1111/cpf.12318) observed 11
young men over 12 weeks of knee-extension training with serial MRI.
Rectus femoris distal CSA changed more than proximal; the vasti
were relatively uniform. This is exercise-specific, not a universal
female or developed-male relative growth law. In contrast,
[Maden-Wilkinson et al., 2020](https://doi.org/10.1152/japplphysiol.00224.2019)
(16 long-term resistance-trained, 52 untrained) did not identify
regional quadriceps differences, with substantially increased volume
and modest fascicle-length change. Therefore the default long-term
phenotype uses the measured source longitudinal contours and actual
shared physical packing, not an invented exercise-specific distal
amplitude. A separate quantitative exercise-mode distribution requires
compatible primary site-specific data.

The targeted differential used one actual adult male skeleton
with age/height/mass from the Fuchs control means (29 yr, 1,810 mm,
80.9 kg), identical generated bones, current regional fat and
external parameters at levels 0 and 1. Only actual left quadriceps
are exported for independent proximal/middle/distal anatomical
section area, longitudinal peak location, taper, integrated actual
volume, named attachment preservation and selected bone/neighbor
triangle-contact checks. This is intentionally not two full-body
exports or an athlete visual guarantee.


## Actual P47 differential

See `muscle-p47-development-witness.json` and
`muscle-p47-development-contacts.jsonl`. Same generated femur and
pelvis SHA-256, same named quadriceps attachments, same height, mass,
adiposity (0.406583) and normal muscleMass (1). Zero development does
not imply clinical untrained muscle volume.

Rectus femoris target 333.2985 -> 432.6959 ml; actual 332.8212 ->
432.0828 ml (ratio 1.298243, measured group ratio 1.298223).
Common baseline belly section areas (at 20%, 50%, 80% of actual
baseline axial range): 1426.61/1626.38/821.13 -> 1861.38/2111.40/
1066.01 mm2, ratios 1.304760/1.298223/1.298223. The sampled peak is
at 35% belly length (20.57% of the projected femoral axis) for both;
normalized proximal/distal taper at sampled ends 0.3560/0.26365 is
preserved. The 80% femoral-axis plane is outside both actual bellies
and is explicitly excluded from the belly comparison.

Independent selected bone surface probes: 16/770 -> 13/923
penetrations >0.1 mm; selected muscle-muscle probes 177/800 ->
175/802 (22.13% -> 21.82%), worst 23.60 -> 23.72 mm. These are
adaptive selected probes, not paired or volumetric intersections.
The large residual contact, particularly between the vasti, is NOT
an acceptable final developed anatomy. This package validates the
regional volume dependency and retained attachments/taper; it does
not assert athletic exterior quality or a completed collision solve.
No full-body export or complete test suite was repeated for this
local dependency. TypeScript lint passed.
