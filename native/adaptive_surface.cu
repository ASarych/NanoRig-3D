// CUDA Manifold Dual Contouring + QEM reconstructor for noisy/open triangle meshes (e.g. AI/O-Voxel).
// Pipeline:
//   1. GPU shell voxelization + morphological close + 26-dir visibility cavity sealer + exterior flood-fill
//   2. GPU 2D checkerboard saddle cleanup -> guaranteed 0/2 sign changes per face
//   3. GPU oriented triangle QEF accumulation + fit_surface_cells (exact 27-state box-constrained QEF)
//   4. Manifold Leaf DC (12-edge cycle split) + component dust filter + Taubin smooth + manifold QEM decimation
//      (or explicit sparse adaptive octree Ju et al. 2002 collapse when --tol >= 0 is passed)
//
// Build (Windows, RTX 5070 Ti):
//   nvcc -O3 -std=c++17 -arch=sm_120 native/adaptive_surface.cu -o native/adaptive_surface.exe
//
// Usage:
//   adaptive_surface.exe input.{smesh|obj} output.{smesh|obj} [--res 256] [--target-tris 7500] [--smooth 2] [--close-iters 2] [--vis-thresh 4] [--tol -1] [--reg 0.015]

#include "surface_qef.cuh"
#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fstream>
#include <queue>
#include <sstream>
#include <string>
#include <unordered_map>
#include <vector>

#define CUDA_CHECK(call) do { \
    cudaError_t _e = (call); \
    if (_e != cudaSuccess) { \
        fprintf(stderr, "CUDA error %s:%d: %s\n", __FILE__, __LINE__, cudaGetErrorString(_e)); \
        std::exit(1); \
    } \
} while (0)

struct TriMeshHost {
    std::vector<float> pos;   // 3 * nv
    std::vector<uint32_t> idx; // 3 * nf
};

static bool ends_with(const std::string& s, const char* suf) {
    size_t n = std::strlen(suf);
    return s.size() >= n && s.compare(s.size() - n, n, suf) == 0;
}

static TriMeshHost load_mesh(const std::string& path) {
    TriMeshHost m;
    if (ends_with(path, ".smesh")) {
        std::ifstream f(path, std::ios::binary);
        if (!f) { fprintf(stderr, "Cannot open %s\n", path.c_str()); std::exit(1); }
        uint32_t nv = 0, nf = 0;
        f.read((char*)&nv, 4); f.read((char*)&nf, 4);
        m.pos.resize((size_t)nv * 3);
        m.idx.resize((size_t)nf * 3);
        f.read((char*)m.pos.data(), (std::streamsize)m.pos.size() * 4);
        f.read((char*)m.idx.data(), (std::streamsize)m.idx.size() * 4);
        return m;
    }
    // Minimal OBJ reader
    std::ifstream f(path);
    if (!f) { fprintf(stderr, "Cannot open %s\n", path.c_str()); std::exit(1); }
    std::string line;
    while (std::getline(f, line)) {
        if (line.size() < 2) continue;
        if (line[0] == 'v' && line[1] == ' ') {
            float x, y, z;
            if (std::sscanf(line.c_str() + 2, "%f %f %f", &x, &y, &z) == 3) {
                m.pos.push_back(x); m.pos.push_back(y); m.pos.push_back(z);
            }
        } else if (line[0] == 'f' && line[1] == ' ') {
            std::istringstream ss(line.substr(2));
            std::vector<uint32_t> fv;
            std::string tok;
            while (ss >> tok) {
                int vi = std::atoi(tok.c_str());
                if (vi < 0) vi = (int)(m.pos.size() / 3) + vi + 1;
                if (vi > 0) fv.push_back((uint32_t)(vi - 1));
            }
            for (size_t k = 1; k + 1 < fv.size(); k++) {
                m.idx.push_back(fv[0]); m.idx.push_back(fv[k]); m.idx.push_back(fv[k + 1]);
            }
        }
    }
    return m;
}

static void save_mesh(const std::string& path, const TriMeshHost& m) {
    if (ends_with(path, ".smesh")) {
        std::ofstream f(path, std::ios::binary);
        uint32_t nv = (uint32_t)(m.pos.size() / 3), nf = (uint32_t)(m.idx.size() / 3);
        f.write((const char*)&nv, 4); f.write((const char*)&nf, 4);
        f.write((const char*)m.pos.data(), (std::streamsize)m.pos.size() * 4);
        f.write((const char*)m.idx.data(), (std::streamsize)m.idx.size() * 4);
        return;
    }
    std::ofstream f(path);
    for (size_t i = 0; i < m.pos.size(); i += 3)
        f << "v " << m.pos[i] << " " << m.pos[i + 1] << " " << m.pos[i + 2] << "\n";
    for (size_t i = 0; i < m.idx.size(); i += 3)
        f << "f " << (m.idx[i] + 1) << " " << (m.idx[i + 1] + 1) << " " << (m.idx[i + 2] + 1) << "\n";
}

// ---------------------------------------------------------------------------
// Phase 1: GPU Triangle Shell Voxelization + Exterior Flood-Fill (100% hole/duplicate-proof!)
// ---------------------------------------------------------------------------

// Exact Ericson closest point on triangle (returns closest point and writes squared distance)
__device__ inline float3 closest_point_tri(float3 p, float3 a, float3 b, float3 c, float& out_d2) {
    float3 ab = make_float3(b.x - a.x, b.y - a.y, b.z - a.z);
    float3 ac = make_float3(c.x - a.x, c.y - a.y, c.z - a.z);
    float3 ap = make_float3(p.x - a.x, p.y - a.y, p.z - a.z);
    float d1 = ab.x * ap.x + ab.y * ap.y + ab.z * ap.z;
    float d2 = ac.x * ap.x + ac.y * ap.y + ac.z * ap.z;
    if (d1 <= 0.0f && d2 <= 0.0f) { out_d2 = ap.x * ap.x + ap.y * ap.y + ap.z * ap.z; return a; }

    float3 bp = make_float3(p.x - b.x, p.y - b.y, p.z - b.z);
    float d3 = ab.x * bp.x + ab.y * bp.y + ab.z * bp.z;
    float d4 = ac.x * bp.x + ac.y * bp.y + ac.z * bp.z;
    if (d3 >= 0.0f && d4 <= d3) { out_d2 = bp.x * bp.x + bp.y * bp.y + bp.z * bp.z; return b; }

    float vc = d1 * d4 - d3 * d2;
    if (vc <= 0.0f && d1 >= 0.0f && d3 <= 0.0f) {
        float v = d1 / (d1 - d3);
        float3 q = make_float3(a.x + v * ab.x, a.y + v * ab.y, a.z + v * ab.z);
        float dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z;
        out_d2 = dx * dx + dy * dy + dz * dz;
        return q;
    }

    float3 cp = make_float3(p.x - c.x, p.y - c.y, p.z - c.z);
    float d5 = ab.x * cp.x + ab.y * cp.y + ab.z * cp.z;
    float d6 = ac.x * cp.x + ac.y * cp.y + ac.z * cp.z;
    if (d6 >= 0.0f && d5 <= d6) { out_d2 = cp.x * cp.x + cp.y * cp.y + cp.z * cp.z; return c; }

    float vb = d5 * d2 - d1 * d6;
    if (vb <= 0.0f && d2 >= 0.0f && d6 <= 0.0f) {
        float w = d2 / (d2 - d6);
        float3 q = make_float3(a.x + w * ac.x, a.y + w * ac.y, a.z + w * ac.z);
        float dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z;
        out_d2 = dx * dx + dy * dy + dz * dz;
        return q;
    }

    float va = d3 * d6 - d5 * d4;
    if (va <= 0.0f && (d4 - d3) >= 0.0f && (d5 - d6) >= 0.0f) {
        float w = (d4 - d3) / ((d4 - d3) + (d5 - d6));
        float3 q = make_float3(b.x + w * (c.x - b.x), b.y + w * (c.y - b.y), b.z + w * (c.z - b.z));
        float dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z;
        out_d2 = dx * dx + dy * dy + dz * dz;
        return q;
    }

    float denom = 1.0f / (va + vb + vc);
    float v = vb * denom, w = vc * denom;
    float3 q = make_float3(a.x + ab.x * v + ac.x * w, a.y + ab.y * v + ac.y * w, a.z + ab.z * v + ac.z * w);
    float dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z;
    out_d2 = dx * dx + dy * dy + dz * dz;
    return q;
}

__device__ inline float dist2_point_tri(float3 p, float3 a, float3 b, float3 c) {
    float d2;
    closest_point_tri(p, a, b, c, d2);
    return d2;
}

// GPU spatial hash of raw input triangles for sub-mm closest-point surface projection (recovers eyelids, lips, rivets!)
__global__ void insert_raw_tris_hash(
    const float* __restrict__ pos, const uint32_t* __restrict__ idx, uint32_t nf,
    float3 orig, float inv_cell_h, int G, int32_t* __restrict__ head, int32_t* __restrict__ next_tri) {
    uint32_t t = blockIdx.x * blockDim.x + threadIdx.x;
    if (t >= nf) return;
    uint32_t i0 = idx[t * 3], i1 = idx[t * 3 + 1], i2 = idx[t * 3 + 2];
    float cx = (pos[i0 * 3] + pos[i1 * 3] + pos[i2 * 3]) * (1.0f / 3.0f);
    float cy = (pos[i0 * 3 + 1] + pos[i1 * 3 + 1] + pos[i2 * 3 + 1]) * (1.0f / 3.0f);
    float cz = (pos[i0 * 3 + 2] + pos[i1 * 3 + 2] + pos[i2 * 3 + 2]) * (1.0f / 3.0f);
    int gx = max(0, min(G - 1, (int)floorf((cx - orig.x) * inv_cell_h)));
    int gy = max(0, min(G - 1, (int)floorf((cy - orig.y) * inv_cell_h)));
    int gz = max(0, min(G - 1, (int)floorf((cz - orig.z) * inv_cell_h)));
    uint32_t cid = (uint32_t)gx + (uint32_t)G * ((uint32_t)gy + (uint32_t)G * (uint32_t)gz);
    next_tri[t] = atomicExch(&head[cid], (int32_t)t);
}

__global__ void project_verts_to_raw(
    float* __restrict__ vpos, uint32_t nv_out,
    const float* __restrict__ rpos, const uint32_t* __restrict__ ridx,
    const int32_t* __restrict__ head, const int32_t* __restrict__ next_tri,
    float3 orig, float inv_cell_h, int G, float max_d2, float alpha) {
    uint32_t i = blockIdx.x * blockDim.x + threadIdx.x;
    if (i >= nv_out) return;
    float3 p = make_float3(vpos[i * 3], vpos[i * 3 + 1], vpos[i * 3 + 2]);
    int gx0 = max(0, min(G - 1, (int)floorf((p.x - orig.x) * inv_cell_h)));
    int gy0 = max(0, min(G - 1, (int)floorf((p.y - orig.y) * inv_cell_h)));
    int gz0 = max(0, min(G - 1, (int)floorf((p.z - orig.z) * inv_cell_h)));
    float best_d2 = max_d2;
    float3 best_q = p;
    bool found = false;
    for (int dz = -1; dz <= 1; dz++) {
        int gz = gz0 + dz; if (gz < 0 || gz >= G) continue;
        for (int dy = -1; dy <= 1; dy++) {
            int gy = gy0 + dy; if (gy < 0 || gy >= G) continue;
            for (int dx = -1; dx <= 1; dx++) {
                int gx = gx0 + dx; if (gx < 0 || gx >= G) continue;
                int32_t t = head[(uint32_t)gx + (uint32_t)G * ((uint32_t)gy + (uint32_t)G * (uint32_t)gz)];
                int steps = 0;
                while (t >= 0 && steps < 512) {
                    uint32_t i0 = ridx[t * 3], i1 = ridx[t * 3 + 1], i2 = ridx[t * 3 + 2];
                    float3 a = make_float3(rpos[i0 * 3], rpos[i0 * 3 + 1], rpos[i0 * 3 + 2]);
                    float3 b = make_float3(rpos[i1 * 3], rpos[i1 * 3 + 1], rpos[i1 * 3 + 2]);
                    float3 c = make_float3(rpos[i2 * 3], rpos[i2 * 3 + 1], rpos[i2 * 3 + 2]);
                    float d2;
                    float3 q = closest_point_tri(p, a, b, c, d2);
                    if (d2 < best_d2) { best_d2 = d2; best_q = q; found = true; }
                    t = next_tri[t];
                    steps++;
                }
            }
        }
    }
    if (found) {
        vpos[i * 3]     = p.x + alpha * (best_q.x - p.x);
        vpos[i * 3 + 1] = p.y + alpha * (best_q.y - p.y);
        vpos[i * 3 + 2] = p.z + alpha * (best_q.z - p.z);
    }
}

