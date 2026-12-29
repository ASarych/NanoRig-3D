"""Only two official BodyParts3D v3 ZIP member byte ranges for P54."""
import argparse,struct,hashlib,zlib,json,subprocess
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('source_root',type=Path);a=p.parse_args();root=a.source_root;d=root/'bp3d-shoulder-terminal';d.mkdir(parents=True,exist_ok=True)
url='https://dbarchive.biosciencedbc.jp/data/bodyparts3d/20110915/BodyParts3D_3.0_obj_99.zip';start=134038019;end=134338018
tail=root/'bp3d-upper/tail.bin'
if not tail.exists():
 tail=d/'tail.bin';h=d/'tail-headers.txt'
 subprocess.run(['curl','-fsSL','--max-time','50','--max-filesize','300000','-r',f'{start}-{end}','-D',str(h),url,'-o',str(tail)],check=True);assert f'bytes {start}-{end}/134338019' in h.read_text().lower()
b=tail.read_bytes();o=b.rfind(b'PK\x05\x06');h=struct.unpack_from('<4s4H2LH',b,o);cd=b[h[6]-start:h[6]-start+h[5]];digest=hashlib.sha256(cd).hexdigest();assert digest=='9cbd2d2ad5d01c195dafbce32eaba6d68edcb87911bc046004a1f6aa1e3a5d4c'
ids={'FMA13359','FMA32552'};items={};i=0
while i<len(cd):
 h=struct.unpack_from('<4s6H3L5H2L',cd,i);assert h[0]==b'PK\x01\x02';nl,el,cl=h[10:13];path=cd[i+46:i+46+nl].decode();id=Path(path).stem
 if id in ids:items[id]={'path':path,'compressedBytes':h[8],'uncompressedBytes':h[9],'byteOffset':h[-1],'crc32':hex(h[7])}
 i+=46+nl+el+cl
assert set(items)==ids
for id,q in items.items():
 out=d/(id+'.obj');n=q['compressedBytes'];o=q['byteOffset'];end=o+n+255
 if out.exists():c=out.read_bytes()
 else:
  f=d/(id+'.range');hdr=d/(id+'.headers');subprocess.run(['curl','-fsSL','--max-time','40','--max-filesize',str(n+256),'-r',f'{o}-{end}','-D',str(hdr),url,'-o',str(f)],check=True);assert f'bytes {o}-{end}/134338019' in hdr.read_text().lower()
  r=f.read_bytes();h=struct.unpack_from('<4s5H3L2H',r,0);nl,el=h[-2:];assert h[0]==b'PK\x03\x04'and r[30:30+nl].decode()==q['path'];c=zlib.decompress(r[30+nl+el:30+nl+el+n],-15);f.unlink();hdr.unlink()
 assert len(c)==q['uncompressedBytes'] and zlib.crc32(c)==int(q['crc32'],16);q['sha256']=hashlib.sha256(c).hexdigest()
 if not out.exists():out.write_bytes(c)
old=json.load(open('docs/anatomy/trunk-muscle-sections.json'))['archiveReceipt']['entries']['FMA13359'];assert items['FMA13359']['sha256']==old['sha256']
(d/'receipt.json').write_text(json.dumps({'archive':url,'centralDirectorySHA256':digest,'entries':items},indent=2)+'\n')
