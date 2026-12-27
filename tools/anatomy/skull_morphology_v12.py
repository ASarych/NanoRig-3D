"""Coupled cranial morphology. Coefficients are engineering priors, not fitted population statistics."""
from dataclasses import dataclass, replace
import numpy as np
from orbital_v9 import DEFAULT

@dataclass(frozen=True)
class Skull:
    breadth: float = 0.
    length: float = 0.
    vault: float = 0.
    parietal: float = 0.
    ridge: float = 0.
    asymmetry: float = 0.
    jaw: float = 0.
    brow: float = 0.
    occiput: float = 0.
    temple: float = 0.
    age: float = 0.
    midface: float = 0.
    nose: float = 0.
    cheek: float = 0.

    def __post_init__(self):
        if any(not np.isfinite(v) or abs(v)>1 for v in vars(self).values()):
            raise ValueError("morph controls must be finite in [-1,1]")

    def dimensions(self):
        return (1+.10*self.breadth-.035*self.length,
                1+.09*self.vault-.025*self.breadth,
                1+.11*self.length-.04*self.breadth)

    def orbit(self):
        sx,sy,sz=self.dimensions()
        return replace(DEFAULT,separation=DEFAULT.separation*sx,
            width=DEFAULT.width*sx,height=DEFAULT.height*(1+.04*self.vault),
            depth=DEFAULT.depth*sz,z=DEFAULT.z*sz,
            y=DEFAULT.y*sy-2*self.vault,
            tilt=DEFAULT.tilt+.035*self.length)

    def ear(self,side):
        sx,sy,sz=self.dimensions()
        center=np.array([side*77*sx,1657-22*sy-3*self.age,-5*sz-4*self.length])
        radii=np.array([11*sx,31.5*(1+.08*self.age),16.5*(1+.05*self.age)])
        return center,radii

    def facial_profile(self):
        return dict(maxilla=7*self.midface+2*self.jaw, nose_length=1+.12*self.nose+.05*self.midface, nose_width=1+.10*self.nose+.06*self.breadth, nose_projection=24+6*self.nose+3*self.midface, lip_width=1+.09*self.jaw+.06*self.midface, lip_projection=2*self.midface-1.5*self.age, cheek_projection=8+5*self.cheek+2*self.breadth-2*self.age)

    def inverse(self,x,y,z):
        sx,sy,sz=self.dimensions()
        X=x/sx; Y=y/sy; Z=z/sz
        # Smooth localized vault displacement; paired prominences compete
        # with midline ridge, with no discrete skull-type switch.
        gate=np.exp(-((Y-72)/35)**2-((Z+18)/65)**2)
        pair=np.exp(-((np.abs(X)-34)/19)**2)
        mid=np.exp(-(X/19)**2)
        Y=Y-gate*(9*self.parietal*pair+8*self.ridge*mid+5*self.asymmetry*np.tanh(X/25))
        lower=np.exp(-((Y+95)/32)**2)
        X=X/(1+.12*self.jaw*lower)
        Z=Z-7*self.jaw*lower*np.exp(-(X/45)**2)
        Z=Z-5*self.brow*np.exp(-((Y-1)/12)**2-((np.abs(X)-33)/23)**2)
        Z=Z+10*self.occiput*np.exp(-((Z+85)/35)**2-((Y-25)/55)**2-(X/65)**2)
        X=X/(1+(.07*self.temple-.035*self.age)*np.exp(-((Y-5)/35)**2-((Z+5)/45)**2))
        Z=Z+3*self.age*np.exp(-((Y+40)/30)**2-((np.abs(X)-45)/20)**2)
        Z=Z-self.facial_profile()['maxilla']*np.exp(-((Y+65)/27)**2-(X/45)**2)*np.exp(-((Z-70)/45)**2)
        return X,Y,Z

DEFAULT_SKULL=Skull()
