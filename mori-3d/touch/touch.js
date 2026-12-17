// mori · 병을 열어 만져 보기 (three.js)
// 가게 3D(store.js)의 화면과 카메라를 이어 쓰고, 가게를 내린 자리에 고른 병의 풍경(이끼·파도·이불·구름·물)을 펼침.
// 손이 지나간 자리는 자국 버퍼에 남고, 만진 만큼 장면이 달라지다 끝에 크게 바뀌고, 이름표가 내려와 뒤집히면 편지가 됨.
// 2026-12-14 12/7 교수 피드백에 맞춘 전체 수정: 안내·진행·편지를 새로 짬(아래 '이야기'). 병을 기계에 올려 쏟고 가게가 녹아 사라지던 예전 연출은
// 들어가는 영상 뒤에 가려 보이지 않는데도 준비에 10초 넘게 걸려서 걷어 냄
import * as THREE from 'three';
import * as S from '../store.js';
import { memories, keep, letterOf, markOpened, tagOf } from '../memory.js';
import { createAfterglow } from './afterglow.js';
import { nametag, penMark, stitch } from '../nametag.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { atmosphere, summerSea, rainGrove, highAir, roomLight } from './landscapes.js';

import { contour, createTide, beachOffset } from './shore.js';
import { codec, response } from './response.js';
import { visitScene } from '../scene-visit.js';
import { plantMat } from './fronds.js';
import { holdLetter } from '../well.js';
import { createFoley } from './foley.js';

import { lakeMotion, lakeField } from './pond.js';
// 2026-12-17 이 모듈은 한 번만 읽고 병을 바꿀 때마다 별도의 풍경과 입력을 만든다.
export function mountTouch(css,onReturn,filmAspect) {
const room = visitScene(S.X);
const X = S.X, { scene, camera, renderer, cam, tween, jars, TOP, GLSL } = X;
const $ = (s) => document.querySelector(s);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ── 어떤 촉감인지: 주소의 ?k= (없으면 구름) ────────────────────────────────
const KQ = new URLSearchParams(location.search).get('k'), WAVE = KQ === 'wave', MOSS = KQ === 'moss', BLANKET = KQ === 'blanket', POOL = KQ === 'pool';
const KIND = WAVE ? 1 : MOSS ? 4 : BLANKET ? 2 : POOL ? 5 : 3, J = jars[KIND], KD = S.KINDS[KIND];
const KNAME = { 1: 'wave', 2: 'blanket', 3: 'cloud', 4: 'moss', 5: 'pool' }[KIND], M = memories[KNAME];
document.title = `mori · ${KD.name}`;

// ── 화면의 글과 단추 ───────────────────────────────────────────────────
// 2026-12-14 남기는 것: 로고, 소리, 이름표, 안내 한 줄, 조용한 단추 셋. 위쪽 병 목록·진행 단계·번호와 제목은 뺌(만지는 데만 눈이 가게)
$('#bar').outerHTML = '<header id="bar"><a href="./" class="mark" aria-label="mori, 이름표를 비우고 처음으로" title="이름표를 비우고 처음으로">mori</a><button id="mute" type="button" aria-pressed="false">소리 끄기</button></header>';
$('main').innerHTML = '<p id="guide" role="status"></p><p id="press" aria-hidden="true"></p>'
  + '<div id="tools"><button id="again" type="button">← 병으로 돌아가기</button><button id="skip" type="button" hidden>편지 먼저 읽기</button>'
  + '<button id="auto" type="button" aria-pressed="false">자동으로 만지기</button><button id="view" type="button" aria-pressed="false">위에서 보기</button></div>'
  + '<section id="letter" tabindex="-1" aria-label="병이 건네는 편지" hidden><div class="paper"><span class="origin"></span><h2></h2><p></p><small>이 병이 건네는 말</small><b></b></div>'
  + '<div class="acts"><button id="home" class="cta" type="button">가게에 병 돌려놓기</button><button id="more" type="button">조금 더 만지기</button></div></section>';
$('#gl').insertAdjacentHTML('afterend', '<svg id="drop" width="40" height="40" viewBox="-20 -20 40 40" aria-hidden="true"><path class="halo" d="M0-11C4-5 7-1 7 3A7 7 0 0 1-7 3C-7-1-4-5 0-11Z"/><path class="b" d="M0-11C4-5 7-1 7 3A7 7 0 0 1-7 3C-7-1-4-5 0-11Z"/><circle class="tip" cx="0" cy="3" r="5.2" fill="none" stroke="none"/></svg>');
document.body.className = '';
const body = document.body, root = document.documentElement, canvas = $('#gl'), guide = $('#guide'), pressEl = $('#press'), letter = $('#letter');
const skipBtn = $('#skip'), autoBtn = $('#auto'), viewBtn = $('#view'), muteBtn = $('#mute'), tagEl = nametag(KNAME, KD.name);
// 2026-12-16 병에서 날아온 종이와 마지막 손길을 같은 빛으로 이음.
const trace = createAfterglow(KNAME, tagEl);
canvas.tabIndex = 0; canvas.setAttribute('role', 'application');
canvas.setAttribute('aria-label', `${KD.name}. 화살표로 손을 옮기고, 스페이스를 누르고 있으면 만져져요.`);

// ── 장면마다 다른 것 ───────────────────────────────────────────────────
// 아래 장면별 구역에서 Object.assign(SCENE, …)으로 채움. 여기 적힌 것이 기본값
//   spot        처음 손을 올려 볼 자리(화면 비율). 손가락 화면에서는 여기에 동그라미가 뜸
//   pace(dt,d)  이번 프레임을 몇 초 만진 것으로 칠지. d = 손이 움직인 거리(m). 누르면 그대로, 움직이기만 하면 절반, 가만히 둔 마우스는 세지 않음
//   seen(i)     i번째 다음 안내(1, 2)나 절정(3)으로 넘어가도 되는지. 글은 사건 뒤에 와야 하므로 장면에서 그 일이 보인 다음 true
//   step(dt,time,on)  매 프레임(on: 손이 닿아 있음)
//   climax()    절정 연출(글과 단추가 모두 사라진 동안). 끝나면 한 줄과 편지가 이어짐. 길이는 4~9초
//   rest()      편지를 닫고 더 만질 때 장면을 만질 수 있는 상태로
//   hand(t)     '자동으로 만지기'의 손 [가로, 세로(화면 비율), 누름]
const loads = [];                                      // 그리기 전에 기다릴 파일(모델·사진)의 약속을 장면마다 여기에 넣음
const SCENE = {
  spot: [0.54, 0.68],
  pace: (dt, d) => (pressed ? dt : d > 0.0005 ? dt * 0.5 : 0),
  seen: () => true,
  step() {},
  climax: () => tween(calm ? 1 : 4, (k) => { seaU.uEnd.value = k; }),
  rest() {},
  hand: (t) => [0.54 + 0.2 * Math.sin(t * 0.9), 0.68 + 0.06 * Math.sin(t * 1.7), true],
};

// ── 가게를 내리고 카메라를 풍경 앞에 둠 ─────────────────────────────────
// 2026-12-07 풍경용 셰이더가 뒤에서 다 준비될 때까지(맨 아래 warm) 그리기를 멈춰 둠: 준비 전에 그리면 그 순간 화면이 통째로 멈춤
S.setActive(false); S.setMode('tour'); S.place(KIND);
const jp = X.dockTop();                                // 풍경의 가운데(예전에 병이 놓이던 자리)
scene.children.slice().forEach((o) => scene.remove(o));   // 2026-12-14 가게 전체를 숨기지 않고 장면에서 뺌: 안 보이는 재질까지 다시 컴파일하느라 오래 걸렸음
const things = new THREE.Group(); scene.add(things);     // 파일로 불러오는 물건(바위·유목·베개)을 담는 묶음
X.setAO(false); X.sway = 0.05;
const base = () => { const k = THREE.MathUtils.clamp(((X.landing?.aspect ?? camera.aspect) - 0.7) / 0.9, 0, 1);   // 넓은 화면일수록 오른쪽을 봄
  return { p: V(jp.x + 0.04 + 0.38 * k, jp.y + 0.5, jp.z + 1.22), t: V(jp.x + 0.06 + 0.44 * k, jp.y + 0.22, jp.z - 0.7) }; };   // 위쪽에 원경이 들어오게 조금 들어 올림
// 절정에서 카메라를 움직일 때는 lean(자리 p, 바라보는 곳 t에 더하는 값)만 바꿈 → 창 크기가 바뀌어도 튀지 않음
const lean = { p: V(0, 0, 0), t: V(0, 0, 0) };
const P_SEA = () => { const B = (SCENE.base || base)(); B.p.add(lean.p); B.t.add(lean.t); return B; };
const setCam = (P) => { cam.p.copy(P.p); cam.t.copy(P.t); };
function leanTo(p, t, sec, ease) {
  const p0 = lean.p.clone(), t0 = lean.t.clone();
  return tween(calm ? 0.01 : sec, (k) => { lean.p.lerpVectors(p0, p, k); lean.t.lerpVectors(t0, t, k); setCam(P_SEA()); }, ease);
}

// ── 자국 버퍼: 구름 바다 위 6m 정사각형, 손이 지나간 깊이를 0~1로 저장 ──
const SEA_Y = TOP + 0.03, TR = BLANKET ? 2.6 : WAVE || MOSS ? 5 : 6, TN = WAVE ? 1536 : MOSS ? 1024 : 768;   // 모래는 손가락 굵기 홈이 보이게 더 촘촘히(한 칸 약 3mm), 이끼는 약 5mm
// 2026-12-17 장면의 시점과 소리, 도달 거리는 이 파일, 해안별 속도와 거품은 shore.js.
const WAVE_FN=WAVE ? contour : '';
const BED = { x: jp.x + 0.42, z: jp.z };               // 이불 장면: 침대의 가운데(가로), 손이 닿는 이불의 가운데(세로). 머리맡은 z가 작은 쪽
const Fc = BLANKET ? new THREE.Vector2(BED.x, BED.z - 0.05) : new THREE.Vector2(jp.x + 0.5, jp.z - 0.5); // 버퍼의 가운데(카메라가 내려다보는 곳)
const half = renderer.capabilities.isWebGL2 && renderer.extensions.has('EXT_color_buffer_float');
const mkRT = () => room.buffer(TN, TN, { type: half ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
let rtA = mkRT(), rtB = mkRT();
// 2026-12-17 각 재료의 자국과 속도가 저장되는 방법은 response.js에 있다.
const transfer=codec(KNAME,half);
// 2026-12-17 해변에서는 R 파인 깊이, G 양옆에 밀린 모래, B 첫 파도 전의 자국, A 잠시 밝아지는 가장자리.
// 손으로 물을 그리지 않는다. 물기와 포말은 실제 물끝이 지나가는 shore.js 한 곳에서만 만든다.
const tU = { uPrev: { value: rtA.texture }, uA: { value: new THREE.Vector2(9, 9) }, uB: { value: new THREE.Vector2(9, 9) }, uVel: { value: new THREE.Vector2() }, uStr: { value: 0 }, uRad: { value: 0.015 }, uK: { value: 1 }, uDecay: { value: 1 }, uVDecay: { value: 1 },
  uTime: { value: 0 }, uZ0: { value: Fc.y - 1.7 } };   // 물가 선: 병에서 2.2m 앞(앞쪽에 마른 모래가 보이게)
const tScene = room.pass(), tCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
tScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  uniforms: tU,
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: GLSL + WAVE_FN + transfer + /* glsl */`
    uniform sampler2D uPrev;uniform vec2 uA,uB,uVel;uniform float uStr,uRad,uK,uDecay,uVDecay,uTime;varying vec2 vUv;
    float seg(vec2 p,vec2 a,vec2 b){vec2 pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/max(dot(ba,ba),1e-9),0.,1.);return length(pa-ba*h);}
    void main(){
      ${WAVE ? `{
      vec2 p=vec2(${Fc.x},${Fc.y})+(vUv-.5)*${TR}.;
      vec4 c=texture2D(uPrev,vUv)*uDecay;
      float s=p.y-shoreZ(p.x),dry=s-frontAt(p.x);
      float wash=1.-smoothstep(-.014,.003,dry);
      float r=c.r*exp(-.118*uK*wash);
      float rim=c.g*exp(-.174*uK*wash);
      float light=max(0.,c.a*exp(-.029*uK)-.00045*uK)*(1.-wash);
      float b=c.b;
      // 2026-12-17 두 번째 물결이 지나면 흐려진 모래 결로만 처음 쓴 선이 돌아온다.
      // '조금 더 만지기'에서 새로 그은 획은 이 기억에 들어가지 않는다.
      if(uBack>0. && b>.003 && dry>0.){
        float exposed=smoothstep(.0,.23,dry);
        r+=max(0.,b*.43*uBack-r)*exposed*(1.-exp(-.112*uK));
      }
      if(uStr>.0 && dry>-.002){
        vec2 ba=uB-uA, rel=vUv-uA;
        float along=clamp(dot(rel,ba)/max(dot(ba,ba),1.e-10),0.,1.);
        vec2 v=rel-ba*along;
        float m=length(v)/uRad;
        if(m<3.1){
          // 2026-12-17 밀려난 작은 덩어리는 바닥의 같은 자리에 남는다. 선을 여러 번 긁어도 둑은 끝없이 자라지 않는다.
          float grit=vnoise(p*133.+1.32*vnoise(p*50.));
          float hard=vnoise(p*31.6);
          float w=m*(.878+.142*hard+.109*grit);
          float contact=uStr*smoothstep(.0,.047,dry);
          float trench=contact*(1.-smoothstep(.18,1.42,w))*(.88+.12*grit);
          float bank=exp(-pow(abs(w-1.37)*3.45,2.))*(.21+.84*grit+.18*hard);
          float edge=smoothstep(.13,.75,grit*.72+hard*.28);
          rim=max(rim*(1.-trench),contact*bank*mix(.17,.53,edge));
          r=max(r,trench);
          if(uBack==0.)b=max(b,trench);
          light=max(light,contact*exp(-.57*m*m)*(.41+.59*hard));
        }
      }
      gl_FragColor=vec4(r,rim,b,light);return;}` : ''}
      ${response(KNAME,TR,TN,calm,half)}
    }`,
})));

// ── 구름 바다 ───────────────────────────────────────────────────────
// 손이 닿는 가운데는 촘촘하고 멀어질수록 성긴 격자(지평선까지 덮음)
const seaGeo = (() => {
  const n = 340, pos = new Float32Array((n + 1) * (n + 1) * 3), idx = [];
  const w = (u) => Math.sign(u) * (0.9 * Math.abs(u) + 54 * Math.pow(Math.abs(u), 4));
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const o = (j * (n + 1) + i) * 3;
    pos[o] = BLANKET ? BED.x + 1.14 * (i / n * 2 - 1) : Fc.x + w(i / n * 2 - 1); pos[o + 1] = SEA_Y;
    pos[o + 2] = BLANKET ? BED.z + 0.16 + 1.19 * (j / n * 2 - 1) : Fc.y + w(j / n * 2 - 1);   // 이불은 침대 크기만큼만 고르게 촘촘히
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
  return g;
})();
const MOON = MOSS ? 'normalize(vec3(-.188,.51,-.84))' :
  WAVE ? 'normalize(vec3(.159,.061,-.986))' : 'normalize(vec3(.17,.115,-.98))';        // 달 방향: 정면에서 오른쪽으로 10도, 지평선 위 6.5도(막 떠오른 달)
