using UnityEngine;

namespace LanternIsland
{
    /// <summary>
    /// Third-person camera. Click the game window to grab the mouse, move the mouse to look
    /// around, scroll to zoom, Esc to free the mouse. Never goes through rocks or under water.
    /// </summary>
    public class OrbitCamera : MonoBehaviour
    {
        public Transform target;
        public float height = 1.55f;
        public float distance = 6f;
        public float minDistance = 2f;
        public float maxDistance = 14f;
        public float sensitivity = 0.12f;
        public float minPitch = -25f;
        public float maxPitch = 70f;
        public float yaw;
        public float pitch = 12f;

        float currentDistance;
        Vector3 smoothFocus;
        const int HeroLayerMask = ~(1 << 2); // everything except "Ignore Raycast" (the hero)

        void Start()
        {
            currentDistance = distance;
            if (target)
            {
                yaw = target.eulerAngles.y;
                smoothFocus = target.position + Vector3.up * height;
            }
        }

        void LateUpdate()
        {
            if (!target) return;

            if (LIInput.Click() && Cursor.lockState != CursorLockMode.Locked)
            {
                Cursor.lockState = CursorLockMode.Locked;
                Cursor.visible = false;
            }
            if (LIInput.Pressed(KeyCode.Escape))
            {
                Cursor.lockState = CursorLockMode.None;
                Cursor.visible = true;
            }

            if (Cursor.lockState == CursorLockMode.Locked)
            {
                Vector2 look = LIInput.Look();
                yaw += look.x * sensitivity;
                pitch = Mathf.Clamp(pitch - look.y * sensitivity, minPitch, maxPitch);
            }
            distance = Mathf.Clamp(distance - LIInput.Scroll() * 0.8f, minDistance, maxDistance);

            Vector3 focus = target.position + Vector3.up * height;
            smoothFocus = Vector3.Lerp(smoothFocus, focus, 1f - Mathf.Exp(-12f * Time.deltaTime));

            Quaternion rot = Quaternion.Euler(pitch, yaw, 0f);
            Vector3 back = rot * Vector3.back;

            float wanted = distance;
            if (Physics.SphereCast(smoothFocus, 0.3f, back, out RaycastHit hit, distance, HeroLayerMask, QueryTriggerInteraction.Ignore))
                wanted = Mathf.Max(minDistance * 0.5f, hit.distance - 0.1f);
            // pull in fast, ease back out slowly
            float k = wanted < currentDistance ? 20f : 3f;
            currentDistance = Mathf.Lerp(currentDistance, wanted, 1f - Mathf.Exp(-k * Time.deltaTime));

            Vector3 pos = smoothFocus + back * currentDistance;
            float sea = LanternWaves.SampleHeight(pos) + 0.35f;
            if (pos.y < sea) pos.y = sea;

            transform.position = pos;
            transform.rotation = Quaternion.LookRotation(smoothFocus - pos, Vector3.up);
        }
    }
}
