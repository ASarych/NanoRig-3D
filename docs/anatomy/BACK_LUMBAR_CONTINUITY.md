# P52 candidate: lumbar muscle continuity and regional MRI volume

Base: P51 actual receipt, feature/anatomy-calibration 6fc4bfc.
Not a visually verified body, and no new human mesh generated at
this checkpoint. Source changes require one actual targeted posterior
witness before reporting improved anatomy.

The actual P51 back had horizontal lumbar bands, 25 deep/fascial
points outside its skin, and worse natural-waist tape. Simply
reducing erector spinae mass to fit the requested waist would be
scientifically unsound. On the **existing P51 generated left mesh**,
use actual registered L1 upper and L5 lower endplate center heights;
estimate the 5 mm MRI slice-offset phase (first above, second below)
and show the two endpoint sensitivities. The independently clipped
closed triangle flux gives:

| Lumbar group | P51 generated left ml | MRI conditional left ml | Relative error |
| --- | ---: | ---: | ---: |
| Erector spinae | 187.216 | 193.617 | −3.31% |
| Multifidus | 49.594 | 84.697 | −41.44% |

The first volume is inside the source population prediction interval;
the second falls below it. This is a standing-horizontal proxy
for the regional supine source segmentation, not whole-muscle volume
or a clinical diagnosis.

