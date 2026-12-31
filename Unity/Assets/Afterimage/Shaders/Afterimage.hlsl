// Unity Shader Graph File node and the Unreal surface Custom expression.
// All colour math is linear. Local coordinates and the reference span are metres.
#ifndef AFTERIMAGE_SURFACE_INCLUDED
#define AFTERIMAGE_SURFACE_INCLUDED

float3 AI_Random(float3 cell)
{
    float3 p = frac(cell * float3(.1031, .11369, .13787));
    p += dot(p, p.yxz + 19.19);
    return frac((p.xxy + p.yxx) * p.zyx);
}

// A slice through a jittered 3D field. The compact window fades each
// contribution to zero before its lattice site leaves the eight-site stencil.
float3 AI_Lobes(float3 p, float radius, float stretch, float softness)
{
    float3 grid = floor(p);
    float3 f = p - grid;
    float3 sum = 0;
    float footprint = max(length(ddx(p)), length(ddy(p)));
    float variance = .09 * min(1.0, footprint * footprint);
    [unroll]
    for (int k = 0; k < 8; ++k)
    {
        float3 corner = float3(k & 1, (k >> 1) & 1, k >> 2);
        float3 r = AI_Random(grid + corner);
        float3 seed = frac(r.zxy * float3(43.7, 17.9, 29.3));
        float3 axis = normalize(seed - float3(.501, .499, .502));
        float3 delta = f - corner;
        float3 d = delta - (r - .5) * .76;
        float along = dot(d, axis);
        float sigma = radius * lerp(.13, .29, seed.x);
        float a = sigma * sigma;
        float b = a * stretch * stretch;
        float dist = max(0.0, dot(d,d) - along*along) / (a + variance)
                   + along*along / (b + variance);
        float weight = exp2(-.72135 * dist);
        weight = lerp(smoothstep(.12, .42, weight), weight, softness);
        float3 fade = 1.0 - smoothstep(.71, 1.0, abs(delta));
        weight *= fade.x * fade.y * fade.z * a / (a + variance);
        sum += weight * float3(1.0, seed.y, seed.z * seed.z);
    }
    // At a distance, resolve to a continuous surface instead of sparkling.
    return lerp(sum, float3(.38, .19, .13), smoothstep(.32, 1.05, footprint));
}

float AI_Noise(float3 q)
{
    float3 id = floor(q);
    float3 t = frac(q);
    t = t*t*(3.0-2.0*t);
    float4 a = dot(id, float3(1,57,113)) + float4(0,1,57,58);
    float4 v = lerp(frac(sin(a)*43758.54), frac(sin(a+113.0)*43758.54), t.z);
    float2 w = lerp(v.xy, v.zw, t.y);
    return lerp(w.x, w.y, t.x);
}

