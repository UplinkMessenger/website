// "Eight apps. One list." drops eight app windows into one Uplink list. It
// plays by itself while on screen, until someone picks a side or pauses it.
const root=document.querySelector('[data-one-list]');
const stage=root.querySelector('.ol-stage');
const sides=[...root.querySelectorAll('[data-show]')];
const pause=root.querySelector('.ol-pause');
const floats=[...root.querySelectorAll('.ol-float')];
const still=matchMedia('(prefers-reduced-motion:reduce)');
let timer,seen=false,paused=false,picked=false;

const shown=()=>root.dataset.state;
// After a pick the pile keeps floating, but a finished list has nothing left to pause.
const playing=()=>!paused&&!(picked&&shown()==='list');

function show(state){
  // Each window comes to rest from wherever it was floating.
  const from=state==='list'&&!still.matches?floats.map(item=>getComputedStyle(item).translate):[];
  root.dataset.state=state;
  floats.forEach((item,i)=>from[i]&&from[i]!=='none'&&item.animate?.([{translate:from[i]},{translate:'0px'}],{duration:850,easing:'cubic-bezier(.22,1,.36,1)'}));
  for(const side of sides)side.setAttribute('aria-pressed',String(side.dataset.show===state));
  sync();
}
function sync(){
  const on=playing();
  root.classList.toggle('is-floating',on&&seen&&shown()==='pile');
  pause.setAttribute('aria-pressed',String(!on));
  pause.title=on?'Pause the animation':'Play the animation';
  pause.setAttribute('aria-label',pause.title);
}
function queue(){
  clearTimeout(timer);
  if(!seen||paused||picked||still.matches)return;
  timer=setTimeout(()=>{show(shown()==='pile'?'list':'pile');queue()},shown()==='pile'?3400:6500);
}

for(const side of sides)side.addEventListener('click',()=>{
  picked=true;
  clearTimeout(timer);
  show(side.dataset.show);
  window.uplinkStats?.('site_feature_preview',{design:'orbit',feature:'one-list',side:side.dataset.show});
});
pause.addEventListener('click',()=>{
  if(playing())paused=true;
  else paused=picked=false;
  sync();
  queue();
});
still.addEventListener('change',()=>{
  if(still.matches&&!picked)show('list');
  queue();
});
new IntersectionObserver(([entry])=>{
  seen=entry.isIntersecting;
  sync();
  queue();
},{threshold:.35}).observe(stage);

// Scatter the windows before anyone sees them, then let changes animate.
if(!still.matches&&!document.querySelector('.rd-hero.scene-paused'))show('pile');
for(const control of [root.querySelector('.ol-switch'),pause])control.hidden=false;
requestAnimationFrame(()=>requestAnimationFrame(()=>root.classList.add('is-ready')));
