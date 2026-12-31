"""Exercise the mesh sampler and check material pairs in the standalone project."""
import json
from pathlib import Path
import unreal as u
import afterimage_air as air


def main():
    root = Path(__file__).resolve().parent
    if Path(u.Paths.convert_relative_path_to_full(u.Paths.project_dir())).resolve() != root:
        raise RuntimeError('Run in the standalone Afterimage project.')
    for model in ('Sphere', 'Cube'):
        mesh = u.load_asset('/Engine/BasicShapes/' + model)
        out = air.build_for_mesh(mesh, 750, 22, '/Game/Developers/AfterimageCheck')
        result = air.dynamic(out)
        assert result.get_triangle_count() == 1500 and result.get_num_uv_sets() >= 3
        assert out.get_material(0).get_name() == 'MI_Afterimage_Air'
        assert out.get_editor_property('positive_bounds_extension').x >= 40.
        u.log('Afterimage | ' + model + ' sample passed')

    e = u.MaterialEditingLibrary
    materials = [u.load_asset(air.FOLDER+'/M_Afterimage'+s) for s in ('','_Air')]
    keys = set.intersection(*(set(e.get_scalar_parameter_names(m)) for m in materials))
    assert {'PointCloud', 'Signal', 'Density', 'Output', 'Style', 'City', 'Clock', 'Brush'} <= set(map(str, keys))
    assert {'GaussianEdge', 'Layer'} <= set(map(str, e.get_scalar_parameter_names(materials[1])))
    for mat in materials:
        assert {'Hit0', 'Hit1', 'Hit2', 'Pressure'} <= set(map(str, e.get_vector_parameter_names(mat)))
    assert len(keys) >= 12
    for preset in json.loads((root.parent/'Presets.json').read_text())['looks']:
        name = preset['name']
        pair = [u.load_asset(air.FOLDER+'/MI_'+name+s) for s in ('','_Air')]
        for key in keys:
            x, y = [e.get_material_instance_scalar_parameter_value(m,key) for m in pair]
            assert abs(x-y) < .0001, (name, key, x, y)
            if str(key) in preset:
                assert abs(x-preset[str(key)]) < .0001, (name, key, x)
        u.log(f'Afterimage | {name} matches on {len(keys)} common scalars')

    assert air.dynamic(u.load_asset(air.FOLDER+'/SM_Knot')).get_triangle_count() == 23040
    assert air.dynamic(u.load_asset(air.FOLDER+'/SM_Knot_Air')).get_triangle_count() == 52000
    assert u.EditorAssetLibrary.does_asset_exist(air.FOLDER+'/Study')
    assert u.EditorAssetLibrary.does_asset_exist(air.FOLDER+'/Interactive')
    u.log('Afterimage | Study assets passed')


if __name__ == '__main__':
    main()
