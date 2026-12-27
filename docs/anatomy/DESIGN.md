# Bone-first anatomy specification (v18 — TypeScript Studio Engine)

Normative architecture for NanoRig 3D procedural human anatomy (head + full-body skeleton).

## Forward Pipeline
1. **Identity & Archetype**: `sexProfile` (`male` | `female`), normalized morph controls in `[-1, 1]`, plus expression (`blink`, `jawOpen`) and tissue controls (`adiposity`, `muscleMass`, `age`).
2. **Skeletal Dimensions**: Coupled cranial scales (`sx`, `sy`, `sz`) and post-cranial skeletal ratios (stature, biacromial shoulder breadth, ribcage depth/width, pelvic iliac breadth & subpubic angle, femoral Q-angle, diaphysis gracility).
3. **Constrained Skeletal Landmarks & Bone Fields**: Named bilateral landmarks (`condyle`, `coronoid`, `gonion`, `body`, `chin`, `zygoma`, `temple`, `glabella`, `nasion`, `orbit`, `mastoid`, `ear`) in millimetres (`Y` up, `Z` forward, `X` lateral). Mandible articulates around the bicondylar axis (`jawOpen`).
4. **Muscle & Tendon Fields**: Swept tapered segments anchored strictly to bone landmarks (`temporalis` → `coronoid`, `masseter` `zygoma` → `gonion`, `buccinator`, continuous perioral `orbicularis oris` ring, `orbicularis oculi`, cervical `SCM` & `trapezius`).
5. **Cartilage Fields**: Separate nasal septum/lateral/alar cartilage and paired auricular cartilage (helix, concha, tragus).
6. **Subcutaneous Fat Fields (Separate Layer)**: Distinct malar, buccal, nasolabial, and submental fat compartments with `adiposity` scaling and `age`-driven vertical redistribution.
7. **Regional Skin Envelope & Cavities**: Composite outer envelope with regional tissue thickness, continuous anterior orbital aperture + globe clearance (`>= 0.35 mm`), oral fissure, and separate eyeball geometry.
8. **Isosurface Extraction & QA**: Watertight Marching Cubes with analytic SDF gradient normals, connected-component & manifold validation, and glTF 2.0 (`.glb`) export.
