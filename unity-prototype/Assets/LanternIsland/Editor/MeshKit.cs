using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace LanternIsland.EditorTools
{
    /// <summary>Small helpers that build meshes from code.</summary>
    public class MeshBuilder
    {
        readonly List<Vector3> verts = new List<Vector3>();
        readonly List<int> tris = new List<int>();
        readonly List<Color> colors = new List<Color>();
        readonly Dictionary<(int, int, int, int), int> weld = new Dictionary<(int, int, int, int), int>();

        /// <summary>Vertices are shared (smooth) only inside the same group.</summary>
        public int group;
        public Color color = Color.white;

        int V(Vector3 p)
        {
            var key = (Mathf.RoundToInt(p.x * 1000f), Mathf.RoundToInt(p.y * 1000f), Mathf.RoundToInt(p.z * 1000f), group);
            if (weld.TryGetValue(key, out int i)) return i;
            i = verts.Count;
            verts.Add(p);
            colors.Add(color);
            weld[key] = i;
            return i;
        }

        /// <summary>Adds a triangle whose front side faces away from (or toward) refPoint.</summary>
        public void Tri(Vector3 a, Vector3 b, Vector3 c, Vector3 refPoint, bool faceAway = true)
        {
            Vector3 n = Vector3.Cross(b - a, c - a);
            if (n.sqrMagnitude < 1e-10f) return;
            bool flip = Vector3.Dot(n, (a + b + c) / 3f - refPoint) < 0f;
            if (!faceAway) flip = !flip;
            int ia = V(a), ib = V(b), ic = V(c);
            if (flip) { tris.Add(ia); tris.Add(ic); tris.Add(ib); }
            else { tris.Add(ia); tris.Add(ib); tris.Add(ic); }
        }

        public void Quad(Vector3 a, Vector3 b, Vector3 c, Vector3 d, Vector3 refPoint, bool faceAway = true)
        {
            Tri(a, b, c, refPoint, faceAway);
            Tri(a, c, d, refPoint, faceAway);
        }

        public Mesh ToMesh(string name)
        {
            var m = new Mesh { name = name };
            if (verts.Count > 65000) m.indexFormat = IndexFormat.UInt32;
            m.SetVertices(verts);
            m.SetColors(colors);
            m.SetTriangles(tris, 0);
            m.RecalculateNormals();
            m.RecalculateBounds();
            return m;
        }
    }

    public static class MeshKit
    {
        /// <summary>Surface of revolution around Y. profile = (radius, height) from bottom to top.</summary>
        public static Mesh Lathe(string name, Vector2[] profile, int segments)
        {
            int n = profile.Length;
            var v = new List<Vector3>();
            var nr = new List<Vector3>();
            var uv = new List<Vector2>();
            var t = new List<int>();
            for (int i = 0; i < n; i++)
            {
                Vector2 prev = profile[Mathf.Max(0, i - 1)], next = profile[Mathf.Min(n - 1, i + 1)];
                Vector2 tan = next - prev;
                Vector2 n2 = new Vector2(tan.y, -tan.x).normalized;
                for (int j = 0; j <= segments; j++)
                {
                    float a = j / (float)segments * Mathf.PI * 2f;
                    float cs = Mathf.Cos(a), sn = Mathf.Sin(a);
                    v.Add(new Vector3(cs * profile[i].x, profile[i].y, sn * profile[i].x));
                    nr.Add(new Vector3(cs * n2.x, n2.y, sn * n2.x).normalized);
                    uv.Add(new Vector2(j / (float)segments, i / (float)(n - 1)));
                }
            }
            int row = segments + 1;
            for (int i = 0; i < n - 1; i++)
                for (int j = 0; j < segments; j++)
                {
                    int a = i * row + j, b = (i + 1) * row + j, c = i * row + j + 1, d = (i + 1) * row + j + 1;
                    t.Add(a); t.Add(b); t.Add(c);
                    t.Add(c); t.Add(b); t.Add(d);
                }
            var m = new Mesh { name = name };
            m.SetVertices(v);
            m.SetNormals(nr);
            m.SetUVs(0, uv);
            m.SetTriangles(t, 0);
            m.RecalculateBounds();
            return m;
        }

        /// <summary>Lathe whose axis points along +Z instead of +Y (used for the light beams).</summary>
        public static Mesh LatheZ(string name, Vector2[] profile, int segments)
        {
            var m = Lathe(name, profile, segments);
            var rot = Quaternion.Euler(90f, 0f, 0f);
            var v = m.vertices; var nr = m.normals;
            for (int i = 0; i < v.Length; i++) { v[i] = rot * v[i]; nr[i] = rot * nr[i]; }
            m.vertices = v; m.normals = nr;
            m.RecalculateBounds();
            return m;
        }

        /// <summary>Round sphere of radius 1. Lumpy when bumpiness > 0 (rocks, tree crowns).</summary>
        public static Mesh Blob(string name, int subdivisions, float bumpiness, float frequency, float seed, float flattenBelow = -10f)
        {
            float g = (1f + Mathf.Sqrt(5f)) / 2f;
            var p = new List<Vector3>
            {
                new Vector3(-1, g, 0), new Vector3(1, g, 0), new Vector3(-1, -g, 0), new Vector3(1, -g, 0),
                new Vector3(0, -1, g), new Vector3(0, 1, g), new Vector3(0, -1, -g), new Vector3(0, 1, -g),
                new Vector3(g, 0, -1), new Vector3(g, 0, 1), new Vector3(-g, 0, -1), new Vector3(-g, 0, 1),
            };
            for (int i = 0; i < p.Count; i++) p[i] = p[i].normalized;
            var f = new List<int>
            {
                0,11,5, 0,5,1, 0,1,7, 0,7,10, 0,10,11, 1,5,9, 5,11,4, 11,10,2, 10,7,6, 7,1,8,
                3,9,4, 3,4,2, 3,2,6, 3,6,8, 3,8,9, 4,9,5, 2,4,11, 6,2,10, 8,6,7, 9,8,1
            };
            for (int s = 0; s < subdivisions; s++)
            {
                var cache = new Dictionary<long, int>();
                int Mid(int a, int b)
                {
                    long key = a < b ? ((long)a << 32) + b : ((long)b << 32) + a;
                    if (cache.TryGetValue(key, out int idx)) return idx;
                    p.Add(((p[a] + p[b]) * 0.5f).normalized);
                    cache[key] = p.Count - 1;
                    return p.Count - 1;
                }
                var nf = new List<int>();
                for (int i = 0; i < f.Count; i += 3)
                {
                    int a = f[i], b = f[i + 1], c = f[i + 2];
                    int ab = Mid(a, b), bc = Mid(b, c), ca = Mid(c, a);
                    nf.AddRange(new[] { a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca });
                }
                f = nf;
            }
            for (int i = 0; i < p.Count; i++)
            {
                Vector3 q = p[i];
                float n = Noise3(q * frequency + Vector3.one * seed);
                float n2 = Noise3(q * frequency * 2.3f + Vector3.one * (seed + 3.7f));
                q *= 1f + bumpiness * ((n - 0.5f) * 1.4f + (n2 - 0.5f) * 0.6f);
                if (q.y < flattenBelow) q.y = flattenBelow + (q.y - flattenBelow) * 0.15f;
                p[i] = q;
            }
            var mb = new MeshBuilder();
            for (int i = 0; i < f.Count; i += 3) mb.Tri(p[f[i]], p[f[i + 1]], p[f[i + 2]], Vector3.zero);
            return mb.ToMesh(name);
        }

        public static float Noise3(Vector3 p)
        {
            float a = Mathf.PerlinNoise(p.x + 31.4f, p.y + 17.2f);
            float b = Mathf.PerlinNoise(p.y + 5.1f, p.z + 44.8f);
            float c = Mathf.PerlinNoise(p.z + 12.9f, p.x + 2.3f);
            return (a + b + c) / 3f;
        }

        /// <summary>Wooden rowing boat hull with an inside, outside and rim. Bow points to +Z.</summary>
        public static Mesh BoatHull(string name, float length, float width, float depth)
        {
            const int L = 18, M = 10;
            var outer = new Vector3[L + 1, M + 1];
            var inner = new Vector3[L + 1, M + 1];
            for (int i = 0; i <= L; i++)
            {
                float s = i / (float)L;
                float z = (s - 0.5f) * length;
                float hw = width * 0.5f * Mathf.Sqrt(Mathf.Clamp01(1f - Mathf.Pow((s - 0.4f) / 0.6f, 2f)));
                float gy = 0.32f + 0.22f * s * s * s;
                float d = depth * (1f - 0.25f * s * s);
                for (int j = 0; j <= M; j++)
                {
                    float th = j / (float)M * Mathf.PI;
                    float x = -Mathf.Cos(th) * hw;
                    float y = gy - Mathf.Pow(Mathf.Sin(th), 0.7f) * d;
                    outer[i, j] = new Vector3(x, y, z);
                    inner[i, j] = new Vector3(x * 0.88f, gy - (gy - y) * 0.86f, z * 0.97f);
                }
            }
            var mb = new MeshBuilder();
            Vector3 up = new Vector3(0, 3f, 0);
            for (int i = 0; i < L; i++)
                for (int j = 0; j < M; j++)
                {
                    mb.group = 0;
                    mb.Quad(outer[i, j], outer[i + 1, j], outer[i + 1, j + 1], outer[i, j + 1], up);
                    mb.group = 1;
                    mb.Quad(inner[i, j], inner[i + 1, j], inner[i + 1, j + 1], inner[i, j + 1], up, false);
                }
            // rim along both gunwales
            mb.group = 2;
            Vector3 below = new Vector3(0, -3f, 0);
            for (int i = 0; i < L; i++)
                foreach (int j in new[] { 0, M })
                    mb.Quad(outer[i, j], outer[i + 1, j], inner[i + 1, j], inner[i, j], below);
            // flat stern board (transom)
            mb.group = 3;
            Vector3 aft = new Vector3(0, 0.1f, 0);
            for (int j = 0; j < M; j++)
            {
                mb.Quad(outer[0, j], outer[0, j + 1], inner[0, j + 1], inner[0, j], aft);
            }
            Vector3 cOut = (outer[0, 0] + outer[0, M]) * 0.5f;
            Vector3 cIn = (inner[0, 0] + inner[0, M]) * 0.5f;
            mb.group = 4;
            for (int j = 0; j < M; j++) mb.Tri(outer[0, j], outer[0, j + 1], cOut, new Vector3(0, 0.1f, 5f));
            mb.group = 5;
            for (int j = 0; j < M; j++) mb.Tri(inner[0, j], inner[0, j + 1], cIn, new Vector3(0, 0.1f, -5f));
            return mb.ToMesh(name);
        }

        /// <summary>Gable roof: ridge along X. Size = (length, height, depth).</summary>
        public static Mesh Roof(string name, Vector3 size)
        {
            float hx = size.x / 2, hz = size.z / 2, h = size.y;
            Vector3 a = new Vector3(-hx, 0, -hz), b = new Vector3(hx, 0, -hz), c = new Vector3(hx, 0, hz), d = new Vector3(-hx, 0, hz);
            Vector3 r1 = new Vector3(-hx, h, 0), r2 = new Vector3(hx, h, 0);
            Vector3 center = new Vector3(0, h * 0.3f, 0);
            var mb = new MeshBuilder();
            mb.group = 0; mb.Quad(a, b, r2, r1, center);
            mb.group = 1; mb.Quad(d, c, r2, r1, center);
            mb.group = 2; mb.Tri(a, d, r1, center);
            mb.group = 3; mb.Tri(b, c, r2, center);
            mb.group = 4; mb.Quad(a, b, c, d, center);
            return mb.ToMesh(name);
        }
    }
}
