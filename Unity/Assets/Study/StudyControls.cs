using UnityEngine;
using static UnityEngine.Mathf;

namespace Afterimage.Study
{
    // Edit a runtime copy. Neither a scan nor a brush stroke changes a source asset.
    public sealed class StudyControls : MonoBehaviour
    {
        public Material[] looks;
        public Camera lens;
        Material live, returns;
        MeshFilter filter, cloud;
        Vector3[] vertices;
        int[] indices;
        Mesh[] meshes;
        bool hasMask, push, dragging, painting, paused, hidden, checking, captured;
        int current, shape, style, comparison = -1;
        float yaw, pitch, clock, zoom=1, captureDensity, now;
        Vector2 last;
        readonly StudyScan scan = new StudyScan();
        struct Stroke { public Vector3 point; public float start, end; }
        readonly Stroke[] strokes = new Stroke[3];
        bool held;
        static readonly string[] Keys = { "PointCloud","Intensity","GaussianEdge","EdgeWidth","Density","Radius",
            "Stretch","Softness","Scatter","Erosion","Voltage","Reach","Speed","Signal" };
        static readonly string[] Labels = { "Point cloud","Intensity","Gaussian edge","Edge width","Density","Radius",
            "Stretch","Softness","Scatter","Erosion","Voltage","Reach","Speed","Signal" };
        static readonly string[] Channels = { "Composite","Splats","Edge","Charge","Coverage","Emission","Points" };
        static readonly string[] Styles = { "Original","LiDAR","Kinect v1","ToF" };
        static readonly string[] Info = { "Surface samples", "Angular sweeps  /  range", "Structured light  /  depth", "Time of flight  /  return" };
        static readonly string[] Tests = { "Baseline","Gaussian","Rim" };
        static readonly Color Mint = new Color(.51f,.96f,.86f);
        static readonly Color Slate = new Color(.10f,.13f,.18f);
        static readonly Color Dim = new Color(.66f,.74f,.82f);
        static readonly Color Ink = new Color(.048f,.061f,.092f);
        float Scale => Min(Screen.width/1030f, Screen.height/752f, Max(1,Screen.height/880f));
        float Panel => hidden ? 0 : 336*Scale;
        float Mix => live.GetFloat("_PointCloud");
        bool City => shape==3;
        string Model(int i) => i==0 && hasMask ? "Mask" : meshes[i].name;

        void Start()
        {
            filter=GetComponent<MeshFilter>();
            hasMask=filter.sharedMesh.name!="Knot";
            meshes=new[] { filter.sharedMesh, StudyMeshes.Create(hasMask ? StudyMeshes.Shape.Knot : StudyMeshes.Shape.Ripple),
                StudyMeshes.Create(StudyMeshes.Shape.Sphere), StudyScan.Street() };
            live=new Material(looks[3]);
            GetComponent<MeshRenderer>().sharedMaterial=live;
            returns=new Material(Resources.Load<Material>("AfterimageAir"));
            var child=new GameObject("Range capture");
            child.transform.SetParent(transform,false);
            cloud=child.AddComponent<MeshFilter>();
            var renderer=child.AddComponent<MeshRenderer>();
            renderer.sharedMaterial=returns;
            renderer.shadowCastingMode=UnityEngine.Rendering.ShadowCastingMode.Off;
            child.SetActive(false);
            Choose(3);
            Shape(0);
            checking=System.Array.IndexOf(System.Environment.GetCommandLineArgs(),"-afterimageCheck")>=0;
            if (checking)
            {
                Application.runInBackground=true;
                StartCoroutine(CheckPlayer());
            }
        }

        void OnDestroy()
        {
            if(live) Destroy(live);
            if(returns) Destroy(returns);
            if(cloud && cloud.sharedMesh) Destroy(cloud.sharedMesh);
            if(meshes!=null) for(int i=1;i<meshes.Length;i++) Destroy(meshes[i]);
        }

        void Choose(int index)
        {
            current=index;
            live.CopyPropertiesFromMaterial(looks[index]);
            live.SetFloat("_City",City?1:0);
            comparison=-1; style=0; push=false; captured=false;
            ClearBrush();
        }