void AfterimagePoints_float(
    float3 PositionOS, float3 NormalWS, float3 ViewWS, float3 Source, float3 Control,
    float3 SplatTint, float3 ArcTint, float Span, float Signal, float Intensity,
    float Density, float Radius, float Stretch, float Softness, float EdgeWidth,
    float Erosion, float Voltage, float Speed, float Seconds, float PointCloud,
    out float3 Pigment, out float3 Emission, out float Splats, out float Edge,
    out float Charge, out float Coverage, out float Points)
{
    float3 n = normalize(NormalWS);
    float3 v = normalize(ViewWS);
    float3 p = PositionOS / max(.0001, Span);
    float drive = saturate(Signal);
    float mixS = saturate(Intensity * saturate(Control.r)) * drive;
    float mixP = saturate(PointCloud) * saturate(Control.r) * drive;
    float mixK = max(0.0, Voltage) * saturate(Control.g) * drive;
    float facing = abs(dot(n, v));
    Edge = pow(saturate(1.0 - facing), 1.0 / max(.05, EdgeWidth)) * saturate(Control.b);
    // Rotate the lattice away from common modelling axes.
    float3 q = mul(float3x3(.36,.48,-.8, -.8,.6,0, .48,.64,.6), p) * max(1.0, Density);
    float3 field = AI_Lobes(q + 19.3, max(.05, Radius), max(1.0, Stretch), saturate(Softness));
    float3 fine = AI_Lobes(q.yzx * 2.39 + 41.1, .81, 1.6, .88);
    float mass = field.x + fine.x * .37;
    Splats = saturate(1.0 - exp2(-mass * 2.5));
    float dye = (field.y + .37*fine.y) / max(.001, mass);
    float3 tone = lerp(SplatTint, Source, smoothstep(.25, .89, dye));
    float3 cloud = Source*.035 + tone * (Splats * 1.18 + .36 * field.z);
    Pigment = lerp(Source, cloud, mixS);
    float wear = saturate(Erosion) * saturate(Erosion);
    Coverage = saturate(1.0 - mixS * wear * (1.0 - Splats) * (.53 + Edge * 1.05));

    float time = Seconds * Speed;
    float flow = AI_Noise(p*9.0 + float3(.19,.34,-.26)*time);
    float fork = AI_Noise(p*32.0 + 1.7*flow + float3(.49,-.69,.71)*time);
    float vein = abs(fork-.5);
    float threads = exp2(-48.0*vein) + .2*exp2(-8.0*vein);
    float discharge = (.11 + .68*flow*flow + .92*threads) * (1.0 + .42*mixS*field.z);
    Charge = mixK * (Edge * discharge + sqrt(Edge) * threads * .21);
    float3 ion = lerp(ArcTint, float3(.72,.95,1), saturate(.52 * Charge));
    float3 glow = mixS * (tone * (.19 * field.z + .13 * fine.x) + .23 * SplatTint * Edge * Splats);

    // Slice a field of small spheres. Each centre stays inside its own cell,
    // so one lookup suffices and moving the camera never reseeds the dots.
    float3 cell = q * 1.58 + 57.7;
    float3 seed = AI_Random(floor(cell));
    float dist = length(frac(cell) - .5 - .36 * (seed - .5));
    float radius = clamp(.255 * Radius, .14, .30) * (.82 + .24 * seed.y);
    float footprint = min(length(ddx(cell)), length(ddy(cell)));
    float aa = clamp(.55 * footprint, .015, .17);
    float farFade = smoothstep(.50, 1.25, footprint);
    float dotMask = 1.0 - smoothstep(radius - aa, radius + aa, dist);
    float mean = 4.18879 * radius * radius * radius;
    Points = lerp(dotMask, mean, farFade);

    // Retreat into the points progressively instead of clipping the entire
    // mesh at 50%. Resolve subpixel dots to their mean light at a distance.
    float limit = radius + .68 * (1.0 - mixP);
    float islands = 1.0 - smoothstep(limit - aa, limit + aa, dist);
    Coverage = lerp(Coverage, lerp(islands, 1.0, farFade), smoothstep(0.0, .55, mixP));
    float3 tint = lerp(SplatTint, Source, seed.z * (.32 + .55 * mixS));
    float3 dots = tint * Points * (.54 + .92 * seed.x + .68 * Edge);
    Pigment = lerp(Pigment, tint * Points, mixP);
    Emission = ion * Charge + lerp(glow, dots, mixP);
}

// Preserve the original six-output Shader Graph node and port order.
void Afterimage_float(
    float3 PositionOS, float3 NormalWS, float3 ViewWS, float3 Source, float3 Control,
    float3 SplatTint, float3 ArcTint, float Span, float Signal, float Intensity,
    float Density, float Radius, float Stretch, float Softness, float EdgeWidth,
    float Erosion, float Voltage, float Speed, float Seconds,
    out float3 Pigment, out float3 Emission, out float Splats, out float Edge,
    out float Charge, out float Coverage)
{
    float unusedPoints;
    AfterimagePoints_float(PositionOS, NormalWS, ViewWS, Source, Control, SplatTint, ArcTint,
        Span, Signal, Intensity, Density, Radius, Stretch, Softness, EdgeWidth,
        Erosion, Voltage, Speed, Seconds, 0.0, Pigment, Emission, Splats, Edge,
        Charge, Coverage, unusedPoints);
}

// A small studio lighting rig for the ready-to-use unlit materials. In a
// lit graph take Pigment to Base Color and let the engine do the lighting.
float3 AI_Studio(float3 pigment, float3 n, float3 v, float3 emission)
{
    n = normalize(n);
    v = normalize(v);
    float3 key = normalize(float3(-.55,.72,-.51));
    float wrap = saturate((dot(n, key) + .18) / 1.18);
    float bounce = saturate(dot(n, normalize(float3(.8,-.37,.21))));
    float spec = pow(saturate(dot(n, normalize(key + v))), 44.0);
    float3 light = float3(.053,.073,.125) + float3(1.04,.97,.91)*wrap
                 + float3(.16,.23,.41)*bounce*bounce;
    return pigment * light + spec*.14 * saturate(2.6*dot(pigment,1.0.xxx)) + emission;
}
#endif
