# Afterimage

**Gaussian splats and a Kirlian-inspired corona for ordinary 3D meshes.** A real-time shader toolkit by [Veronica Flint](https://github.com/veronicaflint).

![A trefoil knot in five Unity renders, from clean porcelain to blue and gold splats, blue filaments, violet fusion and orange sparks](Web/looks.jpg)

*From left to right, Porcelain, Drift, Kirlian, Afterimage and Ember. All five use the same mesh.*

Afterimage anchors soft, overlapping marks to a surface, then scatters luminous particles and branching filaments along its edges. You can fade the effects independently, paint where they appear and route the individual channels into your own material. Everything starts from triangles and normals. No scan or trained Gaussian scene is required.

| Start here | What to open |
| --- | --- |
| **Try the effect** | Download [Afterimage.html](Packages/Afterimage.html) using **Download raw file** and open it locally. Everything is embedded. |
| **Unity** | Import [the shader package](Packages/Afterimage.unitypackage) into a Built-in project, or run the [interactive sample](#try-it-in-unity). |
| **Unreal Engine** | Download the repository, open [Afterimage.uproject](Unreal/Afterimage.uproject) and press Play in the [comparison map](#try-it-in-unreal). |
| **Build your own material** | See the [inputs, outputs and runtime example](Docs/Controls.md). |

## Try it in a browser

Open the standalone file or [Web/index.html](Web/index.html) from a local checkout. No server or package installation is needed. WebGL 2 runs the live shader. On browsers without WebGL 2, the five preset buttons switch between Unity renders.

1. Choose **Ripple** and **Ember**. Drag to turn the mesh or focus it and use the arrow keys.
2. Lower **Voltage** to see the Gaussian layer alone. Restore it and lower **Splat intensity** to isolate the electrical layer.
3. Switch **Output** to **Edge** and widen the bright band. Return to **Composite** and open **More controls** to change the length of the filaments with **Reach**.
4. **View clean mesh** keeps the current angle. **Pause** freezes motion while you tune the look. **Reset** restores the active preset, view and composite output.

**Clean**, **Splats** and **Fusion** correspond to **Porcelain**, **Drift** and **Afterimage** in the engine projects. The three shapes are generated from equations. The demo loads its images and shaders locally.

## Try it in Unity

Open [Unity](Unity) with Unity 6000.2.10f1, open [Assets/Study/Afterimage.unity](Unity/Assets/Study/Afterimage.unity) and press Play. The example uses the Built-in Render Pipeline with linear color and a small camera bloom effect.

- Drag to orbit, scroll to zoom, or press **Tab** to switch between the knot, ripple and sphere.
- Press **1–5** to change looks. **Adjust** opens the controls and channel views. **Space** freezes the clock, **R** restores the current look and **H** hides the controls.
- Play mode adjustments affect a temporary material. To keep a look, edit a duplicate of a preset in [Looks](Unity/Assets/Afterimage/Looks) outside Play mode.

### Put the effect on your mesh

1. Import [Afterimage.unitypackage](Packages/Afterimage.unitypackage) or copy [Assets/Afterimage](Unity/Assets/Afterimage) with its metadata. The Study folder is optional for other projects.
2. Select a scene object with a Mesh Filter and a single-material Mesh Renderer. Choose **Tools → Afterimage → Apply to selected mesh…** and save a new material. The tool fits the reference length and copies the source's main texture and tint where available.
3. For a manual setup, assign a look to a material slot and set **Reference length in metres** to the mesh's longest unscaled dimension. Keep the object out of static batching so its local coordinates survive.
4. The **Afterimage Air** component adds the floating particles and filaments. It requires a readable, static triangle mesh. Enable **Read/Write** in the mesh import settings if needed. The menu adds Air automatically when the mesh is readable. The surface alone works with Read/Write off.

The Air component mirrors the first surface material onto a generated child. For separable parts or multiple materials, split the source into individual objects if they need different air layers. The original mesh stays intact.

## Try it in Unreal

Open [Afterimage.uproject](Unreal/Afterimage.uproject) with **UE 5.9**. Press **Play** in the [Study map](Unreal/Content/Afterimage/Study.umap). The comparison camera shows Drift, Afterimage and Kirlian. The materials are already built. The project may compile engine shaders on first launch.

![Unreal Engine comparison captured in game](Web/unreal.jpg)

1. Assign **MI_Afterimage** to a static mesh. Duplicate the instance to keep your changes separate. **Span** uses metres, so a 150 cm mesh takes 1.5. The material converts the local position from centimetres.
2. For the exterior layer, select one source Static Mesh asset in the Content Browser. In the Output Log, switch to Python and run the following command.

   ```python
   import afterimage_air as air
   air.selected()
   ```

3. Use the new mesh in **Content → Afterimage → Samples** as a second component at the source transform. Assign the matching **MI_Afterimage_Air**. Disable shadows and collision on this layer. Use uniform scale 1 for the closest match. Air displacement in Unreal is world-space, so multiply the air instance's Span by the actor's uniform scale if needed.
4. The two instances are independently editable. Keep shared controls and mask textures in sync. In a Blueprint, create a Dynamic Material Instance for each component, cache both and set **Signal** on both from the same Timeline. Change **Reach** on Air to lengthen the rays. Change **Erosion** on the surface to break up the outline.
5. To use another project, migrate the desired instance pairs and their masters to its `Content` folder. The HLSL is embedded in the editable Custom nodes. For resampling, copy [afterimage_air.py](Unreal/Content/Python/afterimage_air.py) to Content/Python, enable Geometry Scripting, Python Editor Script Plugin and Editor Scripting Utilities, and preserve the **/Game/Afterimage** path and **MI_Afterimage_Air** name.

## How the effect is built

The [surface shader](Unity/Assets/Afterimage/Shaders/Afterimage.hlsl) samples a field of Gaussian ellipses at two scales in object space. A view-angle mask picks out the silhouette and openings. The optional [Air pass](Unity/Assets/Afterimage/Shaders/Air.hlsl) samples triangles in proportion to their area, then expands each point into a small quad so particles and filaments can extend past the mesh.

![Diagnostic outputs for Splats, Edge, Charge, Coverage and Emission in Unity](Docs/channels.jpg)

*From left to right, Splats, Edge, Charge, Coverage and Emission.* See the [control reference](Docs/Controls.md) for the full parameter list, RGB control texture, Shader Graph inputs, Unreal output pins and a Unity input example.

## Scope and testing

- The supplied materials use fixed studio lighting. For scene lighting, route Pigment, Emission and Coverage into your own lit material. The edge response depends on your normals and the viewing angle.
- The exterior layer targets static meshes. It does not follow skinning or blend shapes. The engine samples use 26,000 quads per object. For distant objects, try the surface alone. For a lighter Air pass, start with 4,000–8,000 samples and check brightness and overdraw.
- Tested on Windows with Unity 6000.2.10f1 Built-in, Unreal Engine 5.9.0 and Chrome with WebGL 2. Other engine versions, URP, HDRP, Shader Graph integration, XR and physical mobile devices are unverified.

## Working on Afterimage

[Presets.json](Presets.json) and the two HLSL includes drive all three implementations. Prebuilt materials, sample scenes and the offline demo are included. See [CONTRIBUTING.md](CONTRIBUTING.md) for generation commands and checks.

## License

[MIT](LICENSE) © 2026 Veronica Flint. Unity and Unreal Engine are installed separately.
