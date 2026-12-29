'use strict';
const $=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s));
const buttons=all('.looks button'),shapes=all('.shapes button'),sliders=all('input');
const poster=$('#poster'),canvas=$('canvas'),pause=$('#play'),compare=$('#compare');
const channel=$('#channel');
let mode=3,model=0,processing=false;
function choose(arr,index){arr.forEach((el,i)=>el.setAttribute('aria-pressed',i===index))}
function still(i){
  poster.style.backgroundPosition=(25*i)+'% center';
  poster.setAttribute('aria-label',buttons[i].textContent+' knot rendered in Unity');
  choose(buttons,i);
}
function fallback(){
  processing=false;
  canvas.hidden=true;poster.hidden=false;
  $('.notice').hidden=false;
  for(const el of all('.tune,.tools,.gesture'))el.hidden=true;
  buttons.forEach((b,i)=>b.onclick=()=>still(i));still(mode)
}
fallback();


function start(){
  const gl=canvas.getContext('webgl2',{antialias:false,alpha:false,powerPreference:'low-power'});
  if(!gl)return;
  const draw=renderer(gl);
  const params={};
  const motion=matchMedia('(prefers-reduced-motion:reduce)');
  let playing=!motion.matches,active=true,t=1.62,last=0,queued=0,dirty=true,yaw=.32,pitch=.05,drag=null,before=false;
  function schedule(){
    if(!queued&&processing&&!document.hidden&&(active||dirty))queued=requestAnimationFrame(frame)
  }
  function change(){
    if(!processing)return;
    dirty=true;
    schedule()
  }
  function frame(ms){
    queued=0;
    if(!processing||document.hidden||(!active&&!dirty))return;
    const moving=playing&&!before&&params.Speed&&params.Signal&&(params.Voltage||params.Intensity);
    if(dirty||(moving&&ms-last>=31)){
      if(moving)t+=Math.max(0,Math.min(.07,(ms-last)/1000));
      try{
        draw(model,before?0:mode,before?{...presets[0],Signal:0}:params,
             yaw,pitch,t,before?0:channel.selectedIndex)
      }
      catch(err){console.warn(err);fallback();return}
      dirty=false;last=ms
    }
    if(moving&&active)schedule()
  }
  // An embedded viewport can clip the canvas while its controls remain visible.
  // Render the requested state immediately, even when animation is suspended.
  function respond(){
    if(!processing||!dirty)return;
    if(queued)cancelAnimationFrame(queued);
    frame(performance.now())
  }
  function resize(){
    const scale=Math.min(devicePixelRatio||1,1.8,870/canvas.clientHeight);
    canvas.width=Math.max(1,Math.round(canvas.clientWidth*scale));
    canvas.height=Math.max(1,Math.round(canvas.clientHeight*scale));change()
  }
  function showTime(){
    pause.textContent=playing?'Pause':'Play';
    pause.classList.toggle('stopped',!playing);change()
  }
  function clean(v){
    before=v;compare.setAttribute('aria-pressed',v);
    compare.textContent=v?'Return to effect':'View clean mesh';
    change()
  }
  function update(){
    sliders.forEach(el=>{
      const x=el.valueAsNumber;
      params[el.id]=x;
      const percent=['Intensity','Signal'].includes(el.id);
      const digits=Number(el.step)===1?0:Number(el.step)<.01?3:2;
      el.nextElementSibling.value=percent?Math.round(x*100)+'%':x.toFixed(digits);
      el.style.setProperty('--fill',100*(x-el.min)/(el.max-el.min)+'%')
    });clean(false)
  }
  function select(i){
    mode=i;choose(buttons,i);
    const p={Signal:1,...presets[i]};
    sliders.forEach(el=>el.value=p[el.id]);
    update()
  }
  function sculpt(i){
    model=i;choose(shapes,i);
    canvas.setAttribute('aria-label','3D '+shapes[i].textContent.toLowerCase()+'. Drag or use arrow keys to rotate.');
    yaw=.32;pitch=.05;change()
  }
  buttons.forEach((b,i)=>b.onclick=()=>select(i));
  shapes.forEach((b,i)=>b.onclick=()=>sculpt(i));
  sliders.forEach(el=>el.oninput=update);
  channel.onchange=()=>{clean(false);respond()};
  pause.onclick=()=>{playing=!playing;showTime()};
  compare.onclick=()=>clean(!before);
  $('#reset').onclick=()=>{channel.selectedIndex=0;sculpt(model);select(mode);t=1.62};
  function rotate(x,y){yaw=x;pitch=Math.max(-1.4,Math.min(1.4,y));change()}
  canvas.onpointerdown=e=>{
    if(!e.isPrimary)return;
    drag=[yaw,pitch,e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId)
  };
  canvas.onpointermove=e=>{
    if(drag&&e.isPrimary)rotate(drag[0]+(e.clientX-drag[2])*5/canvas.clientWidth,drag[1]+(e.clientY-drag[3])*4/canvas.clientHeight)
  };
  canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=()=>{drag=null};
  canvas.onkeydown=e=>{
    const k=e.key;
    if(!k.startsWith('Arrow'))return;
    e.preventDefault();rotate(yaw+.14*((k==='ArrowRight')-(k==='ArrowLeft')),pitch+.14*((k==='ArrowDown')-(k==='ArrowUp')))
  };
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fallback()});
  canvas.addEventListener('webglcontextrestored',()=>location.reload());
  document.addEventListener('visibilitychange',change);
  motion.addEventListener('change',e=>{if(e.matches){playing=false;showTime()}});
  processing=true;
  canvas.hidden=false;poster.hidden=true;$('.notice').hidden=true;
  for(const el of all('.tune,.tools,.gesture'))el.hidden=false;
  new ResizeObserver(resize).observe(canvas);
  const lab=$('.lab');
  lab.addEventListener('click',respond);
  lab.addEventListener('input',respond);
  lab.addEventListener('keydown',respond);
  canvas.addEventListener('pointermove',()=>{if(drag&&!active)respond()});
  new IntersectionObserver(([v])=>{active=v.isIntersecting;if(active)change()}).observe(lab);
  showTime();select(3);sculpt(0);resize()
}
try{start()}catch(err){console.warn(err);fallback()}
