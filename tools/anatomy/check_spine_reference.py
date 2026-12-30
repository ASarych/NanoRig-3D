"""Regenerate TS numeric factual reference and check published external cubic residual."""
import json
import math
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
ref = json.loads((ROOT / "docs/anatomy/spine-reference.json").read_text())
a, pct = ref["cohortA"], ref["percentDifferenceFromB"]
assert len(ref["levels"]) == 22
assert all(len(v) == 22 for v in list(a.values()) + list(pct.values()))
for name, coeff in ref["kunkel"]["coefs"].items():
    x, y = a["VBHp"][5:-1], a[name][5:-1]  # published scope T1-L4
    pred = [sum(c * v**k for k, c in enumerate(coeff)) for v in x]
    rmse = math.sqrt(sum((p - v)**2 for p, v in zip(pred, y)) / len(y))
    assert abs(rmse-ref["kunkel"]["externalCohortRMSEmm"][name]["rmse"]) < 0.00051
    print(name, f"{rmse:.3f} mm")
source = "// Numeric observations from Tan et al. Table 1 and percentage differences in Table 2.\n"
for name, value in [("SPINE_LEVELS",ref["levels"]),("SPINE_A",a),("SPINE_DELTA",pct)]:
    source += "export const " + name + "=" + json.dumps(value, separators=(",",":") if name != "SPINE_LEVELS" else (", ",": ")) + " as const;\n"
assert (ROOT / "src/spineFit.ts").read_text() == source