__global__ void voxelize_shell(
    const float* __restrict__ pos, const uint32_t* __restrict__ idx, uint32_t nf,
    float3 orig, float h, int n, uint8_t* __restrict__ shell) {
    uint32_t t = blockIdx.x * blockDim.x + threadIdx.x;
    if (t >= nf) return;
    uint32_t i0 = idx[t * 3], i1 = idx[t * 3 + 1], i2 = idx[t * 3 + 2];
    float3 a = make_float3(pos[i0 * 3], pos[i0 * 3 + 1], pos[i0 * 3 + 2]);
    float3 b = make_float3(pos[i1 * 3], pos[i1 * 3 + 1], pos[i1 * 3 + 2]);
    float3 c = make_float3(pos[i2 * 3], pos[i2 * 3 + 1], pos[i2 * 3 + 2]);
    float inv_h = 1.0f / h;
    float r = 0.65f * h;
    float r2 = r * r;

    int x0 = max(1, (int)floorf((fminf(a.x, fminf(b.x, c.x)) - orig.x - r) * inv_h));
    int x1 = min(n - 2, (int)ceilf((fmaxf(a.x, fmaxf(b.x, c.x)) - orig.x + r) * inv_h));
    int y0 = max(1, (int)floorf((fminf(a.y, fminf(b.y, c.y)) - orig.y - r) * inv_h));
    int y1 = min(n - 2, (int)ceilf((fmaxf(a.y, fmaxf(b.y, c.y)) - orig.y + r) * inv_h));
    int z0 = max(1, (int)floorf((fminf(a.z, fminf(b.z, c.z)) - orig.z - r) * inv_h));
    int z1 = min(n - 2, (int)ceilf((fmaxf(a.z, fmaxf(b.z, c.z)) - orig.z + r) * inv_h));

    for (int z = z0; z <= z1; z++) {
        float pz = orig.z + z * h;
        for (int y = y0; y <= y1; y++) {
            float py = orig.y + y * h;
            uint64_t row = (uint64_t)n * ((uint64_t)y + (uint64_t)n * z);
            for (int x = x0; x <= x1; x++) {
                if (shell[row + x]) continue;
                float3 p = make_float3(orig.x + x * h, py, pz);
                if (dist2_point_tri(p, a, b, c) <= r2) shell[row + x] = 1;
            }
        }
    }
}

__global__ void init_exterior(const uint8_t* __restrict__ shell, uint8_t* __restrict__ ext, int n) {
    int x = blockIdx.x * blockDim.x + threadIdx.x;
    int y = blockIdx.y * blockDim.y + threadIdx.y;
    int z = blockIdx.z * blockDim.z + threadIdx.z;
    if (x >= n || y >= n || z >= n) return;
    uint64_t id = (uint64_t)x + (uint64_t)n * ((uint64_t)y + (uint64_t)n * z);
    bool border = (x == 0 || y == 0 || z == 0 || x == n - 1 || y == n - 1 || z == n - 1);
    ext[id] = (border && !shell[id]) ? 1 : 0;
}

// Fast 1D line sweeps along X, Y, Z (propagates exterior across entire 256 grid in ~4-8 passes instead of 256!)
__global__ void sweep_exterior_axis(const uint8_t* __restrict__ shell, uint8_t* __restrict__ ext, int n, int axis, uint32_t* changed) {
    int u = blockIdx.x * blockDim.x + threadIdx.x;
    int v = blockIdx.y * blockDim.y + threadIdx.y;
    if (u >= n || v >= n) return;
    uint32_t local_chg = 0;
    auto idx_at = [&](int s) -> uint64_t {
        return (axis == 0) ? ((uint64_t)s + (uint64_t)n * ((uint64_t)u + (uint64_t)n * v))
             : (axis == 1) ? ((uint64_t)u + (uint64_t)n * ((uint64_t)s + (uint64_t)n * v))
                           : ((uint64_t)u + (uint64_t)n * ((uint64_t)v + (uint64_t)n * s));
    };
    uint8_t cur = 0;
    for (int s = 0; s < n; s++) {
        uint64_t id = idx_at(s);
        if (shell[id]) { cur = 0; continue; }
        if (ext[id]) cur = 1;
        else if (cur) { ext[id] = 1; local_chg = 1; }
    }
    cur = 0;
    for (int s = n - 1; s >= 0; s--) {
        uint64_t id = idx_at(s);
        if (shell[id]) { cur = 0; continue; }
        if (ext[id]) cur = 1;
        else if (cur) { ext[id] = 1; local_chg = 1; }
    }
    if (local_chg) *changed = 1;
}

__global__ void dilate_1(const uint8_t* __restrict__ src, uint8_t* __restrict__ dst, int n) {
    int x = blockIdx.x * blockDim.x + threadIdx.x;
    int y = blockIdx.y * blockDim.y + threadIdx.y;
    int z = blockIdx.z * blockDim.z + threadIdx.z;
    if (x >= n || y >= n || z >= n) return;
    uint64_t id = (uint64_t)x + (uint64_t)n * ((uint64_t)y + (uint64_t)n * z);
    if (x == 0 || y == 0 || z == 0 || x == n - 1 || y == n - 1 || z == n - 1) { dst[id] = 0; return; }
    uint8_t v = src[id];
    if (!v) {
        uint64_t nn = (uint64_t)n * n;
        v = src[id - 1] | src[id + 1] | src[id - n] | src[id + n] | src[id - nn] | src[id + nn];
    }
    dst[id] = v;
}

__global__ void erode_1(const uint8_t* __restrict__ src, uint8_t* __restrict__ dst, int n) {
    int x = blockIdx.x * blockDim.x + threadIdx.x;
    int y = blockIdx.y * blockDim.y + threadIdx.y;
    int z = blockIdx.z * blockDim.z + threadIdx.z;
    if (x >= n || y >= n || z >= n) return;
    uint64_t id = (uint64_t)x + (uint64_t)n * ((uint64_t)y + (uint64_t)n * z);
    if (x == 0 || y == 0 || z == 0 || x == n - 1 || y == n - 1 || z == n - 1) { dst[id] = 0; return; }
    uint64_t nn = (uint64_t)n * n;
    dst[id] = src[id] & src[id - 1] & src[id + 1] & src[id - n] & src[id + n] & src[id - nn] & src[id + nn];
}

__global__ void finalize_inside_from_ext(const uint8_t* __restrict__ ext, uint8_t* __restrict__ inside, int n) {
    int x = blockIdx.x * blockDim.x + threadIdx.x;
    int y = blockIdx.y * blockDim.y + threadIdx.y;
    int z = blockIdx.z * blockDim.z + threadIdx.z;
    if (x >= n || y >= n || z >= n) return;
    uint64_t id = (uint64_t)x + (uint64_t)n * ((uint64_t)y + (uint64_t)n * z);
    inside[id] = ext[id] ? 0 : 1;
}

// 26-direction ray visibility cavity sealer: blocks flood-fill from leaking through large holes
// into hollow AI mesh interiors without thickening wings or merging fingers/capes!
__global__ void seal_enclosed_cavities(
    const uint8_t* __restrict__ shell, uint8_t* __restrict__ wall, int n,
    int bx0, int bx1, int by0, int by1, int bz0, int bz1, int vis_thresh) {
    int x = blockIdx.x * blockDim.x + threadIdx.x;
    int y = blockIdx.y * blockDim.y + threadIdx.y;
    int z = blockIdx.z * blockDim.z + threadIdx.z;
    if (x >= n || y >= n || z >= n) return;
    uint64_t nn = (uint64_t)n * n;
    uint64_t id = (uint64_t)x + (uint64_t)n * y + nn * z;
    if (shell[id]) { wall[id] = 1; return; }
    if (x < bx0 || x > bx1 || y < by0 || y > by1 || z < bz0 || z > bz1) { wall[id] = 0; return; }
    int escaped = 0;
    for (int dz = -1; dz <= 1; dz++) {
        for (int dy = -1; dy <= 1; dy++) {
            for (int dx = -1; dx <= 1; dx++) {
                if (dx == 0 && dy == 0 && dz == 0) continue;
                int cx = x + dx, cy = y + dy, cz = z + dz;
                bool hit = false;
                while (cx >= bx0 && cx <= bx1 && cy >= by0 && cy <= by1 && cz >= bz0 && cz <= bz1) {
                    if (shell[(uint64_t)cx + (uint64_t)n * cy + nn * cz]) { hit = true; break; }
                    cx += dx; cy += dy; cz += dz;
                }
                if (!hit) {
                    escaped++;
                    if (escaped > vis_thresh) { wall[id] = 0; return; }
                }
            }
        }
    }
    wall[id] = 1;
}

// Eliminates all 2D checkerboard saddle faces (1 0 / 0 1) in XY, YZ, XZ planes.
// Strictly monotonic (0 -> 1 only): guarantees every grid face has 0 or 2 sign changes -> zero degree-4 edges!
__global__ void resolve_checkerboards(const uint8_t* __restrict__ src, uint8_t* __restrict__ dst, int n, uint32_t* changed) {
    int x = blockIdx.x * blockDim.x + threadIdx.x;
    int y = blockIdx.y * blockDim.y + threadIdx.y;
    int z = blockIdx.z * blockDim.z + threadIdx.z;
    if (x >= n || y >= n || z >= n) return;
    uint64_t nn = (uint64_t)n * n;
    uint64_t id = (uint64_t)x + (uint64_t)n * y + nn * z;
    uint8_t v = src[id];
    if (v || x == 0 || y == 0 || z == 0 || x == n - 1 || y == n - 1 || z == n - 1) {
        dst[id] = v;
        return;
    }
    auto check_plane = [&](int64_t da, int64_t db) -> bool {
        for (int sa = -1; sa <= 1; sa += 2) {
            for (int sb = -1; sb <= 1; sb += 2) {
                if (src[id + sa * da] && src[id + sb * db] && !src[id + sa * da + sb * db]) return true;
            }
        }
        return false;
    };
    if (check_plane(1, n) || check_plane(n, (int64_t)nn) || check_plane(1, (int64_t)nn)) {
        dst[id] = 1;
        *changed = 1;
    } else {
        dst[id] = 0;
    }
}

// ---------------------------------------------------------------------------
// Phase 2: Active Leaf Cells & Oriented Triangle QEF Accumulation
// ---------------------------------------------------------------------------

__global__ void mark_active_cells(
    const uint8_t* __restrict__ inside, int32_t* __restrict__ cell_map,
    uint32_t* __restrict__ active_coords, uint8_t* __restrict__ active_masks,
    uint32_t* __restrict__ active_count, uint32_t max_active, int res) {
    int x = blockIdx.x * blockDim.x + threadIdx.x;
    int y = blockIdx.y * blockDim.y + threadIdx.y;
    int z = blockIdx.z * blockDim.z + threadIdx.z;
    if (x >= res || y >= res || z >= res) return;
    int n = res + 1;
    uint64_t base = (uint64_t)x + (uint64_t)n * (y + (uint64_t)n * z);
    uint8_t mask = 0;
    for (int c = 0; c < 8; c++) {
        uint64_t nid = base + (c & 1) + ((c & 2) ? n : 0) + ((c & 4) ? (uint64_t)n * n : 0);
        if (inside[nid]) mask |= (1u << c);
    }
    uint64_t cid = (uint64_t)x + (uint64_t)res * (y + (uint64_t)res * z);
    if (mask == 0 || mask == 255) {
        cell_map[cid] = -1;
        return;
    }
    uint32_t slot = atomicAdd(active_count, 1u);
    if (slot >= max_active) {
        cell_map[cid] = -1;
        return;
    }
    cell_map[cid] = (int32_t)slot;
    active_coords[slot] = ((uint32_t)x) | ((uint32_t)y << 10) | ((uint32_t)z << 20);
    active_masks[slot] = mask;
}