const place=atmosphere(KNAME,room);
if (place.ready) loads.push(place.ready);
const seaU = {
  ...place.uniforms,
  uTrail: { value: rtA.texture }, uTime: { value: 0 },
  uGift: { value: 0 }, uEnd: { value: 0 },                          // 만진 만큼 0→1(천천히 따라감), 절정에서 0→1. 장면마다 이 둘로 달라짐
  uJar: { value: new THREE.Vector2(jp.x, jp.z) }, uFc: { value: Fc }, uTR: { value: TR },
  uWell: { value: new THREE.Vector2(jp.x - 0.45, jp.z - 0.07) },   // 따뜻한 빛이 올라오는 자리(홈과 받침 사이)
  uLeaf: { value: null }, uPeb: { value: null }, uPebH: { value: null },   // Fab(Megascans) 바닥 사진: 젖은 낙엽, 해변 자갈과 그 높이
  uMossC: { value: null }, uMossN: { value: null }, uStoneC: { value: null }, uStoneN: { value: null },   // 이끼·이끼 낀 돌 사진(색, 요철)
  uSandC: { value: null }, uSandN: { value: null }, uWetC: { value: null }, uWetN: { value: null },       // 물결 모래·젖은 모래 사진
  uSurfK: { value: new THREE.Vector3(1, 1, 1) },                                                         // 사진 밝기를 장면 밝기에 맞추는 배율
};
const fabURL = (f) => new URL(`../assets/fab/${f}`, import.meta.url).href;
const fabTex = (f, color = true) => { const t = new THREE.TextureLoader().load(fabURL(f)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (color) t.colorSpace = THREE.SRGBColorSpace; return t; };
if (MOSS) {
  seaU.uLeaf.value = fabTex('leaves.jpg');
  Object.assign(seaU, { uMossC: { value: fabTex('surf/moss_b.jpg') }, uMossN: { value: fabTex('surf/moss_n.jpg', false) }, uStoneC: { value: fabTex('surf/stone_b.jpg') }, uStoneN: { value: fabTex('surf/stone_n.jpg', false) } });
  seaU.uSurfK.value.set(2.2, 1.0, 0.8);
  Object.assign(seaU, { uHere: { value: Fc.clone() }, uLush: { value: null }, uGround: { value: null } });   // 2026-12-14 마지막으로 누른 자리, 손이 눌러 푸르러진 정도, 바닥 높이를 구운 그림
}
// 2026-12-17 얕은 물가도 이 프로젝트에 있는 자갈의 색과 높이를 함께 읽는다.
if (WAVE || POOL) {
  seaU.uPeb.value = fabTex('pebbles.jpg'); seaU.uPebH.value = fabTex('pebbles_h.jpg', false);
}
if(WAVE){
  Object.assign(seaU, { uSandC: { value: fabTex('surf/sand_b.jpg') }, uSandN: { value: fabTex('surf/sand_n.jpg', false) }, uWetC: { value: fabTex('surf/wet_b.jpg') }, uWetN: { value: fabTex('surf/wet_n.jpg', false) } });
  seaU.uSurfK.value.set(4.2, 0.9, 1);
}
const SEA_FN = GLSL + transfer + /* glsl */`
  uniform sampler2D uTrail;uniform float uTime,uTR,uGift,uEnd;uniform vec2 uJar,uFc,uWell;uniform vec4 uNest;uniform float uSink;
  uniform sampler2D uLeaf,uPeb,uPebH,uMossC,uMossN,uStoneC,uStoneN,uSandC,uSandN,uWetC,uWetN;uniform vec3 uSurfK;
  // 뭉게구름 잡음: 값이 접히는 자리에 골이 생겨 봉우리가 둥글게 부풂
  float puff(vec2 p){float v=0.,a=.5;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<4;i++){v+=a*abs(2.*vnoise(p)-1.);p=m*p;a*=.5;}return v;}
  float billow(vec2 p){vec2 q=p*.5+vec2(uTime*.010,uTime*.006);
    float big=smoothstep(.22,.82,fbm(q+1.6*vec2(fbm(q*.8+3.1),fbm(q*.8-1.7))));
    return big*.62+puff(p*1.5+vec2(uTime*.016,0.)+big*.8)*.62;}
  float swell(vec2 p){vec2 u=(p-uFc)/uTR+.5;return field(texture2D(uTrail,u)).a*(1.-smoothstep(.436,.5,max(abs(u.x-.5),abs(u.y-.5))));}
  // 2026-12-14 둥지: 기댈수록 내 양옆에서 구름 덩이가 천천히 솟아 감쌈. 가운데는 트여 있어 지평선이 보임. uNest = 기댄 자리(x, z), 화면 옆 끝까지의 기울기, 솟은 정도
  // 덩이마다 [화면 어디부터(0 가운데 ~ 1 옆 끝, 음수는 왼쪽), 앞으로 몇 m, 반지름, 높이]
  const vec4 PUFF[6]=vec4[6](vec4(-.5,1.15,.62,.62),vec4(-.35,2.1,.7,.34),vec4(-.4,.6,.42,.16),vec4(.66,1.35,.62,.56),vec4(.5,.75,.44,.2),vec4(.6,2.4,.7,.34));
  float nest(vec2 p,float lump){
    if(uNest.w<.001)return 0.;
    float y=0.;p+=.22*(vec2(vnoise(p*2.3),vnoise(p*2.3+9.))-.5);
    for(int i=0;i<6;i++){vec4 b=PUFF[i];vec2 q=p-uNest.xy-vec2(b.x*uNest.z*b.y+sign(b.x)*b.z*.9,-b.y);
      float c=max(1.-dot(q,q)/(b.z*b.z),0.);y+=b.w*c*c*smoothstep(.06*float(i),.7+.06*float(i),uNest.w);}
    return y*(.6+.8*lump);}
  float bH;                                                             // 방금 잰 뭉게 높이(무거워서 다시 재지 않음)
  float heightS(vec2 p,float s){float d=length(p-uJar);
    float a=mix(.07,.24,smoothstep(.2,2.5,d))+.45*smoothstep(4.,45.,d);   // 병 둘레는 낮게, 멀리는 낮고 잔잔한 구름 바다(하늘이 보이게)
    bH=billow(p);return bH*(a+.2*s)+.03*s+nest(p,bH)+fbm(p*.07+7.)*smoothstep(6.,40.,d)*.6;}   // 있던 뭉게가 더 크게 부풂(둥근 테두리가 생기지 않게 높이에 곱함)
  float height(vec2 p){return heightS(p,swell(p));}
  float detail(vec2 p){return puff(p*5.+uTime*.02)*.6+puff(p*13.-uTime*.03)*.3;}
  // 손이 스친 깊이와, 구름이 끌려간 거리(미터)
  float dent(vec2 uv){return field(texture2D(uTrail,uv)).r;}
  vec2 drag(vec2 uv){return field(texture2D(uTrail,uv)).gb*.117;}
`;
// 2026-12-14 구름의 첫 새벽빛: 하늘, 부피 구름, 표면 구름이 모두 이 식을 읽어 한 빛으로 바뀜. k .32 이른 새벽 → 1 첫 빛
// 실제 새벽의 차례를 따름: 달빛이 옅어지며 온통 푸르게 가라앉음 → 지평선 위가 청록 섞인 회청색 → 낮은 살구빛 띠 → 먼 봉우리부터 가까운 봉우리로 낮은 빛이 굴러옴. 골은 끝까지 푸른 그늘
const DAWN_FN = /* glsl */`
  uniform vec3 uSun;                                                          // 해가 떠오를 지평선 방향
  float dawnK(){return mix(.32+.18*smoothstep(.12,1.,uGift),1.,uEnd);}              // 셋째 안내 무렵부터 아주 조금, 나머지는 절정에서
  float moonK(float k){return .82*(1.-smoothstep(.42,1.,k));}
  vec3 lightDir(float k){return normalize(mix(vec3(-.21,.134,-.96),uSun,smoothstep(.27,.91,k)));}   // 달빛이 거의 사라진 사이에 빛이 오는 쪽이 바뀜(그늘이 휙 도는 것이 안 보이게)
  vec3 sunC(float k){return vec3(1.,.56,.335)*1.49*smoothstep(.285,1.,k);}
  vec3 airC(float k){return mix(vec3(.065,.147,.289),vec3(.164,.219,.347),smoothstep(.4,1.,k));}   // 푸른 하늘빛: 그늘을 채움
  // 2026-12-16 구름 위로 새벽빛이 급히 끊기지 않게 원래 장면 작업본의 부드러운 경계를 이음.
  float sunUp(float y,float t,float k){float e=mix(1.2,.3,smoothstep(.42,1.,k+.12*smoothstep(0.,12.,t)-.06));return smoothstep(e-.22,e+.22,y);}   // y 높이(0~1)까지 빛이 닿았는지: 높은 곳부터, 먼 곳부터
  float hazeK(float t,float k){return 1.-exp(-mix(abs(t)*.045,t*t*.003,smoothstep(0.,.5,k)));}   // 먼 구름이 지평선 빛에 묻히는 정도. 새벽에는 가까운 구름을 또렷이 남김
  vec3 dawnSky(vec3 c,vec3 d,float k){
    float h=max(d.y,0.)*57.3,s=1.-dot(d.xz,normalize(uSun.xz)),gA=exp(-s*11.),gC=exp(-s*4.);   // h 지평선 위 각도, gA·gC 해 뜰 자리에 가까운 정도(바로 아래를 볼 때는 0)
    float day=smoothstep(.32,1.,k);
    c=mix(vec3(.042,.147,.48),vec3(.014,.057,.18),smoothstep(1.,27.,h));
    c+=vec3(.383,.26,.197)*exp(-h/4.62);
    c+=vec3(.513,.095,.126)*gC*exp(-h/5.)*(.7+.72*day);
    c+=vec3(1.,.341,.085)*.9*exp(-h/2.8)*gA*day;
    c+=vec3(.264,.17,.176)*.49*exp(-h/4.6)*(1.-gA)*day;
    return c;}
`;
// 하늘에만 있는 것: 높은 새털구름과 해 가장자리
const DAWN_SKY = /* glsl */`
  uniform float uGift,uEnd,uTime;
  ${DAWN_FN}
  vec3 cirrus(vec3 c,vec3 d,float k){                                        // 아주 높은 새털구름: 해가 뜨기 전에 먼저 물듦(밤에는 안 보임)
    float h=d.y*57.3,az=atan(d.x,-d.z)-atan(uSun.x,-uSun.z);vec2 q=vec2(az*2.6+h*.09+13.1,h*.42+11.2);
    float f=fbm(q+vec2(1.6,.7)*fbm(q*vec2(1.2,1.8)+5.)+vec2(uTime*.004,0.)),m=smoothstep(.3,.75,vnoise(vec2(az*1.7+7.2,h*.13+4.5)));
    float w=smoothstep(.46,1.05,f)*m*smoothstep(1.,5.,h)*smoothstep(38.,14.,h);
    vec3 lit=mix(vec3(.16,.20,.30),vec3(1.,.52,.36)*(.5+.7*exp(-az*az*6.)),smoothstep(.45,.95,k));
    return mix(c,lit,w*.68*smoothstep(.19,.75,k));}
  vec3 sunEdge(vec3 d,float k){                                              // 끝에 해 가장자리만 먼 구름 너머로 살짝
    float u=smoothstep(.78,1.,k);vec3 S=normalize(vec3(uSun.x,tan(radians(mix(-1.4,-.35,u))),uSun.z));float a=acos(min(dot(d,S),1.))*57.3;
    return vec3(1.,.60,.28)*(smoothstep(1.3,1.1,a)*8.+exp(-a/1.4)*.9+exp(-a/5.)*.2)*u;}
`;
const sea = new THREE.Mesh(seaGeo, new THREE.ShaderMaterial({
  uniforms: seaU,
  vertexShader: SEA_FN + /* glsl */`
    centroid varying vec3 vW;centroid varying vec3 vN;centroid varying float vH,vDist;
    void main(){
      vec2 p=position.xz,uv=(p-uFc)/uTR+.5,q=p-drag(uv);float e=.03+length(p-cameraPosition.xz)*.012;
      float s=swell(q),yx=heightS(q+vec2(e,0.),s),yz=heightS(q+vec2(0.,e),s),y=heightS(q,s);
      float d=dent(uv);
      vec3 pos=vec3(p.x,position.y+y-d*.05-uSink*uNest.w*smoothstep(8.,3.,length(p-uNest.xy)),p.y);   // 솟은 둥지 가장자리로 이 격자가 비어져 나오지 않게(부피 구름이 있을 때만)
      vN=normalize(vec3(-(yx-y)/e*1.8,1.,-(yz-y)/e*1.8));vH=bH;
      vec4 w=modelMatrix*vec4(pos,1.);vW=w.xyz;vDist=length(w.xyz-cameraPosition);
      gl_Position=projectionMatrix*viewMatrix*w;
    }`,
  fragmentShader: SEA_FN + DAWN_FN + /* glsl */`
    centroid varying vec3 vW;centroid varying vec3 vN;centroid varying float vH,vDist;
    void main(){
      vec2 p=vW.xz;float dj=length(p-uJar),k=dawnK();
      vec2 tuv=(p-uFc)/uTR+.5;float px=2./${TN}.;
      vec4 tr=field(texture2D(uTrail,tuv));float d=tr.r;
      float dx=dent(tuv+vec2(px,0.))-dent(tuv-vec2(px,0.));
      float dz=dent(tuv+vec2(0.,px))-dent(tuv-vec2(0.,px));
      vec2 q=p-drag(tuv)*1.6;                                                    // 잔결은 더 많이 끌려감(스친 자리의 결이 흐트러짐)
      float e=.012,t0=detail(q),tx=detail(q+vec2(e,0.)),tz=detail(q+vec2(0.,e));
      vec3 N=normalize(vN+vec3(dx,0.,dz)*2.8+vec3(-(tx-t0),0.,-(tz-t0))/e*.035);
      vec3 Vw=normalize(cameraPosition-vW),L=lightDir(k);
      float h=clamp(vH+tr.a*(1.-d)*(.12+.96*t0)-d*(.461-.22*t0)+(t0-.45)*.35,0.,1.2);  // 빈 곳에도 얇은 하층 구름이 보인다.
      vec3 col=mix(vec3(.05,.07,.15),vec3(.80,.84,.94),smoothstep(.08,1.,h));   // 골은 푸른 그늘, 봉우리는 흰빛
      col*=mix(.5,1.,smoothstep(.12,.6,t0));                                    // 접힌 골은 더 어둡게
      float wrap=max((dot(N,L)+.3)/1.3,0.);
      float ct=dot(-Vw,L),ph=(1.-.3025)/pow(1.3025-1.1*ct,1.5)*.25;                    // 달 쪽을 볼수록 구름이 비쳐 밝아짐(부피 구름과 같은 식)
      vec3 key=vec3(.66,.76,1.)*moonK(k)+sunC(k)*.8*sunUp(h,vDist,k);            // .8: 가까운 봉우리가 하얗게 타서 글이 묻히지 않게
      vec3 sky=col*(vec3(.045,.06,.11)+key*(wrap*.8+ph*.9*smoothstep(.1,.6,h)))+mix(col,vec3(dot(col,vec3(.3,.5,.2))),.8)*airC(k)*2.;
      sky+=key*vec3(.76,.82,.9)*pow(1.-clamp(dot(N,Vw),0.,1.),2.5)*.3*smoothstep(.25,1.,h);   // 빛을 등진 봉우리의 밝은 가장자리
      float near=exp(-dot(p-uWell,p-uWell)/1.2);
      // 2026-12-14 아래에서 올라오던 호박빛이 갈색 얼룩처럼 보였음: 밝기는 같고 색만 구름 그늘과 같은 푸른 회색으로
      vec3 fill=vec3(.54,.61,.83)*moonK(k)*smoothstep(.97,.8,Vw.y);              // 바로 위에서 보면 둥근 얼룩이 되므로 그때는 뺌
      sky=(sky+fill*smoothstep(.55,0.,h)*.08*near)*(1.-.344*d);
      float thin=uNest.w*(1.-smoothstep(3.,5.,vDist))*(1.-smoothstep(.05,.45,dot(normalize(vN),Vw)));   // 솟은 둥지의 옆 가장자리는 얇아서 뒤쪽 빛이 비침(잘린 선으로 보이지 않게)
      sky=mix(sky,dawnSky(vec3(.035,.05,.10),vec3(-Vw.x,0.,-Vw.z),k),max(hazeK(vDist,k),thin));   // 먼 곳은 지평선 색으로
      gl_FragColor=vec4(sky,1.);
    }`,
}));
if (KIND === 3) Object.assign(seaU, { uSun: { value: V(0, 0.06, -1) }, uNest: { value: new THREE.Vector4() }, uSink: { value: 0 } });   // 화면 비율에 맞춘 자리는 아래 SCENE.base가 넣음
sea.frustumCulled = false; sea.userData.noFocus = true; sea.raycast = () => {}; X.focusY = SEA_Y;   // 초점(store.js): 바닥 모양은 셰이더가 만들므로 격자 대신 바닥 높이의 판으로 잼(23만 조각짜리 격자에 광선을 쏘지 않게 raycast도 비움)
scene.add(sea);

// ── No. 07 노을 지는 바닷가: 같은 격자를 모래와 파도로 칠함 ─────────────────────
// 가까이는 마른 모래(물결 자국, 알갱이), 물가는 젖어 달빛이 비치고, 얇은 물이 밀려와 그은 자국을 지우고 빠짐
// 2026-12-17 파도의 움직임은 shore.js에서 풀고, 모래와 발자국, 포말 셋이 같은 물가 선을 공유한다.
if (WAVE) {
  Object.assign(tU, { uWv: { value: [new THREE.Vector4(0, 0, 8.5, 0), new THREE.Vector4(-1, -8.5, 8.5, 0), new THREE.Vector4(-2, -99, 8.5, 0)] }, uCap: { value: 0 }, uOut: { value: 0 }, uBack: { value: 0 } });
  // 되풀이하는 횟수(5, 3)를 상수 대신 값으로 넘김: 상수면 셰이더를 준비할 때 부르는 곳마다 반복문이 통째로 펼쳐져 여는 시간이 10초 넘게 늘었음. 식과 그림은 같음
  // 2026-12-17 여러 표본을 평균내는 화면에서 아주 먼 삼각형 바깥의 깊이로 안개를 그리면 빛이 번쩍인다.
  // 중심이 물결 밖으로 간 화소에는 삼각형 안에 있는 표본(centroid)의 값을 쓴다.
  const waterline=SCENE.coast=createTide({room,tU,renderer,tCam,GLSL,half,calm,center:Fc,side:TR});
  const SAND_FN = SEA_FN.replace('float fbm(', 'uniform ivec2 uN;float fbm(').replace('i<5;', 'i<uN.x;') + WAVE_FN + 'centroid varying vec3 vW;centroid varying float vDist,vShore,vSl;';
  sea.material = new THREE.ShaderMaterial({
    uniforms: { ...seaU, uZ0: tU.uZ0, ...waterline.shared, uOut: tU.uOut, uBack: tU.uBack, uN: { value: [5, 3] } },
    vertexShader: SAND_FN + /* glsl */`
      // 2026-12-17 바다에서 해안으로 오는 두 줄의 낮은 너울. 얕아지면 물 깊이와 함께 잦아든다.
      // 물마루는 앞쪽이 짧고 뒷면이 길다. 조금 늦게 무너지는 마루와 먼저 퍼져 나간 얇은 물을 구분한다.
      vec2 swell(float s,float x,vec4 e){
        float deep=1.-smoothstep(-2.95,-.36,s+uOut);
        float t=uTime;
        float a=2.27*s-.46*x-3.68*t+.44*sin(x*.81-s*.32);
        float b=4.11*s+.91*x-5.45*t+.56*sin(x*.59+t*.42);
        float v=.017*sin(a)+.008*sin(b)+.004*sin(2.*a-.45);
        float g=.036*cos(a)+.033*cos(b)+.017*cos(2.*a-.45);
        float q=s-e.z, scale=q<0. ? .71 : .223;
        float h=.068*e.w*exp(-q*q/(scale*scale));
        return vec2(deep*v+h,deep*g-2.*q*h/(scale*scale));
      }
      void main(){
        vec2 p=position.xz;
        vShore=shoreZ(p.x);
        vec4 e=tide(p.x);
        float s=p.y-vShore,d=e.r-s;
        vec2 sw=swell(s,p.x,e)*smoothstep(.003,.166,d);
        float shelf=smoothstep(.0,.132,d);
        float ridge=(.003+.011*smoothstep(.0,1.42,e.y))*exp(-abs(d-.085)*12.);
        vec3 pos=vec3(p.x,position.y-.038*(1.-smoothstep(-2.8,0.,s)),p.y);
        pos.y+=sw.x+(.008*shelf+ridge*smoothstep(0.,.067,d))*smoothstep(-1.,-.13,s+uOut);
        vSl=sw.y;
        vec4 w=modelMatrix*vec4(pos,1.);vW=w.xyz;vDist=length(w.xyz-cameraPosition);
        gl_Position=projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader: SAND_FN + summerSea + /* glsl */`
      uniform sampler2D uSkim;
      uniform float uFilm;
      // 2026-12-17 손가락이 잠겨 있는 동안에만 물결에 반사된 하늘과 달빛이 잘게 갈라진다.
      vec2 touchWater(vec2 uv){
        const vec2 tap=vec2(1./640.,0.);
        vec2 h=vec2(texture2D(uSkim,uv+tap).r-texture2D(uSkim,uv-tap).r,
                    texture2D(uSkim,uv+tap.yx).r-texture2D(uSkim,uv-tap.yx).r);
        vec2 rise=h*${half?'4.0':'1.645'};
        return rise*(.046/sqrt(dot(rise,rise)+.0021));
      }
      // 바람 물결 자국: 바람 맞는 쪽은 완만하게 오르고 반대쪽은 가파르게 떨어지는 단면, 마루가 굽고 갈라지며 높이도 들쭉날쭉
      float ripple(vec2 p){
        vec2 q=p+vec2(fbm(p*.8),fbm(p*.8+5.2))*.4;
        float f=fract((dot(q,vec2(.2,1.))*52.+3.*fbm(q*2.3))/6.2832);
        float pr=f<.72?f/.72:(1.-f)/.28;
        return smoothstep(0.,1.,pr)*(.35+.65*vnoise(p*2.7));
      }
      // 세포 잡음: 거품 방울, 조개껍데기 자리
      float wor(vec2 p){vec2 i=floor(p),f=fract(p);float m=9.;for(int y=-1;y<uN.y-1;y++)for(int x=-1;x<uN.y-1;x++){vec2 g=vec2(x,y);m=min(m,length(g+vec2(hash(i+g),hash(i+g+19.))-f));}return m;}
      float trailH(vec2 uv){
        vec2 g=textureLod(uTrail,uv,0.).rg;
        return -g.r+.87*g.g*(1.-smoothstep(.06,.54,g.r));
      }
      float waterH(vec2 p){
        vec2 q=p*vec2(1.21,3.67)+vec2(.123*uTime,-.451*uTime);
        return fbm(q)+.344*fbm(p*vec2(4.5,9.3)-vec2(.162,.762)*uTime);
      }
      // 얕은 물막과 모래에는 반사된 하늘이 더 흐리게 보인다.
      vec3 skyR(vec3 d,vec3 L,float m){
        return july(d,2.6)*.54+vec3(.132,.058,.036)*pow(clamp(m,.0,1.),22.);
      }
      // 2026-12-17 물과 흘러가는 무늬와 모래에 남은 무늬가 서로 자리를 바꾸지 않도록 따로 계산한다.
      float bubbles(vec2 pw,float s,float d,float closeK,vec4 track,vec4 e) {
        float carry=track.g, settle=track.b*(1.-smoothstep(-.023,.029,d));
        float field=max(carry,settle);
        if(field<.019) return 0.;
        float t=uTime;
        vec2 v=vec2(pw.x+(.052*sin(pw.x*2.16+s-t*.7)+.021*sin(9.*pw.x+s*3.4+t*.72)),
                    s-.60*e.x+.044*sin(t*.59+pw.x*2.8));
        float warp=vnoise(v*3.91+vec2(7.,t*.086));
        v+=.153*(vec2(warp,vnoise(v*6.78-.47))-.5)+.034*(vnoise(v*28.)-.5);
        float salt=vnoise(v*vec2(13.,9.)+.26*warp);
        float stock=clamp(1.014*carry+.478*warp+.473*salt-.344,.0,1.);
        float patches=wor(v*vec2(6.2,8.9)+warp);
        float holes=wor(v*vec2(24.,27.)+vec2(13.2,4.6*warp));
        float gate=.796-.764*stock;
        float mesh=smoothstep(gate-.077,gate+.099,patches)*smoothstep(gate*.68-.131,gate*.68+.139,holes);
        float pin=.74+.26*vnoise(v*183.);
        if(closeK>.18) {
          float dust=wor(v*vec2(133.,166.)+2.*vnoise(v*31.));
          pin=mix(pin,.61+.50*smoothstep(.105,.57,dust),closeK);
        }
        float wash=pin*mix(.182*stock,1.,mesh)*smoothstep(.023,.414,carry);
        if(settle<.019)return wash;
        vec2 foot=vec2(pw.x,s);
        vec2 tap=foot*vec2(29.3,18.7);
        float tuft=vnoise(tap*.34+4.72);
        tap+=vec2(vnoise(tap*.86),vnoise(tap*.64+1.24))*.73+tuft*1.14;
        float rim=wor(tap);
        float sand=vnoise(foot*vec2(158.,204.));
        float grain=smoothstep(.254,.948,sand+settle*.51);
        float dust=smoothstep(.55,.787,rim+settle+tuft*.393+grain*.28-.38);
        return max(wash,(.055+.741*dust*grain)*smoothstep(.034,.349,settle));
      }
      void main(){
        vec2 pw=vW.xz,p=pw;float dj=length(p-uJar);
        vec3 V=normalize(cameraPosition-vW),L=${MOON};
        vec2 uv=(p-uFc)/uTR+.5;float px=1./${TN}.;
        float inT=step(0.,uv.x)*step(uv.x,1.)*step(0.,uv.y)*step(uv.y,1.);
        // 2026-12-17 얕게 눌린 손끝의 홈. 그늘이 톱니처럼 짙어지지 않도록 낮은 각도의 이동량을 줄인다.
        vec2 k=V.xz/max(V.y,.125)*.0072/uTR;float r0=inT*texture2D(uTrail,uv).r;
        if(r0>.01){
          float a=0.,n=float(uN.x);
          for(int i=1;i<=uN.x;i++){float b=float(i)/n,r=textureLod(uTrail,uv-k*b,0.).r;if(r<b){a+=(r0-a)/max(r0-a+b-r,.001)/n;break;}a=b;r0=r;}
          uv-=k*a;p-=k*a*uTR;
        }
        uv+=(vec2(vnoise(p*95.),vnoise(p*95.+7.))-.5)*.004/uTR;                  // 홈의 가장자리는 모래알이 무너져 고르지 않음
        vec4 tc=texture2D(uTrail,uv)*inT;float tr=tc.r;
        float gr=inT*1.12,tx=(trailH(uv+vec2(px,0.))-trailH(uv-vec2(px,0.)))*gr,tz=(trailH(uv+vec2(0.,px))-trailH(uv-vec2(0.,px)))*gr;
        float ridge=tc.g*(1.-smoothstep(.04,.56,tr));
        float returned=uBack*tc.b*smoothstep(.014,.14,tr);
        // 2026-12-17 같은 물끝이 자국 버퍼를 지나갈 때부터 모래가 눌리고 반사광과 거품이 남는다.
        vec4 eSurf=tide(pw.x);
        float fr=eSurf.x,s=pw.y-vShore,d=fr-s,o=s+uOut;
        float fall=1.-smoothstep(-.268,.259,eSurf.y);
        float push=smoothstep(-.022,1.07,eSurf.y);
        vec2 strip=mapped(vec2(pw.x,s));
        float boundary=1.-smoothstep(.438,.499,max(abs(strip.x-.5),abs(strip.y-.5)));
        vec4 track=texture2D(uSwash,strip)*boundary;
        float sw=-log(max(.0002,track.a));
        float nk=1.-smoothstep(1.5,6.,vDist);
        float wet=max(track.r,1.-smoothstep(.021,.028,-d));
        // 2026-12-17 젖은 모래를 비비면 입자 사이가 벌어지며 표면의 번들거림이 잠깐 사라진다.
        float matte=smoothstep(.03,.53,tc.a)*(1.-smoothstep(-.043,.0,d));
        wet=max(wet,1.-smoothstep(0.,.44,s))*(1.-.42*matte);
        float ripAmt=smoothstep(1.3,2.3,s)*(1.-smoothstep(4.,9.,vDist))*(1.-wet),e=.003;vec3 rp=vec3(0.);   // rp: 이 자리와 오른쪽·아래 3mm 옆의 높이
        if(ripAmt>0.)for(int i=0;i<uN.y;i++)rp+=ripple(p+e*vec2(i==1,i==2))*vec3(i==0,i==1,i==2);
        vec2 gc=floor(p*650.);float g1=hash(gc),g2=hash(gc+3.7),g3=hash(gc+9.1);   // 알갱이 하나하나
        vec3 gN=vec3(g1-.5,0.,g2-.5)*(1.-wet*.7)*nk;
        vec3 tn=mix(texture2D(uSandN,p*.5).xyz,texture2D(uWetN,p*.5).xyz,wet)*2.-1.;   // Megascans 물결 모래·젖은 모래 사진(한 장 2m)의 요철
        vec3 N=normalize(vec3(-tx,1.,-tz)+vec3(rp.x-rp.y,0.,rp.x-rp.z)/e*.002*ripAmt+gN*.25+vec3(tn.x,0.,tn.y)*.55*(.4+.6*nk));
        vec3 dry=texture2D(uSandC,p*.5).rgb*uSurfK.x*(.9+.2*fbm(p*.5))*vec3(.9,.93,1.);   // 마른 물결 모래(사진) 위에 넓은 얼룩, 해 질 녘 푸른 그늘을 반영
        dry*=mix(1.,mix(.55,1.35,step(.5,g3)),step(.86,g1)*nk);                 // 어두운 광물 알갱이와 흰 석영 알갱이
        dry=mix(dry,dry*vec3(.92,.9,.86),rp.x*ripAmt*.5);                         // 물결 마루는 조금 밝고 골은 고운 모래가 고여 어두움
        float wrack=exp(-pow((s-1.75-.3*fbm(vec2(p.x*.6,1.)))/.14,2.))*smoothstep(.45,.7,fbm(p*7.));   // 파도가 가장 높이 올라온 자리에 남은 해초·조개 부스러기 줄
        dry=mix(dry,vec3(.16,.14,.1),wrack*.75);
        vec3 sand=mix(dry,texture2D(uWetC,p*.5).rgb*uSurfK.y,wet);
        sand*=1.-.216*tr+.166*ridge+.054*matte;
        sand*=1.+(g3-.5)*(.33*tr+.53*ridge)*nk;
        float rill=pow(1.-abs(sin(p.x*95.+5.*fbm(p*vec2(2.,9.)))),14.)*wet*smoothstep(.2,1.,s)*nk;   // 물이 빠지며 남긴 가는 물길
        sand*=1.-rill*.25;
        float pit=step(.993,hash(floor(p*260.)))*wet*(1.-step(s,fr))*nk;        // 젖은 모래의 작은 숨구멍
        sand*=1.-pit*.6;
        vec2 sc=p*14.;float sh=step(.965,hash(floor(sc)+.5))*smoothstep(.16,.08,length(fract(sc)-.5-.3*(vec2(hash(floor(sc)+1.3),hash(floor(sc)+2.9))-.5)))*nk*(1.-step(s,fr));   // 드문드문 조개 조각
        sand=mix(sand,vec3(.78,.74,.68),sh*.8);
        vec2 pq=p*.5;float pb=smoothstep(.1,.35,s)*smoothstep(1.4,.9,s)*smoothstep(.48,.6,fbm(p*.9+17.));   // 물가에 드문드문 모인 자갈(Megascans 사진)
        float pm=pb*smoothstep(.4,.6,texture2D(uPebH,pq).r+pb*.35-.25);           // 자갈 윗부분만 모래 위로 드러남
        sand=mix(sand,texture2D(uPeb,pq).rgb*mix(1.,.55,wet),pm);
        float wrap=max((dot(N,L)+.3)/1.3,0.);                                    // 낮게 뜬 달이라 물결 그늘이 생김(너무 검지 않게)
        vec3 col=sand*(vec3(.108,.101,.135)+vec3(.99,.62,.43)*wrap*.92+vec3(.074,.057,.051)*tr);   // 홈의 그늘에는 맞은편 벽에서 되비친 빛
        vec3 H=normalize(L+V);
        float dull=clamp(1.-.85*max(matte,clamp(tr+ridge,0.,1.)),.12,1.);
        col+=vec3(.91,.54,.36)*pow(max(dot(N,H),0.),mix(8.,140.,wet))*mix(.02,.55,wet)*dull;
        col+=vec3(.9,.93,1.)*step(.985,g2)*pow(max(dot(normalize(N+gN*2.),H),0.),60.)*1.6*nk*(1.-wet);   // 달빛에 반짝이는 석영 알갱이
        // 물이 막 빠진 모래: 얇은 물막이 거울처럼 하늘과 달을 비추다가 얼룩얼룩 스며들며 흐려짐. 바다가 물러난 바닥은 물결 자국의 골과 얕게 고인 물(still)이 달을 또렷이 비춤
        float bare=smoothstep(1.4,.2,s)*min(uOut*.5,1.),gl=0.,still=0.;
        if(track.a>.003)gl=.784*smoothstep(.025,.723,track.a*(.894+.264*vnoise(p*vec2(3.7,7.54))));
        if(bare>0.){still=bare*smoothstep(.43,.54,fbm(p*vec2(.45,1.5)+9.));gl=max(gl,bare*mix(.4+.5*smoothstep(.5,.2,ripple(p*vec2(.5,.62)+4.)),1.,still/bare));}
        gl*=dull;
        if(gl>0.){
          vec3 Ng=normalize(mix(N,vec3(0.,1.,0.),mix(.86,.985,still))),R=reflect(-V,Ng);float m=max(dot(R,L),0.),f=.03+.97*pow(1.-max(dot(Ng,V),0.),3.);
          col=mix(col,mix(col*.7,skyR(R,L,m)+vec3(.98,.55,.28)*(pow(clamp(m,.0,1.),mix(700.,2400.,still))*1.17+pow(m,90.)*.167),f),gl);
        }
        // 2026-12-17 파도가 돌려준 흔적은 한 줄의 거울이 되지 않고 알갱이 사이에 달빛이 끊겨 비친다.
        if(returned>.002 && d<0.) {
          float grain=.24+.76*smoothstep(.22,.84,g1*.49+g3*.22+vnoise(p*84.)*.29);
          float moon=.33+.67*pow(max(dot(normalize(vec3(.0,1.,.0)+N*.23),H),0.),18.);
          col+=vec3(.176,.107,.055)*returned*grain*moon*(.68+.32*wet);
        }
        // 물 끝 앞의 그늘: 낮은 달을 등진 물 턱이 모래에 드리움
        // 2026-12-17 부서지는 턱이 높을 때에만 앞에 옅은 그늘이 생긴다. 빠지는 물은 얇아져 모래알이 다시 보인다.
        float feather=max(.005,min(.032,fwidth(d)));
        float along=smoothstep(-feather,feather,d);
        float heel=exp(-abs(d)*29.);
        // 2026-12-17 둥근 그림자 대신 실제 나무 밑동의 폭만큼 붙여 그늘과 물고임을 남긴다.
        vec4 stem=texture2D(uWood,vec2(.5+pw.x/12.,.5));
        float margin=abs(s-stem.x)-stem.y;
        float contact=stem.z*exp(-max(.0,margin)*29.3);
        col*=1.-(.149+.141*push)*heel*(1.-along);
        col*=1.-.442*contact-.151*stem.z*exp(-abs(margin-.031)*12.7);
        float seaK=1.-smoothstep(-1.06,-.08,o);
        float water=max(along*(.41+.59*smoothstep(.0,.135,d)),seaK);
        if(water>.001){
          float surf=exp(-abs(s-eSurf.z)*4.21)*eSurf.w;
          float a=mix(.98+1.65*push,4.98,seaK)+surf*2.1;
          vec2 base=pw;
          base.y-=fr*(1.-seaK)*.519;
          base.x+=.071*sin(1.84*pw.x+3.31*s-fr*1.95)*(1.-seaK);
          vec3 wh=vec3(waterH(base),waterH(base+vec2(.028,.0)),waterH(base+vec2(.0,.028)));
          float curl=(.035+.153*push)*exp(-abs(d-.031)*17.);
          float ripple=.027*sin(47.*s+4.*sin(pw.x*7.)-uTime*6.7)*exp(-abs(s-eSurf.z)*2.12)*eSurf.w;
          float flume=stem.z*exp(-abs(margin)*9.57)*min(1.,abs(eSurf.y))*smoothstep(.0,.086,d);
          float bend=flume*(.055+.043*cos(margin*78.-uTime*7.44));
          vec2 poke=vec2(0.);
          if(uFilm>.001 && inT>.5 && d>.0){
            poke=touchWater((pw-uFc)/uTR+.5)*uFilm*smoothstep(.0,.11,d);
          }
          vec3 Nw=normalize(vec3((wh.x-wh.y)*a+stem.w*bend-poke.x,1.,(wh.x-wh.z)*a-vSl+curl+ripple+sign(s-stem.x)*bend-poke.y));
          vec3 R=reflect(-V,Nw);
          float f=.02+.98*pow(1.-clamp(dot(Nw,V),.0,1.),5.);
          float moon=clamp(dot(R,L),.0,1.);
          vec3 refl=mix(vec3(.122,.096,.118),vec3(.045,.056,.113),clamp(R.y*2.,0.,1.));
          refl=mix(refl,skyR(R,L,moon),.65-.18*seaK);
          float thick=(1.-exp(-max(d,0.)*.76))*mix(.627,.361,fall);
          vec3 wc=mix(col*(.734-.083*push),vec3(.012,.039,.067),max(seaK,thick));
          wc=mix(wc,refl,f)+vec3(1.,.478,.192)*(pow(moon,690.)*1.6+pow(moon,56.)*.19);
          wc+=vec3(.084,.113,.156)*max(0.,-dot(poke,L.xz)-.003)*(.54+.46*nk);
          col=mix(col,wc*(1.-.286*contact),water);
        }
        float foam=bubbles(pw,s,d,nk,track,eSurf);
        // 물 표면은 모래보다 차갑게, 거품 밑면에만 푸른 그늘을 남긴다.
        vec3 milk=vec3(.874,.741,.709)*(.36+.62*wrap)*(.94+.14*push);
        col=mix(col,milk,clamp(foam*.907,.0,.966));
        float thread=(.047+.243*push)*exp(-abs(d-.026)*78.)*(.202+1.1*vnoise(pw*vec2(29.,35.)));
        col+=vec3(.49,.57,.68)*thread*(1.-foam);
        col+=vec3(1.,.6,.3)*exp(-dj*dj/.04)*.035;                                 // 병 아래의 아주 약한 온기
        col=mix(col,vec3(.099,.073,.116)+vec3(.109,.043,.014)*pow(max(dot(-V,L),0.),12.),1.-exp(-abs(vDist)*.03));                 // 2026-12-17 먼 너울이 한 화소보다 얇을 때도 안개가 빛 번짐으로 튀지 않게
        gl_FragColor=vec4(col,1.);
      }`,
  });

  // 파도의 때: 쓰는 동안은 발치에서만 찰랑이고, 다 쓰면 쓴 자리를 꼭 덮는 파도가 와서 지우고, 잠깐 빈 시간 뒤에 물이 다시 옴. 기다리는 동안에도 시간이 감("기다리면 온다")
  const sent = tU.uWv.value, now = () => seaU.uTime.value, at = () => (now() - sent[0].y) / sent[0].z;   // at: 가장 나중에 보낸 파도가 얼마나 지났는지(0 밀려오기 시작, .28 가장 높음, 지나간 뒤에는 자리마다 속도가 달라짐)
  let phase = 0;                                           // 0 쓰는 중 → 1 글을 덮음 → 2 물러남 → 3 빈 바닥 → 4 긴 파도와 그 뒤
  let n=0,next=8.5,gone=0,emptyAt=0,bell=null;            // 파도 번호, 다음에 저절로 올 때, 지워진 때, 파도 소리를 낼 때
  let wrote = false, ink = 0, stroke = 0, last = 0;         // 눌러 본 적 있음, 쓴 시간(초), 떼지 않고 이어 쓴 시간, 마지막으로 쓴 때
  const box = new THREE.Box2();                            // 쓴 자리: x 가로, y 물가 선에서의 거리(m)
  // 2026-12-17 짧고 빠른 획도 글로 인정한다. 가만히 스친 점 하나로 편지가 열리지는 않는다.
  const marked=()=>ink>.15 || (ink>0 && (box.max.x-box.min.x>.055 || box.max.y-box.min.y>.055));
  const footprint=new THREE.Box2(), contact=new THREE.Vector2();
  let wroteAbove=false;
  const over = () => Math.max(0.9, box.max.y + 0.35);       // 쓴 자리를 다 덮는 거리(물가 바로 위에만 썼어도 파도답게 올라오도록 0.9m부터)
  const send = (t, len, reach, gain, rate = 1) => {         // 소리는 녹음의 가장 큰 순간(2초 뒤)이 물이 가장 높이 올라오는 때(길이의 .28)와 맞게
    sent.unshift(sent.pop().set(++n, t, len, reach)); next=t+Math.max(len*.92,8.10+.853*Math.sin(n*2.637)); bell = { t: t + 0.28 * len - 2 / rate, gain, rate };
  };
  Object.assign(SCENE, {
    // 2026-12-17 물결이 글을 덮는 동안도 기다린 시간에 포함한다.
    // 손이 멈춘 뒤의 시간과 시선이 돌아오는 시간을 두 번씩 세지 않는다.
    pace(dt,d) {
      if(phase>1)return dt;
      if(phase===1 || (ink && !pressed)){
        const ceiling=phase===1 && !calm ? STEP[1]+1 : STEP[0]+.01;
        return THREE.MathUtils.clamp(ceiling-touchT,0,dt);
      }
      return pressed ? dt : d>.0005 ? dt*.5 : 0;
    },
    seen: i=>i===1 ? phase>1 : phase>2 && (i===2 || now()>=emptyAt),
    written: ()=>phase<4 && marked() && wrote,
    // 2026-12-17 평면에서 가로로 길게 쓴 글도 시선을 내린 뒤에 양쪽 끝이 남도록 한다.
    overheadZ(z,extent) {
      // 2026-12-17 먼저 그린 획이 있는 상태에서 위로 올려 보아도 가까운 쪽이 잘리지 않게 한다.
      return THREE.MathUtils.clamp(Math.max(z,footprint.max.y-extent*.86),Fc.y-TR*.45+extent*1.065,Fc.y+TR*.45-extent);
    },
    returnToSea() {
      // 동작 줄이기에서도 이동을 생략한 뒤 보일 구도는 손글씨에 맞춘다.
      if(!wroteAbove || footprint.isEmpty())return;
      const B=base(), h=Math.tan(camera.fov*Math.PI/360), clamp=THREE.MathUtils.clamp;
      const midX=(footprint.max.x+footprint.min.x)*.5, midZ=(footprint.min.y+footprint.max.y)*.5;
      const radius=(footprint.max.x-footprint.min.x)*.5+.045;
      const lift=B.p.y-SEA_Y+.06;
      const near=Math.max(lift/(.13+h*.64),radius/(h*camera.aspect*.843));
      // 기기를 돌려 가로로 긴 획을 세로로 보아도 양 끝에 여백을 둔다.
      const back=clamp(footprint.max.y+near-B.p.z,0,8.25);
      const dist=B.p.z+back-midZ;
      const rise=clamp(dist*(.146+h*(camera.aspect<1 ? .50 : .39))-lift,0,2.62);
      lean.p.set(midX-B.p.x,.06+rise,back);
      lean.t.set(midX-B.t.x,.06+rise,back);
    },
    step(dt, time, on) {
      if(bell && time>=bell.t) {
        // 소리가 늦게 준비되면 남은 파형만 물마루에 맞춘다. 지난 파도를 뒤늦게 처음부터 틀지 않는다.
        const late=time-bell.t;
        if(late>1.42 || (audible() && foley.wave(bell,late)))bell=null;
      }
      if (covered()) { sent[0].set(n = 2, time - 2.2, 8.5, 0); next = time + 6.3; return; }   // 들어가는 영상이 덮은 동안: 영상의 끝처럼 파도가 다 올라온 채 있다가, 걷히면 빠지기 시작
      // 2026-12-17 닿은 곳에서만 획을 시작한다. 물 위를 흘려보낸 손과 공중의 마우스는 모래를 파지 않는다.
      const dig = on && tU.uStr.value>.29 && waterline.onSand(cur.x,cur.z)>.18;
      if(dig) wrote=true;
      if (dig) {
        ink+=dt; stroke+=dt; last=time;
        const z=cur.z-tU.uZ0.value-beachOffset(cur.x);
        box.expandByPoint(contact.set(cur.x,z));
        if(z>=0) {
          footprint.expandByPoint(contact.set(cur.x,cur.z));
          if(topView)wroteAbove=true;
        }
      } else stroke=0;
      const near = box.isEmpty() ? 0 : Math.max(0.25, box.min.y - 0.25);
      tU.uCap.value += ((near && 1 / near) - tU.uCap.value) * (1 - Math.exp(-dt * 2.5));   // 저절로 오는 파도는 쓴 자리에 닿지 않게
      if (phase === 0 && marked() && T-seenAt>6 && (!auto || waitingOnly || autoT>5.12) && at()>.30 && (stroke > 2.4 || ink > 6 || time - last > Math.max(1.3, 4 - 1.5 * ink))) { phase = 1; send(time + 2.2, 7.5, over(), 0.5); }
      if (phase === 1) {                                   // 그사이 더 쓴 자리까지 덮고, 물 끝이 쓴 자리 아래로 다 빠지면 지워진 것
        const w=sent[0],u=at(); if(u<.2) w.w += Math.max(0, over() - w.w) * (1 - Math.exp(-dt * 3));
        if(u>.29 && waterline.past(box.min.x,box.max.x,near)){phase=2;gone=time;}
      }
      // 2026-12-17 거슬러 올라오던 작은 파도를 빼고, 방금 덮은 한 물결의 뒤가 끊기지 않고 빈 모래까지 드러나게 한다.
      if(phase>=1 && phase<=3) {
        const start=sent[0].y+sent[0].z*.491;
        emptyAt=start+3.79;
        if(!calm)tU.uOut.value=3.14*THREE.MathUtils.smoothstep(time,start,emptyAt);
        if(phase===2 && time-gone>1.45 && time>=emptyAt-(calm ? .79 : 1.45))phase=3;
      }
      // 2026-12-17 저 먼 마루부터 보이도록 약 2초 먼저 준비한다. 글을 쓰는 중에는 지울 파도를 기다린다.
      if(!calm && (phase===4 || (phase===0 && !marked())) && time>=next-2.28){
        send(Math.max(time,next),8.31+.58*Math.cos(n*3.343),0,near ? .3 : .45);
      }
    },
    climax: async () => {
      SCENE.hold = true; setAuto(false); lift(); body.classList.remove('in'); phase=4; next=Infinity;   // 물방울 커서가 돌아올 글씨를 가리지 않게 거둠(마우스를 움직이면 다시 보임)
      // 2026-12-17 카메라가 돌아오는 동안에도 다음 너울이 멀리서 출발할 수 있게 한다.
      const reach = Math.max(2.6, box.max.y + 0.6), out=tU.uOut.value;
      // 카메라가 움직여도 모래가 가장 넓게 드러난 때부터 약 4초 뒤 물이 밀려온다.
      if(!calm)send(Math.max(now()+1.18,emptyAt+3.97),11,reach,.8,.8);
      await until(() => !viewBusy);
      if(topView)await flyView(false);
      if (calm) {   // 화면 이동을 줄여도 돌아온 모래 결은 읽을 수 있게 한다.
        bell=null;
        return tween(1.4,k=>{tU.uBack.value=k;});
      }
      if (!wroteAbove && !box.isEmpty()) {                                // 쓴 자리가 빛이 비치는 자리 가까이, 편지에 가리지 않는 가운데에서 오른쪽에 오게(세로 휴대폰은 편지가 위에, 가로 휴대폰은 왼쪽 절반에 옴): 옆으로 조금 옮기고(많이 옮기면 글씨가 기울어 보임) 나머지는 고개를 돌림
        const B = base(), far = B.p.z - tU.uZ0.value - (box.min.y + box.max.y) / 2, side = (box.min.x + box.max.x) / 2 - B.p.x, lim = THREE.MathUtils.clamp;
        const dx = lim(0.6 * (side - 0.1735 * far), -0.35, 0.35), aim = lim((side - dx) / far - (camera.aspect < 1 ? 0 : innerHeight > 600 ? 0.1 : 0.2), -0.25, 0.2);   // 0.1735: 달이 있는 쪽(앞으로 1m 갈 때 오른쪽으로 m)
        leanTo(V(dx, 0.08, 0), V(B.p.x + dx + aim * (B.p.z - B.t.z) - B.t.x, 0.05, 0), 5);
      }
      await until(()=>at()>.201);
      // 새 파도 안쪽이 충분히 깊어진 뒤, 눈에 안 보이는 옛 해안선을 원위치로 돌린다.
      tween(1.84,k=>{tU.uOut.value=out*(1-k);},k=>k*k*(3-2*k));
      await until(()=>at()>.273);
      await tween(.26,k=>{tU.uBack.value=k;});
      await wait(2.85);
    },
    rest() { SCENE.hold = false; },
    hand: (t) => {                                         // 손글씨: 크고 작은 고리가 이어지는 필기체 선 하나. 휴대폰은 획이 화면에 비해 굵으므로 고리를 크게 셋만. 다 쓰면 손을 떼고 기다림
      const wide = camera.aspect > 1, [x, w, r, lean, y] = wide ? [0.46, 0.27, 0.03, 0.18, 0.735] : [0.14, 0.62, 0.12, 0.25, 0.7];
      const k = Math.min(t / 6, 1), a = k * 6.283 * (wide ? 4.5 : 3), tall = 0.64 + 0.36 * Math.cos(a / 2 + 0.4) + 0.1 * Math.sin(a * 0.31 + 1), up = 0.13 * tall * (0.5 - 0.5 * Math.cos(a));
      return [x + w * k + up * lean + r * (0.55 + 0.45 * tall) * Math.sin(a), y - 0.022 * k + 0.008 * Math.sin(a * 0.43) - up, t < 6.05];
    },
  });
}

// ── No. 03 이끼 계단: 같은 격자를 이끼 덮인 돌계단으로 ─────────────────────
// 병 앞 30cm부터 46cm 너비, 10cm 높이의 디딤돌 8단이 멀어지며 내려가고, 그 너머는 이끼 낀 숲 바닥.
// 쓸면 결이 손 방향으로 누워 벨벳처럼 빛깔이 바뀌었다가 천천히 일어남. 꾹 누르면 물이 배어 나오고, 떼면 탄력 있게 되돌아옴
const MOSS_FN = /* glsl */`
  vec4 mossK(vec2 p){                                                        // 몇 번째 단, 단 안의 위치, 가장 가까운 이음매까지 거리(m), 디딤돌 번호
    float k=clamp((uJar.y-.45-p.y+.06*(fbm(vec2(p.x*.8,1.3))-.5))/.46,0.,5.),i=floor(k),sx=p.x/.62+hash(vec2(i,3.));
    return vec4(i,k-i,(.5-abs(fract(sx)-.5))*.62,floor(sx));
  }
  // 2026-12-14 자리 넷의 잡음을 한꺼번에 셈(값은 vnoise, fbm과 같음). 하나씩 부르면 셰이더를 준비하는 데 1초 넘게 더 걸렸음
  vec4 hash4(vec4 x,vec4 y){x=fract(x*123.34);y=fract(y*456.21);vec4 d=x*(x+45.32)+y*(y+45.32);return fract((x+d)*(y+d));}
  vec4 vnoise4(vec4 x,vec4 y){vec4 i=floor(x),j=floor(y),u=x-i,v=y-j;u=u*u*(3.-2.*u);v=v*v*(3.-2.*v);
    return mix(mix(hash4(i,j),hash4(i+1.,j),u),mix(hash4(i,j+1.),hash4(i+1.,j+1.),u),v);}
  vec4 fbm4(vec4 x,vec4 y){vec4 v=vec4(0.);float a=.5;for(int i=0;i<5;i++){v+=a*vnoise4(x,y);vec4 t=1.6*x-1.2*y;y=1.2*x+1.6*y;x=t;a*=.5;}return v;}
  vec4 cellM(vec2 p){vec2 i=floor(p),f=fract(p),v=vec2(0.);float m=9.,id=0.;   // 세포 무늬: 거리, 무작위 값, 중심에서 이 점까지의 방향
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),o=g+vec2(hash(i+g),hash(i+g+19.))-f;float d=length(o);if(d<m){m=d;id=hash(i+g+7.);v=-o;}}
    return vec4(m,id,v);}
  float mossH(vec2 p){
    vec4 s=mossK(p);float i=s.x,f=s.y,k=i+f;                                  // 병이 놓인 자리 너머로 5단 올라감, 모서리가 조금씩 굽음
    float h=.1*(i+smoothstep(.86,1.,f));                                      // 단마다 앞면(6cm)이 있고 위 끝이 둥긂
    h+=.012*(hash(vec2(i,s.w))-.5)*step(f,.86);                              // 디딤돌마다 높이가 조금씩 다름
    float side=smoothstep(1.,1.5,abs(p.x-uFc.x));                            // 계단 폭 2m, 양옆은 조금 높은 이끼 언덕
    h=mix(h,.1*k+.12+.12*fbm(p*1.3),side);
    h+=.022*smoothstep(.35,.8,fbm(p*3.1))+.006*vnoise(p*25.);                // 이끼 방석
    float far=length(p-uJar);
    return h-.7*smoothstep(4.,14.,far)+.25*(fbm(p*.12)-.5)*smoothstep(5.,25.,far);   // 계단 너머는 내려가는 숲 바닥(달이 보이게)
  }
  // 2026-12-17 실제 이끼 두께와 계단의 방향에 맞춰 눌린다. 돌 이음매와 수직 옆면은 단단하다.
  float mossSink(vec2 p,float depth){
    if(depth<.001)return 0.;
    vec4 k=mossK(p);
    float tread=1.-smoothstep(.802,.907,k.y);
    float joint=mix(.31,1.,smoothstep(.003,.041,k.z));
    float pad=.009+.011*vnoise(p*15.8+2.);
    return depth*pad*mix(1.,tread*joint,smoothstep(0.,.04,k.x+k.y));
  }
  // 2026-12-14 절정: 이 자리에 초록이 닿은 뒤 얼마나 지났는지(0보다 작으면 아직). k는 몇 번째 단(소수점 아래는 단 안의 위치)
  // 마지막으로 누른 자리(uHere)에서 앞바닥으로 번진 다음, 맨 아래 계단부터 한 단씩. 윗면은 금방 건너고 앞면은 천천히 타고 오름. 움직임 줄이기에서는 전체가 함께
  uniform vec2 uHere;uniform sampler2D uLush,uShade;uniform vec4 uFly[10];
  float grown(vec2 p,float k,float n){${calm ? 'return uEnd*.1;' : /* glsl */`float i=floor(k),f=k-i;   // n: 가장자리를 들쭉날쭉하게 하는 잡음(0~1)
    return uEnd*1.12-min(.12*length(p-uHere),.16)-.16*(i+(f<.84?f*.6:.5+(f-.84)*3.1))-.05*max(uJar.y-2.75-p.y,0.)-.1*(n-.5);`}}
`;
if (MOSS) sea.material = new THREE.ShaderMaterial({
  uniforms: seaU,
  vertexShader: SEA_FN + MOSS_FN + /* glsl */`
    // 2026-12-17 먼 단의 얇은 삼각형에서 화소 중심이 표면 밖에 있으면 거리가 음수로 보간돼 빛 번짐이 검게 꺼졌다.
    // 덮인 부분에서 위치를 읽고 카메라까지 거리를 그 자리에서 잰다.
    centroid varying vec3 vW,vN;
    void main(){
      vec2 p=position.xz,uv=(p-uFc)/uTR+.5;float e=.008+length(p-cameraPosition.xz)*.01;
      float inT=step(0.,uv.x)*step(uv.x,1.)*step(0.,uv.y)*step(uv.y,1.);
      float y=mossH(p),yx=mossH(p+vec2(e,0.)),yz=mossH(p+vec2(0.,e));
      vN=normalize(vec3(-(yx-y)/e,1.,-(yz-y)/e));
      vec3 pos=vec3(p.x,position.y+y-mossSink(p,dent(uv)*inT),p.y);
      vec4 w=modelMatrix*vec4(pos,1.);vW=w.xyz;
      gl_Position=projectionMatrix*viewMatrix*w;
    }`,
  fragmentShader: SEA_FN + MOSS_FN + rainGrove + /* glsl */`
    centroid varying vec3 vW,vN;
    void main(){
      vec2 p=vW.xz;float dj=length(p-uJar);
      vec3 eye=cameraPosition-vW;float vDist=max(length(eye),1.e-5);
      vec3 Vw=eye/vDist,L=${MOON};
      vec2 uv=(p-uFc)/uTR+.5;float px=1./${TN}.;
      float inT=step(0.,uv.x)*step(uv.x,1.)*step(0.,uv.y)*step(uv.y,1.);
      vec4 tr=field(texture2D(uTrail,uv))*inT;float d=max(tr.r,0.);vec2 b=tr.ba;
      float dx=(dent(uv+vec2(px,0.))-dent(uv-vec2(px,0.)))*inT,dz=(dent(uv+vec2(0.,px))-dent(uv-vec2(0.,px)))*inT;
      float lay=clamp(length(b)*.91+d*.64+tr.g*.2,0.,.945);
      float nk=1.-smoothstep(1.2,4.5,vDist);                                   // 잔결은 가까이에서만(멀면 반짝이 잡음이 됨)
      vec4 sk=mossK(p);
      float onSt=(1.-smoothstep(1.,1.5,abs(p.x-uFc.x)))*step(.02,sk.x+sk.y)*step(sk.x+sk.y,4.98);   // 계단 위에서만(앞바닥과 맨 윗단 너머는 제외)
      // 계단 앞면의 기울기는 픽셀마다 계단 식으로 직접 셈(정점이 성겨서 보간한 법선에 사선 줄무늬가 생겼음)
      float rt=clamp((sk.y-.86)/.14,0.,1.);
      vec3 nV=normalize(mix(vN,normalize(vec3(vN.x/max(vN.y,.2),1.,.217*6.*rt*(1.-rt)/.14)),(1.-smoothstep(1.,1.5,abs(p.x-uFc.x)))*step(.02,sk.x+sk.y)));
      float tread=smoothstep(.6,.85,nV.y);
      // 2026-12-14 푸르러진 정도: 손이 눌렀던 자리(uLush)와, 절정에 아래 계단부터 차오르는 초록(grown)
      vec4 n1=fbm4(p.x*vec4(9.,1.6,14.,4.)+vec4(0.,5.,2.,9.),p.y*vec4(9.,1.6,14.,4.)+vec4(0.,5.,2.,9.)),
        n2=fbm4(p.x*vec4(1.7,2.2,4.5,3.3)+vec4(31.,0.,11.,27.),p.y*vec4(1.7,2.2,4.5,3.3)+vec4(31.,0.,11.,27.)),
        n3=fbm4(p.x*vec4(4.,26.,3.4,23.)+vec4(0.,0.,4.,0.),p.y*vec4(4.,26.,3.4,23.)+vec4(0.,0.,4.,0.));
      float lush=texture2D(uLush,uv).r*inT,tide=0.;if(lush>.01)lush=smoothstep(.15,.75,lush*(.45+1.1*n3.y));
      float own=lush;                                                           // 손이 눌렀던 자리만. 다 푸르러진 뒤에도 새로 난 잎이라 한 톤 밝고 연두에 가까워, 물러나 보아도 알아볼 수 있음
      if(uEnd>0.){float e1=grown(p,sk.x+sk.y,mix(n3.z,n3.w,.25));float side=mix(.2,1.,smoothstep(1.9,1.05,abs(p.x-uFc.x)+.7*(n3.x-.5)));lush=max(lush,smoothstep(0.,.1,e1)*side);tide=smoothstep(-.03,0.,e1)*smoothstep(.09,.01,e1)*side;}   // tide: 번져 오는 물기의 앞 가장자리. 젖어서 짙고 번들거림
      float near=smoothstep(0.,.5,uGift);                                       // 만지기 시작해 가까이 들여다보는 정도(0이면 첫 화면 그대로). 멀리서만 그럴듯한 흉내(잔털 얼룩, 넓은 이음매 띠, 지의류 동그라미, 포자 점)를 거두고 사진의 잎 결만 남김
      vec2 q=(p-b*.009)*230.,rq=p*46.+vec2(0.,uTime*.22);
      vec4 w1=vnoise4(vec4(q.x,q.x+17.,p.x*70.,p.x*55.),vec4(q.y,q.y+17.,p.y*70.,vW.y*5.)),w2=vnoise4(vec4(p.x*110.,rq.x,rq.x+31.,p.x*120.),vec4(p.y*110.,rq.y,rq.y+31.,p.y*120.));
      float f1=w1.x,f2=w1.y,tuft=w1.z*.5+f1*.5;   // 결 무늬가 누운 쪽으로 밀림
      vec4 cu=cellM(p*15.);float dome=1.-smoothstep(.15,.8,cu.x);              // 이끼 방석: 손톱만 한 둥근 덩이가 빽빽이 붙어 있음
      float jn=smoothstep(mix(.035,.010,near),mix(.006,.002,near),sk.z+(n3.y-.5)*.02*near)*onSt;                                 // 디딤돌 사이 이음매(짙고 축축한 이끼가 차 있음)
      float nose=max(smoothstep(.95,1.,sk.y),smoothstep(.06,0.,sk.y))*onSt;      // 계단 모서리는 밟혀서 이끼가 닳음
      float st=(1.-smoothstep(.45,.75,nV.y))*smoothstep(.05,.35,n1.x);   // 계단 앞면은 대부분 돌이 드러남(이끼는 윗면에 앉음, 실제 사진 기준)
      st=max(st,smoothstep(.74,.8,n1.y)*(1.-smoothstep(.9,1.3,abs(p.x-uFc.x)))*.8*mix(1.,tread,near));   // 디딤돌 위에도 몇 군데 맨돌
      st=max(st,nose*smoothstep(.45,.7,n1.z)*.9)*(1.-jn);
      float pud=smoothstep(.78,.84,n1.w+.3*smoothstep(.6,.84,sk.y))*smoothstep(.84,.8,sk.y)*smoothstep(.5,.65,sk.y)*tread*onSt*(1.-jn);   // 디딤돌 안쪽, 다음 단 앞면 밑에 고인 작은 빗물
      pud*=smoothstep(1.02,.9,abs(p.x-uFc.x));                                  // 2026-12-14 계단 옆 비탈을 타고 올라가던 파란 띠를 없앰(물은 평평한 데만 고임)
      vec4 lf=cellM(p*3.6+5.);float la=lf.y*31.;vec2 lq=mat2(cos(la),-sin(la),sin(la),cos(la))*lf.zw;
      float leaf=step(.9,lf.y)*smoothstep(.015,-.015,mix(length(vec2(lq.x,lq.y*2.6)),abs(lq.y)*2.2+lq.x*lq.x*5.9,near)-.17)*tread*(1.-pud);   // 떨어져 젖은 잎(드문드문). 다가가서 볼 때는 양 끝이 뾰족한 잎 모양
      float lp=smoothstep(.6,.7,n2.x)*tread*onSt*(1.-pud)*(1.-jn);   // 젖은 낙엽이 모여 깔린 자리(Megascans 사진)
      vec2 suv=mix(vec2(p.x,vW.y*1.2),p,tread)*.5;                              // 디딤돌 위는 위에서, 앞면은 옆에서 본 좌표(돌 사진 한 장이 2m)
      vec3 mT=texture2D(uMossC,(suv-b*.0043)*4.).rgb*uSurfK.x,sT=texture2D(uStoneC,suv).rgb*uSurfK.y;   // Megascans 이끼(0.5m 한 장)와 이끼 낀 돌 사진(앞면은 옆에서 본 좌표라 늘어나지 않음)
      vec3 mN=texture2D(uMossN,(suv-b*.0043)*4.).xyz*2.-1.,sN=texture2D(uStoneN,suv).xyz*2.-1.;
      lp*=1.-.8*lush;leaf*=1.-.85*lush;pud*=1.-.92*lush;                        // 이끼가 낙엽을 덮고 고인 물을 빨아들임(남겨 두면 단 안쪽의 검은 틈처럼 보임)
      // 2026-12-14 가까이서 본 이끼(near)와 푸르러진 이끼(lush): 같은 사진의 잎 결을 그대로 두고 도톰한 두께와 물먹은 빛깔만 더함(따로 그린 무늬로 갈아 끼우면 실사가 펠트 천으로 바뀐 것처럼 보였음)
      float ex=max(near,lush),l=mT.g/(uSurfK.x*.038),cr=1.;vec3 nC=nV;           // l: 잎 하나하나의 밝기(사진 평균이 1), cr: 방석 사이 골의 그늘, nC: 방석까지 넣은 기울기
      if(ex>.01){
        float bank=smoothstep(1.,1.5,abs(p.x-uFc.x));mat2 R=mat2(.62,.50,-.50,.62);vec2 u2=R*mix(suv,p*.5,bank)*4.6+.37;   // 방향과 크기를 달리한 같은 사진으로 솔잎을 덮고 되풀이를 감춤. 양옆 비탈은 위에서 본 좌표만 써서 결이 늘어나지 않게
        vec3 n=texture2D(uMossN,u2).xyz*2.-1.;float w=mix(bank*near,max(bank,max(smoothstep(1.02,1.3,mT.r/(mT.g+.004)),smoothstep(.42,.58,n2.y))),lush);
        mT=mix(mT,texture2D(uMossC,u2).rgb*uSurfK.x,w);mN=mix(mN,vec3(n.xy*R*1.25,n.z),w);l=mT.g/(uSurfK.x*.038);
        float ry=(sk.y-.86)/.14,bare=smoothstep(.3,.7,sT.b/(sT.g+.001)),hang=max(smoothstep(-.12,.12,ry-.72+.9*(n1.x-.5)+.1*(l-1.)),smoothstep(.12,-.1,ry-.1-.5*(n3.y-.5)));   // 앞면: 위 모서리에서 늘어지고 아래 구석에서 올라옴. 사진에서 돌이 드러난 자리는 젖은 돌로 남김
        st=mix(st,mix(bare*(1.-hang),st*.05,tread),lush);
        vec4 c=abs(2.*vec4(n3.x,n1.x,n1.z,n3.y)-1.),q=smoothstep(0.,.5,c);          // 방석: 잡음이 접히는 자리가 골이 되어 크기가 제각각인 둥근 덩이(25cm에서 4cm까지)
        float cz=smoothstep(.36,.6,n2.x),ht=dot(q,vec4(.030,.020*cz,.011*cz,.004*cz));cr=mix(1.,smoothstep(-.06,.35,min(c.y,c.z*1.4))*(.6+.4*q.w),cz)*(.7+.3*q.x);
        vec3 X=dFdx(vW),Y=dFdy(vW),r1=cross(Y,nV),r2=cross(nV,X);float dt=dot(X,r1);vec3 slope=abs(dt)*nV-sign(dt)*(dFdx(ht)*r1+dFdy(ht)*r2);
        nC=dot(slope,slope)>1.e-20?normalize(slope):nV;   // 높이 차이로 기울기를 구함
      }
      float mo=(1.-lay)*(1.-st)*(1.-leaf)*(1.-pud)*(1.-lp);                    // 이끼가 일어서 드러난 정도
      vec3 N=normalize(nV+vec3(dx,0.,dz)*1.64+(vec3(f1-.5,0.,f2-.5)*.5*(1.-lay)+vec3(b.x,0.,b.y)*.53+vec3(cu.z,0.,cu.w)*.6*mo+vec3(mN.x,0.,mN.y)*.7*mo+vec3(sN.x,0.,sN.y)*.9*st)*nk);
      N=normalize(mix(N,normalize(nC+vec3(dx,0.,dz)*1.64+vec3(b.x,0.,b.y)*.53+mix(vec3(mN.x,mN.y*(1.-tread),mN.y*tread)*(1.-.6*lay),vec3(sN.x,sN.y*(1.-tread),sN.y*tread),st)*.9),ex*(1.-leaf)));
      N=normalize(mix(N,vec3(0.,1.,0.),pud));
      vec3 moss=mT*mix(.8,1.15,smoothstep(.3,.75,n2.y));                  // 사진 이끼 위에 넓은 얼룩만 더함
      moss=mix(moss,vec3(.14,.2,.045),smoothstep(.58,.8,n2.z)*.35);   // 노란 기가 도는 별이끼 무리
      moss=mix(moss,vec3(.085,.065,.035),smoothstep(.7,.86,n2.w)*.4*onSt);   // 말라서 갈색으로 바랜 자리
      moss=mix(moss,vec3(.20,.25,.10),smoothstep(.55,.9,tuft)*(1.-lay)*.55*nk*(1.-ex));   // 일어선 이끼 끝은 조금 밝게
      moss=mix(moss,vec3(.018,.04,.018),jn*(.75-.4*near));
      float big=n3.x,t2=smoothstep(1.,2.6,l),tip=mix(smoothstep(.5,.85,tuft),t2,ex);
      vec3 fresh=mix(mix(vec3(.014,.033,.003),vec3(.078,.136,.008),smoothstep(.25,1.1,l)),mix(vec3(.18,.27,.024),vec3(.29,.33,.045),smoothstep(.35,.7,big)),t2)*(.5+.6*big);   // 짙은 속잎에 잎끝만 연둣빛
      fresh*=mix(mix(vec3(1.),vec3(.54,.70,.66),smoothstep(.50,.56,n2.z+.16*(n1.z-.5))),vec3(1.3,1.15,1.),own)*mix(.35,1.,cr);   // 종류가 다른 짙은 이끼가 군데군데 섞임(한 가지 초록이면 잔디밭처럼 보임)
      moss=mix(moss*mix(1.,.5+.5*cr,ex),fresh,lush);
      float nap=dot(b,normalize(Vw.xz+1e-4));
      moss*=(.6+.5*mix(mix(dome,.8,ex),.6,lay))*(1.-.214*lay)*(1.+clamp(nap*.81,-.24,.31));
      vec3 stone=sT*(.85+.3*n3.x);                                         // 비에 젖은 이끼 낀 돌(사진)
      stone*=1.-.35*(1.-tread)*smoothstep(.45,.8,w1.w);   // 계단 앞면으로 흘러내린 물자국
      vec4 lc=cellM(p*7.+3.);float lk=step(.6,lc.y);
      stone=mix(stone,vec3(.29,.32,.25)*(.75+.5*w2.x),smoothstep(.4,.28,lc.x)*lk*.3*(1.-near));   // 돌에 핀 회녹색 지의류(사진에도 있어 옅게)
      stone+=vec3(.16,.18,.13)*smoothstep(.05,0.,abs(lc.x-.37))*lk*.2*(1.-near);
      vec3 alb=mix(moss,stone,st);
      alb=mix(alb,mix(vec3(.19,.085,.03),vec3(.26,.16,.05),fract(lf.y*13.))*(1.-.4*smoothstep(.012,0.,abs(lq.y)))*(1.-near*(.45+.2*smoothstep(.38,.5,abs(fract((lq.x-abs(lq.y)*1.3)*22.)-.5)))),leaf);   // 잎맥이 보이는 갈색·호박색 잎(젖어서 짙음)
      alb=mix(alb,texture2D(uLeaf,p*2.78).rgb*uSurfK.z,lp);                     // 낙엽 사진은 한 장이 0.36m
      alb*=(1.-.65*pud)*(1.-.45*tide);
      float wrap=max((dot(N,L)+.5)/1.5,0.);
      float ao=1.-.6*smoothstep(.62,.85,sk.y)*step(sk.y,.86)*tread*onSt;         // 다음 단 모서리 밑, 디딤돌 안쪽 구석은 빛이 덜 듦
      ao*=1.-.3*(1.-tread)*smoothstep(.95,.86,sk.y)*onSt;                         // 계단 앞면 아래쪽도 어둡게
      ao*=.75+.25*mix(dome,1.,ex);                                                          // 이끼 방석 사이 틈
      ao*=mix(1.,texture2D(uShade,uv).r,inT);                                    // 바위와 고사리 밑동의 그늘
      float up=mix(1.,.45+.75*smoothstep(-.6,1.,N.y),lush);                       // 2026-12-14 하늘빛은 위에서 내려옴: 방석 위쪽은 받고 아래쪽은 덜 받아, 달을 등진 앞면에도 부푼 모양이 보임
      float mu=1.+.4*smoothstep(.2,1.,uEnd);                                   // 절정 동안 엷은 구름이 걷히듯 달빛이 천천히 밝아짐
      ao*=mix(1.,mix(1.15,.5,smoothstep(0.,.75,sk.y)),lush*tread*onSt)*mix(1.,.6+.8*n2.x,lush);   // 낮은 달은 단 앞 모서리에 먼저 걸리고 안쪽으로 갈수록 다음 단에 가려짐. 넓은 얼룩도 남겨 잔디밭처럼 고르지 않게
      vec3 col=alb*((vec3(.11,.161,.158)+vec3(.081,.092,.071)*(1.-tread)*onSt*(1.-.45*lush))*up+vec3(.685,.84,.673)*mu*wrap)*ao;   // 달빛은 은빛에 가깝게(실제 달빛 사진은 덜 푸름). 계단 앞면은 하늘빛을 조금 받아 젖은 돌이 보이게
      col+=vec3(.25,.4,.15)*pow(max(dot(-Vw,L),0.),3.)*tip*mo*(1.-jn)*.35*nk;   // 달을 마주 보면 이끼 끝이 비침
      vec3 H=normalize(L+Vw);float sh=max(max(lay,st),max(max(leaf,lp)*.7,pud));
      col+=vec3(.7,.78,.95)*pow(max(dot(N,H),0.),mix(18.,160.,sh))*mix(.029,.17,max(max(lay,st*.25),leaf*.4));
      // 2026-12-14 고인 물과 배어 나온 물: 평평한 거울로 셈해서 달이 통째로 번져 종이처럼 하얗던 것을 고침. 눈높이가 낮아 실제로는 하늘보다 바로 뒤에 선 다음 단 앞면이 비치고, 달빛은 잔물결에 잘게 부서짐
      vec3 R=reflect(-Vw,normalize(vec3((w2.y-.5)*.07,1.,(w2.z-.5)*.07)));
      float rz=max((.93-sk.y)*.46,0.),ry=rz*R.y/max(-R.z,.05);                  // 뒤에 선 앞면까지의 거리, 거기 닿는 높이(앞면은 10cm)
      vec3 refl=mix(texture2D(uStoneC,vec2(p.x+rz*R.x/max(-R.z,.05),(vW.y+ry)*1.2)*.5).rgb*uSurfK.y*vec3(.20,.23,.21),vec3(.030,.040,.066),smoothstep(.06,.1,ry));
      refl+=vec3(.8,.86,1.)*pow(max(dot(R,L),0.),700.)*.35;
      col=mix(col,col*.35+refl,pud*.9);
      // 2026-12-17 잎 사이에 맺힌 작은 반사만 남는다. 풀린 속잎에 남은 물기가 늦게 빠진다.
      float seep=smoothstep(.18,.86,.47*d+.67*tr.g)*(1.-max(st,pud));
      float bead=smoothstep(.63,.84,w2.w*.55+f1*.45);
      col*=1.-.23*seep;
      col+=vec3(.26,.33,.36)*seep*bead*pow(max(dot(N,H),0.),24.)*nk;
      col+=vec3(.082,.13,.048)*max(0.,tr.g-d)*tuft*mo*nk;
      vec2 g=p*140.,c=floor(g),o=fract(g)-.5-.25*(vec2(hash(c+3.),hash(c+7.))-.5),v2=normalize(Vw.xz);
      o=vec2(dot(o,vec2(-v2.y,v2.x))/mix(1.,max(Vw.y,.25),near),dot(o,v2));       // 낮은 눈높이에서 이슬이 납작한 얼룩으로 눕지 않고 동그랗게 보이게
      float bd=step(.993-.008*lush,hash(c))*smoothstep(.32-.18*near,.1-.06*near,length(o))*mix(1.,tread,near);   // 푸르러진 자리에는 이슬이 더 맺힘
      // 2026-12-14 푸르러진 자리의 이슬: 달을 마주 보는 쪽(달 아래로 난 길)에서만, 이슬마다 다른 각도에서 번갈아 반짝임. 화면에 고르게 뿌리면 소금처럼 보였음
      float path=pow(max(dot(normalize(-Vw.xz),normalize(L.xz)),0.),30.),tw=lush>.01?pow(.5+.5*sin(hash(c+11.)*6.3+dot(Vw,vec3(70.,50.,70.))),16.)*path:0.;
      col+=vec3(.85,.9,1.)*bd*mo*nk*(.15*(1.-lush)+1.8*pow(max(dot(N,H),0.),40.)*(1.-.6*lush)+3.*lush*tw*(1.+2.*tide));   // 비가 그친 뒤 이끼 끝에 맺힌 물방울(쓸면 사라짐)
      col+=vec3(.50,.62,.40)*pow(max(dot(N,H),0.),30.)*lush*mo*mu*(.012+.14*tip);   // 젖은 잎끝마다 달빛이 맺혀, 달 쪽으로 갈수록 은은하게 반짝임
      col+=vec3(.30,.46,.14)*pow(1.-clamp(dot(N,Vw),0.,1.),3.)*pow(max(dot(-Vw,L),0.),2.)*lush*mo*(.06+.94*tip)*.22;   // 달을 등진 방석과 단 모서리의 잔털이 가장자리에서 환하게 비침
      if(uEnd>.6){                                                             // 떠오른 반딧불이 가까운 이끼를 비춤
        vec3 gl=vec3(0.);for(int i=0;i<10;i++){vec3 q3=uFly[i].xyz-vW;float r2=dot(q3,q3)+.012;gl+=uFly[i].w*max(dot(N,q3)/sqrt(r2)+.35,0.)/r2;}
        col+=alb*vec3(.80,1.,.40)*gl*.013;
      }
      vec2 sg=p*55.,sc=floor(sg);
      float spo=step(.985,hash(sc+41.))*smoothstep(.14,.05,length(fract(sg)-.5))*mo*(1.-jn)*nk*(1.-near);   // 다가가면 납작한 점으로 보여, 만지기 시작하면 진짜로 솟는 포자 자루(sprout)에 자리를 내줌
      col=mix(col,vec3(.5,.24,.1)*(.2+.8*wrap),spo);                           // 이끼 포자낭: 가늘게 솟은 끝의 작은 적갈색 알
      // 2026-12-17 병을 벗어난 뒤 바닥 한가운데에 남던 주황빛을 걷는다.
      // 한쪽으로 눕는 작은 잎에는 부드러운 띠가, 눌린 안쪽에는 짙은 녹색 그늘이 생긴다.
      float edgeSize=min(1.,length(vec2(dx,dz))*4.);
      float parted=clamp(1.05*lay-.68*d,.0,1.)*(1.-pud)*(1.-lp)*(1.-st);
      float tipSide=clamp(length(b)*.6+abs(dot(b,L.xz))*.87+.36*edgeSize,0.,1.);
      col*=1.-.23*d*(1.-pud)*(1.-st);
      col+=vec3(.037,.059,.014)*parted*tipSide*(.31+tip*.54+tuft*.51)*ao;
      col+=vec3(.12,.147,.096)*step(.911,f1)*pow(max(.0,dot(N,H)),12.)*seep;
      // 먼 곳은 비 갠 밤안개에 묻힘(예전엔 8m만 가도 파랗게 덮여 계단이 납작해 보였음)
      // 숲바닥이 끝나는 곳에서 같은 방향의 솔숲으로 이어 준다.
      vec3 canopy=grove(-Vw,1.34)*(.92+.12*uEnd);
      col=mix(col,vec3(.037,.084,.073),1.-exp(-vDist*.047));
      col=mix(col,canopy,smoothstep(5.52,15.8,vDist));
      col.rb=max(col.rb,vec2(.36*col.g,min(.16*max(col.g,col.r),.0036)));        // 2026-12-14 가까이 다가가면 짙은 초록이 화면 색 보정(AgX)에서 음수가 되어 검은 점으로 깨지던 것을 막음
      gl_FragColor=vec4(col,1.);
    }`,
});

// ── No. 09 네가 잠든 쪽의 이불 ─────────────────────────────────────────
// 2026-12-14 12/7 교수 피드백 "하늘인 줄 알았어요. 왜 침대 같은 데 안 깔고?" → 큰 달과 지평선이 있던 자리에 베개 둘과 머리맡을 놓고(사용자: "베개만 놓기"), 이불을 침대 크기로 맞춤.
//   이불: 점점이 누빈 솜이불을 누웠던 몸 모양으로 눌러 굳힌 높이(model/bed/quilt.py → quilt_tex.py → assets/models/quilt.bin, 2.24m 정사각형 384칸, 높이와 골에 드는 빛)
//   베개·시트·머리판: 빛 세 가지(어스름·달빛·온기)를 미리 구워 점마다 담음(model/bed/bed.py → assets/models/bed.glb). 온기가 번지면 함께 물듦
// 손을 쓸면 솜이 앞쪽으로 모이고 지나간 자리는 잠깐 따뜻해진다. 윗단은 한 장의 이불에 붙어 있다.
const BLANKET_FN = /* glsl */`
  uniform sampler2D uQuilt;
  uniform float uCover,uEmpty;
  uniform vec2 uPalm;
  const vec3 LM=vec3(-.866,.4435,.2323);
  float sq(float x){return x*x;}
  vec2 bq(vec2 p){return p-vec2(${BED.x.toFixed(4)},${BED.z.toFixed(4)});}
  vec2 quilt(vec2 q){return texture2D(uQuilt,clamp(vec2(q.x+1.12,1.12-q.y)/2.24,.003,.997)).rg;}
  vec2 slip(vec4 t){return t.ga*.033;}
  float sinkIn(vec4 t){return -.031*max(t.r,0.)-.067*min(t.r,0.);}
  float hollow(vec2 p){
    vec2 q=bq(p)-vec2(.372,-.085);
    q.x+=.06*q.y;
    return exp(-sq(q.x/.202)-sq(q.y/.35))*(1.-smoothstep(.31,.70,q.y));
  }
  // 같은 이불의 베개 쪽 윗단을 접은 선. 마지막으로 쓴 쪽부터 위로 당겨진다.
  float cuff(vec2 q){
    float nearHand=exp(-sq((q.x-uPalm.x)*1.52));
    float k=uCover*(1.-uEmpty*.83);
    float arc=.028*sin(q.x*4.83+.35)+.008*sin(q.x*12.3-.18)+.004*sin(q.x*26.6);
    return q.y+.369+arc+k*(.054+.085*nearHand);
  }
  float band(float d){return smoothstep(-.246,-.172,d)*(1.-smoothstep(-.019,.008,d));}
  float folds(vec2 q,vec4 t){
    float moved=length(t.ga);
    if(abs(t.r)<.0008 && moved<.001)return 0.;
    // 부푼 곳에만 잔주름이 접힌다. 결이 손이 민 방향에 직각이 되는 구간이 제일 높다.
    vec2 q1=vec2(q.x+.23*q.y,q.y-.14*q.x);
    float edge=clamp(-4.5*t.r+moved*.67,0.,1.);
    float a=sin(q1.x*92.+sin(q1.y*12.)*2.6);
    float b=sin(q1.y*112.+sin(q1.x*18.)*2.3);
    return .0049*edge*mix(a,b,.38+.39*abs(t.a));
  }
  vec2 blA(vec2 p){
    vec2 q=bq(p);
    float d=cuff(q);
    float spread=exp(-sq((q.x-uPalm.x)*1.77));
    float tug=uCover*(1.-.84*uEmpty);
    // 손이 펴 준 부분이 한쪽 베개에 닿도록 원래 누빔과 솜을 살짝 끌어 준다.
    vec2 fabric=q;
    fabric.y+=tug*(.029+.069*spread)*smoothstep(-.70,-.411,q.y)*(1.-smoothstep(-.28,.71,q.y));
    vec2 h=quilt(fabric);
    float lip=band(d);
    float shoulder=smoothstep(-.349,-.169,d)*(1.-smoothstep(-.02,.038,d));
    float lift=sin(3.14159*tug)*spread;
    float smoothTop=.109+.005*sin(q.x*11.)+.004*sin(q.x*21.4+d*11.);
    float padded=mix(h.x,smoothTop,.60*shoulder);
    padded+=(.032+.023*lift)*lip+.0114*exp(-sq((d+.024)/.024));
    padded+=.021*lift*exp(-sq((d-.101)/.152));
    return vec2(padded-.02,h.y);
  }
  float cloth(vec2 p,vec4 t){
    vec2 moved=p-slip(t);
    vec2 h=blA(moved);
    // 이미 낮아진 부분이 시트 밑으로 더 꺼지지 않게 한다.
    float support=mix(.44,1.,smoothstep(-.02,.056,h.x));
    return h.x+sinkIn(t)*support+folds(bq(moved),t);
  }
`;
if (BLANKET) {
  Object.assign(seaU, { uQuilt: { value: null }, uCover: { value: 0 }, uEmpty: { value: tagOf(KNAME)===M.choices[1][0] ? 1:0 }, uPalm: { value: new THREE.Vector2(.42,-.10) } });
  sea.material = new THREE.ShaderMaterial({
    uniforms: seaU,
    vertexShader: SEA_FN + BLANKET_FN + /* glsl */`
      varying vec3 vW;
      void main(){
        vec2 p=position.xz;vec4 tr=field(texture2D(uTrail,(p-uFc)/uTR+.5));
        vec4 w=modelMatrix*vec4(p.x,position.y+cloth(p,tr),p.y,1.);
        vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader: SEA_FN + BLANKET_FN + roomLight + /* glsl */`
      varying vec3 vW;
      float top(vec2 p){return cloth(p,field(texture2D(uTrail,(p-uFc)/uTR+.5)));}
      void main(){
        vec2 p=vW.xz;vec3 V=normalize(cameraPosition-vW);float dist=length(cameraPosition-vW);
        vec4 tr=field(texture2D(uTrail,(p-uFc)/uTR+.5));
        vec2 q=bq(p-slip(tr)),a=blA(p-slip(tr));float e=.0065,h0=cloth(p,tr);
        vec2 g=vec2(top(p+vec2(e,0.))-top(p-vec2(e,0.)),top(p+vec2(0.,e))-top(p-vec2(0.,e)))/(2.*e);
        // 홑청의 잔주름(눌린 자리 둘레에서 더 많이)과 짜임(가까이에서만)
        vec2 c=q*vec2(24.,17.)+fbm(q*6.)*2.4;vec2 cr=vec2(fbm(c+vec2(.35,0.))-fbm(c-vec2(.35,0.)),fbm(c+vec2(0.,.35))-fbm(c-vec2(0.,.35)));
        // 결의 간격과 방향을 표면에 고정하고 한 픽셀보다 작아지면 평균색으로 줄인다.
        vec2 yarn=q*vec2(235.,198.)+a.x*vec2(11.,15.)+cr*.20+tr.r*.21;
        vec2 vis=1.-smoothstep(vec2(.255),vec2(.555),fwidth(yarn));
        vec2 tw=sin(6.283185*yarn)*vis;
        float weave=dot(tw,vec2(.54,.46))+.28*tw.x*tw.y;
        float fibre=(vnoise(yarn*vec2(.51,1.21))-.5)*(.51+.49*vis.y);
        float rumple=clamp(-tr.r*5.9+length(tr.ga)*.6,0.,1.);
        vec2 wrinkle=cr*(.30*(1.-.48*tr.b)+.47*rumple)+vec2(1.,-.48)*fibre*.085;
        wrinkle+=vec2(sin(c.y*4.+cr.y*3.),cos(c.x*3.+cr.x*4.))*.081*rumple;
        vec3 N=normalize(vec3(-g.x-wrinkle.x+weave*.096,1.,-g.y-wrinkle.y+weave*.078));
        // 낮은 빛이 솜 봉우리에 걸려 지는 그림자
        float sh=1.;vec2 ld=normalize(LM.xz);
        for(int i=1;i<=8;i++){float s=.011*float(i)*(1.+.24*float(i));sh=min(sh,1.-smoothstep(-.10,.30,(top(p+ld*s)-h0-s*.4947)/(s*.5+.004)));}
        float d=cuff(q),f=band(d);
        float compressed=smoothstep(.015,.73,max(tr.r,0.));
        float rim=smoothstep(.018,.29,-tr.r);
        float heat=smoothstep(.014,.817,tr.b);
        float ao=a.y*a.y;
        // 접힌 윗단 바로 밑의 작은 그늘과 면실 두 줄. 손이 천을 끌면 선도 따라온다.
        float lipShade=exp(-sq((d-.013)/.022));
        float seam=abs(d+.042);
        float aa=min(.006,fwidth(d)*.61);
        float piping=1.-smoothstep(.0003,.0027+aa,abs(d+.023));
        float stitch=1.-smoothstep(.00028,.00142+aa,seam);
        float threads=smoothstep(-.54,.09,cos(q.x*719.+.41));
        ao*=1.-.4*lipShade;
        ao*=.62+.38*smoothstep(-.94,-.775,q.y);
        vec3 alb=mix(vec3(.748,.723,.681),vec3(.957,.864,.697),.93*f);
        alb*=.98+.05*fbm(q*5.);
        alb*=1.-.16*piping-stitch*(.33-.27*threads);
        float nl=max(dot(N,LM),0.);
        float grazing=pow(1.-max(dot(N,V),0.),4.);
        // 솜이 눌려 생긴 경사에도 시트와 옆 주름의 반사광이 닿는다.
        float drift=smoothstep(.012,.55,length(tr.ga));
        float bounce=clamp(.34*compressed+.13*heat+.263*rim+.17*drift,0.,.68);
        float skyLight=nl*mix(.16,1.,sh);
        float diffuse=mix(skyLight,.338+.393*skyLight,bounce);
        vec3 col=alb*(vec3(.016,.023,.037)*ao+vec3(.51,.604,.935)*.414*diffuse*mix(1.,ao,.43));
        col+=vec3(.36,.44,.62)*grazing*.055*ao*mix(.39,1.,sh);
        float sunStripe=softLight(vec3(q.x,vW.y-${SEA_Y.toFixed(4)},q.y));
        col+=alb*vec3(1.,.723,.456)*sunStripe*(.039+.427*nl)*(.47+.53*sh)*ao;
        float hollowWarm=hollow(p);
        float traceHeat=heat*(.681+.22*sh);
        float warmth=max(hollowWarm*(.105+.17*uGift),traceHeat);
        float side=mix(uPalm.x,.366,uEmpty);
        float nearHand=exp(-sq((q.x-side)/.565)-sq((q.y+.127)/.68));
        float shelter=mix(.27+.22*nearHand,.095+.573*nearHand,uEmpty);
        float lamplight=uEnd*(.35+.65*ao);
        float crease=clamp(ao*(.48+.62*sh)+.30*rim,.28,1.19);
        // 온기는 달빛을 받던 면섬유에 차츰 남는다. 방 전체를 덮는 색 파동은 없다.
        col*=mix(vec3(1.),vec3(1.075,.993,.919),warmth);
        col*=mix(vec3(1.),vec3(1.14,1.,.782),lamplight);
        col+=alb*vec3(.148,.095,.051)*warmth*crease*(1.-.225*compressed);
        col+=alb*vec3(.426,.225,.105)*shelter*lamplight*(.53+.45*skyLight+.20*sh);
        col+=alb*vec3(.059,.034,.019)*uGift*ao*(.21+.6*nearHand);
        col+=alb*vec3(.059,.061,.059)*rim*(.55+.7*nl);
        col+=alb*vec3(.019,.016,.011)*(.66*piping+.44*stitch*threads);
        col+=alb*vec3(.025,.029,.037)*(1.-smoothstep(.015,.33,skyLight))*(.82*drift+.63*compressed+.52*rim);
        col*=1.-.061*compressed;
        col*=1.+.141*weave+.219*fibre;
        gl_FragColor=vec4(col,1.);
      }`,
  });
  // 베개·시트·머리판: 구워 둔 빛 셋에 이불과 같은 달빛 색, 같은 온기 색을 곱함
  const ALB = { pillowL: [0.76, 0.735, 0.70], pillowR: [0.76, 0.735, 0.70], sheet: [0.70, 0.68, 0.65], head: [0.235, 0.165, 0.125], wall: [0.16, 0.145, 0.14], floor: [0.06, 0.04, 0.03] };
  const bed = new THREE.Group(); bed.position.set(BED.x, SEA_Y - 0.02, BED.z - 0.96); things.add(bed);
  const at = (f) => new URL('../assets/models/' + f, import.meta.url).href;
  // 경계가 접힌 실제 베개 양면을 따라 실밥 간격을 센다. 원본 위치·법선·구운 빛은 그대로 둔다.
  function pillowSeam(mesh) {
    const geo=mesh.geometry, xyz=geo.getAttribute('position'), n=xyz.count;
    const dist = new Float32Array(n).fill(.14);
    // bed.glb의 베갯잇은 앞면에서 시작해 8.8mm씩 재단된다. 첫 단이 실로 묶인 앞코다.
    if (/^pillow/.test(mesh.name) && geo.index && n>100) {
      const tri=geo.index.array;
      let end=1;
      while (end<n && xyz.getX(end)>xyz.getX(end-1)-.30) end++;
      if (end<n && end<220) {
        dist.fill(0,0,end);
        // 양면이 꿰매진 단을 시작으로 인접한 여섯 겹만 펼쳐 잰다.
        const last=new Float32Array(n);
        for (let ring=1;ring<=6;ring++) {
          last.set(dist);
          for (let i=0; i<tri.length; i+=3) {
            const a=tri[i], b=tri[i+1], c=tri[i+2], near=Math.min(last[a],last[b],last[c]);
            if (near>=.07) continue;
            const d=near+.0088;
            dist[a]=Math.min(dist[a],d); dist[b]=Math.min(dist[b],d); dist[c]=Math.min(dist[c],d);
          }
        }
      }
    }
    geo.setAttribute('seam',new THREE.BufferAttribute(dist,1));
  }
  loads.push(new GLTFLoader().loadAsync(at('bed.glb')).then((g) => {
    g.scene.traverse((o) => { if (o.isMesh) pillowSeam(o); });
    g.scene.traverse((o) => { if (o.isMesh) o.material = new THREE.ShaderMaterial({
      vertexColors: true, uniforms: { ...seaU, uAlb: { value: V(...ALB[o.name]) } },
      vertexShader: 'attribute float seam;varying vec3 vC,vN,vW;varying vec3 stitch;void main(){stitch=vec3(seam,position.xy);vC=color.rgb*color.rgb;vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader: GLSL + roomLight + /* glsl */`
        uniform float uTime,uGift,uEnd;uniform vec3 uAlb;varying vec3 vC,vN,vW,stitch;
        void main(){
          vec3 V=normalize(cameraPosition-vW);float all=smoothstep(.25,.75,uEnd);
          vec3 alb=uAlb*(.96+.07*fbm(vW.xy*9.+vW.zz*7.));
          vec3 n=normalize(vN);
          vec2 grainUV=(vW.xz+vW.y*vec2(.13,.85)+n.xz*.017)*vec2(206.,168.);
          vec2 v=1.-smoothstep(vec2(.27),vec2(.54),fwidth(grainUV));
          float fiber=dot(sin(grainUV*6.283),v)*.052+.18*(vnoise(grainUV*vec2(.54,.98))-.5);
          alb*=1.+step(.57,uAlb.r)*fiber;
          // 달빛을 받는 실의 앞과 실 바로 밑의 그늘. 첫 단 너머 박음질도 베개의 굴곡에 붙어 다닌다.
          float cut=stitch.x, e=max(.00092,fwidth(cut)*.81);
          float piping=1.-smoothstep(.00033,e+.00184,abs(cut-.0122));
          float crease=1.-smoothstep(.00055,e+.00277,abs(cut-.0162));
          float split=1.-smoothstep(.00045,e+.00107,abs(cut-.0273));
          float thread=.5+.5*sin(stitch.y*684.);
          alb*=1.+.23*piping-.43*crease-.21*split*(.21+thread);
          // 머리판의 세로로 눌린 경계에는 실 한 줄만 두고 광택을 낮춘다.
          float tuft=abs(fract(stitch.y/.1538)-.5);
          float wale=1.-smoothstep(.01,.024+fwidth(tuft),tuft);
          if (uAlb.r>.23 && uAlb.r<.24) alb*=1.-.23*wale*(.82+.18*cos(stitch.z*755.));
          alb*=1.+(1.-step(.30,uAlb.r))*.12*(vnoise(vW.xy*vec2(325.,222.))-.5);
          vec3 col=alb*(vec3(.015,.023,.037)*vC.r+vec3(.51,.604,.935)*.427*vC.g);
          col+=vec3(.36,.44,.62)*pow(1.-max(dot(normalize(vN),V),0.),4.)*.05*vC.r*(.3+vC.g)*step(.5,uAlb.r);
          float sunStripe=softLight(vW-vec3(${BED.x.toFixed(4)},${SEA_Y.toFixed(4)},${BED.z.toFixed(4)}));
          col+=alb*vec3(1.,.723,.456)*sunStripe*(.092*vC.r+.52*vC.g)*(1.-all*.75);
          col=mix(col,col*vec3(.95,.62,.42),all*.315);
          col+=alb*vec3(1.,.465,.176)*vC.b*(.29+.22*uGift+.64*all);             // 이불 속 온기가 베개와 머리맡에 비침
          col+=alb*vec3(1.,.51,.21)*vC.r*vC.r*all*.056;
          gl_FragColor=vec4(col,1.);
        }` }); });
    bed.add(g.scene);
  }).catch(() => {}));
  loads.push(fetch(at('quilt.bin')).then((r) => r.arrayBuffer()).then((b) => {
    const n = Math.sqrt(b.byteLength / 4), t = new THREE.DataTexture(new Uint16Array(b), n, n, THREE.RGFormat, THREE.HalfFloatType);
    t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; seaU.uQuilt.value = t;
  }).catch(() => {}));

  Object.assign(SCENE, {
    spot: [0.62, 0.60],
    base: () => { const k = THREE.MathUtils.clamp(((X.landing?.aspect ?? camera.aspect) - 0.5) / 0.9, 0, 1), m = (a, b) => a + (b - a) * k;   // 세로 화면은 자국 남은 베개와 누웠던 자리를 가운데에
      return { p: V(BED.x + m(0.30, 0.05), SEA_Y + m(0.92, 0.66), BED.z + m(1.42, 1.12)), t: V(BED.x + m(0.33, 0.07), SEA_Y - 0.02, BED.z - m(0.42, 0.58)) }; },
    top: () => { const port = camera.aspect < 0.8; return V(BED.x + (port ? 0.195 : -0.03), 0, BED.z - (port ? 0.25 : 0.42)); },   // 위에서 볼 때의 가운데: 베개까지 들어오고, 누웠던 자리가 첫 손자리에 오게
    // 이불 어디에 손을 올려도 눌린다. 마우스만 지나는 시간은 손길로 세지 않는다.
    pace: (dt,d) => pressed && onFloor ? dt*(.91+Math.min(.44,d*1.89/Math.max(.001,dt))) : 0,
    step(dt, time, on) {
      if(!on || !pressed || seaU.uCover.value>.001)return;
      seaU.uPalm.value.set(THREE.MathUtils.clamp(cur.x-BED.x,-.97,.97),THREE.MathUtils.clamp(cur.z-BED.z,-.88,.91));
    },
    async climax(){
      const empty=seaU.uEmpty.value;
      const at=THREE.MathUtils.clamp(seaU.uPalm.value.x,-.78,.78);
      const warm=tween(calm ? .84:2.61,k=>{seaU.uEnd.value=k;});
      await wait(calm ? .04:.28);
      if(state!=='climax')return;
      await Promise.all([warm,
        tween(calm ? .8:2.24,k=>{seaU.uCover.value=k;}),
        calm ? null : leanTo(V(.014,-.023,-.048),V(.031,0,-.054),2.56)
      ]);
    },
    rest(){
      const h=seaU.uEnd.value,c=seaU.uCover.value;
      if(h<.001 && c<.001)return;
      tween(calm ? .11:.83,k=>{
        seaU.uEnd.value=h*(1.-.84*k);
        seaU.uCover.value=c*(1.-k);
      });
      if(!calm)leanTo(V(0,0,0),V(0,0,0),.94);
    },
    hand: t => [.545-.184*Math.cos(t*1.55),.63-.055*Math.sin(t*2.1),t%4.1<3.65],
  });
}

// ── No. 14 달의 그늘에 고인 물결: 같은 격자를 끝없이 고인 검은 물로 ─────────────
// 바람 없는 물이 비단처럼 밤하늘과 달을 비춤. 손이 닿은 자리부터 낮고 느린 둥근 물결이 번지고, 물결이 지나는 자리 아래로 서늘한 빛이 비침
// 2026-12-14 12/7 교수 피드백("만지는 행동이 나한테 무슨 의미인지", "화면이 계속 바뀌어야 끝까지 봄"): 한 번 건드린 뒤 손을 뗀 시간으로 나아감.
//   건드리면 물에 비친 달이 가로 조각으로 흩어지고 → 가만히 두면 다시 둥글게 모이고 → 물이 거울처럼 멎으면 하늘의 별이 물속에도 하나둘 나타남.
//   하늘과 물이 아래 같은 식을 읽어서(물은 비친 방향으로) 달·별·은하수·먼 산이 위아래로 그대로 맞음. e는 눈이 어둠에 익은 정도(0이면 첫 화면 그대로)
const POOL_FN = /* glsl */`
  uniform sampler2D uMilk,uFace,uRidge;uniform vec2 uHit;uniform vec4 uStir;     // 미리 그려 둔 은하수·달 얼굴·물가 높이(아래 bake) / 손이 닿은 자리 / 비침의 흔들림(전부터 남은 것, 이번 것, 앞머리가 나아간 거리 m, 한 번이라도 건드렸는지)
  vec4 rnd(vec2 p){vec4 q=fract(p.xyxy*vec4(.1031,.1030,.0973,.1099));q+=dot(q,q.wzxy+33.33);return fract((q.xxyz+q.yzzw)*q.zywx);}
  vec3 air(vec3 d,float e){vec3 L=${MOON};float m=max(dot(d,L),0.);               // 별을 뺀 하늘빛. 눈이 어둠에 익으면 달무리와 지평선의 뿌연 빛이 걷힘. 빨강이 파랑의 5분의 1보다 적으면 톤 변환(AgX)에서 까맣게 깨짐
    vec3 c=mix(mix(vec3(.035,.055,.11),vec3(.007,.013,.029),e),mix(vec3(.004,.008,.024),vec3(.0018,.0028,.007),e),pow(clamp(d.y*1.5,0.,1.),mix(.55,.42,e)));
    c+=vec3(.42,.52,.78)*(pow(m,60.)*.2+pow(m,7.)*.07)*mix(1.,.09,e);
    return c+vec3(.2,.26,.42)*exp(-abs(d.y)*11.)*pow(max(dot(normalize(d.xz),normalize(L.xz)),0.),10.)*.55*mix(1.,.13,e);}
  vec4 moon(vec3 d,float alb,float soft,float e){                                // 달: 반지름 약 1.7도. alb는 첫 화면의 밝기. 눈이 익으면 눈부심이 가라앉고 실제 달의 얼룩이 보임
    vec2 mu=(d.xy-(${MOON}).xy)/.03;float rr=dot(mu,mu);
    return vec4(mix(vec3(1.5,1.42,1.22)*alb*(1.-.3*min(rr,1.)),vec3(1.45,1.34,1.13)*texture2D(uFace,mu*.5+.5).r,smoothstep(.2,.8,e)),smoothstep(1.+soft,.86-soft,rr)*step(d.z,0.));}
  vec2 chart(vec3 d){return vec2(d.x,.866*d.y+.5*d.z)/(1.+.5*d.y-.866*d.z);}     // 하늘을 평평하게 편 자리(별이 찌그러지지 않는 입체 사영, 가운데는 정면 30도 위)
  // 별 한 겹: 칸마다 많아야 하나, 칸 안 아무 데나. 실제처럼 어두운 별이 훨씬 많고 밝은 별은 사진처럼 조금 크게 번짐. 밝은 별부터 하나둘 켜짐. px: 화면 한 점이 덮는 크기
  vec3 star(vec2 q,float px,float S,float n,float lum,float e){
    vec2 u=q*S,i=floor(u);vec4 h=rnd(i+S);float k=h.x/n;if(k>=1.)return vec3(0.);
    vec2 o=(u-i-.5-(h.yz-.5)*.75)/(S*px),w=(.5-abs(u-i-.5))/(S*px);                // w: 칸 가장자리까지의 점 수(칸 끝에서 별이 반으로 잘리지 않게 그만큼 줄임)
    float b=lum*min(pow(k,-.85),60.)*smoothstep(0.,.13,e-.08-.74*pow(k,.35)-.05*h.y)*(1.+.2*sin(uTime*(1.+2.*h.z)+h.w*40.));
    return 1.2*(1.-exp(-b*min(min(w.x,w.y),1.)*exp(-.9*dot(o,o))/1.2))*mix(vec3(.88,.93,1.),mix(vec3(1.,.72,.44),vec3(.6,.77,1.),step(.35,h.w)),.6*smoothstep(.5,0.,k));}
  // 렌즈 효과(store.js lens)가 화면 가장자리에서 빨강은 바깥, 파랑은 안쪽 자리에서 가져와 별이 색색으로 갈라짐: 그만큼(sh) 미리 반대로 옮겨 그려 한 점으로 모이게 함
  vec3 starL(vec2 q,vec2 sh,float px,float S,float n,float lum,float e){return vec3(star(q-sh,px,S,n,lum,e).r,star(q,px,S,n,lum,e).g,star(q+sh,px,S,n,lum,e).b);}
  // sc: 화면 가운데에서 잰 자리
  // d0: 물이 멎었을 때 비칠 방향. 물결에 일그러져 한 점에 넓은 하늘이 몰리는 곳은 그만큼 별이 옅어짐
  vec3 stars(vec3 d,vec3 d0,vec2 sc,float e){
    vec2 q=chart(d),q0=chart(d0),dx=dFdx(q),dy=dFdy(q),o=sc*dot(sc,sc)*.012,sh=dx*o.x/dFdx(sc.x)+dy*o.y/dFdy(sc.y);float px=sqrt(.5*(dot(dx,dx)+dot(dy,dy))),thin=min(1.,length(vec2(length(dFdx(q0)),length(dFdy(q0))))*.75/px);
    vec4 mw=texture2D(uMilk,(q+vec2(.42,.3))/vec2(.84,.7));
    float lo=smoothstep(.0,.22,d.y)*(1.-pow(max(dot(d,${MOON}),0.),30.)),v=.45+1.1*vnoise(q*9.);   // 낮은 하늘과 달 둘레에서는 별이 묻힘
    vec3 c=(starL(q,sh,px,47.,.4*v,.06,e)+starL(q+.31,sh,px,149.,(.2+.4*mw.a)*v,.022,e)+starL(q.yx-.17,sh.yx,px,400.,.9*mw.a,.009,e)*smoothstep(.0006,.0004,px))*thin*lo*(1.-.8*smoothstep(.1,.45,dot(sc,sc)));   // 가장 잔 별은 칸이 대여섯 점보다 작아지는 화면(휴대폰)에서는 바둑판처럼 보이므로 뺌. 화면 모서리에서는 렌즈처럼 별이 흐려짐
    c.r=max(c.r,.2*max(c.g,c.b));                                                // 파랑만 남은 조각이 어두운 하늘과 섞이면 톤 변환(AgX)에서 까맣게 깨지므로 빨강을 5분의 1은 남김
    return c+mw.rgb*.055*smoothstep(.5,1.,e)*lo;}
  // 2026-12-17 산의 능선, 산 아래 안개와 불규칙한 나무 끝. 높이는 하늘과 반사에 같은 방위로 한 번씩 읽힌다.
  vec3 shore(vec3 c,vec3 d,float e){
    vec4 h=texture2D(uRidge,vec2(atan(d.x,-d.z)/2.4+.5,.5));
    float sky=d.y,px=clamp(fwidth(sky)*.71,.00052,.022);
    float range=.694+.306*smoothstep(.014,.725,e);
    float mountain=1.-smoothstep(h.r-px,h.r+px,sky);
    float woods=1.-smoothstep(h.g-px,h.g+px,sky);
    float tips=1.-smoothstep(h.b-px,h.b+px,sky);
    float valley=exp(-abs(sky-.009)*67.);
    vec3 summit=vec3(.0039,.0073,.015)*(.85+.53*valley+.35*h.a);
    vec3 bank=vec3(.00152,.00282,.00689)*(.88+valley*.42+.26*h.a);
    c=mix(c,summit,mountain*range*(.693+.231*smoothstep(.002,.046,sky)));
    c=mix(c,bank*1.75,(.515+.485*smoothstep(.075,.71,e))*woods*.74);
    c=mix(c,bank*.866,(.44+.56*smoothstep(.14,.786,e))*tips*.977);
    return c;
  }
`;
if (POOL) {
  // 잡음을 여러 번 겹쳐야 하는 그림 셋은 한 번만 그려 두고 하늘과 물이 함께 읽음(두 셰이더에 그대로 넣었더니 여는 시간이 1초 가까이 늘어남). 절정에서만 쓰므로 풍경이 열린 다음에 뒤에서 준비해 그림
  const bake = (w, h, frag) => {
    const rt = room.buffer(w, h, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), s = room.pass();
    s.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `${GLSL}varying vec2 vUv;void main(){${frag}}` })));
    const on = (f) => { if (room.closed) return; renderer.setRenderTarget(rt); f(); renderer.setRenderTarget(null); };
    room.watch(window,'mori-open', () => on(() => renderer.compileAsync(s, tCam).then(() => on(() => renderer.render(s, tCam)))), { once: true });
    return { value: rt.texture };
  };
  Object.assign(seaU, {
    uHit: { value: new THREE.Vector2() }, uStir: { value: new THREE.Vector4(0, 0, 9, 0) },
    // 은하수: 별빛이 뭉친 띠와 그 가운데를 길게 가르는 먼지(chart 자리 가로 -.42~.42, 세로 -.3~.4). 먼지는 구멍처럼 잘라 내지 않고 두께만큼 빛을 가려 결이 남음
    uMilk: bake(1024, 1024, /* glsl */`
      vec2 q=vUv*vec2(.84,.7)-vec2(.42,.3);float r=dot(q,q);vec3 d=vec3(2.*q.x,1.732*q.y+.5*(1.-r),q.y-.866*(1.-r))/(1.+r);      // chart를 거꾸로 푼 방향
      vec2 s=vec2(atan(dot(d,vec3(-.7035,.5923,-.3912)),dot(d,vec3(.568,.139,-.811))),dot(d,vec3(.426,.793,.4345)));   // 띠를 따라간 자리, 띠에서 벗어난 정도
      vec2 t=s+(vec2(fbm(s*5.+3.),fbm(s*5.+vec2(19.,11.)))-.5)*.07;
      float core=exp(-pow((s.x-.38)/.42,2.)),w=.045+.025*core;
      float g=(exp(-t.y*t.y/(2.*w*w))*(.8+.8*core)+.18*exp(-s.y*s.y/.02))*(.35+.5*fbm(t*16.+20.)+1.5*pow(fbm(t*60.+5.),2.))*(.8+.5*pow(hash(floor(vUv*1024.)),3.));
      float dust=1.2*smoothstep(.15,.8,fbm(t*vec2(6.,10.)+31.))*exp(-pow((t.y+.008)/.016,2.))+1.1*max(fbm(t*vec2(10.,30.)+7.)+.5*fbm(t*vec2(40.,90.))-.66,0.);
      vec2 ed=smoothstep(0.,.08,vUv)*smoothstep(1.,.92,vUv);g=1.3*(1.-exp(-.85*g*ed.x*ed.y*exp(-2.6*dust*exp(-t.y*t.y/.01))));
      gl_FragColor=vec4(mix(vec3(.62,.77,1.),vec3(.86,.89,1.),core*.8)*g*.7,g);`),
    // 달 얼굴: 어두운 바다(가로, 세로, 반지름)와 잔 얼룩, 가장자리 어두워짐
    uFace: bake(256, 256, /* glsl */`
      const vec3 M[10]=vec3[10](vec3(-.25,.50,.36),vec3(.28,.43,.21),vec3(.47,.15,.26),vec3(.80,.29,.12),vec3(.72,-.07,.18),vec3(.52,-.27,.11),vec3(-.66,.22,.34),vec3(-.60,-.10,.24),vec3(-.58,-.42,.13),vec3(-.24,-.32,.22));
      vec2 mu=vUv*2.-1.,f=mat2(.91,.41,-.41,.91)*mu+(vec2(fbm(mu*3.),fbm(mu*3.+9.))-.5)*.3;float s=1.;
      for(int i=0;i<10;i++)s*=1.-.8*smoothstep(1.45,.35,length(f-M[i].xy)/M[i].z);
      gl_FragColor=vec4((.5+.5*s)*(.82+.36*fbm(mu*5.+7.))*(1.-.2*min(dot(mu,mu),1.)));`),
    // 2026-12-17 물가를 한 장으로 바꾸지 않고 원경·중경·나무끝의 각도를 따로 기록한다.
    uRidge: bake(4096,1,/* glsl */`
      float a=(vUv.x-.5)*2.4;
      float fir=0.;
      for(int i=0;i<3;i++){
        float j=float(i),a0=a*(213.+j*64.)+11.5*j;
        float id=hash(vec2(floor(a0),18.+j));
        float f=abs(fract(a0)-.5-.17*(id-.5));
        float tip=(1.-smoothstep(.0,.491,f))*(.19+.81*id);
        fir=max(fir,tip);
      }
      float rim=fbm(vec2(a*7.5+1.33,2.76));
      float range=.008+.077*pow(fbm(vec2(a*1.84+3.,.7)),2.)+.023*rim+.007*fbm(vec2(a*29.,3.));
      range-=.012*smoothstep(.363,.00,abs(a-.168));
      range+=.011*sin(a*6.74-.239)-.012*smoothstep(.12,.36,a);
      float nearHill=.006+.021*fbm(vec2(a*5.7+8.,.045))+.003*fbm(vec2(a*50.,.71))+.012*rim;
      float line=.0017+.016*pow(fbm(vec2(a*4.93+1.,5.2)),1.4)+.004*fbm(vec2(a*23.,2.))+.007*fir;
      gl_FragColor=vec4(max(range,.028),nearHill,line,rim);`),
  });
  const lake=lakeMotion(seaU,calm);
  sea.material = new THREE.ShaderMaterial({
    uniforms: seaU,
    vertexShader: /* glsl */`
      centroid varying vec3 vW;centroid varying float vDist;centroid varying vec4 vP;
      void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vDist=length(w.xyz-cameraPosition);vP=gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: SEA_FN + POOL_FN + lakeField + /* glsl */`
      centroid varying vec3 vW;centroid varying float vDist;centroid varying vec4 vP;
      // 비침을 흔드는 잔물결의 기울기: 높이로는 안 보일 만큼 낮지만(1~2도) 멀리 낮게 비친 달은 이만큼에도 가로 조각으로 갈라짐. 짧은 물결이 조금 더 남음: 긴 물결만 남기면 거의 멎을 때 달이 감자처럼 찌그러져 보임
      vec2 shiver(vec2 p,float s,float fp){vec2 g=vec2(0.);float l=.95,a=-.5,w=vnoise(p*.8);
        for(int i=0;i<5;i++){float f=float(i),k=6.2832/l;vec2 n=vec2(sin(a),-cos(a));
          g+=n*cos(dot(p,n)*k-sqrt(9.8*k)*.5*uTime+f*2.4+w*(2.+f))*.06*pow(l,.35)*pow(s,1.15-.12*f)*(1.-smoothstep(.15,.5,fp/l));l*=.62;a=.75-a*.9;}
        return g;}
      void main(){
        vec2 p=vW.xz;float dj=length(p-uJar);
        vec3 V=normalize(cameraPosition-vW),L=${MOON};
        vec2 uv=(p-uFc)/uTR+.5;float px=1./${TN}.;
        float inT=step(0.,uv.x)*step(uv.x,1.)*step(0.,uv.y)*step(uv.y,1.);
        float h=dent(uv)*inT;
        float hx=(dent(uv+vec2(px,0.))-dent(uv-vec2(px,0.)))*inT,hz=(dent(uv+vec2(0.,px))-dent(uv-vec2(0.,px)))*inT;
        float nk=1.-smoothstep(2.,10.,vDist);
        float e=.2*uGift+.8*smoothstep(0.,1.,uEnd),move=(1.-.7*uGift)*(1.-.93*smoothstep(.0,.54,uEnd));
        // 아주 느린 너울과 비단 같은 잔결(바람이 없어 거의 거울)
        vec2 sw=vec2(0.);
        if(move>0.){vec2 q=p*.6+uTime*.03;mat2 m2=mat2(1.6,1.2,-1.2,1.6),M=mat2(1.);float a=.5;             // fbm의 기울기를 바로 셈(세 번 재어 빼던 것과 같은 너울, 셰이더 준비가 짧아짐)
          for(int i=0;i<5;i++){vec2 c=floor(q),f=q-c,u=f*f*(3.-2.*f);float A=hash(c),B=hash(c+vec2(1,0)),C=hash(c+vec2(0,1)),D=hash(c+1.);
            sw+=a*(6.*f*(1.-f)*vec2(mix(B-A,D-C,u.y),mix(C-A,D-B,u.x))*M);q=m2*q;M=m2*M;a*=.5;}
          sw*=.0072;sw.y-=(vnoise(p*vec2(5.,14.)+vec2(0.,uTime*.12))-.5)*.012*nk;sw*=move;}
        // 건드린 자리에서 퍼져 나가는 흔들림. 하늘빛만 비치는 곳은 덜 흔들어 물결이 화면을 덮지 않게 하고, 별이 뜬 뒤에는 어디서나 흔들림
        // 2026-12-17 새로 건드린 점에서 퍼져나가는 앞과 뒤를 함께 두어 지나간 수면부터 다시 맑아진다.
        float spacing=length(fwidth(p));
        float run=length(p-uHit);
        float gate=1.-smoothstep(uStir.z*.87-.33,uStir.z+.08,run);
        float train=smoothstep(uStir.z-3.6,uStir.z-.31,run);
        float s=gate*uStir.y*mix(.125,1.,train);vec2 g=vec2(.0);
        if(s>.002)g=shiver(p,s,spacing)*mix(smoothstep(.921,.998,dot(normalize(p-cameraPosition.xz+vec2(1.e-6)),normalize(L.xz))),1.,.056+.066*uEnd)*mix(.34,.84,smoothstep(1.6,3.6,vDist))*mix(1.,.05,smoothstep(.65,.85,V.y));
        float distant=smoothstep(.358,.482,max(abs(uv.x-.5),abs(uv.y-.5)));
        vec2 strikes=kicks(p,spacing,vDist,distant);
        // 2026-12-07 물결 기울기를 덜 세게 읽음(.5 → .32): 고리가 밝고 어두운 띠로 딱딱 끊기지 않게
        vec2 rp=vec2(hx,hz)*${TN}.*.048;float tilt=length(rp);
        rp*=.067/max(sqrt(tilt*tilt+.0048),.0001);
        rp+=strikes;
        vec3 N=normalize(vec3(-rp.x-sw.x+g.x,1.,-rp.y-sw.y+g.y));
        vec3 R=reflect(-V,N);float fr=.02+.98*pow(1.-clamp(dot(N,V),.0,1.),5.);
        vec3 refl=air(R,e);
        float m=max(dot(R,L),0.);
        vec4 mn=moon(R,.86,min(fwidth(dot(R.xy-L.xy,R.xy-L.xy))/.0009*.6,.8),e);
        float nw=max(uStir.w*gate,smoothstep(0.,.3,uGift));                      // 첫 화면의 달과 빛기둥 → 첫 흔들림이 지나간 자리부터는 달 하나가 그대로 비침(흔들리면 조각, 멎으면 둥긂)
        refl+=vec3(1.45,1.38,1.2)*smoothstep(.99955,.99975,m)*.9*(1.-nw);
        refl+=vec3(.75,.8,.95)*(pow(m,220.)*.6*mix(1.,.5,nw)+pow(m,26.)*.08)*mix(1.,.06,e);       // 달빛 길
        if(uEnd>0.){
          float scatter=clamp(length(rp)*18.+length(g)*7.4,.0,.962);
          vec3 points=stars(R,vec3(-V.x,V.y,-V.z),vP.xy/vP.w*.5,uEnd);
          // 2026-12-17 수면에서 흐트러진 별은 그 부분에서만 잠깐 어두워진다. 하늘의 같은 별은 그대로 둔다.
          refl=shore(refl+points*(.924-.789*scatter),vec3(R.x,R.y-.011,R.z),uEnd);
          refl=mix(refl,vec3(.006,.011,.021),.58*scatter);
        }else{ refl=shore(refl,vec3(R.x,R.y-.011,R.z),.0); }
        refl=mix(refl,mn.rgb*(mix(3.,1.25,e)+min(s*3.,1.)),mn.a*nw);                // 물에 부서진 달빛은 종이 조각처럼 납작하지 않게 번질 만큼 밝게
        // 2026-12-17 달빛을 받은 비탈과 그늘진 비탈이 한 쌍으로 지나간다.
        // 기울기의 절댓값에 흰빛을 더하면 물이 갈린 자리 양옆이 딱딱한 띠처럼 남는다.
        float above=smoothstep(.45,.92,V.y), activeSlope=length(rp);
        vec2 towards=normalize(L.xz);
        float face=dot(-rp,towards);
        float bank=dot(-rp,vec2(-towards.y,towards.x));
        float litSide=face*.84+bank*.26;
        vec3 deep=vec3(.004,.008,.016);
        if(above>.001 || activeSlope>.0001){
          vec2 sub=p+rp*.72+sw*.516;
          float hazy=vnoise(sub*2.14+.714*vnoise(sub*3.4));
          float fathom=.61*vnoise(sub*.82+6.1)+.39*hazy;
          deep*=1.+(fathom-.5)*above*.59;
          float glint=max(.0,litSide+.26*activeSlope);
          float fleck=.71+.59*vnoise(sub*18.+hazy);
          float ripple=(4.59*glint-.94*activeSlope+.218*h)*fleck;
          deep+=vec3(.023,.033,.057)*ripple;
          deep+=vec3(.014,.018,.021)*max(.0,-litSide)*fleck*.61;
        }
        deep+=vec3(.05,.08,.14)*smoothstep(.6,0.,dj)*.13*(1.-above);
        deep=lakebed(deep,p,V,N,e);
        vec3 col=mix(deep,refl,mix(fr,max(fr,.73),uEnd));
        col+=vec3(.6,.7,.95)*pow(max(dot(N,normalize(L+V)),0.),900.)*1.2*nk*(1.-nw);  // 물결 마루에 맺힌 달빛 반짝임
        col=mix(col,mix(vec3(.035,.05,.10),vec3(.004,.0075,.016),e),1.-exp(-abs(vDist)*mix(.04,.01,max(e,uGift))));
        col=mix(shore(air(-V,e),-V,uEnd),col,max(clamp((56.-vDist)/max(fwidth(vDist),1.e-5),0.,1.),smoothstep(0.,.3,uEnd)));   // 수평선이 한 점씩 계단지지 않게 물의 먼 끝(56m)을 하늘빛과 섞음. 먼 물가가 드러나면 위아래가 다 어두워 필요 없음
        gl_FragColor=vec4(raft(col,p,V,rp,e),1.);
      }`,
  });
  const st = seaU.uStir.value;
  let held = 0, far = 1, bow = 0;             // far: 바라보는 점을 멀리 둠, bow: 고개를 숙인 정도
  Object.assign(SCENE, {
    wet:false, off:new THREE.Vector2(9,9), listening:false, quietEnough:lake.ready,
    base: () => { const B = lake.follow(base()); B.t.sub(B.p); B.t.y-=bow; B.t.multiplyScalar(far).add(B.p); return B; },
    pace: dt=>SCENE.wet && (!pressed||touchT<STEP[0]) ? dt:0,
    seen: i=>i===1 ? (!pressed && st.z>2.5)||held>4 : st.y<(i===2 ? .5:.12),
    // 2026-12-16 두 프레임 사이에 손을 뗀 짧은 탭도 한 번으로 받음. 물결의 세기와 잦아드는 시간은 그대로.
    tap() {
      // 2026-12-17 새로 손을 댄 곳에서만 잔물결이 출발한다. 이전 반사 전체가 다시 커지지 않는다.
      const k=calm?.28:.69;
      st.set(Math.min(st.y,.27),k,0,1);
      seaU.uHit.value.set(tgt.x,tgt.z);
      SCENE.wet=true;held=0;body.classList.add('wet');
      lake.down(tgt,auto || spaceHeld ? 1 : penForce);
    },
    step(dt) {
      // 2026-12-17 손을 떼어 물이 잦아든 동안만 눈이 어둠에 익는다.
      const contact=pressed && onFloor && touchable();
      if(contact)held+=dt;
      if(!covered() && state!=='load')lake.seed(base(),camera.aspect,SEA_Y);
      lake.step(dt,cur,tU.uVel.value,press,contact,state==='climax',ndc.x,topView||viewBusy);
      st.y*=Math.exp(-dt/(calm ? .587:1.893));st.z+=dt*(calm?1.18:1.67);
      if(contact)st.y=Math.max(st.y,(calm ? .073:.112)+.126*Math.min(1,speed));
      far += ((SCENE.wet ? 7 : 1) - far) * (1 - Math.exp(-dt * 2));
      // 별이 뜨는 만큼 고개를 숙임. 편지가 위 절반을 덮는 화면(휴대폰)에서는 읽는 동안 고개를 들어, 물에 비친 달이 위에서 440px(편지 단추 바로 아래)에 오게 함
      const over = state === 'letter' && innerWidth <= 900 && innerHeight > 600;
      const low = over ? -1.92 * (0.032 + Math.atan((880 / innerHeight - 1) * Math.tan(camera.fov * Math.PI / 360))) : 0.08 * seaU.uEnd.value;
      if (!calm) bow += (low - bow) * (1 - Math.exp(-dt * 1.4));
      if (!topView && !viewBusy) setCam(P_SEA());
    },
    climax: async () => {
      // 2026-12-17 카메라가 이동 중일 때만 기다린다. 물가가 드러나는 첫 프레임에도 누름을 받는다.
      if(viewBusy)await until(()=>!viewBusy);
      if(topView)await flyView(false);
      body.classList.add('night');
      if(audible())foley.sfx('swell', { gain: 0.2 });
      // 2026-12-17 산이 보이는 중간에도 물·별빛·잎을 만질 수 있다. 손이 머무는 동안 편지를 꺼내지 않는다.
      SCENE.listening=true;
      await until(()=>state!=='climax' || (!pressed && lake.settled()));
    },
    hand: (t) => [0.55, 0.68, touchT < 1 ? T - seenAt > 4.6 && t > 0.7 : t % 18 > 0.7 && t % 18 < 1.7],   // 건드려 보라는 안내가 나온 다음 한 번 꾹 눌렀다 떼고 기다림. 편지 뒤에는 18초마다 한 번
  });
}
const POOL_SKY = `uniform float uTime,uGift,uEnd;varying vec3 vD;varying vec4 vP;${POOL_FN}` + /* glsl */`
  void main(){
    vec3 d=normalize(vD),L=${MOON};float m=max(dot(d,L),0.),e=.2*uGift+.8*smoothstep(0.,1.,uEnd);
    vec3 c=air(d,e)+vec3(.42,.52,.78)*pow(m,900.)*.5*mix(1.,.3,e);
    for(int k=0;k<2;k++){float S=k==0?140.:320.;vec3 sd=d*S,gi=floor(sd),gf=fract(sd)-.5;float hs=hash(gi.xy+gi.z*7.+float(k)*13.);   // 첫 화면의 별
      vec3 o=vec3(hash(gi.xy+1.3),hash(gi.yz+2.1),hash(gi.zx+3.7))-.5;float r=length(gf-o*.7),b=pow(hash(gi.yz+5.),6.);
      c+=step(k==0?.985:.975,hs)*smoothstep(.06+.1*b,0.,r)*mix(vec3(1.,.86,.7),vec3(.75,.85,1.),hash(gi.zx+9.))*(.25+2.2*b)*smoothstep(.02,.3,d.y)*(1.-pow(m,30.))*(1.-smoothstep(0.,.4,uEnd));}
    if(uEnd>0.)c+=stars(d,d,vP.xy/vP.w*.5,uEnd); c=shore(c,d,uEnd);
    vec4 mn=moon(d,.72+.28*fbm((d.xy-L.xy)/.03*1.7+4.),0.,e);c=mix(c,mn.rgb,mn.a);
    gl_FragColor=vec4(c,1.);
  }`;
// ── 이끼에서 튀는 물방울: 꾹 눌렀다 떼거나 빠르게 쓸면 몇 방울 튀어 오름 ─────
// 2026-12-14 1cm가 넘는 하얀 구슬로 보이던 것을 2mm쯤의 물보라로 줄임(비치는 큰 물방울은 아래 알갱이가 맡음)
const drops = MOSS ? (() => {
  const N = 48, pos = new Float32Array(N * 3), life = new Float32Array(N), vel = Array.from({ length: N }, () => V(0, 0, 0));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('life', new THREE.BufferAttribute(life, 1));
  const pts = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute float life;varying float vL;void main(){vL=life;vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=life>0.?max(2.6/-mv.z,1.5):0.;gl_Position=projectionMatrix*mv;}',
    fragmentShader: 'varying float vL;void main(){vec2 c=gl_PointCoord-.5;float r=length(c);if(r>.5)discard;gl_FragColor=vec4(vec3(.75,.85,1.)*(smoothstep(.5,.2,r)*.45+smoothstep(.16,0.,length(c+.12))*.9)*min(vL*6.,1.),1.);}',
  }));
  pts.frustumCulled = false; scene.add(pts);
  let k = 0;
  return {
    pts,
    spray(at, n, up) {
      for (let j = 0; j < n; j++) {
        const i=k++%N,a=Math.random()*6.283,s=.045+Math.random()*.146,dy=up*(.58+Math.random()*.4);
        pos.set([at.x,at.y+.009,at.z],i*3);vel[i].set(Math.cos(a)*s,dy,Math.sin(a)*s);
        life[i]=(dy+Math.sqrt(dy*dy+.1764))/9.8;
      }
    },
    step(dt) {
      for (let i = 0; i < N; i++) {
        if (life[i] <= 0) continue;
        pos[i*3]+=vel[i].x*dt;pos[i*3+1]+=vel[i].y*dt-4.9*dt*dt;pos[i*3+2]+=vel[i].z*dt;
        vel[i].y-=9.8*dt;life[i]=Math.max(0,life[i]-dt);
      }
      g.attributes.position.needsUpdate = g.attributes.life.needsUpdate = true;
    },
  };
})() : null;
// 이끼 계단의 반딧불: 계단 위를 느리게 떠다니며 깜빡임(비 갠 여름밤의 생기)
const fire = MOSS ? (() => {
  const N = 26, p = new Float32Array(N * 3), s = new Float32Array(N);
  for (let i = 0; i < N; i++) { p.set([Fc.x + (Math.random() - 0.5) * 6, SEA_Y + 0.3 + Math.random() * 0.9, jp.z - 0.8 - Math.random() * 4.5], i * 3); s[i] = Math.random(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('seed', new THREE.BufferAttribute(s, 1));
  const pts = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: { uTime: seaU.uTime, uEnd: seaU.uEnd }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uTime,uEnd;attribute float seed;varying float vA;
      void main(){float t=uTime*(.12+.1*seed)+seed*50.;
        vec3 q=position+vec3(sin(t*1.1)+.5*sin(t*2.3+seed*9.),.25*sin(t*1.7+seed*4.),cos(t*.9)+.5*cos(t*1.9+seed*6.))*.45;
        vA=pow(max(sin(uTime*(.5+.5*seed)+seed*30.),0.),3.)*(1.-smoothstep(.1,.5,uEnd));   // 느리게 켜졌다 꺼짐. 절정에서는 사라지고 새로 떠오르는 반딧불(flies)에 자리를 내줌
        vec4 mv=modelViewMatrix*vec4(q,1.);gl_PointSize=clamp(70./-mv.z,3.,10.);gl_Position=projectionMatrix*mv;}`,
    fragmentShader: 'varying float vA;void main(){float r=length(gl_PointCoord-.5);if(r>.5)discard;gl_FragColor=vec4(vec3(.8,1.,.42)*vA*smoothstep(.5,.05,r)*2.6,1.);}',
  }));
  pts.frustumCulled = false; scene.add(pts); return pts;
})() : null;

// ── 이끼: 누른 자리마다 남는 새순 ────────────────────────────────────────
// 2026-12-14 교수 피드백 "만지는 행동이 나한테 무슨 의미인지": 눌렸던 이끼가 다시 일어난 자리에 연둣빛 새순과 붉은 갈색 포자 자루가 올라와 남음.
// 솔이끼 실제 크기(잎 달린 줄기 1~2cm, 자루 2~3cm). 포기 하나 = 줄기 셋(잎 20장씩), 자루 둘(끝에 작은 삭), 잎끝 이슬 둘. 모양은 모두 꼭짓점 셰이더가 만들고,
// 포기마다 [x, z, 돋는 때, 무작위 값]만 넘김. 돋는 때가 -1이면 절정에 초록이 닿을 때(grown) 올라옴
const sprout = MOSS ? (() => {
  // 바닥 높이를 한 번만 구워 둠: 계단 쪽은 격자가 성겨 식으로 구한 높이와 몇 cm 어긋나므로, 실제로 그려지는 겉면 높이를 위에서 그려 담음
  const hRT = mkRT(), hScene = room.pass(); seaU.uGround.value = hRT.texture;
  hScene.add(new THREE.Mesh(seaGeo, new THREE.ShaderMaterial({ uniforms: seaU, side: THREE.DoubleSide, depthTest: false,
    vertexShader: SEA_FN+MOSS_FN+`
      varying vec2 vH;
      void main(){
        vec2 p=position.xz;
        vH=vec2(mossH(p),mossSink(p,1.)*40.);
        gl_Position=vec4((p-uFc)/uTR*2.,0.,1.);
      }`,
    fragmentShader: GLSL+`
      varying vec2 vH;
      void main(){
        vec2 cell=gl_FragCoord.xy/1024.;
        float tuft=vnoise(cell*31.)*.39+vnoise(cell*12.+11.)*.61;
        float alive=smoothstep(.21,.675,tuft)*smoothstep(.19,.44,vH.g);
        gl_FragColor=vec4(vH,alive,1.);
      }` })));
  hScene.children[0].frustumCulled = false;
  // 뒤에서 컴파일한 다음 한 번 그림. 그릴 버퍼를 먼저 정해 두어야 화면용과 버퍼용으로 두 번 컴파일하지 않음
  renderer.setRenderTarget(hRT); const ready = renderer.compileAsync(hScene, tCam); renderer.setRenderTarget(null);
  loads.push(ready.catch(() => {}).then(() => { renderer.setRenderTarget(hRT); renderer.render(hScene, tCam); renderer.setRenderTarget(null); }));

  // 푸르러진 자리: 눌렸던 이끼가 다시 일어나는 동안 그 자리에 조금씩 더하기만 하는 작은 그림(되읽지 않음)
  const lRT = room.buffer(512, 512, { type: half ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: false }), lScene = room.pass(), lU = { uAt: { value: new THREE.Vector3() } };
  seaU.uLush.value = lRT.texture;
  lScene.add(new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), new THREE.ShaderMaterial({ uniforms: lU, transparent: true, depthTest: false, blending: THREE.AdditiveBlending,   // 한 변 50cm
    vertexShader: `uniform vec3 uAt;varying vec2 vP;void main(){vP=position.xy*${TR / 2};gl_Position=vec4(position.xy+uAt.xy,0.,1.);}`,
    fragmentShader: 'uniform vec3 uAt;varying vec2 vP;void main(){gl_FragColor=vec4(vec3(uAt.z*exp(-dot(vP,vP)/.0085)),1.);}' })));
  lScene.children[0].frustumCulled = false;

  const phone=innerWidth<760,NA=phone?200:320,NB=phone?360:900,N=NA+NB;
  // 2026-12-17 새순이 돋기 전부터 눌리고 일어나는 짧은 잎. 높은 계단과 돌틈에는 뿌리지 않는다.
  plantMat({scene,transfer,seaU,SEA_Y,phone});
  const P = [], Q = [], I = [];
  const strip = (type, stem, n, u) => { const o = P.length / 3, r = Math.random(); for (let i = 0; i <= n; i++) for (const s of [-1, 1]) { P.push(type, stem, i / n); Q.push(u, s, r); }
    for (let i = 0; i < n; i++) I.push(o + 2 * i, o + 2 * i + 1, o + 2 * i + 2, o + 2 * i + 1, o + 2 * i + 3, o + 2 * i + 2); };
  for (let s = 0; s < 3; s++) {
    for (let j = 0; j < 20; j++) strip(0, s, 2, (j + 0.5) / 20);
    if (s < 2) { strip(1, s, 6, 1); strip(2, s, 1, 1); strip(3, s, 1, 0.6 + 0.3 * s); }
  }
  const g = new THREE.InstancedBufferGeometry(); g.setIndex(I); g.instanceCount = 1;
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aux', new THREE.Float32BufferAttribute(Q, 3));
  const inst = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('iA', inst);
  for (let i = 0; i < NA; i++) inst.setXYZW(i, 0, 0, 1e9, 0);
  // 절정 몫: 무리마다 포기 수와 퍼진 넓이가 다름(서너 포기~열댓 포기). 절반 넘게는 단마다 앞쪽(달빛이 뒤에서 들어 가장 잘 보임), 나머지는 디딤돌 윗면과 앞바닥
  for (let i = NA, cx = 0, cz = 0, left = 0, w = 0; i < N; i++) {
    if (!left--) { const r = Math.random(), st = 1 + Math.floor(Math.random() ** 1.5 * 5); left = 2 + Math.random() ** 2 * 15 | 0; w = 0.03 + 0.012 * left * Math.random();
      cx = Fc.x + (Math.random() * 2 - 1) * (phone ? 0.6 : 1.05); cz = jp.z - 0.45 - 0.46 * (r < 0.58 ? st + 0.05 + 0.3 * Math.random() ** 2 : r < 0.75 ? st + 0.7 * Math.random() : -1.3 * Math.random()); }
    inst.setXYZW(i, cx + (Math.random() + Math.random() - 1) * w, cz + (Math.random() + Math.random() - 1) * Math.min(w, 0.02 + 0.05 * Math.random()), -1, Math.random());
  }
  const uPx = { value: 800 };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { ...seaU, uPx, uY: { value: SEA_Y } }, transparent: true, side: THREE.DoubleSide,
    vertexShader: SEA_FN + MOSS_FN + /* glsl */`
      attribute vec3 aux;attribute vec4 iA;uniform sampler2D uGround;uniform float uY,uPx;
      varying vec4 vK;varying vec3 vW,vN,vS,vC;varying float vL;                   // vK: 종류, 길이 방향, 좌우, 덮인 정도. vL: 달빛이 드는 정도(낮은 달이라 밑동은 옆 포기에 가려 어둡고 끝만 밝음)
      vec2 cs(float a){return vec2(cos(a),sin(a));}
      void main(){
        gl_Position=vec4(2.,2.,2.,1.);vN=vec3(0.,1.,0.);vS=vW=vC=vec3(0.);vK=vec4(0.);vL=1.;
        bool late=iA.z<0.;float age=late?uEnd:uTime-iA.z;if(age<=0.)return;        // 아직 돋지 않음
        float ty=position.x,st=position.y,al=position.z,u=aux.x,sd=aux.y,rn=aux.z,seed=iA.w;
        if(late&&ty<.5&&rn>.55||ty>2.5&&fract(seed*17.+st*.41)>.5||(ty==1.||ty==2.)&&fract(seed*31.+st*.37)>(late?.2:.5))return;   // 절정에 돋는 포기는 멀리서 보므로 잎을 덜고, 자루와 이슬은 몇 포기에만
        vec3 h=vec3(hash(vec2(seed*9.,st+1.)),hash(vec2(seed*7.,st+7.3)),hash(vec2(seed*5.,st+13.7)));
        if(late){${calm ? 'age=9.;' : 'vec4 m=mossK(iA.xy);age=grown(iA.xy,m.x+m.y,fbm(iA.xy*3.4+4.))*6.6;'}}
        age-=h.x*.9+st*.12;                                                         // 줄기마다 늦고 빠름
        float k=clamp(age/(1.2+.9*h.y),0.,1.),g=1.-pow(1.-k,2.4),gs=1.-pow(1.-clamp((age-.6)/(1.3+h.z),0.,1.),2.2);   // 잎 줄기가 먼저, 포자 자루는 조금 뒤에. 쑥 올라와 천천히 멎음
        if(k<=0.||((ty==1.||ty==2.)&&gs<=0.))return;
        vec2 b=iA.xy+(.002+.012*h.y)*cs(seed*6.283+st*2.2+h.z),uv=(b-uFc)/uTR+.5;float e=.006;
        vec4 tr=field(texture2D(uTrail,uv));float d=max(tr.r,0.);
        vec2 gr=vec2(texture2D(uTrail,uv+vec2(e,0.)).r-tr.r,texture2D(uTrail,uv+vec2(0.,e)).r-tr.r);
        // 굽은 정도: 막 돋을 때는 고개를 숙였다가 펴지고, 손이 누르면 눌린 자리 바깥으로 눕고, 바람에 아주 조금 흔들림
        vec2 bend=cs(h.z*40.)*(.16+1.2*pow(1.-k,1.5))+tr.ba*.8-gr/(length(gr)+.01)*d*1.3+.035*vec2(sin(uTime*1.3+b.x*5.+h.x*6.),sin(uTime*1.7+b.y*5.+h.y*6.));
        bool leafy=ty<.5||ty>2.5;
        float hk=late?1.2:.6+.5*smoothstep(.1,1.2,texture2D(uLush,uv).r)+.6*min(uEnd,1.4);      // 오래 누른 자리일수록 크게 자라고, 절정에 더 자람(물러나 보아도 내가 누른 자리가 보이게)
        float hL=(.007+.018*h.z)*hk*g,hS=(.024+.022*h.y)*hk*gs,top=leafy?hL*(.1+.9*u):hS*(ty>1.5?1.:al);   // 잎 달린 줄기 높이, 포자 자루 높이
        float am=min(length(bend),1.5),a1=am*clamp(top/.02,0.,1.2);vec2 bd=bend/max(length(bend),1e-4);
        vec3 c=vec3(bd.x*sin(a1)*top*.7,top*cos(a1*.8),bd.y*sin(a1)*top*.7),T=normalize(vec3(bd.x*sin(a1),cos(a1)+.05,bd.y*sin(a1)));   // 줄기 위의 점과 그 자리의 방향
        float w=0.;
        if(leafy){                                                                  // 잎: 아래쪽은 벌어져 처지고 위로 갈수록 모여 별 모양
          float r2=fract(rn*7.3),az=u*43.2+rn*2.4+seed*20.,el=mix(1.45,mix(-.1,1.2,u*u)+.9*(r2-.5),smoothstep(.3,1.,g)),ll=(.0036+.0046*r2)*(1.-.25*u)*smoothstep(0.,.7,g),s=ty<.5?al:1.;
          vec3 D=normalize(vec3(cos(az)*cos(el),sin(el),sin(az)*cos(el))+T*.35);
          c+=D*ll*s;c.y-=ll*.3*s*s*(1.-.6*u);T=normalize(D-vec3(0.,.6*s*(1.-.6*u),0.));w=(late?.0009:.0005+.0005*min(uEnd,1.))*(1.-.97*s*s);
          vC=mix(vec3(.014,.042,.010),mix(vec3(.13,.27,.035),vec3(.27,.36,.065),h.x),smoothstep(.1,1.,u*.65+.4*s))*(.7+.6*rn);   // 아래는 짙고 새로 난 끝은 연둣빛
        }else{w=.0002;vC=mix(vec3(.14,.07,.022),vec3(.42,.15,.05),al);}          // 포자 자루: 붉은 갈색
        vL=smoothstep(.001,.016,c.y)*(.6+.4*h.y);
        c+=vec3(b.x,uY+texture2D(uGround,uv).r-mossSink(b,d)-.002,b.y);
        vec3 V=normalize(cameraPosition-c);float px=uPx/length(cameraPosition-c),cov=1.;
        vec3 S=normalize(cross(T,V));
        if(ty==2.){float q=smoothstep(.55,1.,gs);vec3 ax=normalize(T+vec3(bd.x,-.25,bd.y)*.9);S=normalize(cross(ax,V));   // 삭: 자루 끝에 비스듬히 달린 작은 알
          c+=ax*(al*.0030-.0004)*q;w=.0007*q;vC=mix(vec3(.20,.19,.05),vec3(.36,.15,.05),h.x);}
        if(ty==3.){float q=smoothstep(.85,1.,k)*(.0003+.0004*rn),r=max(q,.9/px);cov=q*q/(r*r);w=r;                          // 이슬: 늘 카메라를 보는 동그라미
          vec3 U=cross(V,normalize(cross(V,vec3(0.,1.,0.))));S=normalize(cross(U,V));c+=U*(al*2.-1.)*-r;
          vC.x=pow(.5+.5*sin(h.y*40.+dot(V,vec3(70.,50.,70.))),6.);}                // 달이 맺히는 각도가 이슬마다 다름
        else{float m=max(w,.6/px*(ty<.5?1.-.6*al:1.));cov=w/m;w=m;}                // 한 화소보다 가는 것은 한 화소로 그리고 그만큼 옅게(계단 현상이 없게)
        c+=S*sd*w;vW=c;vS=S;vN=normalize(cross(S,T));vN*=sign(dot(vN,V)+1e-4);vK=vec4(ty,al,sd,cov${calm ? '*(late?min(uEnd,1.):1.)' : ''});
        gl_Position=projectionMatrix*viewMatrix*vec4(c,1.);
      }`,
    fragmentShader: GLSL + /* glsl */`
      uniform float uTime;varying vec4 vK;varying vec3 vW,vN,vS,vC;varying float vL;
      void main(){
        vec3 V=normalize(cameraPosition-vW),L=${MOON},amb=vec3(.075,.078,.085),moon=vec3(.72,.74,.82);float a=vK.w,back=pow(max(dot(-V,L),0.),3.),ty=vK.x;vec3 col;
        if(ty>2.5){                                                                // 이슬: 뒤의 하늘이 거꾸로 맺혀 아래가 밝고, 달이 한 점으로 모임
          vec2 q=vec2(vK.z,1.-2.*vK.y);float r2=dot(q,q);if(r2>1.)discard;
          col=mix(vec3(.015,.03,.012),vec3(.07,.095,.12),smoothstep(.3,-.8,q.y))+vec3(4.,4.2,4.1)*vC.x*exp(-dot(q-vec2(-.15,-.4),q-vec2(-.15,-.4))*9.);
          a*=smoothstep(1.,.6,r2)*(.35+.65*vC.x);
        }else{
          float x=vK.z;vec3 N=normalize(vN+vS*x*.8);
          if(ty>1.5){float y=vK.y*2.-1.,r2=x*x+y*y;if(r2>1.)discard;a*=smoothstep(1.,.75,r2);}
          else a*=clamp((1.-abs(x))/max(fwidth(x),1e-4),0.,1.);
          float wrap=max((dot(N,L)+.5)/1.5,0.),thru=max(dot(-N,L),0.);
          col=vC*(amb*(.35+.65*vL)+moon*wrap*vL)+vC*vec3(1.,1.1,.5)*moon*thru*(.45+1.9*back)*vL*(ty>.5?.45:1.);   // 달이 앞에 있어 빛이 얇은 잎을 지나옴(자루와 삭은 속이 차 덜 비침)
        }
        col=mix(col,vec3(.03,.038,.055),1.-exp(-length(cameraPosition-vW)*.075));
        if(a<.02)discard;
        gl_FragColor=vec4(col,a);
      }`,
  }));
  mesh.position.y = -99;                                // 자리는 셰이더가 정함. 초점(BokehPass)용 깊이를 잴 때는 이 높이로 그려져 화면에서 빠짐(흐림은 바로 밑 바닥과 같게)
  mesh.frustumCulled = false; mesh.renderOrder = -1; mesh.raycast = () => {}; scene.add(mesh);
  let head = 0;
  return {
    // 눌렸던 자리 둘레에 두세 포기씩 모여 나게 심음
    plant(x, z, n, t) {
      for (let a = 0, r = 0, late = 0, left = 0; n > 0; n--) {
        if (!left--) { left = 1 + Math.random() * 2 | 0; a = Math.random() * 6.283; r = 0.085 * Math.sqrt(Math.random()); late = Math.random() * 0.9; }
        inst.setXYZW(head, x + Math.cos(a) * r + (Math.random() - 0.5) * 0.026, z + Math.sin(a) * r + (Math.random() - 0.5) * 0.026, t + late + Math.random() * 0.3, Math.random());
        head = (head + 1) % NA;                           // 자리가 모자라면 가장 오래된 포기부터 옮겨 심음
      }
      inst.needsUpdate = true; g.instanceCount = Math.max(g.instanceCount, head || NA);   // 심은 데까지만 그림
    },
    all() { g.instanceCount = N; },                       // 절정에 돋는 몫까지 그림. 그 전에는 심은 것이 없으면 그리지 않아 첫 화면이 무거워지지 않음
    // 이 자리를 amt만큼 더 푸르게(늘 한 번은 그려서 셰이더가 덮개 아래에서 준비되게 함)
    green(x, z, amt) {
      lU.uAt.value.set((x - Fc.x) / TR * 2, (z - Fc.y) / TR * 2, amt);
      renderer.autoClear = false; renderer.setRenderTarget(lRT); renderer.render(lScene, tCam); renderer.setRenderTarget(null); renderer.autoClear = true;
    },
    uPx, frame() { uPx.value = renderer.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360)); },
  };
})() : null;
// 절정: 맨 위 계단까지 푸르러지면 둘레의 이끼에서 반딧불 열 마리가 떠오름. 저마다 다른 때에 천천히 켜졌다 잦아들며 떠다니고, 가까운 이끼에도 빛이 비침(uFly: 자리와 밝기)
const flies = MOSS ? (() => {
  const at = Array.from({ length: 10 }, () => new THREE.Vector4(0, -9, 0, 0)), R = Math.random, wide = innerWidth < 760 ? 0.6 : 1;
  const own = at.map((_, i) => ({ x: Fc.x + (0.2 + (i / 9 * 2 - 1) * 1.1 + (R() - 0.5) * 0.5) * wide, z: jp.z - 0.7 - 2.6 * ((i * 0.618) % 1) - 0.3 * R(), late: 2.6 * R(), up: 0.1 + 0.42 * R(), d: 2.6 + 2.2 * R(), p: 9 * R(), a: 1 + R() }));
  seaU.uFly = { value: at };
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at.flatMap((_, i) => [i, 0, 0]), 3));
  const pts = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: { uFly: seaU.uFly, uPx: sprout.uPx }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'uniform vec4 uFly[10];uniform float uPx;varying float vA;void main(){vec4 f=uFly[int(position.x)],mv=viewMatrix*vec4(f.xyz,1.);vA=f.w;gl_PointSize=f.w>.004?clamp(uPx*(.11+.09*fract(position.x*.618))/-mv.z,12.,90.):0.;gl_Position=projectionMatrix*mv;}',
    fragmentShader: 'varying float vA;void main(){float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;gl_FragColor=vec4((vec3(1.,.98,.5)*exp(-r*r*150.)*6.+vec3(.5,.78,.16)*(exp(-r*r*22.)*.5+exp(-r*r*5.)*.07*(1.-r)))*vA,1.);}',
  }));
  pts.frustumCulled = false; scene.add(pts);
  let t0 = 0;
  return (time) => {
    if (seaU.uEnd.value < 0.78) { t0 = time; return; }
    own.forEach((f, i) => {
      const t = time - t0 - f.late, u = ((time + f.p) / f.d) % 1, w = calm ? 0 : 1, s = f.a;
      if (t < 0) return;
      if (!i) { f.x = seaU.uHere.value.x; f.z = seaU.uHere.value.y; f.up = 0.09; }   // 한 마리는 내가 마지막으로 누른 자리의 새순 곁에 머묾
      const rise = calm ? 1 : 1 - Math.exp(-t / 3.5), y = SEA_Y + 0.03 + 0.1 * THREE.MathUtils.clamp((jp.z - 0.45 - f.z) / 0.46, 0, 5) + (Math.abs(f.x - Fc.x) > 1.2 ? 0.12 : 0);
      at[i].set(f.x + w * rise * (0.16 * Math.sin(t * 0.43 * s + f.p) + 0.07 * Math.sin(t * 1.1 * s)), y + rise * (f.up + w * 0.05 * Math.sin(t * 0.9 * s + f.p)), f.z + w * rise * (0.14 * Math.sin(t * 0.37 * s + 2 * f.p) + 0.05 * Math.sin(t * 1.3)),
        Math.min(1, t) * THREE.MathUtils.smoothstep(u, 0, 0.1) * Math.exp(-Math.max(0, u - 0.12) * 3.4) * (1 - THREE.MathUtils.smoothstep(u, 0.85, 1)));
    });
  };
})() : null;
if (MOSS) {
  const marks = [];                                      // 손이 눌렀던 자리 {x, z, deep 눌린 시간, t 마지막으로 닿은 때}
  const { lerp, smoothstep, clamp } = THREE.MathUtils, SPOT = [[0.54, 0.70], [0.66, 0.75], [0.45, 0.74], [0.60, 0.66], [0.72, 0.70], [0.50, 0.80]];
  let rose = 1e9, look = null;                           // rose: 눌렸던 이끼가 처음 다시 일어난 때, look: 그 자리
  const eye = { near: 0, rise: 0 };                      // 카메라: 첫 새순을 들여다보려고 몸을 숙인 정도, 절정에서 계단 위로 고개를 든 정도
  const move = (key, to, sec) => { const from = eye[key], set = (k) => { eye[key] = lerp(from, to, k); if (!topView) setCam(P_SEA()); };
    if (!calm) { tween(sec, set); return; }
    // 움직임 줄이기: 카메라를 옮기는 대신, 방금 그린 화면을 한 장 떠서 위에 겹쳐 두고 1초 동안 걷음(wait 다음 일은 그 프레임을 그린 직후에 이어지므로 화면이 남아 있음)
    wait(0).then(() => {
      const s = document.createElement('canvas'); s.width = canvas.width; s.height = canvas.height; s.getContext('2d').drawImage(canvas, 0, 0);
      s.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none'; canvas.after(s); set(1);
      s.animate({ opacity: [1, 0] }, 1000).onfinish = () => s.remove();
    }); };
  const gaze = new THREE.Mesh(); scene.add(gaze);         // 절정과 편지 동안 초점을 계단 가운데에 둠(초점은 포인터가 맞힌 가장 가까운 물체로 정해지므로, 그때만 포인터 바로 앞에서 맞은 것으로 답함)
  gaze.raycast = (_, hits) => { if (SCENE.hold) hits.push({ distance: 0, point: V(Fc.x, SEA_Y + 0.2, lerp(jp.z - 0.6, jp.z - 0.85, eye.rise)), object: gaze }); };
  Object.assign(SCENE, {
    spot: SPOT[0],
    base: () => {
      const B = base(), k = clamp(((X.landing?.aspect ?? camera.aspect) - 0.5) / 1.1, 0, 1), to = (p, t, q) => { B.p.lerp(p, q); B.t.lerp(t, q); };   // k: 세로 화면 0, 넓은 화면 1
      if (look) { const p = V(look.x - 0.03, look.y + lerp(0.24, 0.17, k), look.z + lerp(0.56, 0.41, k)); to(p, V(look.x - lerp(0, 0.02, k), p.y - lerp(0.25, 0.21, k), look.z - 0.45), eye.near); }   // 새순이 안내 글보다 위에 오게 조금 내려다봄
      to(V(0.80, lerp(1.86, 1.76, k), 1.03), V(lerp(0.88, 0.57, k), lerp(1.70, 1.33, k), -1.44), eye.rise);   // 내가 틔운 새순이 화면 아래쪽에 남고, 그 너머로 맨 위 계단까지 보이는 자리
      return B;
    },
    pace:(dt,d)=> ((pressed && onFloor) || marks.some(m=>!m.up) || Math.abs(T-rose-1.2)<1.2) ? dt : 0,
    seen: (i) => T - rose > [0, 0.3, 2, 2][i],            // 둘째 안내는 이끼가 다시 일어난 뒤, 셋째 안내는 새순이 올라온 뒤
    step(dt, time, on) {
      sprout.frame(); flies(time);
      // 2026-12-17 빠르게 스친 모든 점에 한꺼번에 새순이 피지 않고 충분히 눌러 준 포기부터 일어난다.
      if(on && pressed && press>.33){
        let m=marks.find(q=>!q.up && Math.hypot(q.x-cur.x,q.z-cur.z)<.069);
        if(!m && speed<.77 && marks.length<16)marks.push(m={x:cur.x,z:cur.z,y:cur.y,deep:0});
        if(m){
          m.deep=Math.min(1.5,m.deep+dt);m.t=time;
          seaU.uHere.value.set(cur.x,cur.z);
        }
      }
      // 손이 떠나면 이끼가 일어나면서 그 자리가 푸르러지고, 다 일어난 1초 뒤에 새순이 돋음. 떼지 않고 쓸기만 해도 지나온 자리마다 올라옴
      if (!marks.length) sprout.green(9, 9, 0);
      for (let i = marks.length - 1; i >= 0; i--) {
        const m = marks[i], age = time - m.t;
        if(m.deep<.076 && age>.17){marks.splice(i,1);continue;}
        if(age>.32)sprout.green(m.x,m.z,dt*(.46+m.deep)*.81);
        if(age>.85+.2*m.deep && !m.up){
          m.up = true; sprout.plant(m.x, m.z, 12 + (m.deep * 9 | 0), time); rose = Math.min(rose, T);
          if (!look && !topView && !viewBusy && !pressed) { look = V(clamp(m.x, Fc.x - 0.7, Fc.x + 0.7), m.y, clamp(m.z, -1.2, 0.5)); move('near', 1, 3.6); }   // 처음 돋는 자리로 몸을 숙여 들여다봄(위에서 보는 동안은 그대로 두고, 돌아온 다음 자리에서)
        }
        if (age > 2.4) marks.splice(i, 1);
      }
      if (seaU.uEnd.value >= 1 && seaU.uEnd.value < 1.8) seaU.uEnd.value += dt / 6.6;   // 맨 위 계단의 새순까지 마저 자람
    },
    async climax() {
      await until(() => !viewBusy); if (topView) await flyView(false);   // 위에서 보기로 막 떠오르는 중이었으면 마저 오른 뒤 돌아옴(공용 쪽은 이때 돌려놓지 못함)
      SCENE.hold = true; sprout.all();                    // 카메라가 움직이는 동안 손이 바닥을 끌고 다니지 않게. 눌려 있던 이끼도 이때 함께 일어남
      if(audible())foley.sfx('swell', { gain: 0.26, rate: 0.8 });
      wait(calm ? 0 : 0.8).then(() => move('rise', 1, 6));
      let n = 0;
      await tween(calm ? 1 : 6.6, (k) => {
        seaU.uEnd.value = k;
        if (k * 7 > n + 1) {
          n++;
          if (audible()) foley.sfx('drip', { gain: 0.10 + Math.random() * 0.1, rate: 0.7 + Math.random() * 0.5, pan: Math.random() - 0.5 });
        }
      }, (k) => k);
      await wait(calm ? 0 : 0.6);
    },
    rest() { SCENE.hold = false; move('rise', 0, 3); },
    hand: (t) => {                                       // 한 자리를 꾹 눌렀다 떼고, 일어나는 걸 잠깐 본 다음 옆으로
      const n = Math.floor(t / 2.8), f = t / 2.8 - n, k = smoothstep(f, 0.72, 1), a = SPOT[n % 6], b = SPOT[(n + 1) % 6];
      return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), f > 0.04 && f < 0.46];
    },
  });
}

// ── 먼 숲, 수평선, 운해와 달그늘. 이불은 실내라서 천구를 쓰지 않는다. ──
const skyV='varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
const outside=WAVE ? summerSea : MOSS ? rainGrove : DAWN_SKY+highAir;
const backdrop=WAVE ? 'vec3 c=july(d,.16);' : MOSS ?
  'vec3 c=grove(d,.58)*(.92+.12*uEnd);' :
  'float k=dawnK();vec3 c=cirrus(morning(d,dawnSky(vec3(.0),d,k),uSun,k),d,k)+sunEdge(d,k);';
const sky = new THREE.Mesh(new THREE.SphereGeometry(60, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, uniforms:seaU,
  vertexShader:POOL ? 'varying vec3 vD;varying vec4 vP;void main(){vD=position;gl_Position=vP=projectionMatrix*modelViewMatrix*vec4(position,1.);}' : skyV,
  fragmentShader:POOL ? GLSL + POOL_SKY : BLANKET ? 'void main(){gl_FragColor=vec4(0.);}' :
    GLSL + outside + (MOSS ? 'uniform float uEnd;' : '') + 'varying vec3 vD;void main(){vec3 d=normalize(vD);' + backdrop + 'gl_FragColor=vec4(c,1.);}'
}));
sky.userData.noFocus = true; sky.raycast = () => {}; sky.visible = !BLANKET;scene.add(sky);
const moon = new THREE.DirectionalLight(MOSS?0xe6f2db:WAVE?0xffbe84:0x9db4ff, MOSS?1.66:1.5);
moon.position.set(MOSS?-1.88:1.59,MOSS?5.1:WAVE?.61:1.15,MOSS?-8.4:-9.86);
const amb = new THREE.AmbientLight(MOSS?0xb8d9bf:WAVE?0xa299a8:0x243154,MOSS?.64:WAVE?.69:.9);scene.add(moon,amb);

// ── Fab(Quixel Megascans) 소품: 이끼 계단의 바위·고사리, 바닷가의 유목·조개 ─────────
// 바닥 높이는 셰이더와 같은 식을 자바스크립트로 옮겨 계산함
(() => {
  if (!WAVE && !MOSS) return;
  const fr = (x) => x - Math.floor(x), ss = (a, b, x) => { const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const hash = (x, y) => { let px = fr(x * 123.34), py = fr(y * 456.21); const d = px * (px + 45.32) + py * (py + 45.32); return fr((px + d) * (py + d)); };
  const vn = (x, y) => { const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1); return (a + (b - a) * ux) * (1 - uy) + (c + (d - c) * ux) * uy; };
  const fbm = (x, y) => { let v = 0, a = 0.5; for (let i = 0; i < 5; i++) { v += a * vn(x, y); [x, y] = [1.6 * x - 1.2 * y, 1.2 * x + 1.6 * y]; a *= 0.5; } return v; };
  const mossH = (x, z) => {                                                                // MOSS_FN의 mossH와 같은 식
    const k = THREE.MathUtils.clamp((jp.z - 0.45 - z + 0.06 * (fbm(x * 0.8, 1.3) - 0.5)) / 0.46, 0, 5), i = Math.floor(k), f = k - i, sx = x / 0.62 + hash(i, 3);
    let h = 0.1 * (i + ss(0.86, 1, f)) + 0.012 * (hash(i, Math.floor(sx)) - 0.5) * (f <= 0.86 ? 1 : 0);
    const side = ss(1, 1.5, Math.abs(x - Fc.x)); h = h * (1 - side) + (0.1 * k + 0.12 + 0.12 * fbm(x * 1.3, z * 1.3)) * side;
    h += 0.022 * ss(0.35, 0.8, fbm(x * 3.1, z * 3.1)) + 0.006 * vn(x * 25, z * 25);
    const far = Math.hypot(x - jp.x, z - jp.z); return h - 0.7 * ss(4, 14, far) + 0.25 * (fbm(x * 0.12, z * 0.12) - 0.5) * ss(5, 25, far);
  };
  // 2026-12-14 실제로 그려지는 겉면: 격자 점의 높이를 세모로 이은 것. 위쪽 계단은 한 칸이 8cm라 식으로 구한 높이와 어긋나서 돌이 떠 있고 밑판이 보였음
  const cell = (o, v) => { const a = seaGeo.attributes.position.array, st = o ? 341 * 3 : 3; let i = 0, j = 340; while (j - i > 1) { const m = (i + j) >> 1; if (a[m * st + o] <= v) i = m; else j = m; } const p = a[i * st + o]; return [p, a[j * st + o], (v - p) / (a[j * st + o] - p)]; };
  const skin = (x, z) => { const [x0, x1, u] = cell(0, x), [z0, z1, v] = cell(2, z), b = mossH(x1, z0), c = mossH(x0, z1);
    return u + v < 1 ? mossH(x0, z0) * (1 - u - v) + b * u + c * v : mossH(x1, z1) * (u + v - 1) + b * (1 - v) + c * (1 - u); };
  const shoreZ = (x) => tU.uZ0.value + beachOffset(x);
  const ground = (x, z) => SEA_Y + (MOSS ? skin(x, z) : -.038 * ss(0, -2.8, z - shoreZ(x)));
  const g = new THREE.Group(); things.add(g);
  // 받은 모델을 크기(가장 긴 쪽, m)에 맞추고 바닥 가운데를 원점으로 둠
  const fit = (src, size) => {
    const o = src.clone(true), box = new THREE.Box3().setFromObject(o), sz = box.getSize(V(0, 0, 0)), c = box.getCenter(V(0, 0, 0));
    const k = size / Math.max(sz.x, sz.z); o.position.set(-c.x, -box.min.y, -c.z); const w = new THREE.Group(); w.add(o); w.scale.setScalar(k); w.userData.h = sz.y * k; return w;
  };
  // 발밑 접촉 그림자: 물건이 바닥에 닿은 자리를 부드럽게 어둡게(떠 보이지 않게). 바닥이 직접 그린 셰이더라 그림자 지도 대신 씀
  const blobMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    map: (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(0,0,0,.8)'); gr.addColorStop(0.45, 'rgba(0,0,0,.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })() });
  const blob = () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), blobMat); m.renderOrder = 1; return m; };
  // 2026-12-14 계단에서는 평평한 그림자 판이 단 모서리 밖 허공에 떠서 검은 구멍처럼 보였음 → 위에서 본 그림 한 장(uShade)에 찍어 두고 바닥 셰이더가 읽어, 그늘이 단의 윗면과 앞면을 그대로 타고 감
  const pen = MOSS && document.createElement('canvas').getContext('2d');
  if (MOSS) { const c = pen.canvas; c.width = c.height = 512; pen.fillStyle = '#fff'; pen.fillRect(0, 0, 512, 512); seaU.uShade = { value: new THREE.CanvasTexture(c) }; seaU.uShade.value.flipY = false; }
  const shade = (x, z, r) => { const K = 512 / TR, u = (x - Fc.x) * K + 256, v = (z - Fc.y) * K + 256, R = r * K, gr = pen.createRadialGradient(u, v, 0, u, v, R);
    gr.addColorStop(0, 'rgba(0,0,0,.75)'); gr.addColorStop(0.45, 'rgba(0,0,0,.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); pen.fillStyle = gr; pen.fillRect(u - R, v - R, 2 * R, 2 * R); seaU.uShade.value.needsUpdate = true; };
  // embed: 물건 높이의 몇 할을 바닥에 묻을지(바위는 20~40%가 자연스러움)
  const put = (src, x, z, size, ry, embed = 0.25) => {
    const w = fit(src, size), k = w.scale.x; w.rotation.y = ry; w.position.set(x, ground(x, z) - embed * w.userData.h, z);
    w.traverse((o) => {
      if (!o.isMesh) return;
      const m = o.material; o.castShadow = o.receiveShadow = true;
      m.envMapIntensity = MOSS ? 0.46 : 0.78; if (m.map) m.map.anisotropy = 8;            // 각 장면의 주변 사진이 은은하게 비침(세면 돌이 하얗게 뜸)
      if (MOSS && !m.userData.night) { m.userData.night = 1; m.color.multiply(new THREE.Color(0.6, 0.66, 0.64));   // 비 갠 밤빛으로 차갑고 어둡게
        m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rb=max(gl_FragColor.rb,vec2(.36,.18)*min(gl_FragColor.g,.02));'); }; }   // 2026-12-14 짙은 고사리 잎이 화면 색 보정(AgX)에서 검은 네모로 깨지던 것을 막음
      if (m.map && !m.emissiveMap) {                                                     // 달을 등진 면이 새까매지지 않을 만큼만 밝힘
        m.emissiveMap = m.map; if (m.alphaTest > 0) m.emissive.setRGB(0.12, 0.15, 0.11); else if (WAVE) m.emissive.setRGB(0.097, 0.067, 0.055); else m.emissive.setRGB(0.035, 0.045, 0.05);
      }
    });
    if (MOSS) shade(x, z, size * 0.6); else if(size<.3){ const d = blob(); d.scale.set(size * 1.3 / k, 1, size * 1.1 / k); d.position.y = (embed * w.userData.h + 0.006) / k; w.add(d); }
    g.add(w);
    if(WAVE && size>.3)SCENE.coast.obstacle(w,SEA_Y);
  };
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;   // 매번 같은 배치가 나오게 정해진 순서의 난수
  const around = (cx, cz, r0, r1) => { const a = rnd() * 6.283, r = r0 + (r1 - r0) * rnd(); return [cx + Math.cos(a) * r, cz + Math.sin(a) * r]; };
  const load = (f) => new GLTFLoader().loadAsync(fabURL(f)).then((r) => r.scene);
  let ready = null;
  if (MOSS) ready = Promise.all([load('mossy_rock_formation.glb'), load('mossy_rock.glb'), load('fern/fern.gltf')]).then(([big, rock, fern]) => {
    const ferns = ['SM_rmAsg_VarA', 'SM_rmAsg_VarB', 'SM_rmAsg_VarC', 'SM_rmAsg_VarD'].map((n) => fern.getObjectByName(n)).filter(Boolean);
    // 무리 하나 = 큰 바위 1 + 중간 2~3 + 작은 돌 5~7 + 바위 밑동의 고사리. 크기 ±25%, 회전 무작위, 높이의 25~40%를 묻음
    const cluster = (cx, cz, size, mids, smalls, nf) => {
      put(big, cx, cz, size * (0.85 + 0.3 * rnd()), rnd() * 6.28, 0.3);
      for (let i = 0; i < mids; i++) { const [x, z] = around(cx, cz, size * 0.45, size * 0.8); put(rock, x, z, size * (0.26 + 0.14 * rnd()), rnd() * 6.28, 0.3); }
      for (let i = 0; i < smalls; i++) { const [x, z] = around(cx, cz, size * 0.35, size * 1.2); put(rock, x, z, size * (0.06 + 0.07 * rnd()), rnd() * 6.28, 0.6); }   // 2026-12-14 작은 돌은 더 묻음(비탈에서 모델 밑의 흙판이 드러나 보였음)
      for (let i = 0; i < nf; i++) { const [x, z] = around(cx, cz, size * 0.5, size * 0.95); put(ferns[i % ferns.length], x, z, 0.3 + 0.25 * rnd(), rnd() * 6.28, 0); }
    };
    cluster(Fc.x - 1.95, jp.z - 2.6, 1.6, 3, 7, 5);                                         // 왼쪽 언덕 아래
    cluster(Fc.x + 2.05, jp.z - 3.7, 1.3, 2, 5, 4);
    // 카메라와 거리가 다른 양쪽 잎이 맨 위 계단 앞에서 겹치도록 놓는다.
    for (const [dx,dz,width,turn,i] of [[-.94,1.06,.67,.24,0],[1.15,1.64,.82,1.03,2],[-1.43,2.64,.94,.73,1],[1.66,3.08,.85,.14,3],[-2.05,4.08,1.12,.37,3]]) {
      if(ferns[i])put(ferns[i],Fc.x+dx,jp.z-dz,width,turn,0);
    }                                         // 오른쪽 언덕 위쪽
    for (let i = 0; i < 4; i++) {                                                           // 계단 가장자리, 다음 단 앞면 밑에 쓸려 와 멈춘 작은 돌
      const s = i % 2 ? 1 : -1, z = jp.z - 0.45 - 0.46 * (i + 0.8);
      put(rock, Fc.x + s * (0.82 + 0.15 * rnd()), z, 0.12 + 0.08 * rnd(), rnd() * 6.28, 0.5);
    }
    for (let i = 0; i < 8; i++) {                                                           // 계단 가장자리 이음매를 따라 듬성듬성 고사리
      const s = i % 2 ? 1 : -1; put(ferns[i % ferns.length], Fc.x + s * (0.95 + 0.3 * rnd()), jp.z - 0.9 - 2.4 * (i / 7), 0.26 + 0.16 * rnd(), rnd() * 6.28, 0);
    }
  });
  if (WAVE) ready = Promise.all([load('driftwood.glb'), load('seashells.glb')]).then(([wood, shells]) => {
    const z0 = (x, s) => shoreZ(x) + s;                                                    // 물가 선에서 s만큼 뭍 쪽(1.75 근처가 파도가 가장 높이 올라온 해초 줄)
    const one = (n) => { const o = shells.clone(true), drop = []; o.traverse((m) => { if (m.isMesh && !m.name.includes(`_00${n}_`)) drop.push(m); }); drop.forEach((m) => m.removeFromParent()); return o; };   // 세트의 조개 셋을 하나씩 따로
    const sh = [0, 1, 2].map(one);
    // 유목은 해초 줄에 물가와 나란히 누움. 조개는 유목에 걸려 모이고, 나머지는 해초 줄을 따라 드문드문
    const log = (x, s, size, n) => {
      const z = z0(x, s); put(wood, x, z, size, (rnd() - 0.5) * 0.6, 0.35);
      for (let i = 0; i < n; i++) { const [sx, sz] = around(x, z + 0.06, size * 0.25, size * 0.6); put(sh[i % 3], sx, sz, 0.035 + 0.025 * rnd(), rnd() * 6.28, 0.3); }
    };
    log(Fc.x + 1.4, 1.8, 1.4, 4); log(Fc.x - 1.75, 1.65, 0.85, 3);
    for (let i = 0; i < 4; i++) { const x = Fc.x - 1 + 2.2 * rnd(); put(sh[i % 3], x, z0(x, 1.7 + 0.15 * rnd()), 0.035 + 0.02 * rnd(), rnd() * 6.28, 0.3); }
  });
  loads.push(ready);
})();

// ── 부피 구름(레이마칭) ─────────────────────────────────────────────
// 가까운 구름(카메라에서 9m 안)을 표면 한 장이 아니라 얇은 구름층으로 그림: 빛이 안으로 스미고 가장자리가 흩어짐.
// 먼 구름과 휴대폰은 위의 표면 방식을 그대로 씀.
// 기본으로 켬. 주소 끝에 ?flat 을 붙이면 예전 표면 방식으로 비교해 볼 수 있음. 폭 760px 이하 화면에서는 끔(휴대폰 성능)
const vol = KIND === 3 && !/[?&]flat\b/.test(performance.getEntriesByType('navigation')[0]?.name) && half && innerWidth > 760 ? (() => {
  // 1) 이어 붙여도 티가 안 나는 3D 잡음(48³): R 부드러운 잡음, G 세포 잡음
  const NS = 48, data = new Uint8Array(NS * NS * NS * 2);
  const tab = (P, n = 1) => { const a = new Float32Array(P * P * P * n); for (let i = 0; i < a.length; i++) a[i] = Math.random(); return a; };
  const sm = (t) => t * t * (3 - 2 * t);
  const vn = (T, P, x, y, z) => {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), fx = sm(x - xi), fy = sm(y - yi), fz = sm(z - zi);
    const X0 = xi % P, X1 = (xi + 1) % P, Y0 = (yi % P) * P, Y1 = ((yi + 1) % P) * P, Z0 = (zi % P) * P * P, Z1 = ((zi + 1) % P) * P * P;
    const ab = T[X0 + Y0 + Z0] + (T[X1 + Y0 + Z0] - T[X0 + Y0 + Z0]) * fx, cd = T[X0 + Y1 + Z0] + (T[X1 + Y1 + Z0] - T[X0 + Y1 + Z0]) * fx;
    const ef = T[X0 + Y0 + Z1] + (T[X1 + Y0 + Z1] - T[X0 + Y0 + Z1]) * fx, gh = T[X0 + Y1 + Z1] + (T[X1 + Y1 + Z1] - T[X0 + Y1 + Z1]) * fx;
    const p0 = ab + (cd - ab) * fy, p1 = ef + (gh - ef) * fy; return p0 + (p1 - p0) * fz;
  };
  const wl = (T, C, x, y, z) => {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z); let m = 9;
    for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const cx = xi + dx, cy = yi + dy, cz = zi + dz, k = (((cx % C) + C) % C + (((cy % C) + C) % C) * C + (((cz % C) + C) % C) * C * C) * 3;
      const ex = cx + T[k] - x, ey = cy + T[k + 1] - y, ez = cz + T[k + 2] - z, d = ex * ex + ey * ey + ez * ez; if (d < m) m = d;
    }
    return Math.sqrt(m);
  };
  const T4 = tab(4), T8 = tab(8), T16 = tab(16), W4 = tab(4, 3), W8 = tab(8, 3);
  for (let z = 0, o = 0; z < NS; z++) for (let y = 0; y < NS; y++) for (let x = 0; x < NS; x++, o += 2) {
    const u = x / NS, v = y / NS, w = z / NS;
    data[o] = 255 * (0.5 * vn(T4, 4, u * 4, v * 4, w * 4) + 0.3 * vn(T8, 8, u * 8, v * 8, w * 8) + 0.2 * vn(T16, 16, u * 16, v * 16, w * 16));
    data[o + 1] = 255 * (1 - Math.min(1, 0.65 * wl(W4, 4, u * 4, v * 4, w * 4) + 0.35 * wl(W8, 8, u * 8, v * 8, w * 8)));
  }
  const n3 = new THREE.Data3DTexture(data, NS, NS, NS);
  n3.format = THREE.RGFormat; n3.type = THREE.UnsignedByteType; n3.minFilter = n3.magFilter = THREE.LinearFilter;
  n3.wrapS = n3.wrapT = n3.wrapR = THREE.RepeatWrapping; n3.unpackAlignment = 1; n3.needsUpdate = true;

  // 2) 구름 꼭대기 높이를 16m 정사각형 그림으로 구워 둠(R: 높이에서 손자국을 뺀 값, G: 손자국). 걸음마다 무거운 잡음을 다시 계산하지 않으려고
  const HS = 16, HN = 1024, rtOpt = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
  const rtH = room.buffer(HN, HN, rtOpt), rtV = room.buffer(4, 4, rtOpt);
  const HS2 = 96, rtH2 = room.buffer(HN, HN, rtOpt);   // 먼 구름용 높이 지도(96m, 거칠지만 넓게)
  const full = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
  const quad = (mat) => { const sc = room.pass(); sc.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat)); return sc; };
  const hsU = { value: HS }; let fr = 0;
  const hScene = quad(new THREE.ShaderMaterial({
    uniforms: { ...seaU, uHS: hsU }, vertexShader: full,
    fragmentShader: SEA_FN + /* glsl */`
      uniform float uHS;varying vec2 vUv;
      void main(){vec2 p=uFc+(vUv-.5)*uHS;vec2 uv=(p-uFc)/uTR+.5,g=drag(uv);float d=dent(uv);gl_FragColor=vec4(height(p-g)-d*(.04+.09*bH),d,g);}`,   // 2026-12-14 솟은 뭉게일수록 더 눌림(구덩이를 판 것처럼 매끈하지 않게)
  }));

  // 3) 구름층을 화면 절반 해상도로 걸어가며 그림
  const vU = {
    uH: { value: rtH.texture }, uH2: { value: rtH2.texture }, uHS2: { value: HS2 }, uN3: { value: n3 }, uInvVP: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() },
    uTime: seaU.uTime, uFc: seaU.uFc, uWell: seaU.uWell, uGift: seaU.uGift, uEnd: seaU.uEnd, uSun: seaU.uSun, uNest: seaU.uNest, uHS: { value: HS }, uY: { value: SEA_Y },
    uLift: { value: 0.08 }, uSoft: { value: 0.14 }, uDen: { value: 26 }, uEro: { value: 1 },   // 다듬는 값: 표면 위로 올리는 높이, 가장자리 두께, 짙기, 깎임
    uMoon: { value: .87 }, uAmb: { value: .69 }, uShade: { value: 1.27 },                             // 달빛 세기, 그늘 밝기, 구름끼리 드리우는 그늘 세기
  };
  const vScene = quad(new THREE.ShaderMaterial({
    uniforms: vU, vertexShader: full,
    fragmentShader: GLSL + 'uniform float uGift,uEnd;uniform vec4 uNest;' + DAWN_FN + /* glsl */`
      precision highp sampler3D;
      uniform sampler2D uH,uH2;uniform float uHS2;float gF=0.;                    // gF: 0 가까움 ~ 1 멂(멀수록 잔결을 줄임)
      uniform sampler3D uN3;uniform mat4 uInvVP;uniform vec3 uCam;uniform float uTime,uHS,uY,uLift,uSoft,uDen,uEro,uMoon,uAmb,uShade;uniform vec2 uFc,uWell;varying vec2 vUv;
      // 그 자리의 구름 밀도 0~1. 꼭대기 아래로 갈수록 차고, 3D 잡음으로 가장자리를 깎아 흩어지게 함. dn: 손자국
      float dens(vec3 p,out float dn){
        vec2 q1=(p.xz-uFc)/uHS+.5;float w=smoothstep(.4,.47,max(abs(q1.x-.5),abs(q1.y-.5)));   // 가까운 지도 → 먼 지도로 부드럽게 넘어감
        vec4 m=texture2D(uH,q1);if(w>0.)m=mix(m,vec4(texture2D(uH2,(p.xz-uFc)/uHS2+.5).r,0.,0.,0.),w);dn=m.g;
        vec2 np=p.xz-uNest.xy;float soft=uSoft*(1.+2.2*uNest.w*smoothstep(7.,4.,dot(np,np))*smoothstep(.18,.42,m.r));   // 솟은 둥지는 겉이 더 두껍게 흩어짐(매끈한 덩어리로 보이지 않게)
        float base=(uY+uLift+m.r-p.y)/soft;if(base<=0.)return 0.;
        vec3 q=(p-vec3(m.b,0.,m.a)*2.)*vec3(1.5,2.1,1.5)*mix(1.,.3,gF)+vec3(uTime*.02,0.,uTime*.012);   // 스친 방향으로 김의 결이 끌려감
        vec2 n=texture(uN3,q*.6).rg;float n2=texture(uN3,q*2.3).r;
        float er=((1.-n.r)*.75+(1.-n.g)*.55+(1.-n2)*.3)*mix(1.,.65,gF);
        return clamp(base*1.5-er*uEro*(.85+dn*.4),0.,1.);
      }
      void main(){
        vec4 nd=uInvVP*vec4(vUv*2.-1.,1.,1.);float k=dawnK();vec3 ro=uCam,rd=normalize(nd.xyz/nd.w-uCam),L=lightDir(k);
        bool up=rd.y>-.002;                                                         // 지평선 위: 둥지가 솟은 화면 양옆만 가까이(3.2m)까지 봄
        if(up&&(uNest.w<.3||abs(rd.x)<-rd.z*uNest.z*.45||rd.y>.22)){gl_FragColor=vec4(0.);return;}
        float t=up?.25:max((uY+1.4-ro.y)/rd.y,0.),tEnd=up?min((uY+.75-ro.y)/max(rd.y,.01),3.2):min((uY-.3-ro.y)/rd.y,38.);          // 지평선 가까이(38m)까지
        // 2026-12-17 위에서 볼 때 한 걸음이 구름층보다 두꺼워지지 않게 한다.
        // 빛이 머무는 길이에 따라 덜 성긴 간격을 쓰고, 매 프레임 격자가 번쩍이지 않게 샘플 위치를 고정한다.
        float below=smoothstep(.46,.91,-rd.y);
        float jit=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        t+=jit*mix(.01+t*.025,.023,below);
        float g=.55,ct=dot(rd,L),ph=(1.-g*g)/pow(1.+g*g-2.*g*ct,1.5)*.25;          // 달 쪽을 볼수록 밝게 비침
        float T=1.;vec3 C=vec3(0.);
        vec3 moon=vec3(.716,.777,.995)*moonK(k),sun=sunC(k),air=airC(k),far=dawnSky(vec3(.03,.038,.055),vec3(rd.x,0.,rd.z),k);
        vec3 fill=vec3(.56,.62,.78)*moonK(k)*smoothstep(.97,.8,-rd.y);              // 2026-12-14 아래에서 올라오던 호박빛이 갈색 얼룩처럼 보였음: 밝기는 같고 색만 구름 그늘과 같은 푸른 회색으로
        for(int i=0;i<96;i++){
          if(t>tEnd||T<.03)break;
          gF=smoothstep(8.,30.,t);
          vec3 p=ro+rd*t;float dt=mix(.01+t*mix(.025,.04,gF),.0255,below),dn,dl;float d=dens(p,dn);
          if(d>0.){
            float d1=dens(p+L*.06,dl),od=uShade*1.35*(d1*1.2+dens(p+L*.18,dl)*2.2+dens(p+L*.45,dl)*3.4),Tl=exp(-od),in_=smoothstep(0.,.7,dn);   // 1.35: 덩이 사이 골이 더 깊게 그늘짐(고르게 회색이던 것을 입체로)   // 달빛이 다른 구름 덩이에 가려진 정도
            float hf=clamp((p.y-(uY-.1))/.5,0.,1.),near=exp(-dot(p.xz-uWell,p.xz-uWell)/1.2);
            vec3 col=(moon*uMoon*(.25+1.8*ph)*mix(Tl,exp(-od*.3),in_)+Tl*sun*sunUp(hf,t,k)*smoothstep(.02,.5,Tl)*(.55+.9*min(ph,1.1)))*(1.-.55*exp(-d*3.))   // 눌린 자리(in_)에는 구름 속에서 여러 번 튄 달빛이 스며 나와 검은 구덩이가 되지 않음
              +(vec3(.028,.034,.05)+air*(.3+.7*max(pow(Tl,.4),.75*in_)))*uAmb*(.35+.65*max(hf,in_*.8))
              +fill*(dn*(.1+.4*(1.-d1))+.1*near*(1.-hf));                          // 눌린 자리: 구름 속에서 여러 번 튄 빛이 스며 검은 구덩이가 되지 않음
            // 먼 운해의 옆면이 푸른 그늘에서 장밋빛으로 바뀐다.
            float morningEdge=Tl*smoothstep(.03,.38,hf)*(1.-.72*in_);
            col+=vec3(.132,.031,.023)*morningEdge*(1.-smoothstep(.63,.93,k));
            col=mix(col,far,hazeK(t,k));                                       // 먼 곳은 지평선 색으로
            float a=(1.-exp(-d*uDen*dt))*(1.-smoothstep(20.,38.,t));
            C+=T*a*col;T*=1.-a;
          }else dt*=1.8;
          t+=dt;
        }
        gl_FragColor=vec4(C,1.-T);
      }`,
  }));
  const size = new THREE.Vector2();
  const resize = () => { renderer.getDrawingBufferSize(size); rtV.setSize(Math.max(4, size.x >> 1), Math.max(4, size.y >> 1)); over.material.uniforms.uPx.value.set(1 / rtV.width, 1 / rtV.height); };
  // 4) 그린 구름층을 하늘·먼 구름 위에 덮음(병보다 먼저 그려 병이 가려지지 않게)
  const over = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { uV: { value: rtV.texture }, uPx: { value: new THREE.Vector2() } }, vertexShader: full,
    // 절반 해상도로 그린 것을 네 점 평균으로 올려 알갱이를 눌러 줌
    fragmentShader: 'uniform sampler2D uV;uniform vec2 uPx;varying vec2 vUv;void main(){vec2 d=.58*uPx,e=vec2(d.x,-d.y);gl_FragColor=(texture2D(uV,vUv+d)+texture2D(uV,vUv-d)+texture2D(uV,vUv+e)+texture2D(uV,vUv-e))*.25;}',
    depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  }));
  over.frustumCulled = false; over.renderOrder = -1; over.userData.noFocus = true; scene.add(over); resize(); seaU.uSink.value = 0.35;
  sky.renderOrder = -3; sea.renderOrder = -2;
  const vp = new THREE.Matrix4();
  return {
    over, resize, vU,
    frame() {
      camera.updateMatrixWorld(); camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
      vU.uInvVP.value.copy(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)).invert();
      vU.uCam.value.copy(camera.position);
      if (fr++ % 3 === 0) { hsU.value = HS2; renderer.setRenderTarget(rtH2); renderer.render(hScene, tCam); }   // 먼 지도는 세 번에 한 번만(천천히 변함)
      hsU.value = HS; renderer.setRenderTarget(rtH); renderer.render(hScene, tCam);
      renderer.setRenderTarget(rtV); renderer.render(vScene, tCam);
      renderer.setRenderTarget(null);
    },
  };
})() : null;
if (KIND === 3) {
  // 2026-12-14 누르고 가만히 있으면 구름 쪽으로 천천히 기대어 가라앉고(카메라가 손이 놓인 자리로 다가감), 절정에서는 고개를 들어 지평선의 첫 새벽빛을 봄
  let look = 0;                                          // 고개를 든 정도 0~1
  const soft = (k) => k * k * (3 - 2 * k);
  Object.assign(SCENE, {
    spot: [0.54, innerHeight < 500 ? 0.52 : 0.68],       // 옆으로 눕힌 휴대폰에서는 손 옆 글이 안내와 겹치지 않게 위로
    pace:(dt,d)=>pressed || touchT>STEP[1] ? dt : 0,
    base: () => {
      const B = base(), g = calm ? 0 : seaU.uGift.value, wide = THREE.MathUtils.clamp(((X.landing?.aspect ?? camera.aspect) - 0.7) / 0.9, 0, 1), az = 0.1 + 0.21 * wide;
      for (const v of [B.p, B.t]) { v.y -= 0.12 * g; v.z -= 0.38 * g; }
      B.t.y += look * (0.55 - 0.36 * wide);              // 세로 화면은 편지가 위쪽 절반을 덮으므로 지평선이 화면 아래쪽에 오게 더 듦
      seaU.uSun.value.set(Math.sin(az), 0.06, -Math.cos(az)).normalize();   // 해 뜨는 자리도 좁은 화면에서는 가운데로 당김
      const n = (calm ? seaU.uEnd.value : 1 - (1 - seaU.uGift.value) ** 2) * (vol ? 0.6 + 0.4 * wide : 0.4 + 0.2 * wide);   // 좁은 화면과 부피 구름이 없는 화면에서는 가파른 벽이 되지 않게 낮게
      seaU.uNest.value.set(B.p.x, B.p.z - 0.38 * (1 - g), Math.tan(camera.fov * Math.PI / 360) * camera.aspect, n);
      return B;
    },
    step() {
      SCENE.hold = viewBusy; fresh ||= viewBusy;         // 위에서 보기로 옮겨 가는 동안에는 손이 미끄러지며 줄 자국을 내지 않게
      if (!topView && !viewBusy) setCam(P_SEA());
    },
    async climax() {
      body.classList.remove('in');
      if (calm) {                                        // 움직임 줄이기: 눈을 감았다 뜨듯 한 번 어두워졌다가 새벽
        canvas.animate({ opacity: [1, 0, 0, 1] }, 1500);
        await wait(0.75); seaU.uEnd.value = look = 1; return wait(1.6);
      }
      tween(16, (k) => { seaU.uEnd.value = 1 - Math.exp(-9 * k * k); }, (k) => k);   // 8초쯤이면 먼 봉우리까지 밝고(0.9), 남은 빛은 한 줄과 편지가 나오는 동안에도 조금씩 번짐
      return tween(8.5, (k) => { look = k; }, soft);
    },
    rest() { const a = look; if (!calm) tween(3, (k) => { look = a + (Math.min(a, 0.4) - a) * k; }, soft); },   // 새벽인 채로, 다시 만지기 좋게 고개만 조금 숙임
    hand: (t) => [0.56 + 0.004 * Math.sin(t * 0.5), 0.68 + 0.004 * Math.sin(t * 0.37), true],   // 한 자리에 올려 두고 거의 움직이지 않음
  });
}
scene.background.set(0x05080f);
// 사물에 비칠 낮은 해와 숲도 같은 원본에서 얻는다. 이불, 운해, 호수에는 이 작업이 없다.
if (WAVE || MOSS) loads.push((async () => {
  const pm=new THREE.PMREMGenerator(renderer), rt=room.buffer(1,1,{type:THREE.HalfFloatType});
  try {
    const prev=renderer.getRenderTarget();
    try { renderer.setRenderTarget(rt);pm.compileEquirectangularShader(); } finally { renderer.setRenderTarget(prev); }
    const tex=await place.ready;
    if (!tex || room.closed) return;
    const time=performance.now();
    while (performance.now()-time<6000 && !room.closed) {
      const program=renderer.properties.get(pm._equirectMaterial)?.currentProgram;
      if (!program || program.isReady()) break;
      await new Promise(r=>setTimeout(r,24));
    }
    if (!room.closed) {
      // 램프와 작은 소품의 거친 반사에는 작은 지도가 충분하다.
      const tile=document.createElement('canvas'); tile.width=512;tile.height=256;
      const pen=tile.getContext('2d');
      const cut=Math.round(((MOSS?.848:.651)-.25)*512);
      pen.drawImage(tex.image,-cut,0,512,256);
      pen.drawImage(tex.image,512-cut,0,512,256);
      const small=new THREE.CanvasTexture(tile);small.colorSpace=THREE.SRGBColorSpace;
      try {scene.environment=room.remember(pm.fromEquirectangular(small)).texture;} finally {small.dispose();}
    }
  } finally {pm.dispose();rt.dispose();}
})().catch(()=>{}));

// ── 이야기: 안내, 진행, 절정, 편지 ─────────────────────────────────────
// 2026-12-14 12/7 교수 피드백: "마우스만 두지 말고 '이불을 쓸어 보세요' 같은 말과 그 행동이 무슨 의미인지", "화면이 계속 바뀌어야 끝까지 봄", "마지막에 나만의 이름표".
// 만진 시간(touchT)이 쌓일수록 장면이 달라지고(seaU.uGift 0→1), 안내는 '해 보라 → 무슨 일이 일어났나 → 무슨 뜻인가'로 바뀜.
// 끝까지 만지면 글과 단추를 모두 거두고 장면이 크게 바뀜(SCENE.climax, 보통 seaU.uEnd 0→1) → 한 줄 → 이름표가 내려와 뒤집히면 편지
const STEP = [2, 5.5, 9.5];                             // 만진 시간이 이만큼 쌓이면 둘째 안내, 셋째 안내, 절정(초)
let state = 'load';                                     // load → open(만지는 중) → climax → letter → open … leave
let T = 0, touchT = 0, saidAt = -9, seenAt = 0;         // T: 화면이 보이는 동안만 흐르는 시계(초)
const waits = new Set();                                // 매 프레임 확인해 조건이 맞으면 이어 감
const until = (f) => new Promise((r) => { waits.add({ f, r }); });
const wait = (sec) => { const t = T + sec; return until(() => T >= t); };
const covered = () => root.classList.contains('mori-handoff');   // 들어가는 영상이 아직 화면을 덮고 있음

// 화면 읽기 안내는 겹치지 않게 시간 간격을 둔다. 시각적 반응은 각 장면에서 즉시 일어난다.
async function say(text, sub = '') {
  await until(() => T - saidAt >= 2.0 && state !== 'letter');
  guide.classList.remove('on'); await wait(.14);
  guide.textContent = text;
  if (sub) guide.append(Object.assign(document.createElement('small'), { textContent: sub }));
  guide.classList.add('on'); saidAt = T;
}
async function story() {
  await until(() => !covered()); seenAt = T;
  await say(M.hints[0], M.sub);
  until(() => T - seenAt > 25).then(() => { if (state === 'open' && skipBtn.hidden) skipBtn.hidden = false; });   // 오래 머물면 먼저 읽을 수도 있게
  const ready = (i) => touchT >= STEP[i - 1] && (SCENE.seen(i) || touchT > STEP[i - 1] + 8);   // 기다리던 일이 끝내 안 보여도 8초 더 만지면 넘어감(갇히지 않게)
  for (const i of [1, 2]) { await until(() => ready(i)); await say(M.hints[i]); }
  await until(()=>state==='open' && T-saidAt>=1.8 && ready(3) && (!POOL || (!pressed && SCENE.quietEnough())));
  state = 'climax'; setAuto(false); lift(); trace.release();
  guide.classList.remove('on'); body.classList.add('quiet');
  if(!WAVE && !POOL) {
    await until(() => !viewBusy);
    if(topView)await flyView(false);
  }
  await SCENE.climax();
  // 2026-12-16 장면을 다 본 뒤 빛이 이름표에 닿아야 글이 나옴. 자동 감상에는 직접 만졌다는 말을 쓰지 않음.
  await trace.gather();
  if (state !== 'climax') return;
  saidAt = -9; await say(trace.personal() ? M.touched : M.done);
  await wait(calm ? .58 : 1.0);
  if(POOL){
    await until(()=>state!=='climax' || (!pressed && SCENE.quietEnough()));
    SCENE.listening=false;
    if(state!=='climax')return;
  }
  openLetter();
}

// 편지: 왼쪽 위에 걸려 있던 이름표가 내려와 뒤집히면 뒷면에 편지가 적혀 있음. 앞 절반은 이름표가, 뒤 절반은 편지 종이가 이어서 돎
async function openLetter() {
  if (state === 'letter' || state === 'leave') return;
  const L = letterOf(KNAME, KD.name), paper = letter.querySelector('.paper');
  state = 'letter'; setAuto(false); lift(); trace.clear();
  paper.querySelector('.origin').textContent = L.origin;
  paper.querySelector('h2').classList.toggle('unspaced', /\S{12}/u.test(L.head));
  paper.querySelector('h2').textContent = L.head; paper.querySelector('b').textContent = L.gift;
  paper.querySelector('p').replaceChildren(...L.text.split('\n').map((t) => Object.assign(document.createElement('span'), { textContent: t })));   // 2026-12-14 줄마다 따로 담음: 한 덩이에 줄바꿈이 들어 있으면 text-wrap:balance가 듣지 않아 좁은 화면에서 마지막 낱말만 혼자 떨어졌음
  guide.classList.remove('on'); body.classList.remove('quiet'); body.classList.add('reading');
  letter.hidden = false; letter.focus({ preventScroll: true });
  returnGrip?.eligible();
  if (!calm) {
    const a = tagEl.getBoundingClientRect(), b = paper.getBoundingClientRect(), k = 0.44;                  // 편지의 44% 크기가 되었을 때 옆으로 서서 이름표와 편지가 바뀜
    const x = b.left + b.width / 2 - a.left - a.width / 2, y = b.top + b.height * 0.22 - a.top;
    paper.style.opacity = 0;
    await tagEl.animate([{ transform: 'translate(0px,0px) scale(1) rotate(-2.5deg) perspective(700px) rotateY(0deg)' }, { transform: `translate(${x}px,${y}px) scale(${b.width * k / a.width}) rotate(0deg) perspective(700px) rotateY(90deg)` }],
      { duration: 850, easing: 'cubic-bezier(.5,0,.75,.4)' }).finished.catch(() => {});
    paper.style.opacity = '';
    paper.animate([{ transform: `perspective(1100px) translate(0px,${-b.height * 0.06}px) scale(${k}) rotateY(-90deg)` }, { transform: 'perspective(1100px) translate(0px,0px) scale(1) rotateY(0deg)' }], { duration: 950, easing: 'cubic-bezier(.2,.7,.25,1)' });
  }
  if (state === 'letter') body.classList.add('turned');  // 이름표는 편지가 되었으니 걸린 자리에서 사라짐
}
$('#more').onclick = () => {
  returnGrip?.reset(); letter.querySelector('.acts').style.animation='';
  letter.hidden = true; body.classList.remove('reading', 'turned'); state = 'open'; hideCue();
  paintTool(skipBtn,'편지 다시 읽기'); skipBtn.hidden = false;
  SCENE.rest(); canvas.focus({ preventScroll: true });
};
skipBtn.onclick = () => openLetter();

// 2026-12-17 편지를 읽었으면 해당 홈으로, 미리 나왔으면 손에 든 병 앞으로 돌아간다.
const returnGrip=calm||!onReturn?null:holdLetter({
  X,watch:room.watch,letter,over:()=>P_TOP(),
  allowed:()=>state==='letter'&&body.classList.contains('turned')&&!viewBusy,
  post:hand=>back(true,hand)
});
function back(toCounter,hand=null) {
  if (state==='leave' || state==='load') return;
  if(!hand) returnGrip?.reset();
  state='leave';lift();setAuto(false);trace.clear();waits.clear();
  body.classList.remove('in','pressing');
  keep({last:tagEl.firstChild.textContent,lastId:KNAME});
  if (toCounter) markOpened(KNAME);
  if (master) master.gain.setTargetAtTime(0,AC.currentTime,.285);
  const q=(toCounter?'?back=':'?pick=')+KNAME;
  const fallback=()=>{window.moriDoor?.veil(toCounter?'back':'pick');location.href='app.html'+q;};
  if(!onReturn) return fallback();
  document.querySelector('main').inert=true;
  const paper=toCounter?letter.querySelector('.paper'):null;
  const from=tagEl.getBoundingClientRect();
  if (!toCounter&&!calm) {
    tagEl.classList.add('mid','cut');
    const b=tagEl.getBoundingClientRect(), dx=from.x+from.width/2-b.x-b.width/2,dy=from.y+from.height/2-b.y-b.height/2;
    tagEl.animate([{transform:'translate('+dx+'px,'+dy+'px) rotate(-2.5deg) scale('+from.width/b.width+')'},
        {transform:'rotate(-2.5deg)'}],{duration:682,easing:'cubic-bezier(.23,0,.17,1)'});
  }
  onReturn({q,paper,hand,over:P_TOP,finished(){
    if (AC) {
      if(master) master.gain.setTargetAtTime(0,AC.currentTime,.05);
      const current=AC;
      setTimeout(()=>{
        foley?.dispose();master?.disconnect();
        if(!sharedAudio)current.close().catch(()=>{});
      },374);
    }
    room.unmount(css,Promise.allSettled(loads),!toCounter&&!calm);
  }}).catch(error=>{console.error('가게로 돌아오는 중',error);fallback();});
}
$('#again').onclick=()=>back(false);
$('#home').onclick=()=>back(true);

// ── 2026-12-03 평면도: 만지는 자리를 바로 위에서 내려다봄. 카메라가 실제로 떠올라 고개를 숙이는(또는 내려오며 드는) 이동이 보임 ──
let topView = false, viewBusy = false;
// 2026-12-17 기기를 돌려도 손으로 만질 수 있는 표면 안에서 위를 내려다본다.
const P_TOP=()=>{
  const half=Math.tan(camera.fov*Math.PI/360), aspect=camera.aspect;
  const h=TR*.36/(half*Math.min(1,aspect)), c=SCENE.top?SCENE.top():V(Fc.x,0,Fc.y);
  if (WAVE) {
    // 2026-12-17 화면비가 길어질 때도 그릴 수 있는 해변이 손끝까지 보이게 한다.
    // 바닥을 향해 기울여 본 7도와 카메라의 미세한 움직임에 맞춰 모서리에 여유를 둔다.
    const height=Math.min(h,TR*.422/(half*Math.max(1,camera.aspect)));
    c.z=SCENE.overheadZ(c.z-THREE.MathUtils.smoothstep(camera.aspect,1,2.32)*.34,height*half);
    return {p:V(c.x,SEA_Y+height,c.z+height*.12),t:V(c.x,SEA_Y,c.z)};
  }
  // 침대의 머리맡은 남기되, 가로 화면에서 방바닥이 이불보다 넓어지지 않게 한다.
  const wide=THREE.MathUtils.smoothstep(aspect,1,2.42);
  const bedHeight=TR*THREE.MathUtils.lerp(aspect<1 ? .36 : .42,.309,wide)/(half*Math.min(1,aspect));
  const height=BLANKET?bedHeight:Math.min(h,TR*.404/(half*Math.max(1,aspect)));
  if(BLANKET)c.z+=.135*wide;
  return {p:V(c.x,SEA_Y+height,c.z+height*.12),t:V(c.x,SEA_Y,c.z)};
};
async function flyView(toTop) {
  if (viewBusy || toTop === topView) return;
  lift(true);
  viewBusy = true; viewBtn.disabled = true; topView = toTop; X.sway = toTop ? 0.015 : 0.05;   // 평면도에서는 카메라 흔들림을 줄임
  paintTool(viewBtn,topView ? '풍경으로 보기' : '위에서 보기',topView ? 'horizon' : 'view'); viewBtn.setAttribute('aria-pressed', String(topView));
  if(WAVE && !toTop)SCENE.returnToSea();
  const A = { p: cam.p.clone(), t: cam.t.clone() }, B = toTop ? P_TOP() : P_SEA(), mid = A.p.clone().lerp(B.p, 0.5);
  mid.y = Math.max(A.p.y, B.p.y) + 0.6; mid.z += toTop ? 0.4 : 0.6;   // 곧장 꺾지 않고 위로 크게 떠오르며 돌아 내려다봄
  const curve=new THREE.QuadraticBezierCurve3(A.p,mid,B.p);
  // 떠오르다가 화면을 돌렸다면 이미 지나온 경로는 유지하고 남은 부분만 맞춘다.
  let aspect=camera.aspect, origin=0;
  await tween(calm ? .01 : 2.2, k=>{
    const fraction=THREE.MathUtils.smootherstep(k,0,1);
    if(aspect!==camera.aspect){
      aspect=camera.aspect;
      if(WAVE && !toTop)SCENE.returnToSea();
      const target=toTop ? P_TOP() : P_SEA();
      A.p.copy(cam.p); A.t.copy(cam.t);
      B.p.copy(target.p); B.t.copy(target.t);
      mid.lerpVectors(A.p,B.p,.5);
      origin=fraction;
    }
    const e=fraction>=1 ? 1 : (fraction-origin)/(1-origin);
    curve.getPoint(e,cam.p);
    cam.t.lerpVectors(A.t,B.t,e);
  });
  viewBusy = false; viewBtn.disabled = false;
}
viewBtn.onclick = () => { if (state === 'open') flyView(!topView); };

// ── 손: 화면의 자리를 바닥 위의 자리로 ─────────────────────────────────
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(V(0, 1, 0), -(SEA_Y + (WAVE || POOL ? 0 : 0.04))), hit = V(0, 0, 0);
// 마우스 광선이 실제 구름 겉면(울퉁불퉁한 높이)에 닿는 점을 GPU에서 찾아 1픽셀로 돌려받음.
// 평평한 바닥판으로 계산하면 봉우리가 높은 곳에서 손자국이 커서보다 뒤쪽에 찍힘
const pickRT = half && !WAVE && !POOL ? room.buffer(1, 1, { type: THREE.FloatType, depthBuffer: false }) : null, pickBuf = new Float32Array(4);
const pickU = { ...seaU, uRo: { value: V(0, 0, 0) }, uRd: { value: V(0, -1, 0) }, uY: { value: SEA_Y } };
const pickScene = room.pass();
pickScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  uniforms: pickU, vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: SEA_FN + (MOSS ? MOSS_FN : BLANKET ? BLANKET_FN : '') + /* glsl */`
    uniform vec3 uRo,uRd;uniform float uY;
    float gap(float t){vec3 p=uRo+uRd*t;vec2 uv=(p.xz-uFc)/uTR+.5;return p.y-(uY+${MOSS ? 'mossH(p.xz)-mossSink(p.xz,dent(uv))' : BLANKET ? 'cloth(p.xz,field(texture2D(uTrail,uv)))' : 'height(p.xz-drag(uv))-dent(uv)*.05'});}
    void main(){
      float a=0.,b=-1.;
      for(int i=1;i<=64;i++){float t=float(i)*.16;if(gap(t)<0.){b=t;break;}a=t;}
      if(b<0.){gl_FragColor=vec4(0.);return;}
      for(int i=0;i<10;i++){float m=(a+b)*.5;if(gap(m)<0.)b=m;else a=m;}
      gl_FragColor=vec4(uRo+uRd*b,1.);
    }`,
})));
// GPU에서 답을 받아 올 때 기다리지 않음: 한 프레임에 한 번만 그리고, 결과는 다 그려진 뒤(보통 다음 프레임)에 꺼내 씀.
// 예전처럼 마우스가 움직일 때마다 바로 읽으면 그때마다 그래픽카드가 끝날 때까지 멈춰서 화면이 끊겼음
const glc = renderer.getContext(), pickPBO = pickRT ? glc.createBuffer() : null;
let pickWant=false, pickFence=null, handGeneration=0, pickGeneration=-1, locating=false;
let touchStamp=0, penForce=1, motionT=0, strokeCm=0, endStroke=false, releasedBeforePick=false;
const stemTip=V(0,0,0);
if(pickPBO)room.remember({dispose(){
  if(pickFence)glc.deleteSync(pickFence);
  glc.deleteBuffer(pickPBO);
}});
let stamped=false;
// 2026-12-17 화면 자리를 찾는 동안 손을 떼어도 한 번은 정확한 자리에 누른다.
// 뒤늦게 도착한 이전 손의 좌표가 새 획의 시작점과 섞이지 않게 한다.
function resetPick(){
  handGeneration++;pickWant=false;locating=false;releasedBeforePick=false;fresh=true;
}
function pickStep() {
  if (pickFence) {
    if (glc.clientWaitSync(pickFence, 0, 0) === glc.TIMEOUT_EXPIRED) return;                  // 아직이면 다음 프레임에
    glc.deleteSync(pickFence); pickFence = null;
    glc.bindBuffer(glc.PIXEL_PACK_BUFFER, pickPBO); glc.getBufferSubData(glc.PIXEL_PACK_BUFFER, 0, pickBuf); glc.bindBuffer(glc.PIXEL_PACK_BUFFER, null);
    if(pickGeneration===handGeneration){
      const first=locating;
      locating=false;
      const touched=takeHit(pickBuf[3]<.5?null:hit.set(pickBuf[0],pickBuf[1],pickBuf[2]));
      if(first && touched){cur.copy(tgt);fresh=true;stemTip.copy(tgt);}
      const tap=releasedBeforePick;
      releasedBeforePick=false;
      if(touched && (handId!==null || tap) && !pressed && touchable()){
        pressDown();
        if(tap)lift();
      }
    }
  }
  if (!pickWant) return;
  pickWant=false; pickGeneration=handGeneration;
  const target=renderer.getRenderTarget();
  renderer.setRenderTarget(pickRT);renderer.render(pickScene,tCam);
  // 2026-12-16 첫 읽기 이후 드라이버가 남기는 이전 손 위치의 복사본을 다음 쓰기까지 잡고 있지 않게 함.
  glc.bindBuffer(glc.PIXEL_PACK_BUFFER, pickPBO);
  glc.bufferData(glc.PIXEL_PACK_BUFFER, 16, glc.STREAM_READ);
  glc.readPixels(0, 0, 1, 1, glc.RGBA, glc.FLOAT, 0); glc.bindBuffer(glc.PIXEL_PACK_BUFFER, null);
  renderer.setRenderTarget(target);
  pickFence = glc.fenceSync(glc.SYNC_GPU_COMMANDS_COMPLETE, 0); glc.flush();
}

// 손은 마우스를 바로 따라오지 않고 조금 늦게, 부드럽게 따라감(cur가 tgt를 쫓음). 바닥 구름 위에서만 닿음
const uvNow = new THREE.Vector2(9, 9), uvLast = new THREE.Vector2(9, 9), tgt = V(0, 0, 0), cur = V(0, 0, 0), fwd = V(0, 0, 0);
// 2026-12-17 1초에 그리는 장수와 상관없이 손끝은 먼저 닿고, 재료는 자기 속도로 따라온다.
const FOLLOW = WAVE ? 64 : POOL ? 43 : MOSS ? 35 : BLANKET ? 28 : 24;
let direct = false;
let pressed = false, onFloor = false, fresh = true, speed = 0, press = 0;
function takeHit(h) {
  // 2026-12-17 가까운 물의 계산 범위를 벗어난 달 위와 나무 앞에서도 실제 수면까지 손이 닿는다.
  const ok=!!h && (POOL ? h.distanceTo(camera.position)<55.9 : Math.abs(h.x-Fc.x)<TR*.46 && Math.abs(h.z-Fc.y)<TR*.46)
    && (!BLANKET || (Math.abs(h.x-BED.x)<1.13 && Math.abs(h.z-BED.z-.16)<1.18));
  if (ok !== onFloor) body.classList.toggle('sky', !ok);
  onFloor = ok;
  if (!ok) { fresh = true; return false; }
  tgt.copy(h);
  if(fresh)cur.copy(h);
  return true;
}
function seaAt(e) {
  ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  if (!pickRT) return takeHit(ray.ray.intersectPlane(plane, hit));
  pickU.uRo.value.copy(ray.ray.origin); pickU.uRd.value.copy(ray.ray.direction); pickWant = true;   // 실제 겉면은 다음 프레임에 GPU가 알려 줌
  return onFloor || takeHit(ray.ray.intersectPlane(plane, hit));                                    // 아직 답이 없으면 평평한 판으로 먼저 판정
}
// 손을 대고 떼기(마우스·손가락·키보드·자동 공통)
const touchable = () => (state==='open' || (POOL && state==='climax' && SCENE.listening)) && !covered() && !viewBusy && !SCENE.hold && !document.hidden;
function pressDown() {
  if (pressed) return;
  hideCue();
  fresh=true;cur.copy(tgt);stemTip.copy(tgt);speed=0;press=0;
  touchStamp=.001; motionT=0; strokeCm=0; endStroke=false; stamped=false;
  pressed=true;body.classList.add('pressing');D.down=1;
  SCENE.tap?.();
  trace.sample((ndc.x + 1) * innerWidth * .5, (1 - ndc.y) * innerHeight * .5, auto, 0, true);
  if(audible())foley.press(panAt(tgt));
}
let handId = null, spaceHeld = false, heldDuringView = null;
function lift(cancel=false) {
  const pointer=handId;
  spaceHeld=false;handId=null;heldDuringView=null;
  if(cancel) { touchStamp=0;endStroke=false;resetPick();onFloor=false; }
  if(pointer!==null && canvas.hasPointerCapture(pointer))canvas.releasePointerCapture(pointer);
  if(!pressed)return;
  const live=!cancel && touchable() && onFloor;
  if(drops && live && audible())foley.release(true,panAt(soundPos),soundPress);
  if(live){
    // 2026-12-17 1프레임보다 짧은 탭의 첫 압착도 보존한다. 새 자국이 손을 따라 끌려가지 않게 마지막 좌표에 고정한다.
    touchStamp=Math.max(.001,(WAVE ? .014 : POOL ? .047 : BLANKET ? .101 : .078)-motionT);
    endStroke=true;
    if(!calm && press>.32 && speed>.11)motes.burst(cur,Math.round(BURST*press));
    if(!calm && drops && press>.55 && strokeCm<23){
      drops.spray(cur,press>.88?2:1,.49);
    }
  }else{touchStamp=0;endStroke=false;}
  trace.release();pressed=false;body.classList.remove('pressing');D.down=0;
}
// 보는 방향이 바뀔 때는 이전 광선으로 소리를 내지 않고, 아직 누르고 있는 마지막 자리만 가져온다.
function landHand(e) {
  const hitFloor=seaAt(e);
  locating=!!pickRT;
  if(pickRT)pickStep();
  else if(hitFloor)pressDown();
}
room.watch(canvas,'pointerdown', (e) => {
  if (!e.isPrimary || e.button !== 0 || handId !== null) return;                                          // 2026-12-03 터치 화면: 두 번째 손가락은 무시(한 손가락으로 쓸고 누름)
  setAuto(false);
  direct=e.pointerType!=='mouse';
  penForce=e.pointerType==='pen' ? .32+.68*Math.sqrt(e.pressure||.22) : 1;
  resetPick();onFloor=false;touchStamp=0;endStroke=false;
  if(!direct){D.x=D.tx=D.px=e.clientX; D.y=D.ty=D.py=e.clientY;}
  if (direct) body.classList.remove('in');                                             // 손가락으로 만질 때는 물방울 커서를 숨김
  audio();                                                                             // 병을 바꿔 새로 불린 화면에서도 첫 손길에 효과음이 켜짐
  const inFlight=viewBusy && state==='open' && !covered() && !document.hidden;
  if (!inFlight && !touchable()) return;
  canvas.setPointerCapture(e.pointerId);
  handId=e.pointerId;
  if(inFlight)heldDuringView={clientX:e.clientX,clientY:e.clientY};
  else landHand(e);
});
room.watch(canvas,'pointermove', (e) => {
  if (!e.isPrimary || (handId!==null && e.pointerId!==handId) || auto) return;
  if(e.pointerType==='pen' && e.pressure>0)penForce=.32+.68*Math.sqrt(e.pressure);
  if(heldDuringView){
    heldDuringView.clientX=e.clientX;heldDuringView.clientY=e.clientY;
    return;
  }
  if(!touchable())return;
  direct=e.pointerType!=='mouse';
  if(!pressed && handId===null && (touchStamp>0 || endStroke || releasedBeforePick))return;
  const hitFloor=seaAt(e);
  if(!pickRT && hitFloor && handId===e.pointerId && !pressed && (e.buttons&1))pressDown();
});
const endHand = (e) => {
  if (handId !== e.pointerId) return;
  if(!auto&&!spaceHeld){
    releasedBeforePick=e.type==='pointerup' && !pressed && locating;
    lift(e.type!=='pointerup');
  }
  else {handId=null;heldDuringView=null;}
};
room.watch(canvas,'pointerup',endHand); room.watch(canvas,'pointercancel',endHand);
room.watch(canvas,'lostpointercapture',endHand);
// 터치 화면(터치 맥북·아이패드): 만지는 동안 페이지가 밀리거나 확대되지 않게, 길게 눌러도 메뉴가 뜨지 않게. 사파리는 손을 뗄 때(touchend)에만 소리를 켤 수 있어 그때도 한 번 더 켬
// 2026-12-17 재료 위에 처음 닿자마자 넘기기·확대 제스처를 기다리는 시간을 끝낸다. 버튼과 편지는 그대로 둔다.
room.watch(canvas,'touchstart',e=>{
  if(e.cancelable && touchable() && e.touches.length===1)e.preventDefault();
},{passive:false});
room.watch(canvas,'touchmove',e=>{if(e.cancelable)e.preventDefault();},{passive:false});
room.watch(canvas,'contextmenu', (e) => e.preventDefault());
room.watch(window,'gesturestart', (e) => e.preventDefault());
room.watch(window,'touchend',e=>{if(!muteBtn.contains(e.target))audio();},{passive:true});
room.watch(canvas,'pointerleave',()=>{
  if(!auto && !keys.size && !pressed && !touchStamp && !releasedBeforePick && handId===null){resetPick();onFloor=false;speed=0;}
});

// 2026-12-14 손을 대신하는 것 둘: '자동으로 만지기'와 키보드(화살표로 옮기고 스페이스로 누름). 마우스나 손가락을 못 쓰거나 보기만 하는 사람도 끝까지 갈 수 있게
let auto=false,autoT=0,waitingOnly=false;
const keys = new Set(), ARROW = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
function reach(x,y) {
  D.tx=x;D.ty=y;body.classList.add('drop','in');
  if(!pressed && touchStamp>0)return;
  seaAt({clientX:x,clientY:y});
}
function setAuto(on) {
  if (auto === on) return;
  if(on){lift(true);hideCue();penForce=1;}
  // 2026-12-17 이미 모래에 쓴 다음 자동 진행을 누르면 내 글씨가 씻기는 과정을 보여 준다.
  // 파도가 머리 위를 지난 뒤 예시의 마지막 획만 덧그려져 남는 일이 없도록 한다.
  waitingOnly=on && WAVE && SCENE.written();
  if(waitingOnly){onFloor=false;body.classList.remove('in');}
  auto = on; autoT = 0; fresh = true; direct = false;
  paintTool(autoBtn,on ? '멈추기' : '자동으로 만지기',on ? 'pause' : 'auto'); autoBtn.setAttribute('aria-pressed', String(on));
  if(!on){lift(true);body.classList.remove('in');}
}
autoBtn.onclick = () => { audio(); setAuto(!auto); };
room.watch(window,'keydown', (e) => {
  if (e.key === 'Escape' && state === 'letter') { $('#more').click(); return; }
  if (!touchable() || e.target.closest?.('a,button')) return;
  if (e.key in ARROW) { e.preventDefault(); setAuto(false); if (!body.classList.contains('in')) { D.tx = SCENE.spot[0] * innerWidth; D.ty = SCENE.spot[1] * innerHeight; } keys.add(e.key); audio(); }
  else if (e.code === 'Space') {
    e.preventDefault(); if (e.repeat) return;
    setAuto(false); audio();
    penForce=1;
    if(!body.classList.contains('in'))reach(SCENE.spot[0]*innerWidth,SCENE.spot[1]*innerHeight);else reach(D.tx,D.ty);
    if (onFloor) { spaceHeld = true; pressDown(); }
  }
});
room.watch(window,'keyup', (e) => { keys.delete(e.key); if (e.code === 'Space' && spaceHeld) { spaceHeld = false; if (handId === null && !auto) lift(); } });
function cancelHand(){
  keys.clear();lift(true);foley?.hush();speed=0;soundSpeed=soundPress=0;soundFresh=true;body.classList.remove('in');
}
room.watch(window,'blur',cancelHand);
room.watch(document,'visibilitychange',()=>{
  if(document.hidden)cancelHand();
  else if(!muted)audio();
});
room.watch(window,'focus',()=>{if(!document.hidden && !muted)audio();});
room.watch(window,'pageshow',()=>{if(!muted)audio();});

// ── 물방울 커서와 손 옆 안내 ─────────────────────────────────────────────
// 조금 늦게 따라오고, 움직이면 꼭지가 뒤로 늘어짐. 누르면 차오르며 시계 반대 방향으로 45도 기욺
const drop = $('#drop'), D = { x: innerWidth / 2, y: innerHeight / 2, tx: innerWidth / 2, ty: innerHeight / 2, px: innerWidth / 2, py: innerHeight / 2, ang: 0, s: 0, k: 0, down: 0 };
// 이불에는 손등. 화면에 손가락이 직접 닿으면 커서를 숨긴다.
const palmPath='M-5 14Q-7 10-11 6L-15 .1C-16.8-3.6-13.1-5.2-10.3-2L-7 1.2L-8-10.1C-8.4-13.6-4.2-14-3.8-10.8L-3-3.7L-3.1-14C-3.1-17.2 1.3-17.1 1.4-14L1.7-4.4L2.2-12.1C2.5-15.3 6.6-14.6 6.3-11.4L6-3L7.3-8.1C8.1-11.1 11.7-10 11.3-7.2L10 2.6Q9.6 7.5 6.4 11L6.5 14Q1 16.1-5 14Z';
if(BLANKET){
  drop.classList.add('palm');
  drop.innerHTML='<path class="halo" d="'+palmPath+'"/><path class="b" d="'+palmPath+'"/>';
}
if (matchMedia('(pointer: fine)').matches) body.classList.add('drop');
room.watch(window,'pointermove', (e) => { if (e.pointerType !== 'mouse' || auto) return; D.tx = e.clientX; D.ty = e.clientY; body.classList.toggle('in', e.target === canvas); });
room.watch(document,'mouseout', (e) => { if (!e.relatedTarget && !auto) body.classList.remove('in'); });
// 2026-12-16 처음 만질 자리는 재료 위에서 짧은 동작으로 보여 준다.
// 같은 동작을 화면 읽기 도구와 키보드로도 따라갈 수 있게 원래 안내를 유지한다.
const signs = {
  again: 'M10 5h9v3l-1 2q3 1 3 4v7q0 2-2 2h-9q-2 0-2-2v-1M10 8h9M13 11h4 M3 15h10M7 11l-4 4 4 4',
  skip: 'M3 6h19v14H3Z M4 7l8.5 7L21 7 M4 19l6-6 M21 19l-6-6',
  auto: 'M7 4.5l13 8-13 8Z',
  pause: 'M8 5v15M17 5v15',
  view: 'M2.5 16 12.5 11l10 5-10 5Z M12.5 2v6M9.5 5l3 3 3-3 M4.5 20l8 4 8-4',
  horizon: 'M3 18l6-8 5 6 3-3 5 5M2 21h21 M15 6a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
};
function paintTool(b, label, icon = b.id) {
  const text = document.createElement('span'); text.textContent = label;
  b.setAttribute('aria-label',label.replace(/^←\s*/,''));
  b.replaceChildren(penMark('tool-mark', signs[icon], '0 0 25 25'), text);
}
for (const b of document.querySelectorAll('#tools button')) paintTool(b,b.textContent);

// 세로로 긴 이름표의 여백 안에서 손길에 따라 잉크가 조금씩 이어진다.
const imprint = stitch(KNAME);
tagEl.append(imprint);
letter.querySelector('.paper b').before(imprint.cloneNode(true));
const lineArt = imprint.firstChild;
lineArt.style.strokeDashoffset = '1';
let markStep = -1, firstHand = false, restAt = 0, previousT = 0;
function makeCue() {
  const sweep = WAVE || BLANKET;
  pressEl.dataset.gesture = sweep ? 'swipe' : POOL ? 'tap' : MOSS ? 'spring' : 'hold';
  const cue = document.createElementNS('http://www.w3.org/2000/svg','svg');
  cue.setAttribute('viewBox','-60 -34 120 68');
  cue.innerHTML = (sweep ? '<path class="guide-path" d="M-32 4Q-1 -13 31 1M24 -8L32 1L21 3"/><path class="trace-path" pathLength="1" d="M-32 4Q-1 -13 31 1"/>'
    : '<circle class="guide-path" r="19"/><circle class="trace-path" r="19" pathLength="1" transform="rotate(-90)"/>') +
    (BLANKET ? '<g class="touch-point"><path class="palm-guide" transform="rotate(-12) scale(.845)" d="'+palmPath+'"/></g>'
      : '<g class="touch-point"><circle class="air" r="11"/><circle class="pip" r="4"/></g>');
  const line = document.createElement('span');
  line.textContent = M.press;
  pressEl.append(cue, line);
}
makeCue();
function hideCue() {
  firstHand = true; restAt = T;
  pressEl.classList.remove('on','paused');
}
function guideHand() {
  const done = state === 'climax' || state === 'letter';
  const next = Math.round(100 * (done ? 1 : Math.min(.974,seaU.uGift.value)));
  if (next !== markStep) {
    markStep = next;
    lineArt.style.strokeDashoffset = String(1 - next/100);
  }
  if (pressed || auto || touchT-previousT>.1) {
    restAt = T; previousT = touchT;
  }
  const since = T - Math.max(restAt,seenAt);
  const awake = touchable() && seenAt > 0 && !auto && !pressed && !topView && !viewBusy && !keys.size && letter.hidden;
  const early = !firstHand && T-seenAt > .56;
  const needsHand = touchT < STEP[2] && since > 5.8 && !SCENE.wet;
  const on = awake && (early || needsHand) && !body.classList.contains('turned');
  pressEl.classList.toggle('on',on);
  // 처음부터 망설일 때만 짧은 보조 동작 안내. 이미 만진 뒤에는 동작만 보여 준다.
  pressEl.classList.toggle('paused',on && !firstHand && T-seenAt > 5.1);
  if (on) {
    const x = THREE.MathUtils.clamp(innerWidth * SCENE.spot[0],72,innerWidth-72);
    const y = Math.min(innerHeight - 114, innerHeight * SCENE.spot[1]);
    pressEl.style.transform = 'translate('+Math.round(x)+'px,'+Math.round(y)+'px)';
  }
}

room.track((dt) => {
  if (keys.size && touchable()) {                                                     // 화살표를 누르는 동안 손이 천천히 옮겨 감
    for (const k of keys) { D.tx += ARROW[k][0] * dt * innerWidth * 0.32; D.ty += ARROW[k][1] * dt * innerWidth * 0.32; }
    reach(THREE.MathUtils.clamp(D.tx, 8, innerWidth - 8), THREE.MathUtils.clamp(D.ty, 8, innerHeight - 8));
  }
  const f=1-Math.exp(-dt*(D.down ? FOLLOW : 21));
  D.x += (D.tx - D.x) * f; D.y += (D.ty - D.y) * f;
  const vx = D.x - D.px, vy = D.y - D.py; D.px = D.x; D.py = D.y;
  const sp = calm ? 0 : Math.min(1, Math.hypot(vx, vy) / Math.max(dt, 1e-3) / 900);   // 초당 900px이면 가장 길게
  D.s += (sp - D.s) * (1 - Math.exp(-dt * 8));
  const want = sp > 0.08 ? Math.atan2(vy, vx) * 180 / Math.PI - 90 : 0;               // 꼭지가 움직임 반대쪽을 향하게, 멈추면 위로
  D.ang += ((((want - D.ang) % 360) + 540) % 360 - 180) * (1 - Math.exp(-dt * 9));
  D.ang = (((D.ang + 180) % 360) + 360) % 360 - 180;                                  // 같은 각도를 -180~180 안으로
  D.k += (D.down - D.k) * (1 - Math.exp(-dt * 14));
  if(BLANKET){
    D.tilt=(D.tilt||0)+(THREE.MathUtils.clamp(vx/Math.max(dt,.001)*.011,-8,8)-(D.tilt||0))*(1-Math.exp(-dt*9));
    drop.style.transform = 'translate('+(D.x-20)+'px,'+(D.y-20+2.5*D.k)+'px) rotate('+(-11+(calm?0:D.tilt))+'deg) scale('+(1-.11*D.k)+')';
  }else drop.style.transform = `translate(${D.x - 20}px,${D.y - 23}px) rotate(${D.ang - 45 * D.k}deg) scale(${1 - 0.25 * D.s},${1 + 0.5 * D.s})`;
  guideHand();
});
room.watch(window,'resize', () => {
  if(state!=='load' && state!=='leave' && !viewBusy){
    if(WAVE && !topView)SCENE.returnToSea();
    setCam(topView ? P_TOP() : P_SEA());
  }
  if(vol)vol.resize();
});

// ── 촉감 알갱이: 손이 닿은 자리에서 그 풍경의 물질이 튀거나 피어오름(2026-11-28: 빛나는 점 → 달빛을 받는 진짜 물질) ──
// 다섯 풍경 공통 규칙: 손이 지나가거나 누르는 만큼 생기고, 떼는 순간 한 줌. 물질마다 생김새·빛 받는 법·움직임만 다름
// 종류: 0 모래알(튀었다 떨어져 바닥에 앉음), 1 물방울(튀었다 떨어지면 사라짐), 2 포자, 3 보풀, 4 김
// g: 아래로 끌림(음수면 천천히 뜸), up: 처음 위로 튀는 빠르기(m/s), sp: 옆으로 퍼짐, hand: 손이 움직인 쪽으로 따라가는 정도, life: 수명(초), size: 지름(m)
const MAT = [
  { g: 6, up: [0.3, 0.85], sp: 0.35, hand: 0.35, drag: 0.5, life: 1.7, size: [0.004, 0.008], land: 1 },
  { g: 6, up: [0.3, 0.8], sp: 0.3, hand: 0.3, drag: 0.4, life: 1.2, size: [0.004, 0.009], land: 0 },
  { g: -0.02, up: [0.02, 0.06], sp: 0.04, hand: 0.05, drag: 1.5, life: 3.5, size: [0.0025, 0.0045], sway: 0.04 },
  { g: -0.01, up: [0.015, 0.045], sp: 0.04, hand: 0.08, drag: 1.8, life: 4.5, size: [0.008, 0.016], sway: 0.05 },
  { g: -0.03, up: [0.05, 0.12], sp: 0.08, hand: 0.25, drag: 1.2, life: 2.4, size: [0.07, 0.12], sway: 0.03 },
];
const GRAIN = {   // 풍경별 [종류, 비율, 색 후보]. 색은 물질의 바탕색(물방울은 비치는 물빛)
  1: [[0, 0.97, [[0.22, 0.17, 0.12], [0.28, 0.22, 0.15], [0.18, 0.14, 0.1], [0.78, 0.67, 0.5]]], [1, 0.03, [[0.5, 0.6, 0.75]]]],   // 파도(2026-12-03 실제 모래처럼): 아래쪽 짙은 젖은 모래 덩이 위주, 가끔 마른 밝은 알, 떠다니는 먼지 없음
  2: [[3, 0.6, [[0.92, 0.86, 0.76], [0.84, 0.75, 0.63]]], [3, 0.4, [[1, 0.7, 0.42], [1, 0.58, 0.32]]]],           // 이불: 보풀, 2026-12-11 그중 넷에 하나는 온기 가루(호박빛)
  3: [[4, 1, [[0.9, 0.92, 0.97]]]],                                                                          // 구름: 김
  4: [[1, 0.85, [[0.45, 0.55, 0.4]]], [2, 0.15, [[0.6, 0.66, 0.36]]]],                                         // 이끼: 이슬방울, 가끔 포자
  5: [[1, 1, [[0.4, 0.5, 0.7]]]],                                                                            // 달그늘: 물방울
}[KIND];
// 2026-12-03 사용자 요청으로 파도는 입자를 내지 않음(RATE·BURST 0). 다시 켜려면 1: 190, 1: 36
// 2026-12-17 손이 멈추면 이슬과 보풀도 멈춘다. 모래·안개에는 입자를 쓰지 않고 연못은 실제 수면을 움직인다.
const RATE={1:0,2:0,3:0,4:2,5:0}[KIND], BURST={1:0,2:0,3:0,4:1,5:0}[KIND];
// 2026-12-03 파도: 모래가 흩날리게. 알갱이는 손이 가는 쪽으로 낮고 넓게 부채꼴로 튀어 흩어져 앉고(위로 통통 튀던 것을 바꿈),
// 고운 모래 먼지는 손을 따라 낮게 흩날리며 잠시 떠 있다가 천천히 가라앉음
if (WAVE) {
  MAT[0] = { g: 9.8, up: [0.12, 0.5], sp: 0.28, hand: 1.15, drag: 0.25, life: 3.2, size: [0.0035, 0.0075], land: 1 };   // 실제 모래: 무거워 공기 저항 거의 없이 손이 미는 쪽으로 1~1.5cm 낮게 튀어 곧장 떨어지고, 떨어진 자리에 흩어진 채 남음   // 2026-12-03 가볍게: 손끝 앞에서 낮게 살짝 튀었다 금방 앉음
  MAT[5] = { g: 0.12, up: [0.04, 0.15], sp: 0.48, hand: 0.75, drag: 1.2, life: 1.7, size: [0.0028, 0.0052], sway: 0.09 };   // 고운 먼지는 조금만, 낮게 살짝 떴다 가라앉음   // 모래 먼지: 아래 셰이더 typ 5
}
if (MOSS) { MAT[1].size = [0.0012, 0.003]; MAT[2].size = [0.0008, 0.0018]; }   // 2026-12-14 첫 새순부터는 50cm 앞에서 들여다보므로 튀는 물방울과 포자를 실제 크기로(크면 비눗방울처럼 보임)
const FILL = { 1: [0, 0, 0], 2: [0.3, 0.15, 0.06], 3: [0.12, 0.06, 0.02], 4: [0, 0, 0], 5: [0, 0, 0] }[KIND];   // 아래에서 받는 따뜻한 빛(이불은 남은 온기, 구름은 아래 호박빛)
const motes = (() => {
  const N = WAVE ? 1400 : 700, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), age = new Float32Array(N).fill(1), seed = new Float32Array(N), vel = new Float32Array(N * 3), life = new Float32Array(N).fill(1);
  const typ = new Float32Array(N), sz = new Float32Array(N), rest = new Uint8Array(N);
  const g = new THREE.BufferGeometry(), A = (n, a, k) => g.setAttribute(n, new THREE.BufferAttribute(a, k));
  A('position', pos, 3); A('color', col, 3); A('age', age, 1); A('seed', seed, 1); A('typ', typ, 1); A('sz', sz, 1);
  const u = { uPx: { value: 800 }, uTime: { value: 0 }, uL: { value: new THREE.Vector3(0.17, 0.115, -0.98).normalize() }, uFill: { value: new THREE.Vector3(...FILL) } };
  const pts = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, vertexColors: true,
    vertexShader: `uniform float uPx;uniform vec3 uL;attribute float age,seed,typ,sz;varying vec3 vC,vL;varying float vA,vT,vS;
      void main(){vec4 mv=modelViewMatrix*vec4(position,1.);float a=age;vT=typ;vS=seed;vC=color;
        vA=step(a,.999)*(typ<1.5?smoothstep(0.,.04,a)*(1.-smoothstep(.75,1.,a)):smoothstep(0.,.15,a)*(1.-smoothstep(.4,1.,a)));   // 모래·물방울은 바로 보이고 끝에서 사라짐, 뜨는 것은 피었다가 흐려짐
        float s=sz*(typ>3.5?1.+1.6*a:1.),px=s*uPx/-mv.z;                                   // 김은 퍼지며 커짐
        vA*=clamp(px/1.5,0.,1.);gl_PointSize=max(px,1.5);                                  // 화면에서 너무 작은 알은 크게 그리지 않고 옅게
        vL=normalize((viewMatrix*vec4(uL,0.)).xyz);gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `uniform vec3 uFill;uniform float uTime;varying vec3 vC,vL;varying float vA,vT,vS;
      void main(){vec2 q=gl_PointCoord*2.-1.;q.y=-q.y;float r2=dot(q,q);
        vec3 moon=vec3(.66,.76,1.)*.9,amb=vec3(.045,.06,.11),I=vec3(0.,0.,-1.);
        if(vT<.5){                                                                          // 모래알: 모난 알갱이, 달을 등져 가장자리만 은빛
          float an=atan(q.y,q.x);if(length(q)>.8+.2*sin(an*3.+vS*20.)*sin(an*2.+vS*7.))discard;
          vec3 n=normalize(vec3(q,sqrt(max(1.-r2,0.))));float d=dot(n,vL)*.5+.5;
          vec3 c=vC*(amb*2.+moon*d*d*1.2+uFill)+moon*pow(1.-n.z,2.5)*smoothstep(-.2,.7,q.y)*.45   // 뒤에서 오는 달빛에 윗가장자리가 은빛
            +moon*pow(max(dot(n,normalize(vec3(-.3,.6,.75))),0.),40.)*1.5*step(.6,fract(vS*13.));   // 몇 알은 석영처럼 반짝
          gl_FragColor=vec4(c,vA);
        }else if(vT>4.5){                                                                   // 모래 먼지(파도): 흐리고 모난 작은 알, 달빛에 아주 옅게
          float an=atan(q.y,q.x);if(length(q)>.7+.3*sin(an*4.+vS*31.)*sin(an*3.+vS*11.))discard;
          gl_FragColor=vec4(vC*(amb*2.2+moon*(.45+.5*smoothstep(-.4,.8,q.y))),.78*vA*(1.-r2*.4));   // 달빛에 옅게
        }else if(vT<1.5){                                                                   // 물방울: 몸은 거의 투명, 둘레에 비친 빛과 달빛이 모인 점
          if(r2>1.)discard;vec3 n=normalize(vec3(q,sqrt(1.-r2)));float fr=pow(1.-n.z,3.);
          float sp=pow(max(dot(n,normalize(vec3(-.3,.55,.78))),0.),70.)*3.;                // 밤하늘·달무리가 비친 작은 반사점
          float tr=smoothstep(.1,.85,-q.y)*sqrt(max(1.-r2,0.))*.9;                           // 뒤에서 오는 달빛이 물방울을 지나 아래쪽에 모임
          vec3 c=vC*(amb*2.+moon*(fr*.9+tr*.7))+moon*sp;
          gl_FragColor=vec4(c,clamp(.3+fr*.7+sp+tr*.3,0.,1.)*vA);
        }else if(vT<2.5){                                                                   // 포자: 아주 작고 흐린 알
          if(r2>1.)discard;float k=1.-r2;gl_FragColor=vec4(vC*(amb*2.+moon*.6),k*.7*vA);
        }else if(vT<3.5){                                                                   // 보풀: 가늘고 살짝 휜 실오라기, 돌다가 빛을 받는 순간 반짝
          float an=vS*6.283+uTime*(.3+vS*.6),c=cos(an),s=sin(an);vec2 p=vec2(c*q.x-s*q.y,s*q.x+c*q.y);
          p.y+=p.x*p.x*(fract(vS*7.)-.5)*.6;float w=.07+.05*fract(vS*3.);
          float f=smoothstep(w,w*.3,abs(p.y))*smoothstep(1.,.7,abs(p.x));if(f<.01)discard;
          float gl=.35+1.4*pow(abs(sin(an*2.+1.)),10.);
          gl_FragColor=vec4(vC*(amb*2.+moon*.35*gl+uFill*(1.+gl)),f*vA);
        }else{                                                                              // 김: 가장자리가 흐트러진 덩어리, 위는 달빛 아래는 따뜻한 빛
          float n1=sin(q.x*3.1+vS*17.+uTime*.3)*sin(q.y*2.7-vS*9.+uTime*.2);
          float k=smoothstep(1.,.1,sqrt(r2)+.25*n1);if(k<.01)discard;float top=q.y*.5+.5;
          gl_FragColor=vec4(vC*(amb*2.5+moon*(.35+.45*top))+uFill*(1.-top),k*k*.15*vA);
        }}`,
  }));
  pts.frustumCulled = false; pts.renderOrder = 5; scene.add(pts);
  const R = (a) => a[0] + Math.random() * (a[1] - a[0]);
  let head = 0, acc = 0;
  const emit = (p, k = 1) => {
    let x = Math.random(), e = GRAIN[0]; for (const m of GRAIN) { e = m; if ((x -= m[1]) <= 0) break; }
    const t = e[0], M = MAT[t], i = head; head = (head + 1) % N;
    const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * Math.max(tU.uRad.value * TR, 0.02);
    pos.set([p.x + Math.cos(a) * r, p.y + 0.005, p.z + Math.sin(a) * r], i * 3);
    const c = e[2][Math.floor(Math.random() * e[2].length)], b = 0.85 + Math.random() * 0.3; col.set([c[0] * b, c[1] * b, c[2] * b], i * 3);
    const sp = M.sp * k, v = tU.uVel.value;
    vel.set([(Math.random() - 0.5) * sp + v.x * M.hand, R(M.up) * k, (Math.random() - 0.5) * sp + v.y * M.hand], i * 3);
    age[i] = 0; life[i] = M.life * (0.7 + Math.random() * 0.6); seed[i] = Math.random(); typ[i] = t; sz[i] = R(M.size); rest[i] = 0;
  };
  return {
    pts,
    burst(p, n, k = 1.4) { for (let j = 0; j < n; j++) emit(p, k); },
    step(dt, time, on, amt, p) {
      u.uTime.value = time; u.uPx.value = renderer.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360));
      if (on) { acc += RATE * amt * dt; while (acc >= 1) { emit(p); acc -= 1; } } else acc = 0;
      for (let i = 0; i < N; i++) {
        if (age[i] >= 1) continue;
        age[i] = Math.min(1, age[i] + dt / life[i]);
        if (rest[i]) continue;                                                                 // 바닥에 앉은 모래알은 그대로 있다가 흐려짐
        const o = i * 3, M = MAT[typ[i]], dr = 1 - dt * M.drag;
        vel[o + 1] -= M.g * dt; vel[o] *= dr; vel[o + 2] *= dr;
        if (M.sway) { vel[o] += Math.sin(time * 0.9 + seed[i] * 30) * M.sway * dt; vel[o + 2] += Math.cos(time * 0.7 + seed[i] * 21) * M.sway * dt; }   // 공기 속에서 천천히 흔들림
        pos[o] += vel[o] * dt; pos[o + 1] += vel[o + 1] * dt; pos[o + 2] += vel[o + 2] * dt;
        if (M.g > 0 && pos[o + 1] < SEA_Y) { if (M.land) { pos[o + 1] = SEA_Y; rest[i] = 1; age[i] = Math.max(age[i], WAVE ? 0.2 : 0.55); } else age[i] = 1; }   // 모래는 앉고, 물방울은 떨어지면 사라짐
      }
      for (const k of ['position', 'color', 'age', 'seed', 'typ', 'sz']) g.attributes[k].needsUpdate = true;
    },
  };
})();

