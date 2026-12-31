# Working on Afterimage

For a visual change, include a before and after at the same camera angle. Mention the preset, mesh, engine version, platform and graphics API you used. For a bug report, give the shortest sequence that reproduces the issue. Use the included procedural shapes or an example you can share.

## Source files

- [Presets.json](Presets.json) holds all five looks in display order. The first is the clean reference and the fourth is the default.
- [Afterimage.hlsl](Unity/Assets/Afterimage/Shaders/Afterimage.hlsl) handles pigment, splats, surface points, edge weighting, discharge and coverage. Keep the six-output `Afterimage_float` entry point compatible with existing graphs. [Air.hlsl](Unity/Assets/Afterimage/Shaders/Air.hlsl) handles the sampled points and exterior pass.
- [StudyMeshes.cs](Unity/Assets/Study/StudyMeshes.cs), [study.py](Unreal/study.py) and [geometry.js](Web/geometry.js) generate the sample geometry. The trefoil is shared across all three.
- [Web/renderer.js](Web/renderer.js) binds the generated GLSL to WebGL 2 and draws the Gaussian halo and sensor points. [Web/street.js](Web/street.js) builds the intersection, [Web/scan.js](Web/scan.js) handles depth, scan sampling and contact springs, and [Web/demo.js](Web/demo.js) handles interaction. The editable browser entry point is [Web/index.html](Web/index.html).

The included projects can be opened directly. Use the commands below to regenerate assets after an edit. Run them from the repository root. The builders replace the named sample assets, so save custom experiments under different names.

## Web build and checks

Use Node.js 22 or later. The scripts use only built-in modules. No installation step is needed.

```sh
node Tools/build-web.mjs
node Tools/check.mjs
```

The first command translates the subset of HLSL used here, writes `Web/shaders.js` and bundles the HTML, CSS, scripts, images and license into `Packages/Afterimage.html`. If you add new HLSL syntax, update the translations in [build-web.mjs](Tools/build-web.mjs). The second command checks the generated files, five presets, fourteen shared sliders, output order, material files, mesh sampling, depth capture, spring response and local documentation links.

Open the standalone HTML in a WebGL 2 browser. Pause, select Clean and test Point cloud at 0%, 50% and 100%. Check all four models, rotate, change Density, compare the clean mesh and reset. Try Fusion and verify that the Points output stays visible even at 0%. On Street, compare the three edge settings, select each scanner, orbit and rescan. Press, drag and release a point cluster. It should return to its starting position, including when the animation is paused. A static picture with no sliders means the page is showing its fallback.

## Native study

Run `node Tools/build-native.mjs` to rebuild the procedural meshes in `Unreal/Content/StudyData` and Unity’s street resource. Both study controllers load these files locally. Positions use metres with Y up. Each file starts with two little-endian 32-bit counts for vertices and indices. Each vertex holds nine floats for position, normal and linear RGB. Unsigned 32-bit triangle indices follow. [Interaction.hlsl](Unity/Assets/Afterimage/Shaders/Interaction.hlsl) contains the shared native offset and color functions.

## Unity

Close the sample project in the editor. This PowerShell example assumes the Unity executable is on your path. Use its full path in place of `Unity.exe` if needed.

```powershell
$project = (Resolve-Path ./Unity).Path
& Unity.exe -batchmode -quit -projectPath $project -executeMethod Afterimage.Study.BuildStudy.Build -logFile -
```

Keep graphics enabled. The builder recreates the knot, scene, looks and import package. The render check captures five presets, six output channels and the point cloud with and without Air. It compares pixels for zero Signal, a black control map and all three effects at zero. Stills go to `Saved/Unity`.

Other methods on [BuildStudy](Unity/Assets/Study/Editor/BuildStudy.cs) are `Render` for the checks alone, `Package` for the shader package alone, `Reel` for 450 frames and `Distribute` for a local Windows player plus the import package. Launch the Windows player with `-afterimageCheck` from a writable folder for a capture of each mesh.

Keep `Unity/Assets/Afterimage/LICENSE.txt` in sync with the root notice. Commit the Unity metadata with each asset. Leave editor state, caches, renders and player builds out of Git.

## Unreal Engine

Build the AfterimageEditor target in Development with the UE 5.9 C++ toolchain. Use the standalone Unreal project with Procedural Mesh Component, Python, Editor Scripting Utilities and Geometry Scripting enabled. The example below assumes `UnrealEditor-Cmd.exe` is on your path. Run each command to completion before the next one. The first builds both master materials from HLSL and refreshes the paired instances. The second generates the comparison map. The third builds the interactive startup map. The fourth tests the sampler, shared parameters and study assets. The final command renders the interactive checks into Saved/Native and exits.

```powershell
$unreal = (Resolve-Path ./Unreal).Path
$project = "$unreal/Afterimage.uproject"
& UnrealEditor-Cmd.exe $project -run=pythonscript "-script=$unreal/materials.py" -AllowCommandletRendering -RenderOffscreen -unattended
& UnrealEditor-Cmd.exe $project -run=pythonscript "-script=$unreal/study.py" -nullrhi -unattended
& UnrealEditor-Cmd.exe $project -run=pythonscript "-script=$unreal/interactive.py" -nullrhi -unattended
& UnrealEditor-Cmd.exe $project -run=pythonscript "-script=$unreal/verify.py" -nullrhi -unattended
& UnrealEditor-Cmd.exe $project -game -RenderOffscreen -windowed -ResX=1440 -ResY=900 -AfterimageCheck -unattended
```

The verification script puts test-only assets under `Content/Developers/AfterimageCheck`, which Git ignores. Open the map and check the three looks in Play mode after a shader change.

## Preview images

Keep the five square Unity renders in preset order in `Web/looks.jpg`. The diagnostic strip in `Docs/channels.jpg` uses output indices 1 through 6. The four frames of `Docs/points.jpg` are Afterimage, PointMix, PointCorona and PointCloud. The in-game Unreal comparison in `Web/unreal.jpg` uses a 1.95 aspect ratio. Rebuild the portable HTML after refreshing the web images.
