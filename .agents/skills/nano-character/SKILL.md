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

Controls [-1,1]: body (`height`, `width`, `depth`, `head`, `shoulders`, `chest`, `waist`, `hips`, `legs`) and auto-anchored face (`eyeSize`, `eyeSpacing`, `eyeHeight`, `browRidge`, `noseLength`, `noseWidth`, `noseBridge`, `mouthWidth`, `lipFullness`, `mouthCurve`, `cheekbones`, `jawWidth`). Torso and facial bands assume an upright full body, Y up, +Z forward (facial anchors are auto-detected from neck pinch + central nose peak and exposed on `mesh.info.face`). For props or corrections use moves, up to 32 [x,y,z,rx,ry,rz,dx,dy,dz] rows. Origin is the bottom center of the dominant component bounds (at least 90% of unique points), otherwise total bounds. Unit = original height. Radii > .001, displacement per axis up to .25. Example: {"moves":[[0,.9,.04,.08,.1,.1,0,0,.01]]}. Inspect for folds. Edits are recomputed from the original each time. Accepts static, single untransformed indexed triangle GLB with float POSITION/NORMAL, uint16 or uint32 indices (up to 250k verts), optional COLOR_0 (uint16/uint8/float32), and optional TEXCOORD_0 + TANGENT + embedded PNG/WebP PBR textures (baseColor, normal, metallicRoughness) preserved intact through edit and rig export. No topology repair or rebaking. Always start from the original static GLB.

### One command for a humanoid

Use the original upright normalized 03_clean A-pose with separated limbs and actual 3D volume. A new destination is required. No UniRig, model weights, Blender, browser or vertex dump is needed.

```sh
node tools/edit-mesh.mjs source.glb animated.glb --library profile=dwarf bones=mixamo --audit
```

This fits NanoRig.Humanoid.1 once and writes a single GLB with the same 19 joint hierarchy and nine locomotion loops on each character (`--library-full` exports all 14 clips including game poses). Each mesh gets its own weights and joint translations. Select neutral (default), female, male or dwarf by art direction. Never infer a person's sex from a mesh. All motion styles are available to all profiles. The profile sets defaults for pelvis, trunk, foot spacing, arm carriage and knee bend.

- Core locomotion (9 clips, `--library`): Idle, Relaxed, Walk, March, Sway (hip-led), Swagger (rolling shoulders and wider stance), Jog, Run, Sprint.
- Extra game clips (included in `--library-full` or individually): `--tpose`, `--combatIdle`, `--jump`, `--turnLeft`, `--turnRight`.
- Bone name retargeting: pass `bones=nanorig` (default), `bones=mixamo` (`mixamorig:*`), `bones=ue` (`pelvis`, `thigh_l`, ...), or `bones=unity` (`UpperArm`, `LowerLeg`, ...). Exported skin records `extras.boneStandard`.
- Joint corrections & rigid props: override fitted joints with `jointOffsets={"LeftShoulder":[0,0.02,0]}` (each axis within ±0.15) and lock rigid accessories/weapons 100% to a bone with `rigidAttach=[{"bone":"RightHand","patch":"sword-1"}]` or `[{"bone":"Head","box":[-0.15,0.82,-0.15,0.15,1.02,0.15]}]`. All options also work inside `@recipe.json`.
- Headless rig audit: pass `--audit` (with or without an output GLB) to get JSON deformation diagnostics (`ok`, `maxEdgeStretch`, `p99EdgeStretch`, `footFloorPenetrationMm`, `limbTorsoCollision`, `jointSymmetryDelta`, `worst`, `hotspots`, `warnings`) without launching a browser.
- For a single clip use its lowercase flag instead of --library, for example `--swagger profile=dwarf bow=.8` or `--sway profile=female hips=.3 hipSwing=1.2`. Use --rig to export a skeleton alone. No flag means static unless @preset.json provides a mode.
- Body edits affect all clips. For one clip, hipSwing 0–2 scales pelvic motion and bow 0–1 turns knees outward. Stride spans two steps in leg-scaled model units (.2–.8 walk, .2–1.4 run). Seconds per cycle .6–2 walk, .5–2 run, 1–6 idle. Leave timings unset for default styles.
- Browser after `nanoRig.mesh.load(arrayBuffer)`:
  - `nanoRig.mesh.motion('sway',{profile:'female',hipSwing:1.15})` for preview, `.rigConfig({bones:'ue',jointOffsets,rigidAttach})` for rig tuning, `.exportGLB()` for selection, `.library('female',{includeExtra:true,bones:'mixamo'})` for clip packs.
  - `nanoRig.mesh.audit()` runs headless deformation audit and updates the panel; `nanoRig.mesh.heatmap(true|false)` toggles per-vertex stretch heatmap in the viewport.
  - `nanoRig.mesh.sheet('walk',{overlay:'none'|'stretch'|'skeleton'|'equipment'})` renders a 2×4 PNG contact sheet (Front/Side/Back/3/4 bind turnaround + 4 animation phases) as a data URL without disturbing live viewport state.
- For travel in +Z use each glTF animation's extras.stride per cycle, scaled by world size. Motion is in place. Check the shoes, elbows and skirt from the side. Joined clothing, broken topology and nonstandard poses may need corrections. No cloth or finger solver. Use the original mesh plus recipe to edit again.
- Skin binding automatically detects equipment candidates and estimates an individual stiffness for each patch, in addition to limiting stretch with sprint poses and welded edges. No new bones or runtime simulation. Detection is heuristic, not a guaranteed material/semantic segmentation; fused body surfaces and cloth spanning both legs can still deform.
- Inspect the candidates without exporting a model: `node tools/edit-mesh.mjs source.glb --rig`. The returned `equipment` array contains id, kind, vertices, and stiffness (0 = flexible, 1 = maximum rigidity). To override specific IDs, use `equipment={"equipment-id":0.9}` as a single shell-quoted token in the command, or put the map in a normal preset JSON alongside edit, mode and profile. Pass `equipment=false` for the previous automatic binding without equipment-specific stiffness; the default is true. IDs apply only to the same original mesh and detector.
- Browser after load: `nanoRig.mesh.equipment()` returns the state including equipmentParts, with no per-vertex data; `nanoRig.mesh.equipment({"equipment-id":0.9})` replaces overrides, `.equipment(true)` resets to defaults and `.equipment(false)` disables equipment binding. Select a patch in the viewport by clicking its row or calling `nanoRig.mesh.highlight(id)`; call `.highlight(null)` to restore the original colors. Preview tint is never exported. Existing body edits, motion and profile remain. Use the same original static GLB for rebinding and compare edge lengths in walk, swagger and sprint. Separate actual rigid objects when exact preservation or collision-free movement is essential.

### MCP server (agent tool integration)

Run `node tools/mcp-server.mjs` over stdio (zero dependencies, JSON-RPC 2.0) to expose typed tools directly to coding agents:
- `inspect_glb` (`inputPath`)
- `detect_equipment` (`inputPath`, `edit?`, `jointOffsets?`, `rigidAttach?`)
- `audit_rig` (`inputPath`, `edit?`, `equipment?`, `jointOffsets?`, `rigidAttach?`, `profile?`, `modes?`)
- `rig_and_edit` (`inputPath`, `outputPath`, `mode?`, `edit?`, `profile?`, `bones?`, `equipment?`, `jointOffsets?`, `rigidAttach?`, `audit?`)
- `batch_rig` (`defaults?`, `items`)
