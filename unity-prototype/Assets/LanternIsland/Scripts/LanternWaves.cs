using UnityEngine;

namespace LanternIsland
{
    /// <summary>
    /// One place that owns the sea waves. It sends them to the water shader and
    /// lets scripts (boat, camera) ask "how high is the sea here?" with the same math.
    /// </summary>
    [ExecuteAlways]
    public class LanternWaves : MonoBehaviour
    {
        [Tooltip("x,y = direction, z = steepness (0..0.3), w = wavelength in metres")]
        public Vector4 wave0 = new Vector4(1f, 0.35f, 0.13f, 24f);
        public Vector4 wave1 = new Vector4(0.6f, 0.9f, 0.11f, 13f);
        public Vector4 wave2 = new Vector4(-0.45f, 1f, 0.09f, 7.5f);
        public Vector4 wave3 = new Vector4(0.95f, -0.4f, 0.06f, 4.2f);

        public static LanternWaves Instance { get; private set; }
        public static float WaveTime { get; private set; }

        static readonly int[] Ids =
        {
            Shader.PropertyToID("_LI_Wave0"), Shader.PropertyToID("_LI_Wave1"),
            Shader.PropertyToID("_LI_Wave2"), Shader.PropertyToID("_LI_Wave3")
        };
        static readonly int TimeId = Shader.PropertyToID("_LI_WaveTime");

        void OnEnable()
        {
            Instance = this;
            Push();
        }

        void Update()
        {
            WaveTime = Application.isPlaying ? Time.time : Time.realtimeSinceStartup;
            Push();
        }

        void Push()
        {
            Shader.SetGlobalVector(Ids[0], wave0);
            Shader.SetGlobalVector(Ids[1], wave1);
            Shader.SetGlobalVector(Ids[2], wave2);
            Shader.SetGlobalVector(Ids[3], wave3);
            Shader.SetGlobalFloat(TimeId, WaveTime);
        }

        public static float SampleHeight(Vector3 p)
        {
            return SampleHeight(p, out _);
        }

        /// <summary>Sea height (world Y) and surface normal at a world position.</summary>
        public static float SampleHeight(Vector3 p, out Vector3 normal)
        {
            normal = Vector3.up;
            var w = Instance;
            if (w == null) return 0f;
            Vector3 tangent = new Vector3(1, 0, 0), binormal = new Vector3(0, 0, 1);
            float y = 0;
            y += Gerstner(w.wave0, p, ref tangent, ref binormal);
            y += Gerstner(w.wave1, p, ref tangent, ref binormal);
            y += Gerstner(w.wave2, p, ref tangent, ref binormal);
            y += Gerstner(w.wave3, p, ref tangent, ref binormal);
            normal = Vector3.Cross(binormal, tangent).normalized;
            return w.transform.position.y + y;
        }

        // Same formula as in Water.shader
        static float Gerstner(Vector4 wave, Vector3 p, ref Vector3 tangent, ref Vector3 binormal)
        {
            float s = wave.z;
            float k = 2f * Mathf.PI / Mathf.Max(0.01f, wave.w);
            float c = Mathf.Sqrt(9.8f / k);
            Vector2 d = new Vector2(wave.x, wave.y).normalized;
            float f = k * (d.x * p.x + d.y * p.z - c * WaveTime);
            float a = s / k;
            float sf = Mathf.Sin(f), cf = Mathf.Cos(f);
            tangent += new Vector3(-d.x * d.x * s * sf, d.x * s * cf, -d.x * d.y * s * sf);
            binormal += new Vector3(-d.x * d.y * s * sf, d.y * s * cf, -d.y * d.y * s * sf);
            return a * sf;
        }
    }
}
