# Adult hand anatomy, size conditioning and digit-specific surfaces

This package adds 27 named bones per side: eight carpals, five metacarpals,
five proximal, four middle, five distal phalanges. No imported skeletal
mesh is deformed. Each physical length and section target drives an
independent ring mesh, registered in the existing animated wrist frame.
The carpal packing is a partial geometry approximation, not a resolved
articular model. Hand skeleton preview uses the same hierarchy; existing
skin has been rebuilt around bone/digit anchors, with soft-tissue shape
priors. Individual finger articulation, sesamoids, collateral ligaments,
true joint facets and cartilage are NOT implemented.

## External size: actual individual records, independent testing by site

[2012 ANSUR II](https://www.army.mil/article/188601/for_good_measure_natick_releases_raw_data_from_army_wide_anthropometric_survey)
is a U.S. Army anthropometric survey. We used released numeric
measurements of 4082 males and 1986 females, each participant once,
not the self-reported height field and not identity/demographic data.
The public mirror used is the pinned [ANSUR CSV
repository](https://github.com/senihberkay/US-Army-ANSUR-II/tree/da756f4cf2561eb049459232f5fe376f214f8c0a) at
`da756f4cf2561eb049459232f5fe376f214f8c0a`; validate input against the
SHA256 values recorded in `distal-anthropometry.json`, and prefer the
Army release when accessible. This project includes only aggregate
regression coefficients and errors, not raw participant data.
[PSU archive](https://www.openlab.psu.edu/ansur2) and Army release
provide background. Input columns are in millimetres. The
repository's female CSV has the same row count, but byte/encoding
differences across mirrors were not resolved.

The comparison is held out by **entire installation** (11 sites for each
sex), not random rows from the same site. OLS centered linear prediction
was compared with training mean and through-origin proportional least
squares. The held-out RMSE (mm) of length/breadth linear correction:

| Dimension | Male mean / linear | Female mean / linear |
| --- | ---: | ---: |
| Hand length | 9.96 / 7.38 | 10.11 / 7.73 |
| External hand breadth | 4.39 / 3.89 | 3.85 / 3.39 |
| External palm length | 6.25 / 5.07 | 5.95 / 4.79 |
| Foot length | 13.10 / 9.13 | 12.44 / 8.62 |
| External foot width | 5.24 / 4.68 | 4.78 / 4.36 |

Full group counts, percentiles, coefficients and all three baseline
errors are in the JSON. For a new adult, stature reference is the
independent Ruff femoral relation (not generated geometric height).
Clamp input/output to the sex-specific source 1–99% empirical
bounds. External measurements do not equal skeletal bone lengths.

Reproduce: `python tools/anatomy/fit_distal_anthropometry.py male.csv female.csv --out docs/anatomy/distal-anthropometry.json --ts-out src/distalFit.ts`.

## Direct bone dimensions vs kinematic links

- [Cao et al. 2021](https://doi.org/10.3390/app11135857), CC BY 4.0:
  CT at 10 poses in 15 young Korean males, Tables 2–3. Wrist-local axes
  are ulnar, distal, dorsal. Separate hand length (HL) and external
  breadth (HB) predict kinematic link lengths and thumb CMC / other
  digits' MCP coordinates. Example middle MCP longitudinal position
  .458*HL. Native per-segment directions come from one measured
  extended posture (Table 1), not an assumed arbitrary splay angle.
  Source Table 4's independent man at HL189/HB94 yields 1.622 mm
  RMSE for all 20 source equations, residual −3.863..+2.525 mm.
  Source coordinate and length regressions are independently fitted;
  first radial distance is retained as an explicit residual rather
  than forcing inconsistent coordinates to equal both. Female
  transfer and source-to-generated wrist registration remain priors.
- [Kivell et al. 2023](https://doi.org/10.1002/ajpa.24667), Table 9:
  42 recent adult skeletons (19M/23F), direct length of every
  metacarpal and phalanx. Source absolute group lengths are kept
  separate from Cao's rotation-center links. On the independent
  OpenHands mean CT shape (12 non-thumb phalanges), Kivell pooled
  reference RMSE = 0.534 mm; a recent radiographic cohort's projected
  lengths give 2.628 mm. These are **group-to-group** comparisons,
  no individual holdout. Chose direct osteometry. A separate
  small-bodied cohort in Kivell provides evidence that lengths
  covary with size but no paired HL; used transparent size-transfer
  prior HL / 186.60 mm (ANSUR sex-weighted mean). This is not an
  estimated individual osteometric regression.
- [Reddy et al. 2024](https://doi.org/10.1055/s-0044-1787688):
  50M/50F adult hand CTs, base/shaft/head transverse dimensions and
  dorsal-palmar dimensions measured perpendicular to each MC axis.
  Use sex-specific group values for sections, conditioned on the
  ANSUR hand breadth/reference ratio. Table 2/3 labels show cm-scale
  section entries under mm headings; Table 4 clarifies the numeric
  ×10 conversion but has individual apparent typographic conflicts
  (male ring head ML; female thumb articular length and little
  head AP). Prefer cross-checked Table 2/3 and Table 4 factual
  dimensions as specified in code. No intra-articular length was
  substituted for a true maximum direct length, and no cortical
  thickness claim is made.
- [OpenHands, Munyebvu et al. 2024](https://doi.org/10.1007/s10439-024-03560-7),
  10 adult CT hands (5M/5F), published mean phalangeal meshes
  at [pinned source](https://github.com/abel-research/OpenHands/tree/576d5908a453a51f26999f6ec6ecbfb3fba97ee6/version-2024-07).
  The repository is CC BY-SA 4.0. The independent data-only script
  finds each bone's connected component and measures cross-section
  extents at its longitudinal 15/50/85% plane. Only these numerical
  measurements (rounded to .001 mm), attributed and separately
  marked [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
  in `src/handSectionReference.ts`, enter the original geometry
  implementation. No mesh, correspondence, PCA mode, landmark
  mesh stencil or subject data is copied. Physical dimensions follow
  the published source frame, not a generic phalanx ratio. For
  index/middle/ring/little, each section is distinct. Thumb lacking
  OpenHands data uses PA measurements from the 399-radiograph
  [morphometry study](https://journalmsr.com/radiological-analysis-of-finger-length-ratio-and-dimensional-profile-of-finger-anatomy-morphology/)
  plus explicitly uncalibrated AP and distal tuft ratios drawn
  approximately from other digits. Oblique radiographic measurements
  are NOT treated as true sagittal dimensions.
- [Asseln et al. 2024](https://doi.org/10.3390/life14010140), CC BY 4.0:
  55 male and 62 female CT wrists, Table 1 per-carpal bounding-box
  dimensions along anatomical axes, Table 2 proximal/distal row
  dimensions. Note 117 wrists, not 117 independent donors. Each
  individual carpal size is a direct group target with the same
  explicit breadth conditioning prior. Source used shared
  anatomical axes, not the inertial axes of its cited comparison.

Published numeric measurements cited above are measurement facts; no
copyrighted table formatting, figures, prose or anatomical source mesh
is reproduced. The separable OpenHands numerical section dataset has
its own attribution and license; engine code is independently written.

## Wrist registration, surfaces and measured limitations

The prior hand pose placed the thumb medially with supinated forearm;
the radius/ulna relation now drives the radial-lateral thumb direction.
The root binds to the existing hand joint while source wrist crease
is offset from radius distal surface by .90 of measured proximal
carpal row length (unverified cross-cohort registration prior).
The four finger MC shafts back-project from measured MCP points using
their direct lengths; the thumb starts at predicted CMC. Source
extended digit directions, direct lengths and small facing-end
clearance (1 mm construction prior) generate each digit. Hand
bone length + clearance differs from the separate Cao length
predictions at most 2.592 mm in the tested profiles. Neither
surface gap nor joint-center offset is a clinical measurement.

Carpal cells have individual source dimensional targets, row
registration and thumb/other metacarpal associations. Row dimensions
bound centers, but a plain ellipsoid of each target bbox would
penetrate neighbors badly; the anatomy's overlapping **bounding
boxes** do not imply overlapping bones. Procedural ring geometry
is clipped radially into pairwise separating planes (0.5 mm nominal
clearance). This retains separate closed bodies, rather than hiding
an overlap or stretching a donor mesh. The worst actual carpal
extent deficit is 25.76% (trapezoid AP), so the model does NOT
yet meet high-accuracy carpal surface or intercarpal facet
criteria. It is an explicitly incomplete convex packing
approximation, no exact lunate crescent, and clipping can reduce
dimensions; do not claim all 24 bbox targets are exact. Need
a registered open adult CT cohort of wrists for shape/contact
landmarks and precise radius/ulna joint placement. The
OpenSkeleton record was inaccessible via ordinary public API
(403); OSCD geometry is available via SimTK but was not
downloaded in bulk. No full interbone collision guarantee beyond
the eight mutually separated carpal cells.

## QA

18 size/limb configurations, both sides, 972 distinct
independently generated bone meshes; positive volume, closed
manifold edge incidence 2, Euler 2, no degenerate faces and
finite vertices. Noncarpal direct lengths and all 3 section
diameters/axes match within .001 mm extraction precision.
All pairwise carpal separating planes are respected within .001
mm on generated vertices (thus on all triangles). Explicit
maximum carpal size residual <35% gate is a geometric preview
quality limit, not anatomical accuracy; current worst 25.76%.
Independent CT link formulas tested at held-out source dimensions.
Left/right bone starts mirror in the existing pose. More
accurate wrist articular geometry and clinical kinematic rig are
open work.

Actual distal forearm epiphyses and source-conditioned hand placement
were subsequently implemented in [WRIST.md](WRIST.md).

Current package-20 cross-bone articulation and independent global witness: [ARTICULATION.md](ARTICULATION.md). Earlier local measurements and their limitations above remain provenance; global contact status is [ASSEMBLY.md](ASSEMBLY.md).

P29 small-joint and pelvic cartilage extension: [source and validation details](SMALL_JOINT_CARTILAGE.md).
