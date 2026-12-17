// 2026-12-16 교실에서 3D를 끄더라도 같은 병, 이름표, 편지와 방문 순서를 함께 씀.
// 풍경은 직접 녹화한 장면이라고 분명히 밝힘. 움직임을 줄인 손님은 요청할 때만 재생함.
import { createJourney, SCENES, createShelf } from './journey.js?v=fold17e';
import { memories, visit, letterOf, markOpened, placedName } from './memory.js';
import { nametag, stitch } from './nametag.js';
const $=id=>document.getElementById(id);
const q=new URLSearchParams(location.search);
const phases=[
 ['hero','','촉감을 보관하는 가게','종일 차가운 화면만 쥔 손을 위한 가게예요.\n병을 하나 골라 이름표를 달아 보세요.','문 열고 들어가기','늦은 밤 간판에 불이 켜진 작은 가게'],
 ['front','가게 앞','불이 켜져 있어요','유리창 너머로 작은 등과 찻잔이 보여요.\n가운데 문을 열면 따뜻한 나무 향이 나요.','문 열고 들어가기','보도와 유리문 사이의 입간판과 창 안쪽의 찻주전자'],
 ['hall','가게 안','어서 오세요','누군가 남기고 간 손길을 병에 담아 두었어요.\n따뜻한 걸 만진 지 오래된 분들이 계셔서요.','카운터 가까이','둥근 나무 카운터와 불을 밝힌 선반'],
 ['near','카운터','오늘은 다섯 병에 불을 켰어요','지금 마음에 맞는 병을 골라 보세요.','병 고르러 가기','나무 상판에 박힌 황동 테두리와 가까이 보이는 선반']
];
// 2026-12-15 무거운 가게 모듈을 열지 않도록 이 다섯 병은 store.js의 KINDS에서 번호와 이름만 가져옴.
const kinds=[null,{no:'07',name:'어느 7월의 밤, 파도가 다녀간 자리'},{no:'09',name:'네가 잠든 쪽의 이불'},{no:'13',name:'아직 아무도 밟지 않은 구름'},{no:'03',name:'비가 그친 뒤의 이끼 계단'},{no:'14',name:'달의 그늘에 고인 물결'}];
const main=document.querySelector('main'), buttons=[...$('pages').querySelectorAll('button')];
// 2026-12-16 3D 카메라와 같은 기준으로 가로와 세로 사진을 고른다.
const compact=matchMedia('(max-aspect-ratio:799/1000), (aspect-ratio < 4/5)'), calm=matchMedia('(prefers-reduced-motion:reduce)');
let stage=-1,task=0, journey, current;
function setAddress(phase) {
 const u=new URL(location.href);u.search=phase;
 if (fromBasic || slow) u.searchParams.set('light',slow?'slow':'1');
 history.replaceState(null,'',u);
}
async function photo(key,alt) {
 clearPhoto(); detail.hidden=true; shelf.reset();
 const path=key==='hero'?'img/hero3d'+(compact.matches?'_tall':'')+'.webp':'img/light/'+key+'.jpg';
 const stamp=++task, src=new URL(path+'?front=1217e',document.baseURI).href, img=new Image();
 img.src=src;
 if($('photo').src!==src) {
   $('photo').classList.add('dim');
   await Promise.all([img.decode().catch(()=>{}),new Promise(resolve=>setTimeout(resolve,calm.matches?0:250))]);
   if(stamp!==task)return;
   $('photo').src=src;
 }
 $('photo').dataset.stage=key;$('photo').alt=alt;$('photo').classList.remove('dim'); placePhoto();
}