// ── 매 프레임 ───────────────────────────────────────────────────────
// 2026-12-14 들어가는 영상은 이 장면을 그대로 찍은 것(tools/dive_film.mjs)이라, 영상이 덮고 있는 동안 장면의 시계를 영상이 끝나는 때(HOLD초)에 세워 둠: 걷히는 순간 파도와 구름이 영상의 끝 장면과 똑같은 자리에 있음
const HOLD = 12;
let held0=0;
const pathFrom=new THREE.Vector2(),pathTo=new THREE.Vector2();
// 2026-12-17 30Hz에서도 잔물결이 반속으로 가지 않도록 수면만 짧은 간격으로 나눠 전진시킨다.
// 같은 궤적 안의 구간을 나눠야 느린 화면에서 한 번 누른 흔적이 겹쳐 찍히지 않는다.
function stepMark(dt){
  const iterations=POOL ? Math.min(7,Math.max(1,Math.ceil(dt*60-.002))) : 1;
  pathFrom.copy(tU.uA.value);pathTo.copy(tU.uB.value);
  tU.uK.value=Math.min(POOL?1.003:3,dt*60/iterations);
  const old=renderer.getRenderTarget();
  try{
    for(let i=0;i<iterations;i++){
      if(iterations>1){
        tU.uA.value.lerpVectors(pathFrom,pathTo,i/iterations);
        tU.uB.value.lerpVectors(pathFrom,pathTo,(i+1)/iterations);
      }
      tU.uPrev.value=rtA.texture;
      renderer.setRenderTarget(rtB);renderer.render(tScene,tCam);
      [rtA,rtB]=[rtB,rtA];
    }
    seaU.uTrail.value=rtA.texture;
  }finally{
    tU.uA.value.copy(pathFrom);tU.uB.value.copy(pathTo);
    renderer.setRenderTarget(old);
  }
}
room.track((dt, time) => {
  if (covered()) held0 = time - HOLD;
  time -= held0;
  seaU.uTime.value = tU.uTime.value = time;
  if (!document.hidden) T += dt;
  for (const w of waits) if (w.f()) { waits.delete(w); w.r(); }
  sky.position.copy(camera.position);
  if (auto && !waitingOnly && touchable()) {                            // 자동으로 만지기: 장면이 정한 손길을 그대로 흉내 냄
    const [x, y, down] = SCENE.hand(autoT += dt); reach(x * innerWidth, y * innerHeight);
    if (down && onFloor) pressDown(); else lift();
  }
  if(heldDuringView && touchable()){
    const point=heldDuringView;heldDuringView=null;
    if(handId!==null)landHand(point);
  }
  const on=touchable()&&onFloor&&!locating;
  const contact=on&&(pressed||touchStamp>0);
  let moved=0;
  fwd.copy(cur);
  if(on){
    const k=direct ? Math.max(FOLLOW,54) : FOLLOW;
    cur.lerp(tgt,endStroke || fresh ? 1 : 1-Math.exp(-dt*k));
    if(!fresh)moved=Math.hypot(cur.x-fwd.x,cur.z-fwd.z);
  }
  // 화면의 눌림과 소리의 손 추적은 분리한다. 소리는 전달본의 따라오는 속도와 누르는 시간을 쓴다.
  if(on) {
    if(soundFresh)soundPos.copy(tgt);
    soundPrev.copy(soundPos);
    soundPos.lerp(tgt,1-Math.exp(-dt*(direct?30:WAVE?14:6)));
    soundSpeed=soundSpeed*.8+soundPos.distanceTo(soundPrev)/Math.max(dt,.001)*.2;
    soundFresh=false;
  } else {
    soundFresh=true;
    soundSpeed*=Math.pow(.9,dt*60);
  }
  soundPress+=((pressed?1:0)-soundPress)*(1-Math.exp(-dt*(pressed?2.5:5)));
  if(drops && on && soundSpeed>.8 && audible() && Math.random()<dt*soundSpeed*3) {
    foley.sfx('drip',{gain:.14,rate:1+Math.random()*.5,pan:panAt(soundPos)});
  }
  const instantaneous=Math.min(3.5,moved/Math.max(.001,dt));
  speed+=(instantaneous-speed)*(1-Math.exp(-dt*(instantaneous>speed ? 36 : 22)));
  if(contact){
    motionT+=dt;strokeCm+=moved*100;
  }
  if(pressed && on){
    trace.sample((ndc.x + 1) * innerWidth * .5, (1 - ndc.y) * innerHeight * .5, auto, dt);
  } else if (pressed) trace.release();
  if(state==='open' && seenAt && !document.hidden)touchT+=Math.min(.12,SCENE.pace(dt,on?moved:0)||0);
  seaU.uGift.value += (Math.min(1, touchT / STEP[2]) - seaU.uGift.value) * (1 - Math.exp(-dt * 1.2));
  uvNow.set((cur.x - Fc.x) / TR + 0.5, (cur.z - Fc.y) / TR + 0.5);
  if (fresh || !on) uvLast.copy(uvNow);
  const weight=WAVE ? 11.3 : POOL ? 12.5 : MOSS ? 6.4 : BLANKET ? 4.65 : 3.15;
  const wanted=contact ? (auto || spaceHeld ? 1 : penForce) : 0;
  press+=(wanted-press)*(1-Math.exp(-dt*(contact ? weight : 9.6)));
  const iv=on&&!fresh?1/Math.max(dt,.001):0;
  tU.uVel.value.set((cur.x-fwd.x)*iv,(cur.z-fwd.z)*iv).clampLength(0,1.5);
  tU.uA.value.copy(uvLast);tU.uB.value.copy(uvNow);
  if(contact&&!stamped) {
    // 첫 위치와 첫 화면 사이의 매우 짧은 획도 가능한 한 온전히 남긴다.
    if(WAVE||POOL)tU.uA.value.set((stemTip.x-Fc.x)/TR+.5,(stemTip.z-Fc.y)/TR+.5);
    stamped=true;
  }
  const drag=Math.min(1,speed/1.15);
  if(!contact)tU.uVel.value.set(0,0);
  if(WAVE){
    tU.uStr.value=contact?(.52*wanted+.48*press)*(1-.137*drag):0;
    tU.uRad.value=(.0096+.0055*press-.0016*drag)/TR;
  }else if(MOSS){
    tU.uStr.value=contact?(.29*wanted+.71*press)*(1-.26*drag):0;
    tU.uRad.value=(.036+.034*press)/TR;
  }else if(BLANKET){
    tU.uStr.value=contact?(.39*wanted+.61*press)*(1-.151*drag):0;
    tU.uRad.value=(.053+.036*press)*THREE.MathUtils.clamp(.59+.31*camera.aspect,.698,1.)/TR;
  }else if(POOL){
    if(contact)SCENE.off.copy(uvNow);
    tU.uStr.value=contact ? .043*wanted+.088*press : 0;
    tU.uRad.value=(.022+.021*press)/TR;
  }else{
    const g=seaU.uGift.value;
    tU.uStr.value=contact?(.154*wanted+.276*press)*(1+.815*g):0;
    tU.uRad.value=(.079+.048*press)*(1+.43*g)/TR;
  }
  if(!pressed&&!locating && touchStamp>0){
    touchStamp=Math.max(0,touchStamp-dt);
    endStroke=false;
    if(!touchStamp){fresh=true;if(direct)onFloor=false;speed=0;}
  }
  if(WAVE){
    SCENE.step(dt,time,on);
    SCENE.coast.advance(time);
    SCENE.coast.skim(dt);
  }
  stepMark(dt);
  if(on){uvLast.copy(uvNow); fresh=!pressed && touchStamp===0;}
  if (vol) vol.frame();
  if (drops) drops.step(dt);
  motes.step(dt,time,!calm && contact && speed>.067,drag,cur);
  if (pickRT) pickStep();
  if(!WAVE) SCENE.step(dt,time,on);
  if(audible())foley.step(pressed,soundSpeed,panAt(soundPos),touchable());
});

