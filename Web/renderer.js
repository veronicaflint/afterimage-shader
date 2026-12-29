'use strict';

// Two geometry passes, followed by a small mip-chain glow and filmic curve.
function renderer(gl){
  const pre=`#version 300 es
precision highp float;
float saturate(float x){return clamp(x,0.,1.);}
uniform vec3 baseTint,splatTintRGB,arcTintRGB;
uniform vec4 knobs,param,air;
uniform mat3 rotation;
uniform float aspect,gain,signal;
uniform int channel;
uniform vec3 offset;
vec4 project(vec3 v){
  float d=2.4-v.z;
  return vec4(v.x*3.45/aspect,v.y*3.45,d*1.04-.41,d);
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
void main(){
  P=x; vec3 pos=rotation*x-offset; N=rotation*normal;
  V=vec3(0.,0.,2.4)-pos;gl_Position=project(pos);
}`, surfaceCode+`
in vec3 N,V,P;
out vec4 color;
void main(){
  vec3 pigment,emission;
  float splats,edge,charge,coverage;
  Afterimage_float(vec3(P.xy,-P.z),N,V,baseTint,vec3(1.),splatTintRGB,arcTintRGB,1.,signal,
    knobs.x,knobs.y,param.x,param.y,param.z,knobs.z,param.w,knobs.w,1.,air.x,
    pigment,emission,splats,edge,charge,coverage);
  if(channel!=0){
    vec3 layer=channel==1?vec3(splats):channel==2?vec3(edge):channel==3?vec3(charge):
               channel==4?vec3(coverage):emission;
    color=vec4(layer*gain,1.);
    return;
  }
  if(coverage<.5)discard;
  color=vec4(AI_Studio(pigment,vec3(N.xy,-N.z),vec3(V.xy,-V.z),emission)*gain,1.);
}`);
  const particles=program(vertex+particleCode+`
layout(location=2) in vec2 randPair;
out vec4 sampleData;
void main(){
  vec2 corner=vec2(gl_VertexID&1,gl_VertexID>>1);
  sampleData=vec4(corner,randPair);
  vec3 pos=rotation*x-offset;
  V=vec3(0.,0.,2.4)-pos;N=rotation*normal;
  vec3 move=AI_AirOffset(corner,randPair,N,V,1.,knobs.y,param.x,param.y,air.y,air.z,1.,air.x);
  gl_Position=project(pos+move);
  if((randPair.x<.55 && knobs.x==0.)||(randPair.x>=.55 && knobs.w==0.))gl_Position=vec4(2.,2.,2.,1.);
}`,particleCode+`
in vec3 N,V;
in vec4 sampleData;
out vec4 color;
void main(){
  color=vec4(AI_AirLight(sampleData.xy,sampleData.zw,N,V,vec3(1.),splatTintRGB,arcTintRGB,
    signal,knobs.x,param.z,knobs.z,knobs.w,1.,air.x)*gain*air.w,0.);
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
  function mesh(i){
    const {vertices,tri,cloud}=geometry(shape(i),count);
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
      if(!particle)buffer(gl.ELEMENT_ARRAY_BUFFER,tri);
      return id
    }
    return {solid:vao(vertices,false),points:vao(cloud,true),length:tri.length}
  }
  const rgb=str=>str.slice(1).match(/../g).map(x=>Math.pow(parseInt(x,16)/255,2.2));
  const palette=presets.map(p=>[rgb(p.Color),rgb(p.SplatTint),rgb(p.ArcTint)]);
  return function draw(i,look,p,yaw,pitch,t,channel){
    const w=canvas.width,h=canvas.height;
    gl.bindFramebuffer(fb,frame);
    if(size!==w+'x'+h){
      gl.bindTexture(target,tex);
      gl.texImage2D(target,0,hdr?gl.RGBA16F:gl.RGBA8,w,h,0,gl.RGBA,hdr?gl.HALF_FLOAT:gl.UNSIGNED_BYTE,null);
      gl.framebufferTexture2D(fb,gl.COLOR_ATTACHMENT0,target,tex,0);
      gl.bindRenderbuffer(rb,depth);
      gl.renderbufferStorage(rb,gl.DEPTH_COMPONENT16,w,h);
      gl.framebufferRenderbuffer(fb,gl.DEPTH_ATTACHMENT,rb,depth);
      if(gl.checkFramebufferStatus(fb)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Frame unavailable');
      size=w+'x'+h
    }
    const m=cache[i]||(cache[i]=mesh(i));
    const A=Math.cos(yaw),B=Math.sin(yaw),C=Math.cos(pitch),D=Math.sin(pitch);
    function bind({prog,u}){
      gl.useProgram(prog);
      gl.uniformMatrix3fv(u.rotation,false,[A,D*B,-C*B, 0,C,D, B,-D*A,C*A]);
      gl.uniform3f(u.offset,0,i===0 ? -.012 : 0,0);
      gl.uniform1f(u.aspect,w/h);gl.uniform1f(u.gain,gain);
      gl.uniform3fv(u.baseTint,palette[look][0]);gl.uniform3fv(u.splatTintRGB,palette[look][1]);gl.uniform3fv(u.arcTintRGB,palette[look][2]);
      gl.uniform1i(u.channel,channel);gl.uniform1f(u.signal,p.Signal);
      gl.uniform4f(u.knobs,p.Intensity,p.Density,p.EdgeWidth,p.Voltage);
      gl.uniform4f(u.param,p.Radius,p.Stretch,p.Softness,p.Erosion);
      gl.uniform4f(u.air,t*p.Speed,p.Scatter,p.Reach,26000/count)
    }
    gl.viewport(0,0,w,h);gl.enable(gl.DEPTH_TEST);gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.CULL_FACE);gl.disable(gl.BLEND);
    bind(surface);gl.bindVertexArray(m.solid);gl.drawElements(gl.TRIANGLES,m.length,gl.UNSIGNED_SHORT,0);
    gl.disable(gl.CULL_FACE);
    if(!channel && p.Signal && (p.Intensity||p.Voltage)){
      gl.depthMask(false);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
      bind(particles);gl.bindVertexArray(m.points);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,count);
      gl.disable(gl.BLEND)
    }
    gl.disable(gl.DEPTH_TEST);gl.bindVertexArray(null);
    gl.bindFramebuffer(fb,null);gl.bindTexture(target,tex);gl.generateMipmap(target);
    gl.useProgram(finish.prog);
    gl.uniform1i(finish.u.channel,channel);
    gl.uniform1f(finish.u.gain,gain);
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
}
