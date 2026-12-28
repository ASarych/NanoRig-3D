# Dependency graph
Evaluate in topological order: identity → skeletal dimensions → local bone shape → joint frames → attachments → tissue paths and cross sections → skin → mesh. Pose transforms skeletal frames before evaluating attached tissues. No feedback from skin to identity in forward generation.
Existing priors: sx=1+.10*breadth-.035*length; sy=1+.09*vault-.025*breadth; sz=1+.11*length-.04*breadth. Orbit separation and width scale by sx; depth and Z by sz; height scales by 1+.04*vault; Y=-17*sy-2*vault; tilt=.07+.035*length. Mandibular lateral landmarks scale by 1+.12*jaw in addition to sx. These are prototype coefficients only.
Parietal paired prominences and midline ridge deform cranial vault, not skin directly. Age must affect skeletal maturity and tissue distribution through separate calibrated functions; current age control is only a prior. Midface must move maxillary landmarks and attached muscles; V17 incomplete. Nose controls must affect nasal bones/cartilage. Cheek controls must affect tissue compartments. For each dependency test perturbation, direction, magnitude, continuity and unaffected structures. Avoid double scaling and circular dependencies.

Current calibration branch: [CALIBRATION.md](CALIBRATION.md) supersedes the prototype coefficients for the cranial axes, projected orbital dimensions and maxillary distance triangle. Other prototype coefficients remain uncalibrated.

Lower jaw: [MANDIBLE.md](MANDIBLE.md) defines independent CT-derived dimensions, an intrinsic rigid local frame, predicted attachment landmarks, and explicit registration/pose priors.

Postcranial stage: [POSTCRANIAL.md](POSTCRANIAL.md) measures FBL/HML/BIB independently, predicts other bone dimensions, constructs individual long-bone geometry before skin, and carries explicit joint-center/pose priors. The legacy Q-angle shortcut is superseded.

Pelvic girdle now takes exact BIB and IBL targets into FAA group-reference landmarks, including ASIS/PSIS and H-point, before generating independent os coxae and sacrum shapes. See [PELVIS.md](PELVIS.md).
