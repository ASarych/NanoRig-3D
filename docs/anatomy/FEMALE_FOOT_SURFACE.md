# P44: measured foot sections and local distal reconstruction

The P42 actual preview had a visibly coarse, irregular foot exterior
and tiny detached positive components. The former main foot used six
generic ellipses with a changing centerline and mostly 5 mm global
extraction. That is not an anatomical foot cross-section model.

The same [HuBMAP HRA female skin v1.3](https://3d.nih.gov/entries/3DPX-020986?version=1)
used for P39/40 provides 43 left-foot cross sections at 5 mm source
spacing, from actual rear heel to the measured broad forefoot.
All shape numbers are extracted from the exact [CC BY 4.0 source](https://hubmapconsortium.github.io/ccf/pages/ccf-3d-reference-library.html#license),
SHA-256 in `female-foot-reference.json`, via the published script
`tools/anatomy/extract_female_foot.py`. Each plane retains numerical
center, breadth, height, and 64 normalized angular radii. The heel
width reference is 71.901 mm, main forefoot 80.200 mm, and the source
ankle proxy is registered from the existing actual HRA tibia. A plane
6 mm above this proxy clips the otherwise continuous leg/torso; it is
an extraction boundary, not a measured anatomical cap.

Register the posterior heel, actual ankle, and actual current metatarsal
head position in independent sagittal coordinates. External heel and
forefoot breadth are separate current anthropometric targets; vertical
thickness uses the actual standing ankle height. Normalize the source
sole tilt using the observed heel and forefoot low regions; actual
generated bone and tissue coverage remains authoritative. Retain local
shape factors and register fixed transverse/vertical section planes
perpendicular to the sagittal direction; never use a bent center path
to infer those planes. Solve the same physical SAT/cutis membrane on
these source-shaped sections, with real cortical, ankle cartilage and
distal tendon supports. The separate actual toes keep their own bones
and surfaces, not the donor toe shape.

Only the adult female direct profile uses this conditional exterior
source. Single subject shape is not a population, a measured loaded
foot posture, or an accurate plantar pressure/arch model. A local 2 mm
foot field is extracted and joined to the coarse leg through the same
conforming annular seam previously implemented for hands; global body
extraction stays at 5 mm, and actual patch failure is explicitly
reported. No extra overlapping sock mesh. The full physical/visual
witness remains pending until extraction.


## Actual combined P43/P44 extracted female surface

Request 900 / 600 / 900 mm. One actual neutral profile, color-only
coverage; 939.71 / 688.67 / 901.54 mm (P42: 939.34 / 701.57 /
900.72), global natural waist minimum 684.76 mm, current registered
physical lower regional tape 676.70 mm. The cavity remained 4,942.465
ml, zero sampled selected intrusions. 108,164 actual bone and 51,480
soft-tissue samples, zero outside skin >3 mm. Independent left-foot
physical minimum (skin + SAT, actual normal proxy) on 2,752 rays:
zero shortfalls >0.1 mm, max numerical shortfall 0.000070 mm.

| Foot geometry witness, actual body mesh below ankle +5 mm | P42 | P44 |
|---|---:|---:|
| Left minimum vertical coordinate vs nominal floor | -11.15 | -1.00 mm |
| Left whole foot AP bounding length (source target 243.51) | 250.03 | 250.26 mm |
| Left whole foot width (source forefoot target 92.10; bounds proxy) | 108.12 | 102.06 mm |

The bounding width is not necessarily the designated living forefoot
plane, and the 1 mm residual sole difference is not a clinical
biomechanical ground-contact simulation. Actual source error remains
visible rather than clipping the final geometry.

Both 43-station local fields and both 2 mm skin/fat patches succeeded.
Left skin seam 236 coarse +609 fine boundary vertices (845 joined
triangles); right 236 +615 (851). Actual entire body skin 475,433
vertices /950,874 triangles, **one connected component**, zero
non-manifold edges, no discarded cavity or unsupported island nodes.
P42 three-component skin is superseded. The global body resolution
remains 5 mm and existing hand patches 1.75 mm also succeeded.
Approximate shell total 57.33 L versus independent mass-derived
tissue-only 51.32 L (gas/neck-overlap limitation remains). Muscles,
especially their mutual shapes and attachment transitions, still
need quantitative improvement; this package does not establish an
exact 90/60/90 or fully natural body.
