"""Continuous craniofacial envelope; mm, Y up, Z forward."""
import numpy as np
from scipy.interpolate import PchipInterpolator

def head_field(x,y,z, scale=1.0):
    x,y,z=x/scale,(y-1657)/scale,z/scale
    # Horizontal sections from chin to cranial vault. Width and depth
    # share the same vertical coordinate, rather than independent blobs.
    levels=np.array([-125,-112,-95,-72,-48,-17,10,45,75,98])
    widths=[0.1,29,48,59,68,75,77.5,71,49,.1]
    front=[25,66,76,79,83,84,79,62,35,-12]
    back=[25,-18,-40,-65,-91,-109,-109,-98,-70,-12]
    h=np.clip(y,levels[0],levels[-1])
    w=PchipInterpolator(levels,widths)(h)
    f=PchipInterpolator(levels,front)(h)
    b=PchipInterpolator(levels,back)(h)
    # Jaw curve: chin -> mandibular angle -> temporomandibular joint.
    jaw=PchipInterpolator([0,28,53,68],[ -116,-108,-83,-31])
    jaw_y=jaw(np.clip(np.abs(x),0,68))
    jaw_mask=np.exp(-((z-32)/38)**2)*np.exp(-((y+90)/35)**2)
    def bump(cx,cy,sx,sy):
        return np.exp(-((np.abs(x)-cx)/sx)**2-((y-cy)/sy)**2)
    # Continuous soft-tissue thickness in anterior direction.
    f=f+8*bump(48,-39,18,18)+6*bump(33,0,23,8)
    f=f-13*bump(33,-17,20,15)
    f=f+24*np.exp(-(x/10)**2-((y+46)/27)**2)
    f=f+8*np.exp(-(x/19)**2-((y+78)/6)**2)
    f=f+6*np.exp(-(x/19)**2-((y+87)/6)**2)
    f=f-3*np.exp(-(x/22)**4-((y+83)/1.8)**2)
    center=(f+b)/2; depth=np.maximum((f-b)/2,.1)
    radial=(np.sqrt((x/np.maximum(w,.1))**2+((z-center)/depth)**2)-1)*np.minimum(w,depth)
    field=np.maximum(radial,np.maximum(levels[0]-y,y-levels[-1]))
    field=np.maximum(field,(jaw_y-y)*jaw_mask-3)
    # Eye sockets and eyelid aperture share the eyeball center.
    dx=np.abs(x)-33; dy=y+17; dz=z-72
    socket=(np.sqrt((dx/20)**2+(dy/16.5)**2+(dz/19)**2)-1)*16.5
    eye=np.sqrt(dx*dx+dy*dy+dz*dz)-12
    aperture=(np.sqrt((dx/12)**2+(dy/5)**2)-1)*5
    # Carve only the exposed opening; surrounding skin wraps the globe.
    opening=np.maximum(aperture,72-z)
    field=np.maximum(field,-np.maximum(socket,opening))
    field=np.maximum(field,-eye)
    return field*scale

def eye_meshes(scale=1., rings=24, segments=48):
    """Separate eyeball geometry; no union with skin."""
    phi=np.linspace(0,np.pi,rings+1)
    theta=np.arange(segments)*2*np.pi/segments
    p,t=np.meshgrid(phi[1:-1],theta,indexing='ij')
    unit=np.column_stack([(np.sin(p)*np.cos(t)).ravel(),np.cos(p).ravel(),(np.sin(p)*np.sin(t)).ravel()])
    unit=np.vstack([[0,1,0],unit,[0,-1,0]])
    faces=[]
    for j in range(segments):
        k=(j+1)%segments
        faces.append((0,1+k,1+j))
        for i in range(rings-2):
            a=1+i*segments+j;b=1+i*segments+k
            faces.extend([(a,b,a+segments),(b,b+segments,a+segments)])
        a=1+(rings-2)*segments+j;b=1+(rings-2)*segments+k
        faces.append((len(unit)-1,a,b))
    return [(unit*12*scale+np.array([s*33*scale,1657-17*scale,72*scale]),np.asarray(faces)) for s in [-1,1]]
