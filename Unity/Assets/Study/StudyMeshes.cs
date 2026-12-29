using UnityEngine;
using static UnityEngine.Mathf;

namespace Afterimage.Study
{
    public static class StudyMeshes
    {
        public enum Shape { Knot, Ripple, Sphere }

        static Vector3 Path(float t, Shape shape)
        {
            if (shape == Shape.Ripple)
            {
                float radius = .335f + .05f*Cos(4*t);
                return new Vector3(radius*Cos(t),radius*Sin(t),.14f*Sin(4*t));
            }
            float r = .137f*(2+Cos(3*t));
            return new Vector3(r*Cos(2*t), r*Sin(2*t), .137f*Sin(3*t));
        }

        public static Mesh Create(Shape shape)
        {
            bool tube = shape != Shape.Sphere;
            int m = tube ? 240 : 96, n = 48;
            var points = new Vector3[(m+1)*(n+1)];
            var normals = new Vector3[points.Length];
            var uv = new Vector2[points.Length];
            var faces = new int[m*n*6];
            for (int i = 0; i <= m; i++)
            {
                float t = 2*PI*i/m;
                var centre = tube ? Path(t,shape) : Vector3.zero;
                var tangent = (Path(t+.001f,shape) - Path(t-.001f,shape)).normalized;
                var a = tube ? Vector3.Cross(tangent,Vector3.forward).normalized :
                    new Vector3(Cos(t),Sin(t),0);
                var b = tube ? Vector3.Cross(tangent,a) : Vector3.forward;
                for (int j = 0; j <= n; j++)
                {
                    float v = tube ? 2*PI*j/n : PI*(.5f-(float)j/n);
                    int k = i*(n+1)+j;
                    normals[k] = a*Cos(v)+b*Sin(v);
                    points[k] = centre + normals[k]*(tube ? .083f : .445f);
                    uv[k] = new Vector2((float)i/m,(float)j/n);
                    if (i == m || j == n) continue;
                    int f = (i*n+j)*6;
                    faces[f] = k; faces[f+1] = k+1; faces[f+2] = k+n+1;
                    faces[f+3] = k+n+1; faces[f+4] = k+1; faces[f+5] = k+n+2;
                }
            }
            return new Mesh { name = shape.ToString(), vertices=points, normals=normals, uv=uv, triangles=faces };
        }
    }
}
