"""Bone-first head prototype, millimetres, Y up, Z forward.
Engineering geometry, not clinically calibrated anatomy.
"""
import numpy as np
from skull_morphology_v12 import DEFAULT_SKULL

def ellipsoid(p,c,r):
    q=[(a-b)/d for a,b,d in zip(p,c,r)]
    return (np.sqrt(sum(a*a for a in q))-1)*min(r)

def segment(p,a,b,r0,r1):
    a=np.asarray(a); b=np.asarray(b); d=b-a
    t=np.clip(sum((v-c)*e for v,c,e in zip(p,a,d))/np.dot(d,d),0,1)
    return np.sqrt(sum((v-c-t*e)**2 for v,c,e in zip(p,a,d)))-(r0+(r1-r0)*t)

def union(a,b,k=5.):
    h=np.maximum(k-np.abs(a-b),0)/k
    return np.minimum(a,b)-k*h*h/4

def landmarks(skull=DEFAULT_SKULL):
    sx,sy,sz=skull.dimensions()
    def p(x,y,z): return (x*sx,y*sy,z*sz)
    result={}
    for side in (-1,1):
        w=1+.12*skull.jaw
        result[side]=dict(condyle=p(side*55,-28,-8),
            gonion=p(side*53*w,-91,3),
            body=p(side*35*w,-108,42),
            chin=p(side*12,-112,65+7*skull.jaw),
            zygoma=p(side*58,-32,47),
            temple=p(side*58,20,-8))
    return result

def tissue_fields(x,y,z,skull=DEFAULT_SKULL):
    p=(x,y-1657,z)
    sx,sy,sz=skull.dimensions()
    vx,vy,vz=skull.inverse(*p)
    vault=ellipsoid((vx*sx,vy*sy,vz*sz),(0,25*sy,-23*sz),(70*sx,78*sy,85*sz))
    maxilla=ellipsoid(p,(0,-52*sy,45*sz),(48*sx,35*sy,34*sz))
    bone=union(vault,maxilla,9)
    muscle=np.full_like(bone,np.inf)
    for l in landmarks(skull).values():
        for a,b,r0,r1 in [('condyle','gonion',8,10),('gonion','body',10,11),('body','chin',11,10)]:
            bone=union(bone,segment(p,l[a],l[b],r0,r1),4)
        bone=union(bone,segment(p,l['zygoma'],l['temple'],8,7),5)
        muscle=union(muscle,segment(p,l['zygoma'],l['gonion'],12,13),4)
        muscle=union(muscle,segment(p,l['temple'],l['condyle'],11,8),4)
    # Buccinator spans the maxillary and mandibular alveolar regions.
    for side,l in landmarks(skull).items():
        upper=(side*35*sx,-65*sy,65*sz)
        lower=l['body']
        corner=(side*24*sx,-84*sy,76*sz)
        muscle=union(muscle,segment(p,upper,lower,13,14),5)
        muscle=union(muscle,segment(p,upper,corner,10,9),5)
        muscle=union(muscle,segment(p,lower,corner,12,9),5)
        # Subcutaneous cheek compartment follows zygoma and mouth corner.
        fat_center=tuple(.55*a+.45*b for a,b in zip(l['zygoma'],corner))
        fat_radius=(14*sx,20*sy,12*sz)
        compartment=ellipsoid(p,fat_center,fat_radius)
        muscle=union(muscle,compartment,5)
    # Orbicularis oris volume anchored to the alveolar skeleton.
    muscle=union(muscle,ellipsoid(p,(0,-83*sy,73*sz),(29*sx,17*sy,12*sz)),5)
    cartilage=segment(p,(0,-19*sy,65*sz),(0,-57*sy,96*sz),7,10)
    # Tissue offsets depend on anatomical substrate rather than a face contour.
    skin=union(bone-6,muscle-(4-1.5*skull.age),8)
    skin=union(skin,cartilage-2,5)
    return dict(bone=bone,muscle=muscle,cartilage=cartilage,skin=skin)

def head_field(x,y,z,scale=1.,orbit=None,blink=0.,skull=DEFAULT_SKULL):
    x=x/scale;y=(y-1657)/scale+1657;z=z/scale
    f=tissue_fields(x,y,z,skull)['skin']
    o=skull.orbit() if orbit is None else orbit
    dx=np.abs(x)-o.separation/2;dy=y-1657-o.y;dz=z-o.z
    # Orbital soft tissue anchored into the cranial volume.
    mound=ellipsoid((dx,dy,dz),(0,0,-12),(20,17,26))
    f=union(f,mound,8)
    hi,lo=o.aperture(dx,blink)
    if blink<1:
        opening=np.maximum.reduce(np.broadcast_arrays(np.abs(dx)-min(.36*o.width,.96*o.radius),dy-hi,lo-dy,-dz))
        f=np.maximum(f,-opening)
    f=np.maximum(f,o.radius+.35-np.sqrt(dx*dx+dy*dy+dz*dz))
    return (f+.001)*scale