// 12월 15일 전달본과 같은 손소리. 파도 소리는 물마루가 올 때만 한 번씩 재생한다.
const soundPos=V(0,0,0),soundPrev=V(0,0,0);
let soundFresh=true,soundSpeed=0,soundPress=0;
const VOL=.60, AudioCtx=window.AudioContext || window.webkitAudioContext;
let AC=null,master,foley,sharedAudio=false,muted=!!window.moriBgm?.muted;
if(!AudioCtx)muteBtn.hidden=true;
const panAt = (w) => THREE.MathUtils.clamp(w.clone().project(camera).x, -1, 1) * 0.9;   // 화면 위 가로 위치 → 좌우
const audible=()=>foley && !muted && !document.hidden && state!=='leave';
function audio(){
  if(!AudioCtx || state==='leave' || room.closed)return;
  const music=window.moriBgm;
  if(!muted && !music?.ac)music?.start();
  if(AC && AC.state!=='closed'){
    if(!muted && AC.state!=='running')AC.resume().catch(()=>{});
    return;
  }
  try{
    // 입장 때 이미 허용된 출력 장치를 그대로 쓴다. 음악과 촉감 소리는 각각 다른 음량 노드를 거친다.
    sharedAudio=!!music?.ac && music.ac.state!=='closed';
    AC=sharedAudio ? music.ac : new AudioCtx();
    master=AC.createGain();master.gain.value=muted?0:VOL;master.connect(AC.destination);
    foley=createFoley(AC,master,KNAME);
    room.watch(AC,'statechange',()=>{if(state!=='leave')showMute();});
    if(!muted && AC.state!=='running')AC.resume().catch(()=>{});
  }catch{
    master?.disconnect();
    if(!sharedAudio)AC?.close().catch(()=>{});
    AC=null;foley=null;
  }
  showMute();
}
function showMute(){
  const quiet=muted || AC?.state!=='running';
  muteBtn.textContent=quiet?'소리 켜기':'소리 끄기';
  muteBtn.dataset.label=muteBtn.textContent;muteBtn.setAttribute('aria-pressed',quiet);
}
muteBtn.onclick=()=>{
  // 자동 재생이 막힌 채로 바다를 바로 열면 처음 한 번에 소리가 나도록 한다.
  muted=!muted && AC?.state==='running';window.moriBgm?.mute(muted);
  if(muted)foley?.hush();else audio();
  if(master && AC)master.gain.setTargetAtTime(muted?0:VOL,AC.currentTime,muted ? .006 : .024);
  showMute();
};
showMute();

