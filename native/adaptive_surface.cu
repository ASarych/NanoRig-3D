// CUDA Manifold Dual Contouring + Fast Flat QEM reconstructor (v9).
// Pipeline:
//   1. Native GLB/SMESH/OBJ loader + reusable GPU workspace (zero per-mesh CUDA re-init in --batch)
//   2. GPU shell voxelization + optional morphological close + 26-dir visibility cavity sealer + flood-fill
//   3. GPU 2D checkerboard saddle cleanup -> guaranteed 0/2 sign changes per face
//   4. GPU oriented triangle QEF accumulation + fit_surface_cells + GPU Manifold Leaf DC (12-edge cycle split)
//   5. GPU closest-point projection back to raw triangles (128^3 hash) -> recovers eyelids, lips, rivets, fingers
//   6. Fast flat-memory manifold QEM (multi-threaded in --batch: 1 GPU producer + N CPU QEM workers)
//
// Build (Windows, RTX 5070 Ti):
//   nvcc -O3 -std=c++17 -arch=sm_120 native/adaptive_surface.cu -o native/adaptive_surface.exe

#include "surface_qef.cuh"
#include <algorithm>
#include <atomic>
#include <chrono>
#include <cmath>
#include <condition_variable>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <deque>
#include <fstream>
#include <mutex>
#include <queue>
#include <sstream>
#include <string>
#include <thread>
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
    std::vector<float> pos;    // 3 * nv
    std::vector<uint32_t> idx; // 3 * nf
};

static bool ends_with(const std::string& s, const char* suf) {
    size_t n = std::strlen(suf);
    return s.size() >= n && s.compare(s.size() - n, n, suf) == 0;
}

// ---------------------------------------------------------------------------
// Minimal zero-dependency JSON parser + direct GLB 2.0 reader / writer
// ---------------------------------------------------------------------------

struct JVal {
    enum Type { JNULL, JNUM, JSTR, JARR, JOBJ } type = JNULL;
    double num = 0.0;
    std::string str;
    std::vector<JVal> arr;
    std::unordered_map<std::string, JVal> obj;
    const JVal* get(const char* k) const {
        if (type != JOBJ) return nullptr;
        auto it = obj.find(k);
        return (it == obj.end()) ? nullptr : &it->second;
    }
    int64_t as_i64(int64_t def = 0) const { return (type == JNUM) ? (int64_t)num : def; }
};

struct JParser {
    const char* s;
    size_t i = 0, n;
    void skip() { while (i < n && (s[i] == ' ' || s[i] == '\t' || s[i] == '\r' || s[i] == '\n')) i++; }
    std::string parse_str() {
        std::string r;
        if (i < n && s[i] == '"') i++;
        while (i < n && s[i] != '"') {
            if (s[i] == '\\' && i + 1 < n) { i++; r.push_back(s[i++]); }
            else r.push_back(s[i++]);
        }
        if (i < n && s[i] == '"') i++;
        return r;
    }
    JVal parse() {
        skip();
        JVal v;
        if (i >= n) return v;
        char c = s[i];
        if (c == '"') { v.type = JVal::JSTR; v.str = parse_str(); return v; }
        if (c == '{') {
            v.type = JVal::JOBJ; i++; skip();
            while (i < n && s[i] != '}') {
                std::string k = parse_str();
                skip(); if (i < n && s[i] == ':') i++;
                v.obj.emplace(std::move(k), parse());
                skip(); if (i < n && s[i] == ',') { i++; skip(); }
            }
            if (i < n && s[i] == '}') i++;
            return v;
        }
        if (c == '[') {
            v.type = JVal::JARR; i++; skip();
            while (i < n && s[i] != ']') {
                v.arr.push_back(parse());
                skip(); if (i < n && s[i] == ',') { i++; skip(); }
            }
            if (i < n && s[i] == ']') i++;
            return v;
        }
        if (c == '-' || (c >= '0' && c <= '9')) {
            char* end = nullptr;
            v.type = JVal::JNUM;
            v.num = std::strtod(s + i, &end);
            i = (size_t)(end - s);
            return v;
        }
        // true / false / null
        while (i < n && s[i] >= 'a' && s[i] <= 'z') i++;
        return v;
    }
};

static TriMeshHost load_glb(const std::string& path) {
    std::ifstream f(path, std::ios::binary);
    if (!f) { fprintf(stderr, "Cannot open GLB: %s\n", path.c_str()); std::exit(1); }
    uint32_t hdr[3] = {};
    f.read((char*)hdr, 12);
    if (hdr[0] != 0x46546C67u) { fprintf(stderr, "Invalid GLB magic: %s\n", path.c_str()); std::exit(1); }
    uint32_t jlen = 0, jtype = 0, blen = 0, btype = 0;
    f.read((char*)&jlen, 4); f.read((char*)&jtype, 4);
    std::string jstr(jlen, '\0');
    f.read(&jstr[0], jlen);
    f.read((char*)&blen, 4); f.read((char*)&btype, 4);
    std::vector<uint8_t> bin(blen);
    f.read((char*)bin.data(), blen);

    JParser jp{ jstr.data(), 0, jstr.size() };
    JVal root = jp.parse();
    const JVal* accs = root.get("accessors");
    const JVal* views = root.get("bufferViews");
    const JVal* meshes = root.get("meshes");
    TriMeshHost out;
    if (!accs || !views || !meshes) return out;

    for (const auto& mesh : meshes->arr) {
        const JVal* prims = mesh.get("primitives");
        if (!prims) continue;
        for (const auto& pr : prims->arr) {
            const JVal* attrs = pr.get("attributes");
            if (!attrs) continue;
            const JVal* pos_i = attrs->get("POSITION");
            if (!pos_i) continue;
            const JVal& pacc = accs->arr[(size_t)pos_i->as_i64()];
            const JVal& pbv = views->arr[(size_t)pacc.get("bufferView")->as_i64()];
            size_t p_off = (size_t)pbv.as_i64(0);
            if (const JVal* bo = pbv.get("byteOffset")) p_off = (size_t)bo->as_i64(0);
            if (const JVal* ao = pacc.get("byteOffset")) p_off += (size_t)ao->as_i64(0);
            size_t p_cnt = (size_t)pacc.get("count")->as_i64(0);
            size_t p_stride = 12;
            if (const JVal* bs = pbv.get("byteStride")) p_stride = (size_t)bs->as_i64(12);

            uint32_t v_base = (uint32_t)(out.pos.size() / 3);
            out.pos.resize(out.pos.size() + p_cnt * 3);
            if (p_stride == 12) {
                std::memcpy(out.pos.data() + (size_t)v_base * 3, bin.data() + p_off, p_cnt * 12);
            } else {
                for (size_t k = 0; k < p_cnt; k++) {
                    std::memcpy(out.pos.data() + ((size_t)v_base + k) * 3, bin.data() + p_off + k * p_stride, 12);
                }
            }

            const JVal* idx_i = pr.get("indices");
            if (idx_i) {
                const JVal& iacc = accs->arr[(size_t)idx_i->as_i64()];
                const JVal& ibv = views->arr[(size_t)iacc.get("bufferView")->as_i64()];
                size_t i_off = 0;
                if (const JVal* bo = ibv.get("byteOffset")) i_off = (size_t)bo->as_i64(0);
                if (const JVal* ao = iacc.get("byteOffset")) i_off += (size_t)ao->as_i64(0);
                size_t i_cnt = (size_t)iacc.get("count")->as_i64(0);
                int ctype = (int)iacc.get("componentType")->as_i64(5125);
                size_t old_sz = out.idx.size();
                out.idx.resize(old_sz + i_cnt);
                if (ctype == 5125) {
                    const uint32_t* src = (const uint32_t*)(bin.data() + i_off);
                    if (v_base == 0) std::memcpy(out.idx.data() + old_sz, src, i_cnt * 4);
                    else for (size_t k = 0; k < i_cnt; k++) out.idx[old_sz + k] = src[k] + v_base;
                } else if (ctype == 5123) {
                    const uint16_t* src = (const uint16_t*)(bin.data() + i_off);
                    for (size_t k = 0; k < i_cnt; k++) out.idx[old_sz + k] = (uint32_t)src[k] + v_base;
                } else if (ctype == 5121) {
                    const uint8_t* src = bin.data() + i_off;
                    for (size_t k = 0; k < i_cnt; k++) out.idx[old_sz + k] = (uint32_t)src[k] + v_base;
                }
            } else {
                size_t old_sz = out.idx.size();
                out.idx.resize(old_sz + p_cnt);
                for (size_t k = 0; k < p_cnt; k++) out.idx[old_sz + k] = v_base + (uint32_t)k;
            }
        }
    }
    return out;
}

static void save_glb(const std::string& path, const TriMeshHost& m) {
    uint32_t nv = (uint32_t)(m.pos.size() / 3), ni = (uint32_t)m.idx.size();
    float mn[3] = { 1e30f, 1e30f, 1e30f }, mx[3] = { -1e30f, -1e30f, -1e30f };
    for (uint32_t i = 0; i < nv; i++) {
        for (int a = 0; a < 3; a++) {
            float v = m.pos[i * 3 + a];
            if (v < mn[a]) mn[a] = v;
            if (v > mx[a]) mx[a] = v;
        }
    }
    uint32_t p_bytes = nv * 12, i_bytes = ni * 4, bin_bytes = p_bytes + i_bytes;
    char jbuf[1024];
    int jlen_raw = std::snprintf(
        jbuf, sizeof(jbuf),
        "{\"asset\":{\"version\":\"2.0\"},\"scene\":0,\"scenes\":[{\"nodes\":[0]}],"
        "\"nodes\":[{\"mesh\":0}],\"meshes\":[{\"primitives\":[{\"attributes\":{\"POSITION\":0},\"indices\":1}]}],"
        "\"buffers\":[{\"byteLength\":%u}],"
        "\"bufferViews\":[{\"buffer\":0,\"byteOffset\":0,\"byteLength\":%u,\"target\":34962},"
        "{\"buffer\":0,\"byteOffset\":%u,\"byteLength\":%u,\"target\":34963}],"
        "\"accessors\":[{\"bufferView\":0,\"componentType\":5126,\"count\":%u,\"type\":\"VEC3\","
        "\"min\":[%.6g,%.6g,%.6g],\"max\":[%.6g,%.6g,%.6g]},"
        "{\"bufferView\":1,\"componentType\":5125,\"count\":%u,\"type\":\"SCALAR\"}]}",
        bin_bytes, p_bytes, p_bytes, i_bytes, nv, mn[0], mn[1], mn[2], mx[0], mx[1], mx[2], ni);
    std::string jstr(jbuf, (size_t)jlen_raw);
    while (jstr.size() % 4 != 0) jstr.push_back(' ');
    uint32_t jlen = (uint32_t)jstr.size();
    uint32_t total = 12 + 8 + jlen + 8 + bin_bytes;
    uint32_t hdr[3] = { 0x46546C67u, 2u, total };
    uint32_t jhdr[2] = { jlen, 0x4E4F534Au };
    uint32_t bhdr[2] = { bin_bytes, 0x004E4942u };

    std::ofstream f(path, std::ios::binary);
    f.write((const char*)hdr, 12);
    f.write((const char*)jhdr, 8);
    f.write(jstr.data(), jlen);
    f.write((const char*)bhdr, 8);
    f.write((const char*)m.pos.data(), p_bytes);
    f.write((const char*)m.idx.data(), i_bytes);
}