__global__ void accumulate_triangle_qefs(
    const float* __restrict__ pos, const uint32_t* __restrict__ idx, uint32_t nf,
    const uint8_t* __restrict__ inside, const int32_t* __restrict__ cell_map,
    SurfaceQef* __restrict__ qefs, float3 orig, float h, int res) {
    uint32_t t = blockIdx.x * blockDim.x + threadIdx.x;
    if (t >= nf) return;
    uint32_t i0 = idx[t * 3], i1 = idx[t * 3 + 1], i2 = idx[t * 3 + 2];
    double3 a = make_double3(pos[i0 * 3], pos[i0 * 3 + 1], pos[i0 * 3 + 2]);
    double3 b = make_double3(pos[i1 * 3], pos[i1 * 3 + 1], pos[i1 * 3 + 2]);
    double3 c = make_double3(pos[i2 * 3], pos[i2 * 3 + 1], pos[i2 * 3 + 2]);
    double3 e1 = make_double3(b.x - a.x, b.y - a.y, b.z - a.z);
    double3 e2 = make_double3(c.x - a.x, c.y - a.y, c.z - a.z);
    double3 cr = make_double3(e1.y * e2.z - e1.z * e2.y, e1.z * e2.x - e1.x * e2.z, e1.x * e2.y - e1.y * e2.x);
    double area2 = sqrt(cr.x * cr.x + cr.y * cr.y + cr.z * cr.z);
    if (area2 < 1e-14) return;
    double3 nrm = make_double3(cr.x / area2, cr.y / area2, cr.z / area2);
    double3 ctr = make_double3((a.x + b.x + c.x) / 3.0, (a.y + b.y + c.y) / 3.0, (a.z + b.z + c.z) / 3.0);
    double w = 0.5 * area2;

    float inv_h = 1.0f / h;
    int x0 = max(0, (int)floor((fmin(a.x, fmin(b.x, c.x)) - orig.x) * inv_h) - 1);
    int x1 = min(res - 1, (int)floor((fmax(a.x, fmax(b.x, c.x)) - orig.x) * inv_h) + 1);
    int y0 = max(0, (int)floor((fmin(a.y, fmin(b.y, c.y)) - orig.y) * inv_h) - 1);
    int y1 = min(res - 1, (int)floor((fmax(a.y, fmax(b.y, c.y)) - orig.y) * inv_h) + 1);
    int z0 = max(0, (int)floor((fmin(a.z, fmin(b.z, c.z)) - orig.z) * inv_h) - 1);
    int z1 = min(res - 1, (int)floor((fmax(a.z, fmax(b.z, c.z)) - orig.z) * inv_h) + 1);
    // Guard against huge degenerate spanning triangles, while supporting clean large flat faces (e.g. cube/slabs)
    if ((int64_t)(x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1) > 65536) {
        int cx = max(0, min(res - 1, (int)floor((ctr.x - orig.x) * inv_h)));
        int cy = max(0, min(res - 1, (int)floor((ctr.y - orig.y) * inv_h)));
        int cz = max(0, min(res - 1, (int)floor((ctr.z - orig.z) * inv_h)));
        x0 = x1 = cx; y0 = y1 = cy; z0 = z1 = cz;
    }

    float3 af = make_float3((float)a.x, (float)a.y, (float)a.z);
    float3 bf = make_float3((float)b.x, (float)b.y, (float)b.z);
    float3 cf = make_float3((float)c.x, (float)c.y, (float)c.z);
    float max_d2 = (1.5f * h) * (1.5f * h);

    int n = res + 1;
    for (int z = z0; z <= z1; z++) {
        for (int y = y0; y <= y1; y++) {
            for (int x = x0; x <= x1; x++) {
                int32_t slot = cell_map[(uint64_t)x + (uint64_t)res * (y + (uint64_t)res * z)];
                if (slot < 0) continue;
                float3 cell_c = make_float3(orig.x + (x + 0.5f) * h, orig.y + (y + 0.5f) * h, orig.z + (z + 0.5f) * h);
                float d2 = dist2_point_tri(cell_c, af, bf, cf);
                if (d2 > max_d2) continue;
                // Auto-orient triangle normal outward using local inside-field gradient!
                uint64_t base = (uint64_t)x + (uint64_t)n * (y + (uint64_t)n * z);
                double gx = 0.0, gy = 0.0, gz = 0.0;
                for (int c_i = 0; c_i < 8; c_i++) {
                    double sgn = inside[base + (c_i & 1) + ((c_i & 2) ? n : 0) + ((c_i & 4) ? (uint64_t)n * n : 0)] ? -1.0 : 1.0;
                    gx += (c_i & 1) ? sgn : -sgn;
                    gy += (c_i & 2) ? sgn : -sgn;
                    gz += (c_i & 4) ? sgn : -sgn;
                }
                double3 no = nrm;
                if (gx * no.x + gy * no.y + gz * no.z < 0.0) {
                    no.x = -no.x; no.y = -no.y; no.z = -no.z;
                }
                // Project cell center onto triangle plane for local mass-point conditioning on large faces
                double dist_pl = (cell_c.x - a.x) * no.x + (cell_c.y - a.y) * no.y + (cell_c.z - a.z) * no.z;
                double3 sample_p = make_double3(cell_c.x - dist_pl * no.x, cell_c.y - dist_pl * no.y, cell_c.z - dist_pl * no.z);
                double falloff = 1.0 / (1.0 + (double)d2 / ((double)h * (double)h));
                qefs[slot].add_atomic(sample_p, no, w * falloff);
            }
        }
    }
}

// Fallback QEF from sign-change edge midpoints + finite-difference normal for cells with zero triangle hits
__global__ void fill_empty_leaf_qefs(
    const uint32_t* __restrict__ active_coords, const uint8_t* __restrict__ active_masks,
    SurfaceQef* __restrict__ qefs, uint32_t count, float3 orig, float h) {
    uint32_t i = blockIdx.x * blockDim.x + threadIdx.x;
    if (i >= count) return;
    if (qefs[i].weight > 1e-18) return;
    uint32_t pk = active_coords[i];
    int x = pk & 1023, y = (pk >> 10) & 1023, z = (pk >> 20) & 1023;
    uint8_t mask = active_masks[i];
    double gx = 0.0, gy = 0.0, gz = 0.0;
    for (int c_i = 0; c_i < 8; c_i++) {
        double sgn = (mask & (1u << c_i)) ? -1.0 : 1.0;
        gx += (c_i & 1) ? sgn : -sgn;
        gy += (c_i & 2) ? sgn : -sgn;
        gz += (c_i & 4) ? sgn : -sgn;
    }
    double gl = sqrt(gx * gx + gy * gy + gz * gz);
    if (gl < 1e-9) { gx = 0; gy = 0; gz = 1; gl = 1; }
    double3 nrm = make_double3(gx / gl, gy / gl, gz / gl);
    double w = (double)h * (double)h * 0.25;
    for (int a = 0; a < 8; a++) {
        for (int bit : {1, 2, 4}) {
            if (a & bit) continue;
            if (((mask >> a) & 1) == ((mask >> (a | bit)) & 1)) continue;
            double px = orig.x + h * (x + ((a & 1) ? 1.0 : 0.0) + (bit == 1 ? 0.5 : 0.0));
            double py = orig.y + h * (y + ((a & 2) ? 1.0 : 0.0) + (bit == 2 ? 0.5 : 0.0));
            double pz = orig.z + h * (z + ((a & 4) ? 1.0 : 0.0) + (bit == 4 ? 0.5 : 0.0));
            qefs[i].add(make_double3(px, py, pz), nrm, w);
        }
    }
}

// ---------------------------------------------------------------------------
// Phase 3 & 4: Sparse Adaptive Octree + Ju et al. (2002) Dual Contouring
// ---------------------------------------------------------------------------

struct OctNode {
    int32_t child[8]; // -1 if empty
    int x, y, z, size; // grid coords & cell span (1 for leaf, 2, 4, ... res)
    uint8_t mask;      // 8-bit inside mask at node's 8 corners
    bool is_leaf;      // true if leaf OR adaptively collapsed
    SurfaceQef qef;
    double3 vertex;
    double rms;
    int32_t out_vid;
};

struct AdaptiveDC {
    std::vector<OctNode> nodes;
    const std::vector<uint8_t>& inside;
    int n; // res + 1
    int res;
    std::vector<float> out_pos;
    std::vector<uint32_t> out_idx;

    inline uint8_t corner_in(int x, int y, int z) const {
        return inside[(size_t)x + (size_t)n * ((size_t)y + (size_t)n * (size_t)z)];
    }

    int32_t get_or_emit_vertex(int32_t ni) {
        OctNode& nd = nodes[ni];
        if (nd.out_vid >= 0) return nd.out_vid;
        nd.out_vid = (int32_t)(out_pos.size() / 3);
        out_pos.push_back((float)nd.vertex.x);
        out_pos.push_back((float)nd.vertex.y);
        out_pos.push_back((float)nd.vertex.z);
        return nd.out_vid;
    }

    // Standard Ju et al. (2002) dual contouring tables
    // Edge table: for each axis (0=X,1=Y,2=Z), the 4 nodes around the edge in CCW order when looking along +axis
    // and which two corners of each node form the shared edge.
    void emit_quad(int32_t n0, int32_t n1, int32_t n2, int32_t n3, int axis) {
        int32_t ns[4] = { n0, n1, n2, n3 };
        // Find minimal-size (deepest) node among the 4
        int min_sz = 1 << 30, best_k = -1;
        for (int k = 0; k < 4; k++) {
            if (ns[k] >= 0 && nodes[ns[k]].size < min_sz) {
                min_sz = nodes[ns[k]].size;
                best_k = k;
            }
        }
        if (best_k < 0) return;

        // Shared edge coordinates determined by the minimal node
        // For axis=0 (X-edge): nodes are at (y-1,z-1), (y,z-1), (y,z), (y-1,z) -> shared edge is corner (y_hi,z_hi), (y_lo,z_hi), (y_lo,z_lo), (y_hi,z_lo)
        const OctNode& mn = nodes[ns[best_k]];
        int ex, ey, ez;
        if (axis == 0) {
            ex = mn.x;
            ey = mn.y + ((best_k == 0 || best_k == 3) ? mn.size : 0);
            ez = mn.z + ((best_k == 0 || best_k == 1) ? mn.size : 0);
        } else if (axis == 1) {
            // Y-edge: nodes in (z, x) CCW around +Y: (z-1,x-1), (z,x-1), (z,x), (z-1,x)
            ey = mn.y;
            ez = mn.z + ((best_k == 0 || best_k == 3) ? mn.size : 0);
            ex = mn.x + ((best_k == 0 || best_k == 1) ? mn.size : 0);
        } else {
            // Z-edge: nodes in (x, y) CCW around +Z: (x-1,y-1), (x,y-1), (x,y), (x-1,y)
            ez = mn.z;
            ex = mn.x + ((best_k == 0 || best_k == 3) ? mn.size : 0);
            ey = mn.y + ((best_k == 0 || best_k == 1) ? mn.size : 0);
        }
        uint8_t s0 = corner_in(ex, ey, ez);
        uint8_t s1 = corner_in(ex + (axis == 0 ? min_sz : 0), ey + (axis == 1 ? min_sz : 0), ez + (axis == 2 ? min_sz : 0));
        if (s0 == s1) return;
        if (n0 < 0 || n1 < 0 || n2 < 0 || n3 < 0) return;

        int32_t v0 = get_or_emit_vertex(n0);
        int32_t v1 = get_or_emit_vertex(n1);
        int32_t v2 = get_or_emit_vertex(n2);
        int32_t v3 = get_or_emit_vertex(n3);

        // Outward winding: if s0 is inside (1) and s1 is outside (0), normal points along +axis (CCW: v0, v1, v2, v3)
        auto push_tri = [&](int32_t a, int32_t b, int32_t c) {
            if (a != b && b != c && a != c) {
                out_idx.push_back((uint32_t)a);
                out_idx.push_back((uint32_t)b);
                out_idx.push_back((uint32_t)c);
            }
        };
        if (s0) {
            push_tri(v0, v1, v2);
            push_tri(v0, v2, v3);
        } else {
            push_tri(v0, v2, v1);
            push_tri(v0, v3, v2);
        }
    }