window.mori = { vol, drops, cam, lean, seaU, tU, SCENE, P_SEA, renderer, setAuto, get state() { return state; }, get press() { return press; }, get touchT() { return touchT; }, set touchT(v) { touchT = v; } };   // 헤드리스 점검용

// 2026-12-17 풍경을 촬영한 카메라부터 손에 든 화면의 카메라까지 잇는다.
// 넓은 휴대폰의 위아래가 잘리는 양, 세로 영상의 화각, 이전 카운터에서 남은 기울기를 함께 맞춘다.
function landInView(filmAspect) {
  cam.drift=cam.roll=cam.bank=0;
  if(!filmAspect || calm) return;
  let time=0;
  const lens={
    amount:1,aspect:filmAspect,zoom:1,
    adjust(dt) {
      if (!covered()) time+=dt;
      // 마지막 한 장을 겹치는 동안 수평선과 베개 모서리를 고정한다.
      const open=THREE.MathUtils.smoothstep(time,.309,1.387);
      lens.amount=1-open;
      lens.aspect=THREE.MathUtils.lerp(filmAspect,camera.aspect,open);
      const tan=a=>Math.tan((a<.8?58:40)*Math.PI/360);
      const factor=tan(filmAspect)/tan(camera.aspect)*Math.min(1,filmAspect/camera.aspect);
      lens.zoom=THREE.MathUtils.lerp(factor,1,open);
      if(!viewBusy&&!topView&&state==='open') setCam(P_SEA());
      if(open>=1) X.landing=null;
    }
  };
  X.landing=lens;
}

