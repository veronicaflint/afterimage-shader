using System.Linq;
using UnityEditor;
using UnityEngine;

namespace Afterimage.Editor
{
    public static class ApplyAfterimage
    {
        const string Path = "Tools/Afterimage/Apply to selected mesh…";

        [MenuItem(Path, true)]
        static bool Available()
        {
            var target = Selection.activeGameObject;
            return target && !EditorUtility.IsPersistent(target) &&
                target.TryGetComponent(out MeshFilter filter) && filter.sharedMesh &&
                target.TryGetComponent(out MeshRenderer renderer) && renderer.sharedMaterials.Length == 1;
        }

        [MenuItem(Path)]
        static void Apply()
        {
            var target = Selection.activeGameObject;
            var mesh = target.GetComponent<MeshFilter>().sharedMesh;
            var renderer = target.GetComponent<MeshRenderer>();
            var file = EditorUtility.SaveFilePanelInProject("Save a new Afterimage material",
                "Afterimage " + target.name, "mat", "Select a location for the editable material.");
            if (string.IsNullOrEmpty(file)) return;
            string presetPath = AssetDatabase.FindAssets("Afterimage t:Material")
                .Select(AssetDatabase.GUIDToAssetPath).FirstOrDefault(p=>p.EndsWith("/Looks/Afterimage.mat"));
            var preset = presetPath == null ? null : AssetDatabase.LoadAssetAtPath<Material>(presetPath);
            var material = preset ? new Material(preset) : new Material(Shader.Find("Afterimage/Surface"));
            var src = renderer.sharedMaterial;
            if (src && (src.HasProperty("_BaseMap") || src.HasProperty("_MainTex")))
            {
                material.mainTexture = src.mainTexture;
                material.mainTextureScale = src.mainTextureScale;
                material.mainTextureOffset = src.mainTextureOffset;
            }
            if (src && (src.HasProperty("_BaseColor") || src.HasProperty("_Color"))) material.color = src.color;
            var size = mesh.bounds.size;
            material.SetFloat("_Span", Mathf.Max(.0001f, size.x, size.y, size.z));
            AssetDatabase.CreateAsset(material, AssetDatabase.GenerateUniqueAssetPath(file));
            Undo.RecordObject(renderer, "Apply Afterimage");
            renderer.sharedMaterial = material;
            PrefabUtility.RecordPrefabInstancePropertyModifications(renderer);
            if (!mesh.isReadable)
                Debug.Log("Afterimage surface added. For exterior particles, enable Read/Write and add Afterimage Air.", target);
            else if (!target.GetComponent<AfterimageAir>())
                Undo.AddComponent<AfterimageAir>(target);
            EditorGUIUtility.PingObject(material);
        }
    }
}
