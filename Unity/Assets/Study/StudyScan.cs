using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;
using static UnityEngine.Mathf;

namespace Afterimage.Study
{
    // One depth capture, held in model space. Change sensors without changing the view sampled.
    public sealed class StudyScan
    {
        const int Size = 512;
        readonly float[] depth = new float[Size*Size];
        readonly List<Vector3> anchors = new List<Vector3>();
        Matrix4x4 back;
        float focal;
        public int Count => anchors.Count;

        public void Capture(Mesh mesh, Transform model, Camera lens)
        {
            var view = lens.transform.worldToLocalMatrix * model.localToWorldMatrix;
            focal = 1 / Tan(lens.fieldOfView * Deg2Rad * .5f);
            back = view.inverse;
            var p = mesh.vertices;
            var tri = mesh.triangles;
            for (int i=0; i<p.Length; ++i)
            {
                Vector3 v = view.MultiplyPoint3x4(p[i]);
                p[i] = new Vector3((1+focal*v.x/v.z)*Size*.5f-.5f, (1+focal*v.y/v.z)*Size*.5f-.5f, 1/v.z);
            }
            System.Array.Clear(depth, 0, depth.Length);
            // Rasterize reciprocal depth to resolve occlusion without a GPU readback.
            for (int k=0; k<tri.Length; k+=3)
            {
                Vector3 a=p[tri[k]], b=p[tri[k+1]], c=p[tri[k+2]], u=b-a, v=c-a;
                float det=u.x*v.y-u.y*v.x;
                if (Abs(det)<.000001f) continue;
                int x0=Max(0,CeilToInt(Min(a.x,Min(b.x,c.x)))), x1=Min(Size-1,FloorToInt(Max(a.x,Max(b.x,c.x))));
                int y0=Max(0,CeilToInt(Min(a.y,Min(b.y,c.y)))), y1=Min(Size-1,FloorToInt(Max(a.y,Max(b.y,c.y))));
                for (int y=y0; y<=y1; y++)
                for (int x=x0; x<=x1; x++)
                {
                    float s=((x-a.x)*v.y-(y-a.y)*v.x)/det, t=((y-a.y)*u.x-(x-a.x)*u.y)/det;
                    int pixel=y*Size+x;
                    if (s>=0 && t>=0 && s+t<=1) depth[pixel]=Max(depth[pixel],a.z+u.z*s+v.z*t);
                }
            }
        }

        float Range(float x,float y)
        {
            if (Abs(x)>=1 || Abs(y)>=1) return 0;
            float d=depth[FloorToInt((y+1)*Size*.5f)*Size+FloorToInt((x+1)*Size*.5f)];
            return d>0 ? 1/d : 0;
        }

        public Mesh Sample(int style, float density)
        {
            bool lidar=style==1, structured=style==2;
            int rows=RoundToInt((lidar?65:structured?183:140)*Sqrt(Max(8,density)/64));
            int cols=lidar ? RoundToInt(rows*3.6f) : rows;
            float a=Atan(1/focal), du=2f/cols, dv=2f/rows, lo=float.MaxValue, hi=0;
            var data=new List<Vector2>();
            uint state=342;
            anchors.Clear();
            for(int j=0;j<rows;j++)
            for(int i=0;i<cols;i++)
            {
                float u=(i+.5f)*du-1, v=(j+.5f)*dv-1;
                float x=lidar ? Tan(u*a)*focal : u, y=lidar ? Tan(v*a)*Sqrt(focal*focal+x*x) : v;
                float z=Range(x,y);
                if (z<=0) continue;
                state=unchecked(1664525u*state+1013904223u);
                float seed=state/4294967296f, d=z, near=Range(x-du,y);
                float dx=(z-near)/du, dy=(z-Range(x,y+dv))/dv;
                if (structured)
                {
                    float other=Range(x-2*du,y);
                    if ((other>0 && other<z-.06f) || (near==0 && seed<.7f) || seed<.027f) continue;
                    d=720/Round(720/z)+(seed-.5f)*.004f;
                }
                else if (!lidar) d+=(seed-.5f)*.009f;
                float range=lidar ? z*Sqrt(1+(x*x+y*y)/(focal*focal)) : z;
                lo=Min(lo,range); hi=Max(hi,range);
                data.Add(new Vector2(range,Min(1,2.15f*2.15f/(z*z*Sqrt(1+dx*dx+dy*dy)))));
                anchors.Add(back.MultiplyPoint3x4(new Vector3(x*d/focal,y*d/focal,d)));
            }
            var p=new Vector3[Count*4];
            var n=new Vector3[p.Length];
            var uv=new Vector2[p.Length];
            var seedUV=new Vector2[p.Length];
            var indices=new int[Count*6];
            for (int i=0;i<Count;i++)
            {
                int k=4*i, t=6*i;
                Vector2 range=data[i];
                range.x=(range.x-lo)/Max(.05f,hi-lo);
                for(int j=0;j<4;j++)
                {
                    p[k+j]=anchors[i];
                    n[k+j]=Vector3.up;
                    uv[k+j]=new Vector2(j&1,j>>1);
                    seedUV[k+j]=range;
                }
                indices[t]=k; indices[t+1]=k+1; indices[t+2]=k+2;
                indices[t+3]=k+2; indices[t+4]=k+1; indices[t+5]=k+3;
            }
            return new Mesh { name="Range returns",indexFormat=IndexFormat.UInt32,
                vertices=p,normals=n,uv=uv,uv2=seedUV,triangles=indices,bounds=new Bounds(Vector3.zero,Vector3.one*4) };
        }

        // Pick from visible returns, even when the model has rotated since the scan.
        public bool Pick(Camera lens, Transform model, Vector2 screen, out Vector3 hit)
        {
            var view=lens.transform.worldToLocalMatrix*model.localToWorldMatrix;
            float f=1/Tan(lens.fieldOfView*Deg2Rad*.5f), best=.044f*.044f;
            Vector2 cursor=(screen-lens.pixelRect.center)*(2f/lens.pixelHeight);
            int index=-1;
            for(int i=0;i<Count;i++)
            {
                var v=view.MultiplyPoint3x4(anchors[i]);
                float dx=f*v.x/v.z-cursor.x, dy=f*v.y/v.z-cursor.y;
                if(dx*dx+dy*dy<best) { best=dx*dx+dy*dy; index=i; }
            }
            hit=index<0 ? Vector3.zero : anchors[index];
            return index>=0;
        }

        public static Mesh Street()
        {
            var data=Resources.Load<TextAsset>("Street");
            using var input=new System.IO.BinaryReader(new System.IO.MemoryStream(data.bytes));
            int count=input.ReadInt32(), size=input.ReadInt32();
            var p=new Vector3[count];
            var n=new Vector3[count];
            var colors=new Color[count];
            var indices=new int[size];
            Vector3 Read() => new Vector3(input.ReadSingle(),input.ReadSingle(),-input.ReadSingle());
            for(int i=0;i<count;i++)
            {
                p[i]=Read(); n[i]=Read();
                colors[i]=new Color(input.ReadSingle(),input.ReadSingle(),input.ReadSingle());
            }
            // Mirroring Z reverses winding. Keep the street's single-sided windows facing out.
            for(int i=0;i<size;i+=3)
            {
                indices[i]=input.ReadInt32();
                indices[i+2]=input.ReadInt32();
                indices[i+1]=input.ReadInt32();
            }
            return new Mesh { name="Street",indexFormat=IndexFormat.UInt32, vertices=p,
                normals=n,colors=colors,triangles=indices };
        }
    }
}
