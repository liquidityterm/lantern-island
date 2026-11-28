using UnityEngine;

namespace LanternIsland
{
    /// <summary>Makes an object (the boat) ride the waves.</summary>
    public class Floater : MonoBehaviour
    {
        public float heightOffset = 0f;
        [Range(0, 1)] public float tilt = 0.7f;
        public float swayDegrees = 4f;

        Vector3 basePos;
        Quaternion baseRot;

        void Start()
        {
            basePos = transform.position;
            baseRot = transform.rotation;
        }

        void Update()
        {
            float h = LanternWaves.SampleHeight(basePos, out Vector3 n);
            Vector3 target = new Vector3(basePos.x, h + heightOffset, basePos.z);
            transform.position = Vector3.Lerp(transform.position, target, 1f - Mathf.Exp(-6f * Time.deltaTime));
            Quaternion lean = Quaternion.FromToRotation(Vector3.up, Vector3.Slerp(Vector3.up, n, tilt));
            Quaternion yaw = Quaternion.Euler(0, Mathf.Sin(Time.time * 0.35f) * swayDegrees, 0);
            transform.rotation = Quaternion.Slerp(transform.rotation, lean * baseRot * yaw, 1f - Mathf.Exp(-4f * Time.deltaTime));
        }
    }
}
