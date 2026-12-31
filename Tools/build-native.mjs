// Bake the browser's procedural geometry once. No JS runtime is needed in either player.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import { fileURLToPath } from 'node:url';
import { join, dirname, resolve } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
export function writeMesh(file, {vertices, tri, paint}) {
  const nv = vertices.length/6, indices = [];
  for (let i=0; i<tri.length; i+=3) {
    const [a,b,c] = tri.slice(i,i+3);
    const edge = j => [0,1,2].map(k=>vertices[j*6+k]-vertices[a*6+k]);
    const [x,y,z] = edge(b), [u,v,w] = edge(c);
    if (Math.hypot(y*w-z*v, z*u-x*w, x*v-y*u)>1e-11) indices.push(a,b,c);
  }
  // Little endian: vertex count, index count, 9 floats per vertex (XYZ normal linear RGB), uint32 indices.
  const data = Buffer.alloc(8+nv*36+indices.length*4);
  data.writeUInt32LE(nv,0);
  data.writeUInt32LE(indices.length,4);
  let offset=8;
  for(let i=0;i<nv;i++){
    for(let k=0;k<6;k++)offset=data.writeFloatLE(vertices[i*6+k],offset);
    const [x,y,z]=vertices.slice(i*6+3,i*6+6);
    const light=paint ? .44+.63*Math.max(0,x*.46+y*.8+z*.38)+.14*z+paint[4*i+3]*.8 : 1;
    for(let k=0;k<3;k++)offset=data.writeFloatLE(paint ? Math.min(1,paint[4*i+k]*light) : 1,offset);
  }
  for(const j of indices)offset=data.writeUInt32LE(j,offset);
  mkdirSync(dirname(file),{recursive:true});
  writeFileSync(file,data);
  console.log(file, nv, 'vertices,', indices.length/3, 'triangles');
}
if (resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const ctx = createContext({});
  for(const src of ['geometry','street'])runInContext(readFileSync(join(root,'Web',src+'.js'),'utf8'),ctx);
  for(const [i,name] of ['Knot','Ripple','Sphere','Street'].entries()) {
    const mesh = ctx.geometry(i===3?ctx.street():ctx.shape(i),0);
    writeMesh(join(root,'Unreal/Content/StudyData',name+'.bytes'),mesh);
    if(i===3)writeMesh(join(root,'Unity/Assets/Study/Resources/Street.bytes'),mesh);
  }
}
