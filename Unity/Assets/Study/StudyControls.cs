using UnityEngine;

namespace Afterimage.Study
{
    // Only edits a private material while playing. The preset assets remain intact.
    public sealed class StudyControls : MonoBehaviour
    {
        public Material[] looks;
        public Camera lens;
        Material live;
        int current, shape;
        MeshFilter filter;
        Mesh[] meshes;
        bool adjust, hidden, paused;
        float yaw = 163, pitch = 2, clock;
        static readonly string[] Names = { "Signal", "Intensity", "Density", "Radius", "Stretch",
            "Softness", "Scatter", "EdgeWidth", "Erosion", "Voltage", "Reach", "Speed" };
        static readonly string[] Outputs = { "Composite", "Splats", "Edge", "Charge", "Coverage", "Emission" };
        static readonly Color Ink = new Color(.045f, .055f, .09f, .92f);
        static readonly Color Mint = new Color(.48f, .94f, .88f);

        void Start()
        {
            filter = GetComponent<MeshFilter>();
            meshes = new[] { filter.sharedMesh, StudyMeshes.Create(StudyMeshes.Shape.Ripple),
                StudyMeshes.Create(StudyMeshes.Shape.Sphere) };
            live = new Material(looks[3]);
            GetComponent<MeshRenderer>().sharedMaterial = live;
            Choose(3);
            if (System.Array.IndexOf(System.Environment.GetCommandLineArgs(),"-afterimageCheck") >= 0)
            {
                Application.runInBackground = true;
                StartCoroutine(CheckPlayer());
            }
        }

        void OnDestroy()
        {
            if (live) Destroy(live);
            if (meshes != null) for (int i=1; i<meshes.Length; i++) Destroy(meshes[i]);
        }

        void Shape(int i)
        {
            shape = i;
            filter.sharedMesh = meshes[i];
        }

        System.Collections.IEnumerator CheckPlayer()
        {
            adjust = true;
            for (int i=0; i<12; ++i) yield return null;
            for (int i=0; i<meshes.Length; i++)
            {
                Shape(i);
                Choose(3-i);
                yield return null;
                yield return new WaitForEndOfFrame();
                var target = RenderTexture.GetTemporary(900,900,24,RenderTextureFormat.ARGB32);
                var prev = RenderTexture.active;
                lens.targetTexture = target;
                lens.Render();
                RenderTexture.active = target;
                var tex = new Texture2D(900,900,TextureFormat.RGB24,false);
                tex.ReadPixels(new Rect(0,0,900,900),0,0);
                tex.Apply();
                lens.targetTexture = null;
                RenderTexture.active = prev;
                RenderTexture.ReleaseTemporary(target);
                System.IO.File.WriteAllBytes("StudyCheck"+i+".png",tex.EncodeToPNG());
                Destroy(tex);
            }
            Application.Quit();
        }

        void Choose(int i)
        {
            current = i;
            live.CopyPropertiesFromMaterial(looks[current]);
        }

        void Update()
        {
            if (!paused) clock += Time.deltaTime;
            live.SetFloat("_Clock", clock);
            transform.localRotation = Quaternion.Euler(pitch, yaw, 5);
            lens.transform.position = new Vector3(0,hidden ? -.012f : -.055f,hidden ? -2.35f : -2.65f);
        }

        static void RectFill(Rect rect, Color color)
        {
            GUI.color = color;
            GUI.DrawTexture(rect, Texture2D.whiteTexture);
            GUI.color = Color.white;
        }

        static bool Tab(Rect r, string label, bool active, int size = 14)
        {
            RectFill(r, active ? Mint : r.Contains(Event.current.mousePosition) ? new Color(.15f,.23f,.28f) : Ink);
            var style = new GUIStyle(GUI.skin.label) { alignment = TextAnchor.MiddleCenter, fontSize = size };
            style.normal.textColor = active ? Color.black : Color.white;
            return GUI.Button(r, label, style);
        }

        void OnGUI()
        {
            if (!live) return;
            float scale = Mathf.Min(Screen.width/840f, Screen.height/600f, Mathf.Max(1,Screen.height/900f));
            GUI.matrix = Matrix4x4.Scale(new Vector3(scale,scale,1));
            float w = Screen.width/scale, h = Screen.height/scale;
            var e = Event.current;
            if (e.type == EventType.KeyDown)
            {
                int number = (int)e.keyCode - (int)KeyCode.Alpha1;
                if (number >= 0 && number < looks.Length) Choose(number);
                if (e.keyCode == KeyCode.H) hidden = !hidden;
                if (e.keyCode == KeyCode.Space) paused = !paused;
                if (e.keyCode == KeyCode.R) Choose(current);
                if (e.keyCode == KeyCode.Tab) Shape((shape+1)%meshes.Length);
            }
            if (hidden || (e.mousePosition.y < h-94 && (!adjust || e.mousePosition.x < w-290)))
            {
                if (e.type == EventType.MouseDrag)
                {
                    yaw -= e.delta.x * .37f;
                    pitch = Mathf.Clamp(pitch-e.delta.y*.37f,-85,85);
                }
                if (e.type == EventType.ScrollWheel)
                    lens.fieldOfView = Mathf.Clamp(lens.fieldOfView + e.delta.y, 12, 70);
            }
            if (hidden) return;
            for (int i=0; i<meshes.Length; i++)
                if (Tab(new Rect(16+i*84,16,82,32),meshes[i].name,shape==i,13)) Shape(i);
            float x = (w-748)/2;
            for (int i = 0; i < looks.Length; i++)
                if (Tab(new Rect(x+108*i,h-76,106,36),looks[i].name,current==i)) Choose(i);
            if (Tab(new Rect(x+550,h-76,96,36),"Adjust",adjust)) adjust = !adjust;
            if (Tab(new Rect(x+648,h-76,100,36),paused?"Resume":"Pause",paused)) paused = !paused;
            var hint = new GUIStyle(GUI.skin.label) { alignment = TextAnchor.MiddleCenter, fontSize = 12 };
            hint.normal.textColor = new Color(.68f,.74f,.83f);
            GUI.Label(new Rect(0,h-36,w,24),"Drag to orbit     /     Scroll to zoom     /     1–5 presets     /     R reset look     /     H hide controls",hint);
            if (!adjust) return;
            x = w-274;
            RectFill(new Rect(x-12,16,270,454),Ink);
            GUI.Label(new Rect(x,25,245,25),"AFTERIMAGE    /    "+looks[current].name.ToUpperInvariant());
            float y = 60;
            foreach (var key in Names)
            {
                int index = live.shader.FindPropertyIndex("_"+key);
                Vector2 limits = live.shader.GetPropertyRangeLimits(index);
                float value = live.GetFloat("_"+key);
                GUI.Label(new Rect(x,y,82,22), key == "EdgeWidth" ? "Edge width" : key);
                value = GUI.HorizontalSlider(new Rect(x+84,y+6,110,20), value,limits.x,limits.y);
                GUI.Label(new Rect(x+202,y,48,22), value.ToString("0.00"));
                live.SetFloat("_"+key,value);
                y += 27;
            }
            for (int i=0; i<Outputs.Length; i++)
                if (Tab(new Rect(x+(i%3)*82,y+(i/3)*33,80,30),Outputs[i],live.GetFloat("_Output")==i,12))
                    live.SetFloat("_Output",i);
        }
    }
}