static TriMeshHost load_mesh(const std::string& path) {
    if (ends_with(path, ".glb")) return load_glb(path);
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
    if (ends_with(path, ".glb")) { save_glb(path, m); return; }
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
// GPU Constant Tables for Manifold Leaf DC
// ---------------------------------------------------------------------------

__constant__ uint8_t d_mask_ecomp[256][12];
__constant__ uint8_t d_mask_ncomp[256];
__constant__ int d_e_corners[12][2] = {
    {0,1},{2,3},{4,5},{6,7},
    {0,2},{1,3},{4,6},{5,7},
    {0,4},{1,5},{2,6},{3,7}
};

static void init_manifold_dc_tables() {
    static const int E_CORNERS[12][2] = {
        {0,1},{2,3},{4,5},{6,7},{0,2},{1,3},{4,6},{5,7},{0,4},{1,5},{2,6},{3,7}
    };
    static const int F_CORNERS[6][4] = {
        {0,2,6,4},{1,3,7,5},{0,1,5,4},{2,3,7,6},{0,1,3,2},{4,5,7,6}
    };
    static const int F_EDGES[6][4] = {
        {4,10,6,8},{5,11,7,9},{0,9,2,8},{1,11,3,10},{0,5,1,4},{2,7,3,6}
    };
    uint8_t h_ecomp[256][12];
    uint8_t h_ncomp[256];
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
            if (!act[e]) { h_ecomp[m][e] = 255; continue; }
            int r = ufind(e);
            if (rmap[r] < 0) rmap[r] = nc++;
            h_ecomp[m][e] = (uint8_t)rmap[r];
        }
        h_ncomp[m] = nc;
    }
    CUDA_CHECK(cudaMemcpyToSymbol(d_mask_ecomp, h_ecomp, sizeof(h_ecomp)));
    CUDA_CHECK(cudaMemcpyToSymbol(d_mask_ncomp, h_ncomp, sizeof(h_ncomp)));
}

// ---------------------------------------------------------------------------
// Phase 1-3: GPU Kernels (Voxelization, Visibility Sealer, QEF, GPU Manifold DC, Raw Projection)
// ---------------------------------------------------------------------------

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

__global__ void dilate_1(const uint8_t* __restrict__ src, uint8_t* __restrict__ dst, int n) {
    int x = blockIdx.x * blockDim.x + threadIdx.x;
    int y = blockIdx.y * blockDim.y + threadIdx.y;
    int z = blockIdx.z * blockDim.z + threadIdx.z;
    if (x >= n || y >= n || z >= n) return;
    uint64_t nn = (uint64_t)n * n;
    uint64_t id = (uint64_t)x + (uint64_t)n * y + nn * z;
    if (x == 0 || y == 0 || z == 0 || x == n - 1 || y == n - 1 || z == n - 1) { dst[id] = 0; return; }
    uint8_t v = src[id];
    if (!v) v = src[id - 1] | src[id + 1] | src[id - n] | src[id + n] | src[id - nn] | src[id + nn];
    dst[id] = v;
}

__global__ void erode_1(const uint8_t* __restrict__ src, uint8_t* __restrict__ dst, int n) {
    int x = blockIdx.x * blockDim.x + threadIdx.x;
    int y = blockIdx.y * blockDim.y + threadIdx.y;
    int z = blockIdx.z * blockDim.z + threadIdx.z;
    if (x >= n || y >= n || z >= n) return;
    uint64_t nn = (uint64_t)n * n;
    uint64_t id = (uint64_t)x + (uint64_t)n * y + nn * z;
    if (x == 0 || y == 0 || z == 0 || x == n - 1 || y == n - 1 || z == n - 1) { dst[id] = 0; return; }
    dst[id] = src[id] & src[id - 1] & src[id + 1] & src[id - n] & src[id + n] & src[id - nn] & src[id + nn];
}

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
    // Any unobstructed 5x5 cardinal corridor (radius=2) to bbox border is real open air (hood/chin/neck), never a pinhole
    static const int CDIRS[6][3] = { {1,0,0},{-1,0,0},{0,1,0},{0,-1,0},{0,0,1},{0,0,-1} };
    for (int d = 0; d < 6; d++) {
        int dx = CDIRS[d][0], dy = CDIRS[d][1], dz = CDIRS[d][2];
        int ox1 = (dx == 0) ? 1 : 0, oy1 = (dx != 0) ? 1 : 0, oz1 = 0;
        int ox2 = 0, oy2 = (dz != 0) ? 1 : 0, oz2 = (dz == 0) ? 1 : 0;
        bool corridor_clear = true;
        for (int a = -2; a <= 2 && corridor_clear; a += 2) {
            for (int b = -2; b <= 2 && corridor_clear; b += 2) {
                int cx = x + a * ox1 + b * ox2 + dx;
                int cy = y + a * oy1 + b * oy2 + dy;
                int cz = z + a * oz1 + b * oz2 + dz;
                while (cx >= bx0 && cx <= bx1 && cy >= by0 && cy <= by1 && cz >= bz0 && cz <= bz1) {
                    if (shell[(uint64_t)cx + (uint64_t)n * cy + nn * cz]) { corridor_clear = false; break; }
                    cx += dx; cy += dy; cz += dz;
                }
            }
        }
        if (corridor_clear) { wall[id] = 0; return; }
    }

    static const int DIRS[26][3] = {
        {1,0,0},{-1,0,0},{0,1,0},{0,-1,0},{0,0,1},{0,0,-1},
        {1,1,0},{1,-1,0},{-1,1,0},{-1,-1,0},{1,0,1},{1,0,-1},{-1,0,1},{-1,0,-1},{0,1,1},{0,1,-1},{0,-1,1},{0,-1,-1},
        {1,1,1},{1,1,-1},{1,-1,1},{1,-1,-1},{-1,1,1},{-1,1,-1},{-1,-1,1},{-1,-1,-1}
    };
    int escaped = 0;
    for (int d = 0; d < 26; d++) {
        int dx = DIRS[d][0], dy = DIRS[d][1], dz = DIRS[d][2];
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
    wall[id] = 1;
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

__global__ void finalize_inside_from_ext(const uint8_t* __restrict__ ext, uint8_t* __restrict__ inside, int n) {
    int x = blockIdx.x * blockDim.x + threadIdx.x;
    int y = blockIdx.y * blockDim.y + threadIdx.y;
    int z = blockIdx.z * blockDim.z + threadIdx.z;
    if (x >= n || y >= n || z >= n) return;
    uint64_t id = (uint64_t)x + (uint64_t)n * ((uint64_t)y + (uint64_t)n * z);
    inside[id] = ext[id] ? 0 : 1;
}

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
    if (mask == 0 || mask == 255) { cell_map[cid] = -1; return; }
    uint32_t slot = atomicAdd(active_count, 1u);
    if (slot >= max_active) { cell_map[cid] = -1; return; }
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
                uint64_t base = (uint64_t)x + (uint64_t)n * (y + (uint64_t)n * z);
                double gx = 0.0, gy = 0.0, gz = 0.0;
                for (int c_i = 0; c_i < 8; c_i++) {
                    double sgn = inside[base + (c_i & 1) + ((c_i & 2) ? n : 0) + ((c_i & 4) ? (uint64_t)n * n : 0)] ? -1.0 : 1.0;
                    gx += (c_i & 1) ? sgn : -sgn;
                    gy += (c_i & 2) ? sgn : -sgn;
                    gz += (c_i & 4) ? sgn : -sgn;
                }
                double3 no = nrm;
                if (gx * no.x + gy * no.y + gz * no.z < 0.0) { no.x = -no.x; no.y = -no.y; no.z = -no.z; }
                double dist_pl = (cell_c.x - a.x) * no.x + (cell_c.y - a.y) * no.y + (cell_c.z - a.z) * no.z;
                double3 sample_p = make_double3(cell_c.x - dist_pl * no.x, cell_c.y - dist_pl * no.y, cell_c.z - dist_pl * no.z);
                double falloff = 1.0 / (1.0 + (double)d2 / ((double)h * (double)h));
                qefs[slot].add_atomic(sample_p, no, w * falloff);
            }
        }
    }
}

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

// GPU-side direct QEF solve + Manifold Leaf DC vertex emission (zero 670 MB PCIe download!)
__global__ void emit_dc_vertices_gpu(
    const uint32_t* __restrict__ active_coords, const uint8_t* __restrict__ active_masks,
    const SurfaceQef* __restrict__ qefs, uint32_t num_active,
    float3 orig, float h, double reg_rel,
    uint32_t* __restrict__ cell_vbase, float* __restrict__ out_pos,
    uint32_t* __restrict__ vcount, uint32_t max_verts) {
    uint32_t s = blockIdx.x * blockDim.x + threadIdx.x;
    if (s >= num_active) return;
    uint32_t pk = active_coords[s];
    int cx = pk & 1023, cy = (pk >> 10) & 1023, cz = (pk >> 20) & 1023;
    uint8_t m = active_masks[s];
    uint8_t nc = d_mask_ncomp[m];
    if (nc == 0) nc = 1;
    uint32_t vbase = atomicAdd(vcount, (uint32_t)nc);
    if (vbase + nc > max_verts) { cell_vbase[s] = 0xFFFFFFFFu; return; }
    cell_vbase[s] = vbase;

    if (nc == 1) {
        double pad = 0.18 * h;
        double3 lo = make_double3(orig.x + cx * h + pad, orig.y + cy * h + pad, orig.z + cz * h + pad);
        double3 hi = make_double3(orig.x + (cx + 1) * h - pad, orig.y + (cy + 1) * h - pad, orig.z + (cz + 1) * h - pad);
        double3 v = solve_surface_qef(qefs[s], lo, hi, reg_rel);
        out_pos[vbase * 3]     = (float)v.x;
        out_pos[vbase * 3 + 1] = (float)v.y;
        out_pos[vbase * 3 + 2] = (float)v.z;
    } else {
        for (uint8_t ci = 0; ci < nc; ci++) {
            double sx = 0, sy = 0, sz = 0;
            int cnt = 0;
            for (int e = 0; e < 12; e++) {
                if (d_mask_ecomp[m][e] != ci) continue;
                int a = d_e_corners[e][0], b = d_e_corners[e][1];
                sx += orig.x + h * (cx + 0.5 * ((a & 1) + (b & 1)));
                sy += orig.y + h * (cy + 0.5 * (((a >> 1) & 1) + ((b >> 1) & 1)));
                sz += orig.z + h * (cz + 0.5 * (((a >> 2) & 1) + ((b >> 2) & 1)));
                cnt++;
            }
            double inv = cnt ? (1.0 / cnt) : 1.0;
            uint32_t vid = vbase + ci;
            out_pos[vid * 3]     = (float)(sx * inv);
            out_pos[vid * 3 + 1] = (float)(sy * inv);
            out_pos[vid * 3 + 2] = (float)(sz * inv);
        }
    }
}

