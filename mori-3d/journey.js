// 2026-12-04 공간 여정: 가게 홀 → 문 안쪽 공간 → 병 하나 → 고른 병의 촉감 공간(touch/)
// 2026-12-14 12/7 교수 피드백("뭐 눌러야 돼?", "단계를 잘게 나눠 병을 갖고 놀게", "화면이 계속 바뀌어야 끝까지 본다")으로 한 화면에 할 일을 하나씩만 두고 다시 짬:
//   mood 마음을 고름 → rack 선반에서 직접 집음 → jar 병 → tag 이름표 → cork 코르크 → enter 들어가는 길
// 병 화면에서 아래로 스크롤·↓·위로 쓸기 = 다음 병, 위로 스크롤·↑ = 이전 병.
// 화면: 반복 영상 둘(겹쳐 바꾸기용)과 문 영상 하나를 three.js 셰이더 한 장에서 섞어 그림. 질문에서, 그리고 영상이 준비되기 전에는 그 영상의 첫 장면 그림(art_*.webp)이 덮음.
// 손(마우스·손가락)이 닿은 자리는 표면이 살짝 눌린 듯 휘어짐: 영상을 '보는' 데서 '만져 보고 싶은' 쪽으로.
// 영상 목록과 만든 방법은 img/journey/README.md
import * as THREE from 'three';
import { createCounterArt } from './counter-art.js?v=fold17e';
import { glassView, glassUniforms, createLens } from './inside.js';
import { memories, visit, keep, setTag, tagOf } from './memory.js';
import { nametag, flyFrom } from './nametag.js';

const D = 'img/journey/';
const NAME = { 1: 'wave', 2: 'blanket', 3: 'cloud', 4: 'moss', 5: 'pool' };
const ORDER = [4, 1, 2, 3, 5];   // 번호 순: 03 이끼, 07 파도, 09 이불, 13 구름, 14 달그늘

// dive: 병을 연 뒤 촉감 공간으로 들어가는 영상 [가로, 세로]. 끝 장면 = 촉감 공간의 첫 화면(세로 화면은 구도가 달라 따로 찍음).
//   2026-12-14 생성 영상 대신 촉감 장면을 그대로 찍어 끝 장면이 어긋나지 않음(tools/dive_film.mjs). 영상을 못 받으면 병에서 번진 빛이 대신 덮음(enter)
// 0 = 질문이 뜨는 문 안쪽 공간, 1~5 = 병(loop = 배경 반복 영상, art = 그 첫 장면 그림, jar = 병 그림)
export const SCENES = [
  { id: 'gate' },
  ...ORDER.map((k) => ({ id: NAME[k], k, loop: D + `art_${NAME[k]}.mp4`, art: D + `art_${NAME[k]}.webp`, jar: D + `jar_${NAME[k]}.webp`, dive: [D + `dive_${NAME[k]}_in.mp4`, D + `dive_${NAME[k]}_in_p.mp4`] })),
];

const VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
// 눌림: 손 자리 둘레를 안쪽에서 끌어와 그려 표면이 부드럽게 눌린 렌즈처럼 보이고, 가장자리에 아주 옅은 호박빛
const FS = `precision highp float;
varying vec2 vUv;
uniform sampler2D tA,tB,tC;
uniform vec3 uFitA,uFitB;
uniform float uMix,uClip,uPress,uAspect,uTime,uOA,uOB;
uniform vec2 uP;
uniform vec4 uFoot;
// 2026-12-07 사용자: "처음 들어갔을 때 이미지 화질이 깨져 보임". 전환 영상은 1280x720이라 큰 화면에서 늘어나 흐리고, 어두운 면은 압축 띠가 보였음.
// uSA·uSB·uSC = 영상마다 (한 화소 가로, 세로, 선명하게 할 양). 화면이 영상보다 클 때만 그만큼 윤곽을 살리고(tap), 끝에 화면 화소 크기의 고운 입자를 얹어 띠·뭉개짐을 가림
uniform vec3 uSA,uSB,uSC;
${glassView}
vec3 tap(sampler2D t,vec2 uv,vec3 s){
  vec3 c=texture2D(t,uv).rgb;
  if(s.z<=0.)return c;
  vec3 b=(texture2D(t,uv+vec2(s.x,0.)).rgb+texture2D(t,uv-vec2(s.x,0.)).rgb+texture2D(t,uv+vec2(0.,s.y)).rgb+texture2D(t,uv-vec2(0.,s.y)).rgb)*.25;
  return c+clamp(c-b,-.07,.07)*s.z;
}
vec2 cover(vec2 uv){vec2 c=uv-.5;float s=uAspect/(16./9.);if(s>1.)c.y/=s;else c.x*=s;return c+.5;}
// 병굽을 받치는 천의 마루에 맞춘 자르기. 문이 열리거나 촉감 속으로 들어갈 때는 원래 영상 구도.
vec2 cloth(vec2 uv,vec3 fit,vec2 normalUV){
  if(fit.y<=0.)return normalUV;
  return (uv-vec2(.5,0.))*fit.xy+vec2(.5,fit.z);
}
// 2026-12-05 병 사이 배경을 스크롤 방향으로 밀며 바꿈(o = 영상 높이 비율). 밀린 만큼 살짝 당겨 가장자리가 비지 않게
vec2 push(vec2 c,float o){return (c-.5)/(1.+2.2*abs(o))+.5+vec2(0.,o);}
void main(){
  vec2 d=vUv-uP;d.x*=uAspect;
  float r2=dot(d,d);
  float k=uPress*exp(-r2/.02);
  vec2 uv=uP+(vUv-uP)*(1.-.16*k);
  uv+=vec2(sin(uTime*.7+vUv.y*5.),cos(uTime*.6+vUv.x*4.))*.0012*uPress;
  vec2 c=cover(uv);
  vec3 col=mix(tap(tA,push(cloth(uv,uFitA,c),uOA),uSA),tap(tB,push(cloth(uv,uFitB,c),uOB),uSB),uMix);
  col=mix(col,tap(tC,c,uSC),uClip);
  float rim=exp(-pow(sqrt(r2)-.11,2.)/.0012)*uPress;
  col+=vec3(.89,.68,.41)*rim*.05;
  // 받침의 실제 색과 짜임을 남긴다. 굽에 모인 빛은 바닥에 닿은 가느다란 초승달 두 줄로 갈라진다.
  if (uFoot.w > .001 && uFoot.z > .0) {
    vec2 f = (vUv-uFoot.xy)*vec2(uAspect,-1.) / uFoot.z;
    float x = f.x-(uP.x-.5)*.042;
    float ax = abs(x);
    float y = f.y-.009+.175*x*x-.008*x;
    float clothL = clamp(dot(col,vec3(.34,.50,.16)),0.,1.);
    float gate = 1.-smoothstep(.36,.55,ax);
    float edge = exp(-abs(y)*81.)*(.34+.66*smoothstep(.04,.31,ax));
    float glint = exp(-abs(y-.018-.021*sin(7.*x))*92.)*(1.-smoothstep(.10,.36,abs(x-.19)));
    float pool = exp(-dot(f*vec2(2.45,12.5),f*vec2(2.45,12.5)));
    float light = .48*edge*gate+.40*glint+.26*pool;
    col += (col * vec3(.94,.73,.39) + vec3(.17,.078,.016) * smoothstep(.0,.32,clothL+.04))
      * light*uFoot.w;
  }
  vec2 v=vUv-.5;col*=1.-dot(v,v)*.55;
  vec2 g=gl_FragCoord.xy+floor(uTime*24.)*vec2(37.,17.);
  col+=(fract(sin(dot(g,vec2(12.9898,78.233)))*43758.5453)-.5)*.022;   // 가게 3D의 필름 입자(0.022)와 같은 세기: 3D에서 영상으로 넘어갈 때 질감이 이어짐
  if (uGlass.w>0.) col=throughNeck(col);
  gl_FragColor=vec4(col,1.);
}`;

// 스크롤·쓸기 한 번 = 한 걸음. 트랙패드는 손을 뗀 뒤에도 관성으로 계속 들어오므로, 걸음 뒤에는 잠시 조용해질 때까지 무시
// isBusy(e): 장면이 바뀌는 중이면 들어온 스크롤은 버리되 '조용해질 때까지' 시계를 계속 미룸(전환이 끝나자마자 관성 스크롤로 한 칸 더 가지 않게)
// 2026-12-14 쓸기는 관성이 없으므로 조용해질 때까지 기다리지 않음(빠르게 두 번 쓸면 두 번째가 사라졌음). 꺼져 있을 때 시작한 쓸기 자리(sy)가 남아 다음에 잘못 쓰이던 것도 비움
// 2026-12-16 조명이 켜진 다섯 칸은 곧바로 집을 수 있다.
// 단추는 선반의 실제 위치를 따른다. 각 칸 안에서 병을 당겨도 옆 칸의 판정은 움직이지 않는다.
export function createShelf({host,kinds,project,inHall,onLight,onChoose,leave,resetView}) {
  const strip = document.createElement('div');
  strip.className = 'rack-choices';
  strip.setAttribute('role','group'); strip.setAttribute('aria-label','진열된 병');
  host.append(strip);
  const slots = [];
  for (let k = 1; k <= 5; k++) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'rack-jar';
    button.dataset.id = NAME[k];
    button.setAttribute('aria-label',kinds[k].name);
    button.setAttribute('aria-controls','journey');
    strip.append(button);
    slots.push({ k, button, x: 0, y: 0 });
  }
  let hold = null, over = 0, key = 0, returnTo = 0, arranged = false;
  const light = () => onLight(hold ? hold.k : over || key);
  function measure() {
    if (!inHall()) { arranged = false; return; }
    project(slots);
    // 낮은 가로 화면에서도 각 병의 터치 폭이 최소 25px은 되게 한다.
    const mid = slots[2].x;
    for(let i=1;i<=2;i++) {
      slots[2-i].x = Math.min(slots[2-i].x,mid-i*25);
      slots[2+i].x = Math.max(slots[2+i].x,mid+i*25);
    }
    for (let i=0; i<slots.length; i++) {
      const {button:b,x,y} = slots[i];
      const dx = (slots[i+1]?.x - x) || (x - slots[i-1].x);
      const left = Math.max(2,Math.round((x + (slots[i-1]?.x ?? x-dx))/2));
      const right = Math.min(innerWidth-2,Math.round((x + (slots[i+1]?.x ?? x+dx))/2));
      const h = Math.max(44, Math.min(88,Math.round(dx*.85)));
      const w = Math.min(92,right-left);
      const a = Math.min(right-w,Math.max(left,x-Math.round(w/2))), top = y - Math.floor(h/2);
      const slot = slots[i], prev = slot.rect;
      if (prev && prev[0]===a && prev[1]===top && prev[2]===w && prev[3]===h) continue;
      slot.rect = [a,top,w,h];
      b.hidden = w < 12 || top < 0 || top+h > innerHeight;
      if (b.hidden) continue;
      b.style.transform = 'translate3d('+a+'px,'+top+'px,0)';
      b.style.width = w+'px'; b.style.height = h+'px';
    }
    if (!arranged) strip.classList.add('ready');
    arranged = true;
  }
  function find(e) {
    const {clientX:x,clientY:y} = e;
    return slots.find(({button,rect}) => {
      if (!rect || button.hidden) return false;
      const [l,t,w,h] = rect;
      return x>=l && x<l+w && y>=t-4 && y<t+h+4;
    })?.k || 0;
  }
  function pick(k, keyboard) {
    if (!k || !inHall()) return;
    returnTo = keyboard ? k : 0;
    over = key = 0; hold = null;
    onChoose(k);
  }
  function reset() {
    hold = null; over = key = 0;
    onLight(0);
  }
  for (const { k, button:b } of slots) {
    b.addEventListener('pointerenter',e=>{
      if (inHall() && !hold && e.pointerType !== 'touch') { over=k; light(); }
    });
    b.addEventListener('pointerleave',()=>{ if (!hold && over===k) { over=0; light(); } });
    b.addEventListener('focus',()=>{ if (inHall() && b.matches(':focus-visible')) { key=k; over=0; light(); } });
    b.addEventListener('blur',()=>{ if(key===k) { key=0; light(); } });
    b.addEventListener('pointerdown',e=>{
      if (hold || !inHall() || !e.isPrimary || e.button!==0) return;
      hold = { id:e.pointerId, k, x:e.clientX, y:e.clientY, start:k };
      b.setPointerCapture(e.pointerId);
      over=key=0; light();
    });
    b.addEventListener('pointermove',e=>{
      if (!hold || e.pointerId !== hold.id) return;
      const next = Math.hypot(e.clientX-hold.x,e.clientY-hold.y)<7 ? hold.start : find(e);
      if (next !== hold.k) { hold.k=next; light(); }
    });
    b.addEventListener('pointerup',e=>{
      if (!hold || e.pointerId !== hold.id) return;
      const tapped = Math.hypot(e.clientX-hold.x,e.clientY-hold.y)<7;
      const target = tapped ? hold.start : find(e);
      reset();
      if (target) pick(target,false);
    });
    const cancel = e=>{ if(hold?.id === e.pointerId) reset(); };
    b.addEventListener('pointercancel',cancel);
    b.addEventListener('lostpointercapture',cancel);
    b.addEventListener('click',e=>{ if(!e.detail) pick(k,true); });
    b.addEventListener('keydown',e=>{
      if (!['ArrowRight','ArrowLeft','ArrowUp','ArrowDown','Home','End','Escape'].includes(e.key)) return;
      e.preventDefault(); e.stopPropagation();
      if (e.key==='Escape') { reset(); leave.focus({preventScroll:true}); return; }
      const n = e.key==='Home' ? 0 : e.key==='End' ? 4 : (k+4+(['ArrowRight','ArrowDown'].includes(e.key) ? 1 : -1))%5;
      slots[n].button.focus({preventScroll:true});
    });
  }
  // 진열장을 가로지르는 손은 홀 전체의 세로 쓸기와 분리한다.
  for (const type of ['touchstart','touchend']) strip.addEventListener(type,e=>e.stopPropagation(),{passive:true});
  addEventListener('blur',reset);
  addEventListener('resize',reset);
  return {
    measure, reset, strip,
    restore() {
      if (!returnTo || !inHall()) return false;
      const slot=slots[returnTo-1];returnTo=0;measure();
      if (slot.button.hidden) return false;
      slot.button.focus({preventScroll:true}); return document.activeElement === slot.button;
    },
    settle() { reset(); resetView?.(); }
  };
}

export function gesture(onStep, enabled = () => true, isBusy = () => false, signal) {
  let acc = 0, quietAt = 0, sy = null, sx = 0;
  const watch = (event,run) => window.addEventListener(event,run,{passive:true,signal});
  // 2026-12-16 회전하기 전 화면에서 민 거리를 새 화면에서 문 열기나 병 바꾸기로 처리하지 않는다.
  const stop=()=>{sy=null;sx=0;acc=0;};
  for(const event of ['resize','touchcancel','blur','pagehide']) watch(event,stop);
  watch('keydown',e=>{if(e.key==='Escape')stop();});
  const step = (dir) => { acc = 0; quietAt = performance.now() + 700; onStep(dir); };
  watch('wheel', (e) => {
    if (!enabled()) return;
    const now = performance.now();
    if (isBusy(e) || now < quietAt) { acc = 0; quietAt = Math.max(quietAt, now + 220); return; }
    acc += e.deltaY;
    if (Math.abs(acc) > 60) step(Math.sign(acc));
  });
  watch('touchstart', (e) => { sy = enabled() && e.touches.length===1 ? e.touches[0].clientY : null; sx=e.touches[0]?.clientX || 0; });
  watch('touchend', (e) => {
    const y0 = sy; sy = null;
    if (y0 === null || !enabled()) return;
    const dy = y0 - e.changedTouches[0].clientY;
    if (Math.abs(dy) > 48 && Math.abs(dy) > Math.abs(sx-e.changedTouches[0].clientX) && !isBusy(e)) step(Math.sign(dy));
  });
}

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