        void Shape(int index)
        {
            shape=index;
            filter.sharedMesh=meshes[index];
            vertices=filter.sharedMesh.vertices;
            indices=filter.sharedMesh.triangles;
            GetComponent<AfterimageAir>().samples=City?67500:26000;
            live.SetFloat("_City",City?1:0);
            Fit();
            captured=false;
            if(style!=0) Rescan();
        }

        void Fit()
        {
            yaw=City?35:163; pitch=City?-27:2; zoom=1;
            Pose();
            ClearBrush();
        }

        void Pose()
        {
            // Rotate about the world horizontal axis after yaw, keeping the city upright.
            transform.localRotation=City ? Quaternion.AngleAxis(pitch,Vector3.right)*Quaternion.AngleAxis(yaw,Vector3.up)
                : Quaternion.Euler(pitch,yaw,5);
            lens.rect=new Rect(0,0,1-Panel/Screen.width,1);
            float focal=(City?2.38f:3.35f)*zoom*Min(1,(Screen.width-Panel)/Screen.height);
            lens.fieldOfView=2*Atan(1/focal)*Rad2Deg;
            bool mask=hasMask && shape==0;
            lens.transform.position=mask ? new Vector3(-.18f*Sin(yaw*Deg2Rad),-.032f,-2.47f)
                : new Vector3(0,City?.012f:-.012f,-2.4f);
        }

        void Compare(int i)
        {
            Choose(3);
            comparison=i;
            live.SetFloat("_Intensity",.72f);
            live.SetFloat("_Voltage",1.5f);
            live.SetFloat("_GaussianEdge",i==1?.93f:0);
            live.SetFloat("_EdgeWidth",i==2?2.35f:.28f);
        }

        void Sensor(int i)
        {
            style=i;
            comparison=-1;
            if(Mix<=0) live.SetFloat("_PointCloud",1);
            live.SetFloat("_Style",style);
            live.SetFloat("_Output",0);
            push=true;
            ClearBrush();
            if(i==0) captured=false;
            else if(!captured) Rescan();
            else Sample();
        }

        void Rescan()
        {
            ClearBrush();
            scan.Capture(filter.sharedMesh, transform, lens);
            captured=true;
            Sample();
        }

        void Sample()
        {
            captureDensity=Round(live.GetFloat("_Density"));
            if(cloud.sharedMesh) Destroy(cloud.sharedMesh);
            cloud.sharedMesh=scan.Sample(style,captureDensity);
        }

        void ClearBrush()
        {
            held=false;
            for(int i=0;i<3;i++) strokes[i].end=-10;
        }

        void Release()
        {
            if(held) strokes[0].end=now;
            held=false;
        }

        // Pick the closest face of the original mesh without adding a physics dependency.
        bool Raycast(Ray ray, out Vector3 point)
        {
            Vector3 origin=transform.InverseTransformPoint(ray.origin), dir=transform.InverseTransformDirection(ray.direction);
            float closest=10;
            for(int i=0;i<indices.Length;i+=3)
            {
                Vector3 a=vertices[indices[i]], u=vertices[indices[i+1]]-a, v=vertices[indices[i+2]]-a;
                Vector3 h=Vector3.Cross(dir,v), s=origin-a;
                float det=Vector3.Dot(u,h);
                if(Abs(det)<1e-10f) continue;
                float x=Vector3.Dot(s,h)/det;
                if(x<0 || x>1) continue;
                var q=Vector3.Cross(s,u);
                float y=Vector3.Dot(dir,q)/det;
                if(y<0 || x+y>1) continue;
                float d=Vector3.Dot(v,q)/det;
                if(d>0 && d<closest) closest=d;
            }
            point=origin+dir*closest;
            return closest<10;
        }

        bool Press(Vector2 pos)
        {
            Vector3 p;
            if(style!=0)
            {
                if(!scan.Pick(lens,transform,pos,out p)) { Release(); return false; }
            }
            else
            {
                if(!Raycast(lens.ScreenPointToRay(pos),out p)) { Release(); return false; }
            }
            if(held && (p-strokes[0].point).magnitude<.027f) return true;
            Release();
            strokes[2]=strokes[1]; strokes[1]=strokes[0];
            strokes[0]=new Stroke { point=p, start=now, end=float.PositiveInfinity };
            held=true;
            return true;
        }

