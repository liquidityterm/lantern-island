using UnityEditor;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace LanternIsland.EditorTools
{
    /// <summary>
    /// Switches the project to URP with settings tuned for a MacBook Air M2:
    /// HDR, 4x MSAA, soft shadows to 120 m, depth texture for water foam.
    /// </summary>
    public static class GraphicsSetup
    {
        const string Dir = "Assets/LanternIsland/Settings";

        public static UniversalRenderPipelineAsset Ensure()
        {
            if (PlayerSettings.colorSpace != ColorSpace.Linear)
                PlayerSettings.colorSpace = ColorSpace.Linear;

            var asset = GraphicsSettings.defaultRenderPipeline as UniversalRenderPipelineAsset;
            if (asset == null)
            {
                IslandSceneBuilder.EnsureFolder(Dir);
                var rendererData = ScriptableObject.CreateInstance<UniversalRendererData>();
                AssetDatabase.CreateAsset(rendererData, Dir + "/LanternIsland_Renderer.asset");
                asset = UniversalRenderPipelineAsset.Create(rendererData);
                AssetDatabase.CreateAsset(asset, Dir + "/LanternIsland_URP.asset");
                GraphicsSettings.defaultRenderPipeline = asset;
            }
            if (QualitySettings.renderPipeline != null && QualitySettings.renderPipeline != asset)
                QualitySettings.renderPipeline = asset;

            asset.supportsHDR = true;
            asset.msaaSampleCount = 4;
            asset.renderScale = 1f;
            asset.supportsCameraDepthTexture = true;
            asset.supportsCameraOpaqueTexture = false;
            asset.shadowDistance = 120f;
            asset.shadowCascadeCount = 2;

            var so = new SerializedObject(asset);
            Set(so, "m_MainLightRenderingMode", 1);          // per pixel
            Set(so, "m_MainLightShadowsSupported", true);
            Set(so, "m_MainLightShadowmapResolution", 2048);
            Set(so, "m_AdditionalLightsRenderingMode", 1);   // per pixel
            Set(so, "m_AdditionalLightsPerObjectLimit", 8);
            Set(so, "m_SoftShadowsSupported", true);
            Set(so, "m_Cascade2Split", 0.2f);
            so.ApplyModifiedPropertiesWithoutUndo();

            foreach (var data in GetRendererData(asset))
            {
                var rso = new SerializedObject(data);
                Set(rso, "m_RenderingMode", 0);                 // classic Forward: our shaders use it
                var pp = rso.FindProperty("postProcessData");
                if (pp != null && pp.objectReferenceValue == null)
                {
                    var ppData = AssetDatabase.LoadAssetAtPath<Object>("Packages/com.unity.render-pipelines.universal/Runtime/Data/PostProcessData.asset");
                    if (ppData) pp.objectReferenceValue = ppData;
                }
                rso.ApplyModifiedPropertiesWithoutUndo();
                EditorUtility.SetDirty(data);
            }

            EditorUtility.SetDirty(asset);
            AssetDatabase.SaveAssets();
            return asset;
        }

        static System.Collections.Generic.IEnumerable<Object> GetRendererData(UniversalRenderPipelineAsset asset)
        {
            var so = new SerializedObject(asset);
            var list = so.FindProperty("m_RendererDataList");
            if (list == null || !list.isArray) yield break;
            for (int i = 0; i < list.arraySize; i++)
            {
                var o = list.GetArrayElementAtIndex(i).objectReferenceValue;
                if (o) yield return o;
            }
        }

        static void Set(SerializedObject so, string name, object value)
        {
            var p = so.FindProperty(name);
            if (p == null)
            {
                Debug.Log($"[Lantern Island] URP setting '{name}' not found in this Unity version, skipped.");
                return;
            }
            switch (value)
            {
                case bool b: p.boolValue = b; break;
                case int i: p.intValue = i; break;
                case float f: p.floatValue = f; break;
            }
        }
    }
}