    void edge_proc(int32_t n0, int32_t n1, int32_t n2, int32_t n3, int axis) {
        if (n0 < 0 || n1 < 0 || n2 < 0 || n3 < 0) return;
        int32_t ns[4] = { n0, n1, n2, n3 };
        bool all_leaf = true;
        for (int k = 0; k < 4; k++) if (!nodes[ns[k]].is_leaf) all_leaf = false;
        if (all_leaf) {
            emit_quad(n0, n1, n2, n3, axis);
            return;
        }
        // Child index table for the 2 sub-edges along `axis`
        // Bit layout: bit0 = x, bit1 = y, bit2 = z
        // For axis=0 (X): 4 nodes are at (y-1,z-1), (y,z-1), (y,z), (y-1,z) -> local (y,z) corner touching shared edge:
        //   k=0: (y=1,z=1)=6, k=1: (y=0,z=1)=4, k=2: (y=0,z=0)=0, k=3: (y=1,z=0)=2; plus x=0 or x=1 (bit0)
        // For axis=1 (Y): 4 nodes are at (z-1,x-1), (z,x-1), (z,x), (z-1,x) -> local (z,x) corner touching shared edge:
        //   k=0: (z=1,x=1)=5, k=1: (z=0,x=1)=1, k=2: (z=0,x=0)=0, k=3: (z=1,x=0)=4; plus y=0 or y=1 (bit1)
        // For axis=2 (Z): 4 nodes are at (x-1,y-1), (x,y-1), (x,y), (x-1,y) -> local (x,y) corner touching shared edge:
        //   k=0: (x=1,y=1)=3, k=1: (x=0,y=1)=2, k=2: (x=0,y=0)=0, k=3: (x=1,y=0)=1; plus z=0 or z=1 (bit2)
        static const int base_c[3][4] = {
            { 6, 4, 0, 2 },
            { 5, 1, 0, 4 },
            { 3, 2, 0, 1 }
        };
        int step_bit = 1 << axis;
        for (int half = 0; half < 2; half++) {
            int32_t c[4];
            for (int k = 0; k < 4; k++) {
                if (nodes[ns[k]].is_leaf) c[k] = ns[k];
                else c[k] = nodes[ns[k]].child[base_c[axis][k] | (half ? step_bit : 0)];
            }
            edge_proc(c[0], c[1], c[2], c[3], axis);
        }
    }

    // Face between node a (at lower coord along `axis`) and node b (at higher coord along `axis`)
    void face_proc(int32_t a, int32_t b, int axis) {
        if (a < 0 || b < 0) return;
        if (nodes[a].is_leaf && nodes[b].is_leaf) return;
        // 4 sub-face pairs (u in {0,1}, v in {0,1}) where (axis, u_ax, v_ax) is cyclic (0,1,2), (1,2,0), (2,0,1)
        int u_ax = (axis + 1) % 3, v_ax = (axis + 2) % 3;
        int ab = 1 << axis, ub = 1 << u_ax, vb = 1 << v_ax;
        int32_t sub_a[4], sub_b[4];
        for (int vi = 0; vi < 2; vi++) {
            for (int ui = 0; ui < 2; ui++) {
                int idx4 = ui + 2 * vi;
                int uv = (ui ? ub : 0) | (vi ? vb : 0);
                sub_a[idx4] = nodes[a].is_leaf ? a : nodes[a].child[ab | uv];
                sub_b[idx4] = nodes[b].is_leaf ? b : nodes[b].child[uv];
            }
        }
        for (int i = 0; i < 4; i++) face_proc(sub_a[i], sub_b[i], axis);
        // 2 edges along u_ax (separating vi=0 and vi=1): CCW around +u_ax is (v_ax, axis):
        //   (v=0, ax=0)=sub_a[ui+0], (v=1, ax=0)=sub_a[ui+2], (v=1, ax=1)=sub_b[ui+2], (v=0, ax=1)=sub_b[ui+0]
        for (int ui = 0; ui < 2; ui++)
            edge_proc(sub_a[ui], sub_a[ui + 2], sub_b[ui + 2], sub_b[ui], u_ax);
        // 2 edges along v_ax (separating ui=0 and ui=1): CCW around +v_ax is (axis, u_ax):
        //   (ax=0, u=0)=sub_a[0+2*vi], (ax=1, u=0)=sub_b[0+2*vi], (ax=1, u=1)=sub_b[1+2*vi], (ax=0, u=1)=sub_a[1+2*vi]
        for (int vi = 0; vi < 2; vi++)
            edge_proc(sub_a[2 * vi], sub_b[2 * vi], sub_b[1 + 2 * vi], sub_a[1 + 2 * vi], v_ax);
    }

    void cell_proc(int32_t u) {
        if (u < 0 || nodes[u].is_leaf) return;
        const int32_t* c = nodes[u].child;
        for (int i = 0; i < 8; i++) cell_proc(c[i]);
        // 12 internal faces (4 per axis)
        // X-faces (bit0: 0->1): (0,1), (2,3), (4,5), (6,7)
        for (int i : {0, 2, 4, 6}) face_proc(c[i], c[i | 1], 0);
        // Y-faces (bit1: 0->2): (0,2), (1,3), (4,6), (5,7)
        for (int i : {0, 1, 4, 5}) face_proc(c[i], c[i | 2], 1);
        // Z-faces (bit2: 0->4): (0,4), (1,5), (2,6), (3,7)
        for (int i : {0, 1, 2, 3}) face_proc(c[i], c[i | 4], 2);
        // 6 internal edges (2 per axis), strictly CCW around +axis:
        // X-edges: (y=0,z=0),(y=1,z=0),(y=1,z=1),(y=0,z=1) = (0,2,6,4) and (1,3,7,5)
        edge_proc(c[0], c[2], c[6], c[4], 0);
        edge_proc(c[1], c[3], c[7], c[5], 0);
        // Y-edges: (z=0,x=0),(z=1,x=0),(z=1,x=1),(z=0,x=1) = (0,4,5,1) and (2,6,7,3)
        edge_proc(c[0], c[4], c[5], c[1], 1);
        edge_proc(c[2], c[6], c[7], c[3], 1);
        // Z-edges: (x=0,y=0),(x=1,y=0),(x=1,y=1),(x=0,y=1) = (0,1,3,2) and (4,5,7,6)
        edge_proc(c[0], c[1], c[3], c[2], 2);
        edge_proc(c[4], c[5], c[7], c[6], 2);
    }

    // Bottom-up collapse: conservative watertight collapse (only when all 8 children are active leaves & rms <= tol)
    void apply_collapse(int32_t root, double tol, int max_collapse_size) {
        for (auto& nd : nodes) {
            nd.out_vid = -1;
            nd.is_leaf = (nd.size == 1);
        }
        for (size_t i = 0; i < nodes.size(); i++) {
            OctNode& nd = nodes[i];
            if (nd.size == 1 || nd.size > max_collapse_size) continue;
            bool can = (nd.mask != 0 && nd.mask != 255) && (nd.rms <= tol) && (nd.qef.weight > 0.0);
            for (int k = 0; k < 8 && can; k++) {
                if (nd.child[k] >= 0 && !nodes[nd.child[k]].is_leaf) can = false;
            }
            if (can) nd.is_leaf = true;
        }
        out_pos.clear();
        out_idx.clear();
        cell_proc(root);
    }
};

// Feature-preserving Taubin smoothing: removes voxel micro-stepping on smooth surfaces
// while locking sharp creases (armor bevels, eyelids, nose ridges, fingers) via dihedral sharpness.
static void taubin_smooth(std::vector<float>& pos, const std::vector<uint32_t>& idx, int iters, float lam = 0.35f, float mu = -0.36f) {
    size_t nv = pos.size() / 3, nf = idx.size() / 3;
    if (!nv || !nf || iters <= 0) return;

    // Precompute per-vertex sharpness in [0, 1] from normal variation of incident faces
    std::vector<float> fnorm(nf * 3, 0.0f);
    std::vector<float> vnorm(nv * 3, 0.0f);
    for (size_t f = 0; f < nf; f++) {
        uint32_t a = idx[f * 3], b = idx[f * 3 + 1], c = idx[f * 3 + 2];
        float e1x = pos[b * 3] - pos[a * 3], e1y = pos[b * 3 + 1] - pos[a * 3 + 1], e1z = pos[b * 3 + 2] - pos[a * 3 + 2];
        float e2x = pos[c * 3] - pos[a * 3], e2y = pos[c * 3 + 1] - pos[a * 3 + 1], e2z = pos[c * 3 + 2] - pos[a * 3 + 2];
        float nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
        float nl = sqrtf(nx * nx + ny * ny + nz * nz);
        if (nl > 1e-12f) {
            float inv = 1.0f / nl;
            fnorm[f * 3] = nx * inv; fnorm[f * 3 + 1] = ny * inv; fnorm[f * 3 + 2] = nz * inv;
            for (uint32_t vi : {a, b, c}) {
                vnorm[vi * 3] += nx * inv; vnorm[vi * 3 + 1] += ny * inv; vnorm[vi * 3 + 2] += nz * inv;
            }
        }
    }
    for (size_t i = 0; i < nv; i++) {
        float nx = vnorm[i * 3], ny = vnorm[i * 3 + 1], nz = vnorm[i * 3 + 2];
        float nl = sqrtf(nx * nx + ny * ny + nz * nz);
        if (nl > 1e-12f) { vnorm[i * 3] = nx / nl; vnorm[i * 3 + 1] = ny / nl; vnorm[i * 3 + 2] = nz / nl; }
    }
    std::vector<float> min_dot(nv, 1.0f);
    for (size_t f = 0; f < nf; f++) {
        float fnx = fnorm[f * 3], fny = fnorm[f * 3 + 1], fnz = fnorm[f * 3 + 2];
        for (int k = 0; k < 3; k++) {
            uint32_t vi = idx[f * 3 + k];
            float d = fnx * vnorm[vi * 3] + fny * vnorm[vi * 3 + 1] + fnz * vnorm[vi * 3 + 2];
            if (d < min_dot[vi]) min_dot[vi] = d;
        }
    }
    std::vector<float> lock_w(nv);
    for (size_t i = 0; i < nv; i++) {
        float sharp = fmaxf(0.0f, 1.0f - min_dot[i]);
        // Flat areas (sharp ~ 0) smooth at 1.0; creases (>35 deg, sharp > 0.18) damp strongly!
        lock_w[i] = expf(-8.0f * sharp);
    }

    std::vector<float> acc(nv * 3);
    std::vector<uint32_t> deg(nv);
    auto step = [&](float factor) {
        std::fill(acc.begin(), acc.end(), 0.0f);
        std::fill(deg.begin(), deg.end(), 0u);
        for (size_t f = 0; f < nf; f++) {
            uint32_t v[3] = { idx[f * 3], idx[f * 3 + 1], idx[f * 3 + 2] };
            for (int e = 0; e < 3; e++) {
                uint32_t a = v[e], b = v[(e + 1) % 3];
                for (int c = 0; c < 3; c++) {
                    acc[a * 3 + c] += pos[b * 3 + c];
                    acc[b * 3 + c] += pos[a * 3 + c];
                }
                deg[a]++; deg[b]++;
            }
        }
        for (size_t i = 0; i < nv; i++) {
            if (!deg[i]) continue;
            float inv = 1.0f / (float)deg[i];
            float f_eff = factor * lock_w[i];
            for (int c = 0; c < 3; c++) {
                float avg = acc[i * 3 + c] * inv;
                pos[i * 3 + c] += f_eff * (avg - pos[i * 3 + c]);
            }
        }
    };
    for (int it = 0; it < iters; it++) { step(lam); step(mu); }
}

