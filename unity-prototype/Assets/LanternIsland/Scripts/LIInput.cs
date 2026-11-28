using UnityEngine;
#if ENABLE_INPUT_SYSTEM
using UnityEngine.InputSystem;
#endif

namespace LanternIsland
{
    /// <summary>
    /// Keyboard / mouse / gamepad reading that works with both the new Input System
    /// and the old Input Manager, so the project runs whichever one Unity has enabled.
    /// </summary>
    public static class LIInput
    {
        public static Vector2 Move()
        {
            Vector2 v = Vector2.zero;
#if ENABLE_INPUT_SYSTEM
            var k = Keyboard.current;
            if (k != null)
            {
                if (k.wKey.isPressed || k.upArrowKey.isPressed) v.y += 1;
                if (k.sKey.isPressed || k.downArrowKey.isPressed) v.y -= 1;
                if (k.dKey.isPressed || k.rightArrowKey.isPressed) v.x += 1;
                if (k.aKey.isPressed || k.leftArrowKey.isPressed) v.x -= 1;
            }
            var g = Gamepad.current;
            if (g != null) v += g.leftStick.ReadValue();
#else
            if (Input.GetKey(KeyCode.W) || Input.GetKey(KeyCode.UpArrow)) v.y += 1;
            if (Input.GetKey(KeyCode.S) || Input.GetKey(KeyCode.DownArrow)) v.y -= 1;
            if (Input.GetKey(KeyCode.D) || Input.GetKey(KeyCode.RightArrow)) v.x += 1;
            if (Input.GetKey(KeyCode.A) || Input.GetKey(KeyCode.LeftArrow)) v.x -= 1;
#endif
            return Vector2.ClampMagnitude(v, 1f);
        }

        /// <summary>Look delta in "pixels" this frame.</summary>
        public static Vector2 Look()
        {
#if ENABLE_INPUT_SYSTEM
            Vector2 v = Vector2.zero;
            if (Mouse.current != null) v += Mouse.current.delta.ReadValue();
            if (Gamepad.current != null) v += Gamepad.current.rightStick.ReadValue() * 600f * Time.unscaledDeltaTime;
            return v;
#else
            return new Vector2(Input.GetAxisRaw("Mouse X"), Input.GetAxisRaw("Mouse Y")) * 10f;
#endif
        }

        public static float Scroll()
        {
#if ENABLE_INPUT_SYSTEM
            return Mouse.current != null ? Mouse.current.scroll.ReadValue().y / 120f : 0f;
#else
            return Input.mouseScrollDelta.y;
#endif
        }

        public static bool Run()
        {
#if ENABLE_INPUT_SYSTEM
            var k = Keyboard.current;
            bool r = k != null && (k.leftShiftKey.isPressed || k.rightShiftKey.isPressed);
            var g = Gamepad.current;
            return r || (g != null && g.leftStickButton.isPressed);
#else
            return Input.GetKey(KeyCode.LeftShift) || Input.GetKey(KeyCode.RightShift);
#endif
        }

        public static bool Jump()
        {
#if ENABLE_INPUT_SYSTEM
            var k = Keyboard.current;
            var g = Gamepad.current;
            return (k != null && k.spaceKey.wasPressedThisFrame) || (g != null && g.buttonSouth.wasPressedThisFrame);
#else
            return Input.GetKeyDown(KeyCode.Space);
#endif
        }

        public static bool Pressed(KeyCode code)
        {
#if ENABLE_INPUT_SYSTEM
            var k = Keyboard.current;
            if (k == null) return false;
            switch (code)
            {
                case KeyCode.Escape: return k.escapeKey.wasPressedThisFrame;
                case KeyCode.N: return k.nKey.wasPressedThisFrame;
                case KeyCode.H: return k.hKey.wasPressedThisFrame;
                case KeyCode.Alpha1: return k.digit1Key.wasPressedThisFrame;
                case KeyCode.Alpha2: return k.digit2Key.wasPressedThisFrame;
                case KeyCode.Alpha3: return k.digit3Key.wasPressedThisFrame;
                case KeyCode.Alpha4: return k.digit4Key.wasPressedThisFrame;
                default: return false;
            }
#else
            return Input.GetKeyDown(code);
#endif
        }

        public static bool Click()
        {
#if ENABLE_INPUT_SYSTEM
            return Mouse.current != null && Mouse.current.leftButton.wasPressedThisFrame;
#else
            return Input.GetMouseButtonDown(0);
#endif
        }
    }
}
