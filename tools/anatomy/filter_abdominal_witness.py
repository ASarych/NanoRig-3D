"""Filter exact production witness for independent contact screen."""
import json,sys
for line in sys.stdin:
 j=json.loads(line);j['objects']=[o for o in j['objects'] if o['kind'] not in ('skin','garment')];print(json.dumps(j,separators=(',',':')),flush=True)
