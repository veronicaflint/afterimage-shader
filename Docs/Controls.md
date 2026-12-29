# Afterimage controls and shader outputs

[Back to the project](../README.md) · [Surface HLSL](../Unity/Assets/Afterimage/Shaders/Afterimage.hlsl) · [Air HLSL](../Unity/Assets/Afterimage/Shaders/Air.hlsl)

Start with **Afterimage** on a smooth static mesh. Set **Voltage** to zero to isolate the splats. Restore **Voltage** and lower **Intensity** to zero to keep just the discharge. For a same-color comparison, set **Signal** to zero and keep the same preset.

## How it works

The surface positions two scales of overlapping, randomly oriented Gaussian lobes in object space. The finer layer fills gaps, and screen derivatives reduce shimmer as the object recedes. A view-angle mask concentrates an animated noise pattern along contours. The optional Air mesh distributes samples by triangle area, expands each into a camera-facing quad and draws a soft ellipse or a branching discharge. The geometry and additive pass let light extend past the outline and into openings.

| Input | What to change |
| --- | --- |
| Signal | Fade the entire effect from 0 to 1. Useful for proximity, a keyframe, or a sensor value. |
| Base texture / BaseMap, Color | Supply the underlying texture and tint. A plain color works without UVs. |
| Control | White enables everything. Red weights the splats, green weights the electricity, blue weights the view-angle edge. Black restores the clean surface. Use UV0 and import painted masks as linear data. |
| Span | Set the reference length before tuning. For large objects, start near the longest local dimension. |
| Intensity, Density | Intensity mixes in the Gaussian layer. Higher density fits more, smaller lobes across the mesh. The number of exterior quads is controlled separately. |
| Radius, Stretch, Softness | Increase radius for overlap, stretch for longer ellipses, or softness for smoother falloff. |
| EdgeWidth, Erosion | Broaden the grazing-angle band, then remove thinly covered fragments. Erosion follows the splat intensity. |
| Scatter, Reach | Set particle lift and discharge length as fractions of Span. Both need Air. |
| Voltage, Speed | Voltage drives the light independently of splat intensity. Speed scales animation time. |
| SplatTint, ArcTint | Color the two effects separately. Bloom strengthens the brightest filaments. |

## Route the output into your material

![Splats, Edge, Charge, Coverage and Emission on the same knot in Unity](channels.jpg)

From left to right, the diagnostic views are **1 Splats**, **2 Edge**, **3 Charge**, **4 Coverage** and **5 Emission**. Select **0 Composite** for the final shaded result. Pigment is available as a separate shader output.

| Surface output | Type | Example use |
| --- | --- | --- |
| Pigment | RGB | Feed a lit material's Base Color for scene lighting. |
| Emission | RGB, HDR | Drive emissive color or a separate glow pass. |
| Splats | 0–1 | Mix two textures using the raw Gaussian field, independent of the applied intensity. |
| Edge | 0–1 | Isolate the view-angle band or drive a rim color. |
| Charge | scalar, may exceed 1 | Drive a second emission ramp or threshold bright discharges. |
| Coverage | 0–1 | Use as an opacity mask with a cutoff of 0.5. |

### Unity Shader Graph

Use a [Custom Function node](https://docs.unity3d.com/Packages/com.unity.shadergraph@17.2/manual/Custom-Function-Node.html) in the fragment stage. Choose File, [Afterimage.hlsl](../Unity/Assets/Afterimage/Shaders/Afterimage.hlsl), Float precision, and the name **Afterimage**. Add the inputs in the exact order below and the six outputs in table order. The first seven inputs are Vector3 and the rest are Float. Supply object-space position in metres, world-space normal and direction toward the camera, sampled linear RGB values and time in seconds. For URP or HDRP, this is the surface integration path. The included Air component expects the supplied Surface shader.

```text
PositionOS, NormalWS, ViewWS, Source, Control, SplatTint, ArcTint,
Span, Signal, Intensity, Density, Radius, Stretch, Softness, EdgeWidth,
Erosion, Voltage, Speed, Seconds
```

### Unreal Material Editor

Open a duplicate of **M_Afterimage**. Its [Custom expression](https://dev.epicgames.com/documentation/unreal-engine/custom-material-expressions-in-unreal-engine) has the six named output pins. The main output includes studio lighting for the unlit demo. For scene lighting, change to Default Lit and connect Pigment, Emission and Coverage as above. Keep **Output** at 0 when consuming the pins. Values 1–5 show the channels pictured above. Use the same index on Air or hide Air during inspection.

### Drive both passes from a Unity input

Cache a unique material once so the Air component reads the same live settings. Call `SetProximity` with a normalized value from your own input.

```csharp
using UnityEngine;

public sealed class ChargeInput : MonoBehaviour
{
    Material effect;
    void Awake() => effect = GetComponent<MeshRenderer>().material;
    public void SetProximity(float value)
    {
        float drive = Mathf.Clamp01(value);
        effect.SetFloat("_Signal", drive);
        effect.SetFloat("_Voltage", 2.5f * drive);
    }
    void OnDestroy() { if (effect) Destroy(effect); }
}
```

The named outputs are GPU values for other shader operations. A CPU event needs a separate input signal or a deliberate render-target readback.
