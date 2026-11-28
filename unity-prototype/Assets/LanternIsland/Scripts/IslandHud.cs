using UnityEngine;

namespace LanternIsland
{
    /// <summary>Tiny on-screen help, clock and hero messages. H hides it.</summary>
    public class IslandHud : MonoBehaviour
    {
        public DayNightCycle cycle;
        public HeroController hero;
        bool show = true;
        GUIStyle box, big;

        void Update()
        {
            if (LIInput.Pressed(KeyCode.H)) show = !show;
            if (!cycle) return;
            if (LIInput.Pressed(KeyCode.N)) cycle.fast = !cycle.fast;
            if (LIInput.Pressed(KeyCode.Alpha1)) cycle.SetHour(8f);
            if (LIInput.Pressed(KeyCode.Alpha2)) cycle.SetHour(13f);
            if (LIInput.Pressed(KeyCode.Alpha3)) cycle.SetHour(17.6f);
            if (LIInput.Pressed(KeyCode.Alpha4)) cycle.SetHour(22f);
        }

        void OnGUI()
        {
            if (box == null)
            {
                box = new GUIStyle(GUI.skin.box) { alignment = TextAnchor.UpperLeft, fontSize = 14, wordWrap = true };
                box.normal.textColor = new Color(1f, 0.93f, 0.82f);
                big = new GUIStyle(GUI.skin.label) { alignment = TextAnchor.MiddleCenter, fontSize = 22, fontStyle = FontStyle.Bold };
                big.normal.textColor = new Color(1f, 0.9f, 0.75f);
            }

            if (show)
            {
                string clock = "";
                if (cycle)
                {
                    int h = Mathf.FloorToInt(cycle.hour);
                    int m = Mathf.FloorToInt((cycle.hour - h) * 60f);
                    clock = $"{h:00}:{m:00}" + (cycle.fast ? "  >> быстро" : "") + "\n";
                }
                string text = clock +
                    "WASD — идти, Shift — бежать, Пробел — прыжок\n" +
                    "Клик — мышь в игру, мышь — камера, колесо — ближе/дальше, Esc — отпустить\n" +
                    "N — быстрое время, 1 утро · 2 день · 3 закат · 4 ночь, H — скрыть";
                GUI.Box(new Rect(12, 12, 430, 92), text, box);
            }

            if (hero && !string.IsNullOrEmpty(hero.Message))
                GUI.Label(new Rect(0, Screen.height * 0.72f, Screen.width, 40), hero.Message, big);
        }
    }
}
