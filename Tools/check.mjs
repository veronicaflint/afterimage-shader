// Verify generated browser files, preset parity, mesh geometry and documentation links.
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';
import {Script, createContext} from 'node:vm';
import './build-web.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = path => readFileSync(join(root,path), 'utf8');
const {looks} = JSON.parse(read('Presets.json'));
const page = read('Web/index.html');
const sliders = [...page.matchAll(/<input type="range" id="(\w+)" min="([\d.]+)" max="([\d.]+)" step="([\d.]+)"/g)];
assert.equal(sliders.length,14);
assert.deepEqual(sliders.find(s=>s[1]==='PointCloud').slice(2),['0','1','0.01']);
assert.deepEqual(sliders.find(s=>s[1]==='GaussianEdge').slice(2),['0','1','0.01']);
assert.deepEqual([...page.matchAll(/<option>(\w+)<\/option>/g)].map(m=>m[1]),
  ['Composite','Splats','Edge','Charge','Coverage','Emission','Points']);
assert.equal(looks.length,5);
assert.equal(new Set(looks.map(p => p.name)).size,looks.length);
assert.equal(read('LICENSE').trim(), read('Unity/Assets/Afterimage/LICENSE.txt').trim());
for (const preset of looks) {
  assert.equal(preset.PointCloud,0,preset.name+' should retain its original look');
  const mat = read('Unity/Assets/Afterimage/Looks/'+preset.name+'.mat');
  const values = {Signal:1,GaussianEdge:0,...preset};
  for (const [,key,min,max,step] of sliders) {
    assert.ok(values[key]>=Number(min) && values[key]<=Number(max), preset.name+' '+key);
    const tick = (values[key]-Number(min))/Number(step);
    assert.ok(Math.abs(tick-Math.round(tick))<1e-5, 'Slider precision for '+key);
    const line = mat.split('\n').find(l => l.trim().startsWith('- _'+key+':'));
    assert.ok(line && Math.abs(Number(line.split(':')[1])-values[key])<1e-5, 'Unity '+key+' in '+preset.name);
  }
  for (const suffix of ['', '_Air']) {
    assert.ok(existsSync(join(root,'Unreal/Content/Afterimage/MI_'+preset.name+suffix+'.uasset')));
  }
}
console.log('Verified all presets against the Unity materials, web controls and Unreal filenames');
const data = name=>readFileSync(join(root, 'Unreal/Content/StudyData', name+'.bytes'));
assert.deepEqual(data('Street'),readFileSync(join(root,'Unity/Assets/Study/Resources/Street.bytes')));
for(const name of ['Knot','Ripple','Sphere','Street']){
  const file=data(name), vertices=file.readUInt32LE(0), indices=file.readUInt32LE(4);
  assert.ok(vertices>0 && indices>0 && indices%3===0);
  assert.equal(file.length,8+vertices*36+indices*4);
  for(let i=8+vertices*36;i<file.length;i+=4)assert.ok(file.readUInt32LE(i)<vertices);
}
assert.ok(existsSync(join(root,'Unreal/Content/Afterimage/Interactive.umap')));
assert.match(read('Unreal/Config/DefaultEngine.ini'),/GameDefaultMap=\/Game\/Afterimage\/Interactive\.Interactive/);
console.log('Verified native mesh data and startup map');

const context = createContext({});
for (const file of ['shaders','geometry','street','scan','renderer','demo']) {
  const script = new Script(read('Web/'+file+'.js'),{filename:file+'.js'});
  if (file!=='demo') script.runInContext(context);
}
for (let id=0;id<3;++id) {
  const shape = context.shape(id);
  const {vertices,tri,cloud} = context.geometry(shape,22500);
  assert.equal(vertices.length, (id===2?97:241)*49*6);
  assert.equal(tri.length,(id===2?96:240)*48*6);
  assert.ok(tri.every(index => index < vertices.length/6));
  assert.ok(vertices.every(Number.isFinite) && cloud.every(Number.isFinite));
  assert.equal(cloud.length,22500*8);
  assert.deepEqual(cloud,context.geometry(shape,22500).cloud,'Sampling must be repeatable');
  for (let i=3;i<vertices.length;i+=6) {
    assert.ok(Math.abs(Math.hypot(...vertices.subarray(i,i+3))-1)<1e-5);
  }
  console.log('Verified '+['Knot','Ripple','Sphere'][id]+', '+tri.length/3+' triangles and '+cloud.length/8+' samples');
}
const block=context.geometry(context.street(),67500);
assert.equal(block.paint.length,block.vertices.length/6*4);
assert.ok(block.vertices.every(Number.isFinite)&&block.paint.every(Number.isFinite));
assert.ok(block.cloud.every(Number.isFinite)&&block.tri.every(i=>i<block.vertices.length/6));
const view=context.camera(-.61,.47,2.38,0,.012);
const frame=context.depthFrame(block,view,320);
const captures=[1,2,3].map(style=>context.sensorSamples(frame,style,64));
assert.equal(new Set(captures.map(a=>a.length)).size,3);
for(const samples of captures){
  assert.ok(samples.length>6*1000&&samples.every(Number.isFinite));
  assert.ok(context.nearestReturn(samples,view,0,0),'Street centre must be pickable');
  assert.equal(context.nearestReturn(samples,view,.96,.96),null);
}
assert.deepEqual(captures[0],context.sensorSamples(frame,1,64),'Fixed LiDAR pose');
assert.ok(captures[1].length>context.sensorSamples(frame,2,24).length,'Scanner density');
const sphere=context.geometry(context.shape(2),50);
const eye=context.studioCamera(2,0,0,1), front=context.depthFrame(sphere,eye,256);
assert.ok(Math.abs(front.range(0,0)-(2.4-.445))<.002,'First surface, not far side');
assert.equal(front.range(.95,.95),0);
const brush=context.particleBrush();
brush.press([.1,0,.3],0);
assert.ok(brush.sample(.12).impulses[3]>.5);
brush.release(.2);
assert.ok(brush.sample(.55).impulses[3]<0,'Rebound crosses the rest position');
assert.equal(brush.sample(1.8).count,0);
assert.ok(brush.sample(1.8).impulses.every(v=>v===0));
console.log('Verified street geometry, scan density, hit testing and particle rebound');
for (const document of ['README.md','CONTRIBUTING.md','Docs/Controls.md']) {
  for (const [,link] of read(document).matchAll(/\]\(([^)]+)\)/g)) {
    if (/^(?:#|https?:)/.test(link)) continue;
    assert.ok(existsSync(join(root,dirname(document),link.split('#')[0])),document+' links to '+link);
  }
}
console.log('Verified local documentation links');
