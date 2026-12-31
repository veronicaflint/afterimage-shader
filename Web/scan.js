'use strict';

// Same camera transform as the GL draws. The depth image has its origin
// at bottom left. It works in the mesh's reference units, not in metres.
function camera(yaw,pitch,focal,dx=0,dy=0){
  const a=Math.cos(yaw),b=Math.sin(yaw),c=Math.cos(pitch),d=Math.sin(pitch);
  const r=[a,d*b,-c*b, 0,c,d, b,-d*a,c*a];
  function back(x,y,depth){
    const u=x*depth/focal+dx,v=y*depth/focal+dy,z=2.4-depth;
    return [u*r[0]+v*r[1]+z*r[2],u*r[3]+v*r[4]+z*r[5],u*r[6]+v*r[7]+z*r[8]]
  }
  return {r,offset:[dx,dy,0],focal,back}
}

// Rasterize reciprocal depth to find the nearest intersection. One capture
// serves all three sensors, with no GPU readback or per-frame resampling.
function depthFrame(mesh,cam,size){
  const {vertices,tri}=mesh,{r,offset,focal}=cam,half=size*.5;
  const xy=new Float32Array(vertices.length/2), depth=new Float32Array(size*size);
  for(let i=0;i<vertices.length;i+=6){
    const x=vertices[i],y=vertices[i+1],z=vertices[i+2];
    const w=1/(2.4-r[2]*x-r[5]*y-r[8]*z);
    xy[i/2]=half-.5+half*focal*w*(r[0]*x+r[3]*y+r[6]*z-offset[0]);
    xy[i/2+1]=half-.5+half*focal*w*(r[1]*x+r[4]*y+r[7]*z-offset[1]);
    xy[i/2+2]=w
  }
  for(let i=0;i<tri.length;i+=3){
    const a=tri[i]*3,b=tri[i+1]*3,c=tri[i+2]*3;
    const x=xy[a],y=xy[a+1],dx=xy[b]-x,dy=xy[b+1]-y,ex=xy[c]-x,ey=xy[c+1]-y;
    const det=dx*ey-dy*ex;
    if(Math.abs(det)<.000001)continue;
    const x0=Math.max(0,Math.ceil(Math.min(x,xy[b],xy[c]))),x1=Math.min(size-1,Math.floor(Math.max(x,xy[b],xy[c])));
    const y0=Math.max(0,Math.ceil(Math.min(y,xy[b+1],xy[c+1]))),y1=Math.min(size-1,Math.floor(Math.max(y,xy[b+1],xy[c+1])));
    const z=xy[a+2],dz=xy[b+2]-z,ez=xy[c+2]-z;
    for(let j=y0;j<=y1;j++)for(let k=x0;k<=x1;k++){
      const u=((k-x)*ey-(j-y)*ex)/det,v=((j-y)*dx-(k-x)*dy)/det;
      if(u>=0&&v>=0&&u+v<=1){
        const site=j*size+k;
        depth[site]=Math.max(depth[site],z+dz*u+ez*v)
      }
    }
  }
  function range(x,y){
    if(Math.abs(x)>=1||Math.abs(y)>=1)return 0;
    const w=depth[Math.floor((y+1)*half)*size+Math.floor((x+1)*half)];
    return w?1/w:0
  }
  return {depth,size,cam,range}
}

// Stylized, fixed-pose samples. These are visualization choices, not sensor
// specifications. Store the 3D hit, relative depth, return and a stable seed.
function sensorSamples(frame,style,density){
  const {cam,range}=frame,out=[];
  const lidar=style===1,structured=style===2;
  const m=Math.sqrt(Math.max(8,density)/64);
  const rows=Math.round((lidar?65:structured?183:140)*m),cols=lidar?Math.round(rows*3.6):rows;
  const a=Math.atan(1/cam.focal);
  let state=342;
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const u=(i+.5)*2/cols-1,v=(j+.5)*2/rows-1;
    // Constant elevation above a rotating head produces curved scan lines.
    const x=lidar?Math.tan(u*a)*cam.focal:u;
    const y=lidar?Math.tan(v*a)*Math.hypot(cam.focal,x):v;
    const z=range(x,y);
    if(!z)continue;
    const seed=(state=Math.imul(1664525,state)+1013904223>>>0)/4294967296;
    const du=2/cols,dv=2/rows,adjacent=range(x-du,y);
    const slope=Math.hypot((z-adjacent)/du,(z-range(x,y+dv))/dv);
    let d=z;
    if(structured){
      // A displaced projector can leave a narrow unlit strip behind a rim.
      const other=range(x-du*2,y);
      if((other&&other<z-.06)||(!adjacent&&seed<.7)||seed<.027)continue;
      d=1/(Math.round(720/z)/720)+(seed-.5)*.004
    }else if(!lidar){
      d+=(seed-.5)*.009
    }
    const distance=lidar?z*Math.hypot(1,x/cam.focal,y/cam.focal):z;
    const energy=Math.min(1,(2.15/z)**2/Math.sqrt(1+slope*slope));
    out.push(...cam.back(x,y,d),distance,energy,seed)
  }
  let lo=Infinity,hi=-Infinity;
  for(let i=3;i<out.length;i+=6){lo=Math.min(lo,out[i]);hi=Math.max(hi,out[i])}
  for(let i=3;i<out.length;i+=6)out[i]=(out[i]-lo)/Math.max(.05,hi-lo);
  return new Float32Array(out)
}

// A scan holds only the surfaces visible at capture time. After orbiting,
// pick against those stored points instead of an invisible wall behind them.
function nearestReturn(points,cam,x,y){
  const {r,focal,offset}=cam;
  let best=.044*.044,index=-1;
  for(let i=0;i<points.length;i+=6){
    const a=points[i],b=points[i+1],c=points[i+2];
    const d=2.4-r[2]*a-r[5]*b-r[8]*c;
    const dx=focal*(r[0]*a+r[3]*b+r[6]*c-offset[0])/d-x;
    const dy=focal*(r[1]*a+r[4]*b+r[7]*c-offset[1])/d-y;
    const dist=dx*dx+dy*dy;
    if(dist<best){best=dist;index=i}
  }
  return index<0?null:points.slice(index,index+3)
}

// Track brush contacts in object space. Each impulse is an analytic damped
// spring. A held finger maintains a small exclusion zone. Its release rings
// down to exactly zero so that repeated strokes never accumulate drift.
function particleBrush(){
  let trail=[],held=null;
  const impulses=new Float32Array(8*4);
  function release(now){
    if(held){
      held.end=now;
      held=null
    }
  }
  function press(point,now){
    if(!point){release(now);return}
    if(held&&Math.hypot(...sub(point,held.p))<.027)return;
    release(now);
    held={p:point,start:now,end:Infinity};
    trail.unshift(held);
    if(trail.length>8)trail.pop()
  }
  function sample(now){
    trail=trail.filter(h=>now-h.end<1.55);
    impulses.fill(0);
    trail.forEach(({p,start,end},i)=>{
      const age=Math.max(0,now-start),t=Math.max(0,now-end);
      const kick=.74*Math.sin(15*age)*Math.exp(-4.7*age);
      const hold=(1-Math.exp(-28*Math.min(age,end-start)))*.83;
      const rebound=hold*Math.cos(t*9)*Math.exp(-4.3*t);
      impulses.set([...p,(kick+rebound)/(1+i*.33)],4*i)
    });
    return {impulses,count:trail.length}
  }
  return {press,release,sample,clear(){held=null;trail=[]},get active(){return !!trail.length}}
}
