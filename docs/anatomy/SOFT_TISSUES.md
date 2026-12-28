# Soft tissue layers
Maintain distinct fields for cartilage, muscles, tendons, fat, connective tissue and skin. Nasal septum/lateral/alar cartilage, auricular cartilage and articular cartilage have separate IDs and attachments. Fat compartments depend on local anatomical landmarks and regional adiposity; age redistribution is distinct from uniform thinning. Skin thickness and connective tissue constraints vary regionally. Preserve intentional oral, nasal and orbital cavities; prevent unintended sealed gaps and detached islands. Eyeball is a separate organ; eyelids follow orbital rim and globe, with continuous blink and clearance. Lips require upper/lower tissue and mouth opening; ears require cartilage folds. V17 merges cheek fat into muscle field, uses uniform offsets and simplified orbital mound: known deviations, not normative design.

## Implemented P22 body preview
[SOFT_TISSUE.md](SOFT_TISSUE.md) records source MRI adipose areas,
regional skin thickness, actual independent muscle/bone support and
smooth-union envelope generation. The outer fat interface is a display
layer; the current regional fat shell geometry is retained separately.
Head tissue fields still inherit the earlier craniofacial implementation.

P25 computes separate skin and adipose interfaces from actual
bones, cartilage and muscles, using regional measured thicknesses and
a constrained membrane solver: [SKIN_SURFACE.md](SKIN_SURFACE.md).
This is a neutral body prototype, not calibrated pose dynamics.
