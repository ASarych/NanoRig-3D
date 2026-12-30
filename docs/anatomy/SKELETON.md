# Skeletal Geometry & Dimorphism Profiles (Male / Female)

Units: millimetres (`mm`), `Y` up (floor `Y = 0`, head origin `Y_head` derived from profile stature), `Z` forward, `X` lateral.

## Sex-Specific Skeletal Baselines (Engineering Priors)

| Metric | Male Baseline | Female Baseline | Notes |
| --- | --- | --- | --- |
| Stature (`mm`) | `1755` | `1630` | Scales post-cranial chain & head origin (`1657` vs `1540`) |
| Cranial linear scale | `1.00` | `0.935` | Overall neurocranium + viscerocranium scale |
| Supraorbital / Glabella prominence | `+1.0` (pronounced) | `+0.22` (smooth, steeper frontal) | Drives frontal torus field |
| Bigonial (jaw) width factor | `1.00` | `0.86` | Narrower mandibular angles, more obtuse gonial angle |
| Chin (mental protuberance) width | `1.00` (squared) | `0.78` (gracile/tapered) | Drives symphyseal chin field |
| Malar / Zygomatic height & fullness | `0.00` | `+0.25` | Slightly higher anterior malar prominence |
| Orbital relative height & canthal tilt | `1.00` / `0.07` | `1.06` / `0.095` | Relatively taller orbital margin |
| Nasal bridge projection / width | `1.00` / `1.00` | `0.88` / `0.89` | Gentler nasofrontal transition |
| Biacromial shoulder breadth (`mm`) | `415` | `362` | Clavicle & acromion span |
| Thorax width / depth (`mm`) | `312 / 225` | `268 / 192` | Ribcage envelope |
| Pelvic iliac breadth (`mm`) | `278` | `302` | Wider, shallower gynecoid pelvic girdle |
| Greater trochanter / hip joint width (`mm`) | `184` | `204` | Drives wider hip joint spacing |
| Femoral Q-angle (`deg`) | `11°` | `16°` | Greater valgus convergence from hip to knee |
| Long-bone & neck gracility | `1.00` | `0.84` | Cross-sectional diaphysis radius factor |

## Craniofacial Landmarks (relative to head origin, before profile/morph scaling)
- `condyle`: `(±55, -28, -8)` — TMJ pivot axis for `jawOpen`
- `coronoid`: `(±47, -46, +14)` — **temporalis insertion** (replaces V17's incorrect condyle proxy)
- `gonion`: `(±53, -91, +3)` — masseter insertion & mandibular angle
- `body`: `(±35, -108, +42)` — mandibular body
- `chin`: `(±12, -112, +65)` — mental protuberance
- `zygoma`: `(±58, -32, +47)` — malar prominence & masseter origin
- `temple`: `(±58, +20, -8)` — temporal fossa & temporalis origin
- `nasion`: `(0, -14, +72)` — nasal root
- `glabella`: `(0, +1, +74)` — supraorbital bridge

## Validation Status (v18)
- V17's detached surface islands were resolved by anchoring a continuous orbital bone backing + smooth bounded anterior palpebral aperture and verifying single connected skin component across all QA morph presets (neutral, wide, long, paired, ridge, older, jaw+midface, narrow/wide jaw, female baseline, blink 0/0.5/1, jawOpen 0/0.5).

## Active calibrated implementation
The above V18 engineering baselines are historical. The current feature branch uses the [cranial calibration](CALIBRATION.md), [mandibular model](MANDIBLE.md), [postcranial fits](POSTCRANIAL.md), [pelvic reference](PELVIS.md), and [22-level vertebral model](SPINE.md). In particular the displayed pelvic width is skeletal BIB, not a sex stereotype; the displayed inclination is not a clinical Q-angle. The physical spinal chain sets neck and torso heights; the old profile stature is an envelope prior.

The [thoracic cage](THORAX.md) now comprises 24 independently generated rib surfaces and three sternum components; actual cartilage and subject-specific contact remain unmodeled.
