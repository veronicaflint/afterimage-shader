# Working on Afterimage

For a visual change, include a before and after at the same camera angle. Mention the preset, mesh, engine version, platform and graphics API you used. For a bug report, give the shortest sequence that reproduces the issue. Use the included procedural shapes or an example you can share.

## Source files

- [Presets.json](Presets.json) holds all five looks in display order. The first is the clean reference and the fourth is the default.
- [Afterimage.hlsl](Unity/Assets/Afterimage/Shaders/Afterimage.hlsl) handles pigment, splats, edge weighting, discharge and coverage. [Air.hlsl](Unity/Assets/Afterimage/Shaders/Air.hlsl) handles the exterior pass.
- [StudyMeshes.cs](Unity/Assets/Study/StudyMeshes.cs), [study.py](Unreal/study.py) and [geometry.js](Web/geometry.js) generate the sample geometry. The trefoil is shared across all three.
- [Web/renderer.js](Web/renderer.js) binds the generated GLSL to WebGL 2. [Web/demo.js](Web/demo.js) handles interaction. The editable browser entry point is [Web/index.html](Web/index.html).

The included projects can be opened directly. Use the commands below to regenerate assets after an edit. Run them from the repository root. The builders replace the named sample assets, so save custom experiments under different names.

## Web build and checks

Use Node.js 22 or later. The scripts use only built-in modules. No installation step is needed.

```sh
node Tools/build-web.mjs
node Tools/check.mjs
```

The first command translates the subset of HLSL used here, writes `Web/shaders.js` and bundles the HTML, CSS, scripts, images and license into `Packages/Afterimage.html`. If you add new HLSL syntax, update the translations in [build-web.mjs](Tools/build-web.mjs). The second command checks both generated files, the five presets, twelve controls, material files, mesh sampling and local documentation links without rewriting the outputs.

Open the standalone HTML in a WebGL 2 browser. Check all three shapes, try a channel view, pause, rotate, compare the clean mesh and reset. A static picture with no sliders means the page is showing its fallback.

## Unity

Close the sample project in the editor. This PowerShell example assumes the Unity executable is on your path. Use its full path in place of `Unity.exe` if needed.

```powershell
$project = (Resolve-Path ./Unity).Path
& Unity.exe -batchmode -quit -projectPath $project -executeMethod Afterimage.Study.BuildStudy.Build -logFile -
```

Keep graphics enabled. The builder recreates the knot, scene, looks and import package. The render check captures five presets and five output channels, then compares the pixels for zero Signal, a black control map and zero Intensity plus zero Voltage. Stills go to `Saved/Unity`.

Other methods on [BuildStudy](Unity/Assets/Study/Editor/BuildStudy.cs) are `Render` for the checks alone, `Package` for the shader package alone, `Reel` for 450 frames and `Distribute` for a local Windows player plus the import package. Launch the Windows player with `-afterimageCheck` from a writable folder for a capture of each mesh.

Keep `Unity/Assets/Afterimage/LICENSE.txt` in sync with the root notice. Commit the Unity metadata with each asset. Leave editor state, caches, renders and player builds out of Git.

## Unreal Engine

Use the standalone Unreal project with Python, Editor Scripting Utilities and Geometry Scripting enabled. The example below assumes `UnrealEditor-Cmd.exe` is on your path. Run each command to completion before the next one. The first builds both master materials from HLSL and refreshes the paired instances. The second generates the comparison map. The third tests the sampler, shared parameters and study assets.

```powershell
$unreal = (Resolve-Path ./Unreal).Path
$project = "$unreal/Afterimage.uproject"
& UnrealEditor-Cmd.exe $project -run=pythonscript "-script=$unreal/materials.py" -AllowCommandletRendering -RenderOffscreen -unattended
& UnrealEditor-Cmd.exe $project -run=pythonscript "-script=$unreal/study.py" -nullrhi -unattended
& UnrealEditor-Cmd.exe $project -run=pythonscript "-script=$unreal/verify.py" -nullrhi -unattended
```

The verification script puts test-only assets under `Content/Developers/AfterimageCheck`, which Git ignores. Open the map and check the three looks in Play mode after a shader change.

## Preview images

Keep the five square Unity renders in preset order in `Web/looks.jpg`. The corresponding diagnostic strip in `Docs/channels.jpg` uses output indices 1 through 5. The in-game Unreal comparison in `Web/unreal.jpg` uses a 1.95 aspect ratio. Rebuild the portable HTML after refreshing the web images.
