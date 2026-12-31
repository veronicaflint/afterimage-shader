'use strict';

// Surface, sampled lights and optional sensor returns, then a mip-chain glow.
function renderer(gl){
  const pre=`#version 300 es
precision highp float;
precision highp int;
float saturate(float x){return clamp(x,0.,1.);}
uniform vec3 baseTint,splatTintRGB,arcTintRGB;
uniform vec4 knobs,param,air;
uniform mat3 rotation;
uniform float aspect,gain,signal,pointCloud,focal,gaussianEdge;
uniform int channel,sensor,hitCount;
uniform bool city;
uniform vec4 hits[8];
uniform float brushRadius;
uniform vec3 offset;
vec4 project(vec3 v){
  float d=2.4-v.z;
  return vec4(v.x*focal/aspect,v.y*focal,d*1.04-.41,d);
}
vec3 repel(vec3 anchor){
  vec3 delta=vec3(0.);
  for(int i=0;i<hitCount;i++){
    vec3 a=anchor-hits[i].xyz;
    float dist=length(a);
    float w=1.-smoothstep(.05,1.,dist/brushRadius);
    delta+=a/max(.001,dist)*w*hits[i].w;
  }
  return brushRadius*delta/max(1.,length(delta));
}
// Each sample has a slightly different response, keeping a brush stroke
// from pushing every return into one perfectly circular ring.
vec3 springOffset(vec3 anchor,float seed){
  vec3 kick=repel(anchor);
  vec3 spin=fract(seed*vec3(21.31,72.19,3.71))-.5;
  return kick*(.66+.73*seed)+cross(spin,kick)*.55;
}
`;
  const vertex=`layout(location=0) in vec3 x;
layout(location=1) in vec3 normal;
out vec3 N,V,P;
`;
  function compile(kind,source){
    const shader=gl.createShader(kind);
    gl.shaderSource(shader,pre+source);
    gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    return shader
  }
  function program(v,f){
    const prog=gl.createProgram();
    gl.attachShader(prog,compile(gl.VERTEX_SHADER,v));
    gl.attachShader(prog,compile(gl.FRAGMENT_SHADER,f));
    gl.linkProgram(prog);
    if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
    const uniforms={};
    for(let i=0;i<gl.getProgramParameter(prog,gl.ACTIVE_UNIFORMS);i++){
      const {name}=gl.getActiveUniform(prog,i);uniforms[name]=gl.getUniformLocation(prog,name)
    }
    return {prog,u:uniforms}
  }
  const surface=program(vertex+`
layout(location=3) in vec4 paint;
out vec4 material;
void main(){
  material=paint;
  P=x; vec3 pos=rotation*x-offset; N=rotation*normal;
  V=vec3(0.,0.,2.4)-pos;gl_Position=project(pos);
}`, surfaceCode+`
in vec3 N,V,P;
in vec4 material;
uniform mat3 sun;
uniform sampler2D sunDepth;
out vec4 color;
float sunlight(){
  vec3 q=sun*P;
  float z=2.4-q.z;
  vec2 uv=.5+q.xy*1.28/z;
  float value=0.;
  for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
    float nearest=textureLod(sunDepth,uv+vec2(i,j)/768.,0.).r;
    value+=step(nearest,1./(z-.007));
  }
  return value/9.;
}
void main(){
  vec3 pigment,emission;
  float splats,edge,charge,coverage,points;
  float cloud=signal*pointCloud;
  vec3 source=city?material.rgb:baseTint;
  AfterimagePoints_float(vec3(P.xy,-P.z),N,V,source,vec3(1.),splatTintRGB,arcTintRGB,1.,signal,
    knobs.x,knobs.y*(city?1.82:1.),param.x,param.y,param.z,knobs.z,param.w,
    knobs.w*(city?.41:1.),1.,air.x,pointCloud,pigment,emission,splats,edge,charge,coverage,points);
  // The captured points replace the procedural dot layer in a sensor view.
  if(sensor!=0)coverage=min(coverage,1.-cloud*cloud*(1.-.38*splats));
  if(channel!=0){
    vec3 layer=channel==1?vec3(splats):channel==2?vec3(edge):channel==3?vec3(charge):
               channel==4?vec3(coverage):channel==5?emission:vec3(points);
    color=vec4(layer*gain,1.);
    return;
  }
  if(coverage<.5)discard;
  if(hitCount>0 && cloud>.5){
    float displacement=length(repel(P))/brushRadius;
    float threshold=.02+.32*AI_Random(floor(P*124.)).z;
    if(displacement*(cloud*2.-1.)>threshold)discard;
  }
  vec3 lit=AI_Studio(pigment,vec3(N.xy,-N.z),vec3(V.xy,-V.z),emission);
  if(city){
    vec3 normal=normalize(N)*rotation;
    float direct=max(dot(normal,vec3(.48,.79,.38)),0.)*sunlight();
    vec3 fill=vec3(.22,.29,.43)*(.83+.32*normal.y+.31*normal.z);
    vec3 light=fill+vec3(1.08,.94,.78)*direct;
    vec3 paint=mix(pigment,source,.45*knobs.x*signal);
    lit=paint*light*.86+source*material.a*.76+emission*.76;
    lit=mix(lit,pigment*light+emission,cloud);
  }
  color=vec4(lit*gain,1.);
}`);
  const particles=program(vertex+particleCode+`
layout(location=2) in vec2 randPair;
out vec4 sampleData;
out float moving;
void main(){
  vec2 corner=vec2(gl_VertexID&1,gl_VertexID>>1);
  sampleData=vec4(corner,randPair);
  vec3 pos=rotation*x-offset;
  V=vec3(0.,0.,2.4)-pos;N=rotation*normal;
  vec3 move=AI_AirOffset(corner,randPair,N,V,city?.49:1.,knobs.y,param.x,param.y,air.y,air.z,1.,air.x,pointCloud*signal);
  vec3 kick=randPair.x<.55?springOffset(x,randPair.y):vec3(0.);
  moving=smoothstep(.02,.48,length(kick)/brushRadius);
  move+=rotation*kick;
  gl_Position=project(pos+move);
  if((randPair.x<.55 && knobs.x==0. && pointCloud==0.)||(randPair.x>=.55 && knobs.w==0.))gl_Position=vec4(2.,2.,2.,1.);
}`,particleCode+`
in vec3 N,V;
in vec4 sampleData;
in float moving;
out vec4 color;
void main(){
  bool dotLayer=sampleData.z<.55;
  float amount=dotLayer && sensor!=0?1.-signal*pointCloud:1.;
  if(city)amount*=dotLayer?mix(.7,1.8,pointCloud):.29;
  if(sensor!=0&&!dotLayer)amount*=1.-.90*pointCloud;
  vec3 light=AI_AirLight(sampleData.xy,sampleData.zw,N,V,vec3(1.),splatTintRGB,arcTintRGB,
    signal,knobs.x,param.z,knobs.z,knobs.w,1.,air.x,pointCloud,knobs.y);
  if(moving>0. && sensor==0){
    vec2 uv=sampleData.xy*2.-1.;
    light+=mix(splatTintRGB,vec3(.96,.98,1.),.38)*exp2(-5.*dot(uv,uv))*moving*pointCloud*signal;
  }
  color=vec4(light*gain*air.w*amount,0.);
}`);
  // A separate set of soft ellipses extends the Gaussian envelope in space.
  // Neither the surface color blend nor the angular rim mask sets its radius.
  const halo=program(vertex+`
layout(location=2) in vec2 seed;
out vec2 ellipse;
out vec3 flux;
void main(){
  ellipse=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;
  vec3 pos=rotation*x-offset,n=normalize(rotation*normal);
  vec3 eye=normalize(vec3(0.,0.,2.4)-pos);
  float facing=dot(n,eye);
  float rim=pow(1.-abs(facing),1.5);
  float k=seed.y*.95+.05;
  float radius=gaussianEdge*(city?.17:.26);
  float spread=k*k*radius*(.94+.06*sin(air.x+24.*seed.x));
  float a=seed.x*43.;
  vec2 axis=vec2(cos(a),sin(a));
  vec2 shape=axis*ellipse.x*1.7+vec2(-axis.y,axis.x)*ellipse.y;
  float size=(city?.005:.008)+.065*radius*(.5+seed.x);
  vec3 c=pos+n*spread+vec3(shape*size,0.);
  gl_Position=project(c);
  float power=(.014+.28*rim)*(1.-.72*k)*smoothstep(0.,.18,gaussianEdge)*signal*knobs.x*(1.-pointCloud);
  if(city)power*=normal.y<-.5?0.:.64;
  flux=mix(splatTintRGB,baseTint,seed.x*seed.x*.57)*power*gain*air.w;
}`,`
in vec2 ellipse;
in vec3 flux;
out vec4 color;
void main(){color=vec4(flux*exp2(-5.7*dot(ellipse,ellipse)),0.);}
`);
  const returns=program(`
layout(location=0) in vec3 anchor;
layout(location=1) in vec3 data;
uniform float dotScale;
out vec3 tint;
void main(){
  vec3 kick=springOffset(anchor,data.z);
  vec3 displaced=rotation*(anchor+kick)-offset;
  gl_Position=project(displaced);
  float z=data.x,a=data.y;
  if(sensor==1){
    tint=mix(vec3(1.,.32,.025),vec3(.03,.93,.56),smoothstep(0.,.5,z));
    tint=mix(tint,vec3(.035,.20,1.),smoothstep(.48,1.,z));
  }else if(sensor==2){
    tint=mix(vec3(1.,.13,.055),vec3(.7,.085,.66),smoothstep(.08,.62,z));
    tint=mix(tint,vec3(.09,.23,1.),smoothstep(.35,.88,z));
  }else tint=vec3(.65,.86,1.)*(.064+pow(a,1.7)*1.4);
  if(sensor<3)tint*=(.52+.7*a)*(sensor==1?1.3:1.);
  tint*=1.+.7*smoothstep(.02,.6,length(kick)/brushRadius);
  gl_PointSize=clamp(dotScale*(sensor==1?2.15:sensor==2?2.18:3.1)*2.4/gl_Position.w,1.,11.);
  tint=(channel==6?vec3(.85):tint*pointCloud*signal)*gain;
}`,`
in vec3 tint;
out vec4 color;
void main(){
  vec2 uv=2.*gl_PointCoord-1.;
  float f=sensor==2?1.-smoothstep(.67,1.,max(abs(uv.x),abs(uv.y))):
    sensor==3?exp2(-3.7*dot(uv,uv)):1.-smoothstep(.28,1.,dot(uv,uv));
  color=vec4(tint*f,0.);
}`);
  const finish=program(`
out vec2 uv;
void main(){
  uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(uv*2.-1.,0.,1.);
}`,`
in vec2 uv;
uniform sampler2D frame;
out vec4 color;
void main(){
  vec3 c=textureLod(frame,uv,0.).rgb/gain;
  if(channel!=0){
    color=vec4(pow(clamp(c,0.,1.),vec3(.45454545)),1.);
    return;
  }
  c+=.32*max(vec3(0.),textureLod(frame,uv,2.75).rgb/gain-.20);
  c+=.35*max(vec3(0.),textureLod(frame,uv,4.3).rgb/gain-.053);
  c=clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);
  color=vec4(pow(c,vec3(.45454545)),1.);
}`);
  const hdr=gl.getExtension('EXT_color_buffer_float'),gain=hdr?1:.42;
  const frame=gl.createFramebuffer(),tex=gl.createTexture(),depth=gl.createRenderbuffer();
  const target=gl.TEXTURE_2D,fb=gl.FRAMEBUFFER,rb=gl.RENDERBUFFER;
  gl.bindTexture(target,tex);
  gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  for(const a of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(target,a,gl.CLAMP_TO_EDGE);
  let size='',cache=[];
  const count=matchMedia('(pointer:coarse)').matches?12500:22500;
  const sun=camera(-.91,.91,2.56),shadow=gl.createTexture();
  let latest,picking,scan,scanKey='',numReturns=0;
  const scanVAO=gl.createVertexArray(),scanBuffer=gl.createBuffer();
  gl.bindVertexArray(scanVAO);
  gl.bindBuffer(gl.ARRAY_BUFFER,scanBuffer);
  for(let j=0;j<2;++j){
    gl.enableVertexAttribArray(j);
    gl.vertexAttribPointer(j,3,gl.FLOAT,false,24,j*12)
  }
  function setShadow(data,n){
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(target,shadow);
    gl.texImage2D(target,0,gl.R32F,n,n,0,gl.RED,gl.FLOAT,data);
    gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
    gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    gl.activeTexture(gl.TEXTURE0)
  }
  setShadow(new Float32Array(1),1);
  function mesh(i){
    const samples=i===3?count*3:count;
    const geo=geometry(i===3?street():studioMesh(i),samples);
    const {vertices,tri,cloud,paint}=geo;
    if(paint)setShadow(depthFrame(geo,sun,768).depth,768);
    function buffer(type,arr){
      gl.bindBuffer(type,gl.createBuffer());gl.bufferData(type,arr,gl.STATIC_DRAW)
    }
    function vao(arr,particle){
      const id=gl.createVertexArray();gl.bindVertexArray(id);
      buffer(gl.ARRAY_BUFFER,arr);
      for(let j=0;j<(particle?3:2);++j){
        gl.enableVertexAttribArray(j);
        gl.vertexAttribPointer(j,j===2?2:3,gl.FLOAT,false,particle?32:24,j*12);
        if(particle)gl.vertexAttribDivisor(j,1)
      }
      if(!particle){
        buffer(gl.ELEMENT_ARRAY_BUFFER,tri);
        if(paint){
          buffer(gl.ARRAY_BUFFER,paint);gl.enableVertexAttribArray(3);
          gl.vertexAttribPointer(3,4,gl.FLOAT,false,16,0)
        }
      }
      return id
    }
    return {solid:vao(vertices,false),points:vao(cloud,true),length:tri.length,vertices,tri,samples}
  }
  const rgb=str=>str.slice(1).match(/../g).map(x=>Math.pow(parseInt(x,16)/255,2.2));
  const palette=presets.map(p=>[rgb(p.Color),rgb(p.SplatTint),rgb(p.ArcTint)]);
  function draw(i,look,p,yaw,pitch,t,channel,view,brush){
    const w=canvas.width,h=canvas.height;
    gl.bindFramebuffer(fb,frame);
    if(size!==w+'x'+h){
      gl.bindTexture(target,tex);
      gl.texImage2D(target,0,hdr?gl.RGBA16F:gl.RGBA8,w,h,0,gl.RGBA,hdr?gl.HALF_FLOAT:gl.UNSIGNED_BYTE,null);
      gl.framebufferTexture2D(fb,gl.COLOR_ATTACHMENT0,target,tex,0);
      gl.bindRenderbuffer(rb,depth);
      gl.renderbufferStorage(rb,gl.DEPTH_COMPONENT24,w,h);
      gl.framebufferRenderbuffer(fb,gl.DEPTH_ATTACHMENT,rb,depth);
      if(gl.checkFramebufferStatus(fb)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Frame unavailable');
      size=w+'x'+h
    }
    const m=cache[i]||(cache[i]=mesh(i));
    const scene=i===3;
    const cam=scene?camera(yaw,pitch,2.38*view.zoom,0,.012):studioCamera(i,yaw,pitch,view.zoom);
    const pose=[i,yaw,pitch,view.zoom].join('/');
    const sensor=view.style,cloud=p.Signal*p.PointCloud;
    const showScan=sensor!==0&&((!channel&&cloud>0)||channel===6);
    latest={m,cam,pose,aspect:w/h,showScan};
    if(showScan){
      const id=[i,view.capture].join('/');
      if(scan?.id!==id){
        scan={id,frame:depthFrame(m,cam,640)};
        scanKey=''
      }
      const key=[id,sensor,p.Density].join('/');
      if(key!==scanKey){
        const samples=sensorSamples(scan.frame,sensor,p.Density);
        scan.samples=samples;
        numReturns=samples.length/6;
        gl.bindBuffer(gl.ARRAY_BUFFER,scanBuffer);
        gl.bufferData(gl.ARRAY_BUFFER,samples,gl.DYNAMIC_DRAW);
        scanKey=key
      }
    }
    function bind({prog,u}){
      gl.useProgram(prog);
      gl.uniformMatrix3fv(u.rotation,false,cam.r);
      gl.uniform3fv(u.offset,cam.offset);
      gl.uniform1f(u.focal,cam.focal);
      gl.uniform1i(u.city,scene);gl.uniform1i(u.sensor,sensor);
      gl.uniform1f(u.gaussianEdge,p.GaussianEdge);
      gl.uniform1f(u.brushRadius,.16/view.zoom*(scene?1.32:1));
      gl.uniform1i(u.hitCount,brush.count);
      if(brush.count)gl.uniform4fv(u['hits[0]'],brush.impulses);
      gl.uniform1f(u.aspect,w/h);gl.uniform1f(u.gain,gain);
      gl.uniform3fv(u.baseTint,palette[look][0]);gl.uniform3fv(u.splatTintRGB,palette[look][1]);gl.uniform3fv(u.arcTintRGB,palette[look][2]);
      gl.uniform1i(u.channel,channel);gl.uniform1f(u.signal,p.Signal);
      gl.uniform1f(u.pointCloud,p.PointCloud);
      gl.uniform4f(u.knobs,p.Intensity,p.Density,p.EdgeWidth,p.Voltage);
      gl.uniform4f(u.param,p.Radius,p.Stretch,p.Softness,p.Erosion);
      gl.uniform4f(u.air,t*p.Speed,p.Scatter,p.Reach,26000/count)
    }
    gl.viewport(0,0,w,h);gl.enable(gl.DEPTH_TEST);gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.CULL_FACE);gl.disable(gl.BLEND);
    if(!(showScan&&(cloud>=1||channel===6))){
      bind(surface);
      gl.uniformMatrix3fv(surface.u.sun,false,sun.r);
      gl.uniform1i(surface.u.sunDepth,1);
      gl.bindVertexArray(m.solid);
      gl.drawElements(gl.TRIANGLES,m.length,m.tri.BYTES_PER_ELEMENT===2?gl.UNSIGNED_SHORT:gl.UNSIGNED_INT,0);
    }
    gl.disable(gl.CULL_FACE);
    if(showScan||(!channel && p.Signal && (p.Intensity||p.Voltage||p.PointCloud))){
      gl.depthMask(false);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
      if(!channel){
        gl.bindVertexArray(m.points);
        bind(particles);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,m.samples);
        if(p.GaussianEdge&&p.Intensity&&cloud<1){
          bind(halo);
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,m.samples)
        }
      }
      if(showScan){
        bind(returns);gl.bindVertexArray(scanVAO);
        gl.uniform1f(returns.u.dotScale,h/560*Math.sqrt(view.zoom)*Math.pow(64/p.Density,.18));
        gl.drawArrays(gl.POINTS,0,numReturns)
      }
      gl.disable(gl.BLEND)
    }
    gl.disable(gl.DEPTH_TEST);gl.bindVertexArray(null);
    gl.bindFramebuffer(fb,null);gl.bindTexture(target,tex);gl.generateMipmap(target);
    gl.useProgram(finish.prog);
    gl.uniform1i(finish.u.channel,channel);
    gl.uniform1f(finish.u.gain,gain);
    gl.drawArrays(gl.TRIANGLES,0,3);
    return showScan?numReturns:0
  }
  draw.hit=(x,y)=>{
    if(!latest)return null;
    const {m,cam,pose,aspect,showScan}=latest;
    if(showScan)return nearestReturn(scan.samples,cam,x*aspect,y);
    if(picking?.pose!==pose)picking={pose,frame:depthFrame(m,cam,384)};
    const depth=picking.frame.range(x*aspect,y);
    return depth?cam.back(x*aspect,y,depth):null
  };
  return draw
}