// 2026-12-16 offer는 선반에서 방금 누른 병의 화면 좌표를 반환하는 함수를 준비한다.
export function createJourney({ kinds, onPick, onExit, onCover, offer, primeBottle, table, useWebGL = true }) {
  // 병을 열고 촉감으로 넘어가면 이전 화면의 손, 화면 회전, 키보드 추적을 모두 끊는다.
  const events = new AbortController();
  const watchWindow = (type, fn, options) => window.addEventListener(type, fn, { ...options, signal: events.signal });
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = document.createElement('div');
  root.id = 'journey'; root.setAttribute('aria-label', 'mori 안쪽 공간');
  // jhit = 병에서 손이 닿는 자리(질문에서는 누르기, 병 화면에서는 데우기, 코르크 화면에서는 당기기)
  root.innerHTML = '<canvas></canvas>' + '<video class="jsrc" muted playsinline preload="auto"></video>'.repeat(3) + '<div class="jbg"></div>'
    + '<div class="jjar"><div class="jfl"></div><div class="jhit" role="button" aria-label="병 데우기"></div></div><div class="jglow"><i></i></div>'
    + '<div class="jc" aria-live="polite"><small></small><h2></h2><div class="jt"></div><div class="jacts"></div></div>'
    + '<p class="jtip">병에 손을 대 보세요. 온기가 올라와요.</p><p class="jpoem" aria-live="polite"></p>'
    + '<ol class="jr" aria-label="병 목록"></ol><p class="jarrive" role="status"></p>';
  document.querySelector('main').before(root);
  const $ = (sel) => root.querySelector(sel);
  const canvas = $('canvas'), [vA, vB, vC] = root.querySelectorAll('video');
  const bg = $('.jbg'), holder = $('.jjar'), fl = $('.jfl'), hit = $('.jhit'), glow = $('.jglow'), jc = $('.jc'), poem = $('.jpoem'), rail = $('.jr'), line = $('.jarrive');

  // 병 입구의 축은 원본의 가로 46%. 손이 닿는 영역은 그대로 둔다.
  hit.innerHTML = '<svg class="jcue" viewBox="0 0 40 52" fill="none" aria-hidden="true"><path d="M10 17L20 7L30 17M20 8V32"/><circle cx="20" cy="41" r="3.5"/></svg>';

  // 2026-12-15 유리와 감은 끈, 안쪽 코르크, 이름표를 별도로 렌더링함.
  // 마개가 빠질 때 숨어 있던 아래쪽이 유리 테 뒤에서 자연스럽게 나옴. 글은 종이와 함께 촉감 화면으로 이어짐.
  const jars = {};
  SCENES.forEach((s) => { if (!s.k) return;
    const art = el('i'), wrap = el('div', 'jbottle'), body = el('div', 'jbody'), cap = el('div', 'jcap'), low = new Image(), top = new Image(), paper = el('b', 'jpaper');
    low.alt = top.alt = ''; low.decoding = top.decoding = 'async';
    // 2026-12-15 온기를 가리는 CSS 마스크와 원본 그림을 같은 방식으로 읽어 병마다 한 번만 받음.
    low.crossOrigin = 'anonymous';
    wrap.dataset.id = s.id; wrap.setAttribute('aria-hidden', 'true');
    cap.append(top); body.append(low); wrap.append(el('i', 'jmouth'), cap, body, el('i', 'jheat'), el('i', 'jthroat'), paper);
    bg.append(art); fl.append(wrap); jars[s.id] = { art, wrap, low, top, body, cap, paper, pic: new Image() };
    write(s, tagOf(s.id));
  });
  // 종이에 적기: 글이 없으면 병 번호. faint = 아직 고르기 전이라 옅게 비치는 글
  function write(s, text, faint = false) {
    const { paper } = jars[s.id];
    paper.textContent = text || 'No. ' + kinds[s.k].no;
    paper.classList.toggle('named', !!text); paper.classList.toggle('long', text?.length > 10); paper.classList.toggle('faint', faint);
  }
  const loadImages = () => SCENES.forEach((s) => {
    const j = jars[s.id]; if (!j || j.low.src) return;
    // 마개마다 자른 면과 옆면의 포공이 다르다. 마개 아래쪽 치수와 입구 위치는 같다.
    j.top.src = D + 'jar_cork' + (s.id === 'wave' ? '' : '_' + s.id) + '.webp';
    j.cap.style.setProperty('--stopper', 'url("' + j.top.src + '")');
    j.low.src = s.jar; j.wrap.style.setProperty('--jar', `url("${j.low.src}")`);
    primeBottle?.(s.k,s.id,j.low,j.top);
    j.pic.src = s.art; j.art.style.setProperty('--art', `url("${j.pic.src}")`);
  });

  // 2026-12-16 열었던 병을 다시 만날 수 있게 질문 줄과 아래 목록에 같은 작은 등을 붙임.
  function rememberButton(b, s, label) {
    const lit = visit.opened.includes(s.id);
    b.classList.toggle('visited', lit);
    if (lit) b.setAttribute('aria-label', label + ', 다녀온 병');
  }
  // 아래 병 목록. 바뀌는 중에 눌러도 누른 자리가 바로 켜짐
  SCENES.forEach((s, i) => { if (!s.k) return;
    const li = el('li'), b = btn('', kinds[s.k].no, () => { if (mode === 'jar') go(i); });
    b.prepend(el('em', '', memories[s.id].short)); b.setAttribute('aria-label', `No. ${kinds[s.k].no} ${kinds[s.k].name}`);
    rememberButton(b, s, b.getAttribute('aria-label'));
    b.addEventListener('click', () => mark(i));
    li.append(b); rail.append(li);
  });

  // ── 그리기: WebGL이 안 되면 영상 원본을 그대로 겹쳐 보여 줌(nogl) ──
  let gl = null;
  const U = { ...glassUniforms(), uFoot: {value:new THREE.Vector4(.5,0,0,0)}, uFitA: {value:new THREE.Vector3()}, uFitB: {value:new THREE.Vector3()}, tA: { value: null }, tB: { value: null }, tC: { value: null }, uMix: { value: 0 }, uClip: { value: 0 }, uPress: { value: 0 }, uAspect: { value: 1 }, uTime: { value: 0 }, uP: { value: new THREE.Vector2(0.5, 0.5) }, uSA: { value: new THREE.Vector3() }, uSB: { value: new THREE.Vector3() }, uSC: { value: new THREE.Vector3() }, uOA: { value: 0 }, uOB: { value: 0 } };
  const tex = new Map();
  // 2026-12-15 사진으로 둘러볼 때는 3D 장치 없이도 같은 병과 끈, 종이표를 움직이도록 원본 영상을 겹침.
  if (useWebGL) try {
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: !!table, antialias: !!table, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: U, depthTest: false })));
    [vA, vB, vC].forEach((v) => { const t = new THREE.VideoTexture(v); t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; tex.set(v, t); });
    gl = { renderer, scene, cam };
  } catch { gl = null; }
  if (!gl) root.classList.add('nogl');
  // 2026-12-17 원본 24fps. t_gate 92장, t_moss 65장. 둘 다 마지막 움직임까지 같은 시계로 잰다.
  const openMS=92*1000/24, landscapeMS=65*1000/24;
  const art=gl && table ? createCounterArt(gl.renderer,table,reduce) : null;
  if(!art)root.classList.add('paper-gate');
  let pausedRoom=false;
  // 가게가 보이지 않는 구간에는 무거운 매장과 유리병을 두 번 그리지 않는다.
  function roomPause(value){
    if(pausedRoom===value)return;
    pausedRoom=value;onCover?.(value);
  }
  function endArt() {
    art?.end();
    holder.style.removeProperty('--arrive');
    holder.style.removeProperty('--arrival-y');
    root.style.removeProperty('--reveal-room');
    root.classList.remove('unfold','unfold-out','unfold-floor','unfold-back');
  }
  // 병 바로 아래에서 원단이 가장 높은 지점(영상 위쪽이 0). 중앙만 일치시키고 종횡비는 유지한다.
  const crest = { moss:.726, wave:.72, blanket:.77, cloud:.777, pool:.748 };
  // 굽 바로 아래 재질을 비추는 칸. 변형 행렬을 매 프레임 읽지 않고 크기가 바뀔 때만 잰다.
  let footSpan = 0;
  const foot = el('i','jfoot');
  foot.setAttribute('aria-hidden','true');
  root.append(foot);
  const probe = el('i','jmeasure');
  probe.setAttribute('aria-hidden','true');
  root.append(probe);
  const crops = new Map(), uncropped = new THREE.Vector3();
  function placeCloth(node,src) {
    const fit = crops.get(src);
    if (fit) {
      node.style.setProperty('--cloth-h', (100 / fit.y) + '%');
      node.style.setProperty('--cloth-top', (100 * (1 + (fit.z-1) / fit.y)) + '%');
    } else {
      node.style.removeProperty('--cloth-h'); node.style.removeProperty('--cloth-top');
    }
  }
  function clothSize() {
    if (!root.clientHeight || !probe.clientHeight) return;
    U.uFoot.value.y = 1 - foot.clientHeight / root.clientHeight;
    U.uFoot.value.z = footSpan = foot.clientWidth / root.clientHeight;
    const anchor = Math.min(.85, probe.clientHeight / root.clientHeight);
    const ratio = root.clientWidth * 9 / (root.clientHeight * 16);
    for (const s of SCENES) {
      if (!s.loop) continue;
      const y=crest[s.id], h=Math.max(1,ratio,anchor/y,(1-anchor)/(1-y));
      crops.set(s.loop, new THREE.Vector3(ratio/h,1/h,Math.max(0,1-y-(1-anchor)/h)));
      placeCloth(jars[s.id].art,s.loop);
    }
    for (const v of [vA,vB]) placeCloth(v,v.dataset.src);
  }
  const clothObserver = new ResizeObserver(clothSize);
  clothObserver.observe(foot); clothObserver.observe(probe); clothObserver.observe(root);
  clothSize();
  const size = () => { U.uAspect.value = innerWidth / innerHeight; gl?.renderer.setSize(innerWidth, innerHeight, false); };
  watchWindow('resize', size); size();
  // 손: 움직이면 살짝, 누르고 있으면 깊게 눌림. 병 기울기(--px, --py)도 같은 손 자리를 따라감
  const P = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, v: 0, down: false };
  const move = (x, y) => { const nx = x / innerWidth, ny = 1 - y / innerHeight; P.v = Math.min(1, P.v + Math.hypot(nx - P.tx, ny - P.ty) * 6); P.tx = nx; P.ty = ny; };
  root.addEventListener('pointermove', (e) => move(e.clientX, e.clientY));
  // 이름을 적다가 빈 곳을 누르면 휴대폰 자판이 닫히게(iOS는 저절로 닫지 않음)
  root.addEventListener('pointerdown', (e) => { if (e.target.closest('button,label')) return; if (mode === 'tag') document.activeElement?.blur(); P.down = true; move(e.clientX, e.clientY); });
  watchWindow('pointerup', () => { P.down = false; });

  // cur = 지금 장면(0 질문, 1~5 병), mode = 지금 글과 단추가 있는 화면, shown = 배경을 덮고 있는 그림(0이면 영상이 보이는 중)
  let front = vA, back = vB, raf = 0, last = 0, active = false, busy = false, queued = null, cur = -1, mode = '', tok = 0, bgTok = 0, shown = 0, sliding = null;
  // 2026-12-07 영상이 화면에서 몇 배로 늘어나는지에 맞춰 선명하게 할 양을 정함: 1배(1080p 영상을 1080 화면에)면 0, 1.5배(720p 영상)면 약 0.9, 그 이상은 1.4까지
  const sharp = (u, v) => { const w = v.videoWidth, h = v.videoHeight; if (!w) return u.set(0, 0, 0); const k = Math.max(canvas.width / w, canvas.height / h); u.set(1 / w, 1 / h, Math.max(0, Math.min(1.4, (k - 1) * 1.8))); };
  function frame(t) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min((t - last) / 1000 || 0, 0.1); last = t;
    P.x += (P.tx - P.x) * Math.min(1, dt * 7); P.y += (P.ty - P.y) * Math.min(1, dt * 7);
    P.v *= Math.exp(-dt * 2.2);
    const target = reduce || hand.on || mode === 'cork' ? 0 : Math.max(P.down ? 1 : 0, P.v * 0.55);
    U.uPress.value += (target - U.uPress.value) * Math.min(1, dt * (target > U.uPress.value ? 6 : 2.4));
    U.uP.value.set(P.x, P.y); U.uTime.value = t / 1000;
    const fold=art?.active;
    if(fold && art.phase<=1 && cur===0){
      art.draw(dt,P,U.uPress.value,.75);
      if(art.phase>.76 && !root.classList.contains('unfold-out'))roomPause(true);
      return;
    }
    // 지금 병에만 적음(예전엔 #journey에 적어 매 프레임 글과 단추까지 모두 다시 계산했음)
    const { style } = jars[SCENES[cur || lit].id].wrap;
    style.setProperty('--px', ((P.x - 0.5) * 2).toFixed(3)); style.setProperty('--py', ((0.5 - P.y) * 2).toFixed(3));
    inspectGlass(dt);
    if (cur > 0 && !fold) warmth(t, dt);
    if (swinging) swayPaper(dt);
    if (active && mode !== 'enter' && cur>0 && (!fold||art.phase>1.48)) reflectGlass(jars[SCENES[cur || lit].id], dt);
    U.uFoot.value.w = cur > 0 && mode === 'jar' && !busy ? (heat[SCENES[cur].id] || 0) : 0;
    U.uFitA.value.copy(crops.get(front.dataset.src) || uncropped);
    U.uFitB.value.copy(crops.get(back.dataset.src) || uncropped);
    if (gl) {
      U.tA.value=tex.get(front); U.tB.value=tex.get(back); U.tC.value=tex.get(vC);
      sharp(U.uSA.value,front);sharp(U.uSB.value,back);sharp(U.uSC.value,vC);
      if(fold && shown)gl.renderer.clear();else gl.renderer.render(gl.scene,gl.cam);
      if(fold){
        if(art.phase>.76 && !root.classList.contains('unfold-out'))roomPause(true);
        art.crop(crops.get(SCENES[cur||lit].loop));
        art.draw(dt,P,U.uPress.value,Math.max(.45,Math.min(.85,1-U.uFoot.value.y)));
        const t=art.phase-1;
        const shade=E(t,.65,.999), arrival=E(t,1-700/landscapeMS,.998);
        const settle=E(t,.91,1);
        root.style.setProperty('--reveal-room',shade.toFixed(3));
        holder.style.setProperty('--arrive',arrival.toFixed(4));
        holder.style.setProperty('--arrival-y',(.073*(1-arrival)-.008*Math.sin(Math.PI*arrival)-.005*arrival*(1-settle)).toFixed(4));
      }
    }
    else { front.style.opacity = 1; front.style.zIndex = -3; back.style.opacity = U.uMix.value; back.style.zIndex = -2; vC.style.opacity = U.uClip.value; vC.style.zIndex = -1; }
  }

  // ── 영상 다루기 ──
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  function load(v, src, loop) {
    return new Promise((ok) => {
      v.loop = loop;
      placeCloth(v,src);
      if (v.dataset.src === src && v.readyState >= 2) { v.currentTime = 0; return ok(true); }
      const done = (r) => { v.oncanplay = v.onerror = null; ok(r); };
      v.oncanplay = () => done(true); v.onerror = () => done(false);
      v.dataset.src = src; v.src = src; v.load();
    });
  }
  // 첫 프레임이 실제로 그려질 수 있을 때까지 기다림(그 전에 올리면 검은 화면이 한 번 번쩍임).
  // 화면 밖·가려진 영상은 프레임 알림이 늦거나 안 오는 브라우저가 있어 0.3초가 지나면 그냥 진행
  const firstFrame = (v) => new Promise((r) => {
    let done = false; const fin = (ok) => { if (!done) { done = true; r(ok); } };
    v.play().then(() => { if ('requestVideoFrameCallback' in v) v.requestVideoFrameCallback(() => fin(true)); setTimeout(() => fin(v.readyState >= 2), 300); }).catch(() => fin(false));
  });
  const ended = (v, onError) => new Promise((resolve) => {
    const finish = () => { v.onended = v.onerror = null; resolve(); };
    v.onended = finish;
    v.onerror = () => { onError?.(); finish(); };
  });
  function tween(ms, fn) {
    return new Promise((r) => { const t0 = performance.now(); const tick = (t) => { const k = Math.min(1, (t - t0) / ms); fn(k * k * (3 - 2 * k)); if (k < 1) requestAnimationFrame(tick); else r(); }; requestAnimationFrame(tick); });
  }
  // i번 병의 배경 그림으로 덮음(0이면 걷음)
  function cover(i) { shown = i; [...bg.children].forEach((e, n) => e.classList.toggle('on', n + 1 === i)); }
  // 뒤 버퍼에 올려 둔 영상을 앞으로
  function flip() { [front, back] = [back, front]; U.uMix.value = U.uOA.value = U.uOB.value = U.uClip.value = 0; back.pause(); }
  // 배경을 i번 병의 반복 영상으로. 2026-12-05 병에서 병으로 갈 때는 스크롤 방향(dir)만큼 배경을 화면 높이 4%씩 밀며 겹쳐 바꿈: 앞 장면은 올라가고 새 장면은 아래에서 올라옴(병보다 적게 움직여 깊이감).
  // 2026-12-14 질문에서 왔거나(그림이 이미 덮고 있음) 영상이 0.45초 안에 준비되지 않으면 그림을 먼저 보이고, 영상은 그 아래에서 준비되는 대로 바꿈.
  // 예전엔 영상을 다 받을 때까지 아무 일도 없어 누른 것이 사라진 것 같았음. 겹치는 중에 또 넘기면 병과 글은 바로 가고 배경만 앞의 겹침이 끝난 뒤 따라감
  async function scenery(i, dir) {
    const my = ++bgTok, s = SCENES[i];
    await sliding;
    if (my !== bgTok) return;
    const ready = load(back, s.loop, true).then((ok) => ok && firstFrame(back));
    if (!shown && await Promise.race([ready, wait(450)]) && my === bgTok) {
      const d = reduce ? 0 : 0.04 * dir;
      sliding = tween(reduce ? 200 : 900, (k) => { U.uMix.value = k; U.uOA.value = -d * k; U.uOB.value = d * (1 - k); }).then(() => { flip(); sliding = null; });
      return;
    }
    if (my !== bgTok) return;
    cover(i);
    const [ok] = await Promise.all([ready, wait(900)]);
    if (ok && my === bgTok) { flip(); cover(0); }
  }

  // 2026-12-16 이름표를 읽을 때는 눈이 먼저 옆으로, 병을 열 때는 목을 따라 위로 간다.
  // 손과 배경은 같은 속도로 확대되지 않는다. 중간에 되돌려도 지금 그려진 위치에서 이어 받는다.
  let pushIn=null;
  const matrix=()=>new DOMMatrix(getComputedStyle(holder).transform);
  function settleAim() {
    pushIn?.cancel();pushIn=null;
    root.classList.remove('finding');
  }
  function frameDetail(next) {
    const old=root.dataset.cam, detail=s=>s==='jar'||s==='tag'||s==='cork';
    if (!detail(old) || !detail(next) || old===next || aisle || !root.classList.contains('on')) {
      if (old!==next) settleAim();
      root.dataset.cam=next;
      return;
    }
    const from=matrix(), paper=next==='tag', mouth=next==='cork';
    const up=mouth ? 1 : old==='cork' ? -1 : 0;
    pushIn?.cancel();
    root.classList.add('finding');root.dataset.cam=next;
    const to=matrix();
    const travel=clamp(Math.hypot(from.e-to.e,from.f-to.f)/innerHeight,.18,1);
    const frames=[];
    for(let i=0;i<=38;i++) {
      const t=i/38;
      // 거리의 역수로 확대율을 구한다. 시선이 먼저 닿고 팔의 무게가 그 뒤에 실린다.
      const advance=E(t,.015,.925), turn=E(t,0,.85), settle=E(t,.66,1);
      const lag=Math.sin(Math.PI*E(t,.11,.978))**2;
      const lean=E(t,.406,.815)-settle;
      const z=1/mix(1/from.a,1/to.a,advance)*(1+.012*lean);
      const x=mix(from.e,to.e,turn)+lag*(paper?1:-1)*Math.min(9,innerWidth*.008)*travel;
      const y=mix(from.f,to.f,up ? advance : turn)-lag*innerHeight*(up ? .012 : .022)*travel;
      const angle=lag*(up ? .29*up : paper ? -.5 : .32);
      frames.push({transform:'translate3d('+x+'px,'+y+'px,0) rotate('+angle+'deg) scale('+z+')'});
    }
    const a=holder.animate(frames,{duration:(up ? 801 : 923)+travel*145,easing:'linear'});
    pushIn=a;
    a.finished.then(()=>{if (pushIn===a) settleAim();},()=>{});
  }
  // 2026-12-17 회전 직후에는 이전 화면의 픽셀 위치에서 새 위치까지 날아오지 않는다.
  // 유리와 터치 영역을 같은 프레임에 맞추고, 빛과 코르크 등 나머지 애니메이션은 둔다.
  let viewWidth=innerWidth, viewHeight=innerHeight;
  watchWindow('resize',()=>{
    if (viewWidth===innerWidth && viewHeight===innerHeight) return;
    viewWidth=innerWidth;viewHeight=innerHeight;
    settleAim();
    if (!['jar','tag','cork','enter'].includes(root.dataset.cam) || aisle) return;
    for (const a of holder.getAnimations()) {
      if (a.transitionProperty==='transform') a.cancel();
    }
  });

  // ── 글·병·목록 ──
  // 2026-12-14 전환 중(busy)에 누른 것은 버리지 않고 마지막 하나를 기억했다가 전환이 끝나면 실행("왜 안 눌러져?"가 나오지 않게)
  function act(fn) { if (busy) queued = fn; else fn(); }
  function free() { busy = false; const fn = queued; queued = null; fn?.(); }
  function btn(cls, text, fn) { const b = el('button', cls, text); b.type = 'button'; b.onclick = () => act(fn); return b; }
  const later = (fn, ms) => { const my = tok; setTimeout(() => { if (my === tok) fn(); }, ms); };
  // 고른 것을 ms 동안 보여 준 뒤 다음으로. 그사이 다른 것을 누르면 그것으로 바꿈
  const hold = (ms, fn) => { busy = true; later(() => { if (queued) free(); else fn(); }, ms); };
  function fill(small, title, lines, ...acts) {
    $('.jc small').textContent = small; $('.jc h2').textContent = title;
    $('.jt').replaceChildren(...lines.map((t) => (t.nodeType ? t : el('p', '', t)))); $('.jacts').replaceChildren(...acts);
  }
  // 화면 바꾸기: 병(data-cam)은 누르는 즉시 움직이고, 글은 내렸다가 ms 뒤에 다음 화면(data-mode) 것으로 올라옴. 키보드로 쓰던 중이면 새 화면의 첫 단추로 초점을 옮김.
  // 움직임 줄이기에서는 병도 글과 함께 옅어진 뒤에 자리를 바꿈(먼저 툭 옮겨 가 아직 걷히지 않은 글과 겹쳤음)
  async function turn(m, ms = 240) {
    const my = ++tok, byKey = $('.jc :focus-visible') || m !== 'jar' && $('.jhit:focus-visible');
    if (m !== 'jar' && m !== 'mood') finishFlight();
    releaseHand(); hand.weight = 0;
    busy = true;
    if (!reduce) frameDetail(m);
    root.classList.remove('tip', 'poem'); jc.classList.add('out'); jc.inert = true;
    await wait(reduce ? Math.min(ms, 120) : ms);
    if (my !== tok) return;
    mode = root.dataset.mode = root.dataset.cam = m; if (m === 'jar') {
      hit.tabIndex = 0;
      hit.removeAttribute('aria-hidden');
    } else {
      if (document.activeElement === hit) hit.blur();
      hit.removeAttribute('tabindex');
      hit.setAttribute('aria-hidden','true');
    }
    SAY[m]();
    void jc.offsetWidth; jc.inert = false; jc.classList.remove('out');
    if(byKey && m!=='rack') ($('.jmood .on') || $('.jmood button,.jc .cta'))?.focus({ preventScroll:true });
    free();
  }
  // i번 병을 띄움. 앞 병은 위로 올라가 있고 뒤 병은 아래에서 대기. show가 false면 아직 안 띄움
  function jar(i, show = true) { SCENES.forEach((s, n) => { const w = jars[s.id]?.wrap; if (!w) return; w.classList.toggle('on', show && n === i); w.classList.toggle('up', n < i); }); }
  // 다음·이전 병의 영상을 미리 받아 둠(HTTP 캐시): 스크롤하자마자 바로 바뀌게
  const fetched = new Set();
  function ahead(i) { if (!reduce) diveOf(SCENES[i]); [SCENES[i + 1]?.loop, SCENES[i - 1]?.loop].forEach((u) => { if (u && !fetched.has(u)) { fetched.add(u); fetch(u).catch(() => {}); } }); }
  // 2026-12-14 들어가는 영상은 통째로 받아 둠: 나눠 받기(Range)가 안 되는 서버(python http.server)에서는 트는 시각(cut)으로 건너뛰지 못해 영상을 못 쓰고 크림색 화면으로 넘어가고 있었음
  // 2026-12-15 코르크를 당기기 전에 휴대폰을 돌릴 수 있어 가로와 세로를 따로 보관함.
  const dives = new Map();
  const divePath = (s) => s.dive[+(innerWidth < innerHeight)];
  function diveOf(s) {
    const path = divePath(s);
    if (!dives.has(path)) dives.set(path, fetch(path)
      .then((r) => r.ok && r.blob()).catch(() => null)
      .then((blob) => {
        if (blob?.size) return URL.createObjectURL(blob);
        dives.delete(path);
        return null;
      }));
    return dives.get(path);
  }
  // 더 갈 곳이 없을 때: 아주 조금 밀렸다 돌아와 끝이라는 걸 알림
  function bump(dir) { if (!reduce) (mode === 'mood' ? jc : holder).animate({ translate: ['0 0', `0 ${dir * -9}px`, '0 0'] }, { duration: 380, easing: 'ease-out' }); }

  // ── 한 걸음 ──
  // 2026-12-05 sol 5차 검토: 앞 병이 0.4초에 빠지는 동안 배경이 0.9초에 걸쳐 바뀌고, 새 병은 0.25초부터 들어오고, 글은 그 뒤에. 가운데가 비지 않게 겹쳐서 움직임
  // 2026-12-14 질문에서 고른 병은 오른쪽에서 가운데로, 다시 고를 때는 가운데에서 오른쪽으로 옮겨 감(사라졌다 다시 나타나지 않게. 자리는 journey.css의 data-cam)
  function go(i) {
    if (i === cur) return;
    if (browsing && i) return receive(i);
    if (!i && shelfOrigin && cur>0 && backToShelf()) return;
    fromCounter=0;
    if(!i){lit=cur;return question();}
    finishFlight();
    if (cur > 0) jars[SCENES[cur].id].wrap.style.setProperty('--sense','0');
    const from = cur, dir = Math.sign(i - from); cur = i;
    turn('jar',from ? 620:429);
    mark(i); scenery(i, dir); ahead(i);
    if (from) { jar(i, false); later(() => jar(i), reduce ? 0 : 202); }
    else jar(i);
  }
  const step = (dir) => { if (SCENES[cur + dir]?.k) go(cur + dir); else bump(dir); };

  // 2026-12-16 앞에 있는 칸에서 시작해 유리의 가운데가 제자리까지 이어진다.
  // 가로 화면에서는 진열장의 좌표를 쓰고, 세로 목록에서는 방금 누른 작은 병에서 출발한다.
  let flight, openedAt = 0, intro = 0, fromCounter = 0;
  function finishFlight() {
    flight?.cancel(); flight = null;
    root.classList.remove('collecting');
  }
  watchWindow('resize',finishFlight);
  function carry(from, time) {
    if (!from || reduce || !Number.isFinite(from.x+from.y+from.h) || from.h<1) return;
    finishFlight();
    root.classList.add('collecting');
    const rect=holder.getBoundingClientRect(), end=getComputedStyle(holder);
    if (!rect.width || end.visibility==='hidden' || +end.opacity<.25) return finishFlight();
    const final=new DOMMatrix(end.transform), base=final.a;
    const width=rect.width, x=rect.x+width*.46, y=rect.y+rect.height*.55;
    const k=clamp(from.h/(width*1.26), .05, .93);
    const shape=(at,size,rise,angle) => {
      const dx=(from.x-x)*(1-at), dy=(from.y-y)*(1-at)-rise;
      const tx=final.e+dx-width*.04*(1-size), ty=final.f+dy+rect.height*.05*(1-size);
      return 'translate3d('+tx+'px,'+ty+'px,0) rotate('+angle+'deg) scale('+(size*base)+')';
    };
    const span=Math.min(1,Math.hypot(x-from.x,y-from.y)/280), sign=Math.sign(x-from.x);
    const curve='cubic-bezier(.26,.07,.23,1)';
    const a=holder.animate([
      {transform:shape(0,k,0,0),opacity:.52},
      {transform:shape(.21,k+(1-k)*.145,17*span,-1.84*sign),opacity:.98,offset:.18},
      {transform:shape(.64,k+(1-k)*.55,23*span,-1.32*sign),opacity:1,offset:.52},
      {transform:shape(.935,k+(1-k)*.9,6*span,.55*sign),opacity:1,offset:.86},
      {transform:shape(1,1,0,0),opacity:1}
    ],{duration:time,easing:curve});
    flight=a;
    a.finished.then(()=>{if(flight===a) finishFlight();},()=>{});
  }
  // 2026-12-16 병이 빠진 직후 그린 선반 한 장을 받아, 천 너머 어두운 곳에 같은 가게의 불빛을 남긴다.
  // 이후에는 가게의 3D 렌더링을 쉬고 가벼운 잔상만 시선에 맞춰 움직인다.
  const room=el('canvas','jroom');
  room.setAttribute('aria-hidden','true');bg.after(room);
  function rememberRoom(glass) {
    const gain=Math.min(1,384/Math.max(glass.width,glass.height));
    room.width=Math.max(1,Math.round(glass.width*gain));room.height=Math.max(1,Math.round(glass.height*gain));
    const ctx=room.getContext('2d',{willReadFrequently:true});
    if (!ctx) return;
    // 2026-12-17 선반의 초점과 부드러운 경계를 이 한 장에만 적용한다. 시선과 마개가 움직일 때 다시 흐리지 않는다.
    const w=room.width,h=room.height;
    const radius=clamp(Math.max(innerWidth,innerHeight)*.0145,10,33)*w/(1.14*innerWidth);
    ctx.save();
    if ('filter' in ctx) ctx.filter='blur('+radius.toFixed(2)+'px) brightness(.77) saturate(.92)';
    ctx.drawImage(glass,0,0,w,h);
    ctx.restore();
    ctx.globalCompositeOperation='destination-in';
    const edge=ctx.createLinearGradient(0,0,0,h);
    edge.addColorStop(.17,'black');edge.addColorStop(.43,'#000d');edge.addColorStop(.7,'transparent');
    ctx.fillStyle=edge;ctx.fillRect(0,0,w,h);
    room.classList.toggle('soften',!('filter' in ctx));
    room.classList.add('here');
  }

  // 2026-12-16 유리의 윗면과 굽을 같은 프레임에서 투영한다. 손에 들어올 때만 큰 원본으로 초점을 옮긴다.
  let aisle=null, shelfOrigin=false, fit=null, grabShelf=null, browsing=false;
  const handle=el('div','jshelf-grip');
  handle.setAttribute('role','button');
  handle.setAttribute('aria-hidden','true');
  handle.addEventListener('click',e=>{if(!e.detail)liftSelected();});
  jc.before(handle);
  const E=THREE.MathUtils.smoothstep, mix=THREE.MathUtils.lerp;
  function measureLanding() {
    holder.style.transform='';
    const r=holder.getBoundingClientRect();
    const m=new DOMMatrix(getComputedStyle(holder).transform);
    const dx=-.041*r.width, dy=.044*r.height;
    return {w:r.width, h:r.height, x:r.x+r.width*.459, y:r.y+r.height*.544,
            dx,dy,s:m.a,tx:m.e,ty:m.f};
  }
  // 입체 병을 들어 올리는 높이에 맞춰 같은 원본을 포갠다. 사진 모드에서는 처음부터 원본이 보인다.
  let displayed=0;
  function showOnShelf(p) {
    const n=p ? ORDER.indexOf(p.k)+1 : 0;
    const bottle=n && jars[SCENES[n].id];
    if (!bottle || !bottle.low.naturalWidth || !bottle.top.naturalWidth) {
      if (displayed) { holder.style.opacity='0';displayed=0; }
      return false;
    }
    if (displayed!==n) {jar(n);displayed=n;}
    positionBottle(p.reach,p);
    return true;
  }
  function toHands(u,p) {
    const mine=grabShelf?.direct;
    const returning=mode==='replace', canTake=!returning && (!!mine || u<=.484);
    root.classList.toggle('within',canTake);
    if (canTake) placeHandle(p);
    return showOnShelf(p);
  }
  function positionBottle(u,p) {
    if (!fit) fit=measureLanding();
    const z=fit;
    const held=p.held || 0;
    const setDown=E(u,.461,.976)*(1-.91*held);
    const fabric=E(u,.548,.963)*(1-.46*held);
    const angle=p.angle*(1-setDown)+Math.sin(setDown*Math.PI)*.008;
    // 600×940 원본에서 병 높이는 너비의 1.25배, 유리의 중심은 (45.9%,54.4%).
    const scale=mix(p.h/(1.251*z.w),1,setDown);
    const across=mix(p.w/(.742*z.w),1,setDown);
    const dx=z.dx*across, dy=z.dy*scale;
    const x=mix(p.x,z.x,setDown)-dx*Math.cos(angle)+dy*Math.sin(angle);
    const y=mix(p.y,z.y,setDown)-dy*Math.cos(angle)-dx*Math.sin(angle)+
      Math.sin(setDown*Math.PI)*Math.min(10,z.h*.02);
    holder.style.transform='translate3d('+x+'px,'+y+'px,0) rotate('+angle+'rad) scale('+(across*z.s)+','+(scale*z.s)+')';
    holder.style.opacity=String(p.detail ?? 1);
    holder.style.setProperty('--pin-x',((p.pinX||0)*74.2).toFixed(3)+'cqw');
    holder.style.setProperty('--pin-y',((p.pinY||0)*125.1).toFixed(3)+'cqw');
    holder.style.setProperty('--swing',(p.swing||0).toFixed(4)+'rad');
    holder.style.setProperty('--ground',E(u,.745,.983).toFixed(4));
    if(aisle?.photo)holder.style.setProperty('--heel',(1-E(u,.015,.232)).toFixed(4));
    bg.style.opacity=fabric.toFixed(4);
    root.style.setProperty('--shade',fabric.toFixed(4));

  }
  function endAisle(back=false) {
    if (!aisle) return;
    dropShelf();stopLooking();
    aisle.release(back);aisle=null;
    browsing=false;fit=null;displayed=0;
    holder.style.removeProperty('opacity');holder.style.removeProperty('transform');
    holder.style.removeProperty('--pin-x');holder.style.removeProperty('--pin-y');
    holder.style.removeProperty('--ground');holder.style.removeProperty('--swing');holder.style.removeProperty('--heel');bg.style.removeProperty('opacity');
    root.style.removeProperty('--shade');root.style.removeProperty('--lean');
    root.classList.remove('at-rack','in-aisle','in-reach','within','walking','leaving-list','returning');
    handle.removeAttribute('tabindex');handle.setAttribute('aria-hidden','true');
    delete root.dataset.picked;stableGrip=null;
    handle.style.cssText='';
  }
  // 2026-12-17 자동 해상도 보정도 resize를 보낸다. 화면 크기가 그대로면 잡은 병을 놓지 않는다.
  let shelfWidth=innerWidth, shelfHeight=innerHeight, stableGrip=null;
  watchWindow('resize',()=>{
    if (shelfWidth===innerWidth && shelfHeight===innerHeight) return;
    shelfWidth=innerWidth;shelfHeight=innerHeight;
    stableGrip=null;fit=null;dropShelf();
  });
  // 2026-12-16 가까운 칸에서는 유리를 잡고 아래로 끌어 꺼낼 수 있고, 손을 되밀면 제자리에 놓인다.
  function placeHandle({x,y,h,reach,sides}) {
    // 2026-12-17 숨만큼 흔들리는 카메라를 따라 단추의 초점 테두리까지 매번 다시 배치하지 않는다.
    // 집거나 옆 칸으로 이동할 때는 즉시 병을 따라가고, 가만히 있을 때만 1픽셀 이내의 떨림을 거른다.
    if(browsing && !grabShelf && !reach && !aisle?.busy){
      const prev=stableGrip;
      if(prev && prev.side===aisle?.k && Math.max(Math.abs(prev.x-x),Math.abs(prev.y-y),Math.abs(prev.h-h))<1) return;
      stableGrip={x,y,h,side:aisle?.k};
    }else stableGrip=null;
    if (browsing) rememberSides(sides,h);
    const w=Math.max(48,h*.83);
    handle.style.width=w+'px';
    handle.style.height=(h+22)+'px';
    handle.style.transform='translate3d('+(x-w/2)+'px,'+(y-h/2-11)+'px,0)';
    if (browsing && (reach || root.style.getPropertyValue('--lean'))) {
      root.style.setProperty('--lean',reach ? E(reach,.065,.27).toFixed(3) : '');
    }
  }
  function dropShelf() {
    const old=grabShelf;grabShelf=null;
    aisle?.finger();
    if (old && old.area.hasPointerCapture(old.id)) old.area.releasePointerCapture(old.id);
    root.classList.remove('in-reach');
    if (old?.direct) aisle?.letGo(); else {aisle?.slide(0);aisle?.touch(0);}
  }
  // 2026-12-17 목록 순서와 진열장 순서가 다르다. 옆으로 쓸면 진짜 옆 칸으로, 내리면 손 안으로 온다.
  const shelfStrip=el('div','jshelf-pan');
  shelfStrip.setAttribute('aria-hidden','true');handle.before(shelfStrip);
  let neighbors=[], widthOnRack=0;
  function rememberSides(sides,h) {
    neighbors=sides || [];widthOnRack=h;
    if (sides) {
      shelfStrip.style.height=(h*1.72)+'px';
      shelfStrip.style.top=(sides.find(Boolean)?.y-.86*h)+'px';
    }
  }
  function lookBeside(k) {
    const n=ORDER.indexOf(k)+1;
    if (!n || !browsing || !aisle || busy) return;
    lit=n;
    updateRackUI();
    aisle.glance(k);
  }
  function catchShelf(e) {
    if (grabShelf || !e.isPrimary || e.button!==0 || !aisle) return;
    const direct=mode==='take', area=e.currentTarget, side=area===shelfStrip;
    if (direct ? side || !aisle.catchJar() : !browsing || busy || aisle.busy) return;
    const x=e.clientX, y=e.clientY;
    const near=side && neighbors.find(r=>r && Math.abs(x-r.x)<widthOnRack*.387 && Math.abs(y-r.y)<widthOnRack*.53);
    // 칸을 돌아보려던 찰나 손이 먼저 닿으면 손 아래 실제 병을 지킨다.
    if (!direct && aisle.k!==SCENES[lit].k) lookBeside(aisle.k);
    grabShelf={direct,x,y,id:e.pointerId,k:lit,travel:clamp(innerHeight*.115,57,106),area,side,near,axis:''};
    area.setPointerCapture(e.pointerId);
    root.classList.add('in-reach');
    if (!side) aisle.finger(x,y,area.getBoundingClientRect());
    if (!side && !direct) aisle.touch(.152);
  }
  function moveShelf(e) {
    const g=grabShelf;
    if (!g || g.id!==e.pointerId) return;
    const dy=(e.clientY-g.y)/g.travel, dx=(e.clientX-g.x)/g.travel;
    if (!g.side) aisle.finger(e.clientX,e.clientY);
    if (g.direct) {aisle.draw(dy,dx);return;}
    if (!g.axis && Math.hypot(dx,dy)*g.travel>10)
      g.axis=(g.side || Math.abs(dx)>Math.abs(dy)*1.47) ? 'x' : 'y';
    if (g.axis==='x') {aisle.finger();aisle.slide(dx*g.travel);}
    else if (!g.side) aisle.touch(clamp(dy),dx);
  }
  function releaseShelf(e) {
    const g=grabShelf;
    if (!g || g.id!==e.pointerId) return;
    const dx=e.clientX-g.x, dy=e.clientY-g.y;
    if (g.direct) {
      dropShelf();
      if (dy<-.55*g.travel && Math.abs(dx)<-1.6*dy) setBack();
      return;
    }
    const tap=Math.hypot(dx,dy)<9;
    if (g.side || g.axis==='x') {
      const active=SCENES[g.k].k;
      dropShelf();
      if (tap && g.near) lookBeside(g.near.k);
      else if (Math.abs(dx)>Math.max(36,.51*g.travel) && Math.abs(dx)>1.33*Math.abs(dy))
        lookBeside(active-Math.sign(dx));
      return;
    }
    if (!tap && !(dy>g.travel*.44 && Math.abs(dx)<dy*1.6)) return dropShelf();
    grabShelf=null;aisle.finger();
    liftSelected();
  }
  function missShelf(e) {
    if (grabShelf?.id!==e.pointerId) return;
    const reset=grabShelf.direct && e.type==='pointercancel';
    dropShelf(); if (reset) setBack();
  }
  for (const area of [handle,shelfStrip]) {
    area.addEventListener('pointerdown',catchShelf);
    area.addEventListener('pointermove',moveShelf);
    area.addEventListener('pointerup',releaseShelf);
    for (const event of ['pointercancel','lostpointercapture']) area.addEventListener(event,missShelf);
    for (const event of ['touchstart','touchend']) area.addEventListener(event,e=>e.stopPropagation(),{passive:true});
  }
  watchWindow('blur',dropShelf);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)dropShelf();},{signal:events.signal});
  // 2026-12-17 홀에서 병을 직접 누르는 길은 유지하고, 답을 고른 경우에는 해당 선반 앞에서 멈춘다.
  async function walkTo(id,view,back=false) {
    const current=++intro;
    busy=true;queued=null;shelfOrigin=true;
    aisle=view;if (!back) room.classList.remove('here');
    const n=id || lit;
    mode=back?'replace':'walk';
    root.dataset.cam=(id||back)?'jar':'rack';
    root.classList.add('in-aisle','on','presenting',back?'returning':'walking');
    const partial=back==='grip';
    if (partial) {
      root.classList.remove('leaving-list','at-rack','within');
      root.dataset.mode='take';
    } else if (back) {
      // 시선을 천에서 들어 올리기 전까지 선반을 가린다. 별도의 검은 장면은 끼우지 않는다.
      holder.style.opacity='1';bg.style.opacity='1';
      root.style.setProperty('--shade','1');
    } else root.dataset.mode='walk';
    root.classList.remove('tip','poem');
    jc.inert=true;jc.classList.add('out');
    aisle.grip(placeHandle,showOnShelf);
    const arrived=back ? await view.replaceJar(SCENES[n].k,toHands,partial) : await view.walk(SCENES[n].k,!id,reduce);
    if (!arrived || intro!==current || !active) return;
    stopLooking();
    root.classList.remove('walking','returning');
    if (id) return receive(id);
    browsing=true;
    root.classList.add('at-rack');
    if (back) {
      bg.style.removeProperty('opacity');
      root.style.removeProperty('--shade');
      fit=null;
      room.classList.remove('here');
      root.dataset.mode='rack';
    }
    // 한 번 그려진 진열장 위에서만 새 선택에 반응한다.
    view.refresh?.();
    const arrival=turn('rack',back ? 89 : 122);
    await arrival;
    if (intro===current) root.classList.remove('presenting');
  }
  function startDetail() {
    cancelAnimationFrame(raf);
    last=performance.now();raf=requestAnimationFrame(frame);
  }
  async function receive(n) {
    if (!aisle || !active) return;
    const current=++intro;
    const s=SCENES[n];
    handle.removeAttribute('tabindex');handle.setAttribute('aria-hidden','true');
    cur=lit=n;fromCounter=0;tok++;busy=true;queued=null;
    // 2026-12-17 선택지가 사라지는 동안은 원래 칸의 배치를 유지한다.
    // 질문이 병 앞으로 튀는 한 프레임을 없애고 유리를 꺼내는 일은 동시에 시작한다.
    const leaveList=browsing;
    mode='take';browsing=false;fit=null;
    root.classList.add('presenting');
    root.classList.remove('in-reach');
    root.dataset.cam='jar';
    if (leaveList) {
      root.classList.add('leaving-list');
      wait(228).then(()=>{
        if (!active || current!==intro || mode!=='take') return;
        root.classList.remove('at-rack','leaving-list');
        root.dataset.mode='take';
      });
    } else root.dataset.mode='take';
    jc.inert=true;jc.classList.add('out');
    root.style.removeProperty('--lean');
    mark(n);cover(n);jar(n);ahead(n);
    const {low,top}=jars[s.id];
    const imageReady=Promise.allSettled([low.decode(),top.decode()]);
    await Promise.race([imageReady,wait(335)]);
    if (!active || intro!==current) return;
    aisle.capture=rememberRoom;
    const moved=await aisle.take(s.k,toHands);
    if (!moved || !active || intro!==current) return;
    startDetail();
    endAisle();
    onCover?.(true);
    scenery(n,0);
    const arrival=turn('jar',64);
    await arrival;
    if (intro===current) root.classList.remove('presenting');
  }
  function setBack() {
    if (!active || !aisle || mode!=='take' || !cur) return;
    lit=cur;cur=0;
    walkTo(0,aisle,'grip');
  }
  function backToShelf() {
    const view=useWebGL ? offer?.(SCENES[cur].k) : photoRack();
    if (!view?.walk) return false;
    onCover?.(false);
    cancelAnimationFrame(raf);clearGlass();releaseHand();settleAim();finishFlight();
    lit=cur;cur=0;bgTok++;tok++;queued=null;
    front.pause();back.pause();
    cover(lit);
    walkTo(0,view,true);
    return true;
  }

  // 2026-12-17 걸으며 짧게 누르면 건너뛰고, 손을 옆으로 옮기면 걸음을 늦춰 통로를 돌아본다.
  // 손을 놓았을 때부터 고른 병으로 시선이 돌아온다. 마지막 걸음은 자동으로 중심을 잡는다.
  let looking=null;
  function stopLooking() {
    const prev=looking;
    if (!prev) return;
    looking=null;
    aisle?.lookTo(0,0,false);
    if (root.hasPointerCapture(prev.id)) root.releasePointerCapture(prev.id);
    root.classList.remove('looking');
  }
  root.addEventListener('pointerdown',e=>{
    if (!e.isPrimary || e.button || looking || mode!=='walk' || !root.classList.contains('walking')) return;
    looking={id:e.pointerId,x:e.clientX,y:e.clientY,at:performance.now(),drag:false};
    root.setPointerCapture(e.pointerId);
  });
  root.addEventListener('pointermove',e=>{
    const h=looking;
    if (!h || h.id!==e.pointerId) return;
    const dx=e.clientX-h.x, dy=e.clientY-h.y;
    if (!h.drag && Math.hypot(dx,dy)<10) return;
    h.drag=true;root.classList.add('looking');
    aisle?.lookTo(dx/innerWidth,dy/innerHeight,true);
  });
  root.addEventListener('pointerup',e=>{
    const h=looking;
    if (!h || h.id!==e.pointerId) return;
    stopLooking();
    if (!h.drag && Math.hypot(e.clientX-h.x,e.clientY-h.y)<11 && performance.now()-h.at<461)
      aisle?.skip();
  });
  for(const event of ['pointercancel','lostpointercapture'])
    root.addEventListener(event,e=>{if(looking?.id===e.pointerId) stopLooking();});
  for(const event of ['blur','resize']) watchWindow(event,stopLooking);
  document.addEventListener('visibilitychange',()=>{if (document.hidden) stopLooking();},{signal:events.signal});

  function suggested() {
    const list=SCENES.slice(1), last=visit.opened.at(-1);
    const first=list.findIndex(s=>!visit.opened.includes(s.id));
    // 즉시 다시 들어갔을 때는 새 병을 우선 보여 주고 모두 열었으면 마지막 병 다음으로.
    return first>=0 ? first+1 : (list.findIndex(s=>s.id===last)+1)%list.length+1;
  }
  // 진열장과 병 사이에 다른 매장 영상이 끼어들지 않도록 현재 장면의 빛과 카메라를 그대로 잇는다.
  async function open(i = 0, {direct = false, fromRack = false, fromSeat = null} = {}) {
    if (active) return;
    active = busy = true; queued=null; cur=i; lit=i||suggested(); tok++;
    const current=++intro, inRoom=fromRack||!direct;
    openedAt=performance.now();
    fromCounter=fromSeat?i:0;
    const start=!i||reduce ? null : fromSeat ? ()=>fromSeat : inRoom ? offer?.(SCENES[lit].k) : null;
    loadImages();
    document.body.classList.add('journey');
    if(!i){byShelfKey=false;return question();}
    root.dataset.cam='jar';
    root.removeAttribute('data-mode');
    root.classList.add('presenting');
    jc.classList.add('out');jc.inert=true;
    if (start?.walk) return walkTo(i,start);
    last=performance.now();raf=requestAnimationFrame(frame);
    const {pic,low,top}=jars[SCENES[lit].id];
    await Promise.race([Promise.allSettled([pic.decode(),low.decode(),top.decode()]),wait(inRoom ? 610 : 1560)]);
    if (start) await wait(Math.max(0,144-(performance.now()-openedAt)));
    if (intro!==current || !active) return;
    cover(lit);jar(lit);
    const pause=reduce?120:start?584:355;
    root.classList.add('on');
    if (start) carry(start(),754);
    const show=turn(i?'jar':'mood',pause);
    if(i){scenery(i,0);ahead(i);}
    setTimeout(()=>{
      if (current!==intro || !active) return;
      root.classList.remove('presenting'); onCover?.(true);
    },reduce?164:690);
    await show;
  }
  function prime() { loadImages();art?.warm(); }

  async function exit() {
    if (!active || mode==='enter' || mode==='leaving') return;
    if(art?.active){
      const run=++intro;
      busy=true;queued=null;tok++;bgTok++;mode='leaving';
      if(cur>0) { jar(0,false); root.classList.remove('unfold-floor');cur=0; }
      jc.inert=true;jc.classList.add('out');
      root.classList.add('unfold-out');
      pausedRoom=false;onCover?.(false);
      await art.slide(0,Math.max(160,Math.min(1,art.phase)*openMS));
      if(run!==intro||!active)return;
      root.classList.remove('on');
      stop();busy=false;onCover?.(false);onExit?.();return;
    }
    mode='leaving';
    ++intro;
    busy=true;tok++;bgTok++;
    drafts.clear();
    jc.inert=true;jc.classList.add('out');finishFlight();
    if (aisle) root.classList.add('to-hall');
    endAisle(true);
    root.classList.remove('presenting');
    onCover?.(false);
    // 원래 있던 홀 또는 돌아온 카운터에서 카메라가 다시 한 장 그릴 시간을 준다.
    await Promise.race([new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))),wait(110)]);
    root.classList.add('uncover');
    root.classList.remove('on');
    await wait(reduce ? 100 : 508);
    root.classList.remove('uncover','to-hall');
    stop();busy=false;queued=null;onExit?.();
  }

  function stop() {
    endArt();pausedRoom=false;
    endAisle();shelfOrigin=false;settleAim();room.classList.remove("here");
    root.classList.remove('ask-room','in-aisle');
    releaseHand(); clearGlass();
    ++intro; finishFlight(); active = false; cur = -1; mode = ''; cancelAnimationFrame(raf);
    prepared = null;
    [vA, vB, vC].forEach((v) => v.pause()); cover(0);
    U.uClip.value = U.uMix.value = U.uOA.value = U.uOB.value = 0;
    document.body.classList.remove('journey');
  }

  // 2026-12-16 천을 좌우로 밀면 다음 병. 유리, 코르크, 종이와 단추에서 시작한 손은 따로 받는다.
  let swipe=null, returning=null;
  function settleSwipe(quick=false) {
    const s=swipe;swipe=null;
    if (!s) return;
    if (root.hasPointerCapture(s.id)) root.releasePointerCapture(s.id);
    if (s.dx && !reduce && !quick) {
      returning?.cancel();
      returning=holder.animate([{translate:holder.style.translate},{translate:'0px'}],
        {duration:268,easing:'cubic-bezier(.22,.74,.23,1)'});
    }
    holder.style.removeProperty('translate');
    P.down=false;
  }
  root.addEventListener('pointerdown',e=>{
    if (swipe) { settleSwipe();return; }
    if(!e.isPrimary || e.button!==0 || !active || busy || mode!=='jar' || grab || tagGrip || hand.touch!==null) return;
    if(e.target.closest('button,a,input,label,.jhit,.jpaper,.jr,.jacts')) return;
    if(e.pointerType==='touch' && Math.min(e.clientX,innerWidth-e.clientX)<22) return;
    returning?.cancel();
    swipe={id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,at:performance.now(),i:cur};
  });
  watchWindow('pointermove',e=>{
    const s=swipe;
    if (!s||e.pointerId!==s.id||!e.isPrimary) return;
    const dx=e.clientX-s.x,dy=e.clientY-s.y;
    if(!active||busy||s.i!==cur||mode!=='jar')return settleSwipe(true);
    if(!s.dx){
      if(Math.abs(dy)>12 && Math.abs(dy)>Math.abs(dx))return settleSwipe();
      if(Math.abs(dx)<10 || Math.abs(dx)<Math.abs(dy)*1.25)return;
      if(e.buttons)root.setPointerCapture(e.pointerId);
    }
    const can=SCENES[cur-Math.sign(dx)]?.k;
    s.dx=dx;
    if(!reduce)holder.style.translate=clamp(dx*(can ? .56 : .19),-innerWidth*.18,innerWidth*.18)+'px';
  });
  watchWindow('pointerup',e=>{
    const s=swipe;
    if(!s || s.id!==e.pointerId) return;
    const d=e.clientX-s.x, t=performance.now()-s.at;
    const ok=active&&!busy&&s.i===cur&&mode==='jar'&&s.dx
      &&Math.abs(d)>1.3*Math.abs(e.clientY-s.y)
      &&(Math.abs(d)>=clamp(.119*innerWidth,44,100)|| (Math.abs(d)>31 && t<254));
    const n=cur-Math.sign(d);
    if (!ok||!SCENES[n]?.k) {settleSwipe();return;}
    const dir=Math.sign(d), start=holder.style.translate;
    settleSwipe(true);
    go(n);
    if(reduce)return;
    const old=jars[SCENES[s.i].id].wrap, fresh=jars[SCENES[n].id].wrap;
    const dist=dir*Math.min(232,innerWidth*.333);
    const speed='cubic-bezier(.28,.62,.42,1)';
    old.animate([{translate:start||'0px',opacity:1,transform:'none'},
      {translate:dist+'px',opacity:0,transform:'scale(.96)'}],{duration:485,easing:speed});
    fresh.animate([{translate:(-dist*.76)+'px',opacity:0,transform:'scale(.94)'},
      {translate:'0px',opacity:1,transform:'none'}],{duration:528,delay:102,easing:'cubic-bezier(.22,.76,.29,1)'});
  });
  const cancelSwipe=e=>{ if(swipe?.id===e.pointerId) settleSwipe(); };
  watchWindow('pointercancel',cancelSwipe);
  // 손가락이 캔버스에서 상위 화면으로 넘어갈 때 처음 캔버스에 오는 해제는 취소가 아니다.
  root.addEventListener('lostpointercapture',e=>{if(e.target===root)cancelSwipe(e);});
  watchWindow('blur',()=>settleSwipe(true));
  watchWindow('resize',()=>settleSwipe(true));

  // ── ③ 질문: 마음과 촉감이 짝인 다섯 줄 ──
  // 2026-12-17 질문은 손님이 들어와 서 있는 곳에서 먼저 묻는다.
  // 마우스와 키보드의 초점은 답을 고르기 전까지 선반이나 병으로 전달하지 않는다.
  let lit=1;
  const rows=()=>[...jc.querySelectorAll('.jmood button')];
  function askMood(){
    const list=el('div','jmood');
    SCENES.forEach((s,n)=>{
      if(!s.k)return;
      const mood=memories[s.id].mood;
      const b=btn('','',()=>choose(n));
      b.append(el('b','',mood));
      rememberButton(b,s,mood);
      list.append(b);
    });
    fill('', '요즘 마음이 어떠세요?', [], list, returnArrow(),
      btn('ghost','다섯 병 모두 보기',()=>choose(0)));
  }
  // 2026-12-17 상판의 마지막 겹이 열리고 있는 동안 질문을 읽을 수 있게 한다.
  // 한 번 고른 병에서 돌아오면 그 병 아래의 능선이 다시 말려 올라온다.
  function matchBed(n){
    const s=SCENES[n];
    art.theme(s.k,jars[s.id].pic,crops.get(s.loop));
  }
  async function tableQuestion(){
    const run=++intro, prev=cur, fromBottle=prev>0;
    busy=true;queued=null;tok++;fromCounter=0;cur=0;
    endAisle(true);shelfOrigin=false;
    finishFlight();releaseHand();settleAim();clearGlass();
    mark(0);if(!fromBottle)jar(0,false);room.classList.remove('here');
    root.dataset.cam=fromBottle?'jar':'mood';root.dataset.mode='ask';mode='unfold';
    hit.removeAttribute('tabindex');hit.setAttribute('aria-hidden','true');
    root.classList.remove('tip','poem','presenting','ask-room','in-aisle');
    root.classList.add('on','unfold');
    jc.inert=true;jc.classList.add('out');
    if(fromBottle) {
      lit=prev;pausedRoom=true;matchBed(prev);
      holder.style.setProperty('--arrive','1');
      holder.style.setProperty('--arrival-y','0');
      root.style.setProperty('--reveal-room','1');
      root.classList.add('unfold-back','unfold-floor');
      art.slide(2,0);
    } else {
      pausedRoom=false;onCover?.(false);
      front.pause();back.pause();++bgTok;cover(0);
      art.slide(0,0);
    }
    startDetail();
    const ok=await art.slide(1,fromBottle ? landscapeMS : openMS,fromBottle ? .83 : .771);
    if(!ok||run!==intro||!active)return;
    if(fromBottle){++bgTok;front.pause();back.pause();cover(0);jar(0,false);}
    root.classList.remove('unfold-back','unfold-floor');
    await turn('mood',0);
    if(run===intro&&active&&byShelfKey)rows()[lit-1]?.focus({preventScroll:true});
  }
  async function tablePick(n) {
    const run=++intro;
    tok++;busy=true;queued=null;
    jc.inert=true;jc.classList.add('out');
    mode='unfold';mark(0);
    if(!n && offer && !visit.opened.length){
      // 다섯 병 모두 보기는 원탁을 원위치에 놓고 실제 진열장으로 이어진다.
      root.classList.add('unfold-out');
      pausedRoom=false;onCover?.(false);
      const back=await art.slide(0,openMS*Math.min(1,art.phase));
      if(!back||run!==intro||!active)return;
      const aisleView=offer?.(SCENES[lit].k);
      if(aisleView?.walk){
        cancelAnimationFrame(raf);endArt();
        return walkTo(0,aisleView);
      }
      n=suggested();lit=n;art.slide(1,0);root.classList.remove('unfold-out');
    }
    if(!n)n=suggested();
    // 첫 문장이 뜨자마자 골라도 마지막 겹을 자르지 않는다.
    if(art.phase!==1)await art.settled();
    if(run!==intro||!active)return;
    cur=lit=n;fromCounter=0;matchBed(n);
    root.classList.add('unfold-floor');root.dataset.cam='jar';
    mark(n);cover(n);scenery(n,0);ahead(n);
    holder.style.setProperty('--arrive','0');
    const finish=art.slide(2,landscapeMS,.645);
    const {low,top}=jars[SCENES[n].id];
    await Promise.race([Promise.allSettled([low.decode(),top.decode()]),wait(400)]);
    if(run!==intro||!active)return;
    if(!await finish)return;
    if(run!==intro||!active)return;
    matchBed(n);jar(n);root.dataset.mode='take';
    if(!reduce)await art.settled();
    if(run!==intro||!active)return;
    endArt();
    await turn('jar',0);
  }
  async function question(){
    if(art)return tableQuestion();
    const token=++intro;
    busy=true;queued=null;cur=0;
    endAisle(true);
    finishFlight();releaseHand();settleAim();clearGlass();
    cancelAnimationFrame(raf);front.pause();back.pause();
    mark(0);cover(0);jar(0);room.classList.remove('here');
    root.dataset.cam='mood';
    root.dataset.mode='ask';
    root.classList.remove('tip','poem','presenting');
    root.classList.add('on','in-aisle','ask-room');
    onCover?.(false);
    await turn('mood',reduce ? 90 : 398);
    if(token!==intro||!active||mode!=='mood')return;
    if(byShelfKey)rows()[lit-1]?.focus({preventScroll:true});
  }
  let byShelfKey=false;
  function choose(n){
    if(busy || mode!=='mood')return;
    byShelfKey=!!jc.querySelector(':focus-visible');
    keep({asked:n?SCENES[n].id:''});
    lit=n||ORDER.indexOf(3)+1;
    rows().forEach((b,i)=>b.classList.toggle('picked',n===i+1));
    // 2026-12-17 클릭을 확정하면 한 번만 출발. 더블 클릭으로 다음 병까지 집지 않는다.
    busy=true;queued=null;
    const token=intro;
    later(()=>{
      if(!active||token!==intro||mode!=='mood')return;
      queued=null;
      if(art)return tablePick(n);
      const view=useWebGL ? offer?.(SCENES[lit].k) : n ? null : photoRack();
      root.classList.remove('ask-room');
      if(view?.walk) return walkTo(0,view);
      // 돌아온 카운터는 손에 든 병으로 이어지는 기존 짧은 길을 유지한다.
      root.classList.remove('in-aisle');
      startDetail();cover(lit);onCover?.(true);
      go(lit);
    },reduce?76:178);
  }

  // 2026-12-17 이제 선반에 도착한 뒤에도 병은 선반에 있다. 여기서 누르거나 당겨야 손에 들어온다.
  function rackUI(){
    const back=returnArrow();
    back.onclick=()=>act(question);
    back.setAttribute('aria-label','마음 다시 고르기');
    const prev=btn('jstep','',()=>lookBeside(aisle.k-1));
    const next=btn('jstep','',()=>lookBeside(aisle.k+1));
    prev.setAttribute('aria-label','왼쪽 병 보기');
    next.setAttribute('aria-label','오른쪽 병 보기');
    const arrow='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="m9 5 7 7-7 7"/></svg>';
    prev.innerHTML=next.innerHTML=arrow;
    const take=btn('jtake','병 꺼내기',liftSelected);
    fill('','',[],back,prev,take,next);
    handle.tabIndex=0;handle.removeAttribute('aria-hidden');
    updateRackUI();
    if(byShelfKey)requestAnimationFrame(()=>{if(mode==='rack')handle.focus({preventScroll:true});});
  }
  function updateRackUI(){
    if(mode!=='rack'||!aisle)return;
    const s=SCENES[lit],desc=memories[s.id].feel;
    const [prev,next]=jc.querySelectorAll('.jstep');
    prev.disabled=s.k<=1;
    next.disabled=s.k>=5;
    root.dataset.picked=s.id;
    handle.setAttribute('aria-label',desc+' 병 꺼내기');
    jc.querySelector('.jtake').setAttribute('aria-label','병 꺼내기 · '+desc);
  }
  function liftSelected(){
    if(!active||!browsing||busy||!aisle||mode!=='rack')return;
    byShelfKey=!!root.querySelector(':focus-visible');
    go(lit);
  }

  // 2026-12-17 가볍게 보기. 1664×936으로 찍을 때 가운데 한 칸을 비워 두었다.
  // 3D와 같은 병을 같은 위치에서 집고 놓는다. 돌아올 때도 같은 길을 거슬러 간다.
  function photoRack(){
    const deck=el('div','jstill');
    deck.setAttribute('aria-hidden','true');bg.before(deck);
    let k=0,frame=null,loading,dead=false,moving=false,reach=0,offset=0;
    function layout(u=reach){
      const scale=Math.max(innerWidth/1664,innerHeight/936);
      const raised=E(u,.05,.31), pulled=E(u,.22,.73);
      const x=innerWidth*.5+offset,y=innerHeight*.5-(17.5+28*raised)*scale;
      const h=291.65*scale*(1+.45*pulled);
      const sides=[k-1,k+1].filter(z=>z>0&&z<6).map(j=>({k:j,x:x+(j-k)*539*scale,y}));
      const swing=Math.sin(Math.PI*raised)*.057;
      return {k,x,y,h,w:h*.742/1.251,angle:(k<=2?-.034:.034)*pulled,swing,sides,reach:u};
    }
    function rest(){
      if(!k||dead||moving)return;
      const p=layout();
      showOnShelf(p);placeHandle(p);
    }
    function glance(id){
      const dir=k?Math.sign(id-k):0;
      k=id;offset=reach=0;
      const s=SCENES[ORDER.indexOf(id)+1],{low,top}=jars[s.id];
      const pic=new Image();
      frame=pic;pic.alt='';pic.decoding='async';
      pic.src='img/light/rack-'+s.id+'.jpg';
      loading=Promise.allSettled([pic.decode(),low.decode(),top.decode()]).then(()=>{
        if(dead||frame!==pic)return false;
        deck.replaceChildren(pic);
        if(!reduce && dir) pic.animate([{transform:'translateX('+(dir*3.5)+'%) scale(1.072)'},{transform:'none'}],
          {duration:224,easing:'ease-out'});
        rest();
        return true;
      });
      return loading;
    }
    // 당긴 높이부터 계속 들고, 받침이 나타날 때만 배경을 내린다.
    async function move(id,paint,back){
      moving=true;
      const from=back?1:reach;
      if(back){reach=1;paint(1,{...layout(1),k:id});}
      if(!await (id===k ? loading:glance(id))||dead)return false;
      const start=performance.now(),ms=reduce?52:back?932:1196*(1-from);
      return new Promise(done=>{
        function frameAt(now){
          if(dead)return done(false);
          const t=clamp((now-start)/ms);
          reach=mix(from,back?0:1,E(t,0,1));
          const p=layout();
          deck.style.filter='blur('+(E(reach,.406,.741)*5.4)+'px)';
          deck.style.scale=String(1+.048*E(reach,.26,.81));
          paint(reach,p);
          if(t<1)return requestAnimationFrame(frameAt);
          moving=false;
          if(back)rest();
          done(true);
        }
        requestAnimationFrame(frameAt);
      });
    }
    function release(){
      dead=true;window.removeEventListener('resize',rest);deck.remove();
    }
    function slide(dx){
      if(reduce||moving||dead)return;
      offset=dx*.086;deck.style.translate=offset+'px 0';rest();
    }
    function touch(t){
      if(reduce||moving||dead)return;
      reach=.353*t;rest();
    }
    window.addEventListener('resize',rest,{signal:events.signal});
    return {photo:true,walk:glance,glance,release,slide,touch,refresh:rest,
      grip(){},finger(){},lookTo(){},skip(){},catchJar(){return false;},
      take:(id,paint)=>move(id,paint,false),replaceJar:(id,paint)=>move(id,paint,true),
      get k(){return k;},get busy(){return moving;}};
  }

  // ── ④ 병 ──
  // 병은 이름과 유리 자체에 집중하고, 고른 순간의 이야기는 편지로 이어진다.
  function mark(i) { [...rail.children].forEach((li, n) => { const b = li.firstChild; b.classList.toggle('on', n + 1 === i); if (n + 1 === i) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); }); }
  // 2026-12-16 카운터에서 이미 적힌 병을 골랐다면 종이는 그대로 두고 마개로 이어진다.
  // 종이를 직접 건드리거나 마개에서 되돌아가면 언제든 다시 쓸 수 있다.
  function returnArrow() {
    const backToRoom=btn('jback','',exit);
    backToRoom.setAttribute('aria-label','가게로 돌아가기');
    backToRoom.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.35"><path d="M10 5 3 12l7 7M3 12h18"/></svg>';
    return backToRoom;
  }
  function openJar() {
    const id=SCENES[cur].id;
    if (fromCounter===cur && visit.opened.includes(id) && hasName(tagOf(id)) && tagOf(id)===visit.placed[id] && !drafts.has(id)) {
      return turn('cork');
    }
    return turn('tag');
  }
  function tellJar() {
    const s = SCENES[cur], m = memories[s.id], K = kinds[s.k];
    write(s, tagOf(s.id)); mark(cur); pull(0); hand.until = 0;
    const backLabel = shelfOrigin ? '← 선반에 놓기' : visit.asked ? '← 마음 다시 고르기' : '← 처음 질문으로';
    const back = fromCounter===cur ? returnArrow() : btn(shelfOrigin ? 'ghost to-shelf' : 'ghost to-heart', backLabel, () => go(0));
    fill('', K.name, [], btn('cta', '이 병 고르기', openJar), back);
    poem.replaceChildren(...m.poem.map((t) => el('span', '', t)));
    if (!reduce) changeSurface(s.id);
    root.classList.toggle('poem', cozy.has(s.id)); root.classList.toggle('tip', !warmed);
    // 빛을 직접 만진 뒤에만 안쪽에 잔열이 남는다.
  }

  // 손이 닿는 유리 표면은 곧바로 반짝이고, 안쪽 온기와 천에 비친 빛은 뒤따라 커진다.
  const heat = {}, cozy = new Set();
  const hand = { x: .46, y: 1, on: false, key: false, until: 0, touch: null, flash: 0, weight: 0 };
  let warmed = false, tug = 0;
  // 손을 얹은 채 기다리면 유리 가까이 다가간다. 굽과 받침이 만나는 점은 움직이지 않는다.
  const closeView = el('div','jinspect');
  fl.before(closeView); closeView.append(fl,hit);
  const focusGlass = {wait:0, step:0, amount:0, limit:null, x:.46, y:1};
  const glassBackdrop = gl ? [canvas,bg] : [bg,vA,vB];
  function aimGlass() {
    const k = 1 + focusGlass.amount;
    hand.x = .46 + (focusGlass.x-.46)/k;
    hand.y = 1.4773 + (focusGlass.y-1.4773)/k;
  }
  function measureGlass() {
    const b = holder.getBoundingClientRect();
    const x = b.left+b.width*.46, y = b.top + b.width*1.4773;
    if (b.width < 15 || y<=0 || y>innerHeight) return 0;
    const gap = Math.max(14, Math.min(innerHeight,innerWidth)*.024);
    let top = gap, side = Math.min(x,innerWidth-x)-gap;
    // 3D 화면과 가볍게 보기의 제목, 버튼과 병이 겹치지 않게 보이는 크기만큼 허용한다.
    for(const el of jc.querySelectorAll('h2,.jacts button')) {
      const range = el.tagName==='H2' ? document.createRange() : null;
      if (range) range.selectNodeContents(el);
      const r = range ? range.getBoundingClientRect() : el.getBoundingClientRect();
      if (!r.width || !r.height || r.top >= y) continue;
      if (r.left < x && r.right > x) top = Math.max(top,r.bottom + gap);
      else side = Math.min(side, Math.min(Math.abs(r.left-x), Math.abs(r.right-x))-gap);
    }
    const limit = Math.min(1.32, (y-top)/(b.width*1.276), side/(b.width*.405));
    if (limit<1.045) return 0;
    for(const layer of glassBackdrop) {
      const r = layer.getBoundingClientRect();
      layer.style.transformOrigin = '50% '+(100*clamp((y-r.top)/Math.max(1,r.height))).toFixed(2)+'%';
    }
    return limit-1;
  }
  function clearGlass() {
    const z = focusGlass;
    z.wait = z.step = z.amount = 0; z.limit = null; z.last = 1;
    closeView.style.removeProperty('transform');
    U.uFoot.value.z = footSpan;
    for (const node of glassBackdrop) {
      node.style.removeProperty('scale');node.style.removeProperty('transform-origin');
    }
  }
  function inspectGlass(dt) {
    const z = focusGlass;
    const held = active && !busy && !reduce && mode==='jar' && !tagGrip &&
      (hand.touch !== null || hand.key);
    z.wait = held ? z.wait+dt : 0;
    if (!held && z.limit === null) return;
    if (z.wait >= .41 && z.limit === null) z.limit = measureGlass();
    if (z.limit === null) return;
    if (!z.limit) { if (!held) z.limit = null; return; }
    const target = z.wait >= .41 ? z.limit : 0;
    const rate = 1 - Math.exp(-dt*(held ? 7.8 : 10));
    z.step += (target - z.step)*rate;
    z.amount += (z.step - z.amount)*rate;
    if (!held && z.amount<.00035) { clearGlass(); return; }
    const k = 1 + z.amount;
    if (hand.on) aimGlass();
    if (Math.abs(k-z.last)<.0003) return;
    z.last = k;
    closeView.style.transform = 'scale('+k.toFixed(4)+')';
    U.uFoot.value.z = footSpan * k;
    const cloth = (1+z.amount*.58).toFixed(4);
    for (const node of glassBackdrop) node.style.scale = cloth;
  }
  watchWindow('resize',clearGlass);

  function selfWarm() {
    hand.x = .46; hand.y = 1.06; hand.until = performance.now() + 2250;
    hand.flash = performance.now() + 240;
    cozy.add(SCENES[cur].id); warmed = true;
    root.classList.add('poem'); root.classList.remove('tip');
  }
  const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
  function warmth(t, dt) {
    const s = SCENES[cur], wrap = jars[s.id].wrap;
    const live = mode === 'jar' && !busy;
    const mine = live && (hand.on || hand.key), on = live && (mine || t < hand.until);
    const down = live && (hand.touch !== null || hand.key || t < hand.flash);
    const goal = on ? (mine ? 1 : .72) : Math.max(cozy.has(s.id) ? .25 : 0, Math.max(tug, 0));
    let h = heat[s.id] || 0;
    h = heat[s.id] = h < goal ? Math.min(goal, h + dt * (down ? 1.06 : .57)) : goal + (h - goal) * Math.exp(-dt * .76);
    if (on && h > .86 && !cozy.has(s.id)) {
      cozy.add(s.id); root.classList.add('poem');
    }
    if (live && (down || h > .38) && !warmed) {
      warmed = true; root.classList.remove('tip');
    }
    const goalPress = down ? 1 : on ? .53 : 0;
    hand.weight += (goalPress - hand.weight) * (1 - Math.exp(-dt * (down ? 28 : on ? 9 : 3.4)));
    const heatValue = h.toFixed(3);
    if (wrap.style.getPropertyValue('--heat') !== heatValue) wrap.style.setProperty('--heat', heatValue);
    if (holder.style.getPropertyValue('--heat') !== heatValue) holder.style.setProperty('--heat', heatValue);
    if (hand.weight > .001 || wrap.style.getPropertyValue('--sense') !== '0') {
      wrap.style.setProperty('--sense', hand.weight > .001 ? hand.weight.toFixed(3) : '0');
      wrap.style.setProperty('--sx', clamp(hand.x * 100, 14, 78).toFixed(2) + '%');
      wrap.style.setProperty('--sy', clamp(hand.y * 600 / 9.4, 27, 89).toFixed(2) + '%');
    }
    if (reduce) return;
    if (!hand.on && hand.weight < .028) {
      hand.x = GLASS.x + .1 * Math.sin(t / 620);
      hand.y = GLASS.y + .11 * Math.cos(t / 480);
    }
    if (mode==='jar' || surface.light) puff(on, h, dt);
  }
  // 병과 같은 좌표를 쓰는 안쪽 표면. 폭이 1, 높이가 940/600이다.
  const GLASS = { x:.461, y:1 };
  const dust = el('canvas','jdust'), dc = dust.getContext('2d');
  dust.setAttribute('aria-hidden','true');
  const surface = { id:'', time:0, light:0, x:.46, y:1, on:false, pressed:false, rings:[] };
  function changeSurface(id) {
    const jar = jars[id];
    jar.paper.before(dust);
    Object.assign(surface,{id,time:0,light:0,x:.46,y:1,on:false,pressed:false});
    surface.rings.length=0;
    if (dc) dc.clearRect(0,0,dust.width,dust.height);
  }
  // 이슬과 물속 공기방울의 외곽은 아래가 어둡고, 반대편으로 들어온 빛이 얇은 호를 만든다.
  function droplet(tint) {
    const a = el('canvas'), d = a.getContext('2d');
    a.width = a.height = 48;
    const g = d.createRadialGradient(25,27,1,24,24,22);
    g.addColorStop(0,tint+'0b'); g.addColorStop(.57,tint+'20');
    g.addColorStop(.83,tint+'aa');g.addColorStop(.92,'#150e0b6b');g.addColorStop(1,'#130f0c00');
    d.fillStyle = g; d.fillRect(0,0,48,48);
    d.beginPath(); d.arc(24,22,16,.29,1.67); d.strokeStyle=tint;d.lineWidth=3.2;d.stroke();
    d.beginPath(); d.ellipse(16,14,6.2,4.2,-.6,0,6.29);d.fillStyle='#fffcf3';d.fill();
    return a;
  }
  const air = droplet('#d8f6ff'), dew = droplet('#fff8b8');
  const dewPoints = [
    [.227,.969,.007],[.299,.882,.0063],[.35,.803,.0086],[.313,.939,.0052],
    [.45,.971,.0085],[.401,.922,.0059],[.377,1.003,.0048],[.488,.996,.004],
    [.192,1.094,.009],[.262,1.033,.006],[.211,1.052,.005],[.375,1.19,.008],
    [.532,1.064,.0063],[.557,1.113,.0105],[.622,1.014,.0055],[.689,1.048,.008],
    [.689,1.196,.007],[.739,1.092,.0054],[.244,1.217,.005]
  ];
  function wetLeaves(a) {
    for (const [x,y,r] of dewPoints) {
      const nx=x-a.x, ny=y-a.y;
      const lit = Math.exp(-17*(nx*nx+ny*ny));
      dc.globalAlpha = a.light*(.14+.84*lit);
      dc.drawImage(dew,x-r,y-r,2*r,2*r);
    }
  }
  // 표면이 실제로 볼록한 실코와 솜털에 비스듬한 빛을 얹는다. 한 번 계산한 결은 다시 쓴다.
  const weaveCache = new WeakMap();
  function threads(src, cotton) {
    if (!src?.naturalWidth) return null;
    if (weaveCache.has(src)) return weaveCache.get(src);
    const a=el('canvas'), n=a.width=380, m=a.height=476;
    const c=a.getContext('2d',{willReadFrequently:true});
    const w=src.naturalWidth;
    let pixels;
    try {
      c.drawImage(src,.127*w,.57*w,.664*w,.832*w,0,0,n,m);
      pixels=c.getImageData(0,0,n,m);
    } catch { weaveCache.set(src,null); return null; }
    const rgb=pixels.data, lum=new Uint8Array(n*m);
    for(let i=0;i<lum.length;i++) lum[i]=rgb[i*4+1];
    for(let i=0;i<lum.length;i++){
      const y=i/n|0,x=i-n*y,k=4*i;
      const e=Math.min(x,n-x,y,m-y);
      if (e<3) {rgb[k+3]=0;continue;}
      const height = lum[i]-(lum[i-2*n]+lum[i+2*n]+lum[i+2]+lum[i-2])*.25;
      const slope = (lum[i+1]-lum[i-1])*.23+(lum[i+n]-lum[i-n])*.26;
      const v=height+slope, up=v>0;
      rgb[k]=up?255:cotton?97:85;rgb[k+1]=up?cotton?246:221:cotton?84:43;rgb[k+2]=up?cotton?222:142:cotton?72:14;
      rgb[k+3]=Math.min(cotton?142:161,Math.abs(v)*(cotton?6.1:2.2)*(up?1:.59))*Math.min(1,(e-3)/23);
    }
    c.putImageData(pixels,0,0);
    weaveCache.set(src,a);return a;
  }
  function fibreLight(a,cotton) {
    const map=threads(jars[a.id].low,cotton);
    if (!map) return;
    dc.globalAlpha=1;
    dc.drawImage(map,.127,.57,.664,.832);
    dc.globalCompositeOperation='destination-in';
    const lx=a.x+(cotton ? .044*Math.sin(a.time*1.35):0), ly=a.y-.015;
    const g=dc.createRadialGradient(lx,ly,.02,lx,ly,cotton ? .37:.295);
    g.addColorStop(0,'#fff');g.addColorStop(.55,'#ffffff8c');g.addColorStop(1,'#ffffff00');
    dc.fillStyle=g;dc.globalAlpha=a.light;dc.fillRect(0,0,1,1.567);
    dc.globalCompositeOperation='source-over';
  }
  function waveGlass(a) {
    const t=a.time;
    const rim=u=>.754+.042*Math.sin(Math.PI*u)-.009*Math.sin(u*9+t*1.25)-.006*Math.sin(u*25-t*2.3);
    // 물과 모래의 경계에서 떠오른 기포는 수면에 닿을 때 작아진다.
    for(let i=0;i<15;i++){
      const seed=(i*.61803+.084)%1, phase=(i*i*.1927+i*.031+.43)%1;
      const z=(phase+t*(.21+.18*((i*7%13)/13)))%1;
      const x=.157+.605*seed+.006*Math.sin(i*1.18+t*3.35);
      const bed=1.015+.031*Math.sin(seed*2.63);
      const y=bed-z*(bed-rim(seed)-.009), r=(.0041+.0057*((i*9)%17)/17)*(1+.18*z);
      dc.globalAlpha=a.light*Math.min(1,z*8,(1-z)*8)*(.21+.67*Math.exp(-19*(x-a.x)**2));
      dc.drawImage(air,x-r,y-r,r*2,r*2);
    }
    dc.lineCap='round';
    for(let j=0;j<14;j++){
      const start=(j/14)+.009*Math.sin(t*2.6+j);
      const x=.137+.64*start;
      dc.beginPath();
      for(let i=0;i<=5;i++){
        const u=start+.007*i;
        dc.lineTo(.137+.64*u,rim(u)+.003*Math.cos(u*17+t));
      }
      dc.strokeStyle='#d4f6ff';dc.lineWidth=.0016+.0012*(.5+.5*Math.sin(t*2+j));
      dc.globalAlpha=.42*a.light*Math.exp(-14*(x-a.x)**2)*(.56+.44*Math.sin(j*7+t*2.61));
      dc.stroke();
    }
  }
  function moonGlass(a) {
    dc.save();
    dc.beginPath();dc.ellipse(.46,.785,.329,.051,0,0,6.29);dc.clip();
    for(const r of a.rings){
      const age=a.time-r.t;
      for(let i=0;i<3;i++){
        const depth=age-.14*i;
        if(depth<0) continue;
        const radius=.015 + .31*depth, strength=a.light*r.gain*Math.exp(-1.67*depth)*(1-.22*i);
        dc.beginPath();dc.ellipse(r.x,.785,radius,radius*.163,0,0,6.29);
        dc.lineWidth=.0048;dc.globalAlpha=.39*strength;dc.strokeStyle='#132035';dc.stroke();
        dc.beginPath();dc.ellipse(r.x,.783,radius,radius*.163,0,0,6.29);
        dc.lineWidth=.00255;dc.globalAlpha=.88*strength;dc.strokeStyle='#e0f4ff';dc.stroke();
      }
    }
    // 왼쪽 달빛이 물결에 닿을 때만 짧게 길어진다.
    for(let j=0;j<10;j++){
      const y=.754+j*.0076, phase=Math.sin(j*5.87+a.time*3.85);
      const x=.307+phase*.014, span=.019+.018*(1-Math.abs(4.5-j)/5);
      dc.fillStyle='#e9f8ff';dc.globalAlpha=(.2+.13*phase)*a.light;
      dc.fillRect(x-span,y,span*2,.0026);
    }
    dc.restore();
  }
  // 2026-12-16 병을 비추는 창과 등. 곡면에 비친 창의 폭은 가장자리일수록 좁아진다.
  // 밝은 선을 유리 겉면에만 더해 안쪽에 든 재료와 실의 색을 그대로 둠.
  const mirror = el('canvas','jfacet'), mc = mirror.getContext('2d');
  const ref = { x:0, y:0, key:'' };
  mirror.setAttribute('aria-hidden','true');
  mirror.width = 600; mirror.height = 940;
  function shine(x,y,w,h,tint,power,angle=0) {
    mc.save();
    mc.translate(x,y); if (angle) mc.rotate(angle); mc.scale(w,h);
    const glow = mc.createRadialGradient(0,0,0,0,0,1);
    glow.addColorStop(0,tint); glow.addColorStop(.29,tint+'88'); glow.addColorStop(1,tint+'00');
    mc.fillStyle=glow; mc.globalAlpha=power; mc.fillRect(-1,-1,2,2); mc.restore();
  }
  function reflectGlass(jar, dt) {
    if (!mc || !jar?.low.src) return;
    const sensing = mode === 'jar' && !tagGrip ? hand.weight : 0;
    const x = reduce ? 0 : (P.x-.5)*.225 + (hand.x-.46)*sensing*.29;
    const y = reduce ? 0 : (.5-P.y)*.141 + (hand.y-.94)*sensing*.085;
    const follow = 1-Math.exp(-dt*12.5);
    ref.x += (x-ref.x)*follow; ref.y += (y-ref.y)*follow;
    const key=jar.wrap.dataset.id+':'+Math.round(ref.x*889)+':'+Math.round(ref.y*685)+':'+Math.round(tug*65);
    if (ref.key===key) return;
    ref.key=key;
    if (mirror.parentNode!==jar.body) jar.body.append(mirror);
    mc.clearRect(0,0,600,940);
    const a = ref.x*.5, b=ref.y*156, neck=275.4;
    // 입사각이 두 배로 바뀌는 원통. 어깨와 굽에서 곡률이 달라져 창틀이 살짝 휜다.
    function ribbon(theta, half, strength, color, y1=760) {
      const phi=theta+a, nx=Math.sin(phi), d=Math.cos(phi);
      const grad=mc.createLinearGradient(0,338,0,y1);
      grad.addColorStop(0,color+'00');grad.addColorStop(.104,color+'df');
      grad.addColorStop(.29,color);grad.addColorStop(.55,color+'d0');
      grad.addColorStop(.905,color+'69');grad.addColorStop(1,color+'00');
      mc.globalAlpha=strength*(1.13-d*.4);mc.fillStyle=grad;mc.beginPath();
      const edge=(side,r,k=1)=>neck+nx*r+d*side*half*k;
      mc.moveTo(edge(-1,180,.36),338+b*.23);
      mc.bezierCurveTo(edge(-1,181,.65),352,edge(-1,225),357,edge(-1,223),399);
      mc.quadraticCurveTo(edge(-1,226),512,edge(-1,221,.6),y1);
      mc.lineTo(edge(1,221,.6),y1);
      mc.quadraticCurveTo(edge(1,225),502,edge(1,223),399);
      mc.bezierCurveTo(edge(1,224),353,edge(1,188,.71),356,edge(1,180,.36),338+b*.23);
      mc.fill();mc.globalAlpha=1;
    }
    ribbon(-1.135,11,.289,'#dbe9f7',815);
    ribbon(-1.068,3,.39,'#e8f0ff',804);
    ribbon(-.968,21,.127,'#cee8ff',735);
    ribbon(-.818,7.4,.135,'#fff3da',751);
    ribbon(-.715,1.8,.252,'#ffefc8',720);
    ribbon(.893,16,.167,'#ffce8c',761);
    ribbon(1.061,3.9,.36,'#ffefca',760);
    ribbon(1.207,8.1,.23,'#ffe6bc',820);
    // 유백등 셋은 병 어깨에서 납작해지고 두꺼운 굽에서 다시 모인다.
    for(const [phi,scale] of [[-.94,.68],[-.274,.99],[.832,.82]]) {
      const r=phi+a*1.6, k=Math.sin(r), side=1-Math.abs(k)*.56;
      const x=neck+k*209, y=360-15*k*k+b*.61;
      shine(x,y,54*side,23,'#ffb461',scale*.33,k*.5);
      shine(x,y,18*side,6,'#fff2cc',scale*.88,k*.5);
      shine(x-1,y-.7,8*side,2.36,'#fffaea',scale,k*.5);
      const bx=neck+k*204, by=863-33*k*k+b*.16;
      shine(bx,by,52*side,10,'#ffc074',.36*scale,-k*.41);
      shine(bx,by-.5,31*side,2.58,'#fff1b0',.59*scale,-k*.41);
    }
    // 2겹 유리 입술. 끈은 이 아래에 걸려 있다.
    const edge=neck+Math.sin(-.63+a*2)*181;
    shine(edge,231+b*.21,18.5,26.3,'#cadffb',.56);
    shine(edge+3.1,231,3.15,17.8,'#fcf7e8',.92);
    shine(413+a*132,234,12,23,'#ffdda8',.46);
    shine(278+a*214,226,101,2,'#fff4cd',.42);
    if (tug>0) shine(neck,243,159,13,'#ffc466',Math.min(tug*.68,.7));
    shine(neck+Math.sin(-1.20+a)*222,718,5.6,113,'#ffc57c',.32);
    shine(neck+Math.sin(.99+a)*221,778,9.3,88,'#ffbc5e',.27);
  }

  function puff(on,h,dt) {
    const a=surface;
    if(!dc || (!on && !a.light)) return;
    const w=Math.min(840,Math.round(dust.clientWidth*Math.min(devicePixelRatio,1.55)));
    if(!w) return;
    if(dust.width!==w){dust.width=w;dust.height=Math.round(w*940/600);}
    dc.setTransform(w,0,0,w,0,0);
    dc.clearRect(0,0,1,1.57);
    if (!active || !a.id) return;
    a.time+=dt;
    a.light+=((on ? .38+.62*h:0)-a.light)*(1-Math.exp(-dt*(on?7.8:2.45)));
    if(!on && a.light<.009){a.light=0;a.pressed=a.on=false;a.rings.length=0;return;}
    const f=1-Math.exp(-dt*9);
    if(on){a.x+=(clamp(hand.x,.17,.74)-a.x)*f;a.y+=(clamp(hand.y,.63,1.35)-a.y)*f;}
    if(a.id==='pool'){
      const prev=a.lastRipple, pressed=hand.key || hand.touch!==null;
      if(on && (!a.on || (pressed&&!a.pressed) || (prev && a.time-prev.t>.21 && Math.abs(a.x-prev.x)>.091))) {
        a.lastRipple={x:clamp(hand.x,.19,.73),t:a.time,gain:pressed?1:.66};
        a.rings.push(a.lastRipple);
        if(a.rings.length>4) a.rings.shift();
      }
      a.pressed=pressed;
      moonGlass(a);
      if(a.rings.length && a.time-a.rings[0].t>1.9) a.rings.shift();
    } else if(a.id==='wave') waveGlass(a);
    else if(a.id==='moss') wetLeaves(a);
    else fibreLight(a,a.id==='cloud');
    a.on=on;
  }

  // ── ⑤ 떠오르는 순간 = 이름표 ──
  // 2026-12-14 순간 고르기와 이름표 쓰기를 한 화면으로 합침. 줄에 손이 가면 종이에 그 말이 옅게 비치고, 고르면 또렷하게 적히며 코르크로
  // 작업 중인 종이는 이 손님이 이 자리로 돌아오는 동안에만 보관한다.
  const drafts = new Map();
  // 2026-12-17 제안한 순간 또는 직접 적은 이름이 있어야 마개를 연다. 예전의 빈 종이는 다시 고른다.
  const hasName = text => /[^\s\p{Default_Ignorable_Code_Point}]/u.test(text || '');
  function askTag() {
    const s = SCENES[cur], m = memories[s.id], mine = tagOf(s.id), list = el('div', 'jmood');
    const own = el('div', 'jown'), lab = el('label', 'jtag'), inp = el('input'), count = el('span', 'jcount');
    const done = () => tie(inp.value.trim(), null), now = () => write(s, inp.isConnected ? inp.value.trim() : mine);
    // 2026-12-16 시연 기기에서 다른 손님의 이름표를 자동 완성 후보로 남기지 않음.
    inp.autocomplete = 'off'; inp.spellcheck = false; inp.required = true;
    inp.maxLength = 18; inp.placeholder = '예: ' + m.example; inp.enterKeyHint = 'done'; inp.setAttribute('aria-label', '이름표, 최대 18자'); count.setAttribute('aria-hidden', 'true');
    inp.oninput = () => { hang.disabled = !hasName(inp.value); drafts.set(s.id, inp.value); count.textContent = inp.value.length + ' / ' + inp.maxLength; now(); };
    // 한글을 조합하는 중의 Enter는 글자를 맺는 것이지 다 적었다는 뜻이 아님
    inp.onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); if (!e.repeat && hasName(inp.value)) act(done); } };
    const hang = btn('cta', '이름표 달기', done);
    // 누르는 동안 초점을 옮기지 않음: 휴대폰에서는 초점에 따라 입력 칸 자리가 바뀌므로(journey.css), 누르는 사이 단추가 움직여 눌림이 사라졌음
    hang.onmousedown = (e) => e.preventDefault();
    lab.append(inp, count); own.append(lab, hang);
    m.choices.forEach(([t], i) => {
      const b = btn('', t, () => tie(t, i));
      b.onpointerenter = b.onfocus = () => { if (!busy) write(s, t, true); };
      b.onpointerleave = b.onblur = () => { if (!busy) now(); };
      list.append(b);
    });
    const ask = btn('', '직접 적기', () => { ask.replaceWith(own); inp.oninput(); inp.focus({ preventScroll: true }); });
    list.append(ask);
    fill('', '어떤 순간이 떠오르세요?', [], list,
      btn('ghost', '← 병으로 돌아가기', () => turn('jar')));
    // 직접 적은 이름표를 다시 쓰러 온 경우에는 적어 둔 말이 든 칸부터 보임
    if (drafts.has(s.id) || (mine && !m.choices.some(([t]) => t === mine))) { inp.value = drafts.get(s.id) ?? mine; ask.replaceWith(own); inp.oninput(); }
    now();
  }
  // 확정한 이름을 종이에 잠시 보인 뒤 마개로 옮긴다.
  function tie(text, choice) {
    if (mode !== 'tag' || !hasName(text)) return;
    const s = SCENES[cur];
    drafts.delete(s.id);
    setTag(s.id, text, choice); write(s, text);
    lens.preload(s.id);
    if (!reduce) jars[s.id].paper.animate(
      [{ rotate: '0deg' }, { rotate: '-3.3deg', offset: .21 }, { rotate: '1.7deg', offset:.53 }, { rotate: '-.44deg', offset:.80 }, { rotate: '0deg' }],
      { duration: 925, easing:'ease-out' });
    rows().forEach((b, i) => b.classList.toggle('picked', i === choice));
    hold(650, () => turn('cork'));
  }

  // ── ⑥ 코르크 ──
  // 2026-12-16 마개를 짧게 두드리거나 위로 당긴다. 중간에 손을 놓으면 빛과 마개가 함께 돌아온다.
  let grab = null, prepared = null;
  // 2026-12-15 이름표를 고쳐 쓰거나 화면을 돌려도 늦게 도착한 앞 영상이 새 영상을 밀어내지 않게 함.
  function prepareDive(s) {
    const path = divePath(s);
    if (prepared?.path === path) return prepared.ready;
    const job = prepared = { path };
    const current = () => prepared === job && (mode === 'cork' || mode === 'enter');
    job.ready = diveOf(s).then(async (src) => {
      if (!src || !current()) return false;
      vC.pause();
      // 2026-12-15 일부 WebKit에서는 같은 MP4도 임시 주소로 주면 열지 못해 원래 주소로 한 번 더 시도함.
      if (await load(vC, src, false)) return true;
      return current() && load(vC, path, false);
    }).then((ok) => {
      if (!ok && prepared === job) prepared = null;
      return ok;
    });
    return job.ready;
  }
  function pull(k) {
    tug = k;
    if (cur > 0) jars[SCENES[cur].id].wrap.style.setProperty('--tug', k.toFixed(3));
  }
  const lens=createLens({root,U,gl,reduce,closeView,vC,firstFrame,
    ready:()=>mode==='enter' && vC.readyState>=2 && !vC.error});
  function askCork() {
    const s = SCENES[cur]; pull(0);
    jars[s.id].wrap.style.removeProperty('--twist');
    fill('', '코르크를 위로 당겨 보세요.', [], btn('cta', '병 열기', enter), btn('ghost', '이름표 다시 쓰기', () => turn('tag')));
    if (!reduce) { prepareDive(s); lens.preload(s.id); }
  }
  const point = (e) => {
    const r = holder.getBoundingClientRect();
    if (r.width) {
      focusGlass.x = (e.clientX - r.left) / r.width;
      focusGlass.y = (e.clientY - r.top) / r.width;
      aimGlass();
    }
  };
  // 병에서 한 번 더 조작할 곳은 진짜 종이 면이다. 왼쪽 유리와 마개는 예전처럼 누르고 쓸 수 있다.
  let tagGrip = null, swinging = null;
  const nearPaper = (e) => {
    if (busy || grab || flight || cur < 1 || !active || (mode !== 'jar' && mode !== 'cork')) return null;
    const paper = jars[SCENES[cur].id].paper;
    if (mode === 'cork') return e.target === paper ? paper : null;
    // point()가 계산한 병 좌표를 먼저 쓴다. 유리 중앙을 톡 쳐도 이름표가 열리지 않는다.
    if (e.target !== hit || hand.x < .499 || hand.x > .81 || hand.y < .55 || hand.y > 1.22) return null;
    const r = paper.getBoundingClientRect();
    const x = (e.clientX-r.left) / r.width, y = (e.clientY-r.top) / r.height;
    return x > .1 && x < .95 && y > .052 && y < .96 ? paper : null;
  };
  function dropPaper(stop = false) {
    const last = tagGrip;
    tagGrip = null;
    if (last?.target.hasPointerCapture(last.id)) last.target.releasePointerCapture(last.id);
    holder.classList.remove('at-paper','on-paper');
    if (stop && swinging) {
      swinging.paper.style.removeProperty('rotate');
      swinging = null;
    }
  }
  // 끈의 매듭을 축으로 움직인다. 잡고 있을 때는 손을 따르고 놓으면 조금씩 진폭이 줄어든다.
  function swayPaper(dt) {
    const a = swinging;
    if (!a) return;
    if (reduce || !active || cur !== a.scene || mode === 'enter') { dropPaper(true); return; }
    const goal = tagGrip?.lean || 0, tight = !!tagGrip;
    for (let left = dt; left > 0;) {
      const h = Math.min(1/120,left);
      a.v += ((goal-a.angle)*(tight ? 880 : 193) - a.v*(tight ? 43 : 7.5))*h;
      a.angle += a.v*h; left -= h;
    }
    if (!tight && Math.abs(a.v) < .19 && Math.abs(a.angle) < .024) {
      a.paper.style.removeProperty('rotate'); swinging = null;
    } else a.paper.style.rotate = a.angle.toFixed(2)+'deg';
  }
  holder.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button || tagGrip) return;
    const paper = nearPaper(e);
    if (!paper) return;
    const rect = paper.getBoundingClientRect();
    tagGrip = { id:e.pointerId, target:e.target, x:e.clientX, y:e.clientY, at:performance.now(),
      max:0, size:Math.max(36,rect.height), lean:-1.25, scene:cur, stage:mode };
    if (!reduce && swinging?.paper !== paper) swinging = {paper, scene:cur, angle:0, v:0};
    holder.classList.add('at-paper','on-paper');
    e.target.setPointerCapture(e.pointerId);
  });
  holder.addEventListener('pointermove', e => {
    if (!e.isPrimary) return;
    const g = tagGrip;
    if (!g) {
      if (!e.buttons && e.pointerType !== 'touch') holder.classList.toggle('at-paper', !!nearPaper(e));
      return;
    }
    if (g.id !== e.pointerId) return;
    const dx = e.clientX-g.x, dy = e.clientY-g.y;
    g.max = Math.max(g.max, Math.hypot(dx,dy));
    g.lean = clamp(-1.25 - dx/g.size*40, -12, 10);
  });
  holder.addEventListener('pointerup', e => {
    const g = tagGrip;
    if (!g || e.pointerId !== g.id) return;
    const moved = Math.max(g.max,Math.hypot(e.clientX-g.x,e.clientY-g.y));
    const choosePaper = moved <= (e.pointerType === 'mouse' ? 5 : 9) && performance.now()-g.at < 410;
    dropPaper();
    if (!choosePaper || busy || g.scene !== cur || g.stage !== mode || grab || !active) return;
    turn('tag');
  });
  holder.addEventListener('pointerleave', () => { if (!tagGrip) holder.classList.remove('at-paper'); });
  for (const t of ['lostpointercapture','pointercancel']) holder.addEventListener(t, e => {
    if (tagGrip?.id === e.pointerId) { P.down = false; dropPaper(); }
  });
  holder.addEventListener('touchstart', e => {
    if (e.target.classList.contains('jpaper')) e.stopPropagation();
  },{passive:true});
  watchWindow('resize', releaseHand);

  function releaseHand() {
    settleSwipe(true);
    dropPaper(true); P.down = false;
    hand.on = hand.key = false;
    hand.touch = null;
    hand.until = hand.flash = 0;
    if (grab) {
      const g = grab;
      grab = null;
      root.classList.remove('grab');
      g.wrap.style.setProperty('--tug', '0');
      g.wrap.style.removeProperty('--twist');
      tug = 0;
      if (hit.hasPointerCapture(g.id)) hit.releasePointerCapture(g.id);
    }
  }
  hit.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0 || busy || grab) return;
    finishFlight();
    if (mode === 'jar') {
      point(e); hand.on = true; hand.touch = e.pointerId;
      // 한 번 톡 건드린 손길도 사라지기 전까지 유리 위에 남긴다.
      hand.flash = performance.now() + 255; hand.until = hand.flash + 200;
    }
    if (mode !== 'cork') return;
    const wrap = jars[SCENES[cur].id].wrap;
    const travel = clamp(holder.getBoundingClientRect().width * .125, 40, 67);
    grab = { id: e.pointerId, x: e.clientX, y: e.clientY, dist: 0, travel, wrap, at: performance.now() };
    hit.setPointerCapture(e.pointerId);
    root.classList.add('grab');
    pull(.045);
  });
  hit.addEventListener('pointermove', (e) => {
    if (!e.isPrimary) return;
    if (mode === 'jar' && !busy) { point(e); hand.on = e.pointerType === 'mouse' || e.buttons > 0; }
    if (grab?.id !== e.pointerId || busy || mode !== 'cork') return;
    const dy = grab.y - e.clientY;
    grab.dist = Math.max(grab.dist, Math.hypot(e.clientX - grab.x, dy));
    const k = dy / grab.travel;
    // 2026-12-16 아직 목에 물려 있는 마개는 흔들리는 폭이 작다. 완전히 빠지면 애니메이션이 넘겨받음.
    if (!reduce) {
      const dx = (e.clientX - grab.x) / grab.travel;
      grab.wrap.style.setProperty('--twist', (Math.tanh(dx * 1.6) * (.17 + .83 * clamp(k))).toFixed(4));
    }
    const load=clamp(k,-.07,1);
    pull(reduce || load<=0 ? load : load*(.643+.357*load));
    if (k >= 1) enter();
  });
  const drop = (e) => {
    if (!e.isPrimary) return;
    if (e.type !== 'pointerup' || e.pointerType !== 'mouse') hand.on = false;
    if (hand.touch === e.pointerId) hand.touch = null;
    if (e.type === 'pointercancel') { P.down = false; hand.until = hand.flash = 0; }
    if (grab?.id !== e.pointerId) return;
    const g = grab, d = Math.max(g.dist, Math.hypot(e.clientX - g.x, e.clientY - g.y));
    const tap = d <= (e.pointerType === 'mouse' ? 5 : 8) && performance.now() - g.at < 520;
    if (e.type === 'pointerup' && mode === 'cork' && !busy && (tap || g.y - e.clientY >= g.travel)) enter();
    else releaseHand();
  };
  ['pointerup', 'pointercancel', 'pointerleave', 'lostpointercapture'].forEach((t) => hit.addEventListener(t, drop));
  watchWindow('pointerup', (e) => { if (hand.touch === e.pointerId) hand.touch = null; });
  watchWindow('blur', releaseHand);
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseHand(); }, {signal:events.signal});
  // 병 위에서 시작한 쓸기는 병을 만지는 것이지 다음 병으로 넘기는 것이 아님
  hit.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
  // 질문에서 병을 누르면 켜진 줄을 고른 것과 같음. 병 화면에서 보조 기기로 누르면(detail 0) 저절로 데워짐
  hit.addEventListener('click',e=>{if(!busy && mode==='jar' && !e.detail)selfWarm();});

  // 2026-12-16 코르크의 남은 길이와 손의 비틀림을 기억한다. 탭으로 열어도 마개가 물린 동안 힘을 모은다.
  function uncork(cap,seal) {
    const {turn,k,transform}=seal;
    const sign=turn<-.07 ? -1 : 1;
    const twist=sign*(2.6+Math.abs(turn)*3.5);
    const waitForSeal=.386-.276*k;
    const lift=(x,y,angle)=>'translate('+x+'%,'+y+'%) rotate('+angle+'deg)';
    const timing={duration:844-148*k,easing:'linear',fill:'forwards'};
    // 2026-12-17 손을 놓은 위치는 CSS 안에서 이미 들린 높이다. 그보다 아래인 공통 키로 되돌아가지 않는다.
    const raised=7.07*k*(.58+.42*k), lip=6.82+1.32*k;
    const start=waitForSeal*(.681-.144*k);
    const gripLift=raised+(lip-raised)*(.204+.149*k);
    const finalAngle=mix(4.35*turn,twist,.51);
    cap.animate([
      {transform,opacity:1,easing:'cubic-bezier(.29,0,.3,1)'},
      {transform:lift(1.01*turn+sign*.085,-gripLift,finalAngle),offset:start,easing:'cubic-bezier(.51,.1,.71,.63)'},
      {transform:lift(1.04*turn+sign*.27,-lip,twist),offset:waitForSeal,easing:'cubic-bezier(.13,.66,.28,1)'},
      {transform:lift(2.73*sign,-14.36,twist*1.43),offset:waitForSeal+.222,easing:'cubic-bezier(.31,.12,.42,.9)'},
      {transform:lift(4.86*sign,-16.7,twist*1.61),offset:waitForSeal+.353,opacity:1,easing:'ease-in'},
      {transform:lift(19*sign,-30.8,twist*3.4),opacity:0}
    ],timing);
    // 손목에 걸리던 힘이 풀리면 병은 아주 조금 아래로, 시선은 노출된 유리 테두리로 향한다.
    const release=waitForSeal*timing.duration;
    const at=(x,y,angle,scale)=>({transformOrigin:'46% 23%',
      transform:'translate('+x+'px,'+y+'px) rotate('+angle+'deg) scale('+scale+')'});
    const dip=Math.min(11,innerHeight*.012);
    closeView.animate([
      at(0,0,0,1),
      {...at(-sign*1.4,dip,.33*sign,.988),offset:.128,easing:'ease-out'},
      {...at(sign*.95,-dip*.24,-.095*sign,1.005),offset:.292,easing:'ease-in-out'},
      at(0,-dip*.5,0,1.122)
    ],{delay:release,duration:692,fill:'forwards'});
  }

  // ── ⑦ 들어가는 길 ──
  // 2026-12-17 코르크가 빠지면 실제 유리의 안쪽 타원으로 풍경을 잇고 영상과 풍경의 구도가 일치하면 걷는다.
  // onPick을 부른 뒤에는 뒤에서 촉감 공간의 모델과 셰이더를 준비하느라 메인 스레드가 1초 넘게 여러 번 멈추므로, 그때부터 움직이는 것은 브라우저가 따로 그리는 <video>와 transform·opacity뿐이어야 함
  let skip = null;
  // 박자는 시계(setTimeout)가 아니라 실제로 그려진 화면을 기준으로 셈: 컴퓨터가 바빠 몇 초 동안 화면을 못 그리면, 그사이 시계만 흘러 빛이 번지는 장면 없이 병에서 촉감 공간으로 툭 넘어갔음
  const beat = (ms) => root.animate(null, ms).finished;
  async function enter() {
    if (busy || mode !== 'cork') return;
    drafts.clear();
    dropPaper(true);
    const s = SCENES[cur], { cap, paper } = jars[s.id], box = holder.getBoundingClientRect(), zoom = box.width / holder.offsetWidth;
    const seal={transform:getComputedStyle(cap).transform,k:clamp(tug),
      turn:Number(jars[s.id].wrap.style.getPropertyValue('--twist')||0)};
    root.classList.toggle('tap-open',seal.k<.21);
    let hurry = false;
    const skipped = new Promise((r) => { skip = r; }).then(() => { hurry = true; line.classList.remove('on'); vC.playbackRate = 4; });
    busy = true; queued = null; tok++; bgTok++; grab = null; root.classList.remove('grab');
    document.activeElement?.blur(); jc.inert = true; jc.classList.add('out');
    mode = root.dataset.mode = root.dataset.cam = 'enter';
    line.textContent = memories[s.id].arrive;
    // 이름표를 병에 달린 종이와 똑같은 자리·크기로 만들고 종이는 숨김. flyFrom은 기울어진 종이를 감싼 바깥 상자로 자리를 재므로, 종이(4도)와 이름표(-2.5도)의 기울기가 달라 생기는 차이를 미리 고친 상자를 넘김
    const a = paper.getBoundingClientRect(), tag = nametag(s.id, kinds[s.k].name), b = tag.getBoundingClientRect();
    const w = b.width * zoom * paper.offsetWidth / tag.offsetWidth, half = paper.offsetHeight * zoom / 2, tilt = 4 * Math.PI / 180;
    const fly = flyFrom(tag, {
      width: w,
      left: b.left + b.width / 2 - w / 2 + a.left + a.width / 2 + half * Math.sin(tilt) - tag.offsetLeft - tag.offsetWidth / 2,
      top: b.top + a.top + a.height / 2 - half * Math.cos(tilt) - tag.offsetTop,
    });
    if (reduce) {
      // 움직임 줄이기: 따뜻한 빛이 가만히 덮이고, 촉감 공간이 열리면 영상이 있을 때와 같이 site.js가 reveal()로 걷음. 이름표는 날지 않고 제자리에 옅게 떠오름
      tag.animate({ opacity: [0, 1] }, 300); root.classList.add('calm'); line.classList.add('on');
      document.documentElement.classList.add('mori-handoff'); cancelAnimationFrame(raf);
      return onPick?.(s.k, { video: Promise.race([wait(560), skipped]) });
    }
    paper.style.visibility = 'hidden';
    document.documentElement.classList.add('mori-handoff');
    // 2026-12-17 먼저 마개 끝이 유리에서 떨어지고, 그 다음 끈과 종이가 풀린다.
    const release=(.386-.276*seal.k)*(844-148*seal.k);
    fly.effect.updateTiming({delay:Math.min(475,296+release*.47),duration:1150,fill:'backwards'});
    glow.style.setProperty('--mx',box.left+box.width*.46+'px');
    glow.style.setProperty('--my',box.top+box.height*.23172+'px');
    uncork(cap,seal);pull(1);root.classList.add('peering');
    beat(685).then(()=>{if(!hurry)line.classList.add('on');});
    const read=beat(1370);
    const [video]=await Promise.all([Promise.race([prepareDive(s),wait(1270)]),beat(453+release*.51)]);
    // 2026-12-17 마개가 빠질 때 기기를 돌려도 준비한 같은 풍경을 쓴다. 유리와 실제 카메라 양쪽에서 같은 구도로 자른다.
    let diving=!!(video && s.dive.includes(prepared?.path) && vC.readyState>=2 && !vC.error);
    const lensPass=diving && await lens.cross(s.id,seal,()=>hurry).catch(()=>false);
    if(!lensPass && diving) {
      vC.playbackRate=hurry?4:1;
      diving=!!await Promise.race([firstFrame(vC),wait(760)]);
    }
    // 2026-12-17 영상 재생이 막힌 기기에서는 같은 촉감 풍경을 미리 찍은 가벼운 정지 화면으로 잇는다.
    // 입구를 향해 고개를 기울이는 중에 화면을 돌려도 그때의 입구를 다시 찾는다.
    const mouth=()=>{
      const p=closeView.getBoundingClientRect();
      root.style.setProperty('--mouth-x',p.left+p.width*.46+'px');
      root.style.setProperty('--mouth-y',p.top+p.height*.23172+'px');
    };
    let over=null, filmAspect=0;
    async function still() {
      const shot=new Image();
      shot.alt='';shot.className='jsrc jrest';shot.setAttribute('aria-hidden','true');
      shot.src='img/light/'+s.id+(innerWidth<innerHeight?'-tall':'')+'.jpg';
      const could=await Promise.race([shot.decode().then(()=>true,()=>false),wait(446)]);
      if (!could || !shot.naturalHeight || !root.isConnected || freed) return false;
      mouth();
      filmAspect=shot.naturalWidth/shot.naturalHeight;
      root.insertBefore(shot,vC);shot.classList.add('show');
      root.classList.add('direct-dive','dive','jstill');
      return true;
    }
    if(diving&&vC.readyState>=2&&!vC.error){
      if(!lensPass)mouth();
      filmAspect=vC.videoWidth/vC.videoHeight;
      root.classList.toggle('direct-dive',!lensPass);
      vC.classList.add('show');root.classList.add('dive');
      if (!vC.ended) {
        // 일시 정지·코덱 오류 때도 마지막 그림을 보존한다. 경량판과 3D판 모두 대기 시간을 제한한다.
        const remaining=Number.isFinite(vC.duration)?Math.max(0,vC.duration-vC.currentTime):3;
        over=Promise.race([ended(vC,()=>{}),wait(Math.min(6400,1430+remaining*1080))]);
      }
      if(!lensPass)await beat(hurry?150:580);
    }else{
      // 오프라인·재생 제한 시에도 유리 입구를 향해 움직이고 실제 풍경을 준비한다.
      vC.pause();
      if(!await still())root.classList.add('near-fade');
      await beat(hurry?130:638);
    }
    cancelAnimationFrame(raf);
    // 화면 전체가 채워진 뒤에만 3D 풍경의 무거운 준비를 시작한다.
    await Promise.race([new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))),wait(144)]);
    onPick?.(s.k,{video:Promise.all([Promise.race([read,skipped]),over]),filmAspect});
  }
  // 글이 뜬 뒤에 새로 누를 때만 건너뜀: 코르크를 당기던 손을 떼거나 '병 열기'를 잇달아 두 번 누른 것은 건너뛰기가 아님
  const hasten = () => { if (mode === 'enter' && line.classList.contains('on')) skip(); };
  root.addEventListener('pointerdown', hasten);

  const SAY = { mood: askMood, rack: rackUI, jar: tellJar, tag: askTag, cork: askCork };
  watchWindow('keydown', (e) => {
    if (!active || e.isComposing || e.keyCode === 229 || e.ctrlKey || e.altKey || e.metaKey) return;
    const { key } = e, on = e.target.closest?.('button,a,[role=button]');
    const arrow = { ArrowDown: 1, ArrowRight: 1, PageDown: 1, ArrowUp: -1, ArrowLeft: -1, PageUp: -1 }[key];
    const run = (fn) => { const m = mode; e.preventDefault(); if (!e.repeat) act(() => { if (mode === m) fn(); }); };
    if (mode==='unfold') {
      if (key==='Escape'&&!e.repeat){e.preventDefault();exit();}
      return;
    }
    if (mode==='walk' || mode==='take' || mode==='replace') {
      if (key==='Escape' && !e.repeat) { e.preventDefault(); exit(); }
      if ((key==='Enter' || key===' ') && mode==='walk' && !e.repeat) { e.preventDefault(); aisle?.skip(); }
      return;
    }
    if (grabShelf && key==='Escape') {e.preventDefault();dropShelf();return;}
    if(mode==='rack'){
      if(key==='Escape') return run(question);
      if(arrow)return run(()=>lookBeside(aisle.k+arrow));
      if((key==='Enter'||key===' ') && (!on||on===handle))return run(liftSelected);
      return;
    }
    if (mode === 'enter') { if (key === 'Enter' && !on && !e.repeat) hasten(); return; }
    if (key === 'Escape') return run({ mood: exit, jar: fromCounter===cur ? exit : () => go(0), tag: () => turn('jar'), cork: () => turn('tag') }[mode] || (() => {}));
    if (e.target.closest?.('input')) return;
    if (arrow && (mode === 'mood' || mode === 'tag')) {
      // 질문과 이름표에서는 방향키로 줄 사이를 옮김. 초점이 아직 없으면 지금 켜진 줄에서 시작
      const list=rows(), at=list.indexOf(document.activeElement), from=at<0 && mode==='mood' ? (arrow>0?-1:list.length):at;
      e.preventDefault();
      list[Math.max(0, Math.min(list.length - 1, from + arrow))]?.focus({ preventScroll: true });
    } else if (mode === 'jar') {
      if (arrow) run(() => step(arrow));
      else if (key === ' ' && (!on || on === hit)) { e.preventDefault(); hand.key = true; }
      else if (key === 'Enter' && on === hit) selfWarm();
      else if (key === 'Enter' && !on && !jc.inert) run(openJar);
    } else if (mode === 'cork' && (key === 'ArrowUp' || key === 'Enter' && !on && !jc.inert)) run(enter);
  });
  watchWindow('keyup', (e) => { if (e.key === ' ') hand.key = false; });
  // 질문에서 위로 가면 홀로 나감. 아래로는 갈 곳이 없으니(골라야 넘어감) 줄 목록이 살짝 들썩이기만 함
  gesture((dir) => act(() => { if (mode === 'jar') step(dir); else if (mode === 'mood') { if (dir < 0) exit(); else bump(dir); } }), () => active && (mode === 'jar' || mode === 'mood'), (e) => busy && e.type === 'wheel', events.signal);

  // 2026-12-05 처음 덮개를 올릴 때 화면이 0.13~0.17초 멈추던 것: 여정 화면 층이 처음 화면에 합성되는 순간의 비용이었음
  // (헤드리스 녹화에서 rAF 간격으로 확인. 일찍 보이게 하면 멈춤도 그쪽으로 옮겨 감). 페이지를 불러올 때 잠깐 거의 투명하게 보이게(.warm) 두어 미리 치름.
  // 한 번 치르면 다시 숨겨도 남아서, 카운터를 누른 뒤엔 멈추지 않음
  // 2026-12-14 병의 빛·가루·흐림도 그래픽 카드가 처음 그릴 때마다 프로그램을 새로 만드느라, 질문이 뜰 때 0.3초, 병에 처음 손을 댈 때 1초 가까이 멈췄음.
  // 그래서 두 병에 모두 켠 채(journey.css의 .warm) 병 자리 넷을 0.4초씩 실제처럼 지나가게 해 둠. 끝 자리(jar)는 처음 자리와 같음
  async function warmUp() {
    const { wrap, low, top } = jars[SCENES[1].id];
    root.classList.add('warm'); loadImages();
    // 2026-12-17 처음 유리가 손으로 건너올 때 한꺼번에 시작하던 반사와 영상의 재질을 먼저 그린다.
    if (gl) {
      U.tA.value=tex.get(front); U.tB.value=tex.get(back); U.tC.value=tex.get(vC);
    }
    reflectGlass(jars[SCENES[1].id],.016);
    gl?.renderer.render(gl.scene, gl.cam);
    await Promise.race([Promise.allSettled([low.decode(), top.decode()]), wait(5000)]);
    if (!active && !events.signal.aborted) {
      wrap.append(dust);
      for (let i = 0; i < 32 && !active && !events.signal.aborted; i++) {
        if (i % 8 === 0) { root.dataset.cam = ['mood', 'tag', 'cork', 'jar'][i / 8]; jar(1 + i / 8 % 2); }
        puff(true, 0.6, 0.05); await wait(50);
      }
      if (!active) { dust.remove(); jar(0, false); }
    }
    root.classList.remove('warm');
  }
  warmUp();

  let freed=false;
  function destroy() {
    if (freed) return;
    freed=true;stop();
    art?.dispose();lens.dispose();
    // 2026-12-15 병을 둘러보며 받은 영상은 촉감 화면에 닿으면 더 쓰지 않음.
    clothObserver.disconnect();
    events.abort();
    dust.width = dust.height = 1;
    for (const pending of dives.values()) pending.then((src) => { if (src) URL.revokeObjectURL(src); });
    dives.clear();
    document.documentElement.classList.remove('mori-handoff', 'mori-arrive');
    tex.forEach(t=>t.dispose());
    root.remove();
    if (gl) { gl.renderer.dispose(); gl.renderer.forceContextLoss(); }
    for (const v of [vA,vB,vC]) { v.removeAttribute('src'); v.load(); }
  }
  // 2026-12-04 들어가는 길이 끝나고 뒤의 촉감 공간도 다 열리면(site.js) 여정 화면을 걷고 치움. 영상 끝 장면 = 촉감 공간 첫 화면이라 그대로 이어져 보임
  async function reveal() {
    // 2026-12-04 숨겨 뒀던 촉감 화면의 글·버튼은 툭 켜지지 않고 0.3초에 걸쳐 나타남(touch.css의 .mori-arrive, sol 3차 검토)
    document.documentElement.classList.replace('mori-handoff', 'mori-arrive');
    root.classList.remove('on'); line.classList.remove('on');
    await wait(850);
    destroy();
  }

  return {
    open,
    prime,
    indexOf: (k) => SCENES.findIndex((s) => s.k === k),
    get active() { return active; },
    get disposed() { return freed; },
    destroy,
    reveal,
  };
}
