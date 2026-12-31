Shader "Afterimage/Surface"
{
    Properties
    {
        [MainTexture] _MainTex ("Base texture", 2D) = "white" {}
        [MainColor] _Color ("Pigment", Color) = (.82,.8,.76,1)
        _Control ("Control (R splats and points, G voltage, B edge)", 2D) = "white" {}
        _Span ("Reference length in metres", Float) = 1
        _Signal ("Signal", Range(0,1)) = 1
        [Header(Splats and points)]
        _SplatTint ("Tint", Color) = (.18,.69,.94,1)
        _Intensity ("Intensity", Range(0,1)) = .93
        _GaussianEdge ("Gaussian edge", Range(0,1)) = 0
        _PointCloud ("Point cloud", Range(0,1)) = 0
        _Density ("Density", Range(8,150)) = 55
        _Radius ("Radius", Range(.25,2)) = .95
        _Stretch ("Stretch", Range(1,4)) = 2.1
        _Softness ("Softness", Range(0,1)) = .88
        _Scatter ("Scatter in air", Range(0,.2)) = .065
        [Header(Edges)]
        _EdgeWidth ("Edge width", Range(.1,3)) = 1.25
        _Erosion ("Erosion", Range(0,1)) = .84
        [Header(Kirlian corona)]
        _ArcTint ("Discharge", Color) = (.43,.53,1,1)
        _Voltage ("Voltage", Range(0,5)) = 1.85
        _Reach ("Reach in air", Range(0,.32)) = .15
        _Speed ("Pulse speed", Range(0,4)) = 1
        [Header(Inspection)]
        [Enum(Composite,0,Splats,1,Edge,2,Charge,3,Coverage,4,Emission,5,Points,6)] _Output ("Output", Float) = 0
        [HideInInspector] _Clock ("Time override", Float) = -1
        [HideInInspector] _Layer ("Study layer", Float) = 0
        [HideInInspector] _City ("Vertex paint", Float) = 0
        [HideInInspector] _Style ("Sensor", Float) = 0
        [HideInInspector] _Brush ("Contact radius", Float) = .16
        [HideInInspector] _Hit0 ("Hit0", Vector) = (0,0,0,0)
        [HideInInspector] _Hit1 ("Hit1", Vector) = (0,0,0,0)
        [HideInInspector] _Hit2 ("Hit2", Vector) = (0,0,0,0)
        [HideInInspector] _Pressure ("Pressure", Vector) = (0,0,0,0)
    }
    SubShader
    {
        Tags { "RenderType"="TransparentCutout" "Queue"="AlphaTest" "DisableBatching"="True" }
        Pass
        {
            CGPROGRAM
            #pragma target 3.5
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"
            #include "Afterimage.hlsl"
            #include "Interaction.hlsl"
            float _GaussianEdge, _City, _Style, _Brush, _Layer;
            float4 _Pressure, _Hit0, _Hit1, _Hit2;
            sampler2D _MainTex, _Control;
            float4 _MainTex_ST, _Control_ST, _Color, _SplatTint, _ArcTint;
            float _Span, _Signal, _Intensity, _PointCloud, _Density, _Radius, _Stretch, _Softness;
            float _EdgeWidth, _Erosion, _Voltage, _Speed, _Output, _Clock;

            struct Varyings
            {
                float4 pos : SV_POSITION;
                float3 local : TEXCOORD0;
                float3 normal : TEXCOORD1;
                float3 view : TEXCOORD2;
                float2 uv : TEXCOORD3;
                float3 paint : TEXCOORD4;
            };

            Varyings vert(appdata_full i)
            {
                Varyings o;
                o.pos = UnityObjectToClipPos(i.vertex);
                o.local = i.vertex.xyz;
                o.normal = UnityObjectToWorldNormal(i.normal);
                o.view = UnityWorldSpaceViewDir(mul(unity_ObjectToWorld, i.vertex).xyz);
                o.uv = i.texcoord.xy;
                o.paint = i.color.rgb;
                return o;
            }

            float4 frag(Varyings i) : SV_Target
            {
                float3 source = _City > .5 ? i.paint : _Color.rgb * tex2D(_MainTex, TRANSFORM_TEX(i.uv, _MainTex)).rgb;
                float3 mask = tex2D(_Control, TRANSFORM_TEX(i.uv, _Control)).rgb;
                float3 pigment, emission;
                float splats, edge, charge, coverage, points;
                AfterimagePoints_float(i.local, i.normal, i.view, source, mask, _SplatTint.rgb,
                    _ArcTint.rgb, _Span, _Signal, _Intensity, _Density*(_City>.5?1.82:1.), _Radius, _Stretch,
                    _Softness, _EdgeWidth, _Erosion, _Voltage*(_City>.5?.41:1.), _Speed, _Clock < 0 ? _Time.y : _Clock,
                    _PointCloud, pigment, emission, splats, edge, charge, coverage, points);
                float3 kick = AI_Impulse(_WorldSpaceCameraPos.xyz-i.view, _Brush, _Hit0.xyz, _Hit1.xyz, _Hit2.xyz, _Pressure.xyz);
                float mixP = saturate(_PointCloud)*saturate(_Signal);
                coverage = AI_DotCoverage(coverage,mixP,_Style,splats,i.local,kick,_Brush);
                if (_Output > .5)
                {
                    if (_Output>5.5 && _Style>.5) discard;
                    float3 value = _Output < 1.5 ? splats.xxx : _Output < 2.5 ? edge.xxx :
                        _Output < 3.5 ? charge.xxx : _Output < 4.5 ? coverage.xxx :
                        _Output < 5.5 ? emission : points.xxx;
                    return float4(value,1);
                }
                clip(coverage-.5);
                if (_City>.5) return float4(lerp(pigment,source,.38*_Signal*_Intensity*(1.-mixP))+emission*.78,1);
                return float4(AI_Studio(pigment, i.normal, i.view, emission), 1);
            }
            ENDCG
        }
    }
}