// ── 미리 데우기: 풍경의 셰이더와 사진을 그리기 전에 뒤에서 다 준비함(안 하면 처음 그리는 순간 화면이 통째로 멈춤) ──
// 2026-12-14 가게를 장면에서 빼고 풍경만 준비함. 절정에서만 쓰는 재질·조명도 처음부터 장면에 두고(투명하거나 세기 0) visible이나 조명 수를 바꾸지 않아야 여기서 함께 준비됨
const warmRT=room.buffer(1,1,{type:half?THREE.HalfFloatType:THREE.UnsignedByteType});
function warm() {
  if (room.closed) return Promise.resolve();
  const texs = new Set(); scene.traverse((o) => [].concat(o.material || []).forEach((m) => {
    Object.values(m).forEach((v) => v?.isTexture && texs.add(v)); Object.values(m.uniforms || {}).forEach((u) => u.value?.isTexture && texs.add(u.value));
  }));
  texs.forEach((t) => { if (t.image || t.isRenderTargetTexture) renderer.initTexture(t); });
  renderer.setRenderTarget(warmRT);                    // 실제로는 블룸용 버퍼에 그리므로(톤매핑·색공간이 화면과 다름) 같은 조건으로 컴파일
  const p = renderer.compileAsync(scene, camera); renderer.setRenderTarget(null); return p;
}
const late = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  setCam(P_SEA());
  if(!filmAspect && !covered())window.moriBgm?.level(0,.03);
  audio();
  // 첫 손길에 새 셰이더가 준비되느라 멈추지 않도록 화면과 같은 출력 형식에서 자국 처리도 미리 준비한다.
  const savedTarget=renderer.getRenderTarget();
  renderer.setRenderTarget(rtB);
  try{loads.push(renderer.compileAsync(tScene,tCam).catch(()=>{}));}
  finally{renderer.setRenderTarget(savedTarget);}
  // 2026-12-17 세 장면 모두 첫 손길 전에 좌표를 한 번 읽어 둔다. 작은 화면에서도 첫 터치가 밀리지 않게 한다.
  if(pickRT){
    const target=renderer.getRenderTarget();
    renderer.setRenderTarget(pickRT);
    try{
      loads.push(renderer.compileAsync(pickScene,tCam).then(()=>{
        if(state!=='load' || room.closed)return;
        pickU.uRo.value.set(Fc.x,SEA_Y+.45,Fc.y);
        pickU.uRd.value.set(0,-1,0);
        pickWant=true;pickStep();resetPick();
      }).catch(()=>{}));
    } finally {renderer.setRenderTarget(target);}
  }
  if(WAVE)loads.push(SCENE.coast.warmSkim());
  if (MOSS) warm().catch(() => {});                      // 2026-12-14 이끼는 바닥 셰이더가 커서, 모델을 받는 동안 미리 컴파일을 시작해 여는 시간이 늘지 않게 함
  // 풍경에 놓는 모델(이끼 바위·유목·베개)과 주변 사진은 6초까지 기다림. 더 늦게 오면 숨긴 채 준비를 마친 뒤에 보임
  const all = Promise.all(loads), inTime = await Promise.race([all.then(() => true), late(6000)]);
  if (!inTime) { things.visible = false; all.then(warm).then(() => { things.visible = true; }).catch(() => {}); }
  await Promise.race([warm().catch(() => {}), late(20000)]);
  performance.mark('mori-warm');
  S.setActive(true); state = 'open';
  landInView(filmAspect);
  window.moriBgm?.level(0, 0.8);                         // 브금은 풍경이 열리면 꺼지고, 돌아가면 다시 켜짐
  let n = 0; await until(() => ++n > 2);                 // 첫 장면이 실제로 그려진 다음에 덮개를 걷게 함
  if (KIND !== 3 && audible()) foley.sfx('swell', { gain: 0.2 });
  dispatchEvent(new Event('mori-open'));
  story();
})();

}
