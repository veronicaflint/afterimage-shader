"""Build the two editable master materials and paired instances. UE 5.9 Python."""
import json
from pathlib import Path
import unreal as u

ROOT = Path(__file__).resolve().parents[1]
HLSL = ROOT / 'Unity/Assets/Afterimage/Shaders'
DEST = '/Game/Afterimage'
LOOKS = json.loads((ROOT / 'Presets.json').read_text())['looks']
M = u.MaterialEditingLibrary
E = u.EditorAssetLibrary
PROP = u.MaterialProperty
PARAMS = {
    'Span': ('01   Input', .01, 20), 'Signal': ('01   Input', 0, 1),
    'Color': ('01   Input',), 'SplatTint': ('02   Splats and points',),
    'Intensity': ('02   Splats and points', 0, 1), 'PointCloud': ('02   Splats and points', 0, 1),
    'GaussianEdge': ('02   Splats and points', 0, 1),
    'Density': ('02   Splats and points', 8, 150), 'Radius': ('02   Splats and points', .25, 2),
    'Stretch': ('02   Splats and points', 1, 4), 'Softness': ('02   Splats and points', 0, 1),
    'Scatter': ('02   Splats and points', 0, .2),
    'EdgeWidth': ('03   Edge', .1, 3), 'Erosion': ('03   Edge', 0, 1),
    'ArcTint': ('04   Kirlian corona',), 'Voltage': ('04   Kirlian corona', 0, 5),
    'Reach': ('04   Kirlian corona', 0, .32), 'Speed': ('04   Kirlian corona', 0, 4),
    'Output': ('05   Channels', 0, 6),
    'Layer': ('06   Study', 0, 2), 'Style': ('06   Study', 0, 3),
    'City': ('06   Study', 0, 1), 'Clock': ('06   Study', -1, 120),
    'Brush': ('06   Study', 0, 1),
    'Hit0': ('06   Study',), 'Hit1': ('06   Study',), 'Hit2': ('06   Study',),
    'Pressure': ('06   Study',)
}
DEFAULT = dict(LOOKS[3], Span=1., Signal=1., Output=0., GaussianEdge=0., City=0., Clock=-1.,
               Layer=0., Style=0., Brush=.16, Hit0='#000000', Hit1='#000000', Hit2='#000000', Pressure='#000000')


def colour(value):
    def linear(x):
        return x / 12.92 if x < .04045 else ((x + .055) / 1.055) ** 2.4
    return u.LinearColor(*(linear(x / 255.) for x in bytes.fromhex(value[1:])), 1.)


def asset(name, cls=u.Material, factory=u.MaterialFactoryNew):
    path = DEST + '/' + name
    if E.does_asset_exist(path):
        obj = u.load_asset(path)
        if not isinstance(obj, cls):
            raise ValueError('Unexpected asset at ' + path)
        obj.modify()
        return obj
    return u.AssetToolsHelpers.get_asset_tools().create_asset(name, DEST, cls, factory())


def set_props(obj, **props):
    for k, v in props.items():
        obj.set_editor_property(k, v)
    return obj


def connect(src, dst, pin):
    if not M.connect_material_expressions(src, '', dst, pin):
        raise ValueError(f'No connection from {src} to {pin} on {dst}')


def wire(src, prop, pin=''):
    if not M.connect_material_property(src, pin, prop):
        raise ValueError(f'No connection from {src}.{pin} to {prop}')


