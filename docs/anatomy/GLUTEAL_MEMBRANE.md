# P31: posterior pelvic muscles and continuous physical skin surface

## Why this packet changes muscle anatomy and skin separately

P30 demonstrated a real local abdominal tissue-to-skin dependency,
but the actual CPU surface still had transverse bands and an
unnatural hip contour. The previous gluteus maximus was especially
problematic: its source sectional profile was registered in the
femoral frame, then its entire ring center was shifted laterally
to enforce midline exclusion. At neutral the emitted left gluteus
maximus reached x = 278.58 mm M / 246.65 mm F despite independent
external hip half-breadth 163.63/169.23 mm. This is not corrected
by simply expanding the skin to surround an implausible muscle.

## Source-conditioned gluteal muscles

* [BodyParts3D v3, The Database Center for Life Science](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html),
  CC BY 4.0, single adult male source. Extract actual separately
  named gluteus medius FMA22331 and maximus FMA22329 surfaces.
  The source posterior/lateral intersections retain 25 measured
  axial levels and 25 angular inner-radius/thickness pairs per
  level. Mean retained contiguous angular cross-sectional area
  100.0% medius / 99.94% maximus (min 100.0/98.43%);
  outermost radial interval selected when more than one exists.
  Source signed mesh volumes 209.636/380.361 ml, donor/protocol
  values, not population targets.
* Source pelvis FMA16587, femur FMA24475 and L5 FMA13076
  provide actual physical attachment-frame coordinates. Source
  hip proxy 823.929 mm, crest 964.151, knee proxy 426.948,
  measured pelvic half-breadth 131.882 mm and AP span 138.091.
  Source femoral AP center is measured from actual axial source
  sections; source group/hard landmark proxies remain explicit.
  [Source receipt](gluteal-sheet-reference.json) records the
  permitted selected archive entries, CRC32 and SHA256; no
  donor polygons are retained in runtime or Git.
* The independent volume predictors are still Riem 2025:
  gluteus maximus M/F 1.84/1.40 × normalized pelvis volume
  plus −6.81/+122.70 ml (pooled R² .68), medius .59/.47 ×
  normalized pelvis volume plus 48.70/68.00 (R² .76).
  The previous UM source gluteus maximus shape donor volume
  was 967.584 ml; the BodyParts3D source donor is a different
  anatomical segmentation/subject. The shape and population
  volume cohorts cannot be treated as paired measurements.

Generate the posterior/lateral muscle surfaces in their actual
pelvis/femur frame, not by scaling the emitted old mesh. Source
superior y is interpolated between hip and iliac crest, inferior
y between hip and knee; transverse physical pelvis width and AP
span scale independent source directions. Inferior femoral AP
registration follows the actual generated femoral joint axis.
The actual gluteal source angular coverage determines the local
surface area. The actual cortical triangles, gluteus minimus and
posterior hamstring supports define separate occupied intervals.
Medius is generated before superficial maximus. Their source
independent volumes are solved against the actual polyhedral mesh.

An independently predicted ANSUR hip/thigh external ellipse
with site-specific cutis and minimum SAT allowance is a packing
reference, not a final body mesh. Preserve the source relative
thickness distribution: its maximum factor is derived from the
independent volume/source reconstructed physical volume ratio.
If volume and source external contour conflict, measure the
minimal additional radial allowance needed within that factor.
Do not let an arbitrary whole-cross-section scale inflate
lateral breadth. Source volume mismatch, allowed radius expansion,
actual lateral maxima and anatomical attachment proxies are
reported separately.

## Absolute physical skin membrane

The existing independently measured epidermis/dermis and local
subcutaneous adipose thickness data remain as described in
[SKIN_SURFACE.md](SKIN_SURFACE.md). The independent anatomical
cross-section target, actual bone/cartilage/muscle obstacles
and local layer dimensions remain separate.

The previous obstacle membrane numerically regularized the
positive residual from its section reference. It could retain
unphysical steps in the absolute Cartesian surface, especially
when the chart center moved or adjacent stations were nonuniform.
The new solver uses the actual physical ring centers and their
actual basis vectors. Each axial neighbor is interpolated at
the physical interval and projected onto the current radial
coordinate; this is a curvature constraint on actual world
skin points, not a cosmetic smoothing pass over a ready mesh.
Independent exterior target and actual obstacle lower bounds
remain hard/soft parts of the same solve. First compute the
absolute physical reference without the tissue lower bound.
Spread only positive actual-support residuals along actual axial
and angular intervals under the explicit numerical slope limit,
while respecting finite anatomical separation ceilings. The
real tissue lower bound always wins a conflicting upper bound.
This prevents a narrow bone or muscle support peak from being
replicated as an isolated ridge. It is not a uniform fill. The numerical tension
length depends on local skin radius and independent local
cutaneous/SAT depth, not a claimed measured material modulus.
The intentionally localized navel depression is removed from
the broad membrane regularizer and reinserted on the same
actual anatomical region, subject to physical support.

