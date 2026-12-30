#!/usr/bin/env python3
"""Source nasal cartilage midsurface samples; no source triangles retained."""
import argparse,json,zipfile,hashlib
from pathlib import Path
import numpy as np
from extract_cartilage_reference import read_obj
from extract_skin_profiles import intersect
IDS={'septum':'FJ2557','upperLeft':'FJ2556','upperRight':'FJ2558','alarLeft':'FJ2555','alarRight':'FJ2554'}
def main():
 p=argparse.ArgumentParser();p.add_argument('bpdir',type=Path);p.add_argument('output',type=Path);a=p.parse_args();z=zipfile.ZipFile(a.bpdir/'partof.zip');out={}
 for name,id in IDS.items():
  v,f=read_obj(z,'partof_BP3D_4.0_obj_99/'+id+'.obj'); ylo,yhi=v[:,2].min(),v[:,2].max(); zs=-v[:,1]; rows=[]
  for t in np.linspace(.025,.975,19):
   y=ylo+(yhi-ylo)*t;o=np.array([0.,0.,y]);seg=intersect(v,f,o,np.array([0,0,1]),np.array([1.,0,0]),np.array([0,-1.,0]))
   if len(seg)==0:continue
   lo,hi=seg[:,:,1].min(),seg[:,:,1].max();rr=[];bad=0
   for u in np.linspace(.04,.96,13):
    ap=lo+(hi-lo)*u;A,B=seg[:,0],seg[:,1];use=(A[:,1]<ap)!=(B[:,1]<ap);A=A[use];B=B[use];hit=A[:,0]+(B[:,0]-A[:,0])*(ap-A[:,1])/(B[:,1]-A[:,1])
    if len(hit):
     if name!='septum':hit=np.abs(hit+.666)
     rr.append(float((hit.min()+hit.max())/2))
    else:rr.append(None);bad+=1
   good=[i for i,x in enumerate(rr)if x is not None]
   if len(good)<8:continue
   rr=np.interp(np.arange(13),good,[rr[i]for i in good]).tolist()
   rows.append({'sourceY':float(y),'sourceZRange':[float(lo),float(hi)],'centerX':rr,'missingAPSamples':bad})
  out[name]={'sourceId':id,'sourceYRange':[float(ylo),float(yhi)],'sourceZRange':[float(zs.min()),float(zs.max())],'rows':rows}
 r={'source':'BodyParts3D v4 PART-OF 99%, The Database Center for Life Science CC BY 4.0; doi:10.18908/lsdba.nbdc00837-000; single donor numeric cartilage section contours','archiveSHA256':hashlib.sha256((a.bpdir/'partof.zip').read_bytes()).hexdigest(),'targets':out,
 'limits':'19 horizontal slices × 13 AP samples; section x intervals condensed to center and missing rays interpolated only within source rows; complete source geometry not emitted; physical cartilage thickness instead from independent histology/dissection cohorts.'}
 a.output.write_text(json.dumps(r,separators=(',',':'))+'\n')
if __name__=='__main__':main()
