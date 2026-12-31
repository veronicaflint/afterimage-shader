# Afterimage controls and shader outputs

[Back to the project](../README.md) · [Surface HLSL](../Unity/Assets/Afterimage/Shaders/Afterimage.hlsl) · [Air HLSL](../Unity/Assets/Afterimage/Shaders/Air.hlsl)

Start with **Porcelain** on a smooth static mesh. Raise **Point cloud** to 100% and adjust **Density**. For a mixture of all three effects, switch to **Afterimage** and set **Point cloud** to 50%. To compare the original surface in the same color, set **Signal** to zero.

## How it works

The surface combines two scales of Gaussian ellipses with a field of tiny spheres fixed in object space. As **Point cloud** increases, the surface shrinks toward the sphere centres and gaps open between the dots. Screen derivatives smooth the edges and blend distant points into their average brightness. The electrical glow follows the contours as the mesh turns.

The optional Air mesh distributes samples by triangle area. As the slider rises, the floating splats contract into round, camera-facing points at those samples. The filaments stay independent. Moving the slider reuses the existing geometry.

| Input | What to change |
| --- | --- |
| Signal | Fade the entire effect from 0 to 1. Useful for proximity, a keyframe, or a sensor value. |
| Base texture / BaseMap, Color | Supply the underlying texture and tint. A plain color works without UVs. |
| Control | White enables everything. Red weights splats and points, green weights electricity and blue weights the view-angle edge. Black restores the clean surface. Use UV0 and import painted masks as linear data. |
| Span | Set the reference length before tuning. For large objects, start near the longest local dimension. |
| GaussianEdge | Range 0–1. In Unity, set `_GaussianEdge` on the surface and use the Air component. In Unreal, set `GaussianEdge` on an Air copy with `Layer` set to 1. The halo fades out at full Point cloud or zero Intensity. |
| PointCloud | 0 preserves the preset. At 1 the mesh resolves into dots. Works with Intensity and Voltage at zero. Set `_PointCloud` in Unity or `PointCloud` on both Unreal instances. |
| Intensity, Density | Intensity mixes in the Gaussian layer. Higher Density makes the surface dots and splats smaller and more numerous. It also reveals more of the fixed Air samples. |
| Radius, Stretch, Softness | Radius adjusts both dot and splat size. Stretch and Softness shape the splats. |
| EdgeWidth, Erosion | Broaden the grazing-angle band, then remove thinly covered fragments. Erosion follows the splat intensity. |
| Scatter, Reach | Set particle lift and discharge length as fractions of Span. Both need Air. |
| Voltage, Speed | Voltage drives the light independently of splat intensity. Speed scales animation time. |
| SplatTint, ArcTint | SplatTint colors both dots and splats. ArcTint colors the discharge. |

## Interactive study

The three demos add a separate layer of soft ellipses along the normals of sampled triangles. **Gaussian edge** changes their outward travel. At zero this layer is off. The original **Scatter** and **Reach** controls still move the existing floating splats and lengthen the electrical filaments. **Radius** changes the size of each mark. **Edge width** changes the viewing angles that receive the rim effect.

| Street comparison | Splat intensity | Gaussian edge | Edge width | Voltage |
| --- | --- | --- | --- | --- |
| Baseline | 72% | 0% | 0.28 | 1.50 |
| Gaussian | 72% | 93% | 0.28 | 1.50 |
| Rim | 72% | 0% | 2.35 | 1.50 |

The comparison buttons restore Composite, full Signal and zero Point cloud. Press Pause to compare the same animation phase. Drag in Orbit to change the view. Shift-drag also orbits while Push is selected.

The [shared native pass](../Unity/Assets/Afterimage/Shaders/Interaction.hlsl) uses **Layer** 0 for particles and filaments, 1 for the halo and 2 for sensor returns. The sample controller supplies **Style** (0–3), **City** for vertex paint and **Clock** for freeze. **Hit0–Hit2** are world positions in metres. **Pressure** supplies the three signed spring weights. **Brush** is the world radius in metres. Unity prefixes these parameter names with an underscore. The original Shader Graph function signature is unchanged.

### Simulated sensors

The [browser scanner](../Web/scan.js), [Unity scanner](../Unity/Assets/Study/StudyScan.cs) and [Unreal scanner](../Unreal/Source/Afterimage/StudyMesh.cpp) record the first surface visible along each ray. The three modes sample that depth image differently. With the camera held fixed you can switch between them to compare the same scene. Orbit after a capture to see occlusion gaps, or press **Rescan view** (**Rescan** in the engines) to replace the depth image. The return count measures the dots drawn in the capture.

