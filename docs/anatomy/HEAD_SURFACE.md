# P28: independently calculated craniofacial skin, facial muscle and cartilage

P27 left the original V19 head surface in place. The exterior was
a broad smooth union of several generic tissue SDFs and a separate
orbital lid mound. The problem is not solved by smoothing a finished
head mesh. P28 replaces that exterior with a source-conditioned
membrane, independently measured cutis and adipose layers, actual
tissue obstacles, and separate thin cartilage solids.

## Direct numeric sources and registration

* [BodyParts3D v4 PART-OF 99%](https://doi.org/10.18908/lsdba.nbdc00837-000),
  The Database Center for Life Science, CC BY 4.0. The original
  skin mesh FJ2810 and actual named frontal/occipital/parietal/
  temporal/zygomatic/nasal/maxillary/mandibular cortices provide 65
  horizontal source sections with 64 directions each
  ([head-skin-source.json](head-skin-source.json)). 2,800 of 4,160
  source angular samples have a cortical ray. Sixteen skin samples
  miss a closed ray near the ocular aperture; bilateral/neighbor
  interpolation is explicitly recorded. The source skin first
  positive radial intersection and cortical outermost ray are
  distinct. A radial gap is not the same definition as normal
  facial soft-tissue depth. Source cranial breadth, sagittal span,
  mandible inferior extent, alveolar proxy, globe center, nose-tip
  extrema and vault top establish registration. No mesh polygon is
  stored or used for generated output.
* BodyParts3D v3 [official archive](https://dbarchive.biosciencedbc.jp/data/bodyparts3d/20110915/BodyParts3D_3.0_obj_99.zip),
  same license and attribution. Fifteen named muscle source
  meshes are converted to actual transverse radial interval
  samples, approximately 2.3-mm vertical spacing and 97
  half-plane directions; actual source cortical outer radius
  is recorded wherever measured. The official archive
  ETag/central-directory SHA256 and exact per-entry CRC/SHA256
  receipts are in [face-muscle-source.json](face-muscle-source.json).
  The two atlas versions have distinct geometrical registration:
  actual source mandible minimum, inferior maxilla, orbital
  ring midpoint/globe center proxy and upper cortical extent
  establish the cross-version vertical map.
* Ten actual named source profiles (frontalis, orbicularis oris,
  depressor anguli oris, zygomaticus major/minor, levator labii
  superioris/alaeque nasi, buccinator, mentalis, sternocleidomastoid)
  now replace the old generic fusiform expressions. The source
  half-plane is mirrored for neutral bilateral symmetry. Where
  the actual source interval is superficial to its actual source
  cortex, transfer the measured gap to the *actual generated*
  cortical ray and retain source interval thickness. A candidate
  farther than 12% of the current cranial AP reference is rejected
  as an uncertain homologous correspondence and uses local
  clearance instead. Deep buccinator and SCM are not blindly
  moved to the outermost skull cortex. Remaining actual
  cortical overlaps solve least outward displacement against
  both generated sides, continuously propagated only between
  occupied source rows. The source cloud and actual margin
  are measured, not extracted as a scaled donor mesh.
  Source masseter/temporalis/oculi shapes are also recorded but
  the currently displayed masseter and oculi are independently
  dimensioned geometric fields, temporalis retains its actual
  bone attachment prior. Individual head expression muscle
  meshes are not yet separately rendered; the runtime retains
  distinct source profiles and the head muscle display is their
  combined implicit field. True fascial compartment and enthesis
  geometry, source volumetric population fits and muscle dynamics
  remain open.

## Independent layer measurements

* [Meng et al., 2022, HFUS 118 adults](https://doi.org/10.1186/s12880-022-00839-w),
  49 male/69 female, Table 2, independently measured epidermis
  and dermis at eight actual facial/neck sites. M/F cutis sums
  (mm): forehead 1.39/1.06; glabella 1.35/1.09; temple
  1.25/.98; eyelid .85/.75; nasal dorsum 1.23/1.12;
  zygoma 1.33/1.07; submandibular 1.23/1.09; neck
  1.17/1.16. These values interpolate spatially; they are
  not whole bone-to-skin thickness and do not multiply with
  adiposity. The source is not a scalp-specific measurement.
* [Iyengar et al., 2018, HFUS 32 adults](https://pubmed.ncbi.nlm.nih.gov/29799829/)
  measured separate subcutaneous depths at forehead 2,
  mental 5, submental/temporal/supraglenoid 6 mm.
  [Kim et al., 53 cadavers](https://doi.org/10.1002/ca.23331)
  independently measured superficial adipose 1.61±1.07 at
  radix/dorsum and 5.14±3.31 mm at perioral sites. These
  supplied measured sites constrain the local source-informed
  SAT field; unmeasured intermediate locations interpolate,
  not new population measurements. `adiposity` residual
  scaling .35 and `cheek` localized .25 are pre-existing
  engineering controls, not clinical BMI regressions.
* [Loukas et al., 80 cadavers/20 CT-MR cases](https://pubmed.ncbi.nlm.nih.gov/16528468/)
  measured mean deep buccal fat-pad total volume 10.2 M /
  8.9 F ml and thickness 6 mm. Replace the old oversized
  superficial ellipsoids with a deep thin volume target
  anchored to the actual maxillary/zygomatic and mandibular
  geometry. This is a simplified smooth total compartment,
  not the individually resolved anatomical lobes or extensions.
  The superficial malar/mental adipose shell is calculated
  separately from the local thickness source and skin membrane.
* [Stephan et al., 2023 adult T-table](https://doi.org/10.1007/s00414-023-03087-x),
  139 studies, >19,500 adults, Table 3. Selected compatible
  bone-to-skin depths (mm): glabella 5.5, nasion 6, prosthion 12,
  infradentale 13.5, pogonion 11, mid-supraorbital 7,
  mid-infraorbital 6.5, zygion 7.5, gonion 12.5; vertex 5.
  These provide independent local geometric soft-tissue priors
  only, mapped to actual generated cortical rays. The source
  individual point-estimate error is approximately 3.5 mm;
  this implementation is not a facial identification system.
* [Masseter ultrasound, 50 young healthy adults](https://pubmed.ncbi.nlm.nih.gov/12905821/):
  relaxed full thickness 11.83±1.19 M / 9.84±1.03 F mm,
  separate from clenching. [Periorbital ultrasound, 52 adults](https://doi.org/10.1111/jocd.70004):
  orbicularis thickness 1.56±.45 mm; replaces the old
  11–15-mm implied ring mound. [Upper lid UBM, 16 adults](https://pubmed.ncbi.nlm.nih.gov/17413626/)
  mean palpebral orbicularis .74 and tarsal plate .91 mm;
  [lower lid UBM, 15 adults](https://pubmed.ncbi.nlm.nih.gov/32942920/)
  pretarsal orbicularis .68 and tarsal plate .57 mm. Tarsus is
  fibrous connective tissue, not cartilage. Actual globe clearance
  and measured palpebral tissue/cutis thickness constrain the
  continuous surface; [498-subject eyelid anthropometry](https://pubmed.ncbi.nlm.nih.gov/18349663/)
  adult opening width 27.0 M/26.8 F, height 8.0 M/8.2 F mm,
  not bony orbit width. A small numerical local tangent transition
  keeps the exterior continuously connected, not pasted lids.
* [External nasal morphometry, 115 young adults](https://pubmed.ncbi.nlm.nih.gov/26116308/):
  nasal external breadth 35.24 M/31.59 F, root breadth
  17.83/17.36 mm. Regional nasal skin preservation is independent
  from bony NLB. The nasal base and actual source plates bound
  the source contour; nostril vestibules are geometric priors
  and may not carve through cartilage. They are not measured
  airway flow, nasal passage or individualized nostril geometry.

## Separate cartilage mesh generation

[head-cartilage-source.json](head-cartilage-source.json) records 5
actual BodyParts3D v4 source nasal cartilage numeric profiles
(FJ2554/5 alar, FJ2556/8 upper lateral, FJ2557 septum).
Explicit midsurface interpolation creates individual closed
thin plates with measured physical thickness. Source horizontal
rows with missing rays are explicit. Cartilage output is not
limited by the coarse head skin voxel interval.

* [Septal mapping, 14 adult cadavers](https://pubmed.ncbi.nlm.nih.gov/20098189/):
  average septal length 33.1±5.3, height 29.9±4.7 mm,
  site thickness .74–3.03 mm. Use the actual generated nasal
  height, subnasale and tip anchors; base/above-base/upper
  thickness follows the measured regional intervals.
* [Upper lateral nasal cartilage, 30 adults](https://pubmed.ncbi.nlm.nih.gov/26916202/):
  width 12.8±1.29, thickness 1.34±.14 mm.
  [Lower lateral cartilage, Vietnamese cadavers](https://pmc.ncbi.nlm.nih.gov/articles/PMC7084047/)
  measured lateral crus at different sites, approximately
  .7–.95 mm thickness. The individual source midsurfaces
  are registered to the actual nasal anchors and independent
  thicknesses; no source polygons are transferred.
* [Healthy auricles US, n=47](https://pubmed.ncbi.nlm.nih.gov/8867746/):
  cartilage .6, subcutis .6, cutis .8 mm. [Young adult ear
  anthropometry, n=341](https://pubmed.ncbi.nlm.nih.gov/16418881/)
  representative M/F height 63.0/59.6, width 33.3/31.25,
  projection 17/16.8 mm, independent cartilage-free lobule
  dimensions around 18×19 mm. The source external dimensions
  do not determine individual helix/concha curvature; these
  shapes and the root/lobule thickness are engineering priors
  anchored to the actual cranial side. Skin/subcutis and
  cartilage remain independently measured layers.
* Seven actual named closed panels: nasal septum, bilateral
  upper lateral, bilateral major alar, bilateral auricular.
  The model's body P24 cartilage solids remain intact.
  Auricular self-folds and nasal airway packing are not a
  complete anatomical study.

## Calculated skin membrane, not a fill

Uniform physical runtime rings (about 3.1 mm spacing, 64
directions) resample the source numerical skin and separate
cortical observations to the actual generated landmarks and
actual cortical top. The source external target and actual
tissue support are distinct. Actual skull, muscle, cartilage,
deep adipose and eyeball data constrain the membrane; the actual
packed source interval endpoints and explicit thin cartilage
vertices are also imposed as numerical lower supports, so
sub-grid thin layers cannot vanish in the coarse sample.

A localized constrained radial obstacle solve and final
curvature relaxation use actual section positions in world
coordinates. The radial inward layer offset is calculated from
the actual local surface normal (including sagittal-center
change), measured cutis thickness and local SAT. Actual
tissue support remains a hard lower constraint; independent
nasal shape and ocular regional support have localized
regularization rather than smoothing the entire nose and
eye into a single surface. The numerical regularizers are
not measured clinical elastic or tension coefficients.

The actual independent exterior is sampled at 2.5 mm and
refined to 1.8 mm if the existing topology/eye QA requires,
without repeating the entire inner tissue field at that
resolution. No positive detached components are filtered to
pass the head QA. Ocular clearance uses actual globe position
and measured layer support. The production head cartilage
display uses the seven independent explicit panels, not
coarse skin voxels. The body and head are still separate
closed rest components, with overlap at the neck. Jaw and
blink remain provisional geometric controls, not biomechanical
skin/muscle simulation.

## Reproducibility

```sh
python tools/anatomy/extract_head_skin_profile.py <BodyParts3D-v4-dir> docs/anatomy/head-skin-source.json
python tools/anatomy/extract_head_cartilage_profile.py <BodyParts3D-v4-dir> docs/anatomy/head-cartilage-source.json
python tools/anatomy/compile_head_sources.py docs/anatomy/head-skin-source.json docs/anatomy/head-cartilage-source.json src/headAnatomyFit.ts
python tools/anatomy/extract_face_muscles.py <selected-v3-source-dir> docs/anatomy/head-skin-source.json docs/anatomy/face-muscle-source.json --runtime src/faceMuscleFit.ts
node --experimental-strip-types tools/anatomy/export_head_preview.mjs female > /tmp/head-female.json
node --experimental-strip-types tools/anatomy/check_head_layers.mjs female
python tools/anatomy/check_head_surface.py /tmp/head-female.json
```

## Actual neutral verification

[head-p28-witness.json](head-p28-witness.json) preserves all
individual groups, source receipts, geometry and numerical
witnesses. Initial F one-side source muscle sample: 750/5,412
penetrations >0.5 mm, before actual cortical registration.
Final bilateral M and F each: **0/10,824** sampled muscle
points penetrate the actual generated cortical field >0.5 mm;
0/10,824 lie outside the calculated exterior by >1 mm.
Initial F nasal/auricular sample 95/3,918 outside >1 mm;
final M/F **0/3,918**. These are sampled field witnesses,
not exact intermuscular collision/volumetric proof.

M/F source superficial cortical registered rays 1,001/1,002;
one uncertain outer-ray correspondence rejected in each
profile. Maximum registration offsets 17.55/19.41 mm,
additional clearance offsets 15.47/8.87 mm. These large
differences demonstrate remaining source-versus-generated
skull shape uncertainty, not validated individual muscle
attachment fidelity. All sampled final local packing rays
resolved. Seven separate cartilage panels per head are each
one closed oriented manifold with positive volume.

M skin 109,546 vertices/219,204 triangles; F skin 191,272/
382,604. Both single closed manifold, zero boundary or
nonmanifold edges. Independent exact point-to-triangle sphere
clearance M **0.6715 mm**, F **0.6933 mm** (minimum across
both sides); not just maximum-grid or vertex clearance.
Normal cutis thickness and actual SAT ranges are in the
witness. Normal ring-mean cutis 1.19–1.26 M / .978–1.117 F
mm; calculated SAT ring means range .012–4.70 M / .012–5.09 F
mm including terminal cap and crowded support. The very thin
residual SAT is explicit rather than claimed as fully calibrated. M/F head geometry buffers (positions + normals fp32,
indices uint32) 5.26/9.18 MB; not a GLB file size.

Local TypeScript lint and production build PASS. Four selected
integrated tests PASS, including the existing 12 head morph
cases (male/female, broad/long skull, vault controls, aging,
jaw/midface, jaw narrow/open, blink half/closed), GLB round trip,
independent layer response and explicit cartilage topology.
No generated review screenshots are committed.

The real clothed body / neutral head witness remains a
procedural **anatomical prototype**, not convincingly natural
human skin. Facial contour is smoother than the inherited
generic head, with individual nose, palpebral opening,
separate cartilage and lobe, but brow/eye region, cheeks,
mouth, ear folds and the underlying primitive cranial
surfaces remain visibly artificial; individual shape
accuracy, full facial dynamics, and integration of the
two neck components still require work.
