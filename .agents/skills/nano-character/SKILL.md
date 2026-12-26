---
name: nano-character
description: Use for NanoRig procedural people, matching a person from photo references, editing face and body recipes, and validating identity across views.
---

# Nano Character

Adapted for procedural people from nano-scene and nano-code2video (Copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES, Apache License 2.0, see ../LICENSE). Replaces terrain, video and audio rules with portrait fitting and rig checks.

1. Keep human generation deterministic and compact. Use one landmark table in src/portrait.ts, one deformed UV surface and the existing rig. Share formulas across presets. Preserve other species. No stored meshes, photo textures, model weights or new dependencies.
2. Inspect the supplied neutral frontal image. Use image left and right, even for selfies. Coordinates are pixels from top left in a single scale on both axes. Do not stretch a crop. If no image is available, ask before claiming a match. Never commit a personal photo or recipe without permission.
3. Select human, preferably reset first. Start with both pupil centers, nose tip, lip corners and bottom of chin. Add cheek and jaw contours, brow centers, nose wings and visible lip or eye landmarks. Skip occluded optional points. The third coordinate is a signed depth *offset* in model mm, positive toward camera, limited to ±15. Estimate only with profile evidence. One image leaves depth uncertain.
4. Run window.nanoRig.apply(look) in the app integration or paste the JSON in «Портрет по фото». Example synthetic input

```json
{"portrait":{"eyeL":[100,100],"eyeR":[200,100],"nose":[153,159,4],"mouthL":[110,208],"mouthR":[190,205],"chin":[148,292],"cheekL":[26,127],"cheekR":[275,127],"jawL":[54,223],"jawR":[251,222],"browL":[97,69],"browR":[202,72],"wingL":[124,169],"wingR":[176,170]},"faceMorphs":{"noseWidth":0.25,"lipWidth":0.55},"primaryColor":"#bc8767","accentColor":"#32221b","eyeColor":"#644732","styleVariant":3,"stubble":0.08}
```

5. For depth and expression adjust faceMorphs in [-1,1] using the keys from window.nanoRig.read(). Use styleVariant 0–6, secondaryVariant 0–3 for beard, gearVariant 0–3. Sample skin, hair and iris colors under diffuse light. Set build, shoulderWidth, scale and featureScale only when visible. Keep guesses explicit. No embedded detector. The agent supplies landmark coordinates.
6. Check the returned XY residuals in canonical mm (63 mm between pupils). Inspect window.nanoRig.view(0), view(45), view(90) as PNG data URLs, or use the dialog buttons. Compare silhouette, lids, nose profile, lips and jaw against the same view. Check for floating eyes, beard clipping and surface folds. Correct landmarks or morphs, re-render, retain the better recipe. Small residuals alone cannot prove identity.
7. window.nanoRig.read() returns the portable fit and controls. Apply it on the same base preset. Set portrait to null to remove fitting. Use the existing Save control for the whole local look. Keep only the recipe when sharing is authorized.
8. When changing code, hoist invariants, reuse buffers and cache textures by input. Run the portrait test, check head and attachments in motion and report source byte delta excluding dependencies, tests and skills. Keep visible detail. Do not sacrifice accuracy for line count.
