using System.Collections.Generic;
using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;
using UnityEngine.SceneManagement;

namespace LanternIsland.EditorTools
{
    /// <summary>
    /// Builds the whole "Lantern Island" test scene from code.
    /// Runs by itself the first time the project is opened; afterwards use the menu
    /// "Lantern Island → Собрать сцену заново".
    /// </summary>
    [InitializeOnLoad]
    public static class IslandSceneBuilder
    {
        public const string ScenePath = "Assets/Scenes/LanternIsland.unity";
        const string GenDir = "Assets/LanternIsland/Generated";

        static readonly Dictionary<string, Material> mats = new Dictionary<string, Material>();
        static DayNightCycle cycle;

        static IslandSceneBuilder()
        {
            EditorApplication.delayCall += AutoBuildOnce;
        }

        static void AutoBuildOnce()
        {
            if (EditorApplication.isPlayingOrWillChangePlaymode) return;
            if (EditorApplication.isCompiling || EditorApplication.isUpdating)
            {
                EditorApplication.delayCall += AutoBuildOnce;
                return;
            }
            if (File.Exists(ScenePath))
            {
                // open the island instead of an empty "Untitled" scene on first start
                if (string.IsNullOrEmpty(SceneManager.GetActiveScene().path) && !SessionState.GetBool("LI_Opened", false))
                {
                    SessionState.SetBool("LI_Opened", true);
                    EditorSceneManager.OpenScene(ScenePath);
                }
                return;
            }
            if (SessionState.GetBool("LI_AutoBuildTried", false)) return;
            SessionState.SetBool("LI_AutoBuildTried", true);
            Build();
        }

        [MenuItem("Lantern Island/Собрать сцену заново", priority = 1)]
        static void BuildFromMenu()
        {
            if (!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo()) return;
            Build();
        }

        [MenuItem("Lantern Island/Открыть сцену острова", priority = 2)]
        static void OpenScene()
        {
            if (!File.Exists(ScenePath)) { Build(); return; }
            if (EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo()) EditorSceneManager.OpenScene(ScenePath);
        }

        public static void Build()
        {
            try
            {
                Progress("Настраиваю графику (URP)…", 0.05f);
                GraphicsSetup.Ensure();

                var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
                if (AssetDatabase.IsValidFolder(GenDir)) AssetDatabase.DeleteAsset(GenDir);
                EnsureFolder(GenDir);
                EnsureFolder("Assets/Scenes");
                mats.Clear();

                Progress("Небо и свет…", 0.1f);
                var sun = BuildSkyAndLight();

                Progress("Остров…", 0.2f);
                PlanTrees();
                BuildIsland();

                Progress("Море…", 0.35f);
                BuildSea();

                Progress("Маяк…", 0.45f);
                var beam = BuildLighthouse();

                Progress("Дом смотрителя, причал, лодка…", 0.55f);
                BuildHouse();
                BuildPierAndBoat();
                BuildLamps();

                Progress("Деревья, камни, трава…", 0.7f);
                BuildTrees();
                BuildRocks();
                BuildGrass();

                Progress("Герой и камера…", 0.85f);
                var hero = BuildHero();
                BuildCamera(hero);
                BuildPostFx();

                cycle.sun = sun;
                cycle.beam = beam;
                EditorUtility.SetDirty(cycle);

                Progress("Сохраняю…", 0.95f);
                EditorSceneManager.SaveScene(scene, ScenePath);
                EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(ScenePath, true) };
                AssetDatabase.SaveAssets();
                Debug.Log("[Lantern Island] Сцена собрана: " + ScenePath + ". Нажмите ▶ Play.");
            }
            finally
            {
                EditorUtility.ClearProgressBar();
            }
        }

        // ───────────────────────── helpers ─────────────────────────

        static void Progress(string text, float t) => EditorUtility.DisplayProgressBar("Остров последнего света", text, t);

        public static void EnsureFolder(string path)
        {
            if (AssetDatabase.IsValidFolder(path)) return;
            string parent = Path.GetDirectoryName(path).Replace('\\', '/');
            EnsureFolder(parent);
            AssetDatabase.CreateFolder(parent, Path.GetFileName(path));
        }

        static T Save<T>(T obj, string file) where T : Object
        {
            string path = AssetDatabase.GenerateUniqueAssetPath(GenDir + "/" + file);
            AssetDatabase.CreateAsset(obj, path);
            return obj;
        }

        static Color C(float r, float g, float b) => new Color(r, g, b);

        static Shader Find(string name)
        {
            var s = Shader.Find(name);
            if (s == null) throw new System.Exception("[Lantern Island] Shader not found: " + name + ". Is the Universal RP package installed?");
            return s;
        }

        /// <summary>Standard URP Lit material, cached by name.</summary>
        static Material Lit(string name, Color color, float smoothness = 0.2f, float metallic = 0f, Color? emission = null)
        {
            if (mats.TryGetValue(name, out var m)) return m;
            m = new Material(Find("Universal Render Pipeline/Lit")) { name = name };
            m.SetColor("_BaseColor", color);
            m.SetFloat("_Smoothness", smoothness);
            m.SetFloat("_Metallic", metallic);
            if (emission.HasValue)
            {
                m.EnableKeyword("_EMISSION");
                m.SetColor("_EmissionColor", emission.Value);
                m.globalIlluminationFlags = MaterialGlobalIlluminationFlags.None;
            }
            m.enableInstancing = true;
            Save(m, name + ".mat");
            mats[name] = m;
            return m;
        }

        /// <summary>A glowing material that the day/night cycle dims in daylight.</summary>
        static Material Glow(string name, Color baseColor, Color nightEmission)
        {
            bool isNew = !mats.ContainsKey(name);
            var m = Lit(name, baseColor, 0.6f, 0f, nightEmission);
            if (isNew)
            {
                cycle.glowMaterials.Add(m);
                cycle.glowColors.Add(nightEmission);
            }
            return m;
        }