        // Analytic damped springs. A tap rings briefly and a held press maintains a gap.
        void Brush()
        {
            var weights=Vector4.zero;
            for(int i=0;i<3;i++)
            {
                Stroke s=strokes[i];
                float t=Max(0,now-s.end), age=Max(0,now-s.start);
                if(t>=1.55f || Mix<=0) continue;
                float kick=.74f*Sin(15*age)*Exp(-4.7f*age), hold=.83f*(1-Exp(-28*Min(age,s.end-s.start)));
                weights[i]=(kick+hold*Cos(9*t)*Exp(-4.3f*t))/(1+.33f*i);
                live.SetVector("_Hit"+i,transform.TransformPoint(s.point));
            }
            live.SetVector("_Pressure",weights);
            live.SetFloat("_Brush",.16f/zoom);
        }

        void Update()
        {
            now=Time.unscaledTime;
            if(!paused) clock+=Time.deltaTime;
            if(!checking) InputFrame();
            Pose();
            Brush();
            live.SetFloat("_Clock",clock);
            bool show=style!=0 && (Mix>0 || live.GetFloat("_Output")==6);
            cloud.gameObject.SetActive(show);
            if(show)
            {
                if(Round(live.GetFloat("_Density"))!=captureDensity) Sample();
                returns.CopyMatchingPropertiesFromMaterial(live);
                returns.SetFloat("_Layer",2);
                returns.renderQueue=3000;
            }
        }

        void InputFrame()
        {
            for(int i=0;i<looks.Length;i++) if(Input.GetKeyDown(KeyCode.Alpha1+i)) Choose(i);
            if(Input.GetKeyDown(KeyCode.H)) hidden=!hidden;
            if(Input.GetKeyDown(KeyCode.Space)) paused=!paused;
            if(Input.GetKeyDown(KeyCode.R)) Choose(current);
            if(Input.GetKeyDown(KeyCode.Tab)) Shape((shape+1)%meshes.Length);
            Vector2 pos=Input.mousePosition;
            bool inside=pos.x<Screen.width-Panel && (hidden || (pos.y>81*Scale && pos.y<Screen.height-68*Scale));
            if(inside) zoom=Clamp(zoom*Pow(1.12f,Input.mouseScrollDelta.y),.65f,3);
            // Legacy input also maps the first touch to the primary pointer.
            if(Input.GetMouseButtonDown(0) || Input.GetMouseButtonDown(1))
            {
                last=pos; dragging=inside;
                painting=push && Mix>0 && Input.GetMouseButtonDown(0);
            }
            if(!Input.GetMouseButton(0) && !Input.GetMouseButton(1)) dragging=false;
            if(dragging && painting && inside) Press(pos);
            else Release();
            if(dragging && !painting)
            {
                Vector2 d=(pos-last)/Scale;
                yaw-=d.x*.36f; pitch=Clamp(pitch+d.y*.36f,-85,City?-3:85);
            }
            last=pos;
        }

        static void Fill(Rect r, Color tint)
        {
            GUI.color=tint;
            GUI.DrawTexture(r,Texture2D.whiteTexture);
            GUI.color=Color.white;
        }

        static void Text(Rect r, string label, Color color, int size=13, TextAnchor anchor=TextAnchor.MiddleLeft)
        {
            var font=new GUIStyle(GUI.skin.label){alignment=anchor,fontSize=size};
            font.normal.textColor=color;
            GUI.Label(r,label,font);
        }

        static bool Button(float x,float y,float w,string label,bool on=false)
        {
            var r=new Rect(x,y,w-3,32);
            Fill(r,on?Mint:r.Contains(Event.current.mousePosition)?new Color(.18f,.27f,.32f):Slate);
            Text(r,label,on?Ink:Color.white,13,TextAnchor.MiddleCenter);
            return GUI.Button(r,GUIContent.none,GUIStyle.none);
        }

