// Each sample is one independent quad. UV0 = square, UV1 = random pair,
// UV2 = source UV. The normal is the source normal at the sample point.
#ifndef AFTERIMAGE_AIR_INCLUDED
#define AFTERIMAGE_AIR_INCLUDED

float AI_AngleWeight(float3 n, float3 v, float width)
{
    return pow(saturate(1.0 - abs(dot(n,v))), .64 / max(.05, width));
}

float3 AI_AirOffset(float2 uv, float2 seed, float3 n, float3 v, float span,
                    float density, float radius, float stretch, float scatter,
                    float reach, float speed, float seconds, float pointMix)
{
    n = normalize(n);
    v = normalize(v);
    float3 across = cross(v,n);
    if (dot(across,across) < .00001)
        across = cross(v, abs(v.y) < .96 ? float3(0,1,0) : float3(1,0,0));
    across = normalize(across);
    float3 outward = cross(across,v);
    float2 xy = 2.0*uv - 1.0;
    float phase = seed.y * 47.31;
    float rnd = frac(17.7*seed.x + 3.5*seed.y);
    float3 offset;
    if (seed.x < .55)
    {
        float s, c;
        sincos(phase, s, c);
        float3 axis = c * across + s * outward;
        float3 major = axis * max(1.0, stretch);
        float3 minor = (c * outward - s * across);
        float size = radius * lerp(.17, .85, rnd*rnd) / max(8.0, density);
        float lift = scatter * seed.y*seed.y*seed.y * (.84 + .16*sin(seconds*speed + phase));
        offset = (xy.x * major + xy.y * minor) * size + n*lift;
        // Contract the drifting splat onto the actual triangle sample.
        // Keep its disc circular and attached even while the corona moves.
        float dotSize = .0035 * clamp(radius, .6, 1.45) * (.76 + .5 * seed.y);
        float3 disc = (xy.x * axis + xy.y * minor) * dotSize;
        offset = lerp(offset, disc, 1.0 - (1.0-pointMix)*(1.0-pointMix));
    }
    else
    {
        // The filament runs from just inside the surface to its free tip.
        float flicker = .82 + .18*sin(phase + seconds*speed*(2.0+8.0*rnd));
        float height = max(0.0,reach) * (.11 + .89*seed.y*seed.y) * flicker;
        offset = (outward * (uv.y - .07) + across * (.21*xy.x + .55*(rnd-.5)*uv.y)) * height;
    }
    return span * (offset + v*.0015);
}

float AI_Walk(float t, float seed)
{
    float i = floor(t);
    float2 r = frac(sin(i + float2(0,1) + seed)*14372.31);
    return lerp(r.x,r.y,frac(t)) - .5;
}

float3 AI_AirLight(float2 uv, float2 seed, float3 n, float3 v, float3 control,
                   float3 splatTint, float3 arcTint, float signal, float intensity,
                   float softness, float edgeWidth, float voltage, float speed, float seconds,
                   float pointCloud, float density)
{
    float edge = AI_AngleWeight(normalize(n),normalize(v),edgeWidth) * saturate(control.b);
    float2 xy = uv*2.0 - 1.0;
    float phase = seed.y * 47.31;
    float t = seconds * speed;
    float rnd = frac(17.7*seed.x + 3.5*seed.y);
    float3 light;
    if (seed.x < .55)
    {
        float w = exp2(-6.5*dot(xy,xy));
        w = lerp(smoothstep(.14,.46,w), w, saturate(softness));
        float sparkle = .13 + 2.35*pow(rnd,9.0);
        float3 tint = lerp(splatTint, float3(.91,.98,1.0), .33*rnd*rnd);
        light = w * tint * sparkle * (.032 + edge*.071) * saturate(intensity*control.r);
        // Thin a fixed set of samples instead of drawing a new random cloud.
        float keep = saturate((density / 115.0 - seed.x / .55) * 24.0 + .5);
        float disc = 1.0 - smoothstep(.15, .55, dot(xy,xy));
        float facing = saturate(dot(normalize(n),normalize(v)));
        float3 dots = tint * disc * keep * (.12 + .88*facing + .45*edge) * (.35 + .75*rnd);
        light = lerp(light, dots * saturate(control.r), saturate(pointCloud) * saturate(signal));
    }
    else
    {
        float y = uv.y;
        float a = phase + 17.0*seed.x;
        float drift = sin(t*3.1 + phase) * .15*y;
        float bend = .47*AI_Walk(5.0*y,a) + .23*AI_Walk(y*13.0+t*1.1,a+7.0)
                   + .09*AI_Walk(y*34.0-t*1.7,a+19.0);
        float x = xy.x - (bend+drift)*smoothstep(0.0,.32,y);
        float split = max(0.0, y - (.22+.37*rnd));
        float branch = x - split * (seed.y > .5 ? 1.05 : -1.05) - split*.31*AI_Walk(y*26.0,a);
        float arcDistance = min(abs(x), abs(branch)+split*.046);
        float width = .023 + .028*(1.0-y);
        float core = exp2(-1.2*arcDistance/width);
        float haze = exp2(-6.8*abs(xy.x))*.25 + exp2(-8.2*arcDistance)*.25;
        float pulse = .5 + .5*sin(phase+t*(3.0+11.0*rnd));
        float power = (.09+.91*pulse*pulse) * edge * max(0.0,voltage) * saturate(control.g);
        float taper = smoothstep(0.0,.07,y) * (1.0-y) * (1.0-smoothstep(.77,1.0,abs(xy.x)));
        light = ((arcTint + .21)*core + arcTint*haze*.66) * power * taper * .26;
    }
    return light * saturate(signal);
}
#endif
