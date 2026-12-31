# Afterimage

**Gaussian splats, point clouds and a Kirlian-inspired corona for ordinary 3D meshes.** A real-time shader toolkit by [Veronica Flint](https://github.com/veronicaflint).

![A trefoil knot in five Unity renders, from clean porcelain to blue and gold splats, blue filaments, violet fusion and orange sparks](Web/looks.jpg)

*From left to right, Porcelain, Drift, Kirlian, Afterimage and Ember. All five use the same mesh.*

Afterimage anchors soft splats to a surface. Turn up **Point cloud** to break that surface into bright dots, then raise **Voltage** to draw branching filaments along the edges. Paint where the effects appear or route the individual channels into your own material. Everything starts from triangles and normals. No scan or trained Gaussian scene is required.

| Start here | What to open |
| --- | --- |
| **Try the effect** | Download [Afterimage.html](Packages/Afterimage.html) using **Download raw file** and open it locally. Everything is embedded. |
| **Unity** | Import [the shader package](Packages/Afterimage.unitypackage) into a Built-in project, or run the [interactive sample](#try-it-in-unity). |
| **Unreal Engine** | Download the repository, open [Afterimage.uproject](Unreal/Afterimage.uproject) and press Play in the [interactive map](#try-it-in-unreal). |
| **Build your own material** | See the [inputs, outputs and runtime example](Docs/Controls.md). |

## Try it in a browser

Open the standalone file or [Web/index.html](Web/index.html) from a local checkout. No server or package installation is needed. WebGL 2 runs the live shader. On browsers without WebGL 2, the five preset buttons switch between Unity renders.

1. Choose **Clean** and raise **Point cloud** to **100%**. Drag in **Push** to scatter the points. Release to watch them spring back. Choose **Orbit** to turn the mesh. Change **Density** to adjust the spacing.
2. Choose **Fusion** and set **Point cloud** to **50%** for a mix of dots, splats and filaments. Lower **Voltage** to switch off the corona. Selecting any preset resets the point slider to zero.
3. Switch **Output** to **Edge** and widen the bright band. Return to **Composite** and open **More controls** to change the length of the filaments with **Reach**.
4. **View clean mesh** keeps the current angle. **Pause** freezes motion while you tune the look. **Reset** restores the active preset, view and composite output.

**Clean**, **Splats** and **Fusion** correspond to **Porcelain**, **Drift** and **Afterimage** in the engine projects. The demo generates all four meshes locally and embeds its images and shaders in the portable HTML.

![Four Unity renders of a trefoil knot as the surface gives way to points](Docs/points.jpg)

*The Afterimage preset at 0%, 50% and 100% Point cloud. The last view keeps 100% and turns both Intensity and Voltage down to zero.*

### Explore the street

Choose **Street** and try **Baseline**, **Gaussian** and **Rim**. These comparisons use 72% splat intensity and keep your viewing angle. Watch the rooftop water tank. **Gaussian edge** sends extra splats out into the air. **Edge width** spreads the glow across surfaces as they turn away from the camera. Zoom with **+** and **−** and click the percentage to recenter the view.

![Street edge comparisons above simulated LiDAR, Kinect v1 and time of flight captures](Docs/street.jpg)

Select **LiDAR**, **Kinect v1** or **ToF** to take a simulated scan from the camera. Orbit to see which surfaces were hidden, then choose **Rescan view**. **Original** returns to the full mesh. All four styles respond to a finger or mouse. With the canvas focused, arrow keys orbit, **+** and **−** zoom, and **Enter** sends a pulse.

The browser, Unity and Unreal studies include the intersection, edge comparison, simulated sensors and point interaction. See [the control reference](Docs/Controls.md#interactive-study) for the sampling model and limitations.

## Native controls

Unity Play mode and Unreal’s Interactive map start on **Knot**. Choose **Street** or press **Tab** to cycle through the knot, ripple, sphere and street.

- **Baseline**, **Gaussian** and **Rim** hold intensity at 0.72 with the same camera. Compare the space beyond the water tower with the glow on its walls. **Gaussian edge** changes how far a separate layer travels along mesh normals. **Edge width** changes how much of a surface receives the rim.
- Choose **Porcelain** for a clean reference, then click **Original**, **LiDAR**, **Kinect v1** or **ToF**. Picking a style turns on **Point cloud** and **Push**. Drag across the model to scatter the particles. Release to let them settle. This works during **Pause**.
- **Orbit** or right-drag to turn. Scroll or use **−** and **+** to zoom. **Fit** recenters. A scan stays attached to the model. **Rescan** replaces it from the current angle. The sensor styles illustrate different sampling patterns and use simulated data.
- **1–5** change looks, **Space** freezes animation, **R** restores the look and **H** hides or shows the controls. The **Points** output isolates the current scan or the procedural dots on Original.

## Try it in Unity

Open [Unity](Unity) with Unity 6000.2.10f1, open [Assets/Study/Afterimage.unity](Unity/Assets/Study/Afterimage.unity) and press Play. The example uses the Built-in Render Pipeline with linear color and a small camera bloom effect.

- Set `_PointCloud` and `_GaussianEdge` between 0 and 1 on the surface. **Afterimage Air** mirrors these values onto the particle and halo layers. The scanner, street and pointer controls live in [Study](Unity/Assets/Study).
- Play mode adjustments affect a temporary material. To keep a look, edit a duplicate of a preset in [Looks](Unity/Assets/Afterimage/Looks) outside Play mode.

### Put the effect on your mesh

1. Import [Afterimage.unitypackage](Packages/Afterimage.unitypackage) or copy [Assets/Afterimage](Unity/Assets/Afterimage) with its metadata. The Study folder is optional for other projects.
2. Select a scene object with a Mesh Filter and a single-material Mesh Renderer. Choose **Tools → Afterimage → Apply to selected mesh…** and save a new material. The tool fits the reference length and copies the source's main texture and tint where available.
3. For a manual setup, assign a look to a material slot and set **Reference length in metres** to the mesh's longest unscaled dimension. Keep the object out of static batching so its local coordinates survive.
4. The **Afterimage Air** component adds the floating particles and filaments. It requires a readable, static triangle mesh. Enable **Read/Write** in the mesh import settings if needed. The menu adds Air automatically when the mesh is readable. The surface alone works with Read/Write off.

The Air component mirrors the first surface material onto generated children that share one set of samples. For separable parts or multiple materials, split the source into individual objects if they need different air layers. The original mesh stays intact.

## Try it in Unreal

Open [Afterimage.uproject](Unreal/Afterimage.uproject) with **UE 5.9**. Build the **AfterimageEditor** Development target if prompted. The native study uses the C++ toolchain and Procedural Mesh Component. Press **Play** in [Interactive](Unreal/Content/Afterimage/Interactive.umap) to use the controls. The original [Study map](Unreal/Content/Afterimage/Study.umap) still shows Drift, Afterimage and Kirlian side by side.

For your own mesh, duplicate the Air component and its material instance for the halo. Keep the original at **Layer 0**, set the duplicate to **Layer 1** and raise **GaussianEdge** on the duplicate. **Layer 2** expects sampled range data from the [interactive study](Unreal/Source/Afterimage/StudyMesh.cpp). Keep the shared values in sync. The [interaction shader](Unity/Assets/Afterimage/Shaders/Interaction.hlsl) uses world metres for the brush radius and three hit positions. The C++ controller converts Unreal centimetres to metres.

![Unreal Engine comparison captured in game](Web/unreal.jpg)

1. Assign **MI_Afterimage** to a static mesh. Duplicate the instance to keep your changes separate. **Span** uses metres, so a 150 cm mesh takes 1.5. The material converts the local position from centimetres.
2. For the exterior layer, select one source Static Mesh asset in the Content Browser. In the Output Log, switch to Python and run the following command.

   ```python
   import afterimage_air as air
   air.selected()
   ```

3. Use the new mesh in **Content → Afterimage → Samples** as a second component at the source transform. Assign the matching **MI_Afterimage_Air**. Disable shadows and collision on this layer. Use uniform scale 1 for the closest match. Air displacement in Unreal is world-space, so multiply the air instance's Span by the actor's uniform scale if needed.
4. Set **PointCloud** under **Splats and points** to the same value on both instances. In a Blueprint, create a Dynamic Material Instance for each component and drive **PointCloud** on both from one Timeline between 0 and 1. Keep shared controls and masks in sync.
5. To use another project, migrate the desired instance pairs and their masters to its `Content` folder. The HLSL is embedded in the editable Custom nodes. For resampling, copy [afterimage_air.py](Unreal/Content/Python/afterimage_air.py) to Content/Python, enable Geometry Scripting, Python Editor Script Plugin and Editor Scripting Utilities, and preserve the **/Game/Afterimage** path and **MI_Afterimage_Air** name.

## How the effect is built

The [surface shader](Unity/Assets/Afterimage/Shaders/Afterimage.hlsl) samples a field of Gaussian ellipses at two scales in object space. A view-angle mask picks out the silhouette and openings. The optional [Air pass](Unity/Assets/Afterimage/Shaders/Air.hlsl) samples triangles in proportion to their area, then expands each point into a small quad so particles and filaments can extend past the mesh.

![Diagnostic outputs for Splats, Edge, Charge, Coverage, Emission and Points in Unity](Docs/channels.jpg)

*From left to right, Splats, Edge, Charge, Coverage, Emission and Points.* See the [control reference](Docs/Controls.md) for the full parameter list, RGB control texture, Shader Graph inputs, Unreal output pins and a Unity input example.

## Scope and testing

- The supplied materials use fixed studio lighting. For scene lighting, route Pigment, Emission and Coverage into your own lit material. The edge response depends on your normals and the viewing angle.
- The point cloud effect is generated from the mesh. It does not import, reconstruct or export scan data.
- The exterior layer targets static meshes. It does not follow skinning or blend shapes. The native studies use 26,000 quads per object and 67,500 on Street. The halo reuses these quads in a separate draw. Scans have their own point count. For distant objects, try the surface alone. For a lighter Air pass, start with 4,000–8,000 samples and check brightness and overdraw.
- Tested on Windows with Unity 6000.2.10f1 Built-in, Unreal Engine 5.9.0 and Chrome with WebGL 2. Other engine versions, URP, HDRP, Shader Graph integration, XR and physical mobile devices are unverified.

## Working on Afterimage

[Presets.json](Presets.json) and the surface and Air includes drive all three implementations. The engines also share Interaction.hlsl. Prebuilt materials, sample scenes and the offline demo are included. See [CONTRIBUTING.md](CONTRIBUTING.md) for generation commands and checks.

## License

[MIT](LICENSE) © 2026 Veronica Flint. Unity and Unreal Engine are installed separately.
