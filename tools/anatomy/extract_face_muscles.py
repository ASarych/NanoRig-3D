#!/usr/bin/env python3
"""Numeric polar radial-interval sections of actual BodyParts3D v3 facial muscles.
Atlas v3 and v4 are independently registered by actual bony landmarks.
No source polygons retained. Rays with odd/nonclosed intersections are rejected.
"""
import argparse,json
from pathlib import Path
import numpy as np
from extract_trunk_muscles import obj
from extract_muscle_sections import oriented_segments
N=97
IDS={'Frontalis':'46760','Orbital orbicularis oculi':'46783','Palpebral orbicularis oculi':'46786','Orbicularis oris':'46841',
 'Depressor anguli oris':'46830','Zygomaticus major':'46813','Zygomaticus minor':'46815','Levator labii superioris':'46807',
 'Levator labii superioris alaeque nasi':'46804','Buccinator':'46836','Mentalis':'46827','Superficial masseter':'49002',
 'Deep masseter':'49005','Temporalis':'49008','Sternocleidomastoid':'13409'}
def main():
 p=argparse.ArgumentParser();p.add_argument('source',type=Path);p.add_argument('headSkin',type=Path);p.add_argument('output',type=Path);p.add_argument('--runtime',type=Path);a=p.parse_args()
 def bone(i):return obj(a.source/f'FMA{i}.obj')[0]
 skull=[bone(i)for i in ['52734','52735','52739','52789']];jaw=bone('52748');maxilla=bone('53650');zyg=bone('52893');o=bone('46783');v4=json.loads(a.headSkin.read_text());aa=v4['sourceAnchors']
 midx=(skull[0][:,0].min()+skull[0][:,0].max())/2;front=skull[0][:,2].max();back=skull[1][:,2].min();center=(front+back)/2
 y3=[float(jaw[:,1].min()),float(maxilla[:,1].min()),float((o[:,1].min()+o[:,1].max())/2),float(max(q[:,1].max()for q in skull))]
 y4=[aa['mentonProxy'],aa['prosthionProxy'],aa['globeCenterY'],aa['corticalTop']]
 srcY=np.array([q['sourceY']for q in v4['rows']]);srcZ=np.array([q['centerZ']for q in v4['rows']])
 def reg(y):
  if y<y3[0]:return y4[0]+(y-y3[0])*(y4[1]-y4[0])/(y3[1]-y3[0])
  return np.interp(y,y3,y4)
 def cz(y):return float(center+np.interp(reg(y),srcY,srcZ)-aa['vaultAPCenter'])
 ang=np.linspace(-np.pi/2,np.pi/2,N);dirs=np.c_[np.cos(ang),np.sin(ang)]
 cortical=[]
 for id in ['52734','52735','52739','52789','52748','53650','52893','53648']:
  v,f=obj(a.source/f'FMA{id}.obj');cortical.append(v[f][:,:,[1,0,2]])
 cortical=np.concatenate(cortical)
 out={}
 for name,id in IDS.items():
  v,f=obj(a.source/f'FMA{id}.obj');tri=v[f][:,:,[1,0,2]];a0,b0=np.quantile(v[:,1],[.005,.995]);rows=[];valid=invalid=multi=0
  for y in np.linspace(a0,b0,max(8,int(np.ceil((b0-a0)/2.3)))):
   cy=cz(y);s=oriented_segments(tri,y);bs=oriented_segments(cortical,y)
   if len(s)<2:continue
   s-=np.array([midx,cy]);A=s[:,0];B=s[:,1];E=B-A;ray=[]
   if len(bs):
    bs-=np.array([midx,cy]);BA=bs[:,0];BE=bs[:,1]-BA
   for j,u in enumerate(dirs):
    det=u[0]*E[:,1]-u[1]*E[:,0];use=abs(det)>1e-10;AA=A[use];EE=E[use];D=det[use]
    t=(AA[:,0]*EE[:,1]-AA[:,1]*EE[:,0])/D;k=(AA[:,0]*u[1]-AA[:,1]*u[0])/D;hit=np.unique(np.round(t[(t>0)&(k>=-1e-8)&(k<=1+1e-8)],3))
    if len(hit)<2:continue
    if len(hit)%2:invalid+=1;continue
    pair=[float(r)for k in range(0,len(hit),2)if hit[k+1]-hit[k]>=.10 for r in hit[k:k+2]]
    if not pair:continue
    valid+=1;multi+=len(pair)>2;c=None
    if len(bs):
     bd=u[0]*BE[:,1]-u[1]*BE[:,0];ok=abs(bd)>1e-10;AA=BA[ok];EE=BE[ok];D=bd[ok]
     bt=(AA[:,0]*EE[:,1]-AA[:,1]*EE[:,0])/D;bk=(AA[:,0]*u[1]-AA[:,1]*u[0])/D;bh=bt[(bt>0)&(bk>=-1e-8)&(bk<=1+1e-8)]
     if len(bh):c=float(bh.max())
    ray.append([j,c,*pair])
   if ray:rows.append([float(reg(y)),float(cy),ray])
  signed=float(np.einsum('ij,ij->i',v[f[:,0]],np.cross(v[f[:,1]],v[f[:,2]])).sum()/6000)
  out[name]={'sourceId':'FMA'+id,'sourceVolumeMl':abs(signed),'sourceBoundsMm':[v.min(0).tolist(),v.max(0).tolist()],
    'validRays':valid,'rejectedOddRays':invalid,'multiIntervalRays':multi,'rows':rows}
 data={'source':'BodyParts3D CC BY 4.0 v3; source archive receipt per exact entry, numeric horizontal radial intervals; single atlas, no source polygons',
  'archiveReceipt':json.loads((a.source/'receipt.json').read_text()),'angles':N,'sourceRegistration':{'v3Y':y3,'v4Y':y4,'v3CenterX':float(midx),'v3VaultAPCenter':float(center),'v3VaultAPSpan':float(front-back),
    'v3VaultBreadth':float(2*max(q[:,0].max()-midx for q in skull)),'v3ZygomaticBreadth':float(2*(zyg[:,0].max()-midx)),'v3MandibleBreadth':float(np.ptp(jaw[:,0]))},
  'limits':'Actual source intervals oriented in a common source skin-centered plane, sampled every <=2.3mm approximately and 97 half-plane directions; source ray odd hits rejected, multiple intervals retained; actual source outer cortical ray recorded where present and source superficial gap can be transferred to actual generated cortex; shape only, no population variation or exact attachment footprint.',
  'targets':out}
 a.output.write_text(json.dumps(data,separators=(',',':'))+'\n')
 if a.runtime:
  fit={k:v['rows']for k,v in out.items()}
  def trim(v):
   if isinstance(v,float):return round(v,5)
   if isinstance(v,list):return [trim(x)for x in v]
   if isinstance(v,dict):return {k:trim(x)for k,x in v.items()}
   return v
  a.runtime.write_text('// Actual numeric BodyParts3D v3 facial muscle cross sections; docs/anatomy/face-muscle-source.json.\nexport const FACE_MUSCLE_SOURCE='+json.dumps(trim({'registration':data['sourceRegistration'],'targets':fit,'angles':N}),separators=(',',':'))+' as const;\n')
 print([(k,len(v['rows']),v['validRays'],v['rejectedOddRays'])for k,v in out.items()])
if __name__=='__main__':main()
