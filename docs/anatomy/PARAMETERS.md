# Parameter registry
Status: current engineering priors, not population measurements.
Existing Skull controls (dimensionless, [-1,1], default 0): breadth, length, vault, parietal, ridge, asymmetry, jaw, brow, occiput, temple, age, midface, nose, cheek. Source: tools/anatomy/skull_morphology_v12.py. Age is a morph control, not years.
Orbit defaults (mm unless noted): separation 66, width 40, height 33, depth 38, globe radius 12, center Z 72, center Y -17 relative to head origin, lid thickness 1.5, tilt .07 (slope). Source orbital_v9.py. Blink [0,1].
Required independent controls not yet calibrated: stature, skeletal maturity, cranial length/breadth/height, facial height, mandibular breadth and angle, limb segment lengths, pelvic and shoulder breadth, thorax dimensions, muscle mass, regional adiposity, asymmetry, joint pose. Separate measured quantities from normalized controls. Derived: landmark positions, muscle path lengths, tissue volumes, skin thickness distribution. Every parameter record must include ID, units, default, bounds, source, dependencies, implementation status and uncertainty. Unknown physical bounds: TBD; do not invent anthropometric ranges.

On the calibration branch, breadth/vault/length now map to measured XCB/BBH/GOL percentiles, and midface selects a BPL residual. See [CALIBRATION.md](CALIBRATION.md) for units, quantitative envelopes, evidence, and which values remain unknown.

Lower jaw controls jawSpan/jaw/ramus/jawDepth select physical Cs span, Go projected span, ramus midpoint height, and infradentale projected depth. See [MANDIBLE.md](MANDIBLE.md) for cohort and uncertainty.

Postcranial independent controls femurLength/humerusLength/pelvicBreadth are physical FBL/HML/BIB targets in mm. See [POSTCRANIAL.md](POSTCRANIAL.md).
