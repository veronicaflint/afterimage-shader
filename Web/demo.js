'use strict';
const $=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s));
const buttons=all('.looks button'),shapes=all('.shapes button'),sliders=all('input[type=range]');
const poster=$('#poster'),canvas=$('canvas'),pause=$('#play'),compare=$('#compare');
const channel=$('#channel'),styles=all('.styles button'),study=all('.study button');
const originalIntro=$('.intro').innerHTML;
const notes=[
  'Mesh points stay attached as you orbit. Try a sensor style to take a depth scan.',
  'LiDAR · Stacked laser sweeps measure range. Near hits are amber, distant hits blue.',
  'Kinect v1 · A projected infrared pattern reveals depth. Near pixels are coral, far pixels violet.',
  'Time of flight · Light travel time gives depth. Brighter dots here represent stronger infrared returns.'
];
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
  const view={style:0,zoom:1,capture:0};
  const brush=particleBrush();
  let pushMode=false;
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
    const moving=playing&&!before&&params.Speed&&params.Signal&&
      (params.Voltage||(params.Intensity&&params.PointCloud*params.Signal<1));
    if(dirty||brush.active||(moving&&ms-last>=31)){
      if(moving)t+=Math.max(0,Math.min(.07,(ms-last)/1000));
      try{
        const points=draw(model,before?0:mode,before?{...presets[0],Signal:0,GaussianEdge:0}:params,
             yaw,pitch,t,before?0:channel.selectedIndex,view,brush.sample(ms*.001));
        if(points){
          const label=points.toLocaleString()+' returns';
          if($('#count').textContent!==label)$('#count').textContent=label;
        }
      }
      catch(err){console.warn(err);fallback();return}
      dirty=false;last=ms
    }
    if((moving||brush.active)&&active)schedule()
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
    if(v)brush.clear();
    reflect();
    change()
  }
  function canPush(){
    return !before&&params.Signal*params.PointCloud>0&&(!channel.selectedIndex||(view.style&&channel.selectedIndex===6))
  }
  function reflect(){
    const push=pushMode&&canPush();
    choose(styles,view.style);
    choose(all('.motion button'),push?1:0);
    canvas.classList.toggle('brushing',!!push);
    $('#hint').textContent=push?'Drag to scatter points':canPush()?'Drag to orbit or tap to push':'Drag to orbit';
    $('#fit').textContent=Math.round(view.zoom*100)+'%';
    $('.study').hidden=model!==3;
    $('.scan').hidden=!view.style||!canPush();
    const note=params.PointCloud?notes[view.style]:'Choose a style to switch on the cloud. Touch the points to scatter them.';
    if($('#sensor-note').textContent!==note)$('#sensor-note').textContent=note;
    $('#edge-note').textContent=!params.Intensity||params.PointCloud===1?
      'Try Splats to see Gaussian edge. Edge width controls the band of light on the surface.':
      'Gaussian edge spreads splats out into the air. Edge width broadens the glow on the surface.';
  }
  function update(){
    const off=!params.PointCloud;
    sliders.forEach(el=>{
      const x=el.valueAsNumber;
      params[el.id]=x;
      const percent=['Intensity','Signal','PointCloud','GaussianEdge'].includes(el.id);
      const digits=Number(el.step)===1?0:Number(el.step)<.01?3:2;
      el.nextElementSibling.value=percent?Math.round(x*100)+'%':x.toFixed(digits);
      if(percent)el.setAttribute('aria-valuetext',el.nextElementSibling.value);
      el.style.setProperty('--fill',100*(x-el.min)/(el.max-el.min)+'%')
    });
    if(off&&params.PointCloud){pushMode=true;view.capture++}
    if(!params.PointCloud||!params.Signal)brush.clear();
    choose(study,-1);
    clean(false)
  }
  function select(i){
    mode=i;choose(buttons,i);
    brush.clear();view.style=0;
    const p={Signal:1,GaussianEdge:0,...presets[i]};
    Object.assign(params,p);
    sliders.forEach(el=>el.value=p[el.id]);
    update()
  }
  function home(){
    yaw=model===3?-.61:.32;pitch=model===3?.47:.05;
    view.zoom=1;brush.clear();reflect();change()
  }
  function sculpt(i){
    model=i;choose(shapes,i);view.capture++;
    $('.intro').innerHTML=i===3?'Watch the water tower as you switch between Baseline, Gaussian and Rim. Then scan the street and push the points.':originalIntro;
    canvas.setAttribute('aria-label','3D '+shapes[i].textContent.toLowerCase()+'. Arrow keys orbit, plus and minus zoom, Enter pushes a point cloud.');
    home()
  }
  // Start each comparison at the same phase and keep the current camera.
  function compareEdges(index){
    const settings={Intensity:.72,PointCloud:0,GaussianEdge:index===1?.93:0,
      EdgeWidth:index===2?2.35:.28,Voltage:1.5,Signal:1};
    for(const key in settings)$('#'+key).value=settings[key];
    view.style=0;channel.selectedIndex=0;t=1.62;
    update();choose(study,index);
  }
  study.forEach((b,i)=>b.onclick=()=>compareEdges(i));
  function enableCloud(){
    if(!params.PointCloud)$('#PointCloud').value=1;
    if(!params.Signal)$('#Signal').value=1;
    channel.selectedIndex=0;pushMode=true;update()
  }
  styles.forEach((b,i)=>b.onclick=()=>{
    if(!view.style)view.capture++;
    view.style=i;brush.clear();enableCloud()
  });
  $('#rescan').onclick=()=>{view.capture++;brush.clear();change()};
  $('#push').onclick=enableCloud;
  $('#orbit').onclick=()=>{pushMode=false;reflect()};
  const zoom=factor=>{view.zoom=Math.max(.65,Math.min(3,view.zoom*factor));reflect();change()};
  $('#fit').onclick=home;
  $('#out').onclick=()=>zoom(1/1.2);
  $('#in').onclick=()=>zoom(1.2);
  buttons.forEach((b,i)=>b.onclick=()=>select(i));
  shapes.forEach((b,i)=>b.onclick=()=>sculpt(i));
  sliders.forEach(el=>el.oninput=update);
  channel.onchange=()=>{brush.clear();clean(false);respond()};
  pause.onclick=()=>{playing=!playing;showTime()};
  compare.onclick=()=>clean(!before);
  $('#reset').onclick=()=>{channel.selectedIndex=0;sculpt(model);select(mode);t=1.62};
  function rotate(x,y){yaw=x;pitch=Math.max(model===3?.045:-1.4,Math.min(1.48,y));change()}
  function touch(e){
    const rect=canvas.getBoundingClientRect();
    const x=2*(e.clientX-rect.left)/rect.width-1,y=1-2*(e.clientY-rect.top)/rect.height;
    brush.press(draw.hit(x,y),performance.now()*.001);change()
  }
  canvas.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return;
    const push=pushMode&&canPush()&&!e.shiftKey;
    drag={yaw,pitch,x:e.clientX,y:e.clientY,push,moved:false};
    canvas.setPointerCapture(e.pointerId);
    if(push)touch(e)
  };
  canvas.onpointermove=e=>{
    if(!drag||!e.isPrimary)return;
    if(drag.push){touch(e);return}
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(Math.hypot(dx,dy)>3)drag.moved=true;
    if(drag.moved)rotate(drag.yaw+dx*5/canvas.clientWidth,drag.pitch+dy*4/canvas.clientHeight)
  };
  canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=e=>{
    if(!drag||!e.isPrimary)return;
    if(e.type==='pointerup'&&!drag.moved&&!drag.push&&canPush())touch(e);
    drag=null;brush.release(performance.now()*.001);change()
  };
  canvas.onkeydown=e=>{
    const k=e.key;
    if(k==='Enter'){
      e.preventDefault();enableCloud();
      const now=performance.now()*.001;
      for(const [x,y] of [[0,0],[.32,0],[0,.32],[-.3,.2],[.23,-.23]]){
        const p=draw.hit(x,y);
        if(p){brush.press(p,now);brush.release(now+.08);break}
      }
      change();return
    }
    if(['+','=','-'].includes(k)){e.preventDefault();zoom(k==='-'?1/1.2:1.2);return}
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
  showTime();select(3);sculpt(document.body.dataset.scene==='street'?3:0);
  if(model===3)compareEdges(1);
  resize()
}
try{start()}catch(err){console.warn(err);fallback()}
