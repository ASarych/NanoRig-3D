"""Orbital landmarks drive globe and eyelid surfaces (millimetres)."""
from dataclasses import dataclass
import numpy as np

@dataclass(frozen=True)
class Orbit:
    separation: float = 66.
    width: float = 40.
    height: float = 33.
    depth: float = 38.
    radius: float = 12.
    z: float = 72.
    y: float = -17.
    thickness: float = 1.5
    tilt: float = .07

    def __post_init__(self):
        if min(self.width,self.height,self.depth,self.radius,self.thickness)<=0:
            raise ValueError("positive orbital dimensions required")
        if self.separation<=self.width or min(self.width,self.height,self.depth)<2*self.radius:
            raise ValueError("orbit must contain globe and not overlap opposite orbit")

    def aperture(self,x,blink=0.):
        a=min(.36*self.width,.96*self.radius)
        q=np.clip(x/a,-1,1)
        arch=np.maximum(0,1-q*q)**.85
        center=self.tilt*x
        blink=np.clip(blink,0,1)
        meeting=-.07*self.height*arch
        return center+(.19*self.height*arch)*(1-blink)+meeting*blink,center-(.12*self.height*arch)*(1-blink)+meeting*blink

    def skin_field(self,x,y,z,field,blink=0.):
        dx=np.abs(x)-self.separation/2
        dy=y-self.y; dz=z-self.z
        d=np.sqrt(dx*dx+dy*dy+dz*dz)
        upper,lower=self.aperture(dx,blink)
        aperture=np.maximum.reduce(np.broadcast_arrays(np.abs(dx)-min(.36*self.width,.96*self.radius),dy-upper,lower-dy,-dz))
        # Spherical inner clearance; continuous outer shell merges into skin.
        inner=d-self.radius-.35
        outer=d-(self.radius+self.thickness+.35)
        shell=np.maximum(outer,-inner)
        shell=np.maximum(shell,-dz-5.)
        # Smooth union of shell and face, then carve globe and aperture.
        k=5.
        h=np.maximum(k-np.abs(field-shell),0)/k
        field=np.minimum(field,shell)-h*h*k/4
        field=np.maximum(field,-inner)
        opening=np.maximum(aperture,np.sqrt(dx*dx+dy*dy)-self.radius+.15)
        return np.maximum(field,-opening) if blink<1 else field

    def lid_surface(self,side,upper=True,blink=0.,columns=65,rows=17):
        # Inner rim follows globe; outer rim follows orbital ellipse.
        t=np.linspace(-1,1,columns)
        a=min(.36*self.width,.96*self.radius)
        x=a*t
        hi,lo=self.aperture(x,blink)
        y=hi if upper else lo
        # At canthi outside the sphere, smoothly continue onto orbital rim.
        z=np.sqrt(np.maximum(0,(self.radius+self.thickness)**2-x*x-y*y))
        rim=np.stack([x,y,z],axis=-1)
        outer=np.stack([self.width/2*t,(1 if upper else -1)*self.height/2*np.sqrt(np.maximum(0,1-t*t))+self.tilt*self.width/2*t,np.full_like(t,-self.depth*.12)],axis=-1)
        u=np.linspace(0,1,rows)[:,None,None]
        v=(1-u)*rim+u*outer
        norm=np.linalg.norm(v,axis=-1,keepdims=True)
        v=v*np.maximum(1,(self.radius+self.thickness)/np.maximum(norm,1e-9))
        v[...,0]=side*(v[...,0]+self.separation/2)
        v[...,1]+=1657+self.y;v[...,2]+=self.z
        return v

DEFAULT=Orbit()
