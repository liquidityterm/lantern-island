using System.Collections.Generic;
using UnityEngine;

namespace LanternIsland.EditorTools
{
    /// <summary>
    /// The shape of the island as a height function, plus the colours of the ground.
    /// Change numbers here to reshape the island, then run "Lantern Island → Собрать сцену".
    /// </summary>
    public static class IslandShape
    {
        public static readonly Vector2 Lighthouse = new Vector2(20f, 22f);
        public static readonly Vector2 House = new Vector2(8.5f, 20f);
        public static readonly Vector2 Spawn = new Vector2(0f, -15f);

        // footpath from the pier to the lighthouse door
        public static readonly Vector2[] Path =
        {
            new Vector2(0f, -27f), new Vector2(0f, -14f), new Vector2(4.5f, -3f),
            new Vector2(10.5f, 8f), new Vector2(16.5f, 17.5f)
        };

        public static List<Vector2> Trees = new List<Vector2>();

        struct Pad { public Vector2 c; public float r; public float h; }
        static Pad[] pads;

        public static float Smooth(float a, float b, float x)
        {
            float t = Mathf.Clamp01((x - a) / (b - a));
            return t * t * (3f - 2f * t);
        }

        static float Perlin(float x, float z) => Mathf.PerlinNoise(x + 137.1f, z + 91.7f);

        public static float Fbm(float x, float z, int octaves)
        {
            float sum = 0, amp = 0.5f, freq = 1f;
            for (int i = 0; i < octaves; i++)
            {
                sum += amp * (Perlin(x * freq, z * freq) * 2f - 1f);
                freq *= 2.03f;
                amp *= 0.5f;
            }
            return sum;
        }

        static float Ridged(float x, float z)
        {
            float a = 1f - Mathf.Abs(Perlin(x, z) * 2f - 1f);
            float b = 1f - Mathf.Abs(Perlin(x * 2.1f + 5f, z * 2.1f + 9f) * 2f - 1f);
            return (a * a * 0.65f + b * b * 0.35f) - 0.45f;
        }

        static float RawHeight(float x, float z)
        {
            float r = Mathf.Sqrt(x * x + z * z);
            float ang = Mathf.Atan2(z, x);
            float edge = 46f + 9f * Fbm(Mathf.Cos(ang) * 1.4f + 7.3f, Mathf.Sin(ang) * 1.4f + 3.1f, 3);
            float t = r / edge;
            float land = 1f - Smooth(0.80f, 1.02f, t);

            float plateau = 5.5f + 2.2f * Fbm(x * 0.035f, z * 0.035f, 4);
            float dl = (new Vector2(x, z) - Lighthouse).magnitude;
            plateau += 7.5f * Mathf.Exp(-dl * dl / (2f * 11f * 11f));

            float h = Mathf.Lerp(-9f, plateau, land);
            // rough rocky slopes on the cliffs
            float slopeZone = 1f - Mathf.Abs(land - 0.5f) * 2f;
            h += Ridged(x * 0.12f, z * 0.12f) * 3.0f * slopeZone;
            h += Fbm(x * 0.4f, z * 0.4f, 2) * 0.25f * land;

            // the south cove with a sandy beach where the pier stands
            float cove = Mathf.Exp(-(x * x) / (2f * 13f * 13f)) * Smooth(-6f, -26f, z);
            float beach = Mathf.LerpUnclamped(4.2f, -4.0f, (z + 8f) / -50f) + 0.25f * Fbm(x * 0.1f, z * 0.1f, 2);
            beach = Mathf.Max(beach, -9f);
            return Mathf.Lerp(h, beach, cove);
        }

        public static float Height(float x, float z)
        {
            if (pads == null)
            {
                pads = new[]
                {
                    new Pad { c = Lighthouse, r = 5.5f, h = RawHeight(Lighthouse.x, Lighthouse.y) },
                    new Pad { c = House, r = 5.5f, h = RawHeight(House.x, House.y) },
                };
            }
            float h = RawHeight(x, z);
            foreach (var p in pads)
            {
                float d = (new Vector2(x, z) - p.c).magnitude;
                h = Mathf.Lerp(p.h, h, Smooth(p.r * 0.6f, p.r * 1.6f, d));
            }
            // soften the path a little
            float pd = PathDistance(x, z);
            if (h > 1f) h -= 0.12f * (1f - Smooth(0.5f, 1.6f, pd));
            return h;
        }