__global__ void emit_dc_quads_gpu(
    const uint8_t* __restrict__ inside, const int32_t* __restrict__ cell_map,
    const uint32_t* __restrict__ active_coords, const uint8_t* __restrict__ active_masks,
    const uint32_t* __restrict__ cell_vbase, uint32_t num_active, int res,
    uint32_t* __restrict__ out_idx, uint32_t* __restrict__ tcount, uint32_t max_tris) {
    uint32_t s = blockIdx.x * blockDim.x + threadIdx.x;
    if (s >= num_active) return;
    int n = res + 1;
    uint32_t pk = active_coords[s];
    int x = pk & 1023, y = (pk >> 10) & 1023, z = (pk >> 20) & 1023;
    auto in_at = [&](int ix, int iy, int iz) -> uint8_t {
        return inside[(uint64_t)ix + (uint64_t)n * ((uint64_t)iy + (uint64_t)n * (uint64_t)iz)];
    };
    auto vid_at = [&](int cx, int cy, int cz, int local_edge) -> int32_t {
        int32_t slot = cell_map[(uint64_t)cx + (uint64_t)res * ((uint64_t)cy + (uint64_t)res * (uint64_t)cz)];
        if (slot < 0) return -1;
        uint32_t vb = cell_vbase[slot];
        if (vb == 0xFFFFFFFFu) return -1;
        uint8_t ci = d_mask_ecomp[active_masks[slot]][local_edge];
        if (ci == 255) return -1;
        return (int32_t)(vb + ci);
    };
    auto emit_q = [&](int32_t v0, int32_t v1, int32_t v2, int32_t v3, uint8_t s0) {
        if (v0 < 0 || v1 < 0 || v2 < 0 || v3 < 0) return;
        uint32_t f0 = atomicAdd(tcount, 2u);
        if (f0 + 2u > max_tris) return;
        uint32_t* o = out_idx + (size_t)f0 * 3;
        if (s0) {
            o[0] = v0; o[1] = v1; o[2] = v2;
            o[3] = v0; o[4] = v2; o[5] = v3;
        } else {
            o[0] = v0; o[1] = v2; o[2] = v1;
            o[3] = v0; o[4] = v3; o[5] = v2;
        }
    };
    uint8_t s0 = in_at(x, y, z);
    if (y > 0 && z > 0 && s0 != in_at(x + 1, y, z))
        emit_q(vid_at(x, y - 1, z - 1, 3), vid_at(x, y, z - 1, 2), vid_at(x, y, z, 0), vid_at(x, y - 1, z, 1), s0);
    if (x > 0 && z > 0 && s0 != in_at(x, y + 1, z))
        emit_q(vid_at(x - 1, y, z - 1, 7), vid_at(x - 1, y, z, 5), vid_at(x, y, z, 4), vid_at(x, y, z - 1, 6), s0);
    if (x > 0 && y > 0 && s0 != in_at(x, y, z + 1))
        emit_q(vid_at(x - 1, y - 1, z, 11), vid_at(x, y - 1, z, 10), vid_at(x, y, z, 8), vid_at(x - 1, y, z, 9), s0);
}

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

__global__ void query_closest_raw_points(
    const float* __restrict__ vpos, uint32_t nv_out,
    const float* __restrict__ rpos, const uint32_t* __restrict__ ridx,
    const int32_t* __restrict__ head, const int32_t* __restrict__ next_tri,
    float3 orig, float inv_cell_h, int G, float max_d2,
    float* __restrict__ out_q, uint8_t* __restrict__ out_hit) {
    uint32_t i = blockIdx.x * blockDim.x + threadIdx.x;
    if (i >= nv_out) return;
    float3 p = make_float3(vpos[i * 3], vpos[i * 3 + 1], vpos[i * 3 + 2]);
    int gx0 = max(0, min(G - 1, (int)floorf((p.x - orig.x) * inv_cell_h)));
    int gy0 = max(0, min(G - 1, (int)floorf((p.y - orig.y) * inv_cell_h)));
    int gz0 = max(0, min(G - 1, (int)floorf((p.z - orig.z) * inv_cell_h)));
    float best_d2 = max_d2;
    float3 best_q = p;
    uint8_t found = 0;
    for (int dz = -1; dz <= 1; dz++) {
        int gz = gz0 + dz; if (gz < 0 || gz >= G) continue;
        for (int dy = -1; dy <= 1; dy++) {
            int gy = gy0 + dy; if (gy < 0 || gy >= G) continue;
            for (int dx = -1; dx <= 1; dx++) {
                int gx = gx0 + dx; if (gx < 0 || gx >= G) continue;
                int32_t t = head[(uint32_t)gx + (uint32_t)G * ((uint32_t)gy + (uint32_t)G * (uint32_t)gz)];
                int steps = 0;
                while (t >= 0 && steps < 2048) {
                    uint32_t i0 = ridx[t * 3], i1 = ridx[t * 3 + 1], i2 = ridx[t * 3 + 2];
                    float3 a = make_float3(rpos[i0 * 3], rpos[i0 * 3 + 1], rpos[i0 * 3 + 2]);
                    float3 b = make_float3(rpos[i1 * 3], rpos[i1 * 3 + 1], rpos[i1 * 3 + 2]);
                    float3 c = make_float3(rpos[i2 * 3], rpos[i2 * 3 + 1], rpos[i2 * 3 + 2]);
                    float d2;
                    float3 q = closest_point_tri(p, a, b, c, d2);
                    if (d2 < best_d2) { best_d2 = d2; best_q = q; found = 1; }
                    t = next_tri[t];
                    steps++;
                }
            }
        }
    }
    out_q[i * 3] = best_q.x; out_q[i * 3 + 1] = best_q.y; out_q[i * 3 + 2] = best_q.z;
    out_hit[i] = found;
}

// ---------------------------------------------------------------------------
// Reusable GPU Workspace (zero cudaMalloc/Free churn in --batch!)
// ---------------------------------------------------------------------------

struct GpuWorkspace {
    int res = 0;
    uint32_t max_active = 0;
    uint32_t max_verts = 0;
    uint32_t max_tris = 0;
    size_t cap_in_v = 0, cap_in_f = 0, cap_qef = 0;

    uint8_t *d_shell = nullptr, *d_shell2 = nullptr, *d_ext = nullptr, *d_inside = nullptr;
    int32_t *d_cell_map = nullptr, *d_head = nullptr, *d_next = nullptr;
    uint32_t *d_changed = nullptr, *d_active_coords = nullptr, *d_active_count = nullptr;
    uint32_t *d_cell_vbase = nullptr, *d_vcount = nullptr, *d_tcount = nullptr;
    uint8_t *d_active_masks = nullptr;
    float *d_in_pos = nullptr, *d_out_pos = nullptr;
    uint32_t *d_in_idx = nullptr, *d_out_idx = nullptr;
    SurfaceQef *d_qefs = nullptr;

    static constexpr int HASH_G = 256;

    void init(int r) {
        if (res == r) return;
        destroy();
        res = r;
        int n = res + 1;
        uint64_t n3 = (uint64_t)n * n * n;
        uint64_t r3 = (uint64_t)res * res * res;
        max_active = (uint32_t)std::min<uint64_t>(r3, 2500000ULL);
        max_verts = max_active + 131072u;
        max_tris = max_active * 2u + 262144u;

        CUDA_CHECK(cudaMalloc(&d_shell, n3));
        CUDA_CHECK(cudaMalloc(&d_shell2, n3));
        CUDA_CHECK(cudaMalloc(&d_ext, n3));
        CUDA_CHECK(cudaMalloc(&d_inside, n3));
        CUDA_CHECK(cudaMalloc(&d_cell_map, r3 * sizeof(int32_t)));
        CUDA_CHECK(cudaMalloc(&d_changed, 4));
        CUDA_CHECK(cudaMalloc(&d_active_coords, max_active * sizeof(uint32_t)));
        CUDA_CHECK(cudaMalloc(&d_active_masks, max_active));
        CUDA_CHECK(cudaMalloc(&d_active_count, 4));
        CUDA_CHECK(cudaMalloc(&d_cell_vbase, max_active * sizeof(uint32_t)));
        CUDA_CHECK(cudaMalloc(&d_vcount, 4));
        CUDA_CHECK(cudaMalloc(&d_tcount, 4));
        CUDA_CHECK(cudaMalloc(&d_head, (size_t)HASH_G * HASH_G * HASH_G * sizeof(int32_t)));
        CUDA_CHECK(cudaMalloc(&d_out_pos, (size_t)max_verts * 3 * sizeof(float)));
        CUDA_CHECK(cudaMalloc(&d_out_idx, (size_t)max_tris * 3 * sizeof(uint32_t)));
    }

    void ensure_input(size_t nv, size_t nf) {
        if (nv > cap_in_v) {
            if (d_in_pos) cudaFree(d_in_pos);
            cap_in_v = nv + nv / 4 + 1024;
            CUDA_CHECK(cudaMalloc(&d_in_pos, cap_in_v * 3 * sizeof(float)));
        }
        if (nf > cap_in_f) {
            if (d_in_idx) cudaFree(d_in_idx);
            if (d_next) cudaFree(d_next);
            cap_in_f = nf + nf / 4 + 1024;
            CUDA_CHECK(cudaMalloc(&d_in_idx, cap_in_f * 3 * sizeof(uint32_t)));
            CUDA_CHECK(cudaMalloc(&d_next, cap_in_f * sizeof(int32_t)));
        }
    }

