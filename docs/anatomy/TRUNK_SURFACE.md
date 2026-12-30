# P27: source-conditioned thoracic support, independent axillary landmark

## Evidence and scope

P26 exposed thoracic width, axillary merging and excessive skin
support. P27 treats these as separate numerical and anatomical
problems. It does not scale the assembled body to a desired girth.

**Vertebral-body registration.** The P25 source reference was the
bounding-box midpoint of each full vertebra including its posterior
processes; the runtime reference is the vertebral body. Using the
same [BodyParts3D v4](https://doi.org/10.18908/lsdba.nbdc00837-000)
CC BY 4.0 atlas (The Database Center for Life Science), the actual
anterior cortical surface defines the body-height interval. At five
near-body planes and three lateral offsets, the most anterior valid
cortical AP interval identifies body center and depth. This corrects
source AP offsets by roughly 16–25 mm and vertical positions by up
to 15 mm. Source skin sagittal shape is registered to these actual
body references, not process-containing whole bones. The mixed
depth/width/girth targets remain independent ANSUR measurements;
where actual tissue obstacles prohibit a target depth, the actual
front/back support midpoint is used and the residual retained.
[Source measurement receipt](vertebral-body-registration.json).

**Trunk muscles.** BodyParts3D v3, official archive
[download](https://dbarchive.biosciencedbc.jp/data/bodyparts3d/20110915/BodyParts3D_3.0_obj_99.zip),
CC BY 4.0 (The Database Center for Life Science). The compact
[section receipt](trunk-muscle-sections.json) records source mesh
identifiers, archive ETag/central directory SHA256, individually
verified entries (CRC32/SHA256), actual source attachments and
numeric sections. Source meshes are not emitted or committed.

* Rectus abdominis (FMA13378), supraspinatus (FMA32545),
  infraspinatus (FMA32548), teres minor (FMA32554): 14/15,
  14/15, 13/15 and 15/15 source sections respectively pass the
  nonelliptical section filter. Missing stations explicitly
  interpolate the nearest valid measurements. Actual bone-surface
  attachments and independent population-conditioned volumes
  govern generation, not a scaled source mesh.
* Latissimus dorsi (FMA13359) and serratus anterior (FMA13399)
  are curved sheets, not fusiform ellipses. Each supplies 22 source
  horizontal bands, with 17 angular inner/outer thickness samples.
  The largest contiguous angular source band is kept: for serratus,
  mean retained angular support is about 92%, worst 52%; some
  individual digitations thus remain omitted. Multiple radial
  intervals retain the outermost interval. Registration uses actual
  generated vertebral body, ribs, scapula, humerus; actual rib
  cortex must remain inside the sheet and serratus must stay
  beneath latissimus. Sheet thickness is solved to the independent
  muscle volume; the available lateral envelope constrains spread,
  not the volume. The source-inferred lateral band is an anatomical
  prior, not a measured fascial compartment boundary.
* Separate bilateral infraspinatus and teres minor replace the
  former combined Riem group. Their source donor volumes (110.334
  and 37.751 ml) establish the split .745/.255; the combined
  Riem target is conserved. 128 generated named muscle objects
  now replace 126; 26 wall muscle objects remain separate.
  Six source-conditioned muscles per sex are closed independent
  meshes with exact attachments, no nonmanifold edges.

**Independent axilla.** ANSUR II standing landmarks, military
adult population (4,082 male, 1,986 female; see
[fit receipt](axilla-landmark-fit.json)), and measurement protocol
[ANSUR II Measuring Handbook](https://mreed.umtri.umich.edu/Anthro/Hotzman_2011_ANSURIII_Measurements_a548497.pdf).
Predict axillary fold height below acromion from stature and
chest breadth with installation-level holdout, rather than using
an arbitrary shoulder fraction. M/F holdout RMSE 10.05/10.12 mm;
independent axilla-above-chest RMSE 17.25/22.10 mm. Runtime
acromion is the actual generated scapular landmark. Apply
bilateral local torso/arm separation, using actual generated arm
axis and independent breadth/biceps reference; below the fold,
zero artificial smooth union near the separation boundary.
The 2 mm clearance / 18 mm transition are engineering choices,
not measured skin tension. Actual tissue lower bounds take
priority and conflict magnitude is retained. Crossing muscle
samples below the fold belong to the torso, not both torso and arm.
Biceps flexed circumference is only an approximate neutral-radius
prior. The standing source and generated slightly abducted pose
are not identical.

**Tape versus raw loop.** The ANSUR chest circumference protocol
uses a tensioned tape bridging depressions, not the raw curve
length (Handbook 6.4.25, p.101, at the chest landmark, quietly
maximal respiratory measurement and female bra protocol).
Both metrics are explicitly preserved. The convex-hull perimeter
of the regional *skin* horizontal section on the independent chest
height is a geometric tape proxy, not simulated pressure or
clothing. The actual unified skin/multi-component section is also
measured; it includes arms when actual sections merge and is
therefore not interchangeable with a chest tape measurement.

## Actual neutral witness

[trunk-p27-witness.json](trunk-p27-witness.json) contains M/F
measured outputs and old/new tape comparison. M regional
same-height tape proxy **1081.38 → 1036.61 mm**, source 1015.58;
F **1133.76 → 1008.29 mm**, source 914.90. M/F section widths
375.09 → 336.63 / 378.87 → 319.35 mm. M/F unified chest section
still contains joined arms; independently reported tape proxies
1265.47/1203.06 mm are not evidence of a valid unified chest girth.
Actual skin bound conflicts remain 13.47 M / 13.54 F mm.
Independent waist residual gets worse in M, 992.75 → 1034.47 mm
versus 894.28, and F waist 958.83 mm remains excessive. The
rectus support shift indicates source versus generated bone
placement still differs. We do not force match the surface.

All actual named muscle volumes are within 0.09% M, 0.385% F of
their independent targets. Both skin exterior and fat outer
interfaces are single closed manifolds. Four F sub-grid enclosed
air pockets (combined 65.93 mm³; negative signed volume only)
are excluded from the *exterior* skin mesh, not hidden positive
tissue islands; raw field retains these pockets. There is no
filtering of detached positive skin. M/F calf and thigh bilateral
midline field non-overlap unchanged. Support outliers above 3 mm:
M 14/31,947 (max42.52, gluteal and thyroid support), F 11/29,980
(max8.02); actual group IDs retained. Female breast cap remains
324.395 ml each vs 325.36 target.

The true generated neutral clothed CPU render has a more
natural thoracic width, but shoulders/axilla, waist, hip,
ankles and the inherited facial surface remain prototypes.
There is no claim of photorealism, personal likeness, or
complete anatomic soft-tissue packing.

## Reproducibility

```sh
python tools/anatomy/extract_vertebral_body_registration.py <BodyParts3D-v4-dir> \
  docs/anatomy/skin-shape-reference.json docs/anatomy/vertebral-body-registration.json
python tools/anatomy/extract_trunk_muscles.py <v3-selected-dir> docs/anatomy/trunk-muscle-sections.json \
  --skin-registration docs/anatomy/vertebral-body-registration.json
python tools/anatomy/compile_trunk_fit.py docs/anatomy/trunk-muscle-sections.json src/trunkMuscleFit.ts
python tools/anatomy/fit_axilla_landmarks.py <ANSUR-M.csv> <ANSUR-F.csv> \
  docs/anatomy/axilla-landmark-fit.json src/axillaFit.ts
node --experimental-strip-types tools/anatomy/export_soft_tissue_preview.mjs female --envelope-only > /tmp/neutral-f.json
python tools/anatomy/check_chest_measurement.py /tmp/neutral-f.json --reference 914.8981250568413
```

P30 abdominal wall generation and independent local thickness/whole-volume validation: [ABDOMINAL_WALL.md](ABDOMINAL_WALL.md).
