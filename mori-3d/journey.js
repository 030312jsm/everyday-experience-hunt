// 2026-12-04 공간 여정(제안): 가게 홀 → 신비로운 공간 → 병 다섯을 하나씩 → 고른 병의 촉감 공간(touch/)
// 아래로 스크롤·↓·위로 쓸기 = 다음 공간, 위로 스크롤·↑ = 이전 공간, Enter·버튼 = 이 병으로.
// 화면: 반복 영상 둘(겹쳐 바꾸기용)과 전환 영상 하나를 three.js 셰이더 한 장에서 섞어 그림.
// 손(마우스·손가락)이 닿은 자리는 표면이 살짝 눌린 듯 휘어짐: 영상을 '보는' 데서 '만져 보고 싶은' 쪽으로.
// 영상은 Higgsfield로 만들 자리. 지금 들어 있는 파일은 기존 사진·5초 PoC로 만든 임시본(img/journey/README.md)
import * as THREE from 'three';

const D = 'img/journey/';
const NAME = { 1: 'wave', 2: 'blanket', 3: 'cloud', 4: 'moss', 5: 'pool' };
const ORDER = [4, 1, 2, 3, 5];   // 위쪽 병 목록과 같은 번호 순: 03 이끼, 07 파도, 09 이불, 13 구름, 14 달그늘

// 공간 목록. in = 앞 공간에서 이 공간으로 오는 영상(첫 장면 = 앞 공간, 끝 장면 = 이 공간의 반복 영상 첫 장면),
// out = 이 공간에서 앞 공간으로 되돌아가는 영상(in을 거꾸로 돌린 것). 둘 다 없으면 반복 영상끼리 겹쳐 바꿈
export const SCENES = [
  { id: 'gate', loop: D + 'gate_loop.mp4', poster: D + 'gate.webp', in: D + 't_gate.mp4', out: D + 't_gate_r.mp4' },
  ...ORDER.map((k) => ({ id: NAME[k], k, loop: D + `art_${NAME[k]}.mp4`, poster: D + `art_${NAME[k]}.webp`, jar: D + `jar_${NAME[k]}.webp`, in: null, out: null })),
];
// 2026-12-05 첫 공간 → 03 이끼는 전환 영상으로 이음(t_moss 2.7초: 조형이 내려앉으며 겹이 펴져 이끼 능선이 됨. 첫 장면 = gate_loop, 끝 장면 = art_moss 첫 장면, 둘 다 tools/clip_fix.py로 자리 맞춤).
// 다른 병 사이는 배경을 스크롤 방향으로 살짝 밀며 겹쳐 바꿈(crossfade)
Object.assign(SCENES[1], { in: D + 't_moss.mp4', out: D + 't_moss_r.mp4' });
// 병을 고른 뒤 촉감 공간으로 빨려 드는 영상(병마다, 첫 장면 = 그 병 화면). 비어 있으면 CSS로: 병이 다가오며 빛이 크림색으로 번짐
// 2026-12-04 Higgsfield seedance 5초: 첫 장면 = 병 화면(아트 반복 영상 첫 프레임 + 병), 끝 장면 = 그 병 촉감 공간의 첫 화면(3D를 그대로 찍은 것)
// jar: 영상 첫 장면 속 병의 가운데 x·y와 높이(1280x720 기준 px). 영상이 병을 몇 px 옮겨 그려서, 바꿔 낄 때 화면 위 병을 그 자리로 옮겨 겹침(잰 방법: img/journey/README.md)
const DIVE = {
  moss: { src: D + 'dive_moss.mp4', jar: [629, 361.5, 362.7] },
  wave: { src: D + 'dive_wave.mp4', jar: [629, 362.5, 362.7] },
  blanket: { src: D + 'dive_blanket.mp4', jar: [628, 362.5, 362.7] },   // 2026-12-04 2차(sol 검토: 직조 결이 끝까지 이어지게 다시 만듦)
  cloud: { src: D + 'dive_cloud.mp4', jar: [629, 362.5, 362.7] },
  pool: { src: D + 'dive_pool.mp4', jar: [628.5, 361.5, 360.8] },
};
// 2026-12-05 t_gate.mp4 첫 장면은 Higgsfield가 3D 홀(시작 이미지)을 왼쪽 위로 11px 옮기고 97.7%로 다시 그림(tools/clip_align.py로 잼: dx -11.2, dy -11.6px, 1280x720).
// 덮을 때 이만큼 맞춰 그려 3D와 겹치게 하고, 재생 첫 1.2초 동안 원래대로 풂. [x, y, 배율] = 텍스처 좌표(위가 +)에서 .5 + 배율·(c-.5) + (x, y)를 읽음
const GATE_FIX = [-11.2 / 1280, 11.6 / 720, 0.9771];
const CREAM = '#f3ead9';   // site.js 흰 막과 같은 색: 여기서 번진 빛이 그대로 촉감 공간의 막이 됨

const VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
// 눌림: 손 자리 둘레를 안쪽에서 끌어와 그려 표면이 부드럽게 눌린 렌즈처럼 보이고, 가장자리에 아주 옅은 호박빛
const FS = `precision highp float;
varying vec2 vUv;
uniform sampler2D tA,tB,tC;
uniform float uMix,uClip,uPress,uAspect,uTime,uOA,uOB;
uniform vec2 uP;
uniform vec3 uCT;
// 2026-12-07 사용자: "처음 들어갔을 때 이미지 화질이 깨져 보임". 전환 영상은 1280x720이라 큰 화면에서 늘어나 흐리고, 어두운 면은 압축 띠가 보였음.
// uSA·uSB·uSC = 영상마다 (한 화소 가로, 세로, 선명하게 할 양). 화면이 영상보다 클 때만 그만큼 윤곽을 살리고(tap), 끝에 화면 화소 크기의 고운 입자를 얹어 띠·뭉개짐을 가림
uniform vec3 uSA,uSB,uSC;
vec3 tap(sampler2D t,vec2 uv,vec3 s){
  vec3 c=texture2D(t,uv).rgb;
  if(s.z<=0.)return c;
  vec3 b=(texture2D(t,uv+vec2(s.x,0.)).rgb+texture2D(t,uv-vec2(s.x,0.)).rgb+texture2D(t,uv+vec2(0.,s.y)).rgb+texture2D(t,uv-vec2(0.,s.y)).rgb)*.25;
  return c+clamp(c-b,-.07,.07)*s.z;
}
vec2 cover(vec2 uv){vec2 c=uv-.5;float s=uAspect/(16./9.);if(s>1.)c.y/=s;else c.x*=s;return c+.5;}
// 2026-12-05 병 사이 배경을 스크롤 방향으로 밀며 바꿈(o = 영상 높이 비율). 밀린 만큼 살짝 당겨 가장자리가 비지 않게
vec2 push(vec2 c,float o){return (c-.5)/(1.+2.2*abs(o))+.5+vec2(0.,o);}
void main(){
  vec2 d=vUv-uP;d.x*=uAspect;
  float r2=dot(d,d);
  float k=uPress*exp(-r2/.02);
  vec2 uv=uP+(vUv-uP)*(1.-.16*k);
  uv+=vec2(sin(uTime*.7+vUv.y*5.),cos(uTime*.6+vUv.x*4.))*.0012*uPress;
  vec2 c=cover(uv);
  vec3 col=mix(tap(tA,push(c,uOA),uSA),tap(tB,push(c,uOB),uSB),uMix);
  col=mix(col,tap(tC,.5+uCT.z*(c-.5)+uCT.xy,uSC),uClip);
  float rim=exp(-pow(sqrt(r2)-.11,2.)/.0012)*uPress;
  col+=vec3(.89,.68,.41)*rim*.05;
  vec2 v=vUv-.5;col*=1.-dot(v,v)*.55;
  vec2 g=gl_FragCoord.xy+floor(uTime*24.)*vec2(37.,17.);
  col+=(fract(sin(dot(g,vec2(12.9898,78.233)))*43758.5453)-.5)*.022;   // 가게 3D의 필름 입자(0.022)와 같은 세기: 3D에서 영상으로 넘어갈 때 질감이 이어짐
  gl_FragColor=vec4(col,1.);
}`;

// 스크롤·쓸기 한 번 = 한 걸음. 트랙패드는 손을 뗀 뒤에도 관성으로 계속 들어오므로, 걸음 뒤에는 잠시 조용해질 때까지 무시
// isBusy: 장면이 바뀌는 중이면 들어온 스크롤은 버리되 '조용해질 때까지' 시계를 계속 미룸(전환이 끝나자마자 관성 스크롤로 한 칸 더 가지 않게)
export function gesture(onStep, enabled = () => true, isBusy = () => false) {
  let acc = 0, quietAt = 0, sy = null;
  const step = (dir) => { acc = 0; quietAt = performance.now() + 700; onStep(dir); };
  addEventListener('wheel', (e) => {
    if (!enabled()) return;
    const now = performance.now();
    if (isBusy() || now < quietAt) { acc = 0; quietAt = Math.max(quietAt, now + 220); return; }
    acc += e.deltaY;
    if (Math.abs(acc) > 60) step(Math.sign(acc));
  }, { passive: true });
  addEventListener('touchstart', (e) => { sy = e.touches[0].clientY; }, { passive: true });
  addEventListener('touchend', (e) => {
    if (sy === null || !enabled()) return;
    const dy = sy - e.changedTouches[0].clientY; sy = null;
    if (Math.abs(dy) > 48 && !isBusy() && performance.now() > quietAt) step(Math.sign(dy));
  }, { passive: true });
}