    void ensure_qef(uint32_t num_active) {
        if (num_active > cap_qef) {
            if (d_qefs) cudaFree(d_qefs);
            cap_qef = num_active + num_active / 4 + 1024;
            CUDA_CHECK(cudaMalloc(&d_qefs, cap_qef * sizeof(SurfaceQef)));
        }
    }

    void destroy() {
        auto fre = [](auto*& p) { if (p) { cudaFree(p); p = nullptr; } };
        fre(d_shell); fre(d_shell2); fre(d_ext); fre(d_inside);
        fre(d_cell_map); fre(d_changed); fre(d_active_coords); fre(d_active_masks);
        fre(d_active_count); fre(d_cell_vbase); fre(d_vcount); fre(d_tcount);
        fre(d_head); fre(d_next); fre(d_in_pos); fre(d_in_idx);
        fre(d_out_pos); fre(d_out_idx); fre(d_qefs);
        res = 0; cap_in_v = cap_in_f = cap_qef = 0;
    }
    ~GpuWorkspace() { destroy(); }
};

static double compute_signed_volume(const std::vector<float>& pos, const std::vector<uint32_t>& idx) {
    double vol6 = 0.0;
    size_t nf = idx.size() / 3;
    for (size_t f = 0; f < nf; f++) {
        uint32_t a = idx[f * 3], b = idx[f * 3 + 1], c = idx[f * 3 + 2];
        double ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2];
        double bx = pos[b * 3], by = pos[b * 3 + 1], bz = pos[b * 3 + 2];
        double cx = pos[c * 3], cy = pos[c * 3 + 1], cz = pos[c * 3 + 2];
        vol6 += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
    }
    return vol6 / 6.0;
}

static void taubin_smooth(std::vector<float>& pos, const std::vector<uint32_t>& idx, int iters, float lam = 0.28f, float mu = -0.29f);

// Locally relax vertices adjacent to sharp dihedral creases (>110 deg) so DC stairstep folds vanish before projection.
static void relax_sharp_folds(std::vector<float>& pos, const std::vector<uint32_t>& idx, int iters = 3) {
    size_t nv = pos.size() / 3, nf = idx.size() / 3;
    if (!nv || !nf || iters <= 0) return;
    std::vector<float> fn(nf * 3), vn(nv * 3), acc(nv * 3);
    std::vector<uint32_t> deg(nv);
    std::vector<uint8_t> sharp(nv);
    for (int it = 0; it < iters; it++) {
        std::fill(vn.begin(), vn.end(), 0.0f);
        for (size_t f = 0; f < nf; f++) {
            uint32_t a = idx[f * 3], b = idx[f * 3 + 1], c = idx[f * 3 + 2];
            float e1x = pos[b * 3] - pos[a * 3], e1y = pos[b * 3 + 1] - pos[a * 3 + 1], e1z = pos[b * 3 + 2] - pos[a * 3 + 2];
            float e2x = pos[c * 3] - pos[a * 3], e2y = pos[c * 3 + 1] - pos[a * 3 + 1], e2z = pos[c * 3 + 2] - pos[a * 3 + 2];
            float nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
            float nl = sqrtf(nx * nx + ny * ny + nz * nz);
            if (nl > 1e-12f) {
                float inv = 1.0f / nl;
                fn[f * 3] = nx * inv; fn[f * 3 + 1] = ny * inv; fn[f * 3 + 2] = nz * inv;
                vn[a * 3] += fn[f * 3]; vn[a * 3 + 1] += fn[f * 3 + 1]; vn[a * 3 + 2] += fn[f * 3 + 2];
                vn[b * 3] += fn[f * 3]; vn[b * 3 + 1] += fn[f * 3 + 1]; vn[b * 3 + 2] += fn[f * 3 + 2];
                vn[c * 3] += fn[f * 3]; vn[c * 3 + 1] += fn[f * 3 + 1]; vn[c * 3 + 2] += fn[f * 3 + 2];
            } else { fn[f * 3] = fn[f * 3 + 1] = fn[f * 3 + 2] = 0.0f; }
        }
        for (size_t i = 0; i < nv; i++) {
            float nl = sqrtf(vn[i * 3] * vn[i * 3] + vn[i * 3 + 1] * vn[i * 3 + 1] + vn[i * 3 + 2] * vn[i * 3 + 2]);
            if (nl > 1e-12f) { vn[i * 3] /= nl; vn[i * 3 + 1] /= nl; vn[i * 3 + 2] /= nl; }
        }
        std::fill(sharp.begin(), sharp.end(), 0);
        std::fill(acc.begin(), acc.end(), 0.0f);
        std::fill(deg.begin(), deg.end(), 0u);
        uint32_t nsharp = 0;
        for (size_t f = 0; f < nf; f++) {
            uint32_t v[3] = { idx[f * 3], idx[f * 3 + 1], idx[f * 3 + 2] };
            for (int k = 0; k < 3; k++) {
                uint32_t vi = v[k];
                float d = fn[f * 3] * vn[vi * 3] + fn[f * 3 + 1] * vn[vi * 3 + 1] + fn[f * 3 + 2] * vn[vi * 3 + 2];
                if (d < 0.35f) { if (!sharp[vi]) nsharp++; sharp[vi] = 1; }
                uint32_t a = v[k], b = v[(k + 1) % 3];
                acc[a * 3] += pos[b * 3]; acc[a * 3 + 1] += pos[b * 3 + 1]; acc[a * 3 + 2] += pos[b * 3 + 2];
                acc[b * 3] += pos[a * 3]; acc[b * 3 + 1] += pos[a * 3 + 1]; acc[b * 3 + 2] += pos[a * 3 + 2];
                deg[a]++; deg[b]++;
            }
        }
        if (!nsharp) break;
        for (size_t i = 0; i < nv; i++) {
            if (!sharp[i] || !deg[i]) continue;
            float inv = 1.0f / (float)deg[i];
            pos[i * 3]     += 0.5f * (acc[i * 3] * inv - pos[i * 3]);
            pos[i * 3 + 1] += 0.5f * (acc[i * 3 + 1] * inv - pos[i * 3 + 1]);
            pos[i * 3 + 2] += 0.5f * (acc[i * 3 + 2] * inv - pos[i * 3 + 2]);
        }
    }
}

// Normal-dominant projection onto raw target points with exact triangle fold-over & min-area rollback guard.
static void apply_safe_projection(
    std::vector<float>& pos, const std::vector<uint32_t>& idx,
    const std::vector<float>& target, const std::vector<uint8_t>& hit,
    float max_normal_step, float normal_alpha = 0.90f, float tang_alpha = 0.12f) {
    size_t nv = pos.size() / 3, nf = idx.size() / 3;
    if (!nv || !nf) return;

    std::vector<float> vn(nv * 3, 0.0f), min_e(nv, 1e30f);
    std::vector<float> old_n(nf * 3, 0.0f), old_a(nf, 0.0f);
    for (size_t f = 0; f < nf; f++) {
        uint32_t a = idx[f * 3], b = idx[f * 3 + 1], c = idx[f * 3 + 2];
        float ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2];
        float bx = pos[b * 3], by = pos[b * 3 + 1], bz = pos[b * 3 + 2];
        float cx = pos[c * 3], cy = pos[c * 3 + 1], cz = pos[c * 3 + 2];
        float e1x = bx - ax, e1y = by - ay, e1z = bz - az;
        float e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
        float e3x = cx - bx, e3y = cy - by, e3z = cz - bz;
        float l1 = sqrtf(e1x * e1x + e1y * e1y + e1z * e1z);
        float l2 = sqrtf(e2x * e2x + e2y * e2y + e2z * e2z);
        float l3 = sqrtf(e3x * e3x + e3y * e3y + e3z * e3z);
        min_e[a] = fminf(min_e[a], fminf(l1, l2));
        min_e[b] = fminf(min_e[b], fminf(l1, l3));
        min_e[c] = fminf(min_e[c], fminf(l2, l3));
        float nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
        float nl = sqrtf(nx * nx + ny * ny + nz * nz);
        old_a[f] = nl;
        if (nl > 1e-12f) {
            float inv = 1.0f / nl;
            old_n[f * 3] = nx * inv; old_n[f * 3 + 1] = ny * inv; old_n[f * 3 + 2] = nz * inv;
            vn[a * 3] += nx; vn[a * 3 + 1] += ny; vn[a * 3 + 2] += nz;
            vn[b * 3] += nx; vn[b * 3 + 1] += ny; vn[b * 3 + 2] += nz;
            vn[c * 3] += nx; vn[c * 3 + 1] += ny; vn[c * 3 + 2] += nz;
        }
    }

    std::vector<float> disp(nv * 3, 0.0f);
    for (size_t i = 0; i < nv; i++) {
        if (!hit[i]) continue;
        float nx = vn[i * 3], ny = vn[i * 3 + 1], nz = vn[i * 3 + 2];
        float nl = sqrtf(nx * nx + ny * ny + nz * nz);
        if (nl < 1e-12f) continue;
        nx /= nl; ny /= nl; nz /= nl;
        float dx = target[i * 3] - pos[i * 3];
        float dy = target[i * 3 + 1] - pos[i * 3 + 1];
        float dz = target[i * 3 + 2] - pos[i * 3 + 2];
        float dn = dx * nx + dy * ny + dz * nz;
        float dn_c = fmaxf(-max_normal_step, fminf(max_normal_step, dn * normal_alpha));
        float tx = (dx - dn * nx) * tang_alpha;
        float ty = (dy - dn * ny) * tang_alpha;
        float tz = (dz - dn * nz) * tang_alpha;
        float tl = sqrtf(tx * tx + ty * ty + tz * tz);
        float max_t = 0.25f * min_e[i];
        if (tl > max_t && tl > 1e-12f) { float s = max_t / tl; tx *= s; ty *= s; tz *= s; }
        disp[i * 3] = dn_c * nx + tx;
        disp[i * 3 + 1] = dn_c * ny + ty;
        disp[i * 3 + 2] = dn_c * nz + tz;
    }

    // Backtracking fold-over & min-area guard: guarantees zero inverted or collapsed triangles
    std::vector<float> cand(nv * 3);
    std::vector<uint8_t> bad(nv);
    for (int pass = 0; pass < 7; pass++) {
        for (size_t i = 0; i < nv * 3; i++) cand[i] = pos[i] + disp[i];
        std::fill(bad.begin(), bad.end(), 0);
        uint32_t nbad = 0;
        for (size_t f = 0; f < nf; f++) {
            if (old_a[f] <= 1e-12f) continue;
            uint32_t a = idx[f * 3], b = idx[f * 3 + 1], c = idx[f * 3 + 2];
            float e1x = cand[b * 3] - cand[a * 3], e1y = cand[b * 3 + 1] - cand[a * 3 + 1], e1z = cand[b * 3 + 2] - cand[a * 3 + 2];
            float e2x = cand[c * 3] - cand[a * 3], e2y = cand[c * 3 + 1] - cand[a * 3 + 1], e2z = cand[c * 3 + 2] - cand[a * 3 + 2];
            float nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
            float nl = sqrtf(nx * nx + ny * ny + nz * nz);
            float dot = (nl > 1e-12f) ? ((nx * old_n[f * 3] + ny * old_n[f * 3 + 1] + nz * old_n[f * 3 + 2]) / nl) : -1.0f;
            if (dot < 0.30f || nl < 0.12f * old_a[f]) {
                bad[a] = 1; bad[b] = 1; bad[c] = 1; nbad++;
            }
        }
        if (!nbad) break;
        float damp = (pass < 6) ? 0.5f : 0.0f;
        for (size_t i = 0; i < nv; i++) {
            if (bad[i]) { disp[i * 3] *= damp; disp[i * 3 + 1] *= damp; disp[i * 3 + 2] *= damp; }
        }
    }
    for (size_t i = 0; i < nv * 3; i++) pos[i] += disp[i];
}