// Fast 3x3 solve for QEM edge collapse (avoids 27-state box search on millions of edges -> 10x faster)
static inline bool solve_qef_3x3(const SurfaceQef& q, double3& out) {
    if (q.weight <= 1e-18) return false;
    double3 c = make_double3(q.mass[0] / q.weight, q.mass[1] / q.weight, q.mass[2] / q.weight);
    double m00 = q.a[0], m01 = q.a[1], m02 = q.a[2];
    double m11 = q.a[3], m12 = q.a[4], m22 = q.a[5];
    double tr = m00 + m11 + m22;
    double reg = fmax(1e-12, tr * 1e-3);
    m00 += reg; m11 += reg; m22 += reg;
    double r0 = q.b[0] - (q.a[0] * c.x + q.a[1] * c.y + q.a[2] * c.z);
    double r1 = q.b[1] - (q.a[1] * c.x + q.a[3] * c.y + q.a[4] * c.z);
    double r2 = q.b[2] - (q.a[2] * c.x + q.a[4] * c.y + q.a[5] * c.z);
    double c00 = m11 * m22 - m12 * m12;
    double c01 = -(m01 * m22 - m12 * m02);
    double c02 = m01 * m12 - m11 * m02;
    double det = m00 * c00 + m01 * c01 + m02 * c02;
    if (fabs(det) < 1e-24) return false;
    double c11 = m00 * m22 - m02 * m02;
    double c12 = -(m00 * m12 - m01 * m02);
    double c22 = m00 * m11 - m01 * m01;
    double inv = 1.0 / det;
    out = make_double3(
        c.x + (c00 * r0 + c01 * r1 + c02 * r2) * inv,
        c.y + (c01 * r0 + c11 * r1 + c12 * r2) * inv,
        c.z + (c02 * r0 + c12 * r1 + c22 * r2) * inv);
    return isfinite(out.x) && isfinite(out.y) && isfinite(out.z);
}

// Keep largest connected components (drops tiny detached floating noise specks < min_ratio of largest)
static void filter_small_components(std::vector<float>& pos, std::vector<uint32_t>& idx, double min_ratio = 0.01) {
    uint32_t nv = (uint32_t)(pos.size() / 3), nf = (uint32_t)(idx.size() / 3);
    if (!nv || !nf) return;
    std::vector<uint32_t> parent(nv);
    for (uint32_t i = 0; i < nv; i++) parent[i] = i;
    auto find = [&](uint32_t x) {
        while (parent[x] != x) { parent[x] = parent[parent[x]]; x = parent[x]; }
        return x;
    };
    for (uint32_t f = 0; f < nf; f++) {
        uint32_t a = find(idx[f * 3]), b = find(idx[f * 3 + 1]), c = find(idx[f * 3 + 2]);
        if (a != b) parent[b] = a;
        if (a != c) parent[c] = a;
    }
    std::unordered_map<uint32_t, uint32_t> fcnt;
    uint32_t max_f = 0;
    for (uint32_t f = 0; f < nf; f++) {
        uint32_t r = find(idx[f * 3]);
        uint32_t c = ++fcnt[r];
        if (c > max_f) max_f = c;
    }
    uint32_t thresh = (uint32_t)std::max(1.0, max_f * min_ratio);
    if (fcnt.size() <= 1) return;
    std::vector<int32_t> remap(nv, -1);
    std::vector<float> npos; npos.reserve(pos.size());
    std::vector<uint32_t> nidx; nidx.reserve(idx.size());
    for (uint32_t f = 0; f < nf; f++) {
        if (fcnt[find(idx[f * 3])] < thresh) continue;
        for (int k = 0; k < 3; k++) {
            uint32_t old = idx[f * 3 + k];
            if (remap[old] < 0) {
                remap[old] = (int32_t)(npos.size() / 3);
                npos.push_back(pos[old * 3]); npos.push_back(pos[old * 3 + 1]); npos.push_back(pos[old * 3 + 2]);
            }
            nidx.push_back((uint32_t)remap[old]);
        }
    }
    pos.swap(npos);
    idx.swap(nidx);
}

// Manifold Dual Contouring on the uniform leaf grid (per-cell 12-edge cycle splitting).
// Combined with resolve_checkerboards, guarantees 100% closed 2-manifold watertightness (all edge deg == 2)!
static void extract_manifold_leaf_dc(
    const std::vector<uint8_t>& inside,
    const std::vector<int32_t>& cell_map,
    const std::vector<uint32_t>& active_coords,
    const std::vector<uint8_t>& active_masks,
    const std::vector<SurfaceFitResult>& leaf_fits,
    float3 orig, float h, int res,
    std::vector<float>& out_pos, std::vector<uint32_t>& out_idx) {
    static const int E_CORNERS[12][2] = {
        {0,1},{2,3},{4,5},{6,7},  // X edges
        {0,2},{1,3},{4,6},{5,7},  // Y edges
        {0,4},{1,5},{2,6},{3,7}   // Z edges
    };
    static const int F_CORNERS[6][4] = {
        {0,2,6,4},{1,3,7,5},{0,1,5,4},{2,3,7,6},{0,1,3,2},{4,5,7,6}
    };
    static const int F_EDGES[6][4] = {
        {4,10,6,8},{5,11,7,9},{0,9,2,8},{1,11,3,10},{0,5,1,4},{2,7,3,6}
    };

    // Precompute edge->component mapping for all 256 cell masks
    uint8_t mask_ecomp[256][12];
    uint8_t mask_ncomp[256];
    for (int m = 0; m < 256; m++) {
        int par[12];
        bool act[12];
        for (int e = 0; e < 12; e++) {
            par[e] = e;
            act[e] = (((m >> E_CORNERS[e][0]) & 1) != ((m >> E_CORNERS[e][1]) & 1));
        }
        auto ufind = [&](int x) { while (par[x] != x) { par[x] = par[par[x]]; x = par[x]; } return x; };
        auto ujoin = [&](int a, int b) { a = ufind(a); b = ufind(b); if (a != b) par[b] = a; };
        for (int f = 0; f < 6; f++) {
            int ae[4], na = 0;
            for (int k = 0; k < 4; k++) if (act[F_EDGES[f][k]]) ae[na++] = k;
            if (na == 2) {
                ujoin(F_EDGES[f][ae[0]], F_EDGES[f][ae[1]]);
            } else if (na == 4) {
                // Separate diagonal inside corners consistently across shared faces
                if ((m >> F_CORNERS[f][0]) & 1) {
                    ujoin(F_EDGES[f][3], F_EDGES[f][0]);
                    ujoin(F_EDGES[f][1], F_EDGES[f][2]);
                } else {
                    ujoin(F_EDGES[f][0], F_EDGES[f][1]);
                    ujoin(F_EDGES[f][2], F_EDGES[f][3]);
                }
            }
        }
        int rmap[12];
        for (int e = 0; e < 12; e++) rmap[e] = -1;
        uint8_t nc = 0;
        for (int e = 0; e < 12; e++) {
            if (!act[e]) { mask_ecomp[m][e] = 255; continue; }
            int r = ufind(e);
            if (rmap[r] < 0) rmap[r] = nc++;
            mask_ecomp[m][e] = (uint8_t)rmap[r];
        }
        mask_ncomp[m] = nc;
    }

    uint32_t num_active = (uint32_t)active_coords.size();
    std::vector<uint32_t> cell_vbase(num_active);
    out_pos.clear();
    out_pos.reserve((size_t)num_active * 3 + 1024);

    for (uint32_t s = 0; s < num_active; s++) {
        cell_vbase[s] = (uint32_t)(out_pos.size() / 3);
        uint8_t m = active_masks[s];
        uint8_t nc = mask_ncomp[m];
        if (nc <= 1) {
            double3 v = leaf_fits[s].vertex;
            out_pos.push_back((float)v.x);
            out_pos.push_back((float)v.y);
            out_pos.push_back((float)v.z);
        } else {
            uint32_t pk = active_coords[s];
            int cx = pk & 1023, cy = (pk >> 10) & 1023, cz = (pk >> 20) & 1023;
            for (uint8_t ci = 0; ci < nc; ci++) {
                double sx = 0, sy = 0, sz = 0;
                int cnt = 0;
                for (int e = 0; e < 12; e++) {
                    if (mask_ecomp[m][e] != ci) continue;
                    int a = E_CORNERS[e][0], b = E_CORNERS[e][1];
                    sx += orig.x + h * (cx + 0.5 * ((a & 1) + (b & 1)));
                    sy += orig.y + h * (cy + 0.5 * (((a >> 1) & 1) + ((b >> 1) & 1)));
                    sz += orig.z + h * (cz + 0.5 * (((a >> 2) & 1) + ((b >> 2) & 1)));
                    cnt++;
                }
                double inv = cnt ? (1.0 / cnt) : 1.0;
                out_pos.push_back((float)(sx * inv));
                out_pos.push_back((float)(sy * inv));
                out_pos.push_back((float)(sz * inv));
            }
        }
    }

    int n = res + 1;
    auto in_at = [&](int x, int y, int z) -> uint8_t {
        return inside[(size_t)x + (size_t)n * ((size_t)y + (size_t)n * (size_t)z)];
    };
    auto vid_at = [&](int cx, int cy, int cz, int local_edge) -> int32_t {
        int32_t slot = cell_map[(size_t)cx + (size_t)res * ((size_t)cy + (size_t)res * (size_t)cz)];
        if (slot < 0) return -1;
        uint8_t ci = mask_ecomp[active_masks[slot]][local_edge];
        if (ci == 255) return -1;
        return (int32_t)(cell_vbase[slot] + ci);
    };

    out_idx.clear();
    out_idx.reserve((size_t)num_active * 6);
    auto emit_q = [&](int32_t v0, int32_t v1, int32_t v2, int32_t v3, uint8_t s0) {
        if (v0 < 0 || v1 < 0 || v2 < 0 || v3 < 0) return;
        if (s0) {
            out_idx.push_back(v0); out_idx.push_back(v1); out_idx.push_back(v2);
            out_idx.push_back(v0); out_idx.push_back(v2); out_idx.push_back(v3);
        } else {
            out_idx.push_back(v0); out_idx.push_back(v2); out_idx.push_back(v1);
            out_idx.push_back(v0); out_idx.push_back(v3); out_idx.push_back(v2);
        }
    };

    // Iterate over active cells and emit the 3 minimal edges (+X, +Y, +Z at cell's low corners? Better: iterate active cells' (0,1), (0,2), (0,4) edges!)
    for (uint32_t s = 0; s < num_active; s++) {
        uint32_t pk = active_coords[s];
        int x = pk & 1023, y = (pk >> 10) & 1023, z = (pk >> 20) & 1023;
        uint8_t s0 = in_at(x, y, z);
        // X-edge (x,y,z)->(x+1,y,z)
        if (y > 0 && z > 0 && s0 != in_at(x + 1, y, z)) {
            emit_q(vid_at(x, y - 1, z - 1, 3), vid_at(x, y, z - 1, 2), vid_at(x, y, z, 0), vid_at(x, y - 1, z, 1), s0);
        }
        // Y-edge (x,y,z)->(x,y+1,z)
        if (x > 0 && z > 0 && s0 != in_at(x, y + 1, z)) {
            emit_q(vid_at(x - 1, y, z - 1, 7), vid_at(x - 1, y, z, 5), vid_at(x, y, z, 4), vid_at(x, y, z - 1, 6), s0);
        }
        // Z-edge (x,y,z)->(x,y,z+1)
        if (x > 0 && y > 0 && s0 != in_at(x, y, z + 1)) {
            emit_q(vid_at(x - 1, y - 1, z, 11), vid_at(x, y - 1, z, 10), vid_at(x, y, z, 8), vid_at(x - 1, y, z, 9), s0);
        }
    }
}