The actual normal cutis thickness is recomputed from Cartesian
axial and circumferential tangents; the required normal tissue
depth is promoted into the membrane lower constraint and solved
again before closing the skin/fat interfaces. This prevents
an abrupt late fixed radial offset from reintroducing a ridge.
The separate independent SAT and actual fascia support continue
to determine the inner/deep interfaces. This is not a clinical
finite-element skin mechanics or measured collagen stiffness model.

Between actual nonuniform source stations, the radial coordinates
and torso sagittal chart center use physical-coordinate monotone
Hermite derivatives. At a shared knot the same weighted physical
secant slopes determine the tangent; the old equal-index
derivatives could cause a derivative discontinuity wherever
an anatomical station has a shorter adjacent physical interval.
Torso interpolation uses actual vertical y; limbs use physical
center spacing and actual section frames. No user body mesh is
globally stretched.

## Reproduction

```sh
python tools/anatomy/extract_gluteal_sheet.py <v3-selected-dir> \
  docs/anatomy/gluteal-sheet-reference.json src/glutealSheetFit.ts
node tools/anatomy/export_soft_tissue_preview.mjs male --envelope-only --gluteal-witness
node tools/anatomy/export_soft_tissue_preview.mjs female --envelope-only --gluteal-witness
```

The rendered CPU evidence is temporary; only numerical receipts,
source coefficients and reproducible code are versioned.

## Independent actual gluteal contact witness

Four new closed connected solids per profile, zero nonmanifold
edges and zero sampled penetrations between medius and maximus,
or between these new solids and their actual bone meshes.
Independent sampled vertex ray parity and triangle distance
check (>0.10 mm): 5,458 M / 5,337 F samples, 68/28 remaining
penetrating points with neighboring muscles. Maximum 12.82/6.66
mm at the tensor fasciae latae (not yet used as an obstacle);
other muscle contacts maximum 2.49/0.76 mm. These are neither
a zero collision claim nor a validated fascia/contact model.
The source-scaled gluteus maximus lateral extent is
178.72/167.45 mm M/F, compared with the old 278.58/246.65 mm and
independent external hip half-breadth 163.63/169.23 mm. The
actual medius extent is 173.75/169.18 mm. Independent target
volumes per muscle are preserved: maximus 1014.457/738.675 ml,
medius 376.172/274.792 ml. Mismatch with the external envelope
is not removed by changing these population volume targets.

```sh
python tools/anatomy/gluteal_contact_input.py male.json.gz female.json.gz |
  python tools/anatomy/check_cartilage_contacts.py gluteal
```

## Actual P30 → P31 neutral geometry

Longitudinal turning angles are from actual emitted Cartesian
ring points, not from the stored radial scalar alone. The
intended localized navel area is excluded from broad roughness.
Independent horizontal section intersects actual emitted skin;
the convex tape proxy is not raw mesh perimeter.

| Witness | Male P30 | Male P31 | Female P30 | Female P31 |
|---|---:|---:|---:|---:|
| Front waist longitudinal turn P95 (deg) | 25.51 | 7.07 | 21.43 | 5.13 |
| Front waist weighted RMS curvature (deg/mm) | 1.406 | .382 | 1.127 | .351 |
| Central torso longitudinal turn P95 (deg) | 19.19 | 18.98 | 19.29 | 16.47 |
| Central torso weighted RMS curvature (deg/mm) | .858 | .812 | .966 | .893 |
| Central torso weighted RMS turn (deg) | 8.28 | 8.80 | 11.10 | 10.68 |
| Raw waist tagged ring (mm) | 995.46 | 931.05 | 883.67 | 845.04 |
| Unified actual waist convex tape proxy (mm) | 988.56 | 927.63 | 876.40 | 840.16 |
| Independent ANSUR waist target (mm) | 894.28 | 894.28 | 826.81 | 826.81 |

Chest remains a separate limitation: isolated regional tape
1036.80 M / 981.04 F versus independent ANSUR 1015.58/914.90
mm. At shoulder level the unified horizontal section joins
the arms; its larger raw/convex perimeter is not the chest tape
measurement. No target correction is made using joined arm loops.

P31 actual body skin 304,924/262,798 vertices and
609,844/525,612 triangles M/F; fat outer interface
297,370/256,746 vertices and 594,736/513,516 triangles.
All four surfaces one connected closed component, zero
nonmanifold edges. Female four sub-grid inward-facing cavities
totaling 51.891 mm³ were removed under the existing cavity
rule, no detached positive exterior component deleted.
Maximum ring normal-interface support residual 0 mm for both.
Actual support samples >3 mm outside: 0/53,947 M and
6/50,247 F, all six at the bilateral superior shoulder
scapular cartilage patch 2, maximum 10.624 mm. Its explicit
support allocation is pending. The navel feature remains
localized. This is a more continuous physical contour, not
a complete or clinically certified external anatomy model.

```sh
python tools/anatomy/check_skin_membrane.py <P30-final-witness.json.gz> \
  <P31-male.json.gz> <P31-female.json.gz>
```
