using UnityEngine;

namespace LanternIsland
{
    /// <summary>Spins the lighthouse beams and fades them with the night.</summary>
    [ExecuteAlways]
    public class LighthouseBeam : MonoBehaviour
    {
        public float turnsPerMinute = 5f;
        public Light spot;
        public Light lamp;
        public float spotIntensity = 450f;
        public float lampIntensity = 40f;
        [Range(0, 1)] public float strength = 0f;

        static readonly int StrengthId = Shader.PropertyToID("_LI_BeamStrength");

        void Update()
        {
            if (Application.isPlaying)
                transform.Rotate(0f, turnsPerMinute * 6f * Time.deltaTime, 0f, Space.World);
            Shader.SetGlobalFloat(StrengthId, strength);
            if (spot) { spot.intensity = spotIntensity * strength; spot.enabled = strength > 0.01f; }
            if (lamp) lamp.intensity = Mathf.Lerp(lampIntensity * 0.15f, lampIntensity, strength);
        }
    }
}
