using UnityEngine;

namespace Afterimage.Study
{
    // This camera post effect is only for the stand-alone Built-in demo.
    [ExecuteAlways]
    public sealed class StudyGlow : MonoBehaviour
    {
        public Shader shader;
        public Renderer subject;
        Material glow;
        void OnDisable()
        {
            if (glow) DestroyImmediate(glow);
        }

        void OnRenderImage(RenderTexture src, RenderTexture dst)
        {
            if (!shader || (subject && subject.sharedMaterial.GetFloat("_Output") > .5f))
            {
                Graphics.Blit(src, dst);
                return;
            }
            if (!glow) glow = new Material(shader) { hideFlags = HideFlags.HideAndDontSave };
            RenderTexture Blur(RenderTexture input, int step, float radius)
            {
                var w = Mathf.Max(1, src.width / step);
                var h = Mathf.Max(1, src.height / step);
                var a = RenderTexture.GetTemporary(w,h,0,RenderTextureFormat.ARGBHalf);
                var b = RenderTexture.GetTemporary(w,h,0,RenderTextureFormat.ARGBHalf);
                a.filterMode = b.filterMode = FilterMode.Bilinear;
                glow.SetVector("_Dir", new Vector4(radius * step * input.width / src.width,0));
                Graphics.Blit(input,a,glow,0);
                glow.SetVector("_Dir", new Vector4(0,radius));
                Graphics.Blit(a,b,glow,0);
                RenderTexture.ReleaseTemporary(a);
                return b;
            }
            var tight = Blur(src, 3, 1.1f);
            var wide = Blur(tight, 12, 1.3f);
            glow.SetTexture("_Tight", tight);
            glow.SetTexture("_Wide", wide);
            Graphics.Blit(src,dst,glow,1);
            RenderTexture.ReleaseTemporary(tight);
            RenderTexture.ReleaseTemporary(wide);
        }
    }
}
