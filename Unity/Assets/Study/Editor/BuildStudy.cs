using System;
using System.IO;
using System.Linq;
using UnityEngine;
using UnityEditor;
using UnityEditor.SceneManagement;

namespace Afterimage.Study
{
    public static class BuildStudy
    {
        [Serializable] class Looks { public Look[] looks = null; }
        [Serializable] class Look
        {
            public string name = "", Color = "", SplatTint = "", ArcTint = "";
            public float Intensity = 0, PointCloud = 0, GaussianEdge = 0, Density = 0, Radius = 0, Stretch = 0, Softness = 0, Scatter = 0;
            public float EdgeWidth = 0, Erosion = 0, Voltage = 0, Reach = 0, Speed = 0;
        }

        static Material Make(string path, string shaderName)
        {
            var shader = Shader.Find(shaderName);
            if (!shader || ShaderUtil.ShaderHasError(shader)) throw new Exception(shaderName);
            var mat = AssetDatabase.LoadAssetAtPath<Material>(path);
            if (!mat)
            {
                mat = new Material(shader);
                AssetDatabase.CreateAsset(mat, path);
            }
            else mat.shader = shader;
            EditorUtility.SetDirty(mat);
            return mat;
        }

        static Material CreateLook(Look p)
        {
            var mat = Make("Assets/Afterimage/Looks/"+p.name+".mat", "Afterimage/Surface");
            foreach (var field in typeof(Look).GetFields())
            {
                if (field.Name == "name") continue;
                string key = "_"+field.Name;
                if (!mat.HasProperty(key)) throw new Exception(key);
                if (field.FieldType == typeof(float)) mat.SetFloat(key,(float)field.GetValue(p));
                else if (ColorUtility.TryParseHtmlString((string)field.GetValue(p),out var color))
                    mat.SetColor(key,color);
            }
            mat.SetFloat("_Span",1);
            mat.SetFloat("_Signal",1);
            mat.SetFloat("_Output",0);
            mat.SetFloat("_Clock",-1);
            return mat;
        }

        const string SceneFile = "Assets/Study/Afterimage.unity";
        static string Folder => Path.GetFullPath(Path.Combine(Application.dataPath,"../.."));

        public static void Build()
        {
            if (!Application.isBatchMode) throw new Exception("Build the sample in batch mode.");
            var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
            Make("Assets/Afterimage/Resources/AfterimageAir.mat","Afterimage/Air");
            var json = File.ReadAllText(Path.Combine(Folder,"Presets.json"));
            var looks = JsonUtility.FromJson<Looks>(json).looks.Select(CreateLook).ToArray();
            AssetDatabase.SaveAssets();

            const string path = "Assets/Study/Knot.asset";
            var generated = StudyMeshes.Create(StudyMeshes.Shape.Knot);
            var mesh = AssetDatabase.LoadAssetAtPath<Mesh>(path);
            if (!mesh)
            {
                mesh = generated;
                AssetDatabase.CreateAsset(mesh, path);
            }
            else
            {
                EditorUtility.CopySerialized(generated, mesh);
                EditorUtility.SetDirty(mesh);
                UnityEngine.Object.DestroyImmediate(generated);
            }
            AssetDatabase.SaveAssets();
            if (!mesh.isReadable || mesh.triangles.Length != 69120) throw new Exception("Unexpected study mesh.");
            var subject = new GameObject("Study");
            subject.AddComponent<MeshFilter>().sharedMesh = mesh;
            var renderer = subject.AddComponent<MeshRenderer>();
            renderer.sharedMaterial = looks[3];
            subject.transform.rotation = Quaternion.Euler(2,163,5);
            subject.AddComponent<AfterimageAir>();
            var camera = new GameObject("Study Camera").AddComponent<Camera>();
            camera.tag = "MainCamera";
            camera.transform.position = new Vector3(0,-.012f,-2.35f);
            camera.nearClipPlane = .01f;
            camera.farClipPlane = 100;
            camera.fieldOfView = 33;
            camera.allowHDR = true;
            camera.allowMSAA = false;
            camera.clearFlags = CameraClearFlags.SolidColor;
            camera.backgroundColor = new Color(.042f,.048f,.075f,1f);
            var glow = camera.gameObject.AddComponent<StudyGlow>();
            glow.shader = Shader.Find("Hidden/Afterimage/StudyGlow");
            glow.subject = renderer;
            var controls = subject.AddComponent<StudyControls>();
            controls.lens = camera;
            controls.looks = looks;
            EditorSceneManager.SaveScene(scene,SceneFile);
            EditorBuildSettings.scenes = new [] {new EditorBuildSettingsScene(SceneFile,true)};
            Render();
            Package();
        }

        public static void Package()
        {
            var folder = Directory.CreateDirectory(Path.Combine(Folder,"Packages"));
            AssetDatabase.ExportPackage("Assets/Afterimage", Path.Combine(folder.FullName,"Afterimage.unitypackage"),
                ExportPackageOptions.Recurse);
            Debug.Log("Afterimage | Exported shader package");
        }

        public static void Distribute()
        {
            var dir = Path.Combine(Folder,"Saved");
            Directory.CreateDirectory(Path.Combine(dir,"Player"));
            Package();
            var report = BuildPipeline.BuildPlayer(new[] {SceneFile}, Path.Combine(dir,"Player","Afterimage.exe"),
                BuildTarget.StandaloneWindows64, BuildOptions.None);
            if (report.summary.result != UnityEditor.Build.Reporting.BuildResult.Succeeded)
                throw new Exception("Failed to build Windows preview");
            Debug.Log("Afterimage | Exported shader package and player");
        }

