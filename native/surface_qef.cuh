#pragma once
#include <cuda_runtime.h>
#include <math.h>

// Symmetric quadratic in cell-local coordinates; area-weighted plane samples.
struct SurfaceQef {
    double a[6], b[3], c, weight;
    double mass[3];
    __host__ __device__ void add(double3 p, double3 n, double w) {
        double d=n.x*p.x+n.y*p.y+n.z*p.z;
        a[0]+=w*n.x*n.x; a[1]+=w*n.x*n.y; a[2]+=w*n.x*n.z;
        a[3]+=w*n.y*n.y; a[4]+=w*n.y*n.z; a[5]+=w*n.z*n.z;
        b[0]+=w*n.x*d; b[1]+=w*n.y*d; b[2]+=w*n.z*d;
        c+=w*d*d; weight+=w;
        mass[0]+=w*p.x; mass[1]+=w*p.y; mass[2]+=w*p.z;
    }
    __host__ __device__ void merge(const SurfaceQef& q) {
        // Both quadrics must use the same coordinate origin.
        for(int i=0;i<6;i++) a[i]+=q.a[i];
        for(int i=0;i<3;i++){ b[i]+=q.b[i]; mass[i]+=q.mass[i]; }
        c+=q.c; weight+=q.weight;
    }
    __host__ __device__ double error(double3 p) const {
        return fmax(0.0, a[0]*p.x*p.x+2*a[1]*p.x*p.y+2*a[2]*p.x*p.z+
            a[3]*p.y*p.y+2*a[4]*p.y*p.z+a[5]*p.z*p.z-
            2*(b[0]*p.x+b[1]*p.y+b[2]*p.z)+c);
    }
};

// Enumerate all 27 box active sets; regularization resolves planar nullspaces.
__host__ __device__ inline double3 solve_surface_qef(
    const SurfaceQef& q, double3 lower, double3 upper) {
    double lo[3]={lower.x,lower.y,lower.z}, hi[3]={upper.x,upper.y,upper.z};
    if(q.weight<=0) return make_double3((lo[0]+hi[0])*.5,(lo[1]+hi[1])*.5,(lo[2]+hi[2])*.5);
    double m[3]={q.mass[0]/q.weight,q.mass[1]/q.weight,q.mass[2]/q.weight};
    double r=q.weight*1e-8;
    double A[3][3]={{q.a[0]+r,q.a[1],q.a[2]},
                    {q.a[1],q.a[3]+r,q.a[4]},
                    {q.a[2],q.a[4],q.a[5]+r}};
    double best=INFINITY;
    double3 result=lower;
    for(int state=0;state<27;state++){
        int s=state, free[3], nf=0;
        double x[3]={0,0,0};
        bool fixed[3];
        for(int j=0;j<3;j++){
            int k=s%3; s/=3; fixed[j]=k!=0;
            if(k==0) free[nf++]=j;
            else x[j]=k==1?lo[j]:hi[j];
        }
        double M[3][4]={};
        for(int i=0;i<nf;i++){
            int u=free[i];
            for(int j=0;j<nf;j++) M[i][j]=A[u][free[j]];
            M[i][nf]=q.b[u]+r*m[u];
            for(int j=0;j<3;j++) if(fixed[j]) M[i][nf]-=A[u][j]*x[j];
        }
        bool valid=true;
        for(int i=0;i<nf;i++){
            int pivot=i;
            for(int j=i+1;j<nf;j++) if(fabs(M[j][i])>fabs(M[pivot][i])) pivot=j;
            if(fabs(M[pivot][i])<r*1e-6){valid=false;break;}
            for(int j=i;j<=nf;j++){double tmp=M[i][j];M[i][j]=M[pivot][j];M[pivot][j]=tmp;}
            double d=M[i][i];
            for(int j=i;j<=nf;j++) M[i][j]/=d;
            for(int k=0;k<nf;k++) if(k!=i){
                double f=M[k][i];
                for(int j=i;j<=nf;j++) M[k][j]-=f*M[i][j];
            }
        }
        if(!valid) continue;
        for(int i=0;i<nf;i++) x[free[i]]=M[i][nf];
        for(int j=0;j<3;j++) if(x[j]<lo[j]||x[j]>hi[j]) valid=false;
        if(!valid) continue;
        double3 p=make_double3(x[0],x[1],x[2]);
        double e=q.error(p);
        for(int j=0;j<3;j++) e+=r*(x[j]-m[j])*(x[j]-m[j]);
        if(e<best){best=e;result=p;}
        // Unconstrained solution inside box is already globally optimal.
        if(state==0) return result;
    }
    return result;
}

struct SurfaceCellFit { double3 lower, upper; SurfaceQef qef; };
struct SurfaceFitResult { double3 vertex; double rms; };

__global__ void fit_surface_cells(const SurfaceCellFit* cells, SurfaceFitResult* out, unsigned count) {
    unsigned i=blockIdx.x*blockDim.x+threadIdx.x;
    if(i>=count) return;
    const auto& cell=cells[i];
    double3 p=solve_surface_qef(cell.qef,cell.lower,cell.upper);
    out[i]={p,sqrt(cell.qef.error(p)/fmax(cell.qef.weight,1e-30))};
}
