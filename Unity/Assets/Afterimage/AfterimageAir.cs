using System;
using UnityEngine;
using UnityEngine.Rendering;

namespace Afterimage
{
    /// <summary>Optional second draw. Keep the original triangles and sample them only on rebuild.</summary>
    [ExecuteAlways, DisallowMultipleComponent, RequireComponent(typeof(MeshFilter), typeof(MeshRenderer))]
    public sealed class AfterimageAir : MonoBehaviour
    {
        [Range(100, 100000)] public int samples = 26000;
        public int seed = 22;
        Mesh source, cloud;
        Material air, halo;
        GameObject layer, haloLayer;
        MeshRenderer surface;
        int count, bakedSeed;

        void OnEnable()
        {
            surface = GetComponent<MeshRenderer>();
            Rebuild();
        }

        void OnDisable()
        {
            if (layer) layer.SetActive(false);
            if (haloLayer) haloLayer.SetActive(false);
            Release(haloLayer);
            Release(halo);
            haloLayer = null;
            halo = null;
            Release(layer);
            Release(air);
            Release(cloud);
            source = cloud = null;
            layer = null;
            air = null;
        }

        static void Release(UnityEngine.Object obj)
        {
            if (!obj) return;
            if (Application.isPlaying) Destroy(obj);
            else DestroyImmediate(obj);
        }

        [ContextMenu("Resample mesh")]
        public void Rebuild()
        {
            OnDisable();
            source = GetComponent<MeshFilter>().sharedMesh;
            count = samples;
            bakedSeed = seed;
            if (!source || !isActiveAndEnabled) return;
            if (!source.isReadable)
            {
                Debug.LogWarning("Afterimage air needs Read/Write on the source mesh. The surface still works.", this);
                return;
            }
            var template = Resources.Load<Material>("AfterimageAir");
            if (!template) throw new InvalidOperationException("Missing Resources/AfterimageAir material.");
            cloud = SampleMesh(source, Mathf.Clamp(count, 1, 100000), seed);
            air = new Material(template) { hideFlags = HideFlags.HideAndDontSave };
            layer = DrawLayer("Air", air);
            halo = new Material(template) { hideFlags = HideFlags.HideAndDontSave };
            haloLayer = DrawLayer("Gaussian edge", halo);
            Sync();
        }

        GameObject DrawLayer(string label, Material material)
        {
            var child = new GameObject("Afterimage • " + label) { hideFlags = HideFlags.HideAndDontSave };
            child.transform.SetParent(transform, false);
            child.AddComponent<MeshFilter>().sharedMesh = cloud;
            var renderer = child.AddComponent<MeshRenderer>();
            renderer.sharedMaterial = material;
            renderer.shadowCastingMode = ShadowCastingMode.Off;
            renderer.receiveShadows = false;
            renderer.lightProbeUsage = LightProbeUsage.Off;
            renderer.reflectionProbeUsage = ReflectionProbeUsage.Off;
            return child;
        }

        void LateUpdate()
        {
            if (source != GetComponent<MeshFilter>().sharedMesh || count != samples || seed != bakedSeed)
                Rebuild();
            else Sync();
        }

        // A single edited material (or animated runtime copy) drives both draws.
        public void Sync()
        {
            if (!layer) return;
            var mat = surface.sharedMaterial;
            bool visible = surface.enabled && mat && mat.shader.name == "Afterimage/Surface" &&
                mat.GetFloat("_Output") < .5f && mat.GetFloat("_Signal") > 0 &&
                (mat.GetFloat("_Voltage") > 0 || mat.GetFloat("_Intensity") > 0 ||
                 mat.GetFloat("_PointCloud") > 0);
            layer.layer = gameObject.layer;
            layer.SetActive(visible);
            haloLayer.layer = gameObject.layer;
            bool showHalo = visible && mat.GetFloat("_GaussianEdge") > 0 &&
                mat.GetFloat("_Intensity") > 0 && mat.GetFloat("_PointCloud") < 1;
            haloLayer.SetActive(showHalo);
            if (!visible) return;
            air.CopyMatchingPropertiesFromMaterial(mat);
            air.renderQueue = (int)RenderQueue.Transparent;
            if (showHalo)
            {
                halo.CopyMatchingPropertiesFromMaterial(mat);
                halo.SetFloat("_Layer", 1);
                halo.renderQueue = (int)RenderQueue.Transparent;
            }
            var bounds = source.bounds;
            bounds.Expand(2 * Mathf.Abs(mat.GetFloat("_Span")));
            cloud.bounds = bounds;
        }

        public static Mesh SampleMesh(Mesh mesh, int count, int seed)
        {
            var positions = mesh.vertices;
            var normals = mesh.normals;
            var uv = mesh.uv;
            var tri = mesh.triangles;
            var cumulative = new double[tri.Length / 3];
            double area = 0;
            for (int i = 0; i < cumulative.Length; ++i)
            {
                Vector3 a = positions[tri[3*i]], b = positions[tri[3*i+1]], c = positions[tri[3*i+2]];
                cumulative[i] = area += Vector3.Cross(b-a, c-a).magnitude;
            }
            if (area <= 0 || count < 1) throw new ArgumentException("Expected a nonempty triangle mesh and samples.");
            var points = new Vector3[count*4];
            var ns = new Vector3[count*4];
            var corners = new Vector2[count*4];
            var seeds = new Vector2[count*4];
            var coords = new Vector2[count*4];
            var ids = new int[count*6];
            var rng = new System.Random(seed);
            float Draw() => (float)rng.NextDouble();

            for (int i = 0; i < count; ++i)
            {
                // Stratify the area CDF. Dense topology should not get brighter.
                int t = Array.BinarySearch(cumulative, (i + rng.NextDouble()) * area / count);
                if (t < 0) t = ~t;
                int a = tri[3*t], b = tri[3*t+1], c = tri[3*t+2];
                float s = Mathf.Sqrt(Draw()), x = 1-s, y = s*Draw(), z = s-y;
                var p = x*positions[a] + y*positions[b] + z*positions[c];
                var n = normals.Length == positions.Length ? x*normals[a] + y*normals[b] + z*normals[c] :
                    Vector3.Cross(positions[b]-positions[a], positions[c]-positions[a]);
                var tex = uv.Length == positions.Length ? x*uv[a] + y*uv[b] + z*uv[c] : Vector2.zero;
                var rand = new Vector2(Draw(), Draw());
                int k = 4*i;
                for (int j = 0; j < 4; ++j)
                {
                    points[k+j] = p;
                    ns[k+j] = n.normalized;
                    corners[k+j] = new Vector2(j & 1, j >> 1);
                    seeds[k+j] = rand;
                    coords[k+j] = tex;
                }
                ids[i*6] = k; ids[i*6+1] = k+1; ids[i*6+2] = k+2;
                ids[i*6+3] = k+2; ids[i*6+4] = k+1; ids[i*6+5] = k+3;
            }

            return new Mesh
            {
                name = "Afterimage samples", hideFlags = HideFlags.HideAndDontSave,
                indexFormat = IndexFormat.UInt32, vertices = points, normals = ns,
                uv = corners, uv2 = seeds, uv3 = coords, triangles = ids
            };
        }
    }
}
