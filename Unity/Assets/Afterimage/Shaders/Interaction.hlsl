// Shared native study passes. Positions and the brush radius are in world metres.
#ifndef AFTERIMAGE_INTERACTION_INCLUDED
#define AFTERIMAGE_INTERACTION_INCLUDED
float3 AI_Push(float3 delta,float radius,float value)
{
    float d=length(delta);
    return delta/max(.00001,d)*value*(1.-smoothstep(.05,1.,d/max(.0001,radius)));
}
float3 AI_Impulse(float3 world,float radius,float3 hit0,float3 hit1,float3 hit2,float3 weights)
{
    float3 v=AI_Push(world-hit0,radius,weights.x)+AI_Push(world-hit1,radius,weights.y)
            +AI_Push(world-hit2,radius,weights.z);
    return v*(radius/max(1.,length(v)));
}
float AI_DotCoverage(float coverage,float cloud,float sensor,float splats,
                     float3 local,float3 impulse,float brush)
{
    if(sensor>.5)coverage=min(coverage,1.-cloud*cloud*(1.-.38*splats));
    if(cloud>.5 && dot(impulse,impulse)>0.)
    {
        float jitter=frac(dot(floor(local*124.),float3(.137,.247,.571)));
        if(length(impulse)*(cloud*2.-1.)>brush*(.02+.32*jitter))coverage=0.;
    }
    return coverage;
}
// Layer 0 is the original particle/corona pass, layer 1 the Gaussian halo,
// and layer 2 a captured range image. UV1 holds (depth, return) on layer 2.
float3 AI_DisplayOffset(float3 base,float2 uv,float2 seed,float3 n,float3 view,
    float span,float layer,float edgeReach,float style,float city,float seconds,float3 impulse)
{
    float3 v=normalize(view);
    n=normalize(n);
    float2 xy=uv*2.-1.;
    float3 right=cross(v,n);
    if(dot(right,right)<.00001)right=cross(v,abs(v.y)<.96?float3(0,1,0):float3(1,0,0));
    right=normalize(right);
    float3 up=cross(right,v);
    float3 result=base;
    if(layer>1.5)
    {
        float size=style<1.5?.0037:style<2.5?.0039:.0055;
        result=span*((xy.x*right+xy.y*up)*size+v*.0018);
    }
    else if(layer>.5)
    {
        float a=seed.x*43.;
        float3 axis=cos(a)*right+sin(a)*up;
        float3 side=cos(a)*up-sin(a)*right;
        float k=seed.y*.95+.05;
        float reach=saturate(edgeReach)*(city>.5?.17:.26);
        float lift=k*k*reach*(.94+.06*sin(seconds+24.*seed.x));
        float size=(city>.5?.005:.008)+.065*reach*(.5+seed.x);
        return span*(n*lift+(1.7*axis*xy.x+side*xy.y)*size+v*.0015);
    }
    if(layer>1.5 || seed.x<.55)
    {
        float rnd=frac(seed.y*17.9+seed.x*7.8);
        float3 spin=frac(rnd*float3(21.31,72.19,3.71))-.5;
        result+=impulse*(.66+.73*rnd)+cross(spin,impulse)*.55;
    }
    return result;
}
float3 AI_DisplayLight(float3 base,float2 uv,float2 seed,float3 n,float3 v,float3 tint,
    float layer,float reach,float style,float city,float signal,float intensity,
    float cloudMix,float outputIndex,float mask)
{
    float2 xy=uv*2.-1.;
    float3 result=float3(0,0,0);
    if(layer>1.5)
    {
        float z=saturate(seed.x),energy=saturate(seed.y);
        float3 c=float3(.65,.86,1.)*(.064+pow(energy,1.7)*1.4);
        if(style<1.5)
        {
            c=lerp(float3(1.,.32,.025),float3(.03,.93,.56),smoothstep(0.,.5,z));
            c=lerp(c,float3(.035,.20,1.),smoothstep(.48,1.,z))*1.3;
        }
        else if(style<2.5)
        {
            c=lerp(float3(1.,.13,.055),float3(.7,.085,.66),smoothstep(.08,.62,z));
            c=lerp(c,float3(.09,.23,1.),smoothstep(.35,.88,z));
        }
        if(style<2.5)c*=.52+.7*energy;
        float w=style<1.5?1.-smoothstep(.28,1.,dot(xy,xy)):
            style<2.5?1.-smoothstep(.67,1.,max(abs(xy.x),abs(xy.y))):exp2(-3.7*dot(xy,xy));
        if(outputIndex>5.5)result=w.xxx;
        else if(outputIndex<.5)result=c*cloudMix*w;
    }
    else if(outputIndex<.5 && layer>.5)
    {
        float rim=pow(saturate(1.-abs(dot(normalize(n),normalize(v)))),1.5);
        float power=(.014+.28*rim)*(1.-.72*(.95*seed.y+.05))*smoothstep(0.,.18,reach);
        float3 col=lerp(tint,float3(1.,.45,.19),seed.x*seed.x*.48);
        result=col*power*signal*intensity*(1.-cloudMix)*mask*exp2(-5.7*dot(xy,xy))*(city>.5?.55:1.);
    }
    else if(outputIndex<.5)
    {
        float scale=seed.x<.55?lerp(.7,1.8,cloudMix):.29;
        if(city>.5)base*=scale;
        if(style>.5)base*=1.-cloudMix*(seed.x<.55?1.:.90);
        result=base;
    }
    return result;
}
#endif