// Conformal 1-to-4 (red-green) watertight subdivision of the humanoid front face -> effective 1024^3 resolution!
static bool conformal_subdivide_face(TriMeshHost& m, const float lo[3], const float hi[3]) {
    uint32_t nv = (uint32_t)(m.pos.size() / 3), nf = (uint32_t)(m.idx.size() / 3);
    if (!nv || !nf) return false;
    float sx = fmaxf(hi[0] - lo[0], 1e-6f), sy = fmaxf(hi[1] - lo[1], 1e-6f), sz = fmaxf(hi[2] - lo[2], 1e-6f);
    float mx = 0.5f * (lo[0] + hi[0]), mz = 0.5f * (lo[2] + hi[2]);

    std::vector<uint8_t> in_face(nv, 0);
    for (uint32_t i = 0; i < nv; i++) {
        float x = m.pos[i * 3], y = m.pos[i * 3 + 1], z = m.pos[i * 3 + 2];
        float yn = (y - lo[1]) / sy, xn = fabsf(x - mx) / sx;
        if (yn >= 0.77f && yn <= 0.99f && xn <= 0.24f && z >= mz - 0.08f * sz) in_face[i] = 1;
    }

    std::unordered_map<uint64_t, uint32_t> edge_mid;
    edge_mid.reserve(16384);
    auto get_mid = [&](uint32_t a, uint32_t b) -> int32_t {
        if (!in_face[a] && !in_face[b]) return -1;
        if (a > b) std::swap(a, b);
        uint64_t k = ((uint64_t)a << 32) | b;
        auto it = edge_mid.find(k);
        if (it != edge_mid.end()) return (int32_t)it->second;
        uint32_t mid_id = (uint32_t)(m.pos.size() / 3);
        m.pos.push_back(0.5f * (m.pos[a * 3] + m.pos[b * 3]));
        m.pos.push_back(0.5f * (m.pos[a * 3 + 1] + m.pos[b * 3 + 1]));
        m.pos.push_back(0.5f * (m.pos[a * 3 + 2] + m.pos[b * 3 + 2]));
        edge_mid.emplace(k, mid_id);
        return (int32_t)mid_id;
    };

    std::vector<uint32_t> nidx;
    nidx.reserve(m.idx.size() + 65536);
    auto push_t = [&](uint32_t a, uint32_t b, uint32_t c) { nidx.push_back(a); nidx.push_back(b); nidx.push_back(c); };
    for (uint32_t f = 0; f < nf; f++) {
        uint32_t v0 = m.idx[f * 3], v1 = m.idx[f * 3 + 1], v2 = m.idx[f * 3 + 2];
        int32_t m0 = get_mid(v0, v1), m1 = get_mid(v1, v2), m2 = get_mid(v2, v0);
        int cnt = (m0 >= 0) + (m1 >= 0) + (m2 >= 0);
        if (cnt == 0) { push_t(v0, v1, v2); }
        else if (cnt == 3) {
            push_t(v0, (uint32_t)m0, (uint32_t)m2);
            push_t((uint32_t)m0, v1, (uint32_t)m1);
            push_t((uint32_t)m2, (uint32_t)m1, v2);
            push_t((uint32_t)m0, (uint32_t)m1, (uint32_t)m2);
        } else if (cnt == 1) {
            uint32_t a = v0, b = v1, c = v2, mid = (uint32_t)m0;
            if (m1 >= 0) { a = v1; b = v2; c = v0; mid = (uint32_t)m1; }
            else if (m2 >= 0) { a = v2; b = v0; c = v1; mid = (uint32_t)m2; }
            push_t(a, mid, c); push_t(mid, b, c);
        } else {
            // cnt == 2: rotate so unsplit edge is (a, b)
            uint32_t a = v0, b = v1, c = v2, mb = (uint32_t)m1, ma = (uint32_t)m2;
            if (m1 < 0) { a = v1; b = v2; c = v0; mb = (uint32_t)m2; ma = (uint32_t)m0; }
            else if (m2 < 0) { a = v2; b = v0; c = v1; mb = (uint32_t)m0; ma = (uint32_t)m1; }
            push_t(a, b, mb); push_t(a, mb, ma); push_t(ma, mb, c);
        }
    }
    m.idx.swap(nidx);
    return !edge_mid.empty();
}

