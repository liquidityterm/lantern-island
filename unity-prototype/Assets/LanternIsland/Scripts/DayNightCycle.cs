using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace LanternIsland
{
    /// <summary>
    /// Autumn day and night. Every frame it blends between "key moments" of the day
    /// (dawn, morning, noon, golden hour, sunset, dusk, night) and drives the sun/moon,
    /// sky, fog, ambient light, lamps and the lighthouse beam.
    /// To change the look of a time of day, edit the numbers in Keys below.
    /// </summary>
    [ExecuteAlways]
    public class DayNightCycle : MonoBehaviour
    {
        [Range(0f, 24f)] public float hour = 16.8f;
        [Tooltip("Real minutes for a full 24 hours")]
        public float minutesPerDay = 16f;
        [Tooltip("N key toggles this in Play mode")]
        public bool fast;

        public Light sun;
        public Material skybox;
        public ReflectionProbe skyProbe;
        public LighthouseBeam beam;
        public List<Light> lamps = new List<Light>();
        public List<float> lampIntensities = new List<float>();
        public List<Material> glowMaterials = new List<Material>();
        public List<Color> glowColors = new List<Color>();

        /// <summary>0 in full daylight, 1 at night.</summary>
        public float Night { get; private set; }

        struct Key
        {
            public float h, sunI, exposure, atmosphere, night, fog;
            public Color sun, ambient, fogColor, zenith, horizon;
        }

        static Color C(float r, float g, float b) => new Color(r, g, b);

        static readonly Key[] Keys =
        {
            new Key { h = 0f,    sun = C(.55f,.65f,.95f), sunI = .22f, ambient = C(.07f,.09f,.15f), fogColor = C(.04f,.06f,.10f), zenith = C(.01f,.02f,.06f), horizon = C(.06f,.08f,.14f), exposure = .12f, atmosphere = .5f, night = 1f, fog = .0065f },
            new Key { h = 5.0f,  sun = C(.55f,.65f,.95f), sunI = .18f, ambient = C(.08f,.09f,.15f), fogColor = C(.06f,.07f,.12f), zenith = C(.02f,.03f,.08f), horizon = C(.10f,.10f,.17f), exposure = .15f, atmosphere = .6f, night = 1f, fog = .0065f },
            new Key { h = 5.95f, sun = C(.60f,.60f,.85f), sunI = .03f, ambient = C(.16f,.14f,.20f), fogColor = C(.30f,.22f,.26f), zenith = C(.10f,.12f,.24f), horizon = C(.55f,.35f,.32f), exposure = .40f, atmosphere = 1.1f, night = .7f, fog = .006f },
            new Key { h = 6.6f,  sun = C(1f,.55f,.32f),   sunI = .70f, ambient = C(.34f,.28f,.30f), fogColor = C(.72f,.50f,.40f), zenith = C(.26f,.32f,.48f), horizon = C(.95f,.62f,.44f), exposure = .90f, atmosphere = 1.3f, night = .2f, fog = .0055f },
            new Key { h = 8.5f,  sun = C(1f,.84f,.64f),   sunI = 1.45f, ambient = C(.44f,.41f,.40f), fogColor = C(.76f,.69f,.60f), zenith = C(.34f,.50f,.74f), horizon = C(.86f,.79f,.68f), exposure = 1.1f, atmosphere = 1.0f, night = 0f, fog = .0040f },
            new Key { h = 13f,   sun = C(1f,.93f,.82f),   sunI = 1.75f, ambient = C(.50f,.48f,.46f), fogColor = C(.74f,.72f,.68f), zenith = C(.30f,.48f,.76f), horizon = C(.82f,.81f,.76f), exposure = 1.2f, atmosphere = .9f, night = 0f, fog = .0035f },
            new Key { h = 16.6f, sun = C(1f,.72f,.42f),   sunI = 1.65f, ambient = C(.50f,.40f,.33f), fogColor = C(.86f,.62f,.42f), zenith = C(.33f,.40f,.60f), horizon = C(.98f,.70f,.45f), exposure = 1.1f, atmosphere = 1.2f, night = 0f, fog = .0045f },
            new Key { h = 18.2f, sun = C(1f,.42f,.18f),   sunI = 1.0f, ambient = C(.40f,.28f,.26f), fogColor = C(.72f,.38f,.28f), zenith = C(.20f,.20f,.36f), horizon = C(.96f,.46f,.26f), exposure = .85f, atmosphere = 1.5f, night = .35f, fog = .0050f },
            new Key { h = 18.75f,sun = C(.70f,.45f,.50f), sunI = .03f, ambient = C(.22f,.17f,.22f), fogColor = C(.36f,.22f,.25f), zenith = C(.10f,.10f,.22f), horizon = C(.50f,.26f,.26f), exposure = .45f, atmosphere = 1.2f, night = .75f, fog = .0055f },
            new Key { h = 19.6f, sun = C(.58f,.64f,.92f), sunI = .20f, ambient = C(.10f,.11f,.18f), fogColor = C(.10f,.10f,.16f), zenith = C(.03f,.04f,.10f), horizon = C(.16f,.12f,.18f), exposure = .22f, atmosphere = .7f, night = 1f, fog = .0060f },
            new Key { h = 24f,   sun = C(.55f,.65f,.95f), sunI = .22f, ambient = C(.07f,.09f,.15f), fogColor = C(.04f,.06f,.10f), zenith = C(.01f,.02f,.06f), horizon = C(.06f,.08f,.14f), exposure = .12f, atmosphere = .5f, night = 1f, fog = .0065f },
        };

        const float Sunrise = 5.95f, Sunset = 18.75f;

        static readonly int ZenithId = Shader.PropertyToID("_LI_SkyZenith");
        static readonly int HorizonId = Shader.PropertyToID("_LI_SkyHorizon");
        static readonly int NightId = Shader.PropertyToID("_LI_Night");
        static readonly int ExposureId = Shader.PropertyToID("_Exposure");
        static readonly int AtmosphereId = Shader.PropertyToID("_AtmosphereThickness");
        static readonly int SkyTintId = Shader.PropertyToID("_SkyTint");
        static readonly int GroundId = Shader.PropertyToID("_GroundColor");
        static readonly int EmissionId = Shader.PropertyToID("_EmissionColor");

        float probeTimer;

        void Update()
        {
            if (Application.isPlaying)
            {
                float hoursPerSecond = 24f / Mathf.Max(0.1f, minutesPerDay * 60f);
                if (fast) hoursPerSecond = 0.5f;
                hour = Mathf.Repeat(hour + hoursPerSecond * Time.deltaTime, 24f);
            }
            Apply();

            probeTimer -= Application.isPlaying ? Time.deltaTime : 1f;
            if (skyProbe && probeTimer <= 0f)
            {
                probeTimer = fast ? 0.25f : 2f;
                skyProbe.RenderProbe();
            }
        }

        public void SetHour(float h)
        {
            hour = Mathf.Repeat(h, 24f);
            probeTimer = 0f;
        }

        void Apply()
        {
            Key k = Sample(hour);
            Night = k.night;

            if (sun)
            {
                // Sun arc in the daytime, a moon arc at night (same light, so shadows always work).
                float elev, azim;
                if (hour >= Sunrise && hour <= Sunset)
                {
                    float t = Mathf.InverseLerp(Sunrise, Sunset, hour);
                    elev = Mathf.Sin(t * Mathf.PI) * 50f;
                    azim = Mathf.Lerp(-70f, 110f, t);
                }
                else
                {
                    float nh = hour < Sunrise ? hour + 24f : hour;
                    float t = Mathf.InverseLerp(Sunset, Sunrise + 24f, nh);
                    elev = Mathf.Sin(t * Mathf.PI) * 42f;
                    azim = Mathf.Lerp(-40f, 140f, t);
                }
                sun.transform.rotation = Quaternion.Euler(Mathf.Max(elev, 1.5f), azim, 0f);
                sun.color = k.sun;
                sun.intensity = k.sunI;
                sun.shadowStrength = Mathf.Lerp(0.9f, 0.6f, k.night);
            }

            RenderSettings.ambientMode = AmbientMode.Flat;
            RenderSettings.ambientLight = k.ambient;
            var sh = new SphericalHarmonicsL2();
            sh.AddAmbientLight(k.ambient);
            sh.AddDirectionalLight(Vector3.up, k.zenith * 0.6f, 1f);
            RenderSettings.ambientProbe = sh;

            RenderSettings.fog = true;
            RenderSettings.fogMode = FogMode.ExponentialSquared;
            RenderSettings.fogColor = k.fogColor;
            RenderSettings.fogDensity = k.fog;

            if (skybox)
            {
                skybox.SetFloat(ExposureId, k.exposure);
                skybox.SetFloat(AtmosphereId, k.atmosphere);
                skybox.SetColor(SkyTintId, Color.Lerp(C(.55f, .55f, .6f), C(.25f, .3f, .55f), k.night));
                skybox.SetColor(GroundId, k.fogColor);
            }

            Shader.SetGlobalColor(ZenithId, k.zenith);
            Shader.SetGlobalColor(HorizonId, k.horizon);
            Shader.SetGlobalFloat(NightId, k.night);

            float lampOn = Mathf.SmoothStep(0f, 1f, Mathf.InverseLerp(0.25f, 0.8f, k.night));
            for (int i = 0; i < lamps.Count; i++)
            {
                if (!lamps[i]) continue;
                float baseI = i < lampIntensities.Count ? lampIntensities[i] : 5f;
                lamps[i].intensity = baseI * lampOn;
                lamps[i].enabled = lampOn > 0.01f;
            }
            for (int i = 0; i < glowMaterials.Count; i++)
            {
                if (!glowMaterials[i] || i >= glowColors.Count) continue;
                glowMaterials[i].SetColor(EmissionId, glowColors[i] * Mathf.Lerp(0.25f, 1f, lampOn));
            }
            if (beam) beam.strength = lampOn;
        }

        static Key Sample(float h)
        {
            for (int i = 0; i < Keys.Length - 1; i++)
            {
                Key a = Keys[i], b = Keys[i + 1];
                if (h < a.h || h > b.h) continue;
                float t = Mathf.SmoothStep(0f, 1f, Mathf.InverseLerp(a.h, b.h, h));
                return new Key
                {
                    h = h,
                    sun = Color.Lerp(a.sun, b.sun, t),
                    sunI = Mathf.Lerp(a.sunI, b.sunI, t),
                    ambient = Color.Lerp(a.ambient, b.ambient, t),
                    fogColor = Color.Lerp(a.fogColor, b.fogColor, t),
                    zenith = Color.Lerp(a.zenith, b.zenith, t),
                    horizon = Color.Lerp(a.horizon, b.horizon, t),
                    exposure = Mathf.Lerp(a.exposure, b.exposure, t),
                    atmosphere = Mathf.Lerp(a.atmosphere, b.atmosphere, t),
                    night = Mathf.Lerp(a.night, b.night, t),
                    fog = Mathf.Lerp(a.fog, b.fog, t),
                };
            }
            return Keys[0];
        }
    }
}
