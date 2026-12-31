Shader "Afterimage/Air"
{
    Properties
    {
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
        Tags { "Queue"="Transparent" "RenderType"="Transparent" "DisableBatching"="True" }
        Pass
        {
            ZWrite Off Cull Off Blend One One
            CGPROGRAM
            #pragma target 3.5
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"
            #include "Air.hlsl"
            #include "Interaction.hlsl"
            float _GaussianEdge, _City, _Style, _Brush, _Layer;
            float4 _Pressure, _Hit0, _Hit1, _Hit2;
            sampler2D _Control;
            float4 _Control_ST, _SplatTint, _ArcTint;
            float _Span, _Signal, _Intensity, _PointCloud, _Density, _Radius, _Stretch, _Softness;
            float _EdgeWidth, _Scatter, _Voltage, _Speed, _Reach, _Clock, _Output;

            struct Sample
            {
                float4 pos : POSITION;
                float3 normal : NORMAL;
                float2 corner : TEXCOORD0;
                float2 seed : TEXCOORD1;
                float2 uv : TEXCOORD2;
            };
            struct Varyings
            {
                float4 pos : SV_POSITION;
                float3 normal : TEXCOORD0;
                float3 view : TEXCOORD1;
                float4 data : TEXCOORD2;
                float2 uv : TEXCOORD3;
            };
            Varyings vert(Sample i)
            {
                Varyings o;
                float3 center = mul(unity_ObjectToWorld, i.pos).xyz;
                o.normal = UnityObjectToWorldNormal(i.normal);
                o.view = UnityWorldSpaceViewDir(center);
                float scale = length(mul((float3x3)unity_ObjectToWorld,float3(1,0,0)));
                float3 offset = AI_AirOffset(i.corner, i.seed, o.normal, o.view, _Span * scale * (_City>.5?.49:1.),
                    _Density, _Radius, _Stretch, _Scatter, _Reach, _Speed, _Clock < 0 ? _Time.y : _Clock,
                    saturate(_PointCloud) * saturate(_Signal));
                float3 kick = AI_Impulse(center,_Brush,_Hit0.xyz,_Hit1.xyz,_Hit2.xyz,_Pressure.xyz);
                offset = AI_DisplayOffset(offset,i.corner,i.seed,o.normal,o.view,_Span*scale,_Layer,
                    _GaussianEdge,_Style,_City,(_Clock<0?_Time.y:_Clock)*_Speed,kick);
                o.pos = mul(UNITY_MATRIX_VP, float4(center + offset, 1));
                o.data = float4(i.corner, i.seed);
                o.uv = TRANSFORM_TEX(i.uv, _Control);
                return o;
            }
            float4 frag(Varyings i) : SV_Target
            {
                float3 control = tex2D(_Control,i.uv).rgb;
                float3 light = AI_AirLight(i.data.xy, i.data.zw, i.normal, i.view,
                    control, _SplatTint.rgb, _ArcTint.rgb, _Signal, _Intensity,
                    _Softness, _EdgeWidth, _Voltage, _Speed, _Clock < 0 ? _Time.y : _Clock,
                    _PointCloud, _Density);
                light = AI_DisplayLight(light,i.data.xy,i.data.zw,i.normal,i.view,_SplatTint.rgb,
                    _Layer,_GaussianEdge,_Style,_City,_Signal,_Intensity,saturate(_PointCloud)*saturate(_Signal),_Output,control.r);
                return float4(light, 0);
            }
            ENDCG
        }
    }
}
