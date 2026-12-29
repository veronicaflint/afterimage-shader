Shader "Hidden/Afterimage/StudyGlow"
{
    Properties
    {
        _MainTex ("Frame", 2D) = "black" {}
        _Tight ("Bloom", 2D) = "black" {}
        _Wide ("Halo", 2D) = "black" {}
    }
    SubShader
    {
        Cull Off ZWrite Off ZTest Always
        CGINCLUDE
        #include "UnityCG.cginc"
        sampler2D _MainTex, _Tight, _Wide;
        float4 _MainTex_TexelSize;
        float2 _Dir;

        float4 Blur(v2f_img i) : SV_Target
        {
            float2 d = _Dir * abs(_MainTex_TexelSize.xy);
            float4 a = tex2D(_MainTex,i.uv) * .227027;
            a += .316216 * (tex2D(_MainTex,i.uv + 1.384615*d) + tex2D(_MainTex,i.uv - 1.384615*d));
            a += .070270 * (tex2D(_MainTex,i.uv + 3.230769*d) + tex2D(_MainTex,i.uv - 3.230769*d));
            return a;
        }

        float4 Finish(v2f_img i) : SV_Target
        {
            float3 scene = tex2D(_MainTex, i.uv).rgb;
            float3 tight = tex2D(_Tight, i.uv).rgb;
            float3 wide = tex2D(_Wide, i.uv).rgb;
            float3 rgb = scene + .34 * max(0, tight - .22) + .26 * max(0, wide - .055);
            float2 d = i.uv-.5;
            rgb += float3(.003,.006,.014)*exp2(-6*dot(d,d));
            // Compress the bright glow while keeping the background deep.
            return float4(saturate((rgb * (2.51 * rgb + .03)) / (rgb * (2.43 * rgb + .59) + .14)), 1);
        }
        ENDCG
        Pass
        {
            CGPROGRAM
            #pragma vertex vert_img
            #pragma fragment Blur
            ENDCG
        }
        Pass
        {
            CGPROGRAM
            #pragma vertex vert_img
            #pragma fragment Finish
            ENDCG
        }
    }
}
