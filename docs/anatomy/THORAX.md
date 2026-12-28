# Thoracic skeleton: 12 rib pairs and measured sternum dimensions

## Published shape relationships, units and applicability

Holcombe, Wang & Grotberg (2017), [doi:10.1111/joa.12632](https://doi.org/10.1111/joa.12632), [Table A2](https://onlinelibrary.wiley.com/doi/full/10.1111/joa.12632): 1042 adults (507 female, 535 male), **20,627 ribs**, ages 20–99, CT. The dependent quantities are one chord length (mm), three directly geometric parameters (peak coordinates normalized by chord, proximal angle in degrees), two logarithmic spiral constants, and three body-plane orientation angles. The source fitted curve-to-point MAE is 0.40 mm, **not our mesh or person prediction error**. Regression explains relatively little of individual shape variability (e.g. rib 6 R²: span .38, Xp .04, Yp .20, phi .13, Bp .01, Bd .02, PH .52, LS .06, BH .05). We use their expected demographic shape, not a person's predicted CT or bone mechanics.

The nine quantities are evaluated separately for each level by the original linear models:
`P = i + a*ageYears + s*sexFemale01 + h*heightM + w*weightKg`.
Each published coefficient column has a specific base-10 exponent, preserved explicitly in [rib-regression.json](rib-regression.json), with executable values in `src/ribFit.ts`. No new empirical coefficient was guessed. The study copyright remains with its authors/publisher; only numeric coefficients and original algebraic implementation are included, no copied images, source code, meshes, or text.

Input age 20–90 maps to a separate rib-specific years control (not the artistic facial age). Weight control uses the observed Table 1 sex-specific 5th/50th/95th values. Height is the generated stature proxy, limited explicitly to the observed central 90% range (male 1.65–1.892 m, female 1.52–1.778 m); both original and actual input are kept and UI shows the limit. Mass and age are not inferred from skin adiposity. The full input grid is an engineering feasibility test, not the joint demographic distribution.

## Actual logarithmic spirals, not a surrogate spline

The six-parameter geometry is from Holcombe et al. (2016), [doi:10.1016/j.jbiomech.2016.07.021](https://doi.org/10.1016/j.jbiomech.2016.07.021); explicit derivation in Holcombe's University of Michigan [dissertation, chapter 2, equations 2.1–2.17, pp. 32–38](https://deepblue.lib.umich.edu/bitstream/handle/2027.42/135879/svenho_1.pdf?sequence=1#page=47). The implementation uses an equivalent tangent-angle formulation to avoid absolute polar-coordinate branch ambiguities. Define the integral I(B,t) of exp(Bu)(cos u, sin u) over u=0..t. For the proximal spiral, going backwards from peak P=(Xp,Yp), normalized position is P-Rp I(Bp,t). Its tangent joins a straight segment of length L at proximal angle phi. Solve the two linear equations
`P = Rp I(Bp,phi) + L*(cos(phi),sin(phi))`.
Distal segment is P + Rd*(Ix(Bd,t), -Iy(Bd,t)). Solve the first positive angular root such that `Iy*(1-Xp) - Ix*Yp = 0`, then scale Rd to reach (1,0). Multiply both curves by Sx (mm). This preserves proximal origin, peak, ending chord, and horizontal tangent at the join. Curvature-radius profile is exponential, not a polynomial or interpolated template.

Independently regressed means occasionally violate the positive tangent-length constraint. Keep span and both peak coordinates; project only phi by the minimal angular adjustment that yields a nonnegative straight length. Report raw and actual phi. Maximum observed adjustment in our grid is 1.074° (smallest case is not hidden).

The source PH, LS, BH orientation is applied to a plane initially hanging inferiorly, with positive PH moving the distal direction anteriorly, LS rotating away from sagittal direction, BH raising the lateral aspect. Left/right coordinates are exact geometric mirrors; no asymmetry model is claimed. Each rib has a named posterolateral vertebral head origin from its own T1–T12 body dimensions. True costal facet coordinates and rib-head contact are not available from the same source; this registration is a visible geometric prior.

## Rib surfaces and sternum

New outer rib surfaces are swept along each regenerated centerline with a local orthogonal frame and independent cross-sectional profiles; 24 closed meshes, no scaled body proxy. Currently the section thickness/width are rendering priors, with middle rib heights informed by reported cadaveric weighted dimensions in [Iraeus et al. 2020, Table 2](https://doi.org/10.1016/j.jmbbm.2020.103742), derived from [Mohr et al.](https://doi.org/10.1016/j.jbiomech.2006.05.017) and Kindig. Other dimensions and terminal taper are not measured fits. [Holcombe & Huang 2023](https://doi.org/10.3389/fbioe.2023.1158242), 240 adults, 4014 ribs, has the required sex/level/station section geometry. Its [supplement CC BY 4.0](https://frontiersin.figshare.com/articles/dataset/Table1_Cross-sectional_properties_of_rib_geometry_from_an_adult_population_XLSX/23037887) and official Figshare API/PMC supplementary links returned 403 or timeout; no guessed section regressions or synthetic data. No cortex or canal structure, out-of-plane centroid correction or measured rib longitudinal twist yet.

The sternum is generated as three separate surfaces from 100 Greek adult MDCT observations (50 per sex), [Diagnostics 2025 Table 1](https://doi.org/10.3390/diagnostics15131649), CC BY. Manubrium length and width, body length, body widths at 2nd/3rd/4th intercostal levels, regional thicknesses, xiphoid length/thickness and manubriosternal angle are measured mean targets. The exact stations and xiphoid width are geometry priors. Centerline positions register to rib distal landmarks; costal cartilage, costal notches, joint surfaces and physiologic breathing are explicitly not modeled. Floating ribs 11/12 remain unattached; none of the other rib ends is forcibly connected by a fake bone. The skin envelope has not been re-fitted to these ribs. These surfaces are displayed in the skeletal preview, not an export claiming full-body CT geometry.

## Validation, current scope and follow-up

- 648 intrinsic rib shape combinations (both sex profiles, 3 ages, 3 weight choices, 3 stature inputs, 12 ribs): finite coordinates, original span and peak, in-plane peak continuity and projected proximal angle, orthonormal 3D basis. Independent example from article 6th F50: predicted Sx 179.6 mm age 20 and 198.1 mm age 90, consistent with source's approximate 179–197 mm. This is a transcription/math check, not subject validation.
- 18 full demographic shape profiles, 432 bilateral rib curves; test verifies mirror registration and physical chord. 240 swept rib meshes, 54 sternum component meshes: connected, watertight, manifold, Euler characteristic 2, positive signed volume. Sternum MBL, SBL, XPL and angle exactly reproduced in landmarks.
- 72 combined extreme body/rib profiles in additional CPU pass had minimum adjacent same-side sampled centerline distance 12.84 mm. This is a geometric preflight, not verified mesh collision/contact.
- Still needed: measured cross-section stations and out-of-plane rib curve; costal cartilage dimensions and topology, sternum and costal facets placement, independent subject-level whole-thorax validation, shoulder girdle etc. Do not call this a complete biomechanical or medical skeleton.

Current package-20 cross-bone articulation and independent global witness: [ARTICULATION.md](ARTICULATION.md). Earlier local measurements and their limitations above remain provenance; global contact status is [ASSEMBLY.md](ASSEMBLY.md).

P24 provides separately generated costochondral/sternocostal solids and
costal arch registration; measurement definitions, packing residuals and
source provenance are in [CARTILAGE.md](CARTILAGE.md).