| Style | Sampling and display |
| --- | --- |
| Original | The mesh and its area-weighted particles remain visible from all angles. |
| LiDAR | Rows sweep through azimuth at fixed elevations. Slant range moves from amber through green to blue. The angular layout follows the principle in [Ouster’s sensor coordinate reference](https://static.ouster.dev/sensor-docs/image_route1/image_route3/sensor_data/sensor-data.html). |
| Kinect v1 | A rectangular image samples quantized inverse depth. Gaps near occluding edges suggest areas a displaced infrared projector could miss. Near points are coral and distant ones violet. |
| ToF | A coarser depth grid uses pale dots. Distance and local depth slope estimate brightness to suggest an infrared return. |

The last two styles illustrate the [structured-light and time-of-flight approaches used by different Kinect generations](https://pmc.ncbi.nlm.nih.gov/articles/PMC6157830/). The resolution, noise, palettes and normalized distances are artistic choices. The demo uses no physical sensor, calibrated distances or real infrared measurements.

**Push** picks the touched surface or nearest visible scan sample. A damped spring moves nearby points away in 3D and returns them to their original positions. Touch remains interactive when the background animation is paused. **Output → Points** shows the captured samples for a sensor style and the procedural mask for Original.

## Route the output into your material

![Splats, Edge, Charge, Coverage, Emission and Points on the same knot in Unity](channels.jpg)

From left to right, the diagnostic views are **1 Splats**, **2 Edge**, **3 Charge**, **4 Coverage**, **5 Emission** and **6 Points**. Select **0 Composite** for the final shaded result. Pigment is available as a separate shader output.

| Surface output | Type | Example use |
| --- | --- | --- |
| Pigment | RGB | Feed a lit material's Base Color for scene lighting. |
| Emission | RGB, HDR | Drive emissive color or a separate glow pass. |
| Splats | 0–1 | Mix two textures using the raw Gaussian field, independent of the applied intensity. |
| Edge | 0–1 | Isolate the view-angle band or drive a rim color. |
| Charge | scalar, may exceed 1 | Drive a second emission ramp or threshold bright discharges. |
| Coverage | 0–1 | Use as an opacity mask with a cutoff of 0.5. |
| Points | 0–1 | Use the raw surface dots as a mask, even with PointCloud at zero. Air samples are separate. |

### Unity Shader Graph

Use a [Custom Function node](https://docs.unity3d.com/Packages/com.unity.shadergraph@17.2/manual/Custom-Function-Node.html) in the fragment stage. Choose File, [Afterimage.hlsl](../Unity/Assets/Afterimage/Shaders/Afterimage.hlsl), Float precision and the name **AfterimagePoints**. Add the inputs in the exact order below and the seven outputs in table order. The first seven inputs are Vector3 and the rest are Float. Supply object-space position in metres, world-space normal and direction toward the camera, sampled linear RGB values and time in seconds. For URP or HDRP, this is the surface integration path. The included Air component expects the supplied Surface shader.

Existing **Afterimage** nodes retain their original inputs and six outputs. To upgrade a node, change the name to **AfterimagePoints**, append a Float input called **PointCloud** and append a Float output called **Points**.

```text
PositionOS, NormalWS, ViewWS, Source, Control, SplatTint, ArcTint,
Span, Signal, Intensity, Density, Radius, Stretch, Softness, EdgeWidth,
Erosion, Voltage, Speed, Seconds, PointCloud
```

### Unreal Material Editor

Open a duplicate of **M_Afterimage**. Its [Custom expression](https://dev.epicgames.com/documentation/unreal-engine/custom-material-expressions-in-unreal-engine) has seven named output pins. The main output includes studio lighting for the unlit demo. For scene lighting, change to Default Lit and connect Pigment, Emission and Coverage as above. Keep **Output** at 0 when consuming the pins. Values 1–6 show the channels pictured above. Use the same index on Air or hide Air during inspection.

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
        effect.SetFloat("_PointCloud", drive);
        effect.SetFloat("_Voltage", 2.5f * drive);
    }
    void OnDestroy() { if (effect) Destroy(effect); }
}
```

The named outputs are GPU values for other shader operations. A CPU event needs a separate input signal or a deliberate render-target readback.
