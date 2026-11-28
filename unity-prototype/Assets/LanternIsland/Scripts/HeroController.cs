using UnityEngine;

namespace LanternIsland
{
    /// <summary>
    /// Simple third-person walker: WASD relative to the camera, Shift to run, Space to jump.
    /// The body is made of simple shapes and animated in code (legs and arms swing).
    /// </summary>
    [RequireComponent(typeof(CharacterController))]
    public class HeroController : MonoBehaviour
    {
        public float walkSpeed = 3.2f;
        public float runSpeed = 6.5f;
        public float jumpHeight = 1.1f;
        public float gravity = -20f;
        public float turnSharpness = 12f;
        [Tooltip("If the hero goes deeper than this into the sea, they are put back on shore")]
        public float seaLimit = -0.7f;

        [Header("Body parts (set up by the scene builder)")]
        public Transform body;
        public Transform legLeft, legRight, armLeft, armRight;
        public Light lantern;
        public float lanternIntensity = 3f;

        public string Message { get; private set; }
        float messageTimer;

        CharacterController cc;
        float verticalSpeed;
        float phase;
        float moveBlend;
        Vector3 lastSafe;
        float bodyBaseY;
        DayNightCycle cycle;

        void Start()
        {
            cc = GetComponent<CharacterController>();
            lastSafe = transform.position;
            if (body) bodyBaseY = body.localPosition.y;
            cycle = FindFirstObjectByType<DayNightCycle>();
        }

        void Update()
        {
            Vector2 input = LIInput.Move();
            Transform cam = Camera.main ? Camera.main.transform : transform;
            Vector3 fwd = Vector3.ProjectOnPlane(cam.forward, Vector3.up).normalized;
            if (fwd.sqrMagnitude < 0.01f) fwd = transform.forward;
            Vector3 right = Vector3.Cross(Vector3.up, fwd);
            Vector3 dir = fwd * input.y + right * input.x;
            if (dir.sqrMagnitude > 1f) dir.Normalize();

            float speed = LIInput.Run() ? runSpeed : walkSpeed;
            Vector3 horizontal = dir * speed;

            if (dir.sqrMagnitude > 0.001f)
            {
                Quaternion look = Quaternion.LookRotation(dir, Vector3.up);
                transform.rotation = Quaternion.Slerp(transform.rotation, look, 1f - Mathf.Exp(-turnSharpness * Time.deltaTime));
            }

            if (cc.isGrounded)
            {
                if (verticalSpeed < 0f) verticalSpeed = -2f;
                if (LIInput.Jump()) verticalSpeed = Mathf.Sqrt(2f * -gravity * jumpHeight);
            }
            verticalSpeed += gravity * Time.deltaTime;
            cc.Move((horizontal + Vector3.up * verticalSpeed) * Time.deltaTime);

            // The autumn sea is far too cold: walk back to the last dry spot.
            if (transform.position.y < seaLimit)
            {
                cc.enabled = false;
                transform.position = lastSafe + Vector3.up * 0.3f;
                cc.enabled = true;
                verticalSpeed = 0f;
                Say("Брр! Вода ледяная. Лучше по берегу.");
            }
            else if (cc.isGrounded && transform.position.y > 0.6f)
            {
                lastSafe = transform.position;
            }

            Animate(new Vector3(cc.velocity.x, 0f, cc.velocity.z).magnitude);

            if (lantern && cycle)
            {
                float on = Mathf.InverseLerp(0.3f, 0.9f, cycle.Night);
                lantern.intensity = lanternIntensity * on;
                lantern.enabled = on > 0.01f;
            }

            if (messageTimer > 0f)
            {
                messageTimer -= Time.deltaTime;
                if (messageTimer <= 0f) Message = null;
            }
        }

        public void Say(string text, float seconds = 2.5f)
        {
            Message = text;
            messageTimer = seconds;
        }

        void Animate(float speed)
        {
            float target = Mathf.Clamp01(speed / runSpeed * 1.4f);
            moveBlend = Mathf.Lerp(moveBlend, target, 1f - Mathf.Exp(-10f * Time.deltaTime));
            phase += Time.deltaTime * Mathf.Lerp(1.5f, 2.4f + speed * 1.1f, moveBlend);

            float swing = Mathf.Sin(phase) * 42f * moveBlend;
            float breathe = Mathf.Sin(Time.time * 1.8f) * 2f * (1f - moveBlend);

            if (legLeft) legLeft.localRotation = Quaternion.Euler(swing, 0, 0);
            if (legRight) legRight.localRotation = Quaternion.Euler(-swing, 0, 0);
            if (armLeft) armLeft.localRotation = Quaternion.Euler(-swing * 0.8f + breathe, 0, -6f);
            if (armRight) armRight.localRotation = Quaternion.Euler(swing * 0.6f - 10f * (1f - moveBlend), 0, 6f);
            if (body)
            {
                Vector3 p = body.localPosition;
                p.y = bodyBaseY + Mathf.Abs(Mathf.Sin(phase)) * 0.06f * moveBlend + breathe * 0.004f;
                body.localPosition = p;
                body.localRotation = Quaternion.Euler(6f * moveBlend, 0, Mathf.Sin(phase) * 2f * moveBlend);
            }
        }
    }
}
