# P45: measured polar section geometry, not inflated ellipses

The source contours in `um-exact-sections.json` (UM donor, CC BY
4.0, DOI 10.22452/RD/5T6TZ7) and `trunk-muscle-sections.json`
(BodyParts3D, CC BY 4.0) use actual 32 rays at uniform **polar
angles** about a measured section centroid. `extract_muscle_sections.py`
stores each measured ray length relative to its polar ellipse radius
1/sqrt((cos(theta)/a)^2+(sin(theta)/b)^2).

The prior runtime instead used (a cos(theta), b sin(theta)) times
the source polar factor. On an elongated section this is a different
angular direction, so a measured medial/anterior boundary can be
assigned to the wrong location. The new production function evaluates
the correct polar radius, and independently computes the generated
polygon's area to normalize each accepted measured source station.
Without this step even an area-equivalent base ellipse has the wrong
area after applying the measured outline. Accepted measured station
semiaxes retain this area prior, rather than smoothing them with
generic neighboring radii. Centroid continuity, actual cortical
clearance and integrated population volume fitting remain mandatory.
Generic fallback sections retain their original parametric ellipse
and smoothing behavior. The same exact source geometry is used when
volume changes; increasing muscle development is not a new surface
morph or independent round swelling.

## Independent actual numeric source witness

`node tools/anatomy/check_muscle_section_coordinates.mjs` checks the
production coordinate/area formula against accepted measured source
rows, not a synthetic ellipse. Lower limb 379 and trunk/shoulder 58
accepted sections. Prior angle misassignment, area deviation and
area-normalized radial-shape disagreement (relative to the correctly
registered polar source) are diagnostic comparisons, not MRI subject
prediction errors.

| Source section witness | Lower limbs | Trunk/shoulder |
|---|---:|---:|
| Prior angle max / p95 | 52.79 / 34.71 deg | 47.33 / 43.23 deg |
| Prior area relative deviation median / p95 | 12.26 / 109.54% | 11.44 / 54.49% |
| Prior area-normalized radial NRMSE median / p95 | 5.22 / 43.44% | 8.35 / 37.34% |
| Corrected measured polygon area relative max | <1e-14 | <1e-14 |

The correction exactly addresses the coordinate/area interpretation,
not all anatomical error. Input source samples remain single-subject
and sometimes non-star; source rejected rows remain explicit fallback.
The integrated actual muscle volumes, neighboring contacts, skin
contour and full neutral/developed body must be checked on real
generated geometry, not inferred from these source-only statistics.

## Additional source context for linked waist/body mass

The official ANSUR 1988 female archive verified against the existing
P37 SHA has 2,208 adult participants. `check_natural_waist_neighbors.py`
reports aggregate only; `natural-waist-source-witness.json` preserves
the actual run. At requested 900/600/900 mm, none within ±20 mm on
all three, four within ±30 mm. Ten closest cases have mean stature
1,613.3 mm and weight 52.8 kg. Direct conditional OLS gives 1,627.34 mm
and 53.37 kg; held-out measurement-month RMSE 58.90 mm and 3.02 kg.
Current model 1,608.6 mm/52.90 kg is compatible with these source
relationships; an artificially smaller weight is not a justified
waist fix. The historical military cohort is not a representative
population, and rarity in it is not biological impossibility.
The source's transverse/AP waist widths are measured at the omphalion,
NOT the natural waist.
