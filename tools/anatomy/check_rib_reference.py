"""Verify executable numeric transcription of published rib regression Table A2."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ref = json.loads((ROOT / "docs/anatomy/rib-regression.json").read_text())
names, exponents, rows = ref["parameterOrder"], ref["exponents"], ref["rows"]
assert len(names) == len(exponents) == 9 and len(rows) == 12
assert all(len(row) == 9 and all(len(coefs) == 5 for coefs in row) for row in rows)
expected = "// Holcombe et al. 2017, Table A2. Numeric regression coefficients and scale exponents.\n"
expected += "export const RIB_NAMES=" + json.dumps(names) + " as const;\n"
expected += "export const RIB_EXPONENTS=" + json.dumps(exponents, separators=(",", ":")) + " as const;\n"
expected += "export const RIB_COEFS=" + json.dumps(rows, separators=(",", ":")) + " as const;\n"
assert (ROOT / "src/ribFit.ts").read_text() == expected
for age in (20, 90):
    vals = [1, age, 1, 1.621, 71.3]
    pred = sum(c * 10**e * v for c, e, v in zip(rows[5][0], exponents[0], vals))
    print(f"F50 age {age}: Sx6 = {pred:.6f} mm")