        void OnGUI()
        {
            if(!live || hidden) return;
            float s=Scale, w=Screen.width/s, h=Screen.height/s, left=w-336;
            GUI.matrix=Matrix4x4.Scale(new Vector3(s,s,1));
            Fill(new Rect(left,0,336,h),Ink);
            for(int i=0;i<4;i++) if(Button(20+i*80,20,80,Model(i),shape==i)) Shape(i);
            if(Button(left-199,20,44,"-")) zoom=Max(.65f,zoom/1.2f);
            if(Button(left-155,20,91,"Fit  "+RoundToInt(zoom*100)+"%")) Fit();
            if(Button(left-64,20,44,"+")) zoom=Min(3,zoom*1.2f);
            float x=(left-628)*.5f;
            for(int i=0;i<5;i++) if(Button(x+i*108,h-73,108,looks[i].name,current==i)) Choose(i);
            if(Button(x+540,h-73,88,paused?"Resume":"Pause",paused)) paused=!paused;
            Text(new Rect(0,h-40,left,32),(push && Mix>0 ? "Drag to push   /   Right drag to orbit" : "Drag to orbit")+
                "     /     Wheel to zoom     /     R reset     /     H hide",Dim,12,TextAnchor.MiddleCenter);
            x=left+18;
            Text(new Rect(x,16,300,32),"A F T E R I M A G E",Mint,17);
            Text(new Rect(x,16,300,32),"EDGE STUDY",Dim,11,TextAnchor.MiddleRight);
            for(int i=0;i<3;i++) if(Button(x+i*101,58,101,Tests[i],comparison==i)) Compare(i);
            float y=101;
            for(int i=0;i<Keys.Length;i++)
            {
                string key="_"+Keys[i];
                var range=live.shader.GetPropertyRangeLimits(live.shader.FindPropertyIndex(key));
                float value=live.GetFloat(key);
                Text(new Rect(x,y,110,24),Labels[i],i<4?Mint:Dim);
                GUI.color=Color.clear;
                float next=GUI.HorizontalSlider(new Rect(x+111,y+4,132,20),value,range.x,range.y);
                GUI.color=Color.white;
                if(Abs(next-value)>.0001f)
                {
                    next=Keys[i]=="Density"?Round(next):Round(next*100)/100;
                    if(i==0 && value==0 && next>0) push=true;
                    if(i==0 && next==0) ClearBrush();
                    comparison=-1;
                    live.SetFloat(key,next);
                }
                float fill=124*InverseLerp(range.x,range.y,next);
                Fill(new Rect(x+115,y+11,124,3),Slate);
                Fill(new Rect(x+115,y+11,fill,3),i<4?Mint:Dim);
                Fill(new Rect(x+113+fill,y+6,5,12),Color.white);
                string display=i==0 || i==2 ? RoundToInt(next*100)+"%" : next.ToString(i==4?"0":"0.00");
                Text(new Rect(x+244,y,54,24),display,Color.white,13,TextAnchor.MiddleRight);
                y+=26;
                if(i==3) { Fill(new Rect(x,y+4,298,1),Slate); y+=11; }
            }
            y+=8;
            Text(new Rect(x,y,300,22),"POINT CLOUD",Mint,11);
            Text(new Rect(x,y,300,22),Info[style],Dim,12,TextAnchor.MiddleRight);
            y+=28;
            for(int i=0;i<4;i++) if(Button(x+76*i,y,76,Styles[i],style==i && Mix>0)) Sensor(i);
            y+=37;
            if(Button(x,y,101,"Orbit",!push || Mix==0)) push=false;
            if(Button(x+101,y,101,"Push",push && Mix>0)) { push=true; if(Mix==0) Sensor(style); }
            if(style!=0) { if(Button(x+202,y,101,"Rescan")) Rescan(); }
            else if(Button(x+202,y,101,Mix>0?"Cloud off":"Cloud on")) { if(Mix>0) {live.SetFloat("_PointCloud",0); ClearBrush();} else Sensor(0); }
            y+=45;
            Text(new Rect(x,y,300,20),"OUTPUT",Mint,11);
            if(style!=0) Text(new Rect(x,y,300,20),scan.Count.ToString("N0")+" returns",Dim,12,TextAnchor.MiddleRight);
            y+=25;
            for(int i=0;i<Channels.Length;i++)
            {
                bool clicked=i<3 ? Button(x+i*101,y,101,Channels[i],live.GetFloat("_Output")==i)
                    : Button(x+(i-3)*76,y+37,76,Channels[i],live.GetFloat("_Output")==i);
                if(clicked) live.SetFloat("_Output",i);
            }
            if(h>=788)
            {
                bool points=Mix>0;
                string a=points ? "Push points away, then release them." : "Gaussian edge spreads splats outward.";
                string b=points ? "Orbit to inspect depth and rescan." : "Edge width widens the rim on the mesh.";
                if(Mix>=1 && live.GetFloat("_GaussianEdge")>0) b="Lower Point cloud to see Gaussian splats.";
                if(live.GetFloat("_Intensity")==0 && live.GetFloat("_GaussianEdge")>0) b="Raise Intensity to see Gaussian splats.";
                Fill(new Rect(x,h-78,298,1),Slate);
                Text(new Rect(x,h-70,300,20),points?"POINT INTERACTION":"EDGE COMPARISON",Mint,11);
                Text(new Rect(x,h-49,300,20),a,Dim);
                Text(new Rect(x,h-30,300,20),b,Dim);
            }
        }

