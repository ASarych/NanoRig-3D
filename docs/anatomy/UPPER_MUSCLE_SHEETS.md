# P48: measured pectoral and trapezius constituents and linked head/neck membrane

BodyParts3D v3 (The Database Center for Life Science),
[archive and license](https://dbarchive.biosciencedbc.jp/data/bodyparts3d/20110915/README_e.html),
CC BY 4.0. One donor numerical shape, not a population distribution.
The official archive has 134,338,019 bytes; only 15 relevant compressed
members, 2,207,383 bytes, were fetched by exact HTTP Range. The receipt
records each member CRC, SHA256, archive ETag and central directory hash.
No OBJ or atlas meshes in runtime or repository. The extractor records
actual horizontal section intervals and source spinal landmarks.

The source trapezius consists of ascending FMA33583 (126.71 ml),
transverse FMA33585 (42.82 ml), descending FMA33587 (76.52 ml).
Pectoralis major consists of clavicular FMA34691 (47.57 ml),
sternocostal FMA79980 (402.36 ml), abdominal FMA45875 (25.07 ml).
Per-part volumes are source donor shape information, not the nominal
population targets. Combine actual occupied radial intervals, preserving
the largest contiguous angular band only when at least 85% of its
total radial occupancy is retained. Trapezius 33/33 accepted,
minimum 88.2%; pectoralis 22/24 accepted, minimum 75.3% overall
(rejected rows not transferred). The shoulders' deltoid source has
24 measured rows but min retention 63.8%; this does not justify a
single radial band and is not used yet. Separate parts or a multi-band
representation is required there. Numerical source evidence and
reproducible extraction in the adjacent JSON and tools/anatomy.

The generated current vertebral anchors, costal breadth/depth and
actual current shoulder lateral extent set the chart geometry. Neck
proportions use current neck circumference. The lateral source
insertion follows the current named bone site while the medial
source registration remains on the spine. Both named target volumes
derive from P22 population coefficients and the P47 optional
independent muscle development ratio. Triangle intervals for actual
bone, cartilage and genuine underlying tissues determine local
inner support and outer limits; thickness is solved to the target
rather than inflating a generic ellipsoid or warping a complete
reference mesh. Anatomical attachment remains generated bone
geometry. Other regions not rescaled.
The radial approximation and donor/pose differences are explicit
limitations; independent actual geometry measurements below.


## Actual P48 profile and independent checks

One existing direct female 900/600/900 profile, quiet CPU elapsed
8m42.410s. The actual left pectoralis major target/mesh volume is
184.547477/184.547477 ml (1100 vertices, 2196 triangles), and
trapezius 150.217829/150.217829 ml (1650 vertices, 3296 triangles).
Both single closed components, no nonmanifold edges; source node
counts 550/825. The pectoral chart has eight thickness-limited
nodes and max support registration shift 59.32 mm; trapezius has
zero limited nodes and max shift 6.00 mm. This large pectoral
registration discrepancy and the residual contacts are not final
anatomical fit; the source lateral insertion is still represented
by one legacy named group site, not independently calibrated
constituent entheses. See `p48-upper-contact-witness.json`.

Actual selected triangle ray-parity/depth probes for left pectoral:
bone 87/2837 (worst 5.03 mm), cartilage 126/1112 (worst 3.03 mm),
muscle 61/1029 (worst 8.75 mm). For trapezius: bone 0/2059,
muscle 7/1311 (worst 2.02 mm). Adaptive pair samples; not a Boolean
intersection or a claim of zero overlap. The pectoral sheet currently
does not constrain every subsequently generated cuff/arm muscle.

The independently measured unchanged actual unified body surface:
bust tape 930.834 mm, registered natural waist 685.115 mm, global
minimum waist 681.457 mm, max hip tape 898.068 mm. Body 472875 vertices,
945766 triangles, one component, no nonmanifold edges. Original
bone samples 117673/0 uncovered >3 mm; visceral continuous volume
4939.072 ml, zero selected intrusion. 128 named body muscles,
max volume error 0.458%. The source/body seal initially left 54
selected superior trapezius vertices outside the old head/neck
surface, up to 15.283 mm. This is explicitly retained in the original
`p48-body-candidate-witness.json`, not hidden or called a pass.

The correction changes only the shared head/neck skin support:
register the exact generated trapezius vertices in head-local
coordinates and invalidate the head membrane cache; a head-only
standalone preview retains its previous fallback proxy. In a full
body the actual named muscle is separate and the old duplicate
posterior neck proxy is disabled. The head membrane independently
solves measured local cutis and SAT over this exact support, not
an old skin offset. The scene computes the body tissue before
the linked head. No second full-body generation was necessary:
reuse exact bilateral actual trapezius 3300 vertices and the same
rig/params/body origin, register 900 relevant vertices. The
targeted production head surface run took 42.821 s. All 700
actual vertices above the body terminal neck station and all 100
in the selected overlap have negative head skin field (max -2.143
and -2.368 mm). Independent actual rendered head mesh ray-parity
80/80 selected superior vertices inside by >0.1 mm; head mesh
99308 vertices / 198704 triangles, one component, zero boundary
or nonmanifold edges, QA pass. See `p48-neck-integration-witness.json`.
This validates the observed head/neck coverage defect's correction
without claiming a repeated full-body probe run.

The visual protocol uses the exact unchanged generated body
positions and locally regenerated head, with only the existing color
mask (zero garment thickness). External torso/leg transition,
posterior paraspinal shape and cuff/shoulder contacts remain open.
No source medical geometry, output mesh or screenshot is committed.
TypeScript lint passed after the integration.