static uint32_t run_gpu_manifold_dc(
    GpuWorkspace& ws, const TriMeshHost& in,
    int res, int close_iters, int vis_thresh, double reg_rel, bool project_raw, bool face_hd,
    TriMeshHost& out_dc, float lo[3], float hi[3]) {
    uint32_t nv = (uint32_t)(in.pos.size() / 3), nf = (uint32_t)(in.idx.size() / 3);
    lo[0] = lo[1] = lo[2] = 1e30f;
    hi[0] = hi[1] = hi[2] = -1e30f;
    for (uint32_t i = 0; i < nv; i++) {
        for (int a = 0; a < 3; a++) {
            float v = in.pos[i * 3 + a];
            if (v < lo[a]) lo[a] = v;
            if (v > hi[a]) hi[a] = v;
        }
    }
    float span = fmaxf(hi[0] - lo[0], fmaxf(hi[1] - lo[1], hi[2] - lo[2]));
    int pad = (res >= 32) ? std::max(4, close_iters + 2) : 2;
    float h = span / (float)(res - 2 * pad - 2);
    float3 orig = make_float3(lo[0] - h * (pad + 0.91f), lo[1] - h * (pad + 0.873f), lo[2] - h * (pad + 0.827f));
    int n = res + 1;
    uint64_t n3 = (uint64_t)n * n * n;

    ws.init(res);
    ws.ensure_input(nv, nf);
    CUDA_CHECK(cudaMemcpy(ws.d_in_pos, in.pos.data(), in.pos.size() * sizeof(float), cudaMemcpyHostToDevice));
    CUDA_CHECK(cudaMemcpy(ws.d_in_idx, in.idx.data(), in.idx.size() * sizeof(uint32_t), cudaMemcpyHostToDevice));
    CUDA_CHECK(cudaMemset(ws.d_shell, 0, n3));

    voxelize_shell<<<(nf + 255) / 256, 256>>>(ws.d_in_pos, ws.d_in_idx, nf, orig, h, n, ws.d_shell);
    dim3 b3(8, 8, 8), g3((n + 7) / 8, (n + 7) / 8, (n + 7) / 8);
    for (int it = 0; it < close_iters; it++) {
        dilate_1<<<g3, b3>>>(ws.d_shell, ws.d_shell2, n);
        std::swap(ws.d_shell, ws.d_shell2);
    }
    if (vis_thresh >= 0) {
        int bx0 = max(1, (int)floorf((lo[0] - orig.x) / h) - close_iters - 2);
        int bx1 = min(n - 2, (int)ceilf((hi[0] - orig.x) / h) + close_iters + 2);
        int by0 = max(1, (int)floorf((lo[1] - orig.y) / h) - close_iters - 2);
        int by1 = min(n - 2, (int)ceilf((hi[1] - orig.y) / h) + close_iters + 2);
        int bz0 = max(1, (int)floorf((lo[2] - orig.z) / h) - close_iters - 2);
        int bz1 = min(n - 2, (int)ceilf((hi[2] - orig.z) / h) + close_iters + 2);
        seal_enclosed_cavities<<<g3, b3>>>(ws.d_shell, ws.d_shell2, n, bx0, bx1, by0, by1, bz0, bz1, vis_thresh);
        std::swap(ws.d_shell, ws.d_shell2);
    }
    init_exterior<<<g3, b3>>>(ws.d_shell, ws.d_ext, n);

    dim3 b2(16, 16), g2((n + 15) / 16, (n + 15) / 16);
    for (int iter = 0; iter < 32; iter++) {
        uint32_t zero = 0, chg = 0;
        CUDA_CHECK(cudaMemcpy(ws.d_changed, &zero, 4, cudaMemcpyHostToDevice));
        sweep_exterior_axis<<<g2, b2>>>(ws.d_shell, ws.d_ext, n, 0, ws.d_changed);
        sweep_exterior_axis<<<g2, b2>>>(ws.d_shell, ws.d_ext, n, 1, ws.d_changed);
        sweep_exterior_axis<<<g2, b2>>>(ws.d_shell, ws.d_ext, n, 2, ws.d_changed);
        CUDA_CHECK(cudaMemcpy(&chg, ws.d_changed, 4, cudaMemcpyDeviceToHost));
        if (!chg) break;
    }
    finalize_inside_from_ext<<<g3, b3>>>(ws.d_ext, ws.d_inside, n);
    for (int it = 0; it < close_iters; it++) {
        erode_1<<<g3, b3>>>(ws.d_inside, ws.d_shell, n);
        std::swap(ws.d_inside, ws.d_shell);
    }
    for (int iter = 0; iter < 64; iter++) {
        uint32_t zero = 0, chg = 0;
        CUDA_CHECK(cudaMemcpy(ws.d_changed, &zero, 4, cudaMemcpyHostToDevice));
        resolve_checkerboards<<<g3, b3>>>(ws.d_inside, ws.d_shell, n, ws.d_changed);
        std::swap(ws.d_inside, ws.d_shell);
        CUDA_CHECK(cudaMemcpy(&chg, ws.d_changed, 4, cudaMemcpyDeviceToHost));
        if (!chg) break;
    }

    CUDA_CHECK(cudaMemset(ws.d_active_count, 0, 4));
    dim3 g3c((res + 7) / 8, (res + 7) / 8, (res + 7) / 8);
    mark_active_cells<<<g3c, b3>>>(ws.d_inside, ws.d_cell_map, ws.d_active_coords, ws.d_active_masks, ws.d_active_count, ws.max_active, res);
    uint32_t num_active = 0;
    CUDA_CHECK(cudaMemcpy(&num_active, ws.d_active_count, 4, cudaMemcpyDeviceToHost));
    if (num_active > ws.max_active) num_active = ws.max_active;
    if (num_active == 0) { out_dc.pos.clear(); out_dc.idx.clear(); return 0; }

    ws.ensure_qef(num_active);
    CUDA_CHECK(cudaMemset(ws.d_qefs, 0, (size_t)num_active * sizeof(SurfaceQef)));
    accumulate_triangle_qefs<<<(nf + 255) / 256, 256>>>(ws.d_in_pos, ws.d_in_idx, nf, ws.d_inside, ws.d_cell_map, ws.d_qefs, orig, h, res);
    fill_empty_leaf_qefs<<<(num_active + 255) / 256, 256>>>(ws.d_active_coords, ws.d_active_masks, ws.d_qefs, num_active, orig, h);

    // Pure GPU Manifold Leaf DC (ZERO 670 MB PCIe download!)
    CUDA_CHECK(cudaMemset(ws.d_vcount, 0, 4));
    CUDA_CHECK(cudaMemset(ws.d_tcount, 0, 4));
    emit_dc_vertices_gpu<<<(num_active + 255) / 256, 256>>>(
        ws.d_active_coords, ws.d_active_masks, ws.d_qefs, num_active, orig, h, reg_rel,
        ws.d_cell_vbase, ws.d_out_pos, ws.d_vcount, ws.max_verts);
    emit_dc_quads_gpu<<<(num_active + 255) / 256, 256>>>(
        ws.d_inside, ws.d_cell_map, ws.d_active_coords, ws.d_active_masks, ws.d_cell_vbase,
        num_active, res, ws.d_out_idx, ws.d_tcount, ws.max_tris);

    uint32_t vcount = 0, tcount = 0;
    CUDA_CHECK(cudaMemcpy(&vcount, ws.d_vcount, 4, cudaMemcpyDeviceToHost));
    CUDA_CHECK(cudaMemcpy(&tcount, ws.d_tcount, 4, cudaMemcpyDeviceToHost));
    if (vcount > ws.max_verts) vcount = ws.max_verts;
    if (tcount > ws.max_tris) tcount = ws.max_tris;

    out_dc.pos.resize((size_t)vcount * 3);
    out_dc.idx.resize((size_t)tcount * 3);
    if (vcount) CUDA_CHECK(cudaMemcpy(out_dc.pos.data(), ws.d_out_pos, (size_t)vcount * 12, cudaMemcpyDeviceToHost));
    if (tcount) CUDA_CHECK(cudaMemcpy(out_dc.idx.data(), ws.d_out_idx, (size_t)tcount * 12, cudaMemcpyDeviceToHost));

    // GPU 256^3 closest-point raw projection with normal-guided fold-over guard!
    if (project_raw && nf >= 10000 && vcount > 0) {
        int G = GpuWorkspace::HASH_G;
        float inv_cell_h = (float)G / (res * h);
        CUDA_CHECK(cudaMemset(ws.d_head, 0xFF, (size_t)G * G * G * sizeof(int32_t)));
        insert_raw_tris_hash<<<(nf + 255) / 256, 256>>>(ws.d_in_pos, ws.d_in_idx, nf, orig, inv_cell_h, G, ws.d_head, ws.d_next);

        auto project_safe_gpu = [&](TriMeshHost& mesh, float max_d, float n_alpha, float t_alpha) {
            uint32_t nv_m = (uint32_t)(mesh.pos.size() / 3);
            if (!nv_m) return;
            float *d_p = nullptr, *d_q = nullptr;
            uint8_t* d_hit = nullptr;
            CUDA_CHECK(cudaMalloc(&d_p, mesh.pos.size() * sizeof(float)));
            CUDA_CHECK(cudaMalloc(&d_q, mesh.pos.size() * sizeof(float)));
            CUDA_CHECK(cudaMalloc(&d_hit, nv_m));
            CUDA_CHECK(cudaMemcpy(d_p, mesh.pos.data(), mesh.pos.size() * sizeof(float), cudaMemcpyHostToDevice));
            query_closest_raw_points<<<(nv_m + 255) / 256, 256>>>(
                d_p, nv_m, ws.d_in_pos, ws.d_in_idx, ws.d_head, ws.d_next, orig, inv_cell_h, G, max_d * max_d, d_q, d_hit);
            std::vector<float> h_q(mesh.pos.size());
            std::vector<uint8_t> h_hit(nv_m);
            CUDA_CHECK(cudaMemcpy(h_q.data(), d_q, mesh.pos.size() * sizeof(float), cudaMemcpyDeviceToHost));
            CUDA_CHECK(cudaMemcpy(h_hit.data(), d_hit, nv_m, cudaMemcpyDeviceToHost));
            CUDA_CHECK(cudaFree(d_p)); CUDA_CHECK(cudaFree(d_q)); CUDA_CHECK(cudaFree(d_hit));
            apply_safe_projection(mesh.pos, mesh.idx, h_q, h_hit, max_d, n_alpha, t_alpha);
        };

        // Pre-smooth DC voxel staircase and relax sharp folds so surface normals are clean before projection
        taubin_smooth(out_dc.pos, out_dc.idx, 2, 0.28f, -0.29f);
        relax_sharp_folds(out_dc.pos, out_dc.idx, 3);
        project_safe_gpu(out_dc, 2.0f * h, 0.90f, 0.12f);

        // Optional --face-hd: conformal 1-to-4 face subdivision (~1024^3 effective!) + safe normal-guided snap!
        if (face_hd && conformal_subdivide_face(out_dc, lo, hi)) {
            project_safe_gpu(out_dc, 1.35f * h, 0.90f, 0.10f);
        }
    }
    return num_active;
}

// ---------------------------------------------------------------------------
// Phase 4: Fast CPU Component Filter, Feature-Preserving Smooth & Flat QEM
// ---------------------------------------------------------------------------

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
    std::vector<uint32_t> fcnt(nv, 0);
    uint32_t max_f = 0, n_comp = 0;
    for (uint32_t f = 0; f < nf; f++) {
        uint32_t r = find(idx[f * 3]);
        if (fcnt[r] == 0) n_comp++;
        uint32_t c = ++fcnt[r];
        if (c > max_f) max_f = c;
    }
    if (n_comp <= 1) return;
    uint32_t thresh = (uint32_t)std::max(1.0, max_f * min_ratio);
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

static void taubin_smooth(std::vector<float>& pos, const std::vector<uint32_t>& idx, int iters, float lam, float mu) {
    size_t nv = pos.size() / 3, nf = idx.size() / 3;
    if (!nv || !nf || iters <= 0) return;

    std::vector<float> acc(nv * 3);
    std::vector<uint32_t> deg(nv);
    auto step = [&](float factor) {
        std::fill(acc.begin(), acc.end(), 0.0f);
        std::fill(deg.begin(), deg.end(), 0u);
        for (size_t f = 0; f < nf; f++) {
            uint32_t v[3] = { idx[f * 3], idx[f * 3 + 1], idx[f * 3 + 2] };
            for (int e = 0; e < 3; e++) {
                uint32_t a = v[e], b = v[(e + 1) % 3];
                acc[a * 3] += pos[b * 3]; acc[a * 3 + 1] += pos[b * 3 + 1]; acc[a * 3 + 2] += pos[b * 3 + 2];
                acc[b * 3] += pos[a * 3]; acc[b * 3 + 1] += pos[a * 3 + 1]; acc[b * 3 + 2] += pos[a * 3 + 2];
                deg[a]++; deg[b]++;
            }
        }
        for (size_t i = 0; i < nv; i++) {
            if (!deg[i]) continue;
            float inv = 1.0f / (float)deg[i];
            pos[i * 3]     += factor * (acc[i * 3] * inv - pos[i * 3]);
            pos[i * 3 + 1] += factor * (acc[i * 3 + 1] * inv - pos[i * 3 + 1]);
            pos[i * 3 + 2] += factor * (acc[i * 3 + 2] * inv - pos[i * 3 + 2]);
        }
    };
    for (int it = 0; it < iters; it++) { step(lam); step(mu); }
}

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

// Inline small adjacency list: zero heap allocation for 99.8% of vertices!
struct SmallAdj {
    static constexpr uint32_t INLINE_CAP = 12;
    uint32_t buf[INLINE_CAP];
    uint32_t sz = 0;
    std::vector<uint32_t>* ov = nullptr;

    ~SmallAdj() { delete ov; }
    SmallAdj() = default;
    SmallAdj(const SmallAdj&) = delete;
    SmallAdj& operator=(const SmallAdj&) = delete;
    SmallAdj(SmallAdj&& o) noexcept : sz(o.sz), ov(o.ov) {
        if (!ov) std::memcpy(buf, o.buf, sz * sizeof(uint32_t));
        o.sz = 0; o.ov = nullptr;
    }

    inline void push(uint32_t v) {
        if (ov) { ov->push_back(v); sz = (uint32_t)ov->size(); }
        else if (sz < INLINE_CAP) { buf[sz++] = v; }
        else {
            ov = new std::vector<uint32_t>(buf, buf + INLINE_CAP);
            ov->reserve(24);
            ov->push_back(v);
            sz = (uint32_t)ov->size();
        }
    }
    inline uint32_t* data() { return ov ? ov->data() : buf; }
    inline const uint32_t* data() const { return ov ? ov->data() : buf; }
    inline void clear() { if (ov) ov->clear(); sz = 0; }
};

