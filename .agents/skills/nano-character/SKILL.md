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

5. For depth and expression adjust faceMorphs in [-1,1] using the keys from window.nanoRig.read(). There are 32 controls including mouthCurve, gazeX/Y, eyeSpacing, eyeDepth, lidFold, templeWidth, cheekVolume, chinDepth, jawAngle, noseTip and noseCurve. Start with proportions, then fit points. Use styleVariant 0–7 (7 side part), secondaryVariant 0–5 for beard (4 outline, 5 dense), gearVariant 0–5 (4–5 plaid), glasses 0 or 1. Sample skin, hair and iris colors under diffuse light. Set build, shoulderWidth, scale and featureScale only when visible. Keep guesses explicit. No embedded detector. The agent supplies landmark coordinates.
   - Add samples to the portrait object as needed, up to 64 points total. A key such as `"@-480,25"` selects a location on the original front UV disk in thousandths (right and up positive, radius under 1000). Its value is the desired photo coordinate [x,y,depthOffsetMm]. A sparse point set is usually preferable. Points close together with conflicting targets can fold the mesh.
   - For extra landmarks see the marks table, including jawCornerL/R, chinL/R, noseBase, philtrum and cheekboneL/R. For optional skin marks use spots as a list of [u,v,radius] in unit disk coordinates, radius in texture pixels. Use [] to clear. Use the same shape recipe across poses. Do not estimate hidden eye or depth details with unwarranted precision.
6. Check the returned XY residuals in canonical mm (63 mm between pupils). Inspect window.nanoRig.view(0), view(45), view(90) as PNG data URLs, or use the dialog buttons. For matched photos, view(yaw, pitch, roll) uses degrees about the head-local axes. Compare silhouette, lids, nose profile, lips and jaw against the same view. Check for floating eyes, beard clipping and surface folds. Correct landmarks or morphs, re-render, retain the better recipe. Small residuals alone cannot prove identity.
7. window.nanoRig.read() returns the portable fit and controls. Apply it on the same base preset. Set portrait to null to remove fitting. Use the existing Save control for the whole local look. Keep only the recipe when sharing is authorized.
8. When changing code, hoist invariants, reuse buffers and cache textures by input. Run the portrait test, check head and attachments in motion and report source byte delta excluding dependencies, tests and skills. Keep visible detail. Do not sacrifice accuracy for line count.

## TRELLIS.2 meshes

For prepared 03_clean characters, skip portrait fitting. Use Node 24 directly.
Inspect once with `node tools/edit-mesh.mjs input.glb`. Quality is [unique exact XYZ, components, boundary edges, edges shared by >2 triangles] after joining coincident positions for analysis only. Flag damaged topology before rigging. Duplicated shading vertices do not buy extra facial detail.

Create a variation with `node tools/edit-mesh.mjs input.glb new.glb shoulders=.4 waist=-.2 head=.12` or pass @edit.json. Never edit the source. Browser equivalent after opening the GLB in Surface: `nanoRig.mesh.patch({shoulders:.4,waist:-.2,head:.12})`. Use nanoRig.mesh.read() for the compact recipe, apply({}) to reset, exportGLB() for bytes, close() to resume the procedural character. No need to send buffers or vertex lists to the agent.

Controls [-1,1]: height, width, depth, head, shoulders, chest, waist, hips, legs. Torso bands assume an upright full body, Y up. For props or corrections use moves, up to 32 [x,y,z,rx,ry,rz,dx,dy,dz] rows. Origin is the bottom center of the dominant component bounds (at least 90% of unique points), otherwise total bounds. Unit = original height. Radii > .001, displacement per axis up to .25. Example: {"moves":[[0,.9,.04,.08,.1,.1,0,0,.01]]}. Inspect for folds. Edits are recomputed from the original each time. Static, single untransformed indexed triangle GLB with float positions/normals, normalized uint16 RGBA shade and uint16 indices only. No topology repair or rebaking. Always start from the original static GLB.

### Humanoid rig and in-place walk

For a normalized Y-up, +Z-facing A-pose with distinct boots and arms, use one command:
`node tools/edit-mesh.mjs input.glb new.glb --walk stride=.5 seconds=1.12 shoulders=.38 legs=.38`.
Use --rig for bind pose only or omit both flags for static geometry. Save a small JSON preset with edit, mode, stride and seconds and use @preset.json instead of repeating flags. Output must be a new path.

Browser: load via Surface or nanoRig.mesh.load(arrayBuffer), then nanoRig.mesh.patch({legs:.38}) and nanoRig.mesh.motion('walk',{stride:.5,seconds:1.12}). Modes static, rig and walk select the preview and GLB export. The second argument is optional. Use .exportGLB() to obtain the selected bytes. A stride spans two steps, scaled by leg length (.2–.8). Cycle duration .6–2 seconds. To advance the character in +Z use animations[0].extras.stride per cycle in model units. No translation along the path is baked. Preview speed and pause do not change the exported clip.

Inspect the knees and elbows in profile and watch for fused cloth. The automatic 19-bone template is approximate. No fingers, cloth simulation or quadruped rigs. Rigged exports are for a GLTF viewer or game engine. Reload the static source plus preset for further editing.
