// Autumn sea: Gerstner waves (the same math as LanternWaves.cs), depth colour,
// foam on wave crests and along the shore, sky reflection and sun glitter.
Shader "LanternIsland/Water"
{
    Properties
    {
        _ShallowColor ("Shallow Colour", Color) = (0.36, 0.50, 0.55, 1)
        _DeepColor ("Deep Colour", Color) = (0.04, 0.11, 0.19, 1)
        _FoamColor ("Foam Colour", Color) = (0.96, 0.94, 0.90, 1)
        _DepthRange ("Depth Range (m)", Float) = 5
        _Clarity ("See-through in shallows", Range(0,1)) = 0.45
        _ShoreFoam ("Shore Foam Width (m)", Float) = 1.3
        _CrestFoam ("Crest Foam", Range(0,3)) = 1.2
        _Reflection ("Sky Reflection", Range(0,1)) = 0.85
    }

    SubShader
    {
        Tags { "RenderType"="Transparent" "Queue"="Transparent" "RenderPipeline"="UniversalPipeline" "IgnoreProjector"="True" }

        Pass
        {
            Name "WaterForward"
            Tags { "LightMode"="UniversalForward" }
            Blend SrcAlpha OneMinusSrcAlpha
            ZWrite Off
            Cull Back

            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE _MAIN_LIGHT_SHADOWS_SCREEN
            #pragma multi_compile _ _ADDITIONAL_LIGHTS_VERTEX _ADDITIONAL_LIGHTS
            #pragma multi_compile_fragment _ _SHADOWS_SOFT _SHADOWS_SOFT_LOW _SHADOWS_SOFT_MEDIUM _SHADOWS_SOFT_HIGH
            #pragma multi_compile_fog

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/DeclareDepthTexture.hlsl"

            CBUFFER_START(UnityPerMaterial)
                half4 _ShallowColor;
                half4 _DeepColor;
                half4 _FoamColor;
                float _DepthRange;
                half _Clarity;
                float _ShoreFoam;
                half _CrestFoam;
                half _Reflection;
            CBUFFER_END

            // set every frame by LanternWaves.cs and DayNightCycle.cs
            float4 _LI_Wave0, _LI_Wave1, _LI_Wave2, _LI_Wave3;
            float _LI_WaveTime;
            half4 _LI_SkyZenith, _LI_SkyHorizon;
            half _LI_Night;

            struct Attributes { float4 positionOS : POSITION; };

            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float3 positionWS : TEXCOORD0;
                float2 baseXZ     : TEXCOORD1;
                float4 screenPos  : TEXCOORD2;
                float  waveHeight : TEXCOORD3;
                float  fogFactor  : TEXCOORD4;
            };

            float3 Gerstner(float4 wave, float3 p, inout float3 tangent, inout float3 binormal)
            {
                float s = wave.z;
                float k = 6.2831853 / max(0.01, wave.w);
                float c = sqrt(9.8 / k);
                float2 d = wave.xy / max(length(wave.xy), 1e-4);
                float f = k * (dot(d, p.xz) - c * _LI_WaveTime);
                float a = s / k;
                float sf = sin(f), cf = cos(f);
                tangent += float3(-d.x * d.x * s * sf, d.x * s * cf, -d.x * d.y * s * sf);
                binormal += float3(-d.x * d.y * s * sf, d.y * s * cf, -d.y * d.y * s * sf);
                return float3(d.x * a * cf, a * sf, d.y * a * cf);
            }

            float3 Waves(float3 p, out float3 normal)
            {
                float3 t = float3(1, 0, 0), b = float3(0, 0, 1);
                float3 disp = Gerstner(_LI_Wave0, p, t, b);
                disp += Gerstner(_LI_Wave1, p, t, b);
                disp += Gerstner(_LI_Wave2, p, t, b);
                disp += Gerstner(_LI_Wave3, p, t, b);
                normal = normalize(cross(b, t));
                return disp;
            }

            float Hash(float2 p)
            {
                p = frac(p * float2(123.34, 456.21));
                p += dot(p, p + 45.32);
                return frac(p.x * p.y);
            }

            float Noise(float2 p)
            {
                float2 i = floor(p), f = frac(p);
                float2 u = f * f * (3.0 - 2.0 * f);
                return lerp(lerp(Hash(i), Hash(i + float2(1, 0)), u.x), lerp(Hash(i + float2(0, 1)), Hash(i + 1), u.x), u.y);
            }

            Varyings vert(Attributes v)
            {
                Varyings o;
                float3 p = TransformObjectToWorld(v.positionOS.xyz);
                float3 n;
                float3 disp = Waves(p, n);
                float3 wp = p + disp;
                o.positionWS = wp;
                o.baseXZ = p.xz;
                o.waveHeight = disp.y;
                o.positionCS = TransformWorldToHClip(wp);
                o.screenPos = ComputeScreenPos(o.positionCS);
                o.fogFactor = ComputeFogFactor(o.positionCS.z);
                return o;
            }

            half4 frag(Varyings i) : SV_Target
            {
                float t = _LI_WaveTime;
                float3 N;
                Waves(float3(i.baseXZ.x, 0, i.baseXZ.y), N);

                // small ripples on top of the big waves
                float2 uv = i.baseXZ;
                float2 g = 0;
                g += float2(0.8, 0.6)   * cos(dot(uv, float2(0.8, 0.6)) * 2.1 + t * 2.0) * 0.07;
                g += float2(-0.5, 0.85) * cos(dot(uv, float2(-0.5, 0.85)) * 3.3 + t * 2.7) * 0.05;
                g += float2(0.95, -0.3) * cos(dot(uv, float2(0.95, -0.3)) * 5.7 + t * 3.6) * 0.035;
                g += float2(0.2, -0.98) * cos(dot(uv, float2(0.2, -0.98)) * 9.1 + t * 4.4) * 0.02;
                N = normalize(N + float3(-g.x, 0, -g.y));

                float3 V = GetWorldSpaceNormalizeViewDir(i.positionWS);

                // how much water is between the surface and the ground behind it
                float2 suv = i.screenPos.xy / i.screenPos.w;
                float sceneEye = LinearEyeDepth(SampleSceneDepth(suv), _ZBufferParams);
                float depth = max(0.0, sceneEye - i.screenPos.w);
                float depthT = saturate(1.0 - exp(-depth / _DepthRange));

                Light ml = GetMainLight(TransformWorldToShadowCoord(i.positionWS));
                half shadow = ml.shadowAttenuation;
                half3 ambient = SampleSH(N);
                half ndl = saturate(dot(N, ml.direction));

                half3 body = lerp(_ShallowColor.rgb, _DeepColor.rgb, depthT);
                half3 col = body * (ambient + ml.color * (0.25 + 0.5 * ndl) * lerp(0.55, 1.0, shadow));

                // reflection of the sky colours (set by the day/night cycle)
                float3 R = reflect(-V, N);
                half3 sky = lerp(_LI_SkyHorizon.rgb, _LI_SkyZenith.rgb, saturate(R.y * 1.6));
                half fres = 0.02 + 0.98 * pow(1.0 - saturate(dot(N, V)), 5.0);
                col = lerp(col, sky, saturate(fres * 1.15) * _Reflection);

                // sun (or moon) glitter
                float3 H = normalize(ml.direction + V);
                half spec = pow(saturate(dot(N, H)), 300.0) * 8.0 + pow(saturate(dot(N, H)), 40.0) * 0.15;
                col += ml.color * spec * shadow;

                #if defined(_ADDITIONAL_LIGHTS)
                uint count = (uint)GetAdditionalLightsCount();
                for (uint li = 0u; li < count; ++li)
                {
                    Light l = GetAdditionalLight(li, i.positionWS);
                    half att = l.distanceAttenuation * l.shadowAttenuation;
                    float3 h2 = normalize(l.direction + V);
                    col += l.color * att * (pow(saturate(dot(N, h2)), 120.0) * 3.0 + body * saturate(dot(N, l.direction)) * 0.5);
                }
                #endif

                // foam: along the shore and on the tops of bigger waves
                float n1 = Noise(uv * 0.55 + float2(t * 0.15, -t * 0.1));
                float n2 = Noise(uv * 1.9 - float2(t * 0.3, t * 0.2));
                float foamNoise = n1 * 0.6 + n2 * 0.4;
                float shore = 1.0 - saturate(depth / max(0.01, _ShoreFoam));
                float bands = 0.6 + 0.4 * sin(depth * 7.0 - t * 2.2 + n1 * 4.0);
                float shoreFoam = saturate(shore * 1.6 * bands - (1.0 - foamNoise) * 0.55);
                float crest = saturate((i.waveHeight - 0.32) * _CrestFoam * 3.0) * smoothstep(0.45, 0.8, foamNoise);
                float foam = saturate(max(shoreFoam, crest));
                half3 foamLit = _FoamColor.rgb * (ambient + ml.color * (0.5 + 0.5 * ndl) * lerp(0.5, 1.0, shadow));
                col = lerp(col, foamLit, foam);

                half alpha = lerp(_Clarity, 1.0, depthT);
                alpha = max(alpha, saturate(fres));
                alpha = max(alpha, foam);
                alpha *= saturate(depth * 3.0 + 0.05);   // soft edge where water touches sand

                col = MixFog(col, i.fogFactor);
                return half4(col, alpha);
            }
            ENDHLSL
        }
    }
    FallBack Off
}
