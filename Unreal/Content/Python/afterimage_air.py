"""Editor utility. Run 'import afterimage_air as air; air.selected()' with a static mesh selected."""
from bisect import bisect_right
from math import sqrt
from random import Random

import unreal as u

FOLDER = '/Game/Afterimage'
E = u.EditorAssetLibrary


def dynamic(source):
    mesh = u.DynamicMesh()
    options = u.GeometryScriptCopyMeshFromAssetOptions()
    _, ok = u.GeometryScript_AssetUtils.copy_mesh_from_static_mesh(
        source, mesh, options, u.GeometryScriptMeshReadLOD())
    if 'SUCCESS' not in str(ok):
        raise ValueError('Cannot read ' + source.get_path_name())
    mesh.compact_mesh()
    return mesh


def save(mesh, path, material, *, rebuild=False, padding=0):
    """Create a new sample asset. Only the study builder opts into replacing a generated asset."""
    if E.does_asset_exist(path):
        if not rebuild:
            raise FileExistsError(path)
        asset = u.load_asset(path)
    else:
        opts = u.GeometryScriptCreateNewStaticMeshAssetOptions()
        opts.enable_nanite = False
        opts.enable_collision = False
        opts.enable_recompute_normals = False
        opts.enable_recompute_tangents = True
        asset, ok = u.GeometryScript_NewAssetUtils.create_new_static_mesh_asset_from_mesh(mesh, path, opts)
        if 'SUCCESS' not in str(ok):
            raise RuntimeError('Failed to create ' + path)
    opts = u.GeometryScriptCopyMeshToAssetOptions()
    opts.enable_recompute_normals = False
    opts.enable_recompute_tangents = True
    opts.enable_remove_degenerates = False
    opts.generate_lightmap_u_vs = u.GeometryScriptGenerateLightmapUVOptions.DO_NOT_GENERATE_LIGHTMAP_U_VS
    opts.replace_materials = True
    opts.new_materials = [material]
    opts.new_material_slot_names = ['Afterimage']
    _, ok = u.GeometryScript_AssetUtils.copy_mesh_to_static_mesh(
        mesh, asset, opts, u.GeometryScriptMeshWriteLOD(), False)
    if 'SUCCESS' not in str(ok):
        raise RuntimeError('Failed to build ' + path)
    if padding:
        for prop in ('negative_bounds_extension', 'positive_bounds_extension'):
            asset.set_editor_property(prop, u.Vector(padding, padding, padding))
    if not E.save_loaded_asset(asset, False):
        raise RuntimeError('Failed to save ' + path)
    return asset


def sample(source, count=26000, seed=22):
    """Stratified triangle-area sampling. Keep the imported normal and UV seams."""
    if not 1 <= count <= 200000:
        raise ValueError('Choose between 1 and 200000 samples')
    mesh = dynamic(source)
    rng = Random(seed).random
    cdf = []
    area = 0
    for i in range(mesh.get_triangle_count()):
        valid, a, b, c = mesh.get_triangle_positions(i)
        if not valid:
            raise RuntimeError('Missing triangle in compact mesh')
        area += (b-a).cross(c-a).length()
        cdf.append(area)
    if area <= 0:
        raise ValueError('A mesh with non-zero surface area is required')

    points, normals, corners, seeds, uvs, triangles = [], [], [], [], [], []
    square = [u.Vector2D(i & 1, i >> 1) for i in range(4)]
    has_uv = mesh.get_num_uv_sets() > 0
    for i in range(count):
        tri = bisect_right(cdf, area * ((i+rng()) / count))
        _, a, b, c = mesh.get_triangle_positions(tri)
        _, na, nb, nc, have_normals = mesh.get_triangle_normals(tri)
        s = sqrt(rng())
        x, y = 1-s, s*rng()
        z = s-y
        point = a*x + b*y + c*z
        n = na*x + nb*y + nc*z if have_normals else (c-a).cross(b-a)
        n = n / max(1.e-12, n.length())
        uv = u.Vector2D()
        if has_uv:
            ua, ub, uc, valid_uv = mesh.get_triangle_u_vs(0, tri)
            if valid_uv:
                uv = ua*x + ub*y + uc*z
        # Tiny valid triangles survive UE mesh building. WPO expands them at draw time.
        axis = u.Vector(1,0,0) if abs(n.z) > .96 else u.Vector(0,0,1)
        right = n.cross(axis)
        right = right * (.002 / max(1.e-12, right.length()))
        up = right.cross(n)
        points.extend((point-right-up, point+right-up, point-right+up, point+right+up))
        normals.extend([n]*4)
        corners.extend(square)
        seeds.extend([u.Vector2D(rng(),rng())]*4)
        uvs.extend([uv]*4)
        k = i*4
        triangles.extend((u.IntVector(k,k+1,k+2), u.IntVector(k+2,k+1,k+3)))

    buffers = u.GeometryScriptSimpleMeshBuffers()
    buffers.vertices, buffers.normals, buffers.triangles = points, normals, triangles
    buffers.uv0, buffers.uv1, buffers.uv2 = corners, seeds, uvs
    out = u.DynamicMesh()
    out.enable_material_i_ds()
    out.set_num_uv_sets(3)
    out.append_buffers_to_mesh(buffers, 0)
    assert out.get_triangle_count() == 2*count
    return out


def build_for_mesh(source, count=26000, seed=22, output_dir=FOLDER+'/Samples'):
    """Build an independent mesh for the air material. Never edit the source."""
    material = u.load_asset(FOLDER + '/MI_Afterimage_Air')
    if not material:
        raise RuntimeError('Migrate the Afterimage materials into /Game/Afterimage first.')
    path, _ = u.AssetToolsHelpers.get_asset_tools().create_unique_asset_name(
        output_dir + '/' + source.get_name(), '_Air')
    padding = max(40., source.get_bounds().sphere_radius * .8)
    return save(sample(source,count,seed), path, material, padding=padding)


def selected(count=26000, seed=22):
    """Create sibling air geometry for one selected Content Browser mesh."""
    selection = u.EditorUtilityLibrary.get_selected_assets()
    if len(selection) != 1 or not isinstance(selection[0], u.StaticMesh):
        raise ValueError('Select one Static Mesh in the Content Browser.')
    result = build_for_mesh(selection[0], count, seed)
    E.sync_browser_to_objects([result.get_path_name()])
    u.log('Afterimage | Created ' + result.get_path_name() + '. Place this at the same transform as the source.')
    return result