class Graph:
    def __init__(self, name, air):
        self.mat = asset(name)
        self.used = {}
        M.delete_all_material_expressions(self.mat)
        set_props(self.mat, shading_model=u.MaterialShadingModel.MSM_UNLIT,
                  blend_mode=u.BlendMode.BLEND_ADDITIVE if air else u.BlendMode.BLEND_MASKED,
                  two_sided=air, opacity_mask_clip_value=.5)

    def node(self, kind, x, y, **props):
        node_type = getattr(u, 'MaterialExpression' + kind)
        expr = M.create_material_expression(self.mat, node_type, x, y)
        if not expr:
            raise RuntimeError('Could not create ' + kind)
        return set_props(expr, **props)

    def control(self, key, x, y):
        if key in self.used:
            return self.used[key]
        group, *limits = PARAMS[key]
        attrs = dict(group=group, parameter_name=key, sort_priority=list(PARAMS).index(key))
        if limits:
            node = self.node('ScalarParameter', x, y, default_value=float(DEFAULT[key]),
                             slider_min=limits[0], slider_max=limits[1], **attrs)
        else:
            node = self.node('VectorParameter', x, y, default_value=colour(DEFAULT[key]), **attrs)
        self.used[key] = node
        return node

    def texture(self, name, x, y, uv=None):
        node = self.node('TextureSampleParameter2D', x, y, parameter_name=name, group='01   Input',
                         texture=u.load_asset('/Engine/EngineResources/WhiteSquareTexture'))
        if uv:
            connect(uv, node, 'UVs')
        return node

    def custom(self, title, x, y, source, code, inputs, params, outputs=()):
        # Embed the common code in the asset. A migrated material needs no shader directory mapping.
        shared = (HLSL / source).read_text() + '\n' + (HLSL / 'Interaction.hlsl').read_text()
        expr = self.node('Custom', x, y, description=title, preamble=shared,
                         code=code.strip(), output_type=u.CustomMaterialOutputType.CMOT_FLOAT3,
                         inputs=[])
        for k in list(inputs) + params.split():
            M.add_custom_input(expr, 'ai'+k)
        for name, size in outputs:
            M.add_custom_output(expr, name, getattr(u.CustomMaterialOutputType,'CMOT_FLOAT'+str(size)))
        for key, node in inputs.items():
            connect(node, expr, 'ai'+key)
        for j, key in enumerate(params.split()):
            node = self.control(key, x-560-225*(j%2), y+140+(j//2)*170)
            connect(node, expr, 'ai'+key)
        return expr

    def finish(self, air=False):
        M.recompile_material(self.mat)
        assert E.save_loaded_asset(self.mat, False)
        for look in LOOKS:
            mi = asset('MI_'+look['name']+('_Air' if air else ''),
                       u.MaterialInstanceConstant, u.MaterialInstanceConstantFactoryNew)
            M.set_material_instance_parent(mi, self.mat)
            for key in self.used.keys() & look.keys():
                value = look[key]
                if isinstance(value, str):
                    ok = M.set_material_instance_vector_parameter_value(mi, key, colour(value))
                else:
                    ok = M.set_material_instance_scalar_parameter_value(mi, key, float(value))
                if not ok:
                    raise ValueError('Unbound parameter '+key)
            M.update_material_instance(mi)
            assert E.save_loaded_asset(mi, False)
        u.log('Afterimage | Saved '+self.mat.get_name()+' and five instances')


def surface():
    g = Graph('M_Afterimage', False)
    inputs = dict(Local=g.node('LocalPosition',-1140,-1160), N=g.node('PixelNormalWS',-1140,-1020),
                  V=g.node('CameraVectorWS',-1140,-900), Seconds=g.node('Time',-1140,-765),
                  Base=g.texture('BaseMap',-1230,-635), Mask=g.texture('Control',-1230,-300),
                  World=g.node('WorldPosition',-1500,-1160), Paint=g.node('VertexColor',-1500,-970))
    code = """
float3 n = aiN.yzx;
float3 v = aiV.yzx;
float3 source = aiCity>.5 ? aiPaint.rgb : aiBase.rgb * aiColor.rgb;
float mixP=saturate(aiPointCloud)*saturate(aiSignal);
AfterimagePoints_float(aiLocal.yzx * .01, n, v, source, aiMask.rgb,
    aiSplatTint.rgb, aiArcTint.rgb, aiSpan, aiSignal, aiIntensity, aiDensity*(aiCity>.5?1.82:1.), aiRadius,
    aiStretch, aiSoftness, aiEdgeWidth, aiErosion, aiVoltage*(aiCity>.5?.41:1.), aiSpeed, aiClock<0?aiSeconds:aiClock,
    aiPointCloud, Pigment, Emission, Splats, Edge, Charge, Coverage, Points);
float3 kick=AI_Impulse(aiWorld*.01,aiBrush,aiHit0,aiHit1,aiHit2,aiPressure);
Coverage=AI_DotCoverage(Coverage,mixP,aiStyle,Splats,aiLocal*.01,kick,aiBrush);
if (aiOutput > .5) {
    if (aiOutput>5.5 && aiStyle>.5) { Coverage=0; return 0; }
    float value = Coverage;
    Coverage = 1;
    return aiOutput < 1.5 ? Splats.xxx : aiOutput < 2.5 ? Edge.xxx :
        aiOutput < 3.5 ? Charge.xxx : aiOutput < 4.5 ? value.xxx :
        aiOutput < 5.5 ? Emission : Points.xxx;
}
if(aiCity>.5) return lerp(Pigment,source,.38*aiSignal*aiIntensity*(1.-mixP))+Emission*.78;
return AI_Studio(Pigment,n,v,Emission);
"""
    out = g.custom('Afterimage  /  surface', -525, -290, 'Afterimage.hlsl', code, inputs,
                   'Color Span Signal SplatTint Intensity PointCloud Density Radius Stretch Softness EdgeWidth Erosion ArcTint Voltage Speed Output City Style Clock Brush Hit0 Hit1 Hit2 Pressure',
                   [('Pigment',3),('Emission',3),('Splats',1),('Edge',1),('Charge',1),('Coverage',1),('Points',1)])
    wire(out, PROP.MP_EMISSIVE_COLOR)
    wire(out, PROP.MP_OPACITY_MASK, 'Coverage')
    g.finish()


def atmosphere():
    g = Graph('M_Afterimage_Air', True)
    view = g.node('Subtract',-1220,830)
    connect(g.node('CameraPositionWS',-1530,775), view, 'A')
    world = g.node('WorldPosition',-1530,925)
    connect(world, view, 'B')
    # Expand small tangent-space quads in world space. UE works in centimetres.
    pos = g.custom('Afterimage  /  expand samples',-520,1200,'Air.hlsl', """
float seconds=aiClock<0?aiSeconds:aiClock;
float3 base=AI_AirOffset(aiUV,aiSeed,aiN,aiV,aiSpan*(aiCity>.5?.49:1.),aiDensity,aiRadius,aiStretch,
    aiScatter,aiReach,aiSpeed,seconds,saturate(aiPointCloud)*saturate(aiSignal));
float3 kick=AI_Impulse(aiWorld*.01,aiBrush,aiHit0,aiHit1,aiHit2,aiPressure);
return 100.*AI_DisplayOffset(base,aiUV,aiSeed,aiN,aiV,aiSpan,aiLayer,aiGaussianEdge,
    aiStyle,aiCity,seconds*aiSpeed,kick);
""", dict(UV=g.node('TextureCoordinate',-1260,500,coordinate_index=0),
          Seed=g.node('TextureCoordinate',-1260,610,coordinate_index=1),
          N=g.node('VertexNormalWS',-1260,730), V=view, World=world, Seconds=g.node('Time',-1260,980)),
                   'Span Density Radius Stretch Scatter Reach Speed PointCloud Signal City Style Layer GaussianEdge Clock Brush Hit0 Hit1 Hit2 Pressure')
    wire(pos, PROP.MP_WORLD_POSITION_OFFSET)
    out = g.custom('Afterimage  /  corona and particles',-520,-820,'Air.hlsl', """
float3 base=AI_AirLight(aiUV,aiSeed,aiN,aiV,aiMask.rgb,aiSplatTint.rgb,aiArcTint.rgb,
        aiSignal,aiIntensity,aiSoftness,aiEdgeWidth,aiVoltage,aiSpeed,aiClock<0?aiSeconds:aiClock,aiPointCloud,aiDensity);
return AI_DisplayLight(base,aiUV,aiSeed,aiN,aiV,aiSplatTint.rgb,aiLayer,aiGaussianEdge,
    aiStyle,aiCity,aiSignal,aiIntensity,saturate(aiPointCloud)*saturate(aiSignal),aiOutput,aiMask.r);
""", dict(UV=g.node('TextureCoordinate',-1260,-1620,coordinate_index=0),
          Seed=g.node('TextureCoordinate',-1260,-1510,coordinate_index=1),
          N=g.node('PixelNormalWS',-1260,-1400), V=g.node('CameraVectorWS',-1260,-1290),
          Seconds=g.node('Time',-1260,-1180),
          Mask=g.texture('Control',-1260,-1050,g.node('TextureCoordinate',-1660,-1050,coordinate_index=2))),
                   'Signal SplatTint Intensity Softness EdgeWidth ArcTint Voltage Speed Output PointCloud Density City Style Layer GaussianEdge Clock')
    wire(out, PROP.MP_EMISSIVE_COLOR)
    g.finish(air=True)


if __name__ == '__main__':
    if Path(u.Paths.convert_relative_path_to_full(u.Paths.project_dir())).resolve() != ROOT / 'Unreal':
        raise RuntimeError('Run in the standalone Afterimage project.')
    surface()
    atmosphere()
