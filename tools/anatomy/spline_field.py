"""Continuous skeleton sweep; coordinates and radii in millimetres."""
import numpy as np
from scipy.interpolate import CubicSpline, PchipInterpolator
from scipy.spatial import cKDTree

def sweep(points, radii, axes):
    p = np.asarray(points, dtype=float)
    r = np.asarray(radii, dtype=float)
    t = np.r_[0., np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    curve = CubicSpline(t, p, axis=0, bc_type='natural')
    profile = PchipInterpolator(t, r, axis=0)
    samples = np.linspace(0, t[-1], max(16, int(t[-1]/3)+1))
    centers = curve(samples)
    margin = r.max()+25
    slices = tuple(slice(np.searchsorted(a, centers[:,i].min()-margin), np.searchsorted(a, centers[:,i].max()+margin)) for i,a in enumerate(axes))
    grid = np.stack(np.meshgrid(*(a[s] for a,s in zip(axes,slices)), indexing='ij'),axis=-1)
    q = grid.reshape(-1,3)
    _, idx = cKDTree(centers).query(q)
    u = samples[idx]
    for _ in range(4):
        delta = curve(u)-q; d = curve(u,1); dd = curve(u,2)
        den = np.sum(d*d+delta*dd,axis=1)
        u = np.clip(u-np.sum(delta*d,axis=1)/np.maximum(den,.1),0,t[-1])
    delta=q-curve(u); w=curve(u,1); w/=np.linalg.norm(w,axis=1)[:,None]
    ref=np.tile([0.,0.,1.],(len(q),1)); ref[np.abs(w[:,2])>.95]=[0,1,0]
    a=np.cross(w,ref); a/=np.linalg.norm(a,axis=1)[:,None]; b=np.cross(w,a)
    rr=profile(u); minimum=rr.min(axis=1)
    local=np.column_stack([np.sum(delta*a,axis=1)/rr[:,0],np.sum(delta*b,axis=1)/rr[:,1],np.sum(delta*w,axis=1)/minimum])
    return slices, ((np.linalg.norm(local,axis=1)-1)*minimum).reshape(grid.shape[:-1]).astype(np.float32)
