'use strict';

const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]);
const mult=(a,s)=>a.map(v=>v*s);
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
const norm=v=>mult(v,1/(Math.hypot(...v)||1));
function studioCamera(i,yaw,pitch,zoom){
  return camera(yaw,pitch,3.45*zoom,0,i===0?-.012:0)
}
function studioMesh(i){return shape(i)}
// Use the same dimensions as StudyMeshes.cs. All coordinates are in metres.
function shape(index){
  const tube=index!==2;
  const {cos,sin,PI}=Math,p=[],n=[],q=[];
  const path=t=>{
    if(index===1){
      const r=.335+.05*cos(4*t);
      return [r*cos(t),r*sin(t),.14*sin(4*t)]
    }
    const r=.137*(2+cos(3*t));
    return [r*cos(t*2),r*sin(t*2),.137*sin(3*t)]
  };
  const m=tube?240:96,l=48;
  for(let i=0;i<=m;++i){
    const t=i*2*PI/m,c=tube?path(t):[0,0,0],dt=norm(sub(path(t+.001),path(t-.001)));
    const a=tube?norm(cross(dt,[0,0,1])):[cos(t),sin(t),0],b=tube?cross(dt,a):[0,0,1];
    for(let j=0;j<=l;++j){
      const v=tube?j*2*PI/l:PI*(.5-j/l),normal=add(mult(a,cos(v)),mult(b,sin(v))),k=p.length;
      n.push(normal);p.push(add(c,mult(normal,tube ? .083 : .445)));
      if(i<m&&j<l)q.push([k,k+1,k+l+2,k+l+1])
    }
  }
  return [p,q,n]
}
// Stratify samples by triangle area so denser topology does not brighten the image.
function geometry([p,q,n,paint],count){
  const vertices=new Float32Array(p.length*6),tri=new (p.length>65535?Uint32Array:Uint16Array)(q.length*6);
  p.forEach((v,i)=>{vertices.set(v,6*i);vertices.set(n[i],6*i+3)});
  q.forEach(([a,b,c,d],i)=>tri.set([a,b,d,d,b,c],6*i));
  const cdf=[];let total=0,seed=22;
  for(let k=0;k<tri.length;k+=3){
    const a=p[tri[k]],b=p[tri[k+1]],c=p[tri[k+2]];
    cdf.push(total+=Math.hypot(...cross(sub(b,a),sub(c,a))))
  }
  const rng=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  const cloud=new Float32Array(count*8);
  for(let i=0,j=0;i<count;i++){
    const area=(i+rng())*total/count;while(cdf[j]<=area)j++;
    const a=tri[3*j]*6,b=tri[3*j+1]*6,c=tri[3*j+2]*6;
    const f=Math.sqrt(rng()),x=1-f,y=f*rng(),z=f-y;
    for(let k=0;k<6;k++)cloud[i*8+k]=vertices[a+k]*x+vertices[b+k]*y+vertices[c+k]*z;
    cloud[i*8+6]=rng();cloud[i*8+7]=rng()
  }
  return {vertices,tri,cloud,paint}
}
