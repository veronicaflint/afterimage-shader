"""Build the comparison map with the procedural trefoil from StudyMeshes.cs."""
from pathlib import Path
from math import atan2, cos, degrees, sin, tau
import unreal as u
import afterimage_air as air

ROOT = Path(__file__).resolve().parents[1]
FOLDER = air.FOLDER
MAP = FOLDER + '/Study'


def path(t):
    r = .137 * (2 + cos(3*t))
    return u.Vector(r*cos(2*t), r*sin(2*t), .137*sin(3*t))


def knot():
    positions, normals, uvs, indices = [], [], [], []
    m, n = 240, 48
    for i in range(m+1):
        t = tau*i/m
        centre = path(t)
        d = path(t+.001) - path(t-.001)
        tangent = d / d.length()
        side = tangent.cross(u.Vector(0, 0, 1))
        a = side / side.length()
        b = tangent.cross(a)
        for j in range(n+1):
            angle = tau*j/n
            normal = a*cos(angle) + b*sin(angle)
            p = centre + normal*.083
            # Convert metres to UE centimetres, remap the axes and flip UV V.
            positions.append(u.Vector(-p.z*100, p.x*100, p.y*100))
            normals.append(u.Vector(-normal.z, normal.x, normal.y))
            uvs.append(u.Vector2D(i/m,1-j/n))
            if i < m and j < n:
                k = i*(n+1)+j
                indices.extend((u.IntVector(k,k+1,k+n+1), u.IntVector(k+n+1,k+1,k+n+2)))
    buf = u.GeometryScriptSimpleMeshBuffers()
    buf.vertices, buf.normals, buf.uv0, buf.triangles = positions, normals, uvs, indices
    dm = u.DynamicMesh()
    dm.enable_material_i_ds()
    dm.append_buffers_to_mesh(buf, 0)
    assert dm.get_triangle_count() == 2*m*n
    return dm


def load(name):
    obj = u.load_asset(FOLDER + '/' + name)
    if not obj:
        raise ValueError('Missing '+name+'. Run materials.py first.')
    return obj


def main():
    if Path(u.Paths.convert_relative_path_to_full(u.Paths.project_dir())).resolve() != ROOT / 'Unreal':
        raise RuntimeError('Run in the standalone Afterimage project.')
    editor = u.EditorLoadingAndSavingUtils
    if editor.get_dirty_map_packages():
        raise RuntimeError('Use the separate commandlet. Another map has unsaved edits.')
    base = air.save(knot(), FOLDER+'/SM_Knot', load('MI_Afterimage'), rebuild=True)
    u.log('Afterimage | Built study mesh')
    samples = air.sample(base)
    layer = air.save(samples, FOLDER+'/SM_Knot_Air', load('MI_Afterimage_Air'),
                     rebuild=True, padding=45.)
    check = air.dynamic(layer)
    assert check.get_triangle_count() == 52000 and check.get_num_uv_sets() >= 3
    for i in (1,2):
        a,b,c,valid = check.get_triangle_u_vs(i, 7)
        assert valid and (a-b).length() < .001 and (a-c).length() < .001
    u.log('Afterimage | Verified 26000 particle and discharge quads')
    world = editor.new_blank_map(False)
    actors = u.get_editor_subsystem(u.EditorActorSubsystem)
    spawn = actors.spawn_actor_from_class
    for index, look in enumerate(('Drift','Afterimage','Kirlian')):
        y = (index-1)*120.
        rotation = u.Rotator(roll=-5., pitch=-2., yaw=degrees(atan2(y,327.))-17.)
        for suffix, mesh in (('',base),('_Air',layer)):
            actor = spawn(u.StaticMeshActor,u.Vector(0,y,110),rotation)
            actor.set_actor_label(look+suffix)
            component = actor.static_mesh_component
            component.set_static_mesh(mesh)
            component.set_material(0,load('MI_'+look+suffix))
            component.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
            component.set_cast_shadow(False)
    lens = spawn(u.CameraActor, u.Vector(-327,0,109),u.Rotator())
    lens.set_actor_label('Comparison')
    lens.set_editor_property('auto_activate_for_player', u.AutoReceiveInput.PLAYER0)
    cam = lens.get_component_by_class(u.CameraComponent)
    cam.set_field_of_view(60.)
    cam.set_constraint_aspect_ratio(True)
    cam.set_aspect_ratio(1.95)
    spawn(u.PlayerStart,u.Vector(-380.,0,106.),u.Rotator())
    actors.select_nothing()
    assert editor.save_map(world,MAP)
    u.log('Afterimage | Saved '+MAP)


if __name__ == '__main__':
    main()