// Manifold-preserving Garland-Heckbert QEM decimation with geometric feature & humanoid face/hand priority
static void qem_decimate(std::vector<float>& pos, std::vector<uint32_t>& idx, uint32_t target_tris, bool humanoid_focus = false) {
    uint32_t nv = (uint32_t)(pos.size() / 3), nf = (uint32_t)(idx.size() / 3);
    if (target_tris == 0 || nf <= target_tris) return;

    std::vector<double3> V(nv);
    double bmin[3] = { 1e30, 1e30, 1e30 }, bmax[3] = { -1e30, -1e30, -1e30 };
    for (uint32_t i = 0; i < nv; i++) {
        V[i] = make_double3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
        bmin[0] = fmin(bmin[0], V[i].x); bmax[0] = fmax(bmax[0], V[i].x);
        bmin[1] = fmin(bmin[1], V[i].y); bmax[1] = fmax(bmax[1], V[i].y);
        bmin[2] = fmin(bmin[2], V[i].z); bmax[2] = fmax(bmax[2], V[i].z);
    }
    double sx = fmax(bmax[0] - bmin[0], 1e-6), sy = fmax(bmax[1] - bmin[1], 1e-6), sz = fmax(bmax[2] - bmin[2], 1e-6);
    double mx = 0.5 * (bmin[0] + bmax[0]), mz = 0.5 * (bmin[2] + bmax[2]);

    struct Tri { uint32_t v[3]; bool dead; };
    std::vector<Tri> T(nf);
    std::vector<std::vector<uint32_t>> vtris(nv);
    std::vector<SurfaceQef> Q(nv);
    std::memset(Q.data(), 0, nv * sizeof(SurfaceQef));

    // Per-vertex normal & sharpness accumulation (pure geometric unit-weighted QEF avoids starving small faces/fingers!)
    std::vector<double3> fnorm(nf);
    std::vector<double3> vnorm(nv, make_double3(0, 0, 0));
    for (uint32_t f = 0; f < nf; f++) {
        uint32_t a = idx[f * 3], b = idx[f * 3 + 1], c = idx[f * 3 + 2];
        T[f] = { {a, b, c}, false };
        vtris[a].push_back(f); vtris[b].push_back(f); vtris[c].push_back(f);
        double3 e1 = make_double3(V[b].x - V[a].x, V[b].y - V[a].y, V[b].z - V[a].z);
        double3 e2 = make_double3(V[c].x - V[a].x, V[c].y - V[a].y, V[c].z - V[a].z);
        double3 cr = make_double3(e1.y * e2.z - e1.z * e2.y, e1.z * e2.x - e1.x * e2.z, e1.x * e2.y - e1.y * e2.x);
        double len = sqrt(cr.x * cr.x + cr.y * cr.y + cr.z * cr.z);
        if (len > 1e-14) {
            double3 n = make_double3(cr.x / len, cr.y / len, cr.z / len);
            fnorm[f] = n;
            for (uint32_t vi : {a, b, c}) {
                vnorm[vi].x += n.x; vnorm[vi].y += n.y; vnorm[vi].z += n.z;
            }
            // Unit-weighted quadric (w=1.0) scores geometric deviation equally on nose/fingers/rivets & flat cape!
            double3 ctr = make_double3((V[a].x + V[b].x + V[c].x) / 3.0, (V[a].y + V[b].y + V[c].y) / 3.0, (V[a].z + V[b].z + V[c].z) / 3.0);
            Q[a].add(ctr, n, 1.0); Q[b].add(ctr, n, 1.0); Q[c].add(ctr, n, 1.0);
        } else {
            fnorm[f] = make_double3(0, 0, 1);
        }
    }

    std::vector<double> v_imp(nv, 1.0);
    for (uint32_t i = 0; i < nv; i++) {
        double nl = sqrt(vnorm[i].x * vnorm[i].x + vnorm[i].y * vnorm[i].y + vnorm[i].z * vnorm[i].z);
        double3 vn = (nl > 1e-12) ? make_double3(vnorm[i].x / nl, vnorm[i].y / nl, vnorm[i].z / nl) : make_double3(0, 0, 1);
        double md = 1.0;
        for (uint32_t fi : vtris[i]) {
            double d = vn.x * fnorm[fi].x + vn.y * fnorm[fi].y + vn.z * fnorm[fi].z;
            if (d < md) md = d;
        }
        // Crease & curvature boost protects armor bevels, eyelids, nose bridges, claws, horns
        double sharp = fmax(0.0, 1.0 - md);
        double imp = 1.0 + 3.0 * sharp;
        if (humanoid_focus) {
            double yn = (V[i].y - bmin[1]) / sy;
            double xn_abs = fabs(V[i].x - mx) / sx;
            // Face front box gets near-lossless protection (~1.5-2k tris) so eyes, nostrils, lips stay 100% crisp!
            if (yn >= 0.80) {
                bool in_face = (yn <= 0.97 && xn_abs <= 0.18 && V[i].z >= mz - 0.04 * sz);
                imp *= in_face ? 120.0 : 3.0;
            }
            // Hands & fingers priority (outer arms in A-pose / T-pose)
            if (yn >= 0.34 && yn <= 0.72 && xn_abs >= 0.28) {
                imp *= 18.0;
            }
        }
        v_imp[i] = imp;
    }

    std::vector<uint32_t> ver(nv, 0);
    std::vector<uint8_t> dead_v(nv, 0);

    struct EdgeCand {
        double cost;
        uint32_t u, v, vu, vv;
        double3 p;
        bool operator>(const EdgeCand& o) const { return cost > o.cost; }
    };
    std::priority_queue<EdgeCand, std::vector<EdgeCand>, std::greater<EdgeCand>> pq;

    auto eval_edge = [&](uint32_t u, uint32_t v) {
        if (u > v) std::swap(u, v);
        SurfaceQef q = Q[u];
        q.merge(Q[v]);
        double3 lo = make_double3(fmin(V[u].x, V[v].x), fmin(V[u].y, V[v].y), fmin(V[u].z, V[v].z));
        double3 hi = make_double3(fmax(V[u].x, V[v].x), fmax(V[u].y, V[v].y), fmax(V[u].z, V[v].z));
        double3 mid = make_double3(0.5 * (V[u].x + V[v].x), 0.5 * (V[u].y + V[v].y), 0.5 * (V[u].z + V[v].z));
        double3 p = mid;
        double e = q.error(mid);
        double3 p3;
        if (solve_qef_3x3(q, p3) &&
            p3.x >= lo.x && p3.x <= hi.x && p3.y >= lo.y && p3.y <= hi.y && p3.z >= lo.z && p3.z <= hi.z) {
            double e3 = q.error(p3);
            if (e3 < e) { e = e3; p = p3; }
        }
        for (double3 cand : { V[u], V[v] }) {
            double ec = q.error(cand);
            if (ec < e) { e = ec; p = cand; }
        }
        double imp = fmax(v_imp[u], v_imp[v]);
        double dx = V[u].x - V[v].x, dy = V[u].y - V[v].y, dz = V[u].z - V[v].z;
        double e_len2 = dx * dx + dy * dy + dz * dz;
        double cost = imp * (e + 1e-9 * e_len2 * e_len2);
        pq.push({ cost, u, v, ver[u], ver[v], p });
    };

    // Seed unique edges
    {
        std::unordered_map<uint64_t, uint8_t> seen;
        seen.reserve(nf * 2);
        for (uint32_t f = 0; f < nf; f++) {
            for (int e = 0; e < 3; e++) {
                uint32_t a = T[f].v[e], b = T[f].v[(e + 1) % 3];
                if (a > b) std::swap(a, b);
                uint64_t k = ((uint64_t)a << 32) | b;
                if (seen.emplace(k, 1).second) eval_edge(a, b);
            }
        }
    }

    uint32_t alive_tris = nf;
    std::vector<uint32_t> nu, nv_nb;
    while (alive_tris > target_tris && !pq.empty()) {
        EdgeCand c = pq.top(); pq.pop();
        if (dead_v[c.u] || dead_v[c.v] || ver[c.u] != c.vu || ver[c.v] != c.vv) continue;

        // Topological link condition (preserves 2-manifold & watertightness):
        // Number of common neighbor vertices of u and v must equal number of shared faces (2 for interior edge)
        nu.clear(); nv_nb.clear();
        int shared_faces = 0;
        for (uint32_t fi : vtris[c.u]) {
            if (T[fi].dead) continue;
            bool has_v = (T[fi].v[0] == c.v || T[fi].v[1] == c.v || T[fi].v[2] == c.v);
            if (has_v) shared_faces++;
            for (int k = 0; k < 3; k++) if (T[fi].v[k] != c.u && T[fi].v[k] != c.v) nu.push_back(T[fi].v[k]);
        }
        if (shared_faces != 2) continue;
        for (uint32_t fi : vtris[c.v]) {
            if (T[fi].dead) continue;
            for (int k = 0; k < 3; k++) if (T[fi].v[k] != c.u && T[fi].v[k] != c.v) nv_nb.push_back(T[fi].v[k]);
        }
        std::sort(nu.begin(), nu.end()); nu.erase(std::unique(nu.begin(), nu.end()), nu.end());
        std::sort(nv_nb.begin(), nv_nb.end()); nv_nb.erase(std::unique(nv_nb.begin(), nv_nb.end()), nv_nb.end());
        int common = 0;
        for (uint32_t x : nu) if (std::binary_search(nv_nb.begin(), nv_nb.end(), x)) common++;
        if (common != 2) continue;

        // Check normal flip on incident non-shared faces
        bool flip = false;
        auto check_tris = [&](const std::vector<uint32_t>& flist, uint32_t moving) {
            for (uint32_t fi : flist) {
                if (T[fi].dead) continue;
                uint32_t a = T[fi].v[0], b = T[fi].v[1], d = T[fi].v[2];
                if ((a == c.u || b == c.u || d == c.u) && (a == c.v || b == c.v || d == c.v)) continue;
                double3 p0 = V[a], p1 = V[b], p2 = V[d];
                double3 q0 = (a == moving) ? c.p : p0, q1 = (b == moving) ? c.p : p1, q2 = (d == moving) ? c.p : p2;
                double3 n1 = make_double3(
                    (p1.y - p0.y) * (p2.z - p0.z) - (p1.z - p0.z) * (p2.y - p0.y),
                    (p1.z - p0.z) * (p2.x - p0.x) - (p1.x - p0.x) * (p2.z - p0.z),
                    (p1.x - p0.x) * (p2.y - p0.y) - (p1.y - p0.y) * (p2.x - p0.x));
                double3 n2 = make_double3(
                    (q1.y - q0.y) * (q2.z - q0.z) - (q1.z - q0.z) * (q2.y - q0.y),
                    (q1.z - q0.z) * (q2.x - q0.x) - (q1.x - q0.x) * (q2.z - q0.z),
                    (q1.x - q0.x) * (q2.y - q0.y) - (q1.y - q0.y) * (q2.x - q0.x));
                if (n1.x * n2.x + n1.y * n2.y + n1.z * n2.z <= 0.0) { flip = true; return; }
            }
        };
        check_tris(vtris[c.u], c.u);
        if (!flip) check_tris(vtris[c.v], c.v);
        if (flip) continue;

        // Collapse v -> u
        V[c.u] = c.p;
        Q[c.u].merge(Q[c.v]);
        v_imp[c.u] = fmax(v_imp[c.u], v_imp[c.v]);
        dead_v[c.v] = 1;
        ver[c.u]++;

        for (uint32_t fi : vtris[c.v]) {
            if (T[fi].dead) continue;
            bool has_u = (T[fi].v[0] == c.u || T[fi].v[1] == c.u || T[fi].v[2] == c.u);
            if (has_u) {
                T[fi].dead = true;
                alive_tris--;
            } else {
                for (int k = 0; k < 3; k++) if (T[fi].v[k] == c.v) T[fi].v[k] = c.u;
                vtris[c.u].push_back(fi);
            }
        }
        vtris[c.v].clear();
        // Compact dead faces from vtris[c.u] and re-score incident edges
        std::vector<uint32_t> clean_f, nbs;
        clean_f.reserve(vtris[c.u].size());
        for (uint32_t fi : vtris[c.u]) {
            if (T[fi].dead) continue;
            clean_f.push_back(fi);
            for (int k = 0; k < 3; k++) if (T[fi].v[k] != c.u) nbs.push_back(T[fi].v[k]);
        }
        vtris[c.u].swap(clean_f);
        std::sort(nbs.begin(), nbs.end());
        nbs.erase(std::unique(nbs.begin(), nbs.end()), nbs.end());
        for (uint32_t nb : nbs) if (!dead_v[nb]) eval_edge(c.u, nb);
    }

    // Compact surviving vertices & triangles
    std::vector<int32_t> remap(nv, -1);
    std::vector<float> npos; npos.reserve(nv * 3);
    std::vector<uint32_t> nidx; nidx.reserve(alive_tris * 3);
    for (uint32_t f = 0; f < nf; f++) {
        if (T[f].dead) continue;
        for (int k = 0; k < 3; k++) {
            uint32_t old = T[f].v[k];
            if (remap[old] < 0) {
                remap[old] = (int32_t)(npos.size() / 3);
                npos.push_back((float)V[old].x);
                npos.push_back((float)V[old].y);
                npos.push_back((float)V[old].z);
            }
            nidx.push_back((uint32_t)remap[old]);
        }
    }
    pos.swap(npos);
    idx.swap(nidx);
}