const real=document.querySelector('#bar .real');
const fromBasic=q.get('light')==='1', slow=q.get('light')==='slow';
const chooseURL='light.html?scene=choose'+(fromBasic?'&light=1':slow?'&light=slow':'');
function fullSite(url,label) {
  const dest=new URL(url,document.baseURI);
  if (slow) dest.searchParams.set('render','3d');
  real.href=dest.href;real.textContent=fromBasic?'3D 다시 시도':label;
}
fullSite('app.html','3D 체험하기');
const film=$('motion'), action=$('filmAction'), title=$('heading'), caption=$('caption');
const next=$('nextView'), aside=$('aside'), visits=$('visits');
// 2026-12-17 영상 속 손길도 그때 닿은 실제 녹음을 쓴다. 가볍게 보기는 직접 켜기 전까지 무음이다.
const speaker=$('mute');
let listen=false;
function filmVolume(on){
  listen=on;
  film.muted=!on;
  speaker.textContent=on?'소리 끄기':'소리 켜기';
  speaker.dataset.label=speaker.textContent;
  speaker.setAttribute('aria-pressed',String(!on));
}
speaker.onclick=()=>{if(stage===4)filmVolume(!listen);};
async function showFilm(stamp){
  try{
    await film.play();
  }catch(error){
    if(stamp!==task || stage!==4 || error?.name==='AbortError')return;
    // 화면을 돌려 영상이 바뀔 때 소리 있는 재생이 거절되더라도 같은 자리에서 볼 수 있게 한다.
    if(!film.muted && error?.name==='NotAllowedError'){
      filmVolume(false);
      try{await film.play();return;}catch{ /* 재생 단추를 남긴다. */ }
    }
    if(stamp===task && stage===4)action.textContent='풍경 재생';
  }
}
const known=id=>SCENES.find(s=>s.k && s.id===id);
const orientation=matchMedia('(orientation:portrait)');
const pathFor=id=>'img/light/'+id+(orientation.matches?'-tall':'');
const focus=()=>title.focus({preventScroll:true});
// 2026-12-16 띄어쓰기 없는 한글 이름도 두 줄의 길이를 함께 맞춤.
function setTitle(text) {
  title.textContent=text;
  title.classList.toggle('unspaced',/\S{12}/u.test(text));
}

