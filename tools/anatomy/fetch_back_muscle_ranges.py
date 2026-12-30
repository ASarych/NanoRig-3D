#!/usr/bin/env python3
"""Fetch only the verified back source members of official BodyParts3D v3."""
import argparse,struct,hashlib,zlib,json,subprocess
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
p=argparse.ArgumentParser();p.add_argument('source_root',type=Path);a=p.parse_args();root=a.source_root;root.mkdir(parents=True,exist_ok=True)
url='https://dbarchive.biosciencedbc.jp/data/bodyparts3d/20110915/BodyParts3D_3.0_obj_99.zip';start=134038019;end=134338018
tail=root/'tail.bin'
if not tail.exists():
 h=root/'tail-headers.txt';subprocess.run(['curl','-fsSL','--max-time','50','--max-filesize','300000','-r',f'{start}-{end}','-D',str(h),url,'-o',str(tail)],check=True)
 assert f'bytes {start}-{end}/134338019' in h.read_text().lower()
b=tail.read_bytes();o=b.rfind(b'PK\x05\x06');h=struct.unpack_from('<4s4H2LH',b,o);size,offset=h[5:7];cd=b[offset-start:offset-start+size];digest=hashlib.sha256(cd).hexdigest();assert digest=='9cbd2d2ad5d01c195dafbce32eaba6d68edcb87911bc046004a1f6aa1e3a5d4c'
groups={'bp3d-upper':[12521,12524,13323,13396,8202],
'bp3d-deep':[22741,22743,22753,22780,22879,13382,13384],
'bp3d-deep-bones':[16202,13072,13073,13074,13075,13076,9165,9187,9209,9248,9922,9945,9968,9991,10014,10037,10059,10081,12525,12522,12523],
'bp3d-deep-ribs':[7987,8012,8039,8148,8093,8256,8310,8391,8472,8532,8534,32541],
'bp3d-deep-c1c2':[12519,12520]}
entries={};i=0
while i<len(cd):
 h=struct.unpack_from('<4s6H3L5H2L',cd,i);assert h[0]==b'PK\x01\x02';nl,el,cl=h[10:13];name=cd[i+46:i+46+nl].decode();id=Path(name).stem
 entries[id]={'path':name,'compressedBytes':h[8],'uncompressedBytes':h[9],'byteOffset':h[-1],'crc':h[7]}
 i+=46+nl+el+cl
for group,ids in groups.items():
 d=root/group;d.mkdir(exist_ok=True)
 def get(id):
  e=entries[id].copy();path=d/(id+'.obj')
  if path.exists():content=path.read_bytes()
  else:
   o=e['byteOffset'];n=e['compressedBytes'];end=o+n+255;raw=d/(id+'.range');h=d/(id+'.headers')
   subprocess.run(['curl','-fsSL','--retry','1','--max-time','50','--max-filesize',str(n+256),'-r',f'{o}-{end}','-D',str(h),url,'-o',str(raw)],check=True)
   assert f'bytes {o}-{end}/134338019' in h.read_text().lower()
   r=raw.read_bytes();local=struct.unpack_from('<4s5H3L2H',r,0);assert local[0]==b'PK\x03\x04' and local[3]==8
   nl,el=local[-2:];assert r[30:30+nl].decode()==e['path'];content=zlib.decompress(r[30+nl+el:30+nl+el+n],-15)
   raw.unlink();h.unlink()
  assert len(content)==e['uncompressedBytes']and zlib.crc32(content)==e['crc']
  if not path.exists():path.write_bytes(content)
  e['sha256']=hashlib.sha256(content).hexdigest();e['crc32']=hex(e.pop('crc'));return id,e
 with ThreadPoolExecutor(max_workers=3)as pool:result=dict(pool.map(get,['FMA'+str(q)for q in ids]))
 # Reuse known upper receipt if it also includes additional previously
 # measured pectoral/deltoid members; no need to fetch those again.
 old=d/'receipt.json'
 if old.exists():
  olddata=json.loads(old.read_text());assert olddata['centralDirectorySHA256']==digest
  result={**olddata['entries'],**result}
 old.write_text(json.dumps({'source':url,'archiveBytes':134338019,'archiveETag':'801d5e3-66219f9a93bbb','centralDirectorySHA256':digest,'entries':result},indent=2)+'\n')