        public static void Reel() => Capture(true);
        public static void Render() => Capture(false);

        static void Capture(bool animate)
        {
            ShaderUtil.allowAsyncCompilation = false;
            EditorSceneManager.OpenScene(SceneFile);
            var s = UnityEngine.Object.FindFirstObjectByType<StudyControls>();
            var renderer = s.GetComponent<MeshRenderer>();
            var air = s.GetComponent<AfterimageAir>();
            var cam = s.lens;
            var saveTo = Path.Combine(Folder,"Saved",animate ? "Frames" : "Unity");
            Directory.CreateDirectory(saveTo);
            const int size = 1280;
            var target = new RenderTexture(size,size,24, RenderTextureFormat.ARGB32);
            var tex = new Texture2D(size,size,TextureFormat.RGB24,false);
            var original = renderer.sharedMaterial;
            var material = new Material(original);
            renderer.sharedMaterial = material;
            cam.targetTexture = target;
            var prev = RenderTexture.active;
            try
            {
                void Frame(string name)
                {
                    air.Sync();
                    cam.Render();
                    RenderTexture.active = target;
                    tex.ReadPixels(new Rect(0,0,size,size),0,0);
                    tex.Apply();
                    if (animate) File.WriteAllBytes(Path.Combine(saveTo,name+".jpg"),tex.EncodeToJPG(98));
                    else File.WriteAllBytes(Path.Combine(saveTo,name+".png"),tex.EncodeToPNG());
                    if (!animate) Debug.Log("Afterimage | Captured "+name);
                }
                if (animate)
                {
                    // Hold the sampling frequency during transitions so the centres stay registered.
                    const int fps = 30, perLook = 90;
                    float clock = 0;
                    for (int i=0; i<perLook*s.looks.Length; i++)
                    {
                        int j = i/perLook;
                        float t = Mathf.SmoothStep(0,1,(i%perLook-49)/40f);
                        material.Lerp(s.looks[j],s.looks[(j+1)%s.looks.Length],t);
                        material.SetFloat("_Density",61);
                        float speed = material.GetFloat("_Speed");
                        clock += speed/fps;
                        material.SetFloat("_Clock",clock/Mathf.Max(.01f,speed));
                        float a = Mathf.PI*2*i/(perLook*s.looks.Length);
                        float yaw = -26*Mathf.Cos(a+.25f);
                        s.transform.rotation = Quaternion.Euler(2+4*Mathf.Sin(a),180+yaw,5*Mathf.Cos(a));
                        cam.transform.position = new Vector3(0,-.012f,-2.4f+.13f*Mathf.Sin(a*2));
                        Frame(i.ToString("D4"));
                    }
                    Debug.Log("Afterimage | Captured 450 frames");
                    return;
                }
                byte[] previous = null;
                foreach (var m in s.looks)
                {
                    material.CopyPropertiesFromMaterial(m);
                    material.SetFloat("_Clock",1.62f);
                    Frame(m.name);
                    var pixels = tex.GetRawTextureData();
                    if (pixels.Max() < 90 || (previous != null && previous.SequenceEqual(pixels)))
                        throw new Exception("Blank or duplicate preset render " + m.name);
                    previous = pixels;
                }
                material.CopyPropertiesFromMaterial(original);
                material.SetFloat("_Clock",1.62f);
                air.enabled = false;
                Frame("Surface");
                air.enabled = true;
                for (int i=1;i<=6;i++) { material.SetFloat("_Output",i); Frame("Output"+i); }
                material.SetFloat("_Output",0);
                material.SetFloat("_PointCloud",.5f);
                Frame("PointMix");
                material.SetFloat("_PointCloud",1);
                Frame("PointCorona");
                material.SetFloat("_Signal",0);
                Frame("Bypass");
                byte[] clean = tex.GetRawTextureData();
                material.SetFloat("_Signal",1);
                material.SetTexture("_Control",Texture2D.blackTexture);
                Frame("BlackMask");
                if (!clean.SequenceEqual(tex.GetRawTextureData()))
                    throw new Exception("Black control mask changed the image.");
                material.SetTexture("_Control",Texture2D.whiteTexture);
                material.SetFloat("_Intensity",0);
                material.SetFloat("_Voltage",0);
                Frame("PointCloud");
                byte[] cloud = tex.GetRawTextureData();
                if (clean.SequenceEqual(cloud) || cloud.Max() < 90)
                    throw new Exception("Point cloud must work without splats or voltage.");
                air.enabled = false;
                Frame("PointSurface");
                byte[] pointSurface = tex.GetRawTextureData();
                if (pointSurface.Max() < 90 || clean.SequenceEqual(pointSurface) || cloud.SequenceEqual(pointSurface))
                    throw new Exception("Check the point field and Air samples.");
                air.enabled = true;
                material.SetFloat("_PointCloud",0);
                Frame("Zero");
                if (!clean.SequenceEqual(tex.GetRawTextureData()))
                    throw new Exception("Zero signal did not match the unmodified base.");
                Debug.Log("Afterimage | Signal, black mask and zero settings match.");
            }
            finally
            {
                RenderTexture.active = prev;
                cam.targetTexture = null;
                renderer.sharedMaterial = original;
                air.Sync();
                UnityEngine.Object.DestroyImmediate(material);
                UnityEngine.Object.DestroyImmediate(tex);
                UnityEngine.Object.DestroyImmediate(target);
            }
        }
    }
}
