"""Create a minimal startup map. Play replaces its editor preview with the interactive study."""
from pathlib import Path
import unreal as u

def main():
    root = Path(__file__).resolve().parent
    if Path(u.Paths.convert_relative_path_to_full(u.Paths.project_dir())).resolve()!=root:
        raise RuntimeError('Use the standalone Afterimage project.')
    folder='/Game/Afterimage/'
    model=next(p.stem for p in sorted((root/'Content/Afterimage').glob('SM_*.uasset'))
               if not p.stem.endswith('_Air'))
    editor=u.EditorLoadingAndSavingUtils
    world=editor.new_blank_map(False)
    actors=u.get_editor_subsystem(u.EditorActorSubsystem)
    for suffix in ('','_Air'):
        actor=actors.spawn_actor_from_class(u.StaticMeshActor,u.Vector(0,0,0),u.Rotator(roll=-5.,pitch=-2.,yaw=-17.))
        actor.set_actor_label('Preview'+suffix)
        actor.static_mesh_component.set_static_mesh(u.load_asset(folder+model+suffix))
        actor.static_mesh_component.set_material(0,u.load_asset(folder+'MI_Afterimage'+suffix))
        actor.static_mesh_component.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
        actor.set_actor_hidden_in_game(True)
    actors.spawn_actor_from_class(u.PlayerStart,u.Vector(-250,0,0),u.Rotator())
    actors.select_nothing()
    assert editor.save_map(world,folder+'Interactive')
    u.log('Afterimage | Created Interactive map with '+model)

if __name__=='__main__':
    main()
