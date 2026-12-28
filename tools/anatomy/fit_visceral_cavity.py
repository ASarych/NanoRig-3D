#!/usr/bin/env python3
"""Fit continuous abdominopelvic occupancy from SAROS v2 manual sparse CT
region labels (not CT images): actual body dimensions, volume and shape.
Patient-separated folds; no source images, IDs or individual masks emitted.
"""
import argparse,csv,json,zipfile,gzip,struct,hashlib,collections
from pathlib import Path
import numpy as np
from scipy.ndimage import binary_erosion
N=64;TS=np.linspace(0,1,17)

def nifti(z,n):
 b=gzip.decompress(z.read(n));assert struct.unpack_from('<i',b)[0]==348;dims=struct.unpack_from('<8h',b,40);dt=struct.unpack_from('<h',b,70)[0];assert dt==2 and dims[0]==3;off=int(struct.unpack_from('<f',b,108)[0]);a=np.frombuffer(b,dtype=np.uint8,offset=off,count=np.prod(dims[1:4])).reshape(dims[1:4],order='F');A=np.array(struct.unpack_from('<12f',b,280)).reshape(3,4);assert np.max(abs(A[:,:3]-np.diag(np.diag(A[:,:3]))))<.01;return a,A

def section(cavity,body,A):
 x,y=np.where(cavity);bx,by=np.where(body|cavity)
 if len(x)<10 or len(bx)<100:return None
 if min(bx.min(),by.min())==0 or bx.max()==body.shape[0]-1 or by.max()==body.shape[1]-1:return None
 sx,sz=np.diag(A[:,:3])[:2];x=x*sx;z=y*sz;bx=bx*sx;bz=by*sz;lo=np.array([x.min(),z.min()]);hi=np.array([x.max(),z.max()]);blo=np.array([bx.min(),bz.min()]);bhi=np.array([bx.max(),bz.max()]);center=(lo+hi)/2;hw,hd=(hi-lo)/2;bc=(blo+bhi)/2;bw,bd=(bhi-blo)/2
 if min(hw,hd,bw,bd)<1:return None
 # Actual source boundary pixels, symmetric lateral source prior. The
 # radial approximation is separately checked against mask area.
 cx,cz=np.where(cavity&~binary_erosion(cavity));dx=cx*sx-center[0];dz=cz*sz-center[1];theta=np.arctan2(dz,dx);rad=np.hypot(dx,dz);angles=2*np.pi*np.arange(N)/N;rs=[]
 for t in angles:
  dist=abs(np.angle(np.exp(1j*(theta-t))));sel=dist<np.pi/N+.008
  rr=rad[sel].max()if np.any(sel)else rad[np.argmin(dist)];ell=1/np.sqrt((np.cos(t)/hw)**2+(np.sin(t)/hd)**2);rs.append(float(rr/ell))
 rs=np.array([(rs[i]+rs[(N//2-i)%N])/2 for i in range(N)]);area=len(x)*abs(sx*sz);ellipse=1/np.sqrt((np.cos(angles)/hw)**2+(np.sin(angles)/hd)**2);rr=rs*ellipse;radialArea=.5*np.sin(2*np.pi/N)*np.sum(rr*np.roll(rr,-1));return np.r_[bw,bd,hw,hd,(center[1]-bc[1])/bd,area,radialArea,rs]

def main():
 p=argparse.ArgumentParser();p.add_argument('zip',type=Path);p.add_argument('csv',type=Path);p.add_argument('report',type=Path);p.add_argument('runtime',type=Path);a=p.parse_args();rows=list(csv.DictReader(a.csv.open()));z=zipfile.ZipFile(a.zip);names={n.split('/')[-2]:n for n in z.namelist()if n.endswith('/body-regions.nii.gz') and not n.startswith('__MACOSX')};data=[];reject=collections.Counter();seen=set()
 for m in sorted(rows,key=lambda q:q['id']):
  if m['anatomic_region']=='thorax':continue
  key=(m['tcia_collection'],m['tcia_case_id']);n=names.get(m['id'])
  if not n:reject['missing']+=1;continue
  if key in seen:reject['duplicate patient']+=1;continue
  try:r,A=nifti(z,n);parts,B=nifti(z,n.replace('body-regions','body-parts'));assert r.shape==parts.shape and np.max(abs(A-B))<.05
  except (KeyError,AssertionError):reject['header']+=1;continue
  ann=[i for i in range(r.shape[2])if np.any(r[:,:,i]!=255)];present=[i for i in ann if np.any(r[:,:,i]==3)]
  if len(present)<9 or present[0]==ann[0] or present[-1]==ann[-1]:reject['incomplete cavity']+=1;continue
  if any(i not in present for i in ann if present[0]<i<present[-1]):reject['interrupted cavity']+=1;continue
  samples=[];ys=[];valid=True
  for i in present:
   c=r[:,:,i]==3;body=(parts[:,:,i]==1)&(r[:,:,i]>0)&(r[:,:,i]<255);q=section(c,body,A)
   if q is None:valid=False;break
   samples.append(q);ys.append(i*A[2,2])
  if not valid:reject['cropped/empty torso']+=1;continue
  ar=np.array(samples);ys=np.array(ys);dz=abs(A[2,2])*5;low=ys[0]-.5*dz;high=ys[-1]+.5*dz;length=high-low
  if not 220<=length<=650:reject['axial coverage']+=1;continue
  before=ar[0].copy();after=ar[-1].copy();before[2:4]=0;before[5:7]=0;after[2:4]=0;after[5:7]=0
  ar=np.vstack([before,ar,after]);ys=np.r_[low,ys,high];t=(ys-low)/length;interp=np.stack([np.interp(TS,t,ar[:,j])for j in range(ar.shape[1])],axis=1)
  vol=float(np.trapz(ar[:,5],ys)/1000);data.append({'sex':m['gender'],'split':m['split'],'length':length,'volumeMl':vol,'rows':interp});seen.add(key)
  if len(data)%25==0:print('accepted',len(data),'rejected',sum(reject.values()),flush=True)
 print('total',len(data),dict(reject),collections.Counter((d['sex'],d['split'])for d in data),flush=True)
 assert len(data)>=60
 report={'source':'Koitka et al., SAROS v2 segmentation masks, doi:10.25737/SZ96-ZG60, CC BY 4.0; every fifth 5 mm axial slice manually reviewed; heterogeneous clinical cohort; no source CT images','zipSHA256':hashlib.sha256(a.zip.read_bytes()).hexdigest(),'metadataSHA256':hashlib.sha256(a.csv.read_bytes()).hexdigest(),'acceptedCases':len(data),'reject':dict(reject),'profiles':{}};runtime={}
 for sex in ['male','female']:
  ds=[x for x in data if x['sex']==sex];tr=[x for x in ds if x['split']!='test'];te=[x for x in ds if x['split']=='test'];assert len(te)>=5 and len(tr)>=20
  X=np.stack([x['rows']for x in tr]);Y=np.stack([x['rows']for x in te]);fits=[];errors=[];depthFits=[]
  for i,t in enumerate(TS):
   x=X[:,i,:];y=Y[:,i,:];features=x[:,:2];test=y[:,:2];mu=features.mean(0);range_=np.quantile(features,[.01,.99],axis=0)
   # Source conditional body-size support, separate from cavity target.
   wdepth=float(np.linalg.lstsq((features[:,0]-mu[0])[:,None],features[:,1]-mu[1],rcond=None)[0][0]);dr=features[:,1]-(mu[1]+wdepth*(features[:,0]-mu[0]));q05=float(np.quantile(dr,.05));testResidual=test[:,1]-(mu[1]+wdepth*(test[:,0]-mu[0]));depthFits.append([float(mu[0]),float(mu[1]),wdepth,q05,float(np.sqrt(np.mean(testResidual**2))),float(np.mean(testResidual<q05))])
   out=[];er=[]
   for k in [2,3,4]:
    if k in [2,3]:base=x[:,k]/np.maximum(x[:,k-2],1);ratio=float(np.mean(base));predRatio=test[:,k-2]*ratio
    else:ratio=float(x[:,k].mean());predRatio=np.full(len(y),ratio)
    center=float(x[:,k].mean());w=np.linalg.lstsq(features-mu,x[:,k]-center,rcond=None)[0];pred=center+(test-mu)@w
    # Model choice uses source development folds only, then untouched test.
    err0=[];err1=[]
    for fold in sorted(set(q['split']for q in tr)):
     ids=np.array([q['split']==fold for q in tr]);xx=x[~ids];yy=x[ids];m0=xx[:,:2].mean(0);c0=xx[:,k].mean();w0=np.linalg.lstsq(xx[:,:2]-m0,xx[:,k]-c0,rcond=None)[0]
     q0=yy[:,k-2]*np.mean(xx[:,k]/np.maximum(xx[:,k-2],1))if k in [2,3]else np.full(len(yy),c0);q1=c0+(yy[:,:2]-m0)@w0;err0.extend(yy[:,k]-q0);err1.extend(yy[:,k]-q1)
    linear=np.mean(np.asarray(err1)**2)<np.mean(np.asarray(err0)**2);out.append([int(linear),ratio,center,w.tolist()]);er.append([float(np.sqrt(np.mean((y[:,k]-(pred if linear else predRatio))**2))),float(np.sqrt(np.mean((y[:,k]-predRatio)**2))),float(np.sqrt(np.mean((y[:,k]-pred)**2)))])
   shape=np.median(x[:,7:],axis=0);shape=np.where(np.isfinite(shape),shape,1);# no donor polygon
   fits.append([float(t),mu.tolist(),range_.tolist(),out,shape.round(6).tolist()]);errors.append(er)
  lens=[x['length']for x in ds];vols=[x['volumeMl']for x in ds];err=np.array(errors);p={'trainCases':len(tr),'testCases':len(te),'cavityLength05_50_95Mm':np.quantile(lens,[.05,.5,.95]).tolist(),'cavityVolume05_50_95Ml':np.quantile(vols,[.05,.5,.95]).tolist(),'testRMSEPerStation':errors,'averageInteriorTestRMSE':[float(x)for x in err[1:-1,:,0].mean(0)],'fits':fits,'conditionalOuterDepth':depthFits};report['profiles'][sex]=p;runtime[sex]={'length':p['cavityLength05_50_95Mm'],'volume':p['cavityVolume05_50_95Ml'],'fits':fits,'conditionalOuterDepth':depthFits};print(sex,len(tr),len(te),'len',p['cavityLength05_50_95Mm'],'vol',p['cavityVolume05_50_95Ml'],'test RMSE',p['averageInteriorTestRMSE'],flush=True)
 a.report.write_text(json.dumps(report,separators=(',',':'))+'\n');a.runtime.write_text('// SAROS v2 CC BY 4.0 numeric body cavity fit, not source voxels.\nexport const VISCERAL_CAVITY_FIT='+json.dumps(runtime,separators=(',',':'))+' as const;\n')
if __name__=='__main__':main()