function screen(kind,section,heading,lines,cta) {
  caption.className=kind;
  main.dataset.screen=kind;
  speaker.hidden=kind!=='feel';
  $('section').textContent=section;
  setTitle(heading);$('lines').textContent=lines;next.textContent=cta;
  $('origin').hidden=$('gift').hidden=kind!=='letter';visits.hidden=kind!=='returned';
  $('pages').hidden=kind!=='shop';
  action.hidden=kind!=='feel' && kind!=='letter';
  aside.hidden=!['shop','returned'].includes(kind);
  aside.removeAttribute('data-finish-visit');
}
// 2026-12-16 문을 누르면 카운터까지 이어진다. 아래 사진 목록을 누르면 그 사진에서 멈춘다.
let walking=0;
function restPhoto(){
  clearTimeout(walking);walking=0;
  main.classList.remove('walking-in');
}
function walkToHall(first=1){
  if(calm.matches){scene(3);return;}
  function advance(i){
    scene(i);
    if(i>=3){next.focus({preventScroll:true});return;}
    main.classList.add('walking-in');
    const now=task;
    walking=setTimeout(()=>{
      if(now===task && stage===i && !journey?.active)advance(i+1);
      else restPhoto();
    },i===1?976:1050);
  }
  advance(first);
}
function scene(i){
  restPhoto();
  const [key,label,heading,lines,cta,alt]=phases[i];stage=i;
  main.dataset.room=key;
  screen('shop',label,heading,lines,cta);
  aside.hidden=i===3;aside.textContent='바로 병 고르기';aside.href=chooseURL;
  fullSite('app.html','3D 체험하기');
  buttons.forEach((b,j)=>b.setAttribute('aria-current',String(i===j)));
  setAddress(i?'scene='+key:'');photo(key,alt);
}
function start(i=0,fromSeat=null) {
  restPhoto();
  if(journey?.active)return;
  task++;shelf.reset();main.inert=true;
  if(stage===6)real.href='app.html?back='+current;
  journey??=createJourney({kinds,useWebGL:false,
    offer(k) {
      if(stage!==3 || frame.dataset.stage!=='near') return null;
      return ()=>({x:focusPoints.near[k+1]*shotPixels-offsetX,
        y:focusPoints.near[7]*shotPixels-offsetY,h:31*shotPixels});
    },onExit(){
    main.inert=false;
    if(visit.opened.length) returned(visit.opened.at(-1));
    else scene(3);
    if(lastPeek && stage===6) {
      showName(lastPeek);
      if (keyboardPeek) title.querySelector('.visit-recall').focus({preventScroll:true});
      lastPeek=''; keyboardPeek=false;
      return;
    }
    if (!shelf.restore()) next.focus({preventScroll:true});
  },onPick:async(k,{video})=>{
    await video;
    const id=SCENES.find(s=>s.k===k).id;
    lastPeek='';keyboardPeek=false;
    feel(id);
    document.body.classList.remove('journey');
    await journey.reveal();journey=null;document.documentElement.classList.remove('mori-arrive');
    main.inert=false;focus();
  }});
  journey.open(i,{direct:!frame.dataset.stage || stage===6,fromSeat});
}
function streamFor(id,play,at=0) {
  const path=pathFor(id);
  const stamp=++task;
  $('photo').src=path+'.jpg';$('photo').alt=memories[id].feel;
  $('photo').dataset.stage=id;$('photo').classList.remove('dim');
  film.hidden=false;filmVolume(listen);film.poster=path+'.jpg';
  // 2026-12-17 멈춰 둔 채 돌린 화면도 같은 시점의 한 장을 읽는다. 동작 줄이기로 처음 왔을 땐 요청을 기다린다.
  film.preload=!play && at>0?'auto':'none';
  film.onloadedmetadata=()=>{
    if(stamp!==task)return;
    if(at>0)film.currentTime=Math.min(at,film.duration-.06);
  };
  film.onerror=()=>{if(stamp===task){film.hidden=true;speaker.hidden=true;action.hidden=stage===4;}};
  film.src=path+'.mp4';
  if(!play && at>0)film.load();
  if(play)showFilm(stamp);
  else action.textContent='풍경 재생';
}
function feel(id,replay=false){
  const entry=known(id),m=memories[id];
  current=id;stage=4;setAddress('scene=feel&pick='+id);
  const tag=nametag(id,kinds[entry.k].name);
  tag.classList.remove('kindled');tag.hidden=false;
  tag.querySelector('.stitch')?.remove();
  const line = stitch(id);
  tag.append(line);
  function draw() {
    if(stage!==4 || current!==id || !film.duration) return;
    line.firstChild.style.strokeDashoffset = Math.max(0,1-film.currentTime/film.duration);
  }
  line.firstChild.style.strokeDashoffset=1;
  film.ontimeupdate = draw;
  screen('feel','No. '+kinds[entry.k].no+'　'+m.short+'　·　미리 담아 둔 풍경',m.feel,m.arrive,'편지 펼치기');
  fullSite('app.html?k='+id,'직접 만지기');
  action.textContent='잠시 멈춤';
  streamFor(id,replay||!calm.matches);
}
function readLetter() {
  if(stage!==4)return;
  stage=5;film.pause();film.ontimeupdate=null;
  const entry=known(current),m=memories[current],l=letterOf(current,kinds[entry.k].name);
  document.querySelector('#nametag').hidden=true;
  screen('letter','No. '+kinds[entry.k].no+'　'+m.short,l.head,l.text,'가게에 병 돌려놓기');
  $('origin').textContent=l.origin;
  const gift=$('gift');
  gift.querySelector('b').textContent=l.gift;
  gift.querySelector('.stitch')?.remove();
  gift.prepend(stitch(current));
  action.textContent='다시 보기';focus();
}
let lastPeek='', keyboardPeek=false;
function showName(id) {
  for(const b of visits.querySelectorAll('button')) b.setAttribute('aria-pressed',String(b.dataset.id===id));
  setTitle(placedName(id));
  // 2026-12-16 카운터에서 읽은 이름 옆의 화살표가 그 병으로 이어진다.
  const take=document.createElement('button');
  take.type='button'; take.className='visit-recall';
  take.setAttribute('aria-label',memories[id].short+' 병 다시 꺼내기');
  take.onclick=e=>{
    if (stage!==6 || main.inert) return;
    const r=visits.querySelector('button[aria-pressed=true]').getBoundingClientRect();
    lastPeek=id; keyboardPeek=!e.detail;
    start(SCENES.indexOf(known(id)), {x:r.x+r.width*.5,y:r.y+r.height*.5,h:r.height});
  };
  title.append(take);
}
function returned(id) {
  if(!visit.opened.includes(id)) {scene(3);return;}
  stage=6;current=id;film.pause();film.hidden=true;
  document.querySelector('#nametag')?.remove();
  fullSite('app.html?back='+id,'3D 가게로');
  const n=visit.opened.length;
  const message=visit.revisited===id?'다시 다녀오셨네요.\n그 자리엔 아직 불이 켜져 있어요.':
    n===5?'다섯 자리에 모두 불이 켜졌어요.\n남은 한 자리는 비워 둘게요.':'다녀오셨어요?\n돌려놓은 자리에 불을 켜 두었어요.';
  screen('returned','카운터에 남긴 이름표','',message,'다른 병 고르기');
  aside.textContent='가게 나가기';aside.href='light.html';aside.setAttribute('data-finish-visit','');
  visits.replaceChildren();
  // 2026-12-16 사진에 빈 홈이 남지 않게 선반을 다시 찍고, 실제 병을 연 순서대로 여섯 자리 중 다섯 곳까지 밝힘.
  visits.setAttribute('aria-label','카운터 여섯 자리 중 '+n+'곳에 불이 켜졌어요. 병을 누르면 이름표를 읽을 수 있어요.');
  for(let index=0;index<6;index++) {
    const key=visit.opened[index];
    if(!key) {
      const slot=document.createElement('span');
      slot.className='vacant';slot.setAttribute('aria-hidden','true');visits.append(slot);
      continue;
    }
    const b=document.createElement('button'), view=document.createElement('span');
    b.type='button';b.dataset.id=key;
    b.setAttribute('aria-label',memories[key].short+' 이름표 읽기');
    view.className='little-scene';view.setAttribute('aria-hidden','true');
    view.style.backgroundImage='url("img/light/'+key+'.jpg")';
    b.append(view,memories[key].short);
    b.onclick=()=>showName(key);visits.append(b);
  }
  showName(id);
  setAddress('scene=back&pick='+id);
  photo('shelf','따뜻한 불 아래 나무 선반에 놓인 작은 병들');
}
buttons.forEach((b,i)=>b.addEventListener('click',()=>scene(i)));
real.addEventListener('click',e=>{
  const id=document.querySelector('#journey[data-mode=jar] .jbottle.on')?.dataset.id;
  if(id)fullSite('app.html?pick='+id,'3D 체험하기');
});
next.onclick=()=>{
  if(stage<2 && !document.documentElement.classList.contains('door-ready'))return;
  if(stage===6){start();return;}
  if(stage===5){markOpened(current);returned(current);focus();return;}
  if(stage===4){readLetter();return;}
  if(walking){scene(3);next.focus({preventScroll:true});return;}
  if(stage<2)walkToHall(stage+1);else if(stage===3)start();else scene(stage+1);
};
action.onclick=()=>{
  if(stage===5){feel(current,true);focus();return;}
  if(film.paused||film.ended) {
    if(film.ended){$('lines').textContent=memories[current].arrive;film.currentTime=0;}
    showFilm(task);
  }else film.pause();
};
film.onplaying=()=>{if(stage===4)action.textContent='잠시 멈춤';};
film.onpause=()=>{if(stage===4)action.textContent='계속 보기';};
film.onended=()=>{
  if(stage!==4)return;
  $('lines').textContent=memories[current].done;
  action.textContent='다시 보기';
  document.querySelector('#nametag')?.classList.add('kindled');
};
addEventListener('keydown',e=>{
  if(journey?.active||stage>3||e.altKey||e.ctrlKey||e.metaKey||e.repeat)return;
  if(e.key==='Escape'&&heldPhoto)clearPhoto();
  if(e.key==='Escape'&&walking){restPhoto();return;}
  if(e.key==='ArrowLeft'&&stage>0)scene(stage-1);
  if(e.key==='ArrowRight'&&stage<3)scene(stage+1);
});
compact.addEventListener('change',()=>{if(stage===0&&!journey?.active)photo('hero',phases[0][5]);});
orientation.addEventListener('change',()=>{
  if(stage===4||stage===5)streamFor(current,!film.paused&&stage===4,film.currentTime);
});
calm.addEventListener('change',()=>{if(calm.matches)film.pause();});
// 2026-12-16 뒤로 가기에서 지난 손님의 편지를 통째로 복원하지 않음.
addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
// 사진 모드에서도 원근에 맞춘 문과 선반을 사용할 수 있게 한다.
// 숫자는 각 사진을 찍을 때 같은 카메라로 측정한 투영 위치(px)다.
const focusPoints = {
  hero: [3200,900,1449,391,1578,689,1561,535],
  tall: [719,900,300,411,385,607,373.5,506],
  front:[1280,720,473,272,602,548,583,431],
  hall: [1280,720,546,326,1280,524,826,450],
  near: [1280,720,746,799,853,909,966,246]
};
const frame = $('photo');
const detail = document.createElement('button');
detail.id='photoAction'; detail.type='button'; detail.tabIndex=-1;
detail.setAttribute('aria-hidden','true');
detail.hidden=true; main.append(detail);
let shotPixels=1, offsetX=0, offsetY=0;
const shelf = createShelf({
  host:main,kinds,leave:next,
  inHall:() => stage===3 && !main.inert && !journey?.active && frame.dataset.stage==='near' && !frame.classList.contains('dim'),
  onChoose(k) { start(SCENES.findIndex(s=>s.k===k)); },
  onLight(k) {
    Array.from(shelf.strip.children).forEach((b,i)=>b.classList.toggle('shining',i===k-1));
  },
  project(slots) {
    for (const cell of slots) {
      cell.x = Math.round(focusPoints.near[cell.k+1]*shotPixels-offsetX);
      cell.y = Math.round(focusPoints.near[7]*shotPixels-offsetY);
    }
  }
});
function placePhoto(){
  detail.hidden=true;
  frame.style.removeProperty('object-position');
  if (stage<0 || stage>3 || frame.dataset.stage!==phases[stage][0] || main.inert) return;
  const id=frame.dataset.stage, focus=id==='hero' && frame.src.includes('hero3d_tall')?'tall':id;
  const [w,h,x0,y0,x1,y1,gx,gy]=focusPoints[focus];
  const width=main.clientWidth,height=main.clientHeight;
  const scale=shotPixels=Math.max(width/w,height/h);
  const dx=Math.max(0,w*scale-width),dy=Math.max(0,h*scale-height);
  const aim = focus==='near'?853:focus==='hall'?826:focus==='front'?538:w*.5;
  // 가로의 좌우 여백이 부족해진 만큼만 대상을 향해 사진을 옮긴다.
  const drift = Math.max(0,Math.min(1,(1.62-width/height)/.78));
  offsetX=Math.max(0,Math.min(dx,dx*.5+(aim-w*.5)*scale*drift));
  offsetY=dy*(stage>1 ? .34 : .5);
  frame.style.objectPosition=(-offsetX)+'px '+(-offsetY)+'px';
  const entrance = stage<2;
  detail.classList.toggle('door-key',entrance);
  detail.tabIndex=entrance ? 0:-1;
  detail.setAttribute('aria-hidden',String(!entrance));
  if (entrance) detail.setAttribute('aria-label','문 열고 들어가기');
  else detail.removeAttribute('aria-label');
  if (stage===3) { shelf.measure(); return; }
  const left=Math.max(0,x0*scale-offsetX),top=Math.max(0,y0*scale-offsetY);
  const right=Math.min(width,x1*scale-offsetX),bottom=Math.min(height,y1*scale-offsetY);
  if (right-left<12 || bottom-top<20) return;
  detail.style.left=left+'px'; detail.style.top=top+'px';
  detail.style.width=Math.max(44,right-left)+'px';
  detail.style.height=Math.max(44,bottom-top)+'px';
  detail.style.setProperty('--hx',(gx*scale-offsetX-left)+'px');
  detail.style.setProperty('--hy',(gy*scale-offsetY-top)+'px');
  detail.hidden=false;
}
  // 2026-12-16 안쪽으로 밀거나 왼쪽 경첩 쪽으로 끌기. 얕은 터치와 방향을 되돌린 손을 구분한다.
  function doorPush(hand,e) {
    const x=hand.x-e.clientX,y=hand.y-e.clientY;
    const distance=Math.hypot(x,y);
    hand.max=Math.max(hand.max||0,distance);
    const length=Math.min(98,Math.max(61,Math.min(innerWidth,innerHeight)*.128));
    const push=Math.max(x,y, .73*(x+y))-.62*Math.max(-x,-y,0);
    const amount=Math.max(0,Math.min(1,(push-7)/(length-7)));
    return {amount, tap:hand.max<=14, open:amount>=.63};
  }