        static GameObject Obj(string name, Transform parent, Vector3 pos, Quaternion? rot = null)
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent, false);
            go.transform.localPosition = pos;
            go.transform.localRotation = rot ?? Quaternion.identity;
            return go;
        }

        static GameObject MeshObj(string name, Transform parent, Mesh mesh, Material mat, Vector3 pos, Vector3? scale = null, Quaternion? rot = null, bool collider = false)
        {
            var go = Obj(name, parent, pos, rot);
            go.transform.localScale = scale ?? Vector3.one;
            go.AddComponent<MeshFilter>().sharedMesh = mesh;
            go.AddComponent<MeshRenderer>().sharedMaterial = mat;
            if (collider) go.AddComponent<MeshCollider>().sharedMesh = mesh;
            return go;
        }

        static GameObject Prim(PrimitiveType type, string name, Transform parent, Vector3 pos, Vector3 scale, Material mat, bool collider = false, Quaternion? rot = null)
        {
            var go = GameObject.CreatePrimitive(type);
            go.name = name;
            go.transform.SetParent(parent, false);
            go.transform.localPosition = pos;
            go.transform.localRotation = rot ?? Quaternion.identity;
            go.transform.localScale = scale;
            go.GetComponent<Renderer>().sharedMaterial = mat;
            if (!collider) Object.DestroyImmediate(go.GetComponent<Collider>());
            return go;
        }

        static Light PointLight(string name, Transform parent, Vector3 pos, Color color, float range, float intensity)
        {
            var go = Obj(name, parent, pos);
            var l = go.AddComponent<Light>();
            l.type = LightType.Point;
            l.color = color;
            l.range = range;
            l.intensity = intensity;
            l.shadows = LightShadows.None;
            return l;
        }

        static float H(float x, float z) => IslandShape.Height(x, z);

        // ───────────────────────── sky & light ─────────────────────────

        static Light BuildSkyAndLight()
        {
            var sky = new Material(Find("Skybox/Procedural")) { name = "Sky" };
            sky.SetFloat("_SunDisk", 2f);
            sky.SetFloat("_SunSize", 0.035f);
            sky.SetFloat("_SunSizeConvergence", 6f);
            sky.SetFloat("_AtmosphereThickness", 1.1f);
            sky.SetFloat("_Exposure", 1.1f);
            Save(sky, "Sky.mat");
            RenderSettings.skybox = sky;

            var sunGo = new GameObject("Sun");
            var sun = sunGo.AddComponent<Light>();
            sun.type = LightType.Directional;
            sun.shadows = LightShadows.Soft;
            sun.shadowStrength = 0.9f;
            sun.shadowBias = 0.05f;
            sun.shadowNormalBias = 0.4f;
            sun.intensity = 1.5f;
            sunGo.transform.rotation = Quaternion.Euler(25f, 80f, 0f);
            RenderSettings.sun = sun;

            var lighting = new LightingSettings { name = "Lighting", bakedGI = false, realtimeGI = false };
            Save(lighting, "Lighting.lighting");
            Lightmapping.lightingSettings = lighting;

            var probeGo = new GameObject("Sky Reflection");
            var probe = probeGo.AddComponent<ReflectionProbe>();
            probe.mode = ReflectionProbeMode.Realtime;
            probe.refreshMode = ReflectionProbeRefreshMode.ViaScripting;
            probe.timeSlicingMode = ReflectionProbeTimeSlicingMode.NoTimeSlicing;
            probe.resolution = 64;
            probe.cullingMask = 0;
            probe.clearFlags = ReflectionProbeClearFlags.Skybox;
            probe.size = new Vector3(600f, 200f, 600f);
            probe.hdr = true;

            var cycleGo = new GameObject("Day Night Cycle");
            cycle = cycleGo.AddComponent<DayNightCycle>();
            cycle.skybox = sky;
            cycle.skyProbe = probe;
            cycle.hour = 16.8f;

            new GameObject("Sea Waves").AddComponent<LanternWaves>();
            return sun;
        }

        static void BuildPostFx()
        {
            var profile = ScriptableObject.CreateInstance<VolumeProfile>();
            Save(profile, "PostFX.asset");

            var tm = profile.Add<Tonemapping>(true);
            tm.mode.Override(TonemappingMode.ACES);

            var bloom = profile.Add<Bloom>(true);
            bloom.threshold.Override(1.0f);
            bloom.intensity.Override(0.7f);
            bloom.scatter.Override(0.7f);
            bloom.tint.Override(C(1f, 0.9f, 0.8f));

            var ca = profile.Add<ColorAdjustments>(true);
            ca.postExposure.Override(0.15f);
            ca.contrast.Override(12f);
            ca.saturation.Override(6f);
            ca.colorFilter.Override(Color.white);
            ca.hueShift.Override(0f);

            var wb = profile.Add<WhiteBalance>(true);
            wb.temperature.Override(7f);
            wb.tint.Override(0f);

            var vig = profile.Add<Vignette>(true);
            vig.intensity.Override(0.24f);
            vig.smoothness.Override(0.45f);
            vig.color.Override(Color.black);
            vig.center.Override(new Vector2(0.5f, 0.5f));
            vig.rounded.Override(false);

            foreach (var comp in profile.components)
            {
                comp.name = comp.GetType().Name;
                comp.hideFlags = HideFlags.HideInInspector | HideFlags.HideInHierarchy;
                AssetDatabase.AddObjectToAsset(comp, profile);
            }
            EditorUtility.SetDirty(profile);

            var go = new GameObject("Post FX");
            var vol = go.AddComponent<Volume>();
            vol.isGlobal = true;
            vol.sharedProfile = profile;
        }

        // ───────────────────────── island & sea ─────────────────────────

        static void PlanTrees()
        {
            IslandShape.Trees.Clear();
            var rnd = new System.Random(7);
            int tries = 0;
            while (IslandShape.Trees.Count < 26 && tries++ < 4000)
            {
                float x = (float)(rnd.NextDouble() * 84 - 42);
                float z = (float)(rnd.NextDouble() * 84 - 42);
                var p = new Vector2(x, z);
                float h = H(x, z);
                if (h < 2.6f) continue;
                if (IslandShape.Slope(x, z) > 0.28f) continue;
                if ((p - IslandShape.Lighthouse).magnitude < 9f) continue;
                if ((p - IslandShape.House).magnitude < 8f) continue;
                if (IslandShape.PathDistance(x, z) < 3f) continue;
                if ((p - IslandShape.Spawn).magnitude < 6f) continue;
                bool crowded = false;
                foreach (var t in IslandShape.Trees) if ((t - p).magnitude < 4.5f) { crowded = true; break; }
                if (crowded) continue;
                IslandShape.Trees.Add(p);
            }
        }

        static void BuildIsland()
        {
            const int N = 181;
            const float size = 180f;
            float step = size / (N - 1), half = size / 2f;
            var verts = new Vector3[N * N];
            for (int z = 0; z < N; z++)
                for (int x = 0; x < N; x++)
                {
                    float px = -half + x * step, pz = -half + z * step;
                    verts[z * N + x] = new Vector3(px, H(px, pz), pz);
                }
            var tris = new int[(N - 1) * (N - 1) * 6];
            int k = 0;
            for (int z = 0; z < N - 1; z++)
                for (int x = 0; x < N - 1; x++)
                {
                    int a = z * N + x, b = (z + 1) * N + x, c = z * N + x + 1, d = (z + 1) * N + x + 1;
                    tris[k++] = a; tris[k++] = b; tris[k++] = c;
                    tris[k++] = c; tris[k++] = b; tris[k++] = d;
                }
            var mesh = new Mesh { name = "Island" };
            mesh.indexFormat = IndexFormat.UInt32;
            mesh.vertices = verts;
            mesh.triangles = tris;
            mesh.RecalculateNormals();
            var normals = mesh.normals;
            var colors = new Color[verts.Length];
            for (int i = 0; i < verts.Length; i++) colors[i] = IslandShape.GroundColor(verts[i], normals[i].y);
            mesh.colors = colors;
            mesh.RecalculateBounds();
            Save(mesh, "Island.asset");

            var mat = new Material(Find("LanternIsland/Ground")) { name = "Ground" };
            mat.SetFloat("_Smoothness", 0.12f);
            Save(mat, "Ground.mat");

            var go = MeshObj("Island", null, mesh, mat, Vector3.zero, collider: true);
            go.isStatic = true;
        }

        static void BuildSea()
        {
            // a big grid, dense near the island and sparse towards the horizon
            const int N = 201;
            const float extent = 700f;
            var verts = new Vector3[N * N];
            for (int z = 0; z < N; z++)
                for (int x = 0; x < N; x++)
                {
                    float u = x / (float)(N - 1) * 2f - 1f, v = z / (float)(N - 1) * 2f - 1f;
                    float px = Mathf.Sign(u) * Mathf.Pow(Mathf.Abs(u), 1.7f) * extent;
                    float pz = Mathf.Sign(v) * Mathf.Pow(Mathf.Abs(v), 1.7f) * extent;
                    verts[z * N + x] = new Vector3(px, 0, pz);
                }
            var tris = new int[(N - 1) * (N - 1) * 6];
            int k = 0;
            for (int z = 0; z < N - 1; z++)
                for (int x = 0; x < N - 1; x++)
                {
                    int a = z * N + x, b = (z + 1) * N + x, c = z * N + x + 1, d = (z + 1) * N + x + 1;
                    tris[k++] = a; tris[k++] = b; tris[k++] = c;
                    tris[k++] = c; tris[k++] = b; tris[k++] = d;
                }
            var mesh = new Mesh { name = "Sea", indexFormat = IndexFormat.UInt32 };
            mesh.vertices = verts;
            mesh.triangles = tris;
            var nrm = new Vector3[verts.Length];
            for (int i = 0; i < nrm.Length; i++) nrm[i] = Vector3.up;
            mesh.normals = nrm;
            mesh.bounds = new Bounds(Vector3.zero, new Vector3(extent * 2f + 20f, 20f, extent * 2f + 20f));
            Save(mesh, "Sea.asset");

            var mat = new Material(Find("LanternIsland/Water")) { name = "Sea" };
            Save(mat, "Sea.mat");
            var go = MeshObj("Sea", null, mesh, mat, Vector3.zero);
            var r = go.GetComponent<MeshRenderer>();
            r.shadowCastingMode = ShadowCastingMode.Off;
            r.receiveShadows = true;
        }

        // ───────────────────────── lighthouse ─────────────────────────

        static LighthouseBeam BuildLighthouse()
        {
            Vector2 L = IslandShape.Lighthouse;
            float y0 = H(L.x, L.y);
            var root = Obj("Lighthouse", null, new Vector3(L.x, y0, L.y));
            Vector2 toDoor = (IslandShape.Path[IslandShape.Path.Length - 1] - L).normalized;
            root.transform.rotation = Quaternion.LookRotation(new Vector3(toDoor.x, 0, toDoor.y));

            var white = Lit("Lighthouse White", C(.88f, .86f, .82f), 0.25f);
            var red = Lit("Lighthouse Red", C(.60f, .12f, .09f), 0.3f);
            var stone = Lit("Stone", C(.52f, .49f, .45f), 0.15f);
            var metal = Lit("Dark Metal", C(.12f, .12f, .13f), 0.55f, 0.8f);
            var glass = Glow("Lighthouse Glass", C(1f, .9f, .7f), C(1f, .78f, .45f) * 6f);
            var dark = Lit("Dark Wood", C(.22f, .14f, .09f), 0.2f);

            const float towerH = 15f;
            float R(float y) => 3.0f - 0.9f * (y / towerH);

            Prim(PrimitiveType.Cylinder, "Plinth", root.transform, new Vector3(0, 0.0f, 0), new Vector3(7.6f, 0.6f, 7.6f), stone, true);
            for (int i = 0; i < 5; i++)
            {
                float a = i * 3f - (i == 0 ? 1f : 0f), b = (i + 1) * 3f;
                var mesh = Save(MeshKit.Lathe("Tower Band " + i, new[] { new Vector2(R(a), a), new Vector2(R(b), b) }, 40), "TowerBand" + i + ".asset");
                MeshObj("Band " + i, root.transform, mesh, i % 2 == 0 ? white : red, Vector3.zero);
            }
            var col = root.AddComponent<CapsuleCollider>();
            col.radius = 2.9f; col.height = towerH + 4f; col.center = new Vector3(0, towerH / 2f, 0);

            // door and small windows
            Prim(PrimitiveType.Cube, "Door", root.transform, new Vector3(0, 1.1f, R(1f) - 0.05f), new Vector3(1.1f, 2.2f, 0.3f), dark);
            Prim(PrimitiveType.Cube, "Door Arch", root.transform, new Vector3(0, 2.3f, R(2.3f) - 0.02f), new Vector3(1.4f, 0.25f, 0.3f), stone);
            var win = Glow("Window Glass", C(.2f, .18f, .16f), C(1f, .62f, .3f) * 2.5f);
            Prim(PrimitiveType.Cube, "Window 1", root.transform, new Vector3(0, 6.5f, R(6.5f) - 0.06f), new Vector3(0.55f, 0.9f, 0.25f), win);
            Prim(PrimitiveType.Cube, "Window 2", root.transform, new Vector3(0, 11f, -R(11f) + 0.06f), new Vector3(0.5f, 0.85f, 0.25f), win);

            // gallery with railing
            Prim(PrimitiveType.Cylinder, "Gallery", root.transform, new Vector3(0, towerH + 0.1f, 0), new Vector3(5.8f, 0.14f, 5.8f), metal);
            const int posts = 24;
            for (int i = 0; i < posts; i++)
            {
                float a = i / (float)posts * Mathf.PI * 2f, a2 = (i + 1) / (float)posts * Mathf.PI * 2f;
                Vector3 p = new Vector3(Mathf.Cos(a) * 2.8f, towerH + 0.65f, Mathf.Sin(a) * 2.8f);
                Vector3 p2 = new Vector3(Mathf.Cos(a2) * 2.8f, towerH + 1.15f, Mathf.Sin(a2) * 2.8f);
                Prim(PrimitiveType.Cylinder, "Post", root.transform, p, new Vector3(0.06f, 0.5f, 0.06f), metal);
                Vector3 mid = (new Vector3(p.x, towerH + 1.15f, p.z) + p2) * 0.5f;
                Prim(PrimitiveType.Cube, "Rail", root.transform, mid, new Vector3(0.06f, 0.06f, (p2 - new Vector3(p.x, p2.y, p.z)).magnitude + 0.04f), metal,
                    rot: Quaternion.LookRotation(p2 - new Vector3(p.x, p2.y, p.z)));
            }

            // lantern room
            float ly = towerH + 1.4f;
            Prim(PrimitiveType.Cylinder, "Lantern Glass", root.transform, new Vector3(0, ly, 0), new Vector3(2.7f, 1.2f, 2.7f), glass);
            for (int i = 0; i < 8; i++)
            {
                float a = i / 8f * Mathf.PI * 2f;
                Prim(PrimitiveType.Cube, "Frame", root.transform, new Vector3(Mathf.Cos(a) * 1.36f, ly, Mathf.Sin(a) * 1.36f), new Vector3(0.08f, 2.4f, 0.08f), metal);
            }
            var domeProfile = new List<Vector2>();
            for (int i = 0; i <= 8; i++)
            {
                float a = i / 8f * Mathf.PI * 0.5f;
                domeProfile.Add(new Vector2(Mathf.Max(0.02f, Mathf.Cos(a) * 1.6f), Mathf.Sin(a) * 1.1f));
            }
            var dome = Save(MeshKit.Lathe("Dome", domeProfile.ToArray(), 32), "Dome.asset");
            MeshObj("Dome", root.transform, dome, red, new Vector3(0, ly + 1.2f, 0));
            Prim(PrimitiveType.Cylinder, "Spire", root.transform, new Vector3(0, ly + 2.6f, 0), new Vector3(0.08f, 0.5f, 0.08f), metal);
            Prim(PrimitiveType.Sphere, "Spire Ball", root.transform, new Vector3(0, ly + 3.15f, 0), Vector3.one * 0.22f, metal);

            var lamp = PointLight("Lamp", root.transform, new Vector3(0, ly, 0), C(1f, .8f, .5f), 30f, 40f);

            // rotating beams
            var pivot = Obj("Beam Pivot", root.transform, new Vector3(0, ly, 0), Quaternion.Euler(3f, 0, 0));
            var beamMat = new Material(Find("LanternIsland/LightBeam")) { name = "Light Beam" };
            Save(beamMat, "LightBeam.mat");
            var cone = Save(MeshKit.LatheZ("Beam Cone", new[]
            {
                new Vector2(0.35f, 0f), new Vector2(1.2f, 6f), new Vector2(2.4f, 16f), new Vector2(4f, 32f), new Vector2(6.5f, 70f)
            }, 32), "BeamCone.asset");
            foreach (float yaw in new[] { 0f, 180f })
            {
                var b = MeshObj("Beam", pivot.transform, cone, beamMat, Vector3.zero, rot: Quaternion.Euler(0, yaw, 0));
                var r = b.GetComponent<MeshRenderer>();
                r.shadowCastingMode = ShadowCastingMode.Off;
                r.receiveShadows = false;
            }
            var spotGo = Obj("Beam Light", pivot.transform, Vector3.zero);
            var spot = spotGo.AddComponent<Light>();
            spot.type = LightType.Spot;
            spot.spotAngle = 14f;
            spot.innerSpotAngle = 6f;
            spot.range = 140f;
            spot.color = C(1f, .85f, .6f);
            spot.shadows = LightShadows.None;

            var beam = pivot.AddComponent<LighthouseBeam>();
            beam.spot = spot;
            beam.lamp = lamp;
            return beam;
        }

        // ───────────────────────── house ─────────────────────────

        static void BuildHouse()
        {
            Vector2 c = IslandShape.House;
            float y = H(c.x, c.y);
            var root = Obj("Keeper House", null, new Vector3(c.x, y, c.y));
            Vector2 toPath = (IslandShape.PathPoint(0.92f) - c).normalized;
            root.transform.rotation = Quaternion.LookRotation(-new Vector3(toPath.x, 0, toPath.y)); // door (-Z) faces the path

            var wall = Lit("Whitewash", C(.80f, .76f, .68f), 0.1f);
            var roofMat = Lit("Roof Slate", C(.34f, .16f, .12f), 0.25f);
            var stone = Lit("Stone", C(.52f, .49f, .45f), 0.15f);
            var wood = Lit("Dark Wood", C(.22f, .14f, .09f), 0.2f);
            var win = Glow("Window Glass", C(.2f, .18f, .16f), C(1f, .62f, .3f) * 2.5f);

            Prim(PrimitiveType.Cube, "Foundation", root.transform, new Vector3(0, -0.2f, 0), new Vector3(6.6f, 1.2f, 5.0f), stone, true);
            Prim(PrimitiveType.Cube, "Walls", root.transform, new Vector3(0, 1.6f, 0), new Vector3(6f, 2.8f, 4.4f), wall, true);
            var roof = Save(MeshKit.Roof("Roof", new Vector3(6.8f, 1.9f, 5.4f)), "Roof.asset");
            MeshObj("Roof", root.transform, roof, roofMat, new Vector3(0, 3.0f, 0));
            Prim(PrimitiveType.Cube, "Chimney", root.transform, new Vector3(1.9f, 4.3f, 0.9f), new Vector3(0.6f, 1.6f, 0.6f), stone);
            Prim(PrimitiveType.Cube, "Door", root.transform, new Vector3(-0.8f, 1.15f, -2.22f), new Vector3(0.95f, 1.9f, 0.1f), wood);
            Prim(PrimitiveType.Cube, "Window Front", root.transform, new Vector3(1.4f, 1.7f, -2.22f), new Vector3(1.0f, 0.8f, 0.1f), win);
            Prim(PrimitiveType.Cube, "Window Side", root.transform, new Vector3(3.02f, 1.7f, 0.3f), new Vector3(0.1f, 0.8f, 1.0f), win);
            Prim(PrimitiveType.Cube, "Window Back", root.transform, new Vector3(-1.2f, 1.7f, 2.22f), new Vector3(1.0f, 0.8f, 0.1f), win);
            var windowLight = PointLight("Window Light", root.transform, new Vector3(1.4f, 1.8f, -3.0f), C(1f, .62f, .32f), 7f, 2.5f);
            cycle.lamps.Add(windowLight);
            cycle.lampIntensities.Add(2.5f);

            // wood pile and a bench, for a lived-in feel
            for (int i = 0; i < 6; i++)
                Prim(PrimitiveType.Cylinder, "Log", root.transform, new Vector3(-3.6f, 0.25f + (i / 3) * 0.4f, -1f + (i % 3) * 0.45f - (i / 3) * 0.2f),
                    new Vector3(0.38f, 0.6f, 0.38f), Lit("Log", C(.45f, .3f, .18f), 0.1f), rot: Quaternion.Euler(0, 0, 90));
        }

        // ───────────────────────── pier & boat ─────────────────────────

        static float pierEnd;

        static void BuildPierAndBoat()
        {
            float z0 = -12f;
            while (z0 > -60f && H(0, z0) > 1.3f) z0 -= 0.25f;
            const float deck = 1.65f, len = 21f, width = 2.4f;
            float zStart = z0 + 2.5f, zEnd = z0 - len;
            pierEnd = zEnd;

            var root = Obj("Pier", null, Vector3.zero);
            var plank = Lit("Pier Wood", C(.46f, .34f, .24f), 0.15f);
            var plank2 = Lit("Pier Wood Old", C(.38f, .29f, .22f), 0.15f);
            var post = Lit("Wet Post", C(.24f, .19f, .15f), 0.35f);
            var rnd = new System.Random(3);
            int n = 0;
            for (float z = zStart; z > zEnd; z -= 0.42f, n++)
            {
                float tilt = (float)(rnd.NextDouble() - 0.5) * 1.5f;
                Prim(PrimitiveType.Cube, "Plank", root.transform, new Vector3((float)(rnd.NextDouble() - 0.5) * 0.08f, deck, z),
                    new Vector3(width, 0.08f, 0.38f), n % 3 == 0 ? plank2 : plank, rot: Quaternion.Euler(0, tilt, 0));
            }
            for (float z = zStart - 0.5f; z > zEnd - 0.1f; z -= 3f)
                foreach (float x in new[] { -width / 2 + 0.1f, width / 2 - 0.1f })
                {
                    float bottom = H(x, z) - 0.6f;
                    float top = deck + (z < zEnd + 1f ? 0.7f : -0.05f);
                    float h = top - bottom;
                    Prim(PrimitiveType.Cylinder, "Post", root.transform, new Vector3(x, bottom + h / 2f, z), new Vector3(0.24f, h / 2f, 0.24f), post);
                }
            for (int s = -1; s <= 1; s += 2)
                Prim(PrimitiveType.Cube, "Beam", root.transform, new Vector3(s * (width / 2 - 0.1f), deck - 0.12f, (zStart + zEnd) / 2), new Vector3(0.14f, 0.14f, len + 2.5f), post);

            var deckCol = Obj("Deck Collider", root.transform, new Vector3(0, deck - 0.05f, (zStart + zEnd) / 2f));
            deckCol.AddComponent<BoxCollider>().size = new Vector3(width, 0.18f, zStart - zEnd);

            // props at the end
            var barrel = Lit("Barrel", C(.42f, .26f, .15f), 0.2f);
            Prim(PrimitiveType.Cylinder, "Barrel", root.transform, new Vector3(-0.7f, deck + 0.45f, zEnd + 2.0f), new Vector3(0.6f, 0.42f, 0.6f), barrel, true);
            Prim(PrimitiveType.Cube, "Crate", root.transform, new Vector3(0.6f, deck + 0.35f, zEnd + 3.4f), new Vector3(0.7f, 0.66f, 0.7f), plank2, true, Quaternion.Euler(0, 17, 0));
            Prim(PrimitiveType.Cube, "Crate", root.transform, new Vector3(0.65f, deck + 0.9f, zEnd + 3.35f), new Vector3(0.5f, 0.44f, 0.5f), plank, true, Quaternion.Euler(0, -8, 0));
            var rope = Lit("Rope", C(.72f, .58f, .38f), 0.05f);
            Prim(PrimitiveType.Cylinder, "Rope Coil", root.transform, new Vector3(-0.5f, deck + 0.06f, zEnd + 4.6f), new Vector3(0.6f, 0.05f, 0.6f), rope);

            // boat
            var boatRoot = Obj("Boat", null, new Vector3(2.9f, 0f, zEnd + 6f), Quaternion.Euler(0, 8f, 0));
            var paint = Lit("Boat Paint", C(.55f, .2f, .12f), 0.35f);
            var hull = Save(MeshKit.BoatHull("Boat Hull", 4.4f, 1.6f, 0.62f), "BoatHull.asset");
            MeshObj("Hull", boatRoot.transform, hull, paint, new Vector3(0, -0.18f, 0));
            Prim(PrimitiveType.Cube, "Seat", boatRoot.transform, new Vector3(0, 0.02f, 0.3f), new Vector3(1.3f, 0.06f, 0.32f), plank);
            Prim(PrimitiveType.Cube, "Seat", boatRoot.transform, new Vector3(0, 0.02f, -1.2f), new Vector3(1.05f, 0.06f, 0.3f), plank);
            Prim(PrimitiveType.Cylinder, "Oar", boatRoot.transform, new Vector3(0.45f, 0.12f, -0.3f), new Vector3(0.06f, 1.2f, 0.06f), plank, rot: Quaternion.Euler(86, 10, 0));
            Prim(PrimitiveType.Cylinder, "Oar", boatRoot.transform, new Vector3(-0.45f, 0.12f, -0.3f), new Vector3(0.06f, 1.2f, 0.06f), plank, rot: Quaternion.Euler(86, -10, 0));
            Prim(PrimitiveType.Cylinder, "Old Lantern", boatRoot.transform, new Vector3(0, 0.18f, 1.2f), new Vector3(0.16f, 0.12f, 0.16f), Glow("Lamp Glass", C(1f, .85f, .6f), C(1f, .6f, .25f) * 4f));
            boatRoot.AddComponent<Floater>();
        }

        static void BuildLamps()
        {
            var root = Obj("Path Lamps", null, Vector3.zero);
            var pole = Lit("Dark Metal", C(.12f, .12f, .13f), 0.55f, 0.8f);
            var glass = Glow("Lamp Glass", C(1f, .85f, .6f), C(1f, .6f, .25f) * 4f);
            var spots = new List<Vector3>();
            foreach (float t in new[] { 0.08f, 0.3f, 0.52f, 0.74f, 0.93f })
            {
                Vector2 p = IslandShape.PathPoint(t);
                Vector2 q = IslandShape.PathPoint(Mathf.Min(1f, t + 0.02f));
                Vector2 side = new Vector2(q.y - p.y, p.x - q.x).normalized * 1.4f * (t < 0.5f ? 1f : -1f);
                p += side;
                spots.Add(new Vector3(p.x, H(p.x, p.y), p.y));
            }
            spots.Add(new Vector3(1.05f, 1.65f, pierEnd + 0.6f));
            foreach (var s in spots)
            {
                var lamp = Obj("Lamp Post", root.transform, s);
                Prim(PrimitiveType.Cylinder, "Pole", lamp.transform, new Vector3(0, 1.3f, 0), new Vector3(0.09f, 1.3f, 0.09f), pole, true);
                Prim(PrimitiveType.Cube, "Cap", lamp.transform, new Vector3(0, 2.78f, 0), new Vector3(0.36f, 0.08f, 0.36f), pole);
                Prim(PrimitiveType.Cube, "Glass", lamp.transform, new Vector3(0, 2.6f, 0), new Vector3(0.24f, 0.32f, 0.24f), glass);
                var l = PointLight("Light", lamp.transform, new Vector3(0, 2.5f, 0), C(1f, .7f, .4f), 10f, 6f);
                cycle.lamps.Add(l);
                cycle.lampIntensities.Add(6f);
            }
        }

        // ───────────────────────── nature ─────────────────────────

        static void BuildTrees()
        {
            var root = Obj("Trees", null, Vector3.zero);
            var bark = Lit("Bark", C(.30f, .23f, .18f), 0.1f);
            var leaves = new[]
            {
                Lit("Leaves Orange", C(.86f, .42f, .10f), 0.05f),
                Lit("Leaves Red", C(.66f, .15f, .07f), 0.05f),
                Lit("Leaves Gold", C(.90f, .66f, .18f), 0.05f),
                Lit("Leaves Brown", C(.55f, .30f, .12f), 0.05f),
            };
            var crowns = new Mesh[4];
            for (int i = 0; i < crowns.Length; i++) crowns[i] = Save(MeshKit.Blob("Crown " + i, 2, 0.35f, 1.6f, i * 7.1f), "Crown" + i + ".asset");

            var rnd = new System.Random(11);
            float Rf(float a, float b) => a + (float)rnd.NextDouble() * (b - a);
            int idx = 0;
            foreach (var p in IslandShape.Trees)
            {
                float y = H(p.x, p.y);
                var tree = Obj("Tree " + idx++, root.transform, new Vector3(p.x, y - 0.15f, p.y), Quaternion.Euler(0, Rf(0, 360), 0));
                float h = Rf(3.2f, 5.2f);
                Prim(PrimitiveType.Cylinder, "Trunk", tree.transform, new Vector3(0, h / 2f, 0), new Vector3(Rf(.26f, .36f), h / 2f, Rf(.26f, .36f)), bark, true,
                    Quaternion.Euler(Rf(-4, 4), 0, Rf(-4, 4)));
                for (int b = 0; b < 2; b++)
                    Prim(PrimitiveType.Cylinder, "Branch", tree.transform, new Vector3(0, h * Rf(.6f, .8f), 0), new Vector3(.12f, Rf(.7f, 1.1f), .12f), bark,
                        rot: Quaternion.Euler(Rf(30, 50), b * 180 + Rf(-30, 30), 0));
                int main = rnd.Next(leaves.Length);
                int blobs = rnd.Next(4, 7);
                for (int c = 0; c < blobs; c++)
                {
                    Vector3 off = new Vector3(Rf(-1.1f, 1.1f), h + Rf(-0.3f, 1.2f), Rf(-1.1f, 1.1f));
                    float s = Rf(1.1f, 1.9f);
                    var mat = rnd.NextDouble() < 0.75 ? leaves[main] : leaves[rnd.Next(leaves.Length)];
                    MeshObj("Crown", tree.transform, crowns[rnd.Next(crowns.Length)], mat, off, new Vector3(s, s * Rf(.75f, .95f), s), Quaternion.Euler(0, Rf(0, 360), 0));
                }
            }
        }

        static void BuildRocks()
        {
            var root = Obj("Rocks", null, Vector3.zero);
            var rockA = Lit("Rock", C(.46f, .43f, .40f), 0.12f);
            var rockB = Lit("Rock Dark", C(.31f, .29f, .28f), 0.2f);
            var shapes = new Mesh[6];
            for (int i = 0; i < shapes.Length; i++) shapes[i] = Save(MeshKit.Blob("Rock " + i, 2, 0.55f, 1.3f, 3f + i * 5.3f, -0.35f), "Rock" + i + ".asset");

            var rnd = new System.Random(5);
            float Rf(float a, float b) => a + (float)rnd.NextDouble() * (b - a);

            // shoreline boulders
            for (int i = 0; i < 70; i++)
            {
                float ang = Rf(0, Mathf.PI * 2f);
                Vector2 dir = new Vector2(Mathf.Cos(ang), Mathf.Sin(ang));
                float r = 25f;
                while (r < 70f && H(dir.x * r, dir.y * r) > 0.8f) r += 0.5f;
                r += Rf(-3f, 4f);
                Vector2 p = dir * r;
                if (Mathf.Abs(p.x) < 4f && p.y < -10f) continue; // keep the pier clear
                float y = H(p.x, p.y);
                float s = Rf(0.8f, 3.2f);
                MeshObj("Boulder", root.transform, shapes[rnd.Next(shapes.Length)], rnd.NextDouble() < 0.5 ? rockA : rockB,
                    new Vector3(p.x, y - s * 0.25f, p.y), new Vector3(s * Rf(.8f, 1.4f), s * Rf(.6f, 1f), s * Rf(.8f, 1.4f)),
                    Quaternion.Euler(Rf(-15, 15), Rf(0, 360), Rf(-15, 15)), collider: true).isStatic = true;
            }
            // rocks on the cliffs and hills
            int placed = 0;
            for (int t = 0; t < 3000 && placed < 40; t++)
            {
                float x = Rf(-45, 45), z = Rf(-45, 45);
                float y = H(x, z);
                if (y < 1.5f || IslandShape.Slope(x, z) < 0.3f) continue;
                if (IslandShape.PathDistance(x, z) < 2f) continue;
                float s = Rf(0.6f, 2.2f);
                MeshObj("Cliff Rock", root.transform, shapes[rnd.Next(shapes.Length)], rockA,
                    new Vector3(x, y - s * 0.3f, z), new Vector3(s, s * Rf(.5f, .9f), s), Quaternion.Euler(0, Rf(0, 360), 0), collider: true).isStatic = true;
                placed++;
            }
            // a small reef out at sea (foam will gather around it)
            for (int i = 0; i < 7; i++)
            {
                Vector2 p = new Vector2(-62f + Rf(-6, 6), 18f + i * 3.5f + Rf(-2, 2));
                float s = Rf(1.5f, 3.5f);
                MeshObj("Reef Rock", root.transform, shapes[rnd.Next(shapes.Length)], rockB, new Vector3(p.x, Rf(-1.2f, 0.2f), p.y),
                    new Vector3(s, s * 0.7f, s), Quaternion.Euler(0, Rf(0, 360), 0)).isStatic = true;
            }
        }

        static void BuildGrass()
        {
            var verts = new List<Vector3>();
            var colors = new List<Color>();
            var uvs = new List<Vector2>();
            var normals = new List<Vector3>();
            var tris = new List<int>();
            var rnd = new System.Random(21);
            float Rf(float a, float b) => a + (float)rnd.NextDouble() * (b - a);

            int clumps = 0;
            for (int t = 0; t < 40000 && clumps < 5200; t++)
            {
                float x = Rf(-48, 48), z = Rf(-48, 48);
                float y = H(x, z);
                if (y < 1.7f) continue;
                if (IslandShape.Slope(x, z) > 0.33f) continue;
                if (IslandShape.PathDistance(x, z) < 1.0f) continue;
                Vector2 p = new Vector2(x, z);
                if ((p - IslandShape.Lighthouse).magnitude < 4.6f) continue;
                if ((p - IslandShape.House).magnitude < 4.2f) continue;
                clumps++;
                Color ground = IslandShape.GroundColor(new Vector3(x, y, z), 1f);
                int blades = rnd.Next(3, 6);
                for (int b = 0; b < blades; b++)
                {
                    float a = Rf(0, Mathf.PI * 2f);
                    Vector3 basePos = new Vector3(x + Rf(-0.25f, 0.25f), y - 0.05f, z + Rf(-0.25f, 0.25f));
                    Vector3 side = new Vector3(Mathf.Cos(a), 0, Mathf.Sin(a)) * Rf(0.035f, 0.06f);
                    float height = Rf(0.35f, 0.85f);
                    Vector3 lean = new Vector3(Rf(-0.25f, 0.25f), 0, Rf(-0.25f, 0.25f));
                    int i0 = verts.Count;
                    verts.Add(basePos - side);
                    verts.Add(basePos + side);
                    verts.Add(basePos + Vector3.up * height + lean);
                    Color root = ground * 0.7f; root.a = 1;
                    Color tip = Color.Lerp(ground, new Color(.95f, .78f, .45f), Rf(0.3f, 0.7f)); tip.a = 1;
                    colors.Add(root); colors.Add(root); colors.Add(tip);
                    uvs.Add(Vector2.zero); uvs.Add(Vector2.zero); uvs.Add(new Vector2(0, 1));
                    normals.Add(Vector3.up); normals.Add(Vector3.up); normals.Add(Vector3.up);
                    tris.Add(i0); tris.Add(i0 + 1); tris.Add(i0 + 2);
                }
            }
            var mesh = new Mesh { name = "Dry Grass", indexFormat = IndexFormat.UInt32 };
            mesh.SetVertices(verts);
            mesh.SetColors(colors);
            mesh.SetUVs(0, uvs);
            mesh.SetNormals(normals);
            mesh.SetTriangles(tris, 0);
            mesh.RecalculateBounds();
            Save(mesh, "Grass.asset");

            var mat = new Material(Find("LanternIsland/Ground")) { name = "Dry Grass" };
            mat.SetFloat("_Cull", 0f);
            mat.SetFloat("_Sway", 1f);
            mat.SetFloat("_Detail", 0.15f);
            mat.SetFloat("_Smoothness", 0.05f);
            Save(mat, "Grass.mat");
            var go = MeshObj("Dry Grass", null, mesh, mat, Vector3.zero);
            go.GetComponent<MeshRenderer>().shadowCastingMode = ShadowCastingMode.Off;
        }

        // ───────────────────────── hero & camera ─────────────────────────

        static HeroController BuildHero()
        {
            Vector2 s = IslandShape.Spawn;
            var root = new GameObject("Hero");
            root.transform.position = new Vector3(s.x, H(s.x, s.y) + 0.15f, s.y);
            Vector2 look = IslandShape.Lighthouse - s;
            root.transform.rotation = Quaternion.LookRotation(new Vector3(look.x, 0, look.y));
            root.layer = 2; // Ignore Raycast, so the camera does not bump into the hero

            var cc = root.AddComponent<CharacterController>();
            cc.height = 1.8f; cc.radius = 0.32f; cc.center = new Vector3(0, 0.92f, 0);
            cc.stepOffset = 0.45f; cc.slopeLimit = 50f; cc.skinWidth = 0.04f;

            var coat = Lit("Hero Coat", C(.16f, .21f, .33f), 0.2f);
            var scarf = Lit("Hero Scarf", C(.66f, .14f, .10f), 0.1f);
            var hat = Lit("Hero Hat", C(.86f, .60f, .16f), 0.1f);
            var pants = Lit("Hero Trousers", C(.25f, .20f, .17f), 0.15f);
            var boots = Lit("Hero Boots", C(.12f, .08f, .06f), 0.35f);
            var skin = Lit("Hero Skin", C(.93f, .74f, .60f), 0.3f);
            var eye = Lit("Hero Eyes", C(.05f, .04f, .04f), 0.8f);
            var metal = Lit("Dark Metal", C(.12f, .12f, .13f), 0.55f, 0.8f);
            var lampGlass = Glow("Lamp Glass", C(1f, .85f, .6f), C(1f, .6f, .25f) * 4f);

            Transform Leg(string name, float x)
            {
                var pivot = Obj(name, root.transform, new Vector3(x, 0.92f, 0)).transform;
                Prim(PrimitiveType.Capsule, "Leg", pivot, new Vector3(0, -0.44f, 0), new Vector3(0.17f, 0.44f, 0.17f), pants);
                Prim(PrimitiveType.Cube, "Boot", pivot, new Vector3(0, -0.84f, 0.05f), new Vector3(0.18f, 0.14f, 0.3f), boots);
                return pivot;
            }
            var legL = Leg("Leg L", -0.11f);
            var legR = Leg("Leg R", 0.11f);

            var body = Obj("Body", root.transform, Vector3.zero).transform;
            Prim(PrimitiveType.Capsule, "Coat", body, new Vector3(0, 1.27f, 0), new Vector3(0.46f, 0.38f, 0.32f), coat);
            Prim(PrimitiveType.Cylinder, "Coat Hem", body, new Vector3(0, 0.98f, 0), new Vector3(0.5f, 0.1f, 0.36f), coat);
            Prim(PrimitiveType.Cylinder, "Scarf", body, new Vector3(0, 1.62f, 0), new Vector3(0.3f, 0.05f, 0.3f), scarf);
            Prim(PrimitiveType.Cube, "Scarf Tail", body, new Vector3(0.09f, 1.44f, -0.17f), new Vector3(0.1f, 0.32f, 0.04f), scarf, rot: Quaternion.Euler(-8, 0, 6));
            Prim(PrimitiveType.Sphere, "Head", body, new Vector3(0, 1.84f, 0), Vector3.one * 0.3f, skin);
            Prim(PrimitiveType.Sphere, "Hat", body, new Vector3(0, 1.92f, -0.01f), new Vector3(0.32f, 0.22f, 0.32f), hat);
            Prim(PrimitiveType.Sphere, "Pompom", body, new Vector3(0, 2.04f, -0.02f), Vector3.one * 0.1f, hat);
            Prim(PrimitiveType.Sphere, "Eye L", body, new Vector3(-0.06f, 1.86f, 0.135f), Vector3.one * 0.04f, eye);
            Prim(PrimitiveType.Sphere, "Eye R", body, new Vector3(0.06f, 1.86f, 0.135f), Vector3.one * 0.04f, eye);
            Prim(PrimitiveType.Sphere, "Nose", body, new Vector3(0, 1.82f, 0.15f), Vector3.one * 0.05f, skin);

            Transform Arm(string name, float x)
            {
                var pivot = Obj(name, body, new Vector3(x, 1.57f, 0)).transform;
                Prim(PrimitiveType.Capsule, "Sleeve", pivot, new Vector3(0, -0.3f, 0), new Vector3(0.13f, 0.3f, 0.13f), coat);
                Prim(PrimitiveType.Sphere, "Hand", pivot, new Vector3(0, -0.62f, 0), Vector3.one * 0.1f, skin);
                return pivot;
            }
            var armL = Arm("Arm L", -0.29f);
            var armR = Arm("Arm R", 0.29f);

            // little lantern in the right hand
            var lantern = Obj("Hand Lantern", armR, new Vector3(0, -0.8f, 0.05f)).transform;
            Prim(PrimitiveType.Cube, "Lantern Glass", lantern, Vector3.zero, new Vector3(0.12f, 0.16f, 0.12f), lampGlass);
            Prim(PrimitiveType.Cube, "Lantern Top", lantern, new Vector3(0, 0.1f, 0), new Vector3(0.14f, 0.04f, 0.14f), metal);
            Prim(PrimitiveType.Cylinder, "Lantern Handle", lantern, new Vector3(0, 0.15f, 0), new Vector3(0.02f, 0.05f, 0.02f), metal);
            var light = PointLight("Lantern Light", lantern, Vector3.zero, C(1f, .65f, .35f), 7f, 3f);

            foreach (var r in root.GetComponentsInChildren<Renderer>()) r.gameObject.layer = 2;

            var hero = root.AddComponent<HeroController>();
            hero.body = body;
            hero.legLeft = legL; hero.legRight = legR;
            hero.armLeft = armL; hero.armRight = armR;
            hero.lantern = light;
            return hero;
        }

        static void BuildCamera(HeroController hero)
        {
            var go = new GameObject("Main Camera") { tag = "MainCamera" };
            var cam = go.AddComponent<Camera>();
            cam.fieldOfView = 55f;
            cam.nearClipPlane = 0.1f;
            cam.farClipPlane = 1500f;
            cam.clearFlags = CameraClearFlags.Skybox;
            cam.allowHDR = true;
            cam.allowMSAA = true;
            go.AddComponent<AudioListener>();

            var data = cam.GetUniversalAdditionalCameraData();
            data.renderPostProcessing = true;
            data.requiresDepthTexture = true;
            data.antialiasing = AntialiasingMode.None;

            Vector3 back = -hero.transform.forward * 6f + Vector3.up * 2.6f;
            go.transform.position = hero.transform.position + back;
            go.transform.LookAt(hero.transform.position + Vector3.up * 1.5f);

            var orbit = go.AddComponent<OrbitCamera>();
            orbit.target = hero.transform;

            var hud = go.AddComponent<IslandHud>();
            hud.cycle = cycle;
            hud.hero = hero;
        }
    }
}
