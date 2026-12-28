# Mandible calibration, package 2
This replaces the V19 invented condyle/gonion/coronoid/body coordinates with
measured adult CT relationships. It is a symmetric parametric bone scaffold,
not a patient-specific anatomical or occlusion model.

## Primary data and provenance
Costa Mendes L et al., PLOS ONE 2021,
[doi:10.1371/journal.pone.0253564](https://doi.org/10.1371/journal.pone.0253564),
Table 2 defines 14 landmarks. The study used 160 clinical CT examinations, 80
male and 80 female, aged 40–79, not a general population sample or younger
adult growth series. The paper is CC BY. The authors'
[OSF project](https://doi.org/10.17605/OSF.IO/KB3HG) exposes the first observer's
full landmark measurements (file ID b72nh); OSF project has no explicit separate
license metadata, so this repository includes only aggregate statistical
coefficients and reproducible transformations, no patient coordinates or files.
See [mandible-fit.json](mandible-fit.json) for checksum, group summaries and
held-out errors. Reproduce with the source `Observer 1 - full data LM.csv`:
```
python3 tools/anatomy/fit_mandible.py "Observer 1 - full data LM.csv" docs/anatomy/mandible-fit.json src/mandibleFit.ts
```

## Anatomy and model
Cs = superior condylion (not joint pivot), Go = lateral gonion, Co = coronion,
Mn = notch, Ml = mentale (near mental foramen), Id = infradentale, Gn =
gnathion, Pg = pogonion, Mns = deepest anterior symphysis curvature.
From each CT record set origin at bilateral Cs midpoint; X points from right
to left Cs, Y from Go midpoint toward Cs midpoint projected perpendicular to X,
Z = X cross Y. This rigid anatomical *jaw-local* frame removes scanner pose,
not bone size. Symmetrize the bilateral remarks in frame (mean left and mirrored
right); set midline X=0, report asymmetry discarded. This is not a skull frame.

Independent inputs, all in mm, are the four 5/50/95th percentiles:
1. actual Cs-Cs distance;
2. projected lateral Go-Go span (not 3D Euclidean distance in an asymmetric jaw);
3. Go midpoint to Cs midpoint vertical projection in this frame;
4. infradentale AP projection in the jaw frame.
The studio `jawSpan`, `jaw`, `ramus`, `jawDepth` sliders map to those ranges.
The Go coordinates and Id AP coordinate are fixed by these parameters for all
candidate models (not counted as improvement from learning).
All other coordinates are fit using within-sex intercepts and four centered
independent dimensions, no rigid/global scaling of a finished mesh. Compare
10-fold subject-held-out age/sex-stratified prediction:

| method | held-out Euclidean landmark RMSE |
| --- | ---: |
| sex mean (with exact input constraints) | 7.00 mm |
| proportional | 7.88 mm |
| fitted dimensions | 5.58 mm |
| fitted dimensions + age | 5.52 mm |

Age improvement 0.064 mm is smaller than the study's 0.6 mm CT section
thickness; use the dimensional model rather than a spurious age dependency.
No age extrapolation is permitted from these data. A generic adult neutral
uses these middle/older adult measurements pending a calibrated younger
population. Representation is not a predictor of an individual's age or sex.
Per-landmark errors remain 3.87–7.26 mm excluding directly controlled Go, so
finer attachment detail is still a prior.

## geometry
Retain rigid intrinsic distances; position the Cs midpoint relative to the
existing cranial TMJ center proxy, then rotate in the midsagittal plane so the
lower alveolar ray points toward maxillary prosthion. This register is not
inferred from a paired skull/mandible dataset, does not force radial distances
to match and cannot claim dental occlusion. Joint center offsets, joint range,
and the pure hinge pose are still engineering priors (real joint also translates).
The measured Co/Go move temporalis and masseter attachments automatically.
Sweep body/chin centers are offsets from Ml/Gn/Pg, not the measured outer points;
jaw surface triangulation remains an engineering approximation. Lower lip now
follows lower alveolar landmark with a prior tissue offset.
`evaluateTissuesLocal` and `extractAnatomyLayer` expose the mandible separately
from cranium+neck. Aggregate 'bone' is a minimum of the fields (no smooth fusion
of mandible with cranium). Skin still combines anatomical fields; true articular
surface contact/clearance, teeth and occlusion are not implemented.
