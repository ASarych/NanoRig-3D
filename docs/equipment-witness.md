# Equipment binding: CPU witness

Baseline: `f95c75074c2f382941dfe769db020e3a8d2a8c91` (pose-aware welded binding).
These are within-character comparisons of the same static geometry, rest skeleton and animation data. The current source-directory meshes do not match the archived controls: e.g. Viconia has 17,983 vs 17,134 vertices. Controls here are the untouched static attribute/index bytes extracted from the archived baseline GLBs. No character files are distributed.

| Character | Patches | Indexed edges | Stretch >1.5 before / after | Compression <0.5 before / after | Other six clips: stretch before / after | GLB bytes, both |
|---|---:|---:|---:|---:|---:|---:|
| Viconia | 46 | 40313 | 628 / 574 | 1055 / 542 | 434 / 365 | 1253608 |
| Yoshimo | 25 | 38964 | 380 / 211 | 397 / 205 | 206 / 104 | 1144432 |
| Keldorn | 47 | 42681 | 158 / 114 | 251 / 107 | 100 / 62 | 1400636 |
| Korgan | 26 | 39440 | 1006 / 818 | 644 / 418 | 690 / 508 | 1193544 |
| Mazzy | 30 | 40538 | 400 / 264 | 652 / 277 | 228 / 131 | 1247736 |
| **Total** | **174** | **201936** | **2572 / 1981** | **2999 / 1549** | **1658 / 1170** | **0 added bytes** |

For each distinct indexed edge with rest length >0.002 character height, measure max/min posed-to-rest length ratios across 12 uniform phases each of Walk, Swagger and Sprint. Count an edge once per metric, not once per frame. The second suite uses six offset phases of each of the other six animations on the **same** five characters; it is independent motion coverage, not unseen characters. The original 2,572 baseline severe stretches were reproduced exactly. Test-time extent: 72 poses per mesh. The binder itself uses eight additional neutral-profile probes, not this full evaluation sequence.

- Within the same inferred region, severe stretch 1,811 → 1,341; across label boundaries 350 → 250; remaining unlabeled interior 411 → 390.
- Other six animations: compression 1,405 → 768. All five improve in severe stretch in both suites. No claim of complete elimination: Korgan still has 818 severely stretched edges in the first suite.
- Four non-neighbor landmark pairs per patch (696 total) also measure whole-panel deformation. Mean over pairs of the worst absolute fractional length deviation: 18.62% → 17.88% on the first suite, 15.33% → 14.72% on the second. Individual pairs may worsen; this does not establish rigid-body motion or physical material identity.
- Base/after rest positions, normals, colors, indices, hierarchy, inverse bind transforms and all nine clips’ track times and values match. The correction changes only existing skin weights; no additional bones, per-frame solver or GLB payload. Keldorn `--library profile=male` via the CLI matched the benchmark GLB byte for byte; adding `equipment=false` reproduced its archived GLB byte for byte.
- Source cost (Git LF, excluding docs/tests/benchmark): detector + binder +8,455 bytes; browser and CLI +4,348; total +12,803. No packages or learned models. Additional pose buffer uses four current influences per vertex, rather than all 19 bones.
- CPU contact sheets (baseline top, candidate below; inferred regions only in bottom-left neutral panel) were inspected for all five characters. Chest/shoulder panels, bracers and hanging cloth are visible without an obvious whole-pose silhouette jump. An initial leg mask incorrectly included Korgan/Mazzy fingers; anatomical reach now excludes these false positives. Fused seams, belts, gloves and overlapping skirt panels still make part boundaries/material ambiguous. No collision, cloth or rigid-body simulation. The five character meshes have no ground-truth material or part annotations.
- Node 24 mesh/rig tests including real GLB round trip: 10 passed. The two affected TSX files passed syntax transpilation; a mock exercised the viewport selection API. A live WebGL build was not run: this checkout does not have the required frontend dependencies.

## Reproduce

```sh
node tools/bench-equipment.mjs --extract archived controls
node tools/bench-equipment.mjs --bind controls candidate
node tools/bench-equipment.mjs archived candidate witness --visual --holdout
```

The archive directory contains the five baseline files named `<character>-armor.glb`. Use new output directories. The final command writes full per-region statistics and software-rendered PNGs; it refuses to compare changed rest geometry or motion tracks.

| Character | Archived baseline SHA-256 | Candidate SHA-256 |
|---|---|---|
| Viconia | `3ee80dcd03b8ab2db044facca0a3149a70ee7ca5d9430844bfb3a3964d4b1da7` | `52516db0b183b3a5ca0b4d521946500722a94ca815c3be451108172fde1cff79` |
| Yoshimo | `7d851e2839b773daa14ff663a747a76da38162d8443d74fcaf79c07581a1518d` | `b802056b717798363d8246e9a964b5890c501c7b6fefef24bd99acd1edda9949` |
| Keldorn | `7f83197299391ea77ff566b3e6ff66514479480742b11788f831e8be3d674eb2` | `f4ee3610f1a55b129e3b1e4182333cda3f590f3f7b016935c070fc0b3f5333a3` |
| Korgan | `ef44a0c99579347755c26c8ce6cffdc313fdbd0af0da0dcfb11158f92fd1a324` | `35c5d827fc29a136798147a8210d03444563ef7574910aeb5ad1ed11055ba8de` |
| Mazzy | `66f94631e7c36be320ccddd0c13f21c82310e2a8987c6bdf32d9c3c138fb8499` | `72999b0292716a9871370a143e5129042d01791356e4653f5c219476a6ac3e74` |