        public static float Height(Vector2 p) => Height(p.x, p.y);

        public static float Slope(float x, float z)
        {
            const float e = 0.6f;
            float dx = Height(x + e, z) - Height(x - e, z);
            float dz = Height(x, z + e) - Height(x, z - e);
            Vector3 n = new Vector3(-dx, 2f * e, -dz).normalized;
            return 1f - n.y;
        }

        public static float PathDistance(float x, float z)
        {
            Vector2 p = new Vector2(x, z);
            float best = float.MaxValue;
            for (int i = 0; i < Path.Length - 1; i++)
            {
                Vector2 a = Path[i], b = Path[i + 1];
                Vector2 ab = b - a;
                float t = Mathf.Clamp01(Vector2.Dot(p - a, ab) / ab.sqrMagnitude);
                best = Mathf.Min(best, (a + ab * t - p).magnitude);
            }
            return best;
        }

        public static Vector2 PathPoint(float t)
        {
            float total = 0;
            for (int i = 0; i < Path.Length - 1; i++) total += (Path[i + 1] - Path[i]).magnitude;
            float want = Mathf.Clamp01(t) * total;
            for (int i = 0; i < Path.Length - 1; i++)
            {
                float len = (Path[i + 1] - Path[i]).magnitude;
                if (want <= len) return Vector2.Lerp(Path[i], Path[i + 1], want / len);
                want -= len;
            }
            return Path[Path.Length - 1];
        }

        static Color C(float r, float g, float b) => new Color(r, g, b);

        /// <summary>Autumn palette: dry golden grass, rust heather, warm grey rock, pale sand. No green.</summary>
        public static Color GroundColor(Vector3 p, float normalY)
        {
            float h = p.y;
            float slope = 1f - normalY;
            float n1 = Perlin(p.x * 0.07f + 3f, p.z * 0.07f + 7f);
            float n2 = Perlin(p.x * 0.21f + 11f, p.z * 0.21f + 5f);
            float n3 = Perlin(p.x * 0.6f + 2f, p.z * 0.6f + 13f);

            Color gold = C(.72f, .55f, .24f);
            Color tan = C(.58f, .44f, .27f);
            Color rust = C(.56f, .27f, .13f);
            Color grass = Color.Lerp(Color.Lerp(gold, tan, n1), rust, Smooth(0.55f, 0.78f, n2));
            grass *= 0.9f + 0.2f * n3;

            Color sand = C(.78f, .69f, .53f) * (0.94f + 0.12f * n3);
            Color wetSand = C(.50f, .43f, .33f);
            Color seabed = C(.33f, .31f, .27f);
            Color rock = Color.Lerp(C(.34f, .32f, .30f), C(.55f, .51f, .46f), n2 * 0.7f + n3 * 0.3f);

            Color c = Color.Lerp(grass, sand, 1f - Smooth(1.2f, 2.4f, h));
            c = Color.Lerp(c, wetSand, Smooth(0.5f, -0.3f, h));
            c = Color.Lerp(c, seabed, Smooth(-1.5f, -5f, h));
            c = Color.Lerp(c, rock, Smooth(0.30f, 0.48f, slope + (n3 - 0.5f) * 0.1f));

            if (h > 1.0f)
            {
                float pw = 1f - Smooth(0.7f, 1.7f, PathDistance(p.x, p.z));
                c = Color.Lerp(c, C(.40f, .31f, .22f) * (0.9f + 0.2f * n3), pw * 0.9f);

                // fallen leaves under the trees
                foreach (var t in Trees)
                {
                    float d = (new Vector2(p.x, p.z) - t).magnitude;
                    if (d < 3.6f) c = Color.Lerp(c, Color.Lerp(C(.78f, .36f, .10f), C(.62f, .18f, .08f), n3), (1f - Smooth(1.2f, 3.6f, d)) * 0.7f);
                }
            }
            c.a = 1f;
            return c;
        }
    }
}
