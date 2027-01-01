# Face rig recovery checkpoint

Base: P61 `d1ac22367f0e8572a704ae18ed67f05c37c83625`. The preceding commit preserves the complete saved unified P61/I19 agent and face-rig patch.

This checkpoint restores the last source changes from Astra's interrupted December 31 session: the five saved face modules/test files (including the new face surface), and the four in-memory source transformations for anatomy, head skin, head cartilage and facial muscles. These transformations were replayed against the exact unified-patch base. The preceding checkpoint remains independently recoverable.

The latest work covers local mesh sampling around the eyelids and lips, oral recess and jaw registration, ear/soft-tissue contour constraints, continuous facial skin weights and deformation diagnostics. All nine restored source/test files passed Node 24 syntax checks. The final integrated typecheck, test suite and rendered comparison were not rerun; this is a source-recovery checkpoint, not a finished or approved anatomical model. No generated meshes, images, caches or personal data are included.