        System.Collections.IEnumerator CheckPlayer()
        {
            for(int i=0;i<12;i++) yield return null;
            paused=true;
            foreach(string step in new[]{"Startup","KnotOrRipple","Sphere","Street","Baseline","Gaussian","Rim",
                "Original","LiDAR","Pushed","Returned","Kinect","ToF","Rescan","PrimaryCloud",
                "OriginalPushed","OriginalReturned","OutputPoints"})
            {
                switch(step)
                {
                    case "KnotOrRipple": Shape(1); break;
                    case "Sphere": Shape(2); break;
                    case "Street": Shape(3); break;
                    case "Baseline": Compare(0); break;
                    case "Gaussian": Compare(1); break;
                    case "Rim": Compare(2); break;
                    case "Original": Choose(3); Sensor(0); break;
                    case "LiDAR": Sensor(1); break;
                    case "Pushed":
                        if(!Press(lens.pixelRect.center)) Debug.LogError("Missed street centre");
                        yield return new WaitForSecondsRealtime(.21f); break;
                    case "Returned": Release(); yield return new WaitForSecondsRealtime(1.7f); break;
                    case "Kinect": Sensor(2); break;
                    case "ToF": Sensor(3); break;
                    case "Rescan": yaw+=48; Pose(); Rescan(); break;
                    case "PrimaryCloud": Shape(0); Sensor(2); break;
                    case "OriginalPushed":
                        Shape(3); Sensor(0);
                        if(!Press(lens.pixelRect.center)) Debug.LogError("Missed original street");
                        yield return new WaitForSecondsRealtime(.21f); break;
                    case "OriginalReturned": Release(); yield return new WaitForSecondsRealtime(1.7f); break;
                    case "OutputPoints": Sensor(2); live.SetFloat("_Output",6); break;
                }
                yield return null; yield return null; yield return new WaitForEndOfFrame();
                var prev=RenderTexture.active;
                var target=RenderTexture.GetTemporary(1000,1000,24,RenderTextureFormat.ARGB32);
                var rect=lens.rect;
                lens.rect=new Rect(0,0,1,1);
                lens.targetTexture=target;
                lens.Render();
                RenderTexture.active=target;
                var frame=new Texture2D(1000,1000,TextureFormat.RGB24,false);
                frame.ReadPixels(new Rect(0,0,1000,1000),0,0);
                frame.Apply();
                lens.targetTexture=null;
                lens.rect=rect;
                RenderTexture.active=prev;
                RenderTexture.ReleaseTemporary(target);
                System.IO.File.WriteAllBytes("Unity-"+step+".png",frame.EncodeToPNG());
                Destroy(frame);
                Debug.Log($"Afterimage | {step} {Model(shape)} {scan.Count} returns {live.GetVector("_Pressure")}");
            }
            Application.Quit();
        }
    }
}
