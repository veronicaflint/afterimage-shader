'use strict';

// A small four-corner block. Model in metres, then fit the whole scene to
// the same working volume as the studio meshes. Faces carry linear albedo.
function street(){
  const p=[],q=[],n=[],paint=[],colours=new Map();
  let state=431;
  const random=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
  const dark=0x233041, zinc=0x466074, trim=0xffd9a0, brick=0xb4573a, stone=0xa4acb2;
  const warm=0xffb349, glass=0x213548, cream=0xffe6b5, teal=0x177879;
  const tau=Math.PI*2;
  let origin=[0,0],u=1,v=0;
  function place(x,z,angle,build){
    origin=[x,z];u=Math.cos(angle);v=Math.sin(angle);
    build();origin=[0,0];u=1;v=0
  }
  function face(a,b,c,d,hex,light=0){
    if(!colours.has(hex))colours.set(hex,[16,8,0].map(shift=>Math.pow(((hex>>shift)&255)/255,2.2)));
    const color=colours.get(hex),k=p.length;
    const [i,j,l]=norm(cross(sub(b,a),sub(d,a))),normal=[u*i-v*l,j,v*i+u*l];
    for(const [x,y,z] of [a,b,c,d]){
      p.push([(origin[0]+u*x-v*z)/31,(y-5.3)/31,(origin[1]+v*x+u*z)/31]);
      n.push(normal);paint.push(...color,light)
    }
    q.push([k,k+1,k+2,k+3])
  }
  function box(x,y,z,w,h,d,color,light=0){
    const a=x-w/2,b=x+w/2,c=z-d/2,f=z+d/2,t=y+h;
    face([a,y,f],[b,y,f],[b,t,f],[a,t,f],color,light);
    face([b,y,c],[a,y,c],[a,t,c],[b,t,c],color,light);
    face([b,y,f],[b,y,c],[b,t,c],[b,t,f],color,light);
    face([a,y,c],[a,y,f],[a,t,f],[a,t,c],color,light);
    face([a,t,f],[b,t,f],[b,t,c],[a,t,c],color,light);
    face([a,y,c],[b,y,c],[b,y,f],[a,y,f],color,light)
  }
  function panel(x,y,z,w,h,material,glow=0){
    face([x-w/2,y,z],[x+w/2,y,z],[x+w/2,y+h,z],[x-w/2,y+h,z],material,glow)
  }
  function ring(x,y,z,lower,upper,h,color,sides=10,light=0){
    const point=(i,r,dy)=>[x+Math.cos(i*tau/sides)*r,y+dy,z+Math.sin(i*tau/sides)*r];
    for(let i=0;i<sides;i++){
      face(point(i,lower,0),point(i,upper,h),point(i+1,upper,h),point(i+1,lower,0),color,light);
      if(upper>0)face(point(i,upper,h),[x,y+h,z],[x,y+h,z],point(i+1,upper,h),color,light)
    }
  }
  // A raised stone plinth, intersection, curb cuts and four pedestrian crossings.
  box(0,-.9,0,36,.88,36,dark);
  box(0,-.23,0,36,.18,36,zinc);
  box(0,-.02,0,36,.02,36,0x343c50);
  for(const sx of [-1,1])for(const sz of [-1,1]){
    box(11.3*sx,0,11.3*sz,13.4,.24,13.4,stone);
    box(11.35*sx,.24,11.35*sz,13.1,.045,13.1,0x848889);
    for(let k=0;k<7;k++){
      box(sx*(5.7+1.84*k),.286,sz*5.55,.025,.01,1.45,zinc);
      box(sx*5.55,.286,sz*(5.7+1.84*k),1.45,.01,.025,zinc)
    }
  }
  for(let axis=0;axis<4;axis++)place(0,0,axis*tau/4,()=>{
    for(let i=-6;i<=6;i++)box(i*.68,0,5.38,.39,.014,1.75,cream);
    for(let j=0;j<4;j++)box(0,0,8+2.8*j,.13,.018,1.55,warm);
    box(-2.15,0,6.85,4.12,.016,.14,cream);
    box(4.32,0,12.4,.1,.016,11,cream);
    box(-4.32,0,12.4,.1,.016,11,cream);
    // Traffic signal with an illuminated lens.
    box(-5.08,.29,5.12,.23,.35,.23,dark);
    box(-5.08,.62,5.12,.11,3.94,.11,zinc);
    box(-5.08,3.3,5.12,.46,1.2,.39,dark);
    for(let k=0;k<3;k++){
      const on=k===(axis%2?0:2);
      panel(-5.08,4.15-.36*k,5.33,.25,.24,on?(k?0xff4226:0x4effcb):glass,on?2.4:0);
      box(-5.08,4.42-.36*k,5.38,.36,.035,.2,dark)
    }
  });
  function frontage(x,z,angle,width,levels,accent,awning){
    place(x,z,angle,()=>{
      const count=Math.max(2,Math.round(width/2.45)), bay=width/count;
      box(0,.37,.05,width,3.2,.16,accent);
      for(let i=0;i<count;i++){
        const at=bay*(i+.5)-width/2;
        panel(at,.57,.15,bay-.28,2.48,glass);
        panel(at,.81,.17,bay-.48,1.82,warm,.4+.62*random());
        panel(at,1.17,.18,bay-.49,1.27,0x315263,.19);
        box(at,.83,.18,.075,1.86,.07,dark);
        box(at-bay/2+.1,.3,.135,.2,3.22,.24,trim);
        for(let j=0;j<levels;j++){
          const y=4.13+j*2.86,w=bay*.54,lit=random()>.49;
          panel(at,y-.09,.026,w+.23,1.97,trim);
          panel(at,y,.043,w,1.79,lit?warm:glass,lit?.25+.58*random():0);
          panel(at,y+1.29,.061,w,.09,dark);
          panel(at,y,.062,.078,1.79,dark);
          box(at,y-.14,.1,w+.36,.13,.32,cream);
          if(j===levels-1)box(at,y+1.86,.09,w+.34,.13,.3,trim)
        }
      }
      if(awning){
        const step=width/(count*4);
        for(let i=0;i<count*4;i++){
          const a=i*step-width*.5,b=a+step,color=i%2?cream:accent;
          face([a,2.63,1.16],[b,2.63,1.16],[b,3.27,.12],[a,3.27,.12],color);
          panel((a+b)/2,2.39,1.16,step,.24,color)
        }
      }else box(0,2.88,.39,width,.21,.73,accent);
      box(0,3.52,.15,width+.22,.21,.56,trim);
    })
  }
  function building(x,z,w,d,floors,color,accent,front,side,awning){
    const roof=3.84+floors*2.86;
    box(x,.29,z,w,roof-.29,d,color);
    box(x,roof-.42,z,w+.36,.18,d+.36,trim);
    box(x,roof-.24,z,w+.09,.18,d+.09,color);
    box(x,roof,z,w+.54,.25,d+.54,trim);
    box(x,roof+.23,z,w-.34,.08,d-.34,zinc);
    if(front)frontage(x,z+front*d/2,front===1?0:Math.PI,w,floors,accent,awning);
    if(side)frontage(x+side*w/2,z,-side*Math.PI/2,d,floors,accent,awning);
    box(x+.13*w,roof+.3,z-.1*d,2.2,1.08,1.63,0x536777);
    box(x+.13*w,roof+1.38,z-.1*d,2.33,.1,1.8,stone);
    for(let j=-1;j<=1;j++)box(x+.13*w+j*.54,roof+1.5,z-.1*d,.17,.07,1.25,dark);
    return roof+.32
  }
  const top=building(-10.06,-9.86,7.26,6.9,4,brick,0x196668,1,1,true);
  building(-15.51,-9.85,3.58,6.8,2,0xcf9a6a,0xc35133,1,0,false);
  building(-11.8,-15.5,10.6,4.04,3,0x5e788a,dark,0,1,false);
  building(11.99,-13.9,10.8,6.94,3,0xb77046,teal,1,-1,false);
  building(12.12,-8.31,10.58,3.9,1,0xe5c7a0,0xbe3720,1,-1,true);
  building(-12.22,11.99,10.76,10.89,1,0x457582,0x183441,-1,1,false);
  frontage(-12.22,17.44,0,10.76,1,0x1d645d,true);
  frontage(17.42,-8.31,-Math.PI/2,3.9,1,teal,false);
  frontage(17.4,-13.9,-Math.PI/2,6.94,3,teal,false);
  frontage(-17.65,11.99,Math.PI/2,10.89,1,0x183441,false);
  frontage(-15.51,-13.25,Math.PI,3.58,2,0xc35133,false);
  frontage(-11.8,-17.52,Math.PI,10.6,3,dark,false);
  frontage(11.99,-17.37,Math.PI,10.8,3,teal,false);
  // The skyline has a water tank, a catwalk and a copper cap.
  const tx=-11.82,tz=-9;
  for(const a of [-1,1])for(const b of [-1,1])box(tx+a*.88,top,tz+b*.88,.16,1.95,.16,dark);
  ring(tx,top+1.8,tz,1.86,1.86,.16,dark,16);
  ring(tx,top+1.96,tz,1.46,1.46,3.15,0x965330,16);
  for(const dy of [2.2,3.35,4.8])ring(tx,top+dy,tz,1.505,1.505,.12,dark,16);
  ring(tx,top+5.11,tz,1.7,.025,1.07,teal,16);
  // Pocket park and a stepped fountain in the open foreground.
  box(11.98,.29,11.98,10.65,.22,10.65,0x3e6756);
  box(12,.53,12,2.16,.04,10.6,0xc4b295);
  box(12,.53,12,10.6,.04,2.16,0xc4b295);
  ring(12,.54,12,2.74,2.74,.53,0xe3c597,20);
  ring(12,1.08,12,2.41,2.41,.04,0x19b9c4,20,.2);
  ring(12,1.12,12,.65,.21,1.8,cream);
  ring(12,2.24,12,.31,1.15,.4,0xc0ab91,16);
  ring(12,2.65,12,.23,.04,1.17,0x94edff,10,.52);
  function tree(x,z,height,tint){
    ring(x,.29,z,.18,.12,height*.67,0x623a29,6);
    for(let j=0;j<3;j++){
      const a=x+(j-1)*.48,b=z+(j%2)*.66,r=height*(.24-.025*j);
      const mid=height*(j===1?.9:.69);
      ring(a,mid-r*.83,b,r*.4,r,r*.83,tint,7);
      ring(a,mid,b,r,r*.75,r*.64,tint,7);
      ring(a,mid+r*.64,b,r*.75,.04,r*.43,tint,7)
    }
  }
  tree(8.32,8.75,4.25,0xe67830);tree(15.42,8.85,5.08,0x20776a);
  tree(8.6,15.71,4.15,0x419c72);tree(15.46,15.52,3.13,0xed9034);
  tree(-15.9,5.61,4.57,0xe67a32);tree(15.92,-5.4,4.05,0x25876d);
  for(const dir of [0,1,2,3])place(0,0,dir*tau/4,()=>{
    for(const z of [8.1,15.86]){
      ring(5.05,.26,z,.16,.075,4.47,dark,6);
      box(4.59,4.65,z,1.1,.112,.108,dark);
      box(4.08,4.5,z,.46,.24,.43,zinc);
      box(4.08,4.4,z,.41,.15,.4,cream,2.05);
    }
  });
  function car(x,z,yaw,color,taxi=false){
    place(x,z,yaw,()=>{
      box(0,.24,0,1.73,.64,3.85,color);
      box(0,.87,-.09,1.59,.065,2.72,color);
      box(0,.94,-.14,1.48,.57,2.19,glass);
      box(0,1.5,-.14,1.55,.095,2.28,color);
      for(const side of [-1,1]){
        box(.76*side,.94,-.1,.08,.6,.12,color);
        for(const end of [-1,1]){
          box(.81*side,.045,end*1.13,.24,.56,.59,0x121722);
          box(.59*side,.56,end*1.94,.39,.18,.08,end>0?cream:0xff3214,1.8)
        }
      }
      if(taxi)box(0,1.6,0,.68,.23,.29,warm,1.32)
    })
  }
  car(-2.23,-9.23,0,0xffac0e,true);car(2.18,10.66,Math.PI,0xb73225);
  car(-10.68,2.08,-Math.PI/2,0x2b909b);car(14.75,-2.2,Math.PI/2,cream);
  return [p,q,n,new Float32Array(paint)]
}