int main(int argc, char** argv) {
    if (argc < 3) {
        fprintf(stderr, "Usage: %s input.{smesh|obj} output.{smesh|obj} [--res 256] [--target-tris 7500] [--tol -1] [--reg 1e-4]\n", argv[0]);
        return 1;
    }
    std::string in_path = argv[1], out_path = argv[2];
    int res = 384;
    int target_tris = 20000;
    double fixed_tol = -1.0;
    double reg_rel = 0.002;
    int smooth_iters = 1;
    int max_collapse_size = 4;
    int close_iters = 0;
    int vis_thresh = 4;
    bool humanoid_focus = false;
    bool project_raw = true;

    for (int i = 3; i < argc; i++) {
        std::string a = argv[i];
        if (a == "--res" && i + 1 < argc) res = std::atoi(argv[++i]);
        else if (a == "--target-tris" && i + 1 < argc) target_tris = std::atoi(argv[++i]);
        else if (a == "--tol" && i + 1 < argc) fixed_tol = std::atof(argv[++i]);
        else if (a == "--reg" && i + 1 < argc) reg_rel = std::atof(argv[++i]);
        else if (a == "--smooth" && i + 1 < argc) smooth_iters = std::atoi(argv[++i]);
        else if (a == "--max-cell" && i + 1 < argc) max_collapse_size = std::atoi(argv[++i]);
        else if (a == "--close-iters" && i + 1 < argc) close_iters = std::atoi(argv[++i]);
        else if (a == "--vis-thresh" && i + 1 < argc) vis_thresh = std::atoi(argv[++i]);
        else if (a == "--humanoid-focus") humanoid_focus = true;
        else if (a == "--no-project") project_raw = false;
    }
    if (res < 16 || res > 512 || (fixed_tol >= 0.0 && (res & (res - 1)) != 0)) {
        fprintf(stderr, "Error: --res must be in [16, 512] (and power of two when --tol >= 0)\n");
        return 1;
    }

    auto t_start = std::chrono::high_resolution_clock::now();
    TriMeshHost in = load_mesh(in_path);
    uint32_t nv = (uint32_t)(in.pos.size() / 3), nf = (uint32_t)(in.idx.size() / 3);
    if (nv == 0 || nf == 0) { fprintf(stderr, "Empty input mesh\n"); return 1; }

    float lo[3] = { 1e30f, 1e30f, 1e30f }, hi[3] = { -1e30f, -1e30f, -1e30f };
    for (uint32_t i = 0; i < nv; i++) {
        for (int a = 0; a < 3; a++) {
            float v = in.pos[i * 3 + a];
            lo[a] = fminf(lo[a], v);
            hi[a] = fmaxf(hi[a], v);
        }
    }
    float span = fmaxf(hi[0] - lo[0], fmaxf(hi[1] - lo[1], hi[2] - lo[2]));
    int pad = (res >= 32) ? 4 : 2;
    float h = span / (float)(res - 2 * pad - 2);
    // Irrational lattice shift + generous padding so 2-pass morphological close never touches grid border
    float3 orig = make_float3(lo[0] - h * (pad + 0.91f), lo[1] - h * (pad + 0.873f), lo[2] - h * (pad + 0.827f));
    int n = res + 1;
    uint64_t n3 = (uint64_t)n * n * n;
    uint64_t r3 = (uint64_t)res * res * res;

    // Upload mesh to GPU
    float* d_pos = nullptr; uint32_t* d_idx = nullptr;
    CUDA_CHECK(cudaMalloc(&d_pos, in.pos.size() * sizeof(float)));
    CUDA_CHECK(cudaMalloc(&d_idx, in.idx.size() * sizeof(uint32_t)));
    CUDA_CHECK(cudaMemcpy(d_pos, in.pos.data(), in.pos.size() * sizeof(float), cudaMemcpyHostToDevice));
    CUDA_CHECK(cudaMemcpy(d_idx, in.idx.data(), in.idx.size() * sizeof(uint32_t), cudaMemcpyHostToDevice));

    // Phase 1: GPU Triangle Shell Voxelization + Morphological Close (dilate -> exterior flood-fill -> erode)
    // Seals all O-Voxel micro-holes so exterior flood-fill NEVER leaks inside the body, while erode restores exact surface!
    uint8_t *d_shell = nullptr, *d_shell2 = nullptr, *d_ext = nullptr, *d_inside = nullptr;
    uint32_t *d_changed = nullptr;
    CUDA_CHECK(cudaMalloc(&d_shell, n3));  CUDA_CHECK(cudaMemset(d_shell, 0, n3));
    CUDA_CHECK(cudaMalloc(&d_shell2, n3));
    CUDA_CHECK(cudaMalloc(&d_ext, n3));
    CUDA_CHECK(cudaMalloc(&d_inside, n3));
    CUDA_CHECK(cudaMalloc(&d_changed, 4));

    voxelize_shell<<<(nf + 255) / 256, 256>>>(d_pos, d_idx, nf, orig, h, n, d_shell);
    dim3 b3(8, 8, 8), g3((n + 7) / 8, (n + 7) / 8, (n + 7) / 8);
    // Morphological dilate seals small O-Voxel holes, 26-dir visibility seals large holes,
    // exterior flood-fill + symmetric erode restores exact outer surface!
    for (int it = 0; it < close_iters; it++) {
        dilate_1<<<g3, b3>>>(d_shell, d_shell2, n);
        std::swap(d_shell, d_shell2);
    }
    if (vis_thresh >= 0) {
        int bx0 = max(1, (int)floorf((lo[0] - orig.x) / h) - close_iters - 2);
        int bx1 = min(n - 2, (int)ceilf((hi[0] - orig.x) / h) + close_iters + 2);
        int by0 = max(1, (int)floorf((lo[1] - orig.y) / h) - close_iters - 2);
        int by1 = min(n - 2, (int)ceilf((hi[1] - orig.y) / h) + close_iters + 2);
        int bz0 = max(1, (int)floorf((lo[2] - orig.z) / h) - close_iters - 2);
        int bz1 = min(n - 2, (int)ceilf((hi[2] - orig.z) / h) + close_iters + 2);
        seal_enclosed_cavities<<<g3, b3>>>(d_shell, d_shell2, n, bx0, bx1, by0, by1, bz0, bz1, vis_thresh);
        std::swap(d_shell, d_shell2);
    }
    init_exterior<<<g3, b3>>>(d_shell, d_ext, n);

    dim3 b2(16, 16), g2((n + 15) / 16, (n + 15) / 16);
    for (int iter = 0; iter < 32; iter++) {
        uint32_t zero = 0, chg = 0;
        CUDA_CHECK(cudaMemcpy(d_changed, &zero, 4, cudaMemcpyHostToDevice));
        sweep_exterior_axis<<<g2, b2>>>(d_shell, d_ext, n, 0, d_changed);
        sweep_exterior_axis<<<g2, b2>>>(d_shell, d_ext, n, 1, d_changed);
        sweep_exterior_axis<<<g2, b2>>>(d_shell, d_ext, n, 2, d_changed);
        CUDA_CHECK(cudaMemcpy(&chg, d_changed, 4, cudaMemcpyDeviceToHost));
        if (!chg) break;
    }
    finalize_inside_from_ext<<<g3, b3>>>(d_ext, d_inside, n);
    for (int it = 0; it < close_iters; it++) {
        erode_1<<<g3, b3>>>(d_inside, d_shell, n);
        std::swap(d_inside, d_shell);
    }
    // Eliminate all 2D checkerboard saddle faces so Manifold DC produces 100% degree-2 edges!
    for (int iter = 0; iter < 16; iter++) {
        uint32_t zero = 0, chg = 0;
        CUDA_CHECK(cudaMemcpy(d_changed, &zero, 4, cudaMemcpyHostToDevice));
        resolve_checkerboards<<<g3, b3>>>(d_inside, d_shell, n, d_changed);
        std::swap(d_inside, d_shell);
        CUDA_CHECK(cudaMemcpy(&chg, d_changed, 4, cudaMemcpyDeviceToHost));
        if (!chg) break;
    }
    CUDA_CHECK(cudaFree(d_shell)); CUDA_CHECK(cudaFree(d_shell2)); CUDA_CHECK(cudaFree(d_ext)); CUDA_CHECK(cudaFree(d_changed));

    // Phase 2: Active cells + oriented triangle QEF accumulation
    int32_t* d_cell_map = nullptr;
    uint32_t *d_active_coords = nullptr, *d_active_count = nullptr;
    uint8_t* d_active_masks = nullptr;
    uint32_t max_active = (uint32_t)std::min<uint64_t>(r3, 2500000ULL);
    CUDA_CHECK(cudaMalloc(&d_cell_map, r3 * sizeof(int32_t)));
    CUDA_CHECK(cudaMalloc(&d_active_coords, max_active * sizeof(uint32_t)));
    CUDA_CHECK(cudaMalloc(&d_active_masks, max_active * sizeof(uint8_t)));
    CUDA_CHECK(cudaMalloc(&d_active_count, sizeof(uint32_t)));
    CUDA_CHECK(cudaMemset(d_active_count, 0, sizeof(uint32_t)));

    dim3 g3c((res + 7) / 8, (res + 7) / 8, (res + 7) / 8);
    mark_active_cells<<<g3c, b3>>>(d_inside, d_cell_map, d_active_coords, d_active_masks, d_active_count, max_active, res);
    uint32_t num_active = 0;
    CUDA_CHECK(cudaMemcpy(&num_active, d_active_count, sizeof(uint32_t), cudaMemcpyDeviceToHost));
    if (num_active > max_active) num_active = max_active;
    if (num_active == 0) { fprintf(stderr, "No active surface cells found!\n"); return 1; }

    SurfaceQef* d_qefs = nullptr;
    CUDA_CHECK(cudaMalloc(&d_qefs, (size_t)num_active * sizeof(SurfaceQef)));
    CUDA_CHECK(cudaMemset(d_qefs, 0, (size_t)num_active * sizeof(SurfaceQef)));
    accumulate_triangle_qefs<<<(nf + 255) / 256, 256>>>(d_pos, d_idx, nf, d_inside, d_cell_map, d_qefs, orig, h, res);
    fill_empty_leaf_qefs<<<(num_active + 255) / 256, 256>>>(d_active_coords, d_active_masks, d_qefs, num_active, orig, h);
    CUDA_CHECK(cudaDeviceSynchronize());

    // Download inside lattice, cell_map, active leaves & leaf QEFs
    std::vector<uint8_t> h_inside(n3);
    std::vector<uint32_t> h_coords(num_active);
    std::vector<uint8_t> h_masks(num_active);
    std::vector<SurfaceQef> h_qefs(num_active);
    CUDA_CHECK(cudaMemcpy(h_inside.data(), d_inside, n3, cudaMemcpyDeviceToHost));
    CUDA_CHECK(cudaMemcpy(h_coords.data(), d_active_coords, num_active * 4, cudaMemcpyDeviceToHost));
    CUDA_CHECK(cudaMemcpy(h_masks.data(), d_active_masks, num_active, cudaMemcpyDeviceToHost));
    CUDA_CHECK(cudaMemcpy(h_qefs.data(), d_qefs, (size_t)num_active * sizeof(SurfaceQef), cudaMemcpyDeviceToHost));

    std::vector<int32_t> h_cell_map;
    if (fixed_tol < 0.0) {
        h_cell_map.resize(r3);
        CUDA_CHECK(cudaMemcpy(h_cell_map.data(), d_cell_map, r3 * sizeof(int32_t), cudaMemcpyDeviceToHost));
    }

    CUDA_CHECK(cudaFree(d_inside));
    CUDA_CHECK(cudaFree(d_cell_map)); CUDA_CHECK(cudaFree(d_active_coords));
    CUDA_CHECK(cudaFree(d_active_masks)); CUDA_CHECK(cudaFree(d_active_count)); CUDA_CHECK(cudaFree(d_qefs));

    std::vector<float> out_pos;
    std::vector<uint32_t> out_idx;
    uint32_t total_nodes = num_active;
    double used_tol = (fixed_tol >= 0.0) ? fixed_tol : 0.0;

    if (fixed_tol < 0.0) {
        // Fast direct Manifold Leaf DC + GPU QEF fit (skips CPU octree build!)
        std::vector<SurfaceCellFit> h_fits(num_active);
        for (uint32_t i = 0; i < num_active; i++) {
            uint32_t pk = h_coords[i];
            int x = pk & 1023, y = (pk >> 10) & 1023, z = (pk >> 20) & 1023;
            h_fits[i].lower = make_double3(orig.x + x * h, orig.y + y * h, orig.z + z * h);
            h_fits[i].upper = make_double3(orig.x + (x + 1) * h, orig.y + (y + 1) * h, orig.z + (z + 1) * h);
            h_fits[i].qef = h_qefs[i];
        }
        SurfaceCellFit* d_fits = nullptr;
        SurfaceFitResult* d_res = nullptr;
        CUDA_CHECK(cudaMalloc(&d_fits, (size_t)num_active * sizeof(SurfaceCellFit)));
        CUDA_CHECK(cudaMalloc(&d_res, (size_t)num_active * sizeof(SurfaceFitResult)));
        CUDA_CHECK(cudaMemcpy(d_fits, h_fits.data(), (size_t)num_active * sizeof(SurfaceCellFit), cudaMemcpyHostToDevice));
        fit_surface_cells<<<(num_active + 255) / 256, 256>>>(d_fits, d_res, num_active, reg_rel);
        std::vector<SurfaceFitResult> h_res(num_active);
        CUDA_CHECK(cudaMemcpy(h_res.data(), d_res, (size_t)num_active * sizeof(SurfaceFitResult), cudaMemcpyDeviceToHost));
        CUDA_CHECK(cudaFree(d_fits)); CUDA_CHECK(cudaFree(d_res));

        extract_manifold_leaf_dc(h_inside, h_cell_map, h_coords, h_masks, h_res, orig, h, res, out_pos, out_idx);
        filter_small_components(out_pos, out_idx, 0.01);

        // GPU closest-point projection back to raw high-poly triangles: removes shell-offset waxiness
        // and recovers sub-mm eyelids, lips, nostrils, armor rivets, and finger separation!
        if (project_raw && nf >= 10000 && !out_pos.empty()) {
            int G = 128;
            uint32_t g3_sz = (uint32_t)G * G * G;
            float cell_h = (res * h) / (float)G;
            float inv_cell_h = 1.0f / cell_h;
            int32_t *d_head = nullptr, *d_next = nullptr;
            float* d_out_pos = nullptr;
            uint32_t nv_out = (uint32_t)(out_pos.size() / 3);
            CUDA_CHECK(cudaMalloc(&d_head, (size_t)g3_sz * sizeof(int32_t)));
            CUDA_CHECK(cudaMemset(d_head, 0xFF, (size_t)g3_sz * sizeof(int32_t)));
            CUDA_CHECK(cudaMalloc(&d_next, (size_t)nf * sizeof(int32_t)));
            CUDA_CHECK(cudaMalloc(&d_out_pos, out_pos.size() * sizeof(float)));
            CUDA_CHECK(cudaMemcpy(d_out_pos, out_pos.data(), out_pos.size() * sizeof(float), cudaMemcpyHostToDevice));

            insert_raw_tris_hash<<<(nf + 255) / 256, 256>>>(d_pos, d_idx, nf, orig, inv_cell_h, G, d_head, d_next);
            float max_d2 = (2.2f * h) * (2.2f * h);
            project_verts_to_raw<<<(nv_out + 255) / 256, 256>>>(d_out_pos, nv_out, d_pos, d_idx, d_head, d_next, orig, inv_cell_h, G, max_d2, 0.92f);
            CUDA_CHECK(cudaMemcpy(out_pos.data(), d_out_pos, out_pos.size() * sizeof(float), cudaMemcpyDeviceToHost));
            CUDA_CHECK(cudaFree(d_head)); CUDA_CHECK(cudaFree(d_next)); CUDA_CHECK(cudaFree(d_out_pos));
        }
        CUDA_CHECK(cudaFree(d_pos)); CUDA_CHECK(cudaFree(d_idx));

        if (smooth_iters > 0) taubin_smooth(out_pos, out_idx, smooth_iters, 0.16f, -0.17f);
        if (target_tris > 0) qem_decimate(out_pos, out_idx, (uint32_t)target_tris, humanoid_focus);
    } else {
        CUDA_CHECK(cudaFree(d_pos)); CUDA_CHECK(cudaFree(d_idx));
        // Explicit adaptive octree mode (--tol >= 0)
        AdaptiveDC dc{ {}, h_inside, n, res, {}, {} };
        dc.nodes.reserve((size_t)num_active * 3 / 2);

        auto pack_key = [](int x, int y, int z) -> uint64_t {
            return (uint64_t)x | ((uint64_t)y << 16) | ((uint64_t)z << 32);
        };

        std::unordered_map<uint64_t, int32_t> cur_lvl;
        cur_lvl.reserve(num_active * 2);
        for (uint32_t i = 0; i < num_active; i++) {
            uint32_t pk = h_coords[i];
            int x = pk & 1023, y = (pk >> 10) & 1023, z = (pk >> 20) & 1023;
            OctNode nd{};
            for (int k = 0; k < 8; k++) nd.child[k] = -1;
            nd.x = x; nd.y = y; nd.z = z; nd.size = 1;
            nd.mask = h_masks[i];
            nd.is_leaf = true;
            nd.qef = h_qefs[i];
            nd.out_vid = -1;
            int32_t id = (int32_t)dc.nodes.size();
            dc.nodes.push_back(nd);
            cur_lvl[pack_key(x, y, z)] = id;
        }

        for (int sz = 2; sz <= res; sz *= 2) {
            std::unordered_map<uint64_t, int32_t> next_lvl;
            next_lvl.reserve(cur_lvl.size() / 2 + 16);
            int half = sz / 2;
            for (const auto& kv : cur_lvl) {
                int32_t cid = kv.second;
                int cx = dc.nodes[cid].x, cy = dc.nodes[cid].y, cz = dc.nodes[cid].z;
                int px = (cx / sz) * sz, py = (cy / sz) * sz, pz = (cz / sz) * sz;
                int oct = ((cx - px) >= half ? 1 : 0) | ((cy - py) >= half ? 2 : 0) | ((cz - pz) >= half ? 4 : 0);
                uint64_t pkey = pack_key(px, py, pz);
                auto it = next_lvl.find(pkey);
                int32_t pid;
                if (it == next_lvl.end()) {
                    OctNode pnd{};
                    for (int k = 0; k < 8; k++) pnd.child[k] = -1;
                    pnd.x = px; pnd.y = py; pnd.z = pz; pnd.size = sz;
                    pnd.is_leaf = false; pnd.out_vid = -1;
                    pid = (int32_t)dc.nodes.size();
                    dc.nodes.push_back(pnd);
                    next_lvl[pkey] = pid;
                } else {
                    pid = it->second;
                }
                dc.nodes[pid].child[oct] = cid;
                dc.nodes[pid].qef.merge(dc.nodes[cid].qef);
            }
            cur_lvl.swap(next_lvl);
        }
        int32_t root = cur_lvl.begin()->second;

        for (auto& nd : dc.nodes) {
            if (nd.size == 1) continue;
            uint8_t m = 0;
            for (int c = 0; c < 8; c++) {
                int cx = nd.x + ((c & 1) ? nd.size : 0);
                int cy = nd.y + ((c & 2) ? nd.size : 0);
                int cz = nd.z + ((c & 4) ? nd.size : 0);
                if (dc.corner_in(cx, cy, cz)) m |= (1u << c);
            }
            nd.mask = m;
        }

        total_nodes = (uint32_t)dc.nodes.size();
        std::vector<SurfaceCellFit> h_fits(total_nodes);
        for (uint32_t i = 0; i < total_nodes; i++) {
            const auto& nd = dc.nodes[i];
            h_fits[i].lower = make_double3(orig.x + nd.x * h, orig.y + nd.y * h, orig.z + nd.z * h);
            h_fits[i].upper = make_double3(orig.x + (nd.x + nd.size) * h, orig.y + (nd.y + nd.size) * h, orig.z + (nd.z + nd.size) * h);
            h_fits[i].qef = nd.qef;
        }
        SurfaceCellFit* d_fits = nullptr;
        SurfaceFitResult* d_res = nullptr;
        CUDA_CHECK(cudaMalloc(&d_fits, (size_t)total_nodes * sizeof(SurfaceCellFit)));
        CUDA_CHECK(cudaMalloc(&d_res, (size_t)total_nodes * sizeof(SurfaceFitResult)));
        CUDA_CHECK(cudaMemcpy(d_fits, h_fits.data(), (size_t)total_nodes * sizeof(SurfaceCellFit), cudaMemcpyHostToDevice));
        fit_surface_cells<<<(total_nodes + 255) / 256, 256>>>(d_fits, d_res, total_nodes, reg_rel);
        std::vector<SurfaceFitResult> h_res(total_nodes);
        CUDA_CHECK(cudaMemcpy(h_res.data(), d_res, (size_t)total_nodes * sizeof(SurfaceFitResult), cudaMemcpyDeviceToHost));
        CUDA_CHECK(cudaFree(d_fits)); CUDA_CHECK(cudaFree(d_res));

        for (uint32_t i = 0; i < total_nodes; i++) {
            dc.nodes[i].vertex = h_res[i].vertex;
            dc.nodes[i].rms = h_res[i].rms;
        }

        dc.apply_collapse(root, used_tol, (fixed_tol > 0.0) ? max_collapse_size : 1);
        out_pos.swap(dc.out_pos);
        out_idx.swap(dc.out_idx);
        if (smooth_iters > 0) taubin_smooth(out_pos, out_idx, smooth_iters);
    }

    TriMeshHost out{ std::move(out_pos), std::move(out_idx) };
    save_mesh(out_path, out);
    double ms = std::chrono::duration<double, std::milli>(std::chrono::high_resolution_clock::now() - t_start).count();
    printf("[adaptive_surface] in=(%u V, %u F) -> active=%u octree=%u -> out=(%zu V, %zu F) tol=%.6f (%.1f ms)\n",
           nv, nf, num_active, total_nodes, out.pos.size() / 3, out.idx.size() / 3, used_tol, ms);
    return 0;
}
