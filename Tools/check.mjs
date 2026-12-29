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
assert.equal(sliders.length,12);
assert.equal(looks.length,5);
assert.equal(new Set(looks.map(p => p.name)).size,looks.length);
assert.equal(read('LICENSE').trim(), read('Unity/Assets/Afterimage/LICENSE.txt').trim());
for (const preset of looks) {
  const mat = read('Unity/Assets/Afterimage/Looks/'+preset.name+'.mat');
  const values = {Signal:1,...preset};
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

const context = createContext({});
for (const file of ['shaders','geometry','renderer','demo']) {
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
for (const document of ['README.md','CONTRIBUTING.md','Docs/Controls.md']) {
  for (const [,link] of read(document).matchAll(/\]\(([^)]+)\)/g)) {
    if (/^(?:#|https?:)/.test(link)) continue;
    assert.ok(existsSync(join(root,dirname(document),link.split('#')[0])),document+' links to '+link);
  }
}
console.log('Verified local documentation links');
