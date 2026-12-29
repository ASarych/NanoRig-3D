#!/usr/bin/env python3
import struct,hashlib,zlib,json,subprocess
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import argparse
p=argparse.ArgumentParser(description='Fetch only verified upper anatomical member byte ranges');p.add_argument('destination',type=Path);args=p.parse_args();d=args.destination;d.mkdir(parents=True,exist_ok=True)
url='https://dbarchive.biosciencedbc.jp/data/bodyparts3d/20110915/BodyParts3D_3.0_obj_99.zip';start=134038019
tail=d/'tail.bin';headers=d/'tail-headers.txt'
if not tail.exists():
 subprocess.run(['curl','-fsSL','--max-time','50','--max-filesize','300000','-r','134038019-134338018','-D',str(headers),url,'-o',str(tail)],check=True)
 assert 'bytes 134038019-134338018/134338019' in headers.read_text().lower()
b=tail.read_bytes();o=b.rfind(b'PK\x05\x06');h=struct.unpack_from('<4s4H2LH',b,o);size,offset=h[5:7];cd=b[offset-start:offset-start+size];assert hashlib.sha256(cd).hexdigest()=='9cbd2d2ad5d01c195dafbce32eaba6d68edcb87911bc046004a1f6aa1e3a5d4c'
ids={'FMA33583','FMA33585','FMA33587','FMA34691','FMA45875','FMA79980','FMA34681','FMA34683','FMA34685','FMA13323','FMA13396','FMA23131','FMA8202','FMA12521','FMA12524'};entries={};p=0
while p<len(cd):
 h=struct.unpack_from('<4s6H3L5H2L',cd,p);assert h[0]==b'PK\x01\x02';nl,el,cl=h[10:13];name=cd[p+46:p+46+nl].decode();id=Path(name).stem
 if id in ids:entries[id]={'path':name,'compressedBytes':h[8],'uncompressedBytes':h[9],'byteOffset':h[-1],'crc':h[7]}
 p+=46+nl+el+cl
assert set(entries)==ids,ids-set(entries)
def get(pair):
 id,e=pair;o=e['byteOffset'];count=e['compressedBytes'];end=o+count+255;temp=d/(id+'.range');headers=d/(id+'.headers')
 subprocess.run(['curl','-fsSL','--retry','1','--max-time','50','--max-filesize',str(count+256),'-r',f'{o}-{end}','-D',str(headers),url,'-o',str(temp)],check=True)
 assert f'bytes {o}-{end}/134338019' in headers.read_text().lower();r=temp.read_bytes();h=struct.unpack_from('<4s5H3L2H',r,0);assert h[0]==b'PK\x03\x04'and h[3]==8
 nl,el=h[-2:];assert r[30:30+nl].decode()==e['path'];content=zlib.decompress(r[30+nl+el:30+nl+el+count],-15);assert len(content)==e['uncompressedBytes']and zlib.crc32(content)==e['crc']
 (d/(id+'.obj')).write_bytes(content);e['sha256']=hashlib.sha256(content).hexdigest();e['crc32']=hex(e.pop('crc'));temp.unlink();headers.unlink();print(id,count,flush=True);return id,e
with ThreadPoolExecutor(max_workers=3) as pool:result=dict(pool.map(get,entries.items()))
(d/'receipt.json').write_text(json.dumps({'source':url,'archiveBytes':134338019,'archiveETag':'801d5e3-66219f9a93bbb','centralDirectorySHA256':hashlib.sha256(cd).hexdigest(),'entries':result},indent=2)+'\n')
print('compressed selected',sum(v['compressedBytes']for v in result.values()))