Primary source: Krkoska et al. 2024, 90 selected healthy adults,
45/45 sex and age strata, manual all-slice 6-point Dixon MRI,
[DOI 10.21037/qims-23-1796](https://doi.org/10.21037/qims-23-1796),
Table 9, Eq. 6–9, separate bilateral ES and MF volume. Actual
source range L1 first axial slice above superior endplate to L5
second slice below inferior endplate, step 5 mm. Independent
author calculator from the official article confirms predictive
log residual scale .1451 (ES), .2023 (MF); SHA-256
2c15d985d10fca03c5aae7e1249e1935b35b02f7e784a80799ff2c57cf556bf1.
Source article CC BY-NC-ND 4.0. Do not redistribute the article,
its figures, or original workbook. The implementation independently
uses published quantitative regression facts and reports provenance,
not copyrightable source expression or raw imaging.

Use the age, mass, and sex from the actual inverse profile; where
not supplied use the source cohort sex median explicitly as a
prior. The local muscle control uses the source predictive log
residual SD as a numerical uncertainty direction (not an independent
muscularity regression); supported adult male development remains
the separately measured Fuchs factor. The MRI lumbar regional
constraint is separate from whole muscle volume in Riem Table 5
(n~203 side observations for 102 adults). Do not divide the whole
muscle target again. An incompatible regional-vs-whole goal remains
a reported feasibility residual.

Independent Crawford et al. 2016, 80 healthy volunteers, bilateral
ES+MF L1–L5 female 565.4±83.8 ml, male 811.6±98.9 ml, different
segmentation range; a magnitude cross-check, not the same protocol.
[DOI 10.3174/ajnr.A4596](https://doi.org/10.3174/ajnr.A4596).
Pai et al. 2021 upright thoracic MRI, six adults (5M/1F), T4/T5 and
T8/T9, standing ES bilateral 1266±254 and 2422±575 mm² respectively;
TS includes semispinalis and rotatores beyond the modeled multifidus.
[DOI 10.1002/jsp2.1139](https://doi.org/10.1002/jsp2.1139).
Use only for qualitative regional cross-check, not a female fit.

## Continuity failure and reconstruction

The P51 emitted left erector cross-sectional area at y 927.5,
932.5, 937.5 mm was 1256.4, 351.7, 1028.1 mm². The corresponding
source donor measured CSA does not show this discontinuous trough.
Both MF and ES have the same abnormal trough. The actual coverage
failure is centred at y≈929.7 mm. The fixed physical radial-grid
implicit interpolation can disconnect a continuous tissue band
between sampled rows if its radial translation exceeds its thickness
(e.g. between a bone-centred and free-disc section).

P52 generates the mesh in a transported local radial chart, aligned
to the actual occupied intervals before field construction; signed
distance is evaluated through the original physical intervals and
world coordinates are emitted via the chart. Unoccupied chart padding
remains strictly outside. This is not a warp of an existing mesh,
nor a fill across true separate radial bands. Exact sign rejection
of homogeneous cells reduces wasted boundary extraction work.
Additionally, continuous nearby source branch cortical displacement is
estimated from overlapping counterpart intervals. The actual emitted
bone/other tissue triangle intersections still set the hard bounds;
named cortical nearest-ray preferences, which can vanish at a disc,
are not discontinuous hard forcing. The new coupled solver preserves
whole target volume and independent regional lumbar-volume target;
the latter transitions over actual neighboring vertebral spacing.
Emitted triangle volumes and actual slab volume get a coupled
correction, rather than post-mesh scaling.

Focused analytical chart fixture (not anatomy ground truth):
- One connected translated band: P51 3 components → P52 1; two
  separate bands: 5 → 2. Both new meshes have no non-two-incident
  edges; each intermediate plane retains positive triangle
  intersections, and true radial separation remains.
- P51/P52 analytic triangle counts 2016→1256 and 3680→2144.
  This is not a whole-body performance estimate.
- TypeScript typecheck passed. The completed prior MRI measurements
  and fixture results are retained in `p52-lumbar-prior-receipt.json`.
  A new actual unilateral P52 mesh, contact verification and exterior
  skin evaluation remain **pending**; no actual P52 output is asserted.

## P52 actual unilateral receipt

One explicitly authorized new left posterior production witness,
183.010 s quiet CPU, no full-body or second anatomy generation.
The independently measured emitted MF lumbar volume is 85.609 ml
vs 84.697 ml source conditional goal (+1.08%, prior 49.594 ml);
ES 180.139 vs 193.617 ml (−6.96%, within source 145.691–257.310
ml 95% PI, prior 187.216 ml). Whole MF 162.000/161.681;
ES 386.833/371.979 (+3.99%). Exact physical volume targets and
remaining error are reported, not a visually calibrated result.

Transported charts substantially reduce generated mesh size
without downsampling source cortical rays: MF 203,838→103,244
vertices and ES 265,648→85,134 (combined −59.9%). MF components
65→19; ES candidate 83→63 (P51 final had 85 after diagonal
point-fan splitting). Some small components remain; no claim of
anatomical fascicle count. All six named posterior muscle meshes
and fascia have zero non-two-incident edges. Left fascia 42.258 ml.

Actual MF area sequence at the previous local trough y
927.5/932.5/937.5 mm improves 377.5/66.4/102.5→584.9/459.9/
368.2 mm². ES 1256.4/351.7/1028.1→689.7/1488.8/1176.9:
the old discontinuity is reduced/shifted but local shape is not
yet continuously natural. The matched valid 3 mm triples of
actual deep tissue at x=59 mm have P95 axial sagitta
10.235→2.160 mm (27 exactly matched triples); fascia
6.784→2.993 mm (39). At x=45 mm, deep union instead gets worse
15.457→26.078 mm (51), so not a global smoothness pass. No new
exterior skin exists: comparing the old P51 skin only to the new
actual support, x=59 is inside by >=9.05 mm on 51 matched samples;
x=45 has residual posterior outside up to 1.46 mm. These sparse
historical comparisons are not current P52 skin coverage.

Internal contacts remain the main production blocker. Independent
sparse parity/actual triangle distance: 159/12,678 bone-layer
probes >.1 mm (prior unilateral candidate 90/13,173); worst
L5/multifidus 6.485 mm, then L4/MF 4.958 mm. Muscle/muscle hits
34/2923 (prior 52/3034), but deltoid/lat reaches 7.775 mm; fascia
10/320 (prior 7/320). The earlier unilateral P51 contact sample
predates its final cuff/raphe refinements and topology repair;
do not mislabel it as final P51 ground truth. Probe sites also
change with generated vertex distribution. There is no claim of
exact Boolean disjointness. The transported field preserves
connectivity between measured stations, but this exposes a new
interslice cortical-constraint deficit that station-only placement
cannot resolve. P53 must integrate hard actual cortical occupancy
in the continuous generated chart, not simply overinflate skin
or reduce the measured regional muscle volume.

Full exact numeric receipt: `p52-back-actual-receipt.json`. The
source code metadata key `actualNamedCortexAnchored` in this
witness denotes presence of a matching named cortical **observation**,
not an exact anchor after the smooth soft displacement solve.
No screenshots or generated human geometry are stored in Git.