// onAlign(on, ms): 2026-12-04 홀 → 여정 이음새용. 덮개가 올라오는(on)·걷히는(!on) ms 동안 뒤의 3D 카메라를 전환 영상 첫 장면과 같은 화각으로 맞추거나 풀어 줌(site.js)
export function createJourney({ kinds, onPick, onExit, onCover, onAlign }) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = document.createElement('div');
  root.id = 'journey'; root.setAttribute('aria-label', 'mori 안쪽 공간');
  root.innerHTML = '<canvas></canvas><video class="jsrc" muted playsinline preload="auto"></video><video class="jsrc" muted playsinline preload="auto"></video><video class="jsrc" muted playsinline preload="auto"></video><div class="jvig"></div>'
    + '<div class="jjar"><div class="jfl"></div></div><div class="jfade"></div>'
    + '<div class="jc" aria-live="polite"><small></small><h2></h2><p></p><div class="jacts"></div></div>'
    + '<ol class="jr" aria-label="공간 목록"></ol><p class="jhint"><i></i>아래로 스크롤 · ↓</p>';
  document.querySelector('main').before(root);
  const canvas = root.querySelector('canvas'), [vA, vB, vC] = root.querySelectorAll('video');
  const fade = root.querySelector('.jfade'), vig = root.querySelector('.jvig'), jc = root.querySelector('.jc'), rail = root.querySelector('.jr'), fl = root.querySelector('.jfl');
  fade.style.background = CREAM;

  // 병 그림: 병마다 한 장씩 겹쳐 두고 지금 병만 on. 지나간 병은 위로(up), 아직 안 본 병은 아래에서 대기
  const jars = {};
  SCENES.forEach((s) => { if (!s.jar) return; const im = new Image(); im.alt = ''; im.decoding = 'async'; im.dataset.id = s.id; fl.appendChild(im); jars[s.id] = im; });
  const loadJars = () => SCENES.forEach((s) => { if (s.jar && !jars[s.id].src) jars[s.id].src = s.jar; });

  // 오른쪽 공간 목록
  SCENES.forEach((s, i) => {
    const li = document.createElement('li'), b = document.createElement('button');
    b.type = 'button'; b.textContent = s.k ? kinds[s.k].no : '안쪽';
    b.setAttribute('aria-label', s.k ? `No. ${kinds[s.k].no} ${kinds[s.k].name}` : '신비로운 공간');
    b.onclick = () => go(i);
    li.appendChild(b); rail.appendChild(li);
  });

  // ── 그리기: WebGL이 안 되면 영상 원본을 그대로 겹쳐 보여 줌(nogl) ──
  let gl = null;
  const U = { tA: { value: null }, tB: { value: null }, tC: { value: null }, uMix: { value: 0 }, uClip: { value: 0 }, uPress: { value: 0 }, uAspect: { value: 1 }, uTime: { value: 0 }, uP: { value: new THREE.Vector2(0.5, 0.5) }, uSA: { value: new THREE.Vector3() }, uSB: { value: new THREE.Vector3() }, uSC: { value: new THREE.Vector3() }, uOA: { value: 0 }, uOB: { value: 0 }, uCT: { value: new THREE.Vector3(0, 0, 1) } };
  const tex = new Map();
  try {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: U, depthTest: false })));
    [vA, vB, vC].forEach((v) => { const t = new THREE.VideoTexture(v); t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; tex.set(v, t); });
    gl = { renderer, scene, cam };
  } catch { root.classList.add('nogl'); }
  const size = () => { U.uAspect.value = innerWidth / innerHeight; gl?.renderer.setSize(innerWidth, innerHeight, false); };
  addEventListener('resize', size); size();
  // 2026-12-05 처음 덮개를 올릴 때 화면이 0.13~0.17초 멈추던 것: 여정 화면 층이 처음 화면에 합성되는 순간의 비용이었음
  // (헤드리스 녹화에서 rAF 간격으로 확인. 일찍 보이게 하면 멈춤도 그쪽으로 옮겨 감). 페이지를 불러올 때 1초만 거의 투명하게 보이게(.warm) 두어 미리 치름.
  // 한 번 치르면 다시 숨겨도 남아서, 카운터를 누른 뒤엔 멈추지 않음
  root.classList.add('warm'); setTimeout(() => root.classList.remove('warm'), 1000);

  // 손: 움직이면 살짝, 누르고 있으면 깊게 눌림. 병 기울기(--px, --py)도 같은 손 자리를 따라감
  const P = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, v: 0, down: false };
  const move = (x, y) => { const nx = x / innerWidth, ny = 1 - y / innerHeight; P.v = Math.min(1, P.v + Math.hypot(nx - P.tx, ny - P.ty) * 6); P.tx = nx; P.ty = ny; };
  root.addEventListener('pointermove', (e) => move(e.clientX, e.clientY));
  root.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; P.down = true; move(e.clientX, e.clientY); });
  addEventListener('pointerup', () => { P.down = false; });

  let front = vA, back = vB, raf = 0, last = 0, active = false, busy = false, cur = -1, tok = 0;
  // 2026-12-04 3D 카메라를 전환 영상 화각에 맞춰 둔 상태인지(나갈 때·치울 때 한 번만 풀어 주려고)
  let aligned = false;
  // 2026-12-04 다이브 영상이 도는 중인지: 그동안은 영상을 <video>로 직접 띄우므로 캔버스는 그리지 않음(손 눌림도 없음)
  let diving = false;
  const align = (on, ms) => { aligned = on; onAlign?.(on, ms); };
  // 2026-12-07 영상이 화면에서 몇 배로 늘어나는지에 맞춰 선명하게 할 양을 정함: 1배(1080p 영상을 1080 화면에)면 0, 1.5배(720p 영상)면 약 0.9, 그 이상은 1.4까지
  const sharp = (u, v) => { const w = v.videoWidth, h = v.videoHeight; if (!w) return u.set(0, 0, 0); const k = Math.max(canvas.width / w, canvas.height / h); u.set(1 / w, 1 / h, Math.max(0, Math.min(1.4, (k - 1) * 1.8))); };
  function frame(t) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min((t - last) / 1000 || 0, 0.1); last = t;
    P.x += (P.tx - P.x) * Math.min(1, dt * 7); P.y += (P.ty - P.y) * Math.min(1, dt * 7);
    P.v *= Math.exp(-dt * 2.2);
    const target = reduce || diving ? 0 : Math.max(P.down ? 1 : 0, P.v * 0.55);
    U.uPress.value += (target - U.uPress.value) * Math.min(1, dt * (target > U.uPress.value ? 6 : 2.4));
    U.uP.value.set(P.x, P.y); U.uTime.value = t / 1000;
    root.style.setProperty('--px', ((P.x - 0.5) * 2).toFixed(3)); root.style.setProperty('--py', ((0.5 - P.y) * 2).toFixed(3));
    if (gl) { if (!diving) { U.tA.value = tex.get(front); U.tB.value = tex.get(back); U.tC.value = tex.get(vC); sharp(U.uSA.value, front); sharp(U.uSB.value, back); sharp(U.uSC.value, vC); gl.renderer.render(gl.scene, gl.cam); } }
    else { front.style.opacity = 1; front.style.zIndex = -3; back.style.opacity = U.uMix.value; back.style.zIndex = -2; vC.style.opacity = U.uClip.value; vC.style.zIndex = -1; }
  }

  // ── 영상 다루기 ──
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  function load(v, src, loop) {
    return new Promise((ok) => {
      v.loop = loop;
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
  const ended = (v) => new Promise((r) => { v.onended = () => { v.onended = null; r(); }; });
  function tween(ms, fn, ease = (k) => k * k * (3 - 2 * k)) {
    return new Promise((r) => { const t0 = performance.now(); const tick = (t) => { const k = Math.min(1, (t - t0) / ms); fn(ease(k)); if (k < 1) requestAnimationFrame(tick); else r(); }; requestAnimationFrame(tick); });
  }
  // 반복 영상을 뒤 버퍼에 올려 겹쳐 바꿈. 2026-12-05 dir(+1 아래로, -1 위로)만큼 배경을 화면 높이 4%씩 밀며 바꿈: 앞 장면은 올라가고 새 장면은 아래에서 올라옴(병보다 적게 움직여 깊이감)
  // prepared: go()가 미리 뒤 버퍼에 올려 둔 경우
  async function crossfade(scene, ms = 1100, dir = 0, prepared = false) {
    if (!prepared && (!(await load(back, scene.loop, true)) || !(await firstFrame(back)))) return;
    const d = reduce ? 0 : 0.04 * dir;
    await tween(reduce ? 200 : ms, (k) => { U.uMix.value = k; U.uOA.value = -d * k; U.uOB.value = d * (1 - k); });
    [front, back] = [back, front]; U.uMix.value = 0; U.uOA.value = 0; U.uOB.value = 0; back.pause();
  }
  // 전환 영상: 첫 장면이 지금 화면과 같으므로 바로 덮고, 끝나면 그 끝 장면과 같은 반복 영상 첫 장면으로 바꿔 끼움
  // hold(ms): 2026-12-04 첫 장면에 멈춘 채 덮개가 다 올라올 때까지 기다렸다가 재생(덮개가 올라오는 동안 영상이 먼저 움직이면 3D와 겹치는 순간이 없어 컷이 튐)
  // 2026-12-05 o.notBefore: 이 시각(performance.now) 전에는 덮지 않음(3D 카메라를 먼저 맞추는 동안). o.fix: 첫 장면 보정(GATE_FIX), 재생 o.settle ms 동안 풂.
  // 덮개 없이 바로 덮을 때(hold 0)는 0.2초에 겹침: 반복 영상이 어느 장면에 있든 툭 바뀌지 않게. 끝나고 반복 영상으로 넘어갈 때도 0.15초 섞음(예전엔 한 프레임에 바뀌어 조형이 튐)
  async function clip(src, scene, onShown, hold = 0, o = {}) {
    if (!(await load(vC, src, false)) || !(await firstFrame(vC))) return false;
    if (hold) { vC.pause(); vC.currentTime = 0; }
    if (o.notBefore) { const w = o.notBefore - performance.now(); if (w > 0) await wait(w); }
    if (o.fix) U.uCT.value.set(...o.fix);
    if (hold || reduce) U.uClip.value = 1; else await tween(200, (k) => { U.uClip.value = k; });
    onShown?.();
    if (hold) { await wait(hold); await vC.play().catch(() => {}); }
    // 2026-12-05 o.onPlay: 재생이 시작된 순간(남은 길이에 맞춰 글을 미리 띄우려고)
    o.onPlay?.();
    if (o.fix) { const [x, y, z] = o.fix; tween(o.settle || 1200, (k) => { U.uCT.value.set(x * (1 - k), y * (1 - k), z + (1 - z) * k); }); }
    // o.fixEnd: 거꾸로 영상(t_gate_r)은 끝 장면이 3D 홀이므로 마지막 o.settle ms 동안 보정을 걸어 3D 자리에 맞춤
    if (o.fixEnd) { const [x, y, z] = o.fixEnd, ms = o.settle || 1200; setTimeout(() => tween(ms, (k) => { U.uCT.value.set(x * k, y * k, 1 + (z - 1) * k); }), Math.max(0, ((vC.duration || 0) - vC.currentTime) * 1000 - ms)); }
    const ready = scene ? load(back, scene.loop, true) : null;
    await ended(vC);
    if (scene) {
      await ready; await firstFrame(back); [front, back] = [back, front]; back.pause();
      await tween(reduce ? 0 : 150, (k) => { U.uClip.value = 1 - k; });
      U.uClip.value = 0; U.uCT.value.set(0, 0, 1);
    }
    return true;
  }

  // ── 글·병·목록 ──
  function copy(i) {
    const s = SCENES[i], small = jc.querySelector('small'), h = jc.querySelector('h2'), p = jc.querySelector('p'), acts = jc.querySelector('.jacts');
    if (s.k) {
      const K = kinds[s.k];
      small.textContent = `No. ${K.no}`; h.textContent = K.name; p.textContent = K.sense;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'cta'; b.textContent = '이 병의 촉감으로'; b.onclick = () => pick();
      acts.replaceChildren(b);
    } else {
      small.textContent = 'INSIDE MORI'; h.textContent = '촉감이 잠든 곳'; p.textContent = '병마다 한 번의 기억이 촉감으로 남아 있어요. 아래로 내려가며 하나씩 깨워 보세요.';
      acts.replaceChildren();
    }
    [...rail.children].forEach((li, n) => li.firstChild.classList.toggle('on', n === i));
    // 2026-12-05 가운데 글(first) ↔ 왼쪽 아래 글로 자리가 바뀔 때는 움직임 없이 바꿈(예전엔 transform이 이어져 글이 옆으로 미끄러지며 나타남)
    if (root.classList.contains('first') !== (i === 0)) { jc.style.transition = 'none'; root.classList.toggle('first', i === 0); void jc.offsetWidth; jc.style.transition = ''; }
  }
  // 글을 i번 공간 것으로 바꾸고(안 보이는 동안) 다음 프레임에 나타나게
  let textAt = -1;
  function text(i) { if (textAt === i) return; textAt = i; copy(i); requestAnimationFrame(() => { if (textAt === i) jc.classList.remove('out'); }); }
  const later = (my, fn, ms) => setTimeout(() => { if (my === tok) fn(); }, Math.max(0, ms));
  // 다음·이전 공간 영상을 미리 받아 둠(HTTP 캐시): 스크롤하자마자 바로 바뀌게
  const warmed = new Set();
  function warm(i) { [SCENES[i + 1]?.loop, SCENES[i + 1]?.in, SCENES[i - 1]?.loop, SCENES[i]?.out, DIVE[SCENES[i]?.id]?.src].forEach((u) => { if (u && !warmed.has(u)) { warmed.add(u); fetch(u).catch(() => {}); } }); }
  // i번 공간 기준으로 병 자리를 정함: i보다 앞 병은 위로 올라가 있고, 뒤 병은 아래에서 대기. show가 false면 i번 병도 아직 안 띄움(전환 중)
  function jar(i, show = true) {
    SCENES.forEach((s, n) => { const im = jars[s.id]; if (!im) return; im.classList.toggle('on', show && n === i); im.classList.toggle('up', n < i); });
  }

  // ── 한 걸음 ──
  // 2026-12-05 sol 5차 검토: 예전엔 앞 병 퇴장 → 병 없이 배경만 1.1초 겹침 → 글 → 새 병 등장이 차례로 이어져 3.5초 걸리고 가운데가 1초쯤 비었음.
  // 이제 겹쳐서 약 1.4초: 다음 반복 영상을 먼저 뒤 버퍼에 올린 뒤, 앞 병이 0.4초에 빠지는 동안 배경이 0.9초에 걸쳐 밀리며 바뀌고, 새 병은 0.25초부터 들어오고, 글은 0.75초에
  async function go(i) {
    if (!active || busy || i === cur || i >= SCENES.length) return;
    if (i < 0) return exit();
    busy = true; const from = cur, my = ++tok, dir = Math.sign(i - from);
    const s = SCENES[i];
    root.classList.add('moving'); jc.classList.add('out'); textAt = -1;
    const src = reduce ? null : i === from + 1 ? s.in : i === from - 1 ? SCENES[from].out : null;
    if (src) {
      // 전환 영상(첫 공간 ↔ 이끼): 새 병은 영상이 끝나기 0.7초 전부터, 글은 0.25초 전에
      jar(i, false);
      await clip(src, s, () => { const d = (vC.duration || 3) * 1000; later(my, () => jar(i), d - 700); later(my, () => text(i), d - 250); });
    } else {
      const ok = (await load(back, s.loop, true)) && (await firstFrame(back));
      if (my !== tok) return;
      jar(i, false);
      if (ok) {
        later(my, () => jar(i), reduce ? 0 : 250); later(my, () => text(i), reduce ? 0 : 750);
        await crossfade(s, 900, dir, true);
      }
    }
    if (my !== tok) return;
    cur = i; jar(i); text(i); root.classList.remove('moving');
    busy = false; warm(i);
  }

  async function open(i = 0, { direct = false } = {}) {
    if (active) return;
    active = true; busy = true; cur = -1; const my = ++tok; textAt = -1;
    loadJars();
    document.body.classList.add('journey');
    last = performance.now(); raf = requestAnimationFrame(frame);
    const s = SCENES[i];
    jc.classList.add('out'); jar(i, false);
    if (!direct && i === 0 && s.in && !reduce) {
      // 홀(3D) 위로 전환 영상을 얹고 덮개를 올림. 다 덮인 뒤에는 뒤의 3D를 멈춤
      // 2026-12-05 sol 5차 검토(이음새): 예전엔 덮개 0.8초와 3D 화각 맞춤 0.8초가 동시에 돌고 영상 첫 장면도 11px 어긋나 카운터가 두 겹으로 보였음.
      // 이제 ① 3D 카메라를 먼저 0.3초에 영상 화각으로 맞추고(흔들림 0) ② 영상 첫 장면을 3D 자리에 맞춰(GATE_FIX) ③ 덮개는 0.25초에(.quick) ④ 잠깐 멈춘 뒤 재생, 보정은 1.2초에 걸쳐 풂.
      // 오른쪽 공간 목록은 첫 공간이 자리 잡은 뒤에 나타남(.intro). 영상은 가게에 들어올 때 미리 받아 둠(prime)
      // 2026-12-05 sol 6차: 첫 장면 유지 0.35 → 0.15초(UI가 사라진 뒤 잠깐 멈춘 듯 보였음), 첫 공간 글은 반복 영상으로 넘어가기 0.15초 전부터 0.25초에 걸쳐(조형이 자리 잡은 뒤 글을 기다리는 틈 없앰)
      root.classList.add('intro', 'quick');
      align(true, 300);
      const t0 = performance.now();
      await clip(s.in, s, () => { root.classList.add('on'); setTimeout(() => onCover?.(true), 350); }, 150, {
        notBefore: t0 + 300, fix: GATE_FIX, settle: 1200,
        onPlay: () => later(my, () => text(i), ((vC.duration || 3) - vC.currentTime) * 1000 - 150),
      });
      root.classList.remove('quick');
    } else {
      await load(front, s.loop, true); await firstFrame(front);
      root.classList.add('on'); setTimeout(() => onCover?.(true), 900);
    }
    if (!root.classList.contains('on')) { root.classList.add('on'); onCover?.(true); }
    cur = i; jar(i); text(i); root.classList.remove('intro', 'quick');
    busy = false; warm(i);
  }
  // 2026-12-05 첫 공간으로 가는 전환 영상을 미리 받아 둠(가게에 들어올 때 site.js가 부름): 홀에서 누르자마자 덮이게(예전엔 0.4초쯤 아무 반응 없었음)
  function prime() { if (reduce || vC.dataset.src === SCENES[0].in) return; vC.loop = false; vC.dataset.src = SCENES[0].in; vC.src = SCENES[0].in; vC.load(); warm(0); }

  async function exit() {
    busy = true; tok++;
    jc.classList.add('out'); jar(-1, false);
    align(true, 0); onCover?.(false);
    const back3D = cur === 0 && SCENES[0].out && !reduce;
    if (back3D) await clip(SCENES[0].out, null, null, 0, { fixEnd: GATE_FIX, settle: 1200 });
    // 2026-12-04 거꾸로 영상의 끝 장면(=3D 홀)에서 덮개를 걷으며 3D 화각도 원래대로 풀어 줌
    // 2026-12-05 거꾸로 영상 뒤에는 덮개를 0.25초에 먼저 걷고(3D는 영상 화각 그대로) 그다음 3D 화각을 0.8초에 풂: 걷는 동안 둘이 어긋나 겹쳐 보이지 않게
    if (back3D) { root.classList.add('quick'); root.classList.remove('on'); await wait(300); align(false, 800); await wait(500); }
    else { root.classList.remove('on'); align(false, 800); await wait(800); }
    root.classList.remove('quick');
    stop(); busy = false;
    // 2026-12-05 홀로 돌아온 뒤 다시 들어올 때도 바로 덮이게 입장 영상을 다시 받아 둠(나가는 동안 같은 자리에 거꾸로 영상이 있었음)
    prime();
    onExit?.();
  }

  function stop() {
    active = false; cur = -1; cancelAnimationFrame(raf);
    [vA, vB, vC].forEach((v) => v.pause());
    U.uClip.value = 0; U.uMix.value = 0; U.uOA.value = 0; U.uOB.value = 0; U.uCT.value.set(0, 0, 1);
    document.body.classList.remove('journey');
  }

  // 이 병으로: 그 병 전용 다이브 영상(DIVE)이 있으면 병 화면 → 촉감 공간 첫 화면으로 이어지는 영상을 틀고, 그동안 뒤에서 촉감 공간을 펼침(다 열리면 site.js가 reveal()).
  // 영상이 없으면 병이 다가오며 빛이 크림색으로 번진 뒤 촉감 공간으로
  async function pick() {
    const s = SCENES[cur]; if (!active || busy || !s?.k) return;
    busy = true; tok++;
    const dv = DIVE[s.id], src = dv?.src;
    if (src && !reduce && (await load(vC, src, false)) && (await firstFrame(vC))) {
      // 2026-12-04 첫 장면(= 지금 병 화면)에 멈춘 채 0.3초 겹쳐 바꾼 뒤 재생(sol 3차 검토: 0.45초는 늘어져 보임, 병 옮김도 그 안에 끝냄). 글·목록·글 자리 어둠은 걷히고, 화면 위 병은 영상 속 같은 자리의 병과 겹친 뒤 사라짐
      vC.pause(); vC.currentTime = 0;
      if (dv.jar) {   // 화면 위 병이 옮겨 갈 자리: 영상 속 병 자리를 화면 꽉 채움(cover) 배율로 바꿈. 지금 떠 있는 높이(.jfl)를 기준으로 재고, 떠오름은 멈춤(.vid)
        const [vx, vy, vh] = dv.jar, k = Math.max(innerWidth / 1280, innerHeight / 720), r = fl.getBoundingClientRect();
        root.style.setProperty('--dvx', `${(innerWidth / 2 + (vx - 640) * k - (r.left + r.width / 2)).toFixed(1)}px`);
        root.style.setProperty('--dvy', `${(innerHeight / 2 + (vy - 360) * k - (r.top + r.height / 2)).toFixed(1)}px`);
        root.style.setProperty('--dvs', (vh * k / r.height).toFixed(4));
      }
      root.classList.add('dive', 'vid'); document.documentElement.classList.add('mori-handoff');
      if (aligned) align(false, 0);
      await tween(300, (k) => { U.uClip.value = k; });
      // 2026-12-04 여기서부터 영상을 캔버스 대신 <video>로 직접 띄움(.show). 뒤에서 촉감 공간을 준비하는 무거운 일(모델·셰이더)이 메인 스레드를 1초 넘게 막아도
      // 영상은 브라우저가 따로 그려 멈추지 않음(캔버스로 그리면 그동안 화면이 얼었다가 건너뜀). 셰이더의 가장자리 어둠은 같은 모양의 겹(.jvig)이 이어받아,
      // 영상 뒤쪽 절반 동안 CSS 애니메이션으로 걷힘(끝 장면 = 가장자리 어둠 없는 촉감 공간 첫 화면)
      vig.style.animationDuration = `${((vC.duration || 5) * 1000) | 0}ms`;
      vC.classList.add('show'); vig.classList.add('go'); diving = true;
      root.classList.add('cut');
      const played = vC.play().catch(() => {}).then(() => ended(vC));
      // <video>로 바꿔 띄운 화면이 실제로 한 번 그려진 뒤에 무거운 준비를 시작(그 전에 막히면 캔버스 첫 장면에 멈춘 채로 보임)
      await Promise.race([new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))), wait(120)]);
      onPick?.(s.k, { video: played });
      return;
    }
    root.classList.add('dive');
    await tween(reduce ? 300 : 1300, (k) => { fade.style.opacity = Math.max(0, (k - 0.3) / 0.7); });
    onPick?.(s.k);
  }

  addEventListener('keydown', (e) => {
    if (!active) return;
    const onButton = !!e.target.closest?.('button');
    if (['ArrowDown', 'PageDown', 'ArrowRight'].includes(e.key) || (e.key === ' ' && !onButton)) { e.preventDefault(); go(cur + 1); }
    else if (['ArrowUp', 'PageUp', 'ArrowLeft'].includes(e.key)) { e.preventDefault(); go(cur - 1); }
    else if (e.key === 'Enter' && !onButton) pick();
    else if (e.key === 'Escape') go(-1);
  });
  gesture((dir) => go(cur + dir), () => active, () => busy);

  function destroy() { stop(); if (aligned) align(false, 0); document.documentElement.classList.remove('mori-handoff', 'mori-arrive'); gl?.renderer.dispose(); tex.forEach((t) => t.dispose()); root.remove(); }
  // 2026-12-04 다이브 영상이 끝나고 뒤의 촉감 공간도 다 열리면(site.js) 여정 화면을 걷고 치움. 영상 끝 장면 = 촉감 공간 첫 화면이라 그대로 이어져 보임
  async function reveal() {
    // 2026-12-04 숨겨 뒀던 촉감 화면의 글·버튼은 툭 켜지지 않고 0.3초에 걸쳐 나타남(journey.css .mori-arrive, sol 3차 검토)
    document.documentElement.classList.replace('mori-handoff', 'mori-arrive');
    root.classList.remove('on');
    await wait(850);
    destroy();
  }

  return {
    open,
    prime,
    indexOf: (k) => SCENES.findIndex((s) => s.k === k),
    get active() { return active; },
    destroy,
    reveal,
  };
}