detail.onclick=e=>{
  if (!e.detail && stage<2 && !walking && document.documentElement.classList.contains('door-ready')) next.click();
};
let heldPhoto;
detail.onpointerdown=e=>{
  if (!e.isPrimary || e.button!==0) return;
  heldPhoto={id:e.pointerId,x:e.clientX,y:e.clientY,stage};
  detail.setPointerCapture(e.pointerId);detail.classList.add('held');
};
function clearPhoto(){heldPhoto=null;detail.classList.remove('held');}
detail.onpointermove=e=>{if(heldPhoto?.id===e.pointerId)doorPush(heldPhoto,e);};
detail.onpointercancel=detail.onlostpointercapture=e=>{if(heldPhoto?.id===e.pointerId)clearPhoto();};
detail.onpointerup=e=>{
  if(heldPhoto?.id!==e.pointerId)return;
  const {tap,open}=doorPush(heldPhoto,e);
  const tapped=heldPhoto.stage===stage && (tap || (stage<2 && open));
  clearPhoto(); if(tapped) next.click();
};
addEventListener('blur',clearPhoto);
addEventListener('resize',()=>{clearPhoto();placePhoto();});

const pick=SCENES.findIndex(s=>s.k&&s.id===q.get('pick')),phase=q.get('scene');
if(pick>0&&phase==='feel')feel(SCENES[pick].id);
else if(pick>0&&phase==='back')returned(SCENES[pick].id);
else if(phase==='entry')walkToHall(2);
else if(pick>0||phase==='choose'){stage=3;start(Math.max(0,pick));}
else scene(Math.max(0,phases.findIndex(s=>s[0]===phase)));
