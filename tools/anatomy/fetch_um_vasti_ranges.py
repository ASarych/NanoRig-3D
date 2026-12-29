#!/usr/bin/env python3
import struct,hashlib,zlib,json,subprocess
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import argparse
p=argparse.ArgumentParser(description='Fetch only verified UM femur and vastus non-star member byte ranges');p.add_argument('destination',type=Path);args=p.parse_args();d=args.destination;d.mkdir(parents=True,exist_ok=True)
url='https://researchdata.um.edu.my/api/access/datafile/596';start=60847659
tail=d/'tail.bin';headers=d/'tail-headers.txt'
if not tail.exists():
 subprocess.run(['curl','-fsSL','--max-time','50','--max-filesize','262144','-r','60847659-61109802','-D',str(headers),url,'-o',str(tail)],check=True)
 assert 'bytes 60847659-61109802/61109803' in headers.read_text().lower()
b=tail.read_bytes();o=b.rfind(b'PK\x05\x06');h=struct.unpack_from('<4s4H2LH',b,o);size,offset=h[5:7];cd=b[offset-start:offset-start+size];assert hashlib.sha256(cd).hexdigest()=='347f02f628562f595ac695069ca412bfa4d63781eba2aba58a24ac2cbccedb76'
ids={'Segmentation_Bone_Femur','Segmentation_Cartilage_Femur Head ','Segmentation_Cartilage_Tibia ','Segmentation_Muscle_Vastus Intermedius','Segmentation_Muscle_Vastus Lateralis'};entries={};p=0
while p<len(cd):
 h=struct.unpack_from('<4s6H3L5H2L',cd,p);assert h[0]==b'PK\x01\x02';nl,el,cl=h[10:13];name=cd[p+46:p+46+nl].decode();id=Path(name).stem
 if id in ids:entries[id]={'path':name,'compressedBytes':h[8],'uncompressedBytes':h[9],'byteOffset':h[-1],'crc':h[7]}
 p+=46+nl+el+cl
assert set(entries)==ids,ids-set(entries)
def get(pair):
 id,e=pair;o=e['byteOffset'];count=e['compressedBytes'];end=o+count+255;temp=d/(id+'.range');headers=d/(id+'.headers')
 subprocess.run(['curl','-fsSL','--retry','1','--max-time','50','--max-filesize',str(count+256),'-r',f'{o}-{end}','-D',str(headers),url,'-o',str(temp)],check=True)
 assert f'bytes {o}-{end}/61109803' in headers.read_text().lower();r=temp.read_bytes();h=struct.unpack_from('<4s5H3L2H',r,0);assert h[0]==b'PK\x03\x04'and h[3]==8
 nl,el=h[-2:];assert r[30:30+nl].decode()==e['path'];content=zlib.decompress(r[30+nl+el:30+nl+el+count],-15);assert len(content)==e['uncompressedBytes']and zlib.crc32(content)==e['crc']
 (d/(id+'.stl')).write_bytes(content);e['sha256']=hashlib.sha256(content).hexdigest();e['crc32']=hex(e.pop('crc'));temp.unlink();headers.unlink();print(id,count,flush=True);return id,e
with ThreadPoolExecutor(max_workers=3) as pool:result=dict(pool.map(get,entries.items()))
(d/'receipt.json').write_text(json.dumps({'source':url,'archiveBytes':61109803,'archiveMetadataMD5':'d7f066d2fd3fc21c21f64ad3d5a985fd','centralDirectorySHA256':hashlib.sha256(cd).hexdigest(),'entries':result},indent=2)+'\n')
print('compressed selected',sum(v['compressedBytes']for v in result.values()))