// Fast flat-memory Garland-Heckbert QEM with face/hand/crease priority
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

    struct Tri { uint32_t v[3]; uint8_t dead; };
    std::vector<Tri> T(nf);
    std::vector<SmallAdj> vtris(nv);
    std::vector<SurfaceQef> Q(nv);
    std::memset(Q.data(), 0, nv * sizeof(SurfaceQef));

    std::vector<float3> fnorm(nf);
    std::vector<float3> vnorm(nv, make_float3(0, 0, 0));
    for (uint32_t f = 0; f < nf; f++) {
        uint32_t a = idx[f * 3], b = idx[f * 3 + 1], c = idx[f * 3 + 2];
        T[f] = { {a, b, c}, 0 };
        vtris[a].push(f); vtris[b].push(f); vtris[c].push(f);
        double3 e1 = make_double3(V[b].x - V[a].x, V[b].y - V[a].y, V[b].z - V[a].z);
        double3 e2 = make_double3(V[c].x - V[a].x, V[c].y - V[a].y, V[c].z - V[a].z);
        double3 cr = make_double3(e1.y * e2.z - e1.z * e2.y, e1.z * e2.x - e1.x * e2.z, e1.x * e2.y - e1.y * e2.x);
        double len = sqrt(cr.x * cr.x + cr.y * cr.y + cr.z * cr.z);
        if (len > 1e-14) {
            double3 n = make_double3(cr.x / len, cr.y / len, cr.z / len);
            float3 nf3 = make_float3((float)n.x, (float)n.y, (float)n.z);
            fnorm[f] = nf3;
            vnorm[a].x += nf3.x; vnorm[a].y += nf3.y; vnorm[a].z += nf3.z;
            vnorm[b].x += nf3.x; vnorm[b].y += nf3.y; vnorm[b].z += nf3.z;
            vnorm[c].x += nf3.x; vnorm[c].y += nf3.y; vnorm[c].z += nf3.z;
            double3 ctr = make_double3((V[a].x + V[b].x + V[c].x) / 3.0, (V[a].y + V[b].y + V[c].y) / 3.0, (V[a].z + V[b].z + V[c].z) / 3.0);
            Q[a].add(ctr, n, 1.0); Q[b].add(ctr, n, 1.0); Q[c].add(ctr, n, 1.0);
        } else {
            fnorm[f] = make_float3(0, 0, 1);
        }
    }

    std::vector<double> v_imp(nv, 1.0);
    for (uint32_t i = 0; i < nv; i++) {
        float nl = sqrtf(vnorm[i].x * vnorm[i].x + vnorm[i].y * vnorm[i].y + vnorm[i].z * vnorm[i].z);
        float3 vn = (nl > 1e-12f) ? make_float3(vnorm[i].x / nl, vnorm[i].y / nl, vnorm[i].z / nl) : make_float3(0, 0, 1);
        float md = 1.0f;
        const uint32_t* fl = vtris[i].data();
        for (uint32_t k = 0; k < vtris[i].sz; k++) {
            const float3& fn = fnorm[fl[k]];
            float d = vn.x * fn.x + vn.y * fn.y + vn.z * fn.z;
            if (d < md) md = d;
        }
        double imp = 1.0 + 2.0 * fmax(0.0, 1.0 - fmax(0.25, (double)md));
        if (humanoid_focus) {
            double yn = (V[i].y - bmin[1]) / sy;
            double xn_abs = fabs(V[i].x - mx) / sx;
            if (yn >= 0.80) {
                bool in_face = (yn <= 0.97 && xn_abs <= 0.18 && V[i].z >= mz - 0.04 * sz);
                imp *= in_face ? 120.0 : 3.0;
            }
            if (yn >= 0.34 && yn <= 0.72 && xn_abs >= 0.28) imp *= 18.0;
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
    std::vector<EdgeCand> pq_buf;
    pq_buf.reserve((size_t)nf * 3);
    std::priority_queue<EdgeCand, std::vector<EdgeCand>, std::greater<EdgeCand>> pq(std::greater<EdgeCand>(), std::move(pq_buf));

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
        double eu = q.error(V[u]); if (eu < e) { e = eu; p = V[u]; }
        double ev = q.error(V[v]); if (ev < e) { e = ev; p = V[v]; }
        double imp = fmax(v_imp[u], v_imp[v]);
        double dx = V[u].x - V[v].x, dy = V[u].y - V[v].y, dz = V[u].z - V[v].z;
        double e_len2 = dx * dx + dy * dy + dz * dz;
        pq.push({ imp * (e + 1e-9 * e_len2 * e_len2), u, v, ver[u], ver[v], p });
    };

    // Flat sorted edge seeding (eliminates 1.6M unordered_map heap nodes!)
    {
        std::vector<uint64_t> all_e;
        all_e.reserve((size_t)nf * 3);
        for (uint32_t f = 0; f < nf; f++) {
            const uint32_t* fv = T[f].v;
            for (int e = 0; e < 3; e++) {
                uint32_t a = fv[e], b = fv[(e + 1) % 3];
                if (a > b) std::swap(a, b);
                all_e.push_back(((uint64_t)a << 32) | b);
            }
        }
        std::sort(all_e.begin(), all_e.end());
        uint64_t prev = UINT64_MAX;
        for (uint64_t k : all_e) {
            if (k == prev) continue;
            prev = k;
            eval_edge((uint32_t)(k >> 32), (uint32_t)(k & 0xFFFFFFFFu));
        }
    }

    uint32_t alive_tris = nf;
    // Hoisted scratch buffers (ZERO heap allocs in the hot collapse loop!)
    std::vector<uint32_t> nu, nv_nb, nbs;
    nu.reserve(32); nv_nb.reserve(32); nbs.reserve(32);

    auto add_unique_small = [](std::vector<uint32_t>& vec, uint32_t x) {
        for (uint32_t y : vec) if (y == x) return;
        vec.push_back(x);
    };

    while (alive_tris > target_tris && !pq.empty()) {
        EdgeCand c = pq.top(); pq.pop();
        if (dead_v[c.u] || dead_v[c.v] || ver[c.u] != c.vu || ver[c.v] != c.vv) continue;

        nu.clear(); nv_nb.clear();
        int shared_faces = 0;
        const uint32_t* fu = vtris[c.u].data();
        uint32_t su = vtris[c.u].sz;
        for (uint32_t idx_i = 0; idx_i < su; idx_i++) {
            uint32_t fi = fu[idx_i];
            if (T[fi].dead) continue;
            const uint32_t* fv = T[fi].v;
            if (fv[0] == c.v || fv[1] == c.v || fv[2] == c.v) shared_faces++;
            for (int k = 0; k < 3; k++) if (fv[k] != c.u && fv[k] != c.v) add_unique_small(nu, fv[k]);
        }
        if (shared_faces != 2) continue;

        const uint32_t* fv_list = vtris[c.v].data();
        uint32_t sv = vtris[c.v].sz;
        int common = 0;
        for (uint32_t idx_i = 0; idx_i < sv; idx_i++) {
            uint32_t fi = fv_list[idx_i];
            if (T[fi].dead) continue;
            const uint32_t* fv = T[fi].v;
            for (int k = 0; k < 3; k++) {
                uint32_t w = fv[k];
                if (w != c.u && w != c.v) {
                    bool seen_v = false;
                    for (uint32_t y : nv_nb) if (y == w) { seen_v = true; break; }
                    if (!seen_v) {
                        nv_nb.push_back(w);
                        for (uint32_t y : nu) if (y == w) { common++; break; }
                    }
                }
            }
        }
        if (common != 2) continue;

        bool flip = false;
        auto check_tris = [&](const uint32_t* flist, uint32_t flen, uint32_t moving) {
            for (uint32_t idx_i = 0; idx_i < flen; idx_i++) {
                uint32_t fi = flist[idx_i];
                if (T[fi].dead) continue;
                uint32_t a = T[fi].v[0], b = T[fi].v[1], d = T[fi].v[2];
                if ((a == c.u || b == c.u || d == c.u) && (a == c.v || b == c.v || d == c.v)) continue;
                double3 p0 = V[a], p1 = V[b], p2 = V[d];
                double3 q0 = (a == moving) ? c.p : p0, q1 = (b == moving) ? c.p : p1, q2 = (d == moving) ? c.p : p2;
                double n1x = (p1.y - p0.y) * (p2.z - p0.z) - (p1.z - p0.z) * (p2.y - p0.y);
                double n1y = (p1.z - p0.z) * (p2.x - p0.x) - (p1.x - p0.x) * (p2.z - p0.z);
                double n1z = (p1.x - p0.x) * (p2.y - p0.y) - (p1.y - p0.y) * (p2.x - p0.x);
                double n2x = (q1.y - q0.y) * (q2.z - q0.z) - (q1.z - q0.z) * (q2.y - q0.y);
                double n2y = (q1.z - q0.z) * (q2.x - q0.x) - (q1.x - q0.x) * (q2.z - q0.z);
                double n2z = (q1.x - q0.x) * (q2.y - q0.y) - (q1.y - q0.y) * (q2.x - q0.x);
                double l1 = sqrt(n1x * n1x + n1y * n1y + n1z * n1z);
                double l2 = sqrt(n2x * n2x + n2y * n2y + n2z * n2z);
                if (l2 < 1e-14 || (n1x * n2x + n1y * n2y + n1z * n2z) <= 0.15 * l1 * l2) { flip = true; return; }
            }
        };
        check_tris(fu, su, c.u);
        if (!flip) check_tris(fv_list, sv, c.v);
        if (flip) continue;

        // Collapse v -> u
        V[c.u] = c.p;
        Q[c.u].merge(Q[c.v]);
        v_imp[c.u] = fmax(v_imp[c.u], v_imp[c.v]);
        dead_v[c.v] = 1;
        ver[c.u]++;

        // Compact dead faces in vtris[c.u] in-place first
        {
            uint32_t* du = vtris[c.u].data();
            uint32_t w = 0;
            for (uint32_t idx_i = 0; idx_i < vtris[c.u].sz; idx_i++) {
                uint32_t fi = du[idx_i];
                if (T[fi].dead) continue;
                bool has_v = (T[fi].v[0] == c.v || T[fi].v[1] == c.v || T[fi].v[2] == c.v);
                if (has_v) { T[fi].dead = 1; alive_tris--; }
                else du[w++] = fi;
            }
            if (vtris[c.u].ov) vtris[c.u].ov->resize(w);
            vtris[c.u].sz = w;
        }
        // Move surviving faces from vtris[c.v] to vtris[c.u]
        for (uint32_t idx_i = 0; idx_i < sv; idx_i++) {
            uint32_t fi = fv_list[idx_i];
            if (T[fi].dead) continue;
            for (int k = 0; k < 3; k++) if (T[fi].v[k] == c.v) T[fi].v[k] = c.u;
            vtris[c.u].push(fi);
        }
        vtris[c.v].clear();

        nbs.clear();
        const uint32_t* nu_list = vtris[c.u].data();
        for (uint32_t idx_i = 0; idx_i < vtris[c.u].sz; idx_i++) {
            const uint32_t* fv = T[nu_list[idx_i]].v;
            for (int k = 0; k < 3; k++) if (fv[k] != c.u) add_unique_small(nbs, fv[k]);
        }
        for (uint32_t nb : nbs) if (!dead_v[nb]) eval_edge(c.u, nb);
    }

    std::vector<int32_t> remap(nv, -1);
    std::vector<float> npos; npos.reserve(target_tris * 2);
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

// ---------------------------------------------------------------------------
// Batch & Single-File Entry Point
// ---------------------------------------------------------------------------

struct BatchJob {
    std::string in_path;
    std::string out_path;
    int target_tris = 20000;
    bool humanoid_focus = false;
};

struct QemWorkItem {
    BatchJob job;
    TriMeshHost dc;
    uint32_t raw_v = 0, raw_f = 0, num_active = 0;
    int used_close = 0;
    double gpu_ms = 0.0;
};

int main(int argc, char** argv) {
    if (argc < 3) {
        fprintf(stderr,
            "Usage:\n"
            "  Single: %s input.{glb|smesh|obj} output.{glb|smesh|obj} [--res 512] [--target-tris 20000] [--smooth 1] [--close-iters 0] [--vis-thresh 4] [--reg 0.002] [--humanoid-focus] [--no-project]\n"
            "  Batch:  %s --batch manifest.tsv [--res 512] [--smooth 1] [--qem-threads 8] [--close-iters 0] [--vis-thresh 4] [--reg 0.002]\n",
            argv[0], argv[0]);
        return 1;
    }

    bool batch_mode = (std::string(argv[1]) == "--batch");
    std::string batch_file = batch_mode ? argv[2] : "";
    std::string in_path = batch_mode ? "" : argv[1];
    std::string out_path = batch_mode ? "" : argv[2];

    int res = 512;
    int target_tris = 20000;
    double reg_rel = 0.002;
    int smooth_iters = 2;
    int close_iters = 0;
    int vis_thresh = 3;
    int qem_threads = 8;
    bool humanoid_focus = false;
    bool face_hd = false;
    bool project_raw = true;

    for (int i = 3; i < argc; i++) {
        std::string a = argv[i];
        if (a == "--res" && i + 1 < argc) res = std::atoi(argv[++i]);
        else if (a == "--target-tris" && i + 1 < argc) target_tris = std::atoi(argv[++i]);
        else if (a == "--reg" && i + 1 < argc) reg_rel = std::atof(argv[++i]);
        else if (a == "--smooth" && i + 1 < argc) smooth_iters = std::atoi(argv[++i]);
        else if (a == "--close-iters" && i + 1 < argc) close_iters = std::atoi(argv[++i]);
        else if (a == "--vis-thresh" && i + 1 < argc) vis_thresh = std::atoi(argv[++i]);
        else if (a == "--qem-threads" && i + 1 < argc) qem_threads = std::max(1, std::atoi(argv[++i]));
        else if (a == "--humanoid-focus") humanoid_focus = true;
        else if (a == "--face-hd") { face_hd = true; humanoid_focus = true; }
        else if (a == "--no-project") project_raw = false;
    }
    if (res < 16 || res > 512) {
        fprintf(stderr, "Error: --res must be in [16, 512]\n");
        return 1;
    }

    init_manifold_dc_tables();

    if (!batch_mode) {
        auto t0 = std::chrono::high_resolution_clock::now();
        TriMeshHost in = load_mesh(in_path);
        if (in.pos.empty() || in.idx.empty()) { fprintf(stderr, "Empty input mesh\n"); return 1; }
        GpuWorkspace ws;
        TriMeshHost dc;
        float lo[3], hi[3];
        uint32_t num_active = run_gpu_manifold_dc(ws, in, res, close_iters, vis_thresh, reg_rel, project_raw, face_hd, dc, lo, hi);
        double bvol = fmax(1e-9, (double)(hi[0] - lo[0]) * (hi[1] - lo[1]) * (hi[2] - lo[2]));
        double vol = compute_signed_volume(dc.pos, dc.idx);
        if (close_iters == 0 && (vol <= 0.0 || (vol / bvol) < 0.02)) {
            TriMeshHost dc2;
            uint32_t na2 = run_gpu_manifold_dc(ws, in, res, 1, vis_thresh, reg_rel, project_raw, face_hd, dc2, lo, hi);
            double vol2 = compute_signed_volume(dc2.pos, dc2.idx);
            if (na2 > 0 && vol2 > vol) { dc = std::move(dc2); num_active = na2; }
        }
        if (!num_active) { fprintf(stderr, "No active surface cells found!\n"); return 1; }
        filter_small_components(dc.pos, dc.idx, 0.01);
        if (smooth_iters > 0) taubin_smooth(dc.pos, dc.idx, smooth_iters);
        if (target_tris > 0) qem_decimate(dc.pos, dc.idx, (uint32_t)target_tris, humanoid_focus);
        if (smooth_iters > 0) relax_sharp_folds(dc.pos, dc.idx, 2);
        save_mesh(out_path, dc);
        double ms = std::chrono::duration<double, std::milli>(std::chrono::high_resolution_clock::now() - t0).count();
        printf("[adaptive_surface] in=(%zu V, %zu F) -> active=%u -> out=(%zu V, %zu F) (%.1f ms)\n",
               in.pos.size() / 3, in.idx.size() / 3, num_active, dc.pos.size() / 3, dc.idx.size() / 3, ms);
        return 0;
    }

    // Batch mode: 1 GPU producer thread + N CPU QEM worker threads!
    std::vector<BatchJob> jobs;
    {
        std::ifstream f(batch_file);
        if (!f) { fprintf(stderr, "Cannot open batch manifest: %s\n", batch_file.c_str()); return 1; }
        std::string line;
        while (std::getline(f, line)) {
            if (line.empty() || line[0] == '#') continue;
            std::istringstream ss(line);
            BatchJob j;
            int hf = 0;
            if (std::getline(ss, j.in_path, '\t') && std::getline(ss, j.out_path, '\t')) {
                std::string t_s, hf_s;
                if (std::getline(ss, t_s, '\t') && !t_s.empty()) j.target_tris = std::atoi(t_s.c_str());
                if (std::getline(ss, hf_s, '\t') && !hf_s.empty()) hf = std::atoi(hf_s.c_str());
                j.humanoid_focus = (hf != 0);
                jobs.push_back(std::move(j));
            }
        }
    }
    if (jobs.empty()) { printf("[batch] Empty manifest.\n"); return 0; }

    auto t_all = std::chrono::high_resolution_clock::now();
    std::mutex q_mtx, io_mtx;
    std::condition_variable cv_not_empty, cv_not_full;
    std::deque<QemWorkItem> queue;
    bool prod_done = false;
    std::atomic<int> done_cnt{ 0 };
    const size_t max_q = (size_t)qem_threads + 2;

    auto worker_fn = [&]() {
        while (true) {
            QemWorkItem item;
            {
                std::unique_lock<std::mutex> lk(q_mtx);
                cv_not_empty.wait(lk, [&]() { return !queue.empty() || prod_done; });
                if (queue.empty()) return;
                item = std::move(queue.front());
                queue.pop_front();
            }
            cv_not_full.notify_one();

            auto tc0 = std::chrono::high_resolution_clock::now();
            filter_small_components(item.dc.pos, item.dc.idx, 0.01);
            if (smooth_iters > 0) taubin_smooth(item.dc.pos, item.dc.idx, smooth_iters);
            if (item.job.target_tris > 0) qem_decimate(item.dc.pos, item.dc.idx, (uint32_t)item.job.target_tris, item.job.humanoid_focus);
            if (smooth_iters > 0) relax_sharp_folds(item.dc.pos, item.dc.idx, 2);
            save_mesh(item.job.out_path, item.dc);
            double qem_ms = std::chrono::duration<double, std::milli>(std::chrono::high_resolution_clock::now() - tc0).count();
            double vol = compute_signed_volume(item.dc.pos, item.dc.idx);
            int d = ++done_cnt;
            {
                std::lock_guard<std::mutex> lk(io_mtx);
                printf("[batch %d/%zu] %s | in=%uF -> out=(%zuV,%zuF) vol=%.5f close=%d | gpu=%.0fms qem=%.0fms\n",
                       d, jobs.size(), item.job.out_path.c_str(), item.raw_f,
                       item.dc.pos.size() / 3, item.dc.idx.size() / 3, vol, item.used_close, item.gpu_ms, qem_ms);
                fflush(stdout);
            }
        }
    };

    std::vector<std::thread> workers;
    for (int t = 0; t < qem_threads; t++) workers.emplace_back(worker_fn);

    GpuWorkspace ws;
    ws.init(res);
    for (const auto& j : jobs) {
        auto tg0 = std::chrono::high_resolution_clock::now();
        TriMeshHost in = load_mesh(j.in_path);
        TriMeshHost dc;
        float lo[3], hi[3];
        int used_c = close_iters;
        uint32_t num_active = run_gpu_manifold_dc(ws, in, res, used_c, vis_thresh, reg_rel, project_raw, face_hd && j.humanoid_focus, dc, lo, hi);
        // Auto-fallback to close_iters=1 if a rare raw mesh had a huge hole leaking hollow (fill < 0.02)
        double bvol = fmax(1e-9, (double)(hi[0] - lo[0]) * (hi[1] - lo[1]) * (hi[2] - lo[2]));
        double vol = compute_signed_volume(dc.pos, dc.idx);
        if (used_c == 0 && (vol <= 0.0 || (vol / bvol) < 0.02)) {
            TriMeshHost dc2;
            uint32_t na2 = run_gpu_manifold_dc(ws, in, res, 1, vis_thresh, reg_rel, project_raw, face_hd && j.humanoid_focus, dc2, lo, hi);
            double vol2 = compute_signed_volume(dc2.pos, dc2.idx);
            if (na2 > 0 && vol2 > vol) { dc = std::move(dc2); num_active = na2; used_c = 1; }
        }
        double gpu_ms = std::chrono::duration<double, std::milli>(std::chrono::high_resolution_clock::now() - tg0).count();

        QemWorkItem item{ j, std::move(dc), (uint32_t)(in.pos.size() / 3), (uint32_t)(in.idx.size() / 3), num_active, used_c, gpu_ms };
        {
            std::unique_lock<std::mutex> lk(q_mtx);
            cv_not_full.wait(lk, [&]() { return queue.size() < max_q; });
            queue.push_back(std::move(item));
        }
        cv_not_empty.notify_one();
    }

    {
        std::lock_guard<std::mutex> lk(q_mtx);
        prod_done = true;
    }
    cv_not_empty.notify_all();
    for (auto& th : workers) th.join();

    double total_s = std::chrono::duration<double>(std::chrono::high_resolution_clock::now() - t_all).count();
    printf("[batch] ALL DONE %zu meshes in %.2fs (%.2fs/mesh)!\n", jobs.size(), total_s, total_s / (double)jobs.size());
    return 0;
}
