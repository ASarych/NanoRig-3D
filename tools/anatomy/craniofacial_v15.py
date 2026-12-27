"""Continuous craniofacial envelope; mm, Y up, Z forward."""
import numpy as np
from scipy.interpolate import PchipInterpolator

from orbital_v13 import DEFAULT
from skull_morphology_v12 import DEFAULT_SKULL

def head_field(x,y,z, scale=1.0, orbit=None, blink=0., skull=DEFAULT_SKULL):
    x,y,z=x/scale,(y-1657)/scale,z/scale
    ox,oy,oz=x,y,z
    x,y,z=skull.inverse(x,y,z)
    orbit=type(DEFAULT)(**vars(skull.orbit() if orbit is None else orbit))
    # Horizontal sections from chin to cranial vault. Width and depth
    # share the same vertical coordinate, rather than independent blobs.
    levels=np.array([-125,-112,-95,-72,-48,-17,10,45,75,98])
    widths=[0.1,35,50,61,68,75,77.5,71,49,.1]
    front=[25,66,76,79,83,84,79,62,35,-12]
    back=[25,-18,-40,-65,-91,-109,-109,-98,-70,-12]
    h=np.clip(y,levels[0],levels[-1])
    w=PchipInterpolator(levels,widths)(h)
    f=PchipInterpolator(levels,front)(h)
    b=PchipInterpolator(levels,back)(h)
    # Jaw curve: chin -> mandibular angle -> temporomandibular joint.
    # Canonical mandibular landmarks in the same inverse skull frame.
    # Symphysis -> body -> gonion -> condyle, in sagittal depth.
    jaw=PchipInterpolator([-18,0,35,65,80],[-38,-88,-105,-119,-113])
    jaw_y=jaw(np.clip(z,-18,80))
    lateral=PchipInterpolator([-18,0,35,65,80],[48,57,47,28,12])
    jaw_width=lateral(np.clip(z,-18,80))
    # Lower face has a flatter lateral wall around the mandibular angle.
    jaw_gate=np.exp(-((y+86)/24)**2-((z-10)/45)**2)
    w=w+5*jaw_gate
    jaw_mask=np.exp(-((np.abs(x)-jaw_width)/24)**2)*np.exp(-((y+100)/40)**2)
    jaw_mask=jaw_mask*np.exp(-((z-30)/65)**4)
    def bump(cx,cy,sx,sy):
        return np.exp(-((np.abs(x)-cx)/sx)**2-((y-cy)/sy)**2)
    # Continuous soft-tissue thickness in anterior direction.
    fp=skull.facial_profile()
    f=f+fp['cheek_projection']*bump(48,-39,18,18)+6*bump(33,0,23,8)
    f=f-13*bump(33,-17,20,15)
    f=f+5*bump(9,-54,6,7)
    f=f+(5+2*skull.jaw)*np.exp(-(x/23)**2-((y+105)/10)**2)
    f=f-3*np.exp(-(x/24)**2-((y+95)/4)**2)
    f=f+fp['nose_projection']*np.exp(-(x/(10*fp['nose_width']))**2-((y+46)/ (27*fp['nose_length']))**2)
    f=f+(8+fp['lip_projection'])*np.exp(-(x/(19*fp['lip_width']))**2-((y+78)/6)**2)
    f=f+(6+fp['lip_projection'])*np.exp(-(x/(19*fp['lip_width']))**2-((y+87)/6)**2)
    f=f-3*np.exp(-(x/(22*fp['lip_width']))**4-((y+83)/1.8)**2)
    center=(f+b)/2; depth=np.maximum((f-b)/2,.1)
    radial=(np.sqrt((x/np.maximum(w,.1))**2+((z-center)/depth)**2)-1)*np.minimum(w,depth)
    field=np.maximum(radial,np.maximum(levels[0]-y,y-levels[-1])) + .001
    field=np.maximum(field,(jaw_y-y)*jaw_mask-7)
    # Continuous orbital mound, attached to the facial envelope by construction.
    dx=np.abs(ox)-orbit.separation/2
    dy=oy-orbit.y
    dz=oz-orbit.z
    rr=np.sqrt(dx*dx+dy*dy+dz*dz)
    mound=np.sqrt((dx/19)**2+(dy/16)**2+((dz+10)/27)**2)-1
    mound=mound*16
    k=8.
    blend=np.maximum(k-np.abs(field-mound),0)/k
    field=np.minimum(field,mound)-blend*blend*k/4
    upper,lower=orbit.aperture(dx,blink)
    aperture=np.maximum.reduce(np.broadcast_arrays(np.abs(dx)-min(.36*orbit.width,.96*orbit.radius),dy-upper,lower-dy,-dz))
    # Cut only a front-facing opening connected to the globe cavity.
    if blink<1:
        opening=np.maximum(aperture,np.sqrt(dx*dx+dy*dy)-orbit.radius+.15)
        field=np.maximum(field,-opening)
    field=np.maximum(field,orbit.radius+.35-rr)
    return field*scale

def eye_meshes(scale=1., rings=24, segments=48, orbit=DEFAULT):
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
    return [(unit*orbit.radius*scale+np.array([s*orbit.separation/2*scale,1657+orbit.y*scale,orbit.z*scale]),np.asarray(faces)) for s in [-1,1]]
