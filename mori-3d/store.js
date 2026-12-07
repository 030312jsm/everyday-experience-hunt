// mori 가게 3D 장면: 첫 화면의 가게 앞 + 05장의 가게 안 둘러보기
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeVertices, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
// 2026-12-03 가게 앞·창 너머 물건이 '도형'처럼 보이지 않게: 모서리를 살짝 둥글린 상자(빛이 모서리에 가늘게 맺힘)
const RBox = (w, h, d, r = 0.012) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, Math.min(w, h, d) * 0.45));

const $ = (s) => document.querySelector(s);
const X = { lmI: 1.25, lmMats: [] };   // lmI: 구운 간접광 세기. 굽기 배율이 0.066→0.041로 바뀐 만큼(2.0×0.62) 낮춤(2026-11-27 고급 재질로 다시 구움)   // 다른 파일(touch/)과 조율용 손잡이. 아래쪽에서 나머지를 채움
const canvas = $('#gl');
const mobile = matchMedia('(max-width: 760px)').matches;

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.25 : 1.5));   // 2026-12-03 렉 줄이기: 레티나(2배) 화면에서 1.75배로 그리면 후처리까지 화소가 너무 많음
renderer.toneMapping = THREE.AgXToneMapping;             // ACES보다 채도·대비를 덜 과장해 사진에 가까움
renderer.toneMappingExposure = 1.25;   // 2026-12-03 1.05는 너무 어둡고 1.45는 너무 밝다는 의견으로 중간
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;   // 2026-12-03 렉 줄이기: 장면이 거의 멈춰 있어 그림자는 무언가 움직일 때만 다시 그림(frame에서 needsUpdate)
let shadowFrames = 90;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x08070a);
scene.fog = new THREE.Fog(0x08070a, 10, 30);
const camera = new THREE.PerspectiveCamera(40, 1, 0.03, 80);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;

const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(scene, camera);
// 가게 안 구석·카운터 밑·선반 칸의 그늘(SSAO). 가게에서만 켜고, 촉감 풍경(직접 짠 바닥 셰이더)에서는 끔
const ssao = new SSAOPass(scene, camera, 1, 1, 16);
ssao.kernelRadius = 0.6; ssao.minDistance = 0.0003; ssao.maxDistance = 0.06;
// 빛 번짐 판·유리처럼 비치는 것은 그늘 계산에서 뺌(안 빼면 네모난 판이 단단한 물체로 잡혀 빛 둘레에 상자 모양 그늘이 생김)
const noAO = [];
{
  const ov = ssao.overrideVisibility.bind(ssao), rv = ssao.restoreVisibility.bind(ssao);
  ssao.overrideVisibility = () => { ov(); for (const o of noAO) { o.userData.aoV = o.visible; o.visible = false; } };
  ssao.restoreVisibility = () => { for (const o of noAO) o.visible = o.userData.aoV; rv(); };
}
composer.addPass(renderPass); composer.addPass(ssao);                 // SSAO는 앞 패스가 그린 화면 위에 그늘을 곱함
// 얕은 초점(사진처럼 보는 곳 앞뒤가 흐려짐). 가까이 볼 때(병 고르기, 기계 앞)만 켬: 장면 깊이를 한 번 더 그리므로 먼 장면에서는 끔
const bokeh = new BokehPass(scene, camera, { focus: 1, aperture: 0.009, maxblur: 0.0055 });
composer.addPass(bokeh);
let dofOn = true;
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.45, 0.5, 0.9);
composer.addPass(bloom);
composer.addPass(new OutputPass());
// 렌즈: 가장자리가 살짝 어두워지고(비네트), 아주 옅은 필름 알갱이가 흐름
const lens = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uCool: { value: 1 } },
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `uniform sampler2D tDiffuse;uniform float uT,uCool;varying vec2 vUv;
    float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    void main(){vec4 c=texture2D(tDiffuse,vUv);vec2 d=vUv-.5;c.rgb*=1.-.32*smoothstep(.25,.85,dot(d,d)*2.2);
      vec2 o=d*dot(d,d)*.012;float vg=1.-.32*smoothstep(.25,.85,dot(d,d)*2.2);c.r=texture2D(tDiffuse,vUv+o).r*vg;c.b=texture2D(tDiffuse,vUv-o).b*vg;   // 화면 가장자리의 옅은 색 번짐(렌즈)
      float l=dot(c.rgb,vec3(.299,.587,.114));
      c.rgb=mix(c.rgb*mix(vec3(1.),vec3(.94,.99,1.08),uCool),c.rgb*vec3(1.05,1.,.93),smoothstep(.06,.55,l));   // 그늘은 차갑게, 밝은 곳은 따뜻하게
      c.rgb=mix(vec3(l),c.rgb,1.06);
      c.rgb=c.rgb/(1.+max(c.rgb-.8,0.)*.9);   // 밝은 곳은 필름처럼 부드럽게 눌림(하얗게 날아가지 않게)
      c.rgb=c.rgb*.965+vec3(.02,.018,.016);   // 가장 어두운 곳도 완전한 검정이 아니라 살짝 뜬 검정(필름 인화)
      float g=.034*(1.-clamp(abs(l-.42)*1.6,0.,.7));   // 입자는 중간 밝기에서 가장 많이
      c.rgb+=(h(vUv*vec2(1733.,977.)+fract(uT)*91.)-.5)*g;gl_FragColor=c;}`,
});
composer.addPass(lens);
let skyMode = false;
function setAO(on) { ssao.enabled = on; skyMode = !on; lens.uniforms.uCool.value = on ? 1 : 0.25; }   // 그늘(SSAO)은 가게 안에서만. 촉감 풍경은 달빛이 이미 푸르러서 그늘에 파란 기를 더하지 않음

// ---------- 재질 ----------
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}
const grain = (base, line, n) => (g, w, h) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    const y = Math.random() * h;
    g.strokeStyle = line; g.globalAlpha = 0.04 + Math.random() * 0.1; g.lineWidth = 0.5 + Math.random() * 2;
    g.beginPath(); g.moveTo(0, y);
    for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x * 0.01 + i) * 3);
    g.stroke();
  }
  g.globalAlpha = 1;
};
const speckle = (base, n) => (g, w, h) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    const v = Math.random() < 0.5 ? 0 : 255;
    g.fillStyle = `rgba(${v},${v},${v},${Math.random() * 0.05})`;
    const r = Math.random() * 3; g.fillRect(Math.random() * w, Math.random() * h, r, r);
  }
};
const oakTex = canvasTex(512, 512, grain('#a27a55', '#5a3b22', 140), [2, 1]);
const floorTex = canvasTex(1024, 1024, (g, w, h) => {
  grain('#3c2a1e', '#160d07', 260)(g, w, h);
  g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2;
  for (let y = 0; y < h; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
}, [5, 5]);
const stoneTex = canvasTex(512, 512, speckle('#857360', 9000), [3, 3]);
const plasterTex = canvasTex(512, 512, speckle('#7a6250', 7000), [4, 2]);

const M = {
  plaster: new THREE.MeshStandardMaterial({ map: plasterTex, roughness: 0.95, envMapIntensity: 0.15 }),
  facade: new THREE.MeshStandardMaterial({ color: 0x2e2722, roughness: 0.92, envMapIntensity: 0.12 }),
  oak: new THREE.MeshStandardMaterial({ map: oakTex, roughness: 0.66, envMapIntensity: 0.25 }),
  oakDark: new THREE.MeshStandardMaterial({ color: 0x4b3425, roughness: 0.55, envMapIntensity: 0.3 }),
  floor: new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.48, envMapIntensity: 0.35 }),
  stone: new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.6, envMapIntensity: 0.3 }),
  wellWall: new THREE.MeshStandardMaterial({ color: 0xb88f55, metalness: 0.5, roughness: 0.45, side: THREE.BackSide, envMapIntensity: 0.8, emissive: 0x3a2610 }),   // 홈 안쪽 벽은 빛바랜 놋쇠(실사 사진: 벽 전체가 놋쇠 띠)
  brass: new THREE.MeshStandardMaterial({ color: 0xc9a062, metalness: 1, roughness: 0.3, envMapIntensity: 0.9 }),
  // 선반 병 유리: 정면은 거의 투명하고 가장자리로 갈수록 유리 두께가 보임. 고르게 뿌옇던 것을 바꿈(반짝이는 곳만 따로 살림)
  glass: (() => {
    const m = new THREE.MeshPhysicalMaterial({ color: 0x8f8a82, transparent: true, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 0.6, depthWrite: false });
    m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>
      float fr = pow(1. - abs(dot(normal, normalize(vViewPosition))), 2.4);
      gl_FragColor.a = clamp(mix(.03, .42, fr) + .5 * smoothstep(.9, 2.2, dot(outgoingLight, vec3(.333))), 0., 1.);   // 2026-12-03 실사 선반 병처럼 맑게(밝은 뒤판 앞에서 뿌옇던 것을 줄임)`); };
    return m;
  })(),
  street: new THREE.MeshStandardMaterial({ color: 0x141210, roughness: 0.28, metalness: 0.3, envMapIntensity: 0.25 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x0d0b09, roughness: 0.9 }),
  glow: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.72, 0.42).multiplyScalar(2.2) }),
};

// 코드로 만든 도형은 모두 legacy에 모아 둠: Blender 모델(GLB)이 들어오면 userData.keep이 없는 것은 숨김
const legacy = [];
function mesh(geo, mat, x = 0, y = 0, z = 0, cast = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = cast; m.receiveShadow = true;
  scene.add(m);
  legacy.push(m);
  return m;
}
const keep = (m) => { m.userData.keep = true; return m; };

// ---------- 방과 바깥 ----------
const ROOM = { x0: -5, x1: 5, z0: -6, z1: 4, h: 3.3 };
const floor = mesh(new THREE.PlaneGeometry(10, 10), M.floor, 0, 0, -1, false);
floor.rotation.x = -Math.PI / 2;
const ceil = mesh(new THREE.PlaneGeometry(10, 10), M.dark, 0, ROOM.h, -1, false);
ceil.rotation.x = Math.PI / 2;
const wallL = mesh(new THREE.PlaneGeometry(10, ROOM.h), M.plaster, ROOM.x0, ROOM.h / 2, -1, false);
wallL.rotation.y = Math.PI / 2;
const wallR = mesh(new THREE.PlaneGeometry(10, ROOM.h), M.plaster, ROOM.x1, ROOM.h / 2, -1, false);
wallR.rotation.y = -Math.PI / 2;
mesh(new THREE.PlaneGeometry(10, ROOM.h), M.plaster, 0, ROOM.h / 2, ROOM.z0, false);
// 왼쪽 안쪽 구석의 포스터 셋 (에셋 라이브러리 이미지로 만든 것): 하나는 선반 옆 뒷벽, 둘은 왼쪽 벽
[['wave', -4.5, ROOM.z0, 0], ['blanket', ROOM.x0, -5.3, Math.PI / 2], ['cloud', ROOM.x0, -4.4, Math.PI / 2]].forEach(([n, x, z, ry]) => {
  const tex = new THREE.TextureLoader().load(`img/v/poster_${n}.webp`);
  tex.colorSpace = THREE.SRGBColorSpace;
  const g = new THREE.Group();
  g.position.set(x, 1.62, z); g.rotation.y = ry;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.12, 0.03), M.oakDark);
  frame.position.z = 0.015;
  const p = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 1.06), new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.28, roughness: 0.85 }));
  p.position.z = 0.032;
  g.add(frame, p);
  scene.add(g);
});

const street = mesh(new THREE.PlaneGeometry(40, 20), M.street, 0, -0.01, 14, false);
street.rotation.x = -Math.PI / 2;
const curb = mesh(new THREE.BoxGeometry(40, 0.12, 2.2), M.facade, 0, 0.06, 5.1, false);

// 정면: 창과 문 구멍이 난 벽
// 2026-12-03 가게 앞 실사(img/store/front.webp)에 맞춘 자리: 왼쪽 큰 창 · 유리문(위 채광창까지) · 회색 기둥 · 오른쪽 큰 창, 위는 짙은 회색 간판 띠
const W = { x0: -4.0, x1: -1.6, y0: 0.42, y1: 3.15 };   // 창은 3m까지(실사: 창과 간판 띠 사이 짙은 띠가 얇음)
const W2 = { x0: 0.2, x1: 3.35, y0: 0.42, y1: 3.15 };
const D = { x0: -1.52, x1: -0.52, y1: 3.15, leaf: 2.42 };
const fs = new THREE.Shape();
fs.moveTo(-12, 0); fs.lineTo(12, 0); fs.lineTo(12, 7.5); fs.lineTo(-12, 7.5); fs.lineTo(-12, 0);
const hw = new THREE.Path(); hw.moveTo(W.x0, W.y0); hw.lineTo(W.x1, W.y0); hw.lineTo(W.x1, W.y1); hw.lineTo(W.x0, W.y1); hw.lineTo(W.x0, W.y0);
const hd = new THREE.Path(); hd.moveTo(D.x0, 0); hd.lineTo(D.x1, 0); hd.lineTo(D.x1, D.y1); hd.lineTo(D.x0, D.y1); hd.lineTo(D.x0, 0);
fs.holes.push(hw, hd);
mesh(new THREE.ExtrudeGeometry(fs, { depth: 0.3, bevelEnabled: false }), M.facade, 0, 0, ROOM.z1 - 0.15);
// 창틀과 유리
mesh(new THREE.BoxGeometry(W.x1 - W.x0 + 0.08, 0.06, 0.42), M.oakDark, (W.x0 + W.x1) / 2, W.y0 - 0.03, ROOM.z1 + 0.02);
const winGlass = new THREE.MeshStandardMaterial({ color: 0x0b0806, transparent: true, opacity: 0.18, roughness: 0.08, metalness: 0.2, envMapIntensity: 0.25, depthWrite: false });
const glassPane = mesh(new THREE.PlaneGeometry(W.x1 - W.x0, W.y1 - W.y0), winGlass,(W.x0 + W.x1) / 2, (W.y0 + W.y1) / 2, ROOM.z1, false);
glassPane.castShadow = false;
// 문: 왼쪽 경첩을 축으로 안쪽으로 열림
const door = new THREE.Group();
door.position.set(D.x0, 0, ROOM.z1 - 0.02);
scene.add(door);
const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(D.x1 - D.x0 - 0.02, D.y1 - 0.02, 0.05), M.oakDark);
doorLeaf.position.set((D.x1 - D.x0) / 2, D.y1 / 2, 0);
doorLeaf.castShadow = true;
door.add(doorLeaf);
const slit = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 1.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.7, 0.4).multiplyScalar(1.4) }));
slit.position.set(0.3, 1.35, 0.03);
door.add(slit);
const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 12), M.brass);
knob.position.set(D.x1 - D.x0 - 0.14, 1.05, 0.06);
door.add(knob);

// 간판
const fontReady = document.fonts ? document.fonts.load('500 160px "Cormorant Garamond"').catch(() => {}) : Promise.resolve();
const signMat = new THREE.MeshBasicMaterial({ transparent: true });
fontReady.then(() => {
  signMat.map = canvasTex(1024, 360, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#ecebe6';
    g.font = '300 220px "Helvetica Neue", "Segoe UI", Arial, sans-serif';   // 2026-12-03 실사 간판처럼 가는 고딕 소문자
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if ('letterSpacing' in g) g.letterSpacing = '10px';
    g.fillText('mori', w / 2 + 14, h / 2 - 10);
  });
  signMat.color = new THREE.Color(1.25, 1.25, 1.22);
  signMat.needsUpdate = true;
});
const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.4), signMat);
sign.position.set((D.x0 + D.x1) / 2, 2.95, ROOM.z1 + 0.17);
scene.add(sign);
// 창과 문틈에서 보도로 새어 나오는 따뜻한 빛(밤거리에서 가게 안이 실제로 켜져 있는 느낌)
const spillWin = new THREE.PointLight(0xffb072, 1.0, 4.5, 2); spillWin.position.set((W.x0 + W.x1) / 2, 0.45, ROOM.z1 + 1.2);   // 보도 쪽 낮은 곳(창 안을 정면으로 비추지 않게)
const spillDoor = new THREE.PointLight(0xffb072, 0.9, 3, 2); spillDoor.position.set((D.x0 + D.x1) / 2, 1.3, ROOM.z1 + 0.45);
scene.add(spillDoor);   // 2026-12-03 창 앞 불빛은 유리에 점으로 비쳐 빼고(실사에 없음) 문 앞만 둠
const spillWin2 = new THREE.PointLight(0xffb072, 1.0, 4.5, 2); spillWin2.position.set((W2.x0 + W2.x1) / 2, 0.45, ROOM.z1 + 1.2);   // 오른쪽 큰 창(실사에서 가장 밝음)
const streetFill = new THREE.SpotLight(0xffe4c8, 7, 16, 0.5, 0.9, 1.6);   // 2026-12-03 거리 쪽에서 가게 앞을 고르게 비추는 은은한 빛(실사: 간판·기둥·보도·입간판이 고르게 보임)
streetFill.position.set(-0.6, 3.0, 12); streetFill.target.position.set(-0.4, 0.8, ROOM.z1);   // 낮게: 간판보다 창·기둥·계단을 비춤
const signLight = new THREE.SpotLight(0xfff0dc, 48, 4, 0.5, 1, 1.4);   // 간판 띠 위에서 아래로 쏘는 등(실사: 간판 가운데 위가 가장 밝고 양끝·아래로 어두워짐)
signLight.castShadow = true; signLight.shadow.mapSize.set(512, 512); signLight.shadow.bias = -0.0005;   // 간판 띠가 아래 기둥 윗부분을 가림(실사: 띠 밑은 그늘)
signLight.position.set(-0.7, 5.75, ROOM.z1 + 1.05); signLight.target.position.set(-0.7, 3.6, ROOM.z1 + 0.58); scene.add(signLight, signLight.target); scene.add(streetFill, streetFill.target);
const sconce = new THREE.PointLight(0xffd2a0, 3, 4, 2);   // 간판 띠를 위에서 은은하게(실사: 띠 위쪽이 밝음). 문 양옆 황동 벽등은 실사에 없어 뺌(2026-12-03)
sconce.position.set(-0.9, 5.4, ROOM.z1 + 1.3);
scene.add(sconce);
// 멀리 있는 거리 불빛
for (const [x, y, z, s] of [[-9, 3.2, 9, 0.12], [8.5, 3.0, 11, 0.1], [-14, 2.6, 16, 0.14], [12, 2.4, 19, 0.12], [3, 3.4, 22, 0.1]]) {
  keep(mesh(new THREE.SphereGeometry(s, 12, 8), M.glow, x, y, z, false));

}

// ---------- 둥근 카운터 ----------
const C = new THREE.Vector3(0, 0, -1.2);
const TOP = 1.05, R_OUT = 1.9, R_WELL = 1.24, WELL_R = 0.3, WELL_D = 0.085;   // 2026-12-03 홈을 얕게(실사 기계 자리 사진처럼 바닥이 가깝게 보임)
const SEATS = 6;
const seatAng = (i) => Math.PI / 2 + (i * Math.PI * 2) / SEATS; // 0번 자리는 문 쪽(+z)
const polar = (a, r, y) => new THREE.Vector3(C.x + Math.cos(a) * r, y, C.z + Math.sin(a) * r);

const topShape = new THREE.Shape();
topShape.absarc(0, 0, R_OUT, 0, Math.PI * 2, false);
for (let i = 0; i < SEATS; i++) {
  const a = seatAng(i), h = new THREE.Path();
  h.absarc(Math.cos(a) * R_WELL, -Math.sin(a) * R_WELL, WELL_R, 0, Math.PI * 2, true);
  topShape.holes.push(h);
}
const topGeo = new THREE.ExtrudeGeometry(topShape, { depth: 0.07, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 3, curveSegments: 96 });
topGeo.rotateX(-Math.PI / 2);
mesh(topGeo, M.stone, C.x, TOP - 0.07, C.z);
// 몸통 윗면은 홈 바닥보다 낮게 (홈 안이 가려지지 않도록), 그 위는 옆면만
const BODY_TOP = 0.84;
mesh(new THREE.CylinderGeometry(R_OUT - 0.12, R_OUT - 0.2, BODY_TOP - 0.08, 96), M.stone, C.x, (BODY_TOP - 0.08) / 2 + 0.08, C.z);
mesh(new THREE.CylinderGeometry(R_OUT - 0.12, R_OUT - 0.12, TOP - 0.07 - BODY_TOP + 0.01, 96, 1, true), M.stone, C.x, (TOP - 0.07 + BODY_TOP) / 2, C.z);
mesh(new THREE.CylinderGeometry(R_OUT - 0.3, R_OUT - 0.3, 0.08, 64), M.dark, C.x, 0.04, C.z, false);
const ledRing = mesh(new THREE.TorusGeometry(R_OUT - 0.1, 0.012, 8, 160), M.glow, C.x, TOP - 0.09, C.z, false);
ledRing.rotation.x = Math.PI / 2;
const counterLight = new THREE.PointLight(0xffb070, 3, 4, 2);
counterLight.position.set(C.x, 0.25, C.z);
scene.add(counterLight);
mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.1, 64), M.oak, C.x, TOP + 0.05, C.z);

// ---------- 홈 표면 셰이더 ----------
const GLSL = /* glsl */`
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y);}
float fbm(vec2 p){float v=0.,a=.5;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<5;i++){v+=a*vnoise(p);p=m*p;a*=.5;}return v;}
vec2 rot(vec2 p,float a){float c=cos(a),s=sin(a);return vec2(c*p.x-s*p.y,s*p.x+c*p.y);}
float sandMask(vec2 p,float t){vec2 q=rot(p,1.7*length(p)-.5);return smoothstep(.44,.62,fbm(q*1.7+vec2(t*.015,0.))+.32*q.x);}
// 1 파도 2 이불 3 구름 4 이끼 5 달 그늘 물결
float field(vec2 p,int k,float t){
  if(k==1){vec2 q=rot(p,1.7*length(p)-.5);float s=sandMask(p,t);return mix(.22*fbm(q*5.+vec2(t*.12,-t*.07)),.55+.06*vnoise(p*150.)+.1*fbm(p*6.),s);}
  if(k==2){float f=sin(p.x*4.2+2.4*fbm(p*1.4+3.)+.9*sin(p.y*2.6));return .5+.38*f+.05*fbm(p*9.);}
  if(k==3){float c=fbm(p*2.1+vec2(0.,t*.012));return .12+.88*pow(smoothstep(.3,.8,c),.8)+.07*fbm(p*8.+t*.02);}
  if(k==4){float st=floor((p.y+1.)*1.6)/1.6;return .32*st+.42*fbm(p*3.)+.22*vnoise(p*36.);}
  if(k==5){return .5+.34*sin(p.x*3.2+5.*fbm(p*1.15+vec2(t*.035,0.)))*(.55+.45*fbm(p*2.));}
  return 0.;
}
float amp(int k){return k==1?.024:k==2?.05:k==3?.075:k==4?.05:k==5?.018:0.;}
float soft(int k){return k==1?.016:k==2?.035:k==3?.06:k==4?.022:k==5?.012:0.;}
`;

// 홈 속 촉감 면에 쓰는 실제 재질 사진(Fab Quixel Megascans): 이끼(0.5m 한 장)와 물결 모래(2m 한 장)
const surfT = (f, c = true) => { const t = new THREE.TextureLoader().load(new URL(`assets/fab/surf/${f}`, import.meta.url).href); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (c) t.colorSpace = THREE.SRGBColorSpace; return t; };
const SURF = { uMossT: { value: surfT('moss_b.jpg') }, uMossNT: { value: surfT('moss_n.jpg', false) }, uSandT: { value: surfT('sand_b.jpg') }, uHoleT: { value: surfT('hole_atlas.jpg') } };   // uHoleT: 실사 '홈이 찬' 사진에서 홈 안쪽만 잘라 편 다섯 병(2026-12-03)
function surfaceMaterial(kind, fill) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...SURF,
      uTime: { value: 0 }, uKind: { value: kind }, uFill: { value: fill },
      uHand: { value: new THREE.Vector2(9, 9) }, uPress: { value: 0 },
    },
    vertexShader: GLSL + /* glsl */`
      uniform float uTime,uFill,uPress;uniform int uKind;uniform vec2 uHand;
      varying vec2 vP;varying vec3 vW;varying float vH;
      void main(){
        vec2 p=uv*2.-1.;vP=p;
        float h=field(p,uKind,uTime);vH=h;
        vec2 d=p-uHand;float dent=uPress*soft(uKind)*exp(-dot(d,d)/.09);
        vec3 pos=position;pos.z+=uFill*h*amp(uKind)-dent;
        vec4 w=modelMatrix*vec4(pos,1.);vW=w.xyz;
        gl_Position=projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader: GLSL + /* glsl */`
      uniform float uTime,uFill,uPress;uniform int uKind;uniform vec2 uHand;uniform sampler2D uMossT,uMossNT,uSandT,uHoleT;
      varying vec2 vP;varying vec3 vW;varying float vH;
      void main(){
        vec2 p=vP;float r=length(p);if(r>.985)discard;
        float t=uTime,h=vH;
        vec3 N=normalize(cross(dFdx(vW),dFdy(vW)));
        if(N.y<0.)N=-N;
        vec3 V=normalize(cameraPosition-vW);
        vec3 L=normalize(vec3(.25,1.,.45));
        vec3 col;float spec=.2,shin=12.;vec3 emi=vec3(0.);
        if(uKind==1){
          vec2 q=rot(p,1.7*r-.5);float s=sandMask(p,t);
          vec3 water=mix(vec3(.015,.05,.12),vec3(.1,.22,.38),fbm(q*5.+t*.1));
          vec3 sd=texture2D(uSandT,p*.15+.3).rgb*3.4*(.9+.2*fbm(p*9.));             // 물결 모래 사진
          col=mix(water,sd,s);spec=mix(1.6,.5,s);shin=mix(110.,30.,s);
          col+=step(.993,hash(floor(p*230.)))*vec3(1.,.82,.45)*(.6+s);
        }else if(uKind==2){
          col=mix(vec3(.55,.43,.31),vec3(.96,.9,.79),smoothstep(.1,.95,h));
          col*=.93+.07*sin(p.x*320.)*sin(p.y*320.);
          emi=vec3(.32,.2,.1)*(1.-h)*.5;spec=.12;shin=8.;
        }else if(uKind==3){
          col=mix(vec3(.5,.56,.7),vec3(1.,.98,.95),smoothstep(.15,.9,h));
          emi=vec3(.45,.3,.16)*smoothstep(.6,.1,h)*.6;spec=.18;shin=10.;
        }else if(uKind==4){
          vec2 tq=p*.6;vec3 tn=texture2D(uMossNT,tq).xyz*2.-1.;                       // 이끼 사진과 그 요철
          col=texture2D(uMossT,tq).rgb*2.4*(.65+.55*smoothstep(.2,1.,h));N=normalize(N+vec3(tn.x,0.,-tn.y)*.9);
          spec=.3;shin=24.;
        }else if(uKind==5){
          col=mix(vec3(.03,.05,.09),vec3(.66,.72,.84),pow(clamp(h,0.,1.),1.6));spec=1.5;shin=70.;
        }
        vec3 empty=vec3(.86,.76,.62);
        float diff=max(dot(N,L),0.);
        vec3 Hh=normalize(L+V);float s=pow(max(dot(N,Hh),0.),shin)*spec;
        vec3 lit=col*(vec3(.22,.17,.13)+diff*vec3(1.05,.86,.66))+s*vec3(1.,.88,.7)+emi;
        vec3 off=vec3(.95,.86,.72)*(.6+.14*diff)*(.95+.05*fbm(p*14.));                           // 빈 홈 바닥: 볼록하게 빛나던 돔 대신 평평한 크림색 판(실사 사진처럼)
        vec3 photo=texture2D(uHoleT,vec2((p.x*.5+.5+float(uKind-1))/5.,p.y*.5+.5)).rgb;     // 실사 사진 속 그 병의 찬 홈
        vec3 c=mix(off,photo*(.92+.16*diff)+s*.35,uFill);
        c*=mix(mix(.88,.45,uFill),1.,smoothstep(1.,.78,r));                                // 빈 홈은 가장자리를 거의 어둡게 하지 않음(어두운 띠가 볼록한 돔처럼 보였음)
        gl_FragColor=vec4(c,1.);
      }`,
    extensions: { derivatives: true },
  });
}

const wells = [];
for (let i = 0; i < SEATS; i++) {
  const a = seatAng(i);
  const c = polar(a, R_WELL, TOP);
  const wall = mesh(new THREE.CylinderGeometry(WELL_R, WELL_R, TOP - BODY_TOP, 64, 1, true), M.wellWall, c.x, (TOP + BODY_TOP) / 2, c.z, false);
  wall.receiveShadow = true;
  const rim = mesh(new THREE.TorusGeometry(WELL_R + 0.006, 0.009, 10, 128), M.brass, c.x, TOP + 0.002, c.z, false);   // 테두리 입술을 두껍게
  rim.rotation.x = Math.PI / 2;
  const seg = i === 0 ? (mobile ? 140 : 200) : 56;
  const kind = i === 0 ? 0 : [0, 3, 2, 1, 4, 5][i];
  const mat = surfaceMaterial(Math.max(kind, 1), i === 0 ? 0 : 1);
  const surf = new THREE.Mesh(new THREE.PlaneGeometry(WELL_R * 2, WELL_R * 2, seg, seg), mat);
  surf.rotation.x = -Math.PI / 2;
  surf.position.set(c.x, TOP - WELL_D + 0.01, c.z);
  scene.add(surf);
  const glow = { intensity: 0 };
  // 받침(도크)
  const da = a - 0.33, dp = polar(da, R_WELL + 0.14, TOP);
  mesh(new THREE.CylinderGeometry(0.06, 0.064, 0.03, 32), M.brass, dp.x, TOP + 0.015, dp.z);
  const dockGlow = keep(mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.006, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.75, 0.45).multiplyScalar(i === 0 ? 0.25 : 1.8) }), dp.x, TOP + 0.033, dp.z, false));
  wells.push({ a, c, surf, mat, dock: dp, dockGlow, glow });
}
const hitDisc = new THREE.Mesh(new THREE.CircleGeometry(WELL_R, 48), new THREE.MeshBasicMaterial({ visible: false }));
hitDisc.rotation.x = -Math.PI / 2;
hitDisc.position.set(wells[0].c.x, TOP - 0.03, wells[0].c.z);
scene.add(hitDisc);

// 2026-12-03 3D 사실감: 기계 자리 위로 떨어지는 따뜻한 빛 웅덩이(뒤쪽 왼편 위에서, 병 그림자가 앞 오른쪽으로 짧게 떨어짐)
{
  const w = wells[0].c, pool = new THREE.SpotLight(0xffb978, 5, 4.5, 0.36, 0.95, 2);
  pool.position.set(w.x - 0.7, ROOM.h - 0.35, w.z - 0.75); pool.target.position.set(w.x + 0.05, TOP, w.z + 0.05);
  pool.castShadow = true; pool.shadow.mapSize.set(1024, 1024); pool.shadow.bias = -0.0003; pool.shadow.radius = 4;
  scene.add(pool, pool.target);
  // 옆 자리 홈 곁의 작은 초(양철 컵·흰 초·불꽃)와 그 둘레만 데우는 빛
  const cp = polar(seatAng(0) + 0.62, R_WELL + 0.02, TOP);
  keep(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.017, 32, 1, true), M.brass, cp.x, TOP + 0.0085, cp.z));
  keep(mesh(new THREE.CylinderGeometry(0.0185, 0.0185, 0.015, 32), new THREE.MeshStandardMaterial({ color: 0xf4eee4, roughness: 0.6, emissive: 0xffb070, emissiveIntensity: 0.25 }), cp.x, TOP + 0.0075, cp.z));
  const flame = keep(mesh(new THREE.SphereGeometry(0.004, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.75, 0.4).multiplyScalar(3) }), cp.x, TOP + 0.024, cp.z, false));
  flame.scale.set(1, 2.2, 1);
  const candle = new THREE.PointLight(0xff9a50, 0.12, 0.5, 2); candle.position.set(cp.x, TOP + 0.04, cp.z); scene.add(candle);
}
// 의자
for (let i = 0; i < SEATS; i++) {
  const p = polar(seatAng(i), 2.45, 0.34);
  mesh(new THREE.CylinderGeometry(0.19, 0.17, 0.68, 40), M.oak, p.x, 0.34, p.z);
}

// 위에서 내리는 빛
const spot = new THREE.SpotLight(0xffc48a, 20, 9, 0.8, 0.85, 2);
spot.position.set(C.x, ROOM.h - 0.05, C.z + 0.3);
spot.target.position.copy(C);
spot.castShadow = true;
spot.shadow.mapSize.set(1024, 1024);
spot.shadow.bias = -0.0004;
scene.add(spot, spot.target);
const hemi = new THREE.HemisphereLight(0x4a3a2c, 0x120c08, 0.3); scene.add(hemi); X.hemi = hemi;   // 구운 간접광이 들어와서 0.6에서 낮춤
// 천장에서 내려온 작은 등 (창밖에서도 가게 안이 따뜻하게 보이도록)
for (const [x, z] of [[-1.6, 0.2], [-2.6, -2.2], [1.7, -2.6], [2.6, 0.6]]) {
  mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.9, 6), M.dark, x, ROOM.h - 0.45, z, false);
  mesh(new THREE.SphereGeometry(0.07, 20, 12), M.glow, x, ROOM.h - 0.95, z, false);
}
const pend = new THREE.PointLight(0xffb070, 5, 5, 2);
pend.position.set(-2.1, ROOM.h - 1.0, -0.8);
scene.add(pend);

// ── 공기: 등불 속에 떠다니는 먼지와 전등 주변에 번진 빛(습한 밤공기) ──
const dust = (() => {
  const N = 260, p = new Float32Array(N * 3), s = new Float32Array(N);
  for (let i = 0; i < N; i++) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * 2.4; p.set([C.x + Math.cos(a) * r, 1.1 + Math.random() * 1.9, C.z + Math.sin(a) * r], i * 3); s[i] = Math.random(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('seed', new THREE.BufferAttribute(s, 1));
  const u = { uT: { value: 0 }, uPx: { value: 800 }, uTop: { value: new THREE.Vector3(C.x, ROOM.h, C.z + 0.3) } };
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uT,uPx;uniform vec3 uTop;attribute float seed;varying float vA;
      void main(){vec3 q=position;float t=uT*.05+seed*40.;
        q+=vec3(sin(t*1.3+seed*9.),sin(t*.7+seed*5.)*.6,cos(t*1.1+seed*7.))*.18;          // 아주 천천히 떠다님
        vec3 d=q-uTop;float cone=smoothstep(.8,.25,length(d.xz)/max(-d.y,.01));             // 위에서 내리는 등불 원뿔 안에서만 빛을 받음
        vec4 mv=modelViewMatrix*vec4(q,1.);vA=cone*(.35+.65*fract(seed*7.3))*smoothstep(.15,.6,-mv.z);
        gl_PointSize=(.004+.006*fract(seed*3.1))*uPx/-mv.z;gl_Position=projectionMatrix*mv;}`,
    fragmentShader: 'varying float vA;void main(){float r=length(gl_PointCoord-.5);if(r>.5)discard;gl_FragColor=vec4(vec3(1.,.82,.6)*vA*smoothstep(.5,.1,r)*.5,1.);}',
  }));
  m.frustumCulled = false; scene.add(m); return u;
})();
{
  const tex = canvasTex(128, 128, (g) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,200,140,.55)'); gr.addColorStop(0.3, 'rgba(255,180,110,.16)'); gr.addColorStop(1, 'rgba(255,170,90,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); });
  const halo = (x, y, z, s) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); sp.position.set(x, y, z); sp.scale.setScalar(s); scene.add(sp); noAO.push(sp); };
  halo(-9, 3.2, 9, 1.8); halo(8.5, 3.0, 11, 1.6);                                            // 가로등
  // 젖은 보도에 길게 번져 비친 불빛: 문틈과 창 앞 바닥에 눕힌 빛 자국(실제 반사 대신 가볍게)
  const streak = (x, z, w, len, a) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, len).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: a })); m.position.set(x, -0.134, z); scene.add(m); noAO.push(m); };   // 2026-12-03 내린 보도 높이
  streak((D.x0 + D.x1) / 2 - 0.25, ROOM.z1 + 1.15, 0.7, 2.0, 0.22);                           // 문틈 불빛
  streak((W.x0 + W.x1) / 2, ROOM.z1 + 1.1, 2.4, 1.9, 0.12);                                    // 창에서 새는 불빛
  streak((W2.x0 + W2.x1) / 2, ROOM.z1 + 1.1, 3.1, 1.9, 0.14);   // 2026-12-03 마른 보도라 은은하게
  for (const [x, z] of [[-1.6, 0.2], [-2.6, -2.2], [1.7, -2.6], [2.6, 0.6]]) halo(x, 2.35, z, 0.9);   // 천장 등
}

// ---------- 병 선반 ----------
// 2026-12-03 실사 선반(img/store/jar_wave.webp)에 맞춘 칸: 가로가 세로의 1.17배, 화면 속 크기도 실사처럼(칸 폭 35cm), 얇은 판(선반판 1.4cm, 칸막이 2cm)
// 예전 Blender 선반(shelf_1, 40×38cm 칸)은 칸 간격이 고정이라 숨기고 이 격자로 다시 짬(가게 모델을 불러온 뒤)
const SH = { cols: 23, rows: 9, x0: -4, cw: 8 / 23, y0: 0.45, rh: 8 / 23 / 1.165, bt: 0.014, dt: 0.02, z: ROOM.z0 + 0.16, d: 0.3 };
// 2026-12-03 실사 선반(img/store/jar_wave.webp)처럼: 칸마다 윗판 밑에 붙은 작은 등이 아래로 비춰, 칸 안쪽 뒤판·옆판·바닥이 위에서부터 환함
// 칸이 140개라 실제 조명 140개 대신, 칸 안 위치(칸 격자 SH)로 그 등빛을 셰이더에서 계산함(뒤판 위쪽 가운데 둥근 빛, 옆판은 위가 밝고 아래로 어둡게)
const CUB = { value: 0.85 };   // 실사 선반 밝기에 숫자로 맞춘 세기(가운데 값 126, 실사 128)
function cubbyLit(m) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uCubK = CUB;
    sh.vertexShader = `varying vec3 vCW, vCN;
` + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vCW = (modelMatrix * vec4(transformed, 1.)).xyz; vCN = normalize(mat3(modelMatrix) * objectNormal);`);
    sh.fragmentShader = `uniform float uCubK; varying vec3 vCW, vCN;
` + sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { float cx = (vCW.x - (${SH.x0.toFixed(3)})) / ${SH.cw.toFixed(3)}, cy = (vCW.y - ${SH.y0.toFixed(3)} + .004) / ${SH.rh.toFixed(3)};   // 칸 바닥 윗면이 정확히 칸 경계라 살짝 올려 어느 칸인지 흔들리지 않게
        float face = step(.5, vCN.z) * step(${(ROOM.z0 + 0.29).toFixed(3)}, vCW.z) * step(vCW.y, ${(SH.y0 + SH.rows * SH.rh + 0.02).toFixed(3)});   // 칸막이·선반판의 앞면: 칸 안 등빛이 닿지 않아 실사처럼 어두운 가는 테두리
        reflectedLight.directDiffuse *= 1. - .5 * face; reflectedLight.indirectDiffuse *= 1. - .5 * face; reflectedLight.indirectSpecular *= 1. - .5 * face;
        if (cy > 0. && cy < ${SH.rows}. && cx > 0. && cx < ${SH.cols}.) {
          vec3 p = vec3((fract(cx) - .5) * ${SH.cw.toFixed(3)}, fract(cy) * ${SH.rh.toFixed(3)}, vCW.z - (${(ROOM.z0 + 0.01).toFixed(3)}));
          vec3 d = vec3(clamp(p.x, -${(SH.cw * 0.25).toFixed(3)}, ${(SH.cw * 0.25).toFixed(3)}), ${(SH.rh - SH.bt - 0.012).toFixed(3)}, .12) - p; float r = length(d);   // 등은 윗판 밑에 가로로 붙은 띠(30cm): 뒤판에 둥근 점 대신 위가 밝은 가로 띠로 번짐
          float ndl = max(dot(normalize(vCN), d / r), 0.), cone = smoothstep(-.3, .5, d.y / r);
          reflectedLight.indirectDiffuse *= .7;
          reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1., .46, .16) * uCubK * (.35 + .5 * p.y / ${SH.rh.toFixed(3)}) * step(p.z, .3);   // 칸 안에서 튄 빛: 옆판·바닥도 고르게 환함(실사)
          reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1., .44, .14) * uCubK * ndl * cone / (r + .03) * .5;
          float under = step(vCN.y, -.5) * step(${(SH.rh - SH.bt - 0.02).toFixed(3)}, p.y);   // 칸 천장(윗판 밑면): 바닥에서 튄 빛을 받아 따뜻하게 환함, 등 바로 둘레가 가장 밝음
          reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1., .46, .16) * uCubK * under * (1.1 + 2. * exp(-pow(max(abs(p.x) - ${(SH.cw * 0.25).toFixed(3)}, 0.), 2.) * 400. - pow(p.z - .12, 2.) * 300.));
        } }`);
  };
  m.customProgramCacheKey = () => 'mori-cubby';
  return m;
}
const backMat = cubbyLit(new THREE.MeshStandardMaterial({ color: new THREE.Color(0.85, 0.5, 0.26), roughness: 0.9, envMapIntensity: 0 }));   // 뒤판: 크림빛 칠한 판
keep(mesh(new THREE.PlaneGeometry(SH.cols * SH.cw, SH.rows * SH.rh), backMat, 0, SH.y0 + (SH.rows * SH.rh) / 2, ROOM.z0 + 0.01, false));
for (let r = 0; r <= SH.rows; r++) mesh(new THREE.BoxGeometry(SH.cols * SH.cw + 0.03, 0.026, SH.d), M.oak, 0, SH.y0 + r * SH.rh, SH.z, false);
for (let c = 0; c <= SH.cols; c++) mesh(new THREE.BoxGeometry(0.026, SH.rows * SH.rh, SH.d), M.oak, SH.x0 + c * SH.cw, SH.y0 + (SH.rows * SH.rh) / 2, SH.z, false);
mesh(new THREE.BoxGeometry(SH.cols * SH.cw + 0.03, SH.y0, SH.d + 0.04), M.oakDark, 0, SH.y0 / 2, SH.z, false);

// 병 모양: 둥근 바닥 모서리, 곧은 몸통, 좁아지는 어깨와 짧은 입술 (단면을 돌려 만든 LatheGeometry)
const JR = 0.075, JH = 0.2, R_IN = 0.066;
const jarPts = [new THREE.Vector2(0.0001, 0.002)];
for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + (i / 8) * (Math.PI / 2); jarPts.push(new THREE.Vector2(JR - 0.014 + Math.cos(a) * 0.014, 0.014 + Math.sin(a) * 0.014)); }
for (let i = 1; i <= 8; i++) { const t = i / 8; jarPts.push(new THREE.Vector2(JR * (1 - 0.13 * t * t), JH * (0.8 + 0.12 * t))); }
jarPts.push(new THREE.Vector2(JR * 0.9, JH * 0.935), new THREE.Vector2(JR * 0.9, JH), new THREE.Vector2(JR * 0.85, JH));
const jarGeo = new THREE.LatheGeometry(jarPts, 40);
const corkTex = canvasTex(128, 128, speckle('#9b7a55', 2600));
const corkMat = new THREE.MeshStandardMaterial({ map: corkTex, bumpMap: corkTex, bumpScale: 0.002, roughness: 0.95 });
const corkGeo = new THREE.CylinderGeometry(0.066, 0.061, 0.042, 32);
const twineMat = new THREE.MeshStandardMaterial({ color: 0xb08a5c, roughness: 1 });
const twineGeo = new THREE.TorusGeometry(JR * 0.9 + 0.0015, 0.0016, 6, 48);
// 크라프트지 꼬리표: 위 두 모서리를 자른 모양
const TW = 0.044, TH = 0.064;
const tagGeo = (() => {
  const s = new THREE.Shape(), c = 0.01;
  s.moveTo(-TW / 2, 0); s.lineTo(TW / 2, 0); s.lineTo(TW / 2, TH - c); s.lineTo(TW / 2 - c, TH); s.lineTo(-TW / 2 + c, TH); s.lineTo(-TW / 2, TH - c); s.closePath();
  const g = new THREE.ShapeGeometry(s);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + TW / 2) / TW, p.getY(i) / TH);
  g.translate(0, -TH, 0);
  return g;
})();
function tagTex(no, lines) {
  const c = document.createElement('canvas'); c.width = 220; c.height = 320;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const draw = () => {
    const g = c.getContext('2d');
    speckle('#a9825a', 1800)(g, 220, 320);
    g.fillStyle = '#1a120c'; g.beginPath(); g.arc(110, 40, 11, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#2a1d12';
    if (no) {
      g.font = '500 30px "Cormorant Garamond", serif'; g.fillText('No. ' + no, 26, 112);
      g.font = '600 25px "Noto Serif KR", serif'; lines.forEach((l, i) => g.fillText(l, 26, 162 + i * 36));
      g.fillRect(26, 162 + lines.length * 36 - 8, 168, 1.5);
    } else {
      // 선반 병: 손글씨 같은 짧은 줄 몇 개
      g.strokeStyle = 'rgba(42,29,18,.75)'; g.lineWidth = 3;
      for (let i = 0; i < 3; i++) { g.beginPath(); let x = 30; g.moveTo(x, 120 + i * 44); while (x < 150 + Math.random() * 40) { x += 10; g.lineTo(x, 120 + i * 44 + Math.sin(x * 0.4) * 4); } g.stroke(); }
    }
    t.needsUpdate = true;
  };
  draw();
  if (no && document.fonts) Promise.all([document.fonts.load('600 25px "Noto Serif KR"'), document.fonts.load('500 30px "Cormorant Garamond"')]).then(draw, () => {});
  return t;
}
// 두 점을 잇는 가는 끈
function strand(a, b, mat) {
  const d = b.clone().sub(a), m = new THREE.Mesh(new THREE.CylinderGeometry(0.0007, 0.0007, d.length(), 4), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return m;
}

const nJar = SH.cols * SH.rows;
// 내용물 색: 2026-12-03 실사 선반(img/store/jar_wave.webp)처럼 짙고 진한 색 위주(남색, 짙은 초록, 자주, 숯, 쪽빛, 녹, 청록, 흑갈색), 밝은 것은 황토·모래 둘만
const CONTENT = [0x2a3f86, 0x2f6a3e, 0x7a2a30, 0x4a2e58, 0x2a2622, 0x3a68b0, 0x8f3a22, 0x24676a, 0x5a3a22, 0xa8742e, 0x2e4a20, 0xb89a62];
const fillGeo = new THREE.CylinderGeometry(R_IN, R_IN, 0.12, 24);
const fillTex = canvasTex(128, 128, (g, w, h) => {                  // 알갱이 결
  g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) { const v = Math.random() * 255 | 0; g.fillStyle = `rgba(${v},${v},${v},.22)`; g.fillRect(Math.random() * w, Math.random() * h, 1.6, 1.6); }
}, [3, 1]);
const fillMat = new THREE.MeshStandardMaterial({ map: fillTex, bumpMap: fillTex, bumpScale: 0.004, roughness: 0.9, envMapIntensity: 0.1 });
const glassI = new THREE.InstancedMesh(jarGeo, M.glass, nJar);
const fillI = new THREE.InstancedMesh(fillGeo, fillMat, nJar);
const fill2I = new THREE.InstancedMesh(fillGeo, fillMat, nJar);     // 두 겹으로 담긴 병의 윗겹
const corkI = new THREE.InstancedMesh(corkGeo, corkMat, nJar);
const twineI = new THREE.InstancedMesh(twineGeo, twineMat, nJar);
const tagI = new THREE.InstancedMesh(tagGeo, new THREE.MeshStandardMaterial({ map: tagTex(), roughness: 0.95, side: THREE.DoubleSide }), nJar);
// 병 밑 그늘: 위 띠 조명 아래에서 병이 선반에 붙어 보이게
const shadI = new THREE.InstancedMesh(new THREE.CircleGeometry(0.115, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
  map: canvasTex(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 8, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,.85)'); gr.addColorStop(0.55, 'rgba(0,0,0,.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }),
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), nJar);
noAO.push(shadI);
const cellPos = [];
const tmp = new THREE.Object3D(), col = new THREE.Color(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
for (let c = 0, i = 0; c < SH.cols; c++) for (let r = 0; r < SH.rows; r++, i++) {
  const x0 = SH.x0 + c * SH.cw + SH.cw / 2, y = SH.y0 + r * SH.rh;   // Blender 선반의 칸 바닥 윗면이 y0 + r·rh
  const rnd = (n) => ((Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1 + 1) % 1;
  cellPos.push(new THREE.Vector3(x0, y, SH.z));
  if (rnd(6) < 0.09) { [glassI, fillI, fill2I, corkI, twineI, tagI, shadI].forEach((m) => m.setMatrixAt(i, ZERO)); continue; }   // 열 칸에 한 칸쯤은 비워 둠
  // 사람이 놓은 것처럼: 병 크기 셋, 칸 안에서 조금씩 어긋난 자리, 꼬리표가 향한 쪽도 제각각
  const S = [0.78, 0.82, 0.82, 0.86][rnd(5) * 4 | 0], Y = 0.92, x = x0 + (rnd(7) - 0.5) * 0.04, z = SH.z + (rnd(8) - 0.5) * 0.03;   // 2026-12-03 실사 선반 병: 칸 폭의 1/3, 키가 조금 낮고 땅딸막함(높이:폭 1.4), 칸 가운데쯤
  const at = (px, py, pz, sx = S, sy = S, m) => { tmp.position.set(px, py, pz); tmp.scale.set(sx, sy, sx); tmp.updateMatrix(); m.setMatrixAt(i, tmp.matrix); };
  tmp.rotation.set(0, 0, 0);
  const SY = S * Y;
  at(x, y, z, S, SY, glassI); at(x, y + 0.212 * SY, z, S * 1.04, S * 0.75, corkI); at(x, y + 0.002, z, S, S, shadI);   // 코르크는 실사처럼 넓고 납작하게
  const f = 0.42 + rnd(1) * 0.3, f2 = rnd(9) < 0.25 ? 0.1 + rnd(10) * 0.15 : 0;               // 아랫겹 높이(실사: 몸통의 1/3~1/2), 윗겹(넷에 하나쯤)
  at(x, y + (0.006 + 0.06 * f) * SY, z, S, f * SY, fillI);
  if (f2) at(x, y + (0.006 + 0.12 * f + 0.06 * f2) * SY, z, S, f2 * SY, fill2I); else fill2I.setMatrixAt(i, ZERO);
  const ci = (c * 7 + r * 3 + (c * r) % 5) % CONTENT.length, shade = 0.82 + rnd(11) * 0.3;
  fillI.setColorAt(i, col.set(CONTENT[ci]).multiplyScalar(shade));
  fill2I.setColorAt(i, col.set(CONTENT[(ci + 3 + (rnd(12) * 4 | 0)) % CONTENT.length]).multiplyScalar(shade));
  tmp.rotation.set(Math.PI / 2, 0, 0); at(x, y + 0.186 * SY, z, S, S, twineI);
  const a = 0.2 + rnd(3) * 0.45;                                                               // 꼬리표: 실사처럼 대개 앞쪽 오른편 목에 매달림
  tmp.rotation.set(0, a, (rnd(4) - 0.5) * 0.3); at(x + Math.sin(a) * (JR + 0.006) * S, y + 0.17 * SY, z + Math.cos(a) * (JR + 0.006) * S, S, S, tagI);
}
scene.add(glassI, fillI, fill2I, corkI, twineI, tagI, shadI);
for (const x of [-2, 2]) {
  const l = new THREE.PointLight(0xffb070, 3, 3.6, 2);
  l.position.set(x, 1.9, ROOM.z0 + 1.1);
  scene.add(l);
}

// ---------- 촉감 병 다섯 개: 병마다 내용물을 따로 만듦 ----------
export const KINDS = [
  null,
  { id: 1, no: '07', tag: ['어느 7월의 밤,', '파도가 다녀간 자리'], name: '어느 7월의 밤, 파도가 다녀간 자리', sense: '따뜻한 모래알 사이로 천천히 스며드는 서늘한 물결', fill: [0xc9a25c, 0x1f3b63] },
  { id: 2, no: '09', tag: ['네가 잠든 쪽의', '이불'], name: '네가 잠든 쪽의 이불', sense: '남아 있는 온기와 손바닥을 천천히 덮는 부드러운 무게', fill: [0xefe4d0, 0xe6d7bd] },
  { id: 3, no: '13', tag: ['아직 아무도', '밟지 않은 구름'], name: '아직 아무도 밟지 않은 구름', sense: '손을 깊이 받아주다가 아주 느리게 밀어 올리는 폭신함', fill: [0xf6f4f2, 0xdfe6f2] },
  { id: 4, no: '03', tag: ['비가 그친 뒤의', '이끼 계단'], name: '비가 그친 뒤의 이끼 계단', sense: '서늘하고 촉촉한 표면, 누르면 부드럽게 되돌아오는 탄성', fill: [0x4f6a2e, 0x7d8f45] },
  { id: 5, no: '14', tag: ['달의 그늘에', '고인 물결'], name: '달의 그늘에 고인 물결', sense: '차가운 비단 같은 표면 아래에서 낮게 번지는 파동', fill: [0x9aa8bd, 0x1d2737] },
];
// 고르는 병은 빛이 굴절되는 유리 (선반 병보다 무거운 재질이라 다섯 개에만 씀)
// 2026-12-03 가까이 보는 다섯 병 유리: 두께가 보이게 굴절을 키우고(가장자리가 짙게 휨), 두꺼운 곳은 아주 옅은 청록 기, 가게의 실제 빛이 비치는 반사(아래 envJar)
const glassPick = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.015, transmission: 1, thickness: 0.022, ior: 1.5, attenuationColor: new THREE.Color(0.86, 0.95, 0.9), attenuationDistance: 0.22, specularIntensity: 0.6, envMapIntensity: 0.7, clearcoat: 0, clearcoatRoughness: 0.04 });   // 반사 띠가 병 속을 덮어 희게 보여서 약하게
// 내용물 재질: 스스로 조금 밝아지는 빛(emissive)을 같은 색으로 둠
function cm(color, o = {}) { return new THREE.MeshStandardMaterial({ color, roughness: 0.9, emissive: new THREE.Color(color).multiplyScalar(0.12), ...o }); }
// 위에서 본 표면: 링으로 나눈 원판을 h(x, z)만큼 들어 올림
function surface(r, y, h, mat) {
  const g = new THREE.RingGeometry(0.0004, r, 48, 18), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = -p.getY(i); p.setXYZ(i, x, h(x, z), z); }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.position.y = y; return m;
}
// 옆면 기둥: top(x, z)를 주면 윗가장자리가 그 높이만큼 오르내림 (모래 언덕, 물 경계)
function column(r, y, hgt, mat, top) {
  const g = new THREE.CylinderGeometry(r, r, hgt, 48, 6, true);
  if (top) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = (p.getY(i) + hgt / 2) / hgt; p.setY(i, p.getY(i) + k * top(p.getX(i), p.getZ(i))); }
    g.computeVertexNormals();
  }
  const m = new THREE.Mesh(g, mat); m.position.y = y + hgt / 2; return m;
}
// 병 안쪽 가장자리를 따라 도는 가는 고리 (물거품, 수면 띠)
function rim(r, y, tube, mat) { const m = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 6, 64), mat); m.rotation.x = Math.PI / 2; m.position.y = y; return m; }
// 울퉁불퉁한 덩어리 (구름, 돌): 정이십면체를 사인 합으로 부풀림
// 정이십면체는 면마다 꼭짓점이 따로라, 겹친 꼭짓점을 합쳐야 매끈하게 보임
const ball = (d) => { const g = new THREE.IcosahedronGeometry(1, d); g.deleteAttribute('normal'); return mergeVertices(g); };
function lump(r, sq, seed, mat, amp = 0.14, wall = 0) {
  const g = ball(3), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = 1 + amp * Math.sin(v.x * 5 + seed) * Math.sin(v.y * 6 + seed * 1.7) * Math.sin(v.z * 4 + seed * 0.6) + amp * 0.5 * Math.sin(v.x * 11 + v.z * 9 + seed);
    let x = v.x * k * r, z = v.z * k * r;
    // wall을 주면 유리벽에 눌린 것처럼 바깥쪽을 평평하게 자름
    const d = Math.hypot(x, z); if (wall && d > wall) { x *= wall / d; z *= wall / d; }
    p.setXYZ(i, x, v.y * k * r * sq, z);
  }
  g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}
// 천: 한 방향으로 흐르는 주름을 겹쳐 구겨진 이불처럼, 유리벽에 닿은 쪽은 눌려 평평함
function cloth(r, sq, seed, mat) {
  const g = ball(4), p = g.attributes.position, v = new THREE.Vector3(), wall = R_IN - 0.002;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = 1 + 0.07 * Math.sin(v.y * 6 + v.x * 4 + seed) + 0.04 * Math.sin(v.x * 10 - v.z * 7 + seed * 2) + 0.015 * Math.sin(v.z * 18 + v.y * 9 + seed * 3);
    let x = v.x * k * r, z = v.z * k * r;
    const d = Math.hypot(x, z); if (d > wall) { x *= wall / d; z *= wall / d; }
    p.setXYZ(i, x, v.y * k * r * sq, z);
  }
  g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}
const sandTex = canvasTex(256, 256, speckle('#c9a568', 9000));
const knitTex = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#efe4d0'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(120,96,66,.28)'; g.lineWidth = 2; for (let x = 0; x < w; x += 6) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } }, [3, 2]);
const mossTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#3f5a22'; g.fillRect(0, 0, w, h); for (let i = 0; i < 5000; i++) { g.fillStyle = `hsla(${80 + Math.random() * 30},${40 + Math.random() * 30}%,${18 + Math.random() * 30}%,.8)`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); } });
const waveTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#18304f'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(232,196,120,.85)';
  for (let i = 0; i < 26; i++) { g.lineWidth = 0.6 + Math.random() * 2.2; g.beginPath(); for (let a = 0; a < 5.5; a += 0.1) { const rr = 8 + a * 18 + i * 1.6; g.lineTo(128 + Math.cos(a + i * 0.22) * rr, 128 + Math.sin(a + i * 0.22) * rr * 0.8); } g.stroke(); }
});
// 물기둥 옆면: 아래는 깊고 어둡게, 수면 가까이는 밝게 (v = 0 아래, 1 위)
const depthTex = (deep, mid, top, lines) => canvasTex(64, 256, (g, w, h) => {
  const gr = g.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, deep); gr.addColorStop(0.7, mid); gr.addColorStop(1, top);
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.strokeStyle = lines; g.lineWidth = 1;
  for (let i = 0; i < 9; i++) { const y = 6 + i * i * 2.4; g.globalAlpha = 0.5 - i * 0.05; g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= w; x += 4) g.lineTo(x, y + Math.sin(x * 0.2 + i) * 1.5); g.stroke(); }
  g.globalAlpha = 1;
});
const waveSideTex = depthTex('#0f1f38', '#22456f', '#5d86ae', 'rgba(236,206,140,.7)');
const moonSideTex = depthTex('#0b111c', '#1c2840', '#8796ad', 'rgba(220,228,240,.6)');
// 달 그늘 수면: 한쪽에서 번져 나가는 은빛 물결 자국
const moonTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#16202f'; g.fillRect(0, 0, w, h);
  for (let i = 1; i < 14; i++) { g.strokeStyle = `rgba(214,224,240,${0.55 - i * 0.035})`; g.lineWidth = 1.4; g.beginPath(); g.ellipse(150, 110, i * 12, i * 10, 0.3, 0, Math.PI * 2); g.stroke(); }
});
const soilTex = canvasTex(128, 128, speckle('#2e2016', 3000));
const BUILD = [
  null,
  // 1 파도: 모래 언덕 위로 금빛 물결이 도는 바닷물, 유리벽을 따라 흰 거품
  (mats) => {
    const sand = cm(0xd2ae72, { map: sandTex, bumpMap: sandTex, bumpScale: 0.002, roughness: 1 });
    const side = cm(0x2a4a78, { map: waveSideTex, roughness: 0.15, metalness: 0.1 });
    const water = cm(0x2a4a78, { map: waveTex, roughness: 0.1, metalness: 0.15 });
    const foam = cm(0xf3ede2, { roughness: 1, emissive: new THREE.Color(0xf3ede2).multiplyScalar(0.2) });
    mats.push(sand, side, water, foam);
    const dune = (x, z) => 0.011 * Math.sin(x * 38 + 0.6) + 0.006 * Math.sin(z * 52 + 1.1) + 0.0015 * Math.sin(Math.hypot(x, z) * 520);
    const sea = (x, z) => 0.0016 * Math.sin(x * 140 + z * 60) + 0.001 * Math.sin(z * 210);
    return [column(R_IN, 0.004, 0.06, sand, dune), surface(R_IN, 0.064, dune, sand),
      column(R_IN - 0.0006, 0.004, 0.118, side, sea), surface(R_IN - 0.0006, 0.122, sea, water), rim(R_IN - 0.0025, 0.123, 0.0022, foam)];
  },
  // 2 이불: 구겨 넣은 천 세 덩이
  (mats) => {
    const fab = cm(0xefe4d0, { map: knitTex, bumpMap: knitTex, bumpScale: 0.0015, roughness: 1 });
    mats.push(fab);
    return [[0, 0.036, 0, 0.066, 0.52, 0.4], [0.004, 0.083, -0.004, 0.062, 0.48, 2.1], [-0.005, 0.124, 0.004, 0.052, 0.55, 4.2]]
      .map(([x, y, z, r, sq, sd]) => { const m = cloth(r, sq, sd, fab); m.position.set(x, y, z); m.rotation.y = sd; return m; });
  },
  // 3 구름: 부푼 덩어리 열 개
  (mats) => {
    const puff = cm(0xf4f2ee, { roughness: 1, emissive: new THREE.Color(0xd8e0ee).multiplyScalar(0.16) });
    mats.push(puff);
    const P = [[0, 0.04, 0, 0.036], [0.028, 0.032, 0.02, 0.028], [-0.03, 0.035, -0.014, 0.03], [0.012, 0.035, -0.03, 0.027], [-0.012, 0.03, 0.03, 0.026], [0.014, 0.085, 0.006, 0.033], [-0.022, 0.08, 0.016, 0.028], [0.028, 0.078, -0.018, 0.025], [-0.008, 0.12, -0.01, 0.028], [0.02, 0.122, 0.014, 0.022]];
    return P.map(([x, y, z, r], i) => { const m = lump(r, 0.85, i * 1.9, puff, 0.1); m.position.set(x, y, z); return m; });
  },
  // 4 이끼: 흙 위로 이끼 언덕, 그 위에 이끼 낀 돌과 맨돌
  (mats) => {
    const soil = cm(0x2e2016, { map: soilTex, roughness: 1 }), moss = cm(0x4f6a2e, { map: mossTex, bumpMap: mossTex, bumpScale: 0.003, roughness: 1 }), rock = cm(0x6d665c, { map: stoneTex, roughness: 0.8 });
    mats.push(soil, moss, rock);
    const bed = (x, z) => 0.004 * Math.sin(x * 60) * Math.sin(z * 50);
    const mound = lump(0.064, 0.34, 0.7, moss, 0.18, R_IN - 0.001); mound.position.y = 0.042;
    const S = [[0.016, 0.07, 0.008, 0.026, moss], [-0.022, 0.064, -0.014, 0.022, moss], [-0.016, 0.06, 0.026, 0.016, rock], [0.03, 0.058, -0.026, 0.014, rock], [0.004, 0.09, -0.006, 0.014, rock]];
    return [column(R_IN, 0.004, 0.03, soil, bed), surface(R_IN, 0.034, bed, soil), mound, ...S.map(([x, y, z, r, m], i) => { const o = lump(r, 0.62, i * 2.3 + 1, m, 0.16); o.position.set(x, y, z); return o; })];
  },
  // 5 달 그늘 물결: 아래로 갈수록 어두운 물, 은빛 자국이 번지는 수면과 수면 띠
  (mats) => {
    const side = cm(0x1d2737, { map: moonSideTex, roughness: 0.12, metalness: 0.3, emissive: new THREE.Color(0x9aa8bd).multiplyScalar(0.06) });
    const top = cm(0x1d2737, { map: moonTex, roughness: 0.06, metalness: 0.4, emissive: new THREE.Color(0x9aa8bd).multiplyScalar(0.1) });
    const edge = cm(0xc9d3e2, { roughness: 0.3, metalness: 0.5, emissive: new THREE.Color(0xc9d3e2).multiplyScalar(0.18) });
    mats.push(side, top, edge);
    const ripple = (x, z) => 0.0014 * Math.sin(Math.hypot(x - 0.012, z + 0.01) * 420);
    return [column(R_IN, 0.004, 0.118, side, ripple), surface(R_IN, 0.122, ripple, top), rim(R_IN - 0.0015, 0.1225, 0.0012, edge)];
  },
];
// 고를 다섯 병은 선반 눈높이 칸에 두고, 볼 때는 한 병씩 선반 앞 둥근 받침에 올려 크게 보여 줌(OTTO Vase U처럼 물건 하나가 주인공, 2026-11-27).
// 받침 위에는 부드러운 빛 하나만(딱딱한 빛줄기 원뿔은 뺌)
const PICK_ROW = 3;
const DISP = new THREE.Vector3(0.2, 0, -4.3), PL_H = 0.96;
const SPOT = new THREE.Vector3(DISP.x, PL_H, DISP.z);
const pedStone = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.006, 0.016, 0.026), roughness: 0.82, metalness: 0, envMapIntensity: 0.12 });   // 2026-12-03 실사 받침: 짙은 남색 무광 원기둥(옆면 2,9,12), 윗면 모서리만 불빛을 받아 가늘게 밝음
pedStone.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  reflectedLight.directDiffuse *= .35; reflectedLight.directSpecular *= .25;`); };   // 옆면에 진 호박빛을 실사처럼 거의 없앰
{
  keep(mesh(new THREE.CylinderGeometry(0.15, 0.16, PL_H, 64), pedStone, DISP.x, PL_H / 2, DISP.z));
  const sp = new THREE.SpotLight(0xfff3e4, 7, 3.2, 0.26, 1, 2);
  sp.position.set(DISP.x - 0.25, ROOM.h - 0.4, DISP.z + 0.9); sp.target.position.copy(SPOT);
  scene.add(sp, sp.target);
}
const jars = [null];
for (let k = 1; k <= 5; k++) {
  const K = KINDS[k];
  const g = new THREE.Group();
  const gl = new THREE.Mesh(jarGeo, glassPick);
  const mats = [];
  const inner = new THREE.Group(); inner.add(...BUILD[k](mats));
  const ck = new THREE.Mesh(corkGeo, corkMat); ck.position.y = 0.212;
  const tw = [0.184, 0.189].map((y) => { const m = new THREE.Mesh(twineGeo, twineMat); m.position.y = y; m.rotation.x = Math.PI / 2; return m; });
  // 목에 감은 끈에서 내려온 꼬리표
  const tagMat = new THREE.MeshStandardMaterial({ map: tagTex(K.no, K.tag), roughness: 0.95, side: THREE.DoubleSide });
  const tag = new THREE.Mesh(tagGeo, tagMat);
  tag.position.set(0.024, 0.152, JR + 0.008); tag.rotation.set(0, 0.18, -0.08);
  const str = strand(new THREE.Vector3(0.03, 0.186, JR * 0.9), new THREE.Vector3(0.024, 0.152, JR + 0.008), twineMat);
  g.add(gl, inner, ck, ...tw, tag, str);
  g.traverse((o) => { o.userData.kind = k; o.castShadow = o !== gl; });
  const cell = (9 + k - 1) * SH.rows + PICK_ROW;   // 23칸 가운데 다섯 칸
  hideCell(cell);
  const home = cellPos[cell].clone().setZ(SH.z);
  g.position.copy(home);
  scene.add(g);
  // 빛 대신 내용물이 스스로 밝아짐 (조명 수를 줄여 가볍게)
  const light = { set intensity(v) { mats.forEach((m) => { m.emissiveIntensity = 1 + v * 2.2; }); } };
  jars.push({ g, home, light, lift: 0, cork: ck, inner, glass: gl, mats });
}
function hideCell(i) {
  [glassI, fillI, fill2I, corkI, twineI, tagI, shadI].forEach((m) => { m.setMatrixAt(i, ZERO); m.instanceMatrix.needsUpdate = true; });
}
let kind = 1;

// ---------- Astra가 Blender로 만든 모델(model/ASTRA_BRIEF.md)로 가게·병·내용물을 바꿔 끼움 ----------
// 빛, 간판 글씨, 포스터, 선반 뒤 불빛, 홈 표면, 꼬리표는 위의 코드 것을 그대로 씀. 구름 내용물은 코드 덩이가 더 나아서 유지
{
  const load = (f) => new GLTFLoader().loadAsync(new URL(`assets/models/${f}`, import.meta.url).href).then((g) => { g.scene.updateMatrixWorld(true); return g.scene; });
  const [shop, jarM, cont] = await Promise.all(['shop_lm.glb', 'jar.glb', 'contents.glb'].map(load));   // shop_lm.glb = shop.glb + 빛 굽기용 두 번째 UV(model/bake)
  const glowUp = (m) => { if (m.emissive && m.emissive.getHex()) m.emissiveIntensity = Math.max(m.emissiveIntensity, 2.2); };   // 블룸이 잡히도록 전구·문틈을 밝게
  legacy.forEach((m) => { if (!m.userData.keep) m.visible = false; });
  door.children.forEach((m) => { m.visible = false; });
  // 실내 반사 조명(RoomEnvironment)을 그대로 받으면 밤거리 정면까지 낮처럼 고르게 밝아짐: 바깥은 거의 끄고 실내도 낮춰 등불이 만든 빛과 그늘이 보이게
  const OUT = ['facade', 'window_frame', 'door', 'sign_plate', 'street', 'curb', 'alley'];
  shop.traverse((o) => {
    if (!o.isMesh) return; o.castShadow = !o.material.transparent && !o.material.emissive?.getHex(); o.receiveShadow = true; glowUp(o.material);
    let p = o, out = false; while (p && p !== shop) { if (OUT.includes(p.name)) out = true; p = p.parent; }
    o.material.envMapIntensity = out ? 0.06 : 0.2;   // 구운 간접광이 들어와서 0.35에서 낮춤
    let wet = false; for (let q = o; q && q !== shop; q = q.parent) if (q.name === 'street' || q.name === 'curb') wet = true;
    if (wet) o.material.roughness = Math.max(o.material.roughness, 0.75);              // 2026-12-03 실사 가게 앞처럼 마른 보도(예전: 비 온 뒤 젖어 번들거림)
  });
  // 건물 겉면에 실제 재질 사진(Fab Quixel Megascans)을 실제 크기로 입힘. 재질 이름으로 고르고, 좌표는 면이 향한 쪽에 맞춰 실제 위치(m)에서 다시 계산
  // 겉벽·건너편 건물 = 오래된 벽돌(사진 한 장 1m), 실내 벽 = 회벽(2m), 길 = 아스팔트(2m), 연석·창대·기둥 받침 = 콘크리트 보도(2m)
  // 2026-11-27 고급스럽게: 겉벽은 짙은 석재 판, 실내 벽은 짙은 석회 미장, 나무는 월넛 무늬목, 마루는 헤링본, 카운터 윗면은 트래버틴, 의자 방석은 가죽(Poly Haven CC0 사진)
  const SKIN = { 'Umbrian earth render': ['dplaster', 1.5, 0.2, 0.85], 'Lime and chalk': ['walnut', 1.2, 0.2, 0.4], 'Wet aggregate': ['asphalt', 2, 0.8, 0.55], 'Blue limestone': ['pave', 2, 0.85, 0.8], 'Smoked oak': ['walnut', 1, 0.2, 0.45] };
  const skinned = new Set(), vv = new THREE.Vector3(), nn = new THREE.Vector3(), nm = new THREE.Matrix3();
  // 마루: 문·천장과 같은 재질(Smoked oak)을 함께 쓰고 있어, 바닥만 재질을 복제해 나무 마루 사진(2m)을 입힘
  shop.getObjectByName('room_floor')?.traverse((o) => { if (o.isMesh && o.material.name === 'Smoked oak') { o.material = o.material.clone(); o.material.name = 'Floor boards'; } });
  SKIN['Floor boards'] = ['herring', 3.4, 0.32, 0.28];
  // 문짝도 같은 이유로 재질을 복제해 나무 판재 사진을 입힘(짙게, 판이 더 좁아 보이게 1.4m 타일)
  shop.getObjectByName('door')?.traverse((o) => { if (o.isMesh && o.material.name === 'Smoked oak') { o.material = o.material.clone(); o.material.name = 'Door boards'; } });
  SKIN['Door boards'] = ['walnut', 1, 0.26, 0.4];
  // 카운터 윗면은 윤나는 트래버틴, 카운터 살·선반·벽 아랫단은 월넛 무늬목
  // 2026-12-01 가게 앞~병 고르기가 실제 사진(밝은 원목 카운터, 스탠드 불빛)으로 바뀌어, 검은 대리석 대신 꿀색 원목(월넛 무늬목 사진을 밝게)으로 맞춤
  SKIN['Basalt and shell terrazzo'] = ['oak', 1.1, 0.5, 0.5];   // 2026-12-03 실사 기계 자리 사진과 같은 밝은 오크(흠집·물자국): Higgsfield로 만든 오크 사진을 이음매 없게 다듬어 씀(assets/fab/surf/oak_*)
  SKIN['Quarter sawn oak'] = ['walnut', 1, 0.42, 0.42];
  // 의자 방석은 같은 나무 재질을 쓰고 있어 복제해 가죽을 입힘
  // 의자 다리도 검은 쇠 대신 황동으로
  let leather, stoolBrass;
  for (let i = 0; i < 6; i++) shop.getObjectByName('stool_' + i)?.traverse((o) => {
    if (!o.isMesh) return;
    if (o.material.name === 'Quarter sawn oak') o.material = leather ??= Object.assign(o.material.clone(), { name: 'Stool leather' });
    else if (o.material.name === 'Blackened steel') o.material = stoolBrass ??= Object.assign(o.material.clone(), { name: 'Aged brass' });
  });
  // 갓 달린 헛간 등 대신 가는 황동 줄에 매단 유백 유리 구(호텔 바처럼)
  for (let i = 0; i < 4; i++) {
    const p = shop.getObjectByName('pendant_' + i); if (!p) continue;
    const b = new THREE.Box3().setFromObject(p), c = b.getCenter(new THREE.Vector3()); p.visible = false;
    const y = b.min.y + 0.05;
    keep(mesh(new THREE.SphereGeometry(0.1, 32, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.8, 0.58).multiplyScalar(1.5) }), c.x, y, c.z, false));
    keep(mesh(new THREE.CylinderGeometry(0.003, 0.003, ROOM.h - y - 0.1, 6), M.brass, c.x, (ROOM.h + y + 0.1) / 2, c.z, false));
    keep(mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.04, 24), M.brass, c.x, y + 0.11, c.z, false));
  }
  SKIN['Stool leather'] = ['leather', 0.4, 0.75, 0.5];
  // 병 선반의 칸막이는 벽 아랫단보다 짙게(밝은 칸막이가 촘촘하면 수납장처럼 보임)
  { let base; shop.getObjectByName('shelf_2')?.traverse((o) => { if (o.isMesh && o.material.name === 'Smoked oak') o.material = base ??= Object.assign(o.material.clone(), { name: 'Shelf base' }); }); }
  SKIN['Shelf base'] = ['oak', 1, 0.1, 0.42];   // 서랍장: 회갈색 결이 보이는 짙은 나무(붉은 월넛 대신)
  shop.getObjectByName('shelf_3')?.traverse((o) => { if (o.isMesh) o.material = Object.assign(o.material.clone(), { name: 'Drawer pull', metalness: 0.85, roughness: 0.35 }); });   // 2026-12-03 서랍 손잡이는 실사처럼 짙은 금속   // 2026-12-03 선반 아래 서랍장은 실사처럼 짙은 숯빛
  {
    const sh1 = shop.getObjectByName('shelf_1'), dark = cubbyLit(Object.assign(sh1.material.clone(), { name: 'Shelf walnut' }));
    sh1.removeFromParent();   // 칸 간격이 고정된 Blender 선반 대신 SH 격자로 다시 짬(구운 빛 UV가 없어 구운 빛은 안 씀: 칸 안 빛은 cubbyLit이 맡음)
    const W = SH.cols * SH.cw, H = SH.rows * SH.rh, zc = ROOM.z0 + 0.01 + 0.16, D = 0.32;
    const box = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(x, y, z), dark); m.receiveShadow = true; shop.add(m); };
    for (let r = 0; r <= SH.rows; r++) box(W + SH.dt, SH.bt, D, SH.x0 + W / 2, SH.y0 + r * SH.rh - SH.bt / 2, zc);                    // 선반판: 윗면이 칸 바닥(y0 + r·rh)
    for (let c = 0; c <= SH.cols; c++) box(SH.dt, H - SH.bt, D, SH.x0 + c * SH.cw, SH.y0 + (H - SH.bt) / 2, zc);                      // 칸막이
  }
  SKIN['Shelf walnut'] = ['oak', 1.1, 0.62, 0.55];   // 2026-12-03 실사처럼 밝은 오크 칸막이(불빛을 받아 환하게)
  // 2026-12-03 홀 실사(img/store/hall.webp)에 맞춤: 벽·천장은 거친 크림색 회벽, 아래 벽도 회벽(위에 얇은 나무 띠, 아래 걸레받이), 천장 가장자리에 나무 띠,
  // 마루는 바랜 회갈색 넓은 판, 카운터 살은 밝은 오크, 의자는 밝은 오크 네모 의자
  {
    const cloneIn = (obj, from, name) => { let m; shop.getObjectByName(obj)?.traverse((o) => { if (o.isMesh && o.material.name === from) o.material = m ??= Object.assign(o.material.clone(), { name }); }); };
    cloneIn('room_walls', 'Smoked oak', 'Wainscot plaster'); cloneIn('room_ceiling', 'Smoked oak', 'Ceiling plaster');
    shop.getObjectByName('room_walls')?.traverse((o) => { if (o.isMesh && (o.material.name === 'Quarter sawn oak' || o.material.name === 'Wainscot plaster')) o.visible = false; });   // 벽 아랫단 나무 살과 판(실사는 회벽이 바닥까지, 얇은 띠와 걸레받이만)
    Object.assign(SKIN, { 'Lime and chalk': ['plaster', 2, 1, 0.92], 'Wainscot plaster': ['plaster', 2, 1, 0.92], 'Ceiling plaster': ['plaster', 2.5, 1, 0.95], 'Floor boards': ['floor', 2.4, 1, 0.55], 'Quarter sawn oak': ['oak', 1, 0.12, 0.5], 'Trim oak': ['oak', 1, 0.55, 0.55], 'Lower plaster': ['plaster', 2, 1, 0.92] });
    const trim = new THREE.MeshStandardMaterial({ name: 'Trim oak' });
    const bx = (w, h, d, x, y, z, ry = 0, rz = 0, rx = 0) => { const g = RBox(w, h, d, 0.008); if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry); const m = new THREE.Mesh(g.translate(x, y, z), trim); m.castShadow = m.receiveShadow = true; shop.add(m); return m; };
    const CH = 3.14;   // 천장 밑면
    // 아래 벽 회벽: 빼낸 나무 판 뒤 벽은 구운 빛이 그늘로 구워져 있어, 구운 빛 없이 받는 회벽 판을 한 겹 댐
    const low = new THREE.MeshStandardMaterial({ name: 'Lower plaster' });
    const lp = (w, d, x, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.93, d).translate(x, 0.465, z), low); m.receiveShadow = true; shop.add(m); };
    lp(0.01, 10, -(ROOM.x1 - 0.006), -1); lp(0.01, 10, ROOM.x1 - 0.006, -1);
    const sideW = ROOM.x1 + SH.x0 - SH.dt / 2;   // 뒤 벽은 선반이 덮지 않은 양쪽 끝만(선반 칸 뒤판 앞으로 튀어나오지 않게)
    for (const sx of [-1, 1]) lp(sideW, 0.01, sx * (ROOM.x1 - sideW / 2), ROOM.z0 + 0.006);
    for (const sx of [-1, 1]) {                                                                        // 왼쪽·오른쪽 벽
      const x = sx * (ROOM.x1 - 0.012);
      bx(0.024, 0.05, 10, x, 0.93, -1);  bx(0.016, 0.1, 10, sx * (ROOM.x1 - 0.008), 0.05, -1);  bx(0.06, 0.12, 10, sx * (ROOM.x1 - 0.03), CH - 0.06, -1);   // 띠, 걸레받이, 천장 띠
    }
    for (const sx of [-1, 1]) { const x = sx * (ROOM.x1 - sideW / 2); bx(sideW, 0.05, 0.024, x, 0.93, ROOM.z0 + 0.012); bx(sideW, 0.1, 0.016, x, 0.05, ROOM.z0 + 0.008); bx(sideW, 0.12, 0.06, x, CH - 0.06, ROOM.z0 + 0.03); }   // 뒤 벽(선반 양옆)
    bx(10, 0.12, 0.06, 0, CH - 0.06, ROOM.z1 - 0.19);                                                  // 앞 벽 천장 띠
    // 의자: 가죽·황동 둥근 의자를 숨기고, 같은 자리에 밝은 오크 네모 의자(앉는 판 42×32cm, 높이 68cm, 다리는 살짝 벌어지고 가로대 둘)
    for (let i = 0; i < 6; i++) {
      const st = shop.getObjectByName('stool_' + i); if (!st) continue;
      const b = new THREE.Box3().setFromObject(st), c = b.getCenter(new THREE.Vector3()); st.visible = false;
      const ry = Math.atan2(c.x, c.z + 1.2) + (i % 2 ? 0.25 : -0.2), cs = Math.cos(ry), sn = Math.sin(ry);
      const P = (lx, lz) => [c.x + lx * cs + lz * sn, c.z - lx * sn + lz * cs];
      const at = (w, h, d, lx, y, lz, rz = 0, rx = 0) => { const [x, z] = P(lx, lz); bx(w, h, d, x, y, z, ry, rz, rx); };
      at(0.42, 0.045, 0.32, 0, 0.6575, 0);                                                              // 앉는 판
      for (const ax of [-1, 1]) for (const az of [-1, 1]) at(0.044, 0.64, 0.044, ax * 0.17, 0.32, az * 0.12, -ax * 0.05, az * 0.05);   // 다리(아래로 벌어짐)
      for (const az of [-1, 1]) at(0.38, 0.04, 0.026, 0, 0.2, az * 0.125);                              // 앞뒤 가로대
      for (const ax of [-1, 1]) at(0.026, 0.04, 0.28, ax * 0.178, 0.36, 0);                             // 옆 가로대
    }
  }
  // 2026-12-03 홀 실사(hall.webp) 디테일: 왼쪽 벽 앞쪽 문틀(두꺼운 오크 문틀, 안은 어두운 통로), 선반 왼쪽 끝의 작은 탁자와 유리 등잔(불빛),
  // 벽등마다 벽에 번지는 따뜻한 빛, 선반 병 내용물은 홀에서 봐도 색이 보이게(초록·파랑·붉은 흙·황토)
  {
    const oakT = new THREE.MeshStandardMaterial({ name: 'Trim oak' }), dark = new THREE.MeshStandardMaterial({ color: 0x0e0b09, roughness: 0.9, envMapIntensity: 0.02 });
    const bx2 = (x0, x1, y0, y1, z0, z1, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), m); o.castShadow = o.receiveShadow = true; shop.add(o); return o; };
    const X0 = ROOM.x0 + 0.02, dz0 = -0.95, dz1 = -0.05, dh = 2.3;   // 홀 카메라 화면 왼쪽 끝에 걸리는 자리(실사처럼)
    shop.getObjectByName('wall_details')?.traverse((o) => { if (o.isMesh && o.material.name === 'Smoked oak') o.visible = false; });   // 왼쪽 벽 옷걸이(실사에 없고 문틀과 겹침)
    bx2(X0 - 0.02, X0 + 0.005, 0, dh, dz0, dz1, dark);                                                       // 문 안 어두운 통로
    for (const [z0, z1] of [[dz0 - 0.12, dz0], [dz1, dz1 + 0.12]]) bx2(X0, X0 + 0.06, 0, dh + 0.12, z0, z1, oakT);   // 문틀 기둥
    bx2(X0, X0 + 0.06, dh, dh + 0.12, dz0 - 0.12, dz1 + 0.12, oakT);                                          // 문틀 위
    // 선반 왼쪽 끝 작은 탁자와 유리 등잔
    const tx = SH.x0 - 0.5, tz = ROOM.z0 + 0.4;
    bx2(tx - 0.32, tx + 0.32, 0.7, 0.74, tz - 0.22, tz + 0.22, oakT);
    for (const ax of [-1, 1]) for (const az of [-1, 1]) bx2(tx + ax * 0.28 - 0.02, tx + ax * 0.28 + 0.02, 0, 0.7, tz + az * 0.18 - 0.02, tz + az * 0.18 + 0.02, oakT);
    const glassL = new THREE.Mesh(new THREE.SphereGeometry(0.07, 20, 14), new THREE.MeshStandardMaterial({ color: 0xffe2b0, emissive: new THREE.Color(1, 0.6, 0.25), emissiveIntensity: 2.6, transparent: true, opacity: 0.9, roughness: 0.1 }));
    glassL.scale.y = 1.3; glassL.position.set(tx - 0.05, 0.84, tz); shop.add(glassL); noAO.push(glassL);
    bx2(tx - 0.11, tx + 0.01, 0.74, 0.77, tz - 0.06, tz + 0.06, M.brass);
    const oil = new THREE.PointLight(0xff9a48, 2.6, 2.4, 2); oil.position.set(tx - 0.05, 0.95, tz + 0.1); shop.add(oil);
    bx2(tx + 0.08, tx + 0.26, 0.74, 0.78, tz - 0.08, tz + 0.08, dark);                                       // 탁자 위 짙은 상자
    // 벽등 불빛
    // 벽등 둘레에 번지는 빛: 조명 대신 벽에 붙인 둥근 빛 판(렉 줄이기)
    { const gt = canvasTex(128, 128, (g) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,190,120,.55)'); gr.addColorStop(0.45, 'rgba(255,170,100,.18)'); gr.addColorStop(1, 'rgba(255,160,90,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); });
      const gm = new THREE.MeshBasicMaterial({ map: gt, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
      for (const [x, z] of [[-4.6, -2.55], [4.6, -3.75], [4.6, 1.8]]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), gm); q.position.set(x < 0 ? ROOM.x0 + 0.03 : ROOM.x1 - 0.03, 2.1, z); q.rotation.y = x < 0 ? Math.PI / 2 : -Math.PI / 2; shop.add(q); noAO.push(q); } }
  }
  let innerPanel;
  // 정면 벽의 안쪽 면도 바깥 석재가 그대로 보여서, 창·문 구멍을 낸 월넛 판을 안쪽에 한 겹 댐(좌표를 x로 뒤집어 만들고 y축으로 돌려 안쪽을 보게)
  {
    const s = new THREE.Shape(), hole = (x0, x1, y0, y1) => { const h = new THREE.Path(); h.moveTo(-x0, y0); h.lineTo(-x0, y1); h.lineTo(-x1, y1); h.lineTo(-x1, y0); h.lineTo(-x0, y0); return h; };
    s.moveTo(-ROOM.x1, 0); s.lineTo(-ROOM.x0, 0); s.lineTo(-ROOM.x0, ROOM.h); s.lineTo(-ROOM.x1, ROOM.h); s.lineTo(-ROOM.x1, 0);
    s.holes.push(hole(W.x0, W.x1, W.y0, W.y1), hole(W2.x0, W2.x1, W2.y0, W2.y1), hole(D.x0, D.x1, 0, D.y1));
    const g = new THREE.ShapeGeometry(s), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 1.2, uv.getY(i) / 1.2);
    let wall; shop.getObjectByName('room_walls')?.traverse((o) => { if (o.isMesh && o.material.name === 'Lime and chalk') wall = o.material; });
    if (wall) { innerPanel = keep(mesh(g, wall, 0, 0, ROOM.z1 - 0.155, false)); innerPanel.rotation.y = Math.PI; }
  }
  // ── 2026-12-03 가게 앞을 실사(img/store/front.webp)처럼 다시 짬: 석재 벽·녹색 창틀·나무 문·화분 대신
  //    짙은 회색 간판 띠(가는 글씨 mori) · 왼쪽 큰 창 · 유리문(위 채광창) · 회색 기둥 · 오른쪽 큰 창 · 창 안 얇은 흰 커튼 · 짙은 단 · 보도의 흰 입간판 ──
  {
    for (const n of ['facade', 'window_frame', 'window_glass', 'sign_plate']) { const o = shop.getObjectByName(n); if (o) o.visible = false; }
    const grey = new THREE.MeshStandardMaterial({ name: 'Grey render', envMapIntensity: 0.06 }), plinth = new THREE.MeshStandardMaterial({ name: 'Plinth stone', envMapIntensity: 0.06 });   // 바깥이라 실내 반사 조명은 거의 끔
    const alu = new THREE.MeshStandardMaterial({ color: 0x121314, roughness: 0.45, metalness: 0.5, envMapIntensity: 0.08 });
    const glazing = new THREE.MeshStandardMaterial({ color: 0x0b0a09, transparent: true, opacity: 0.32,   // 실사처럼 유리가 짙게 비쳐 안이 한 톤 가라앉음
      roughness: 0.2, metalness: 0.2, envMapIntensity: 0.35, depthWrite: false });
    const add = (g, m, cast = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; shop.add(o); return o; };
    const box = (x0, x1, y0, y1, z0, z1, m) => add(RBox(x1 - x0, y1 - y0, z1 - z0, 0.01).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), m);
    const Z0 = ROOM.z1 - 0.15, Z1 = ROOM.z1 + 0.28;   // 겉벽 두께(예전 Blender 겉벽과 같은 자리)
    const wall = new THREE.Shape(); wall.moveTo(-4.5, 0); wall.lineTo(12, 0); wall.lineTo(12, 7.5); wall.lineTo(-4.5, 7.5); wall.lineTo(-4.5, 0);   // 왼쪽 끝은 -4.5에서 비스듬한 모서리로(아래 CORNER)
    const hole = (x0, x1, y0, y1) => { const h = new THREE.Path(); h.moveTo(x0, y0); h.lineTo(x0, y1); h.lineTo(x1, y1); h.lineTo(x1, y0); h.lineTo(x0, y0); return h; };
    wall.holes.push(hole(W.x0, W.x1, W.y0, W.y1), hole(W2.x0, W2.x1, W2.y0, W2.y1), hole(D.x0, D.x1, 0, D.y1));
    add(new THREE.ExtrudeGeometry(wall, { depth: Z1 - Z0, bevelEnabled: false }).translate(0, 0, Z0), grey);
    // 간판 띠(실사: 창 위로 한참 올라간 자리, 매끈하게 칠한 회색 판, 아래에 짙은 띠 한 줄)
    const FY = 3.45, FZ = Z1 + 0.3;                                                                  // 간판 띠 밑면·앞면
    const paint = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.36, 0.36, 0.33), roughness: 0.78, envMapIntensity: 0.06 }), pil = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.3, 0.29, 0.275), roughness: 0.7, envMapIntensity: 0.06 });
    box(-4.5, 4.05, FY, 5.2, Z1, FZ, paint);                                                        // 간판 띠
    box(-4.5, 4.05, FY - 0.025, FY, Z1 + 0.02, FZ - 0.01, alu);                                     // 띠 밑 모서리 그늘
    box(-4.5, 4.0, W.y1, FY - 0.025, Z1, Z1 + 0.03, new THREE.MeshStandardMaterial({ color: 0x4a4844, roughness: 0.8, envMapIntensity: 0.06 }));   // 창 머리와 띠 사이 짙은 띠
    for (const [x0, x1] of [[D.x1, W2.x0], [W2.x1, 4.0]]) {                             // 회색 기둥(세로 홈 둘)
      box(x0, x1, 0.16, FY, Z1, Z1 + 0.1, pil);   // 매끈하게 칠한 회색
      for (const f of [0.34, 0.66]) box(x0 + (x1 - x0) * f - 0.006, x0 + (x1 - x0) * f + 0.006, 0.2, FY - 0.05, Z1 + 0.1, Z1 + 0.104, alu);
    }
    // 2026-12-03 실사처럼 가게 앞에 두 단 계단: 보도·차도를 0.26m 내리고(SW), 짙은 단(0.16) → 아랫단(0.01) → 보도(-0.14)
    const SW = -0.14;
    for (const n of ['curb', 'street']) { const o = shop.getObjectByName(n); if (o) o.position.y -= 0.26; }
    box(-4.5, 4.15, SW, 0.16, Z1, Z1 + 0.42, plinth);                                               // 윗단(문턱 높이)
    for (const o of [W, W2]) box(o.x0 - 0.05, o.x1 + 0.05, 0.16, o.y0, Z1 - 0.02, Z1 + 0.06, plinth);   // 창 아래 짙은 턱(실사: 창이 0.42m부터)
    // 창·문 틀(짙은 알루미늄)과 유리
    const frame = (o, y0) => { const t = 0.045, z = Z1 - 0.06; box(o.x0, o.x1, o.y1 - t, o.y1, z - 0.04, z + 0.04, alu); box(o.x0, o.x1, y0, y0 + t, z - 0.04, z + 0.04, alu); box(o.x0, o.x0 + t, y0, o.y1, z - 0.04, z + 0.04, alu); box(o.x1 - t, o.x1, y0, o.y1, z - 0.04, z + 0.04, alu); };
    for (const o of [W, W2]) { frame(o, o.y0); const g = add(new THREE.PlaneGeometry(o.x1 - o.x0, o.y1 - o.y0).translate((o.x0 + o.x1) / 2, (o.y0 + o.y1) / 2, Z1 - 0.06), glazing, false); noAO.push(g); }
    box(D.x0, D.x1, D.leaf, D.leaf + 0.045, Z1 - 0.1, Z1 - 0.02, alu);                               // 문 위 가로대
    frame({ x0: D.x0, x1: D.x1, y1: D.y1 }, D.leaf);
    noAO.push(add(new THREE.PlaneGeometry(D.x1 - D.x0, D.y1 - D.leaf).translate((D.x0 + D.x1) / 2, (D.leaf + D.y1) / 2, Z1 - 0.06), glazing, false));   // 채광창
    // 얇은 커튼(2026-12-03 실사 front.webp를 크게 보고 맞춤): 크림색 얇은 천, 뒤가 희미하게 비침, 불규칙한 세로 주름, 창 머리 위부터 바닥까지.
    // 오른쪽 창의 오른쪽 커튼은 뒤 스탠드 불빛이 천을 지나 번짐(실사에서 가장 밝은 곳)
    const curtainTex = (glow) => canvasTex(256, 512, (g, w, h) => {
      const rnd = (n) => ((Math.sin(n * 127.1) * 43758.5) % 1 + 1) % 1;
      for (let x = 0; x < w; x++) { const v = 0.78 + 0.22 * Math.sin(x * 0.19 + Math.sin(x * 0.05) * 3) * Math.sin(x * 0.031 + 1.7) + (rnd(x) - 0.5) * 0.08; g.fillStyle = `rgb(${255 * v | 0},${246 * v | 0},${232 * v | 0})`; g.fillRect(x, 0, 1, h); }
      if (glow) { g.globalCompositeOperation = 'multiply'; const gr = g.createRadialGradient(w * 0.5, h * 0.3, 4, w * 0.5, h * 0.3, h * 0.42); gr.addColorStop(0, 'rgb(255,255,255)'); gr.addColorStop(0.45, 'rgb(120,110,100)'); gr.addColorStop(1, 'rgb(0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
    });
    // 커튼 자체 빛: 실내 빛이 천을 지나 환함(실사 커튼 밝기 80~100, 불빛 번진 곳 180)
    const curtainMat = (glow, tint = [0.3, 0.25, 0.19]) => new THREE.MeshStandardMaterial({ map: curtainTex(false), color: new THREE.Color(0.78, 0.74, 0.68), emissive: glow ? new THREE.Color(1, 0.62, 0.34) : new THREE.Color(...tint), emissiveMap: curtainTex(glow), emissiveIntensity: glow ? 3.6 : 1, transparent: true, opacity: 0.6, roughness: 0.95, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 0.05 });
    const curtain = (x0, x1, glow, tint) => {
      const w = x1 - x0, H = W.y1 + 0.05, g = new THREE.PlaneGeometry(w * 1.15, H, 64, 8), P = g.attributes.position, ph = Math.abs(x0 * 7.3) % 3;
      for (let i = 0; i < P.count; i++) { const u = P.getX(i) / w, v = P.getY(i) / H + 0.5; P.setZ(i, 0.035 * Math.sin(u * 23 + ph) * (0.6 + 0.4 * Math.sin(u * 7 + ph * 2)) + 0.012 * Math.sin(u * 61 + v * 2)); P.setX(i, P.getX(i) * (0.86 + 0.14 * v)); }   // 불규칙한 주름, 아래로 갈수록 살짝 모임
      g.computeVertexNormals(); g.translate((x0 + x1) / 2, H / 2 + 0.01, Z0 - 0.1);
      noAO.push(add(g, curtainMat(glow, tint), false));
    };
    curtain(W.x0 + 0.04, W.x0 + 0.4, false, [0.36, 0.24, 0.13]); curtain(W.x1 - 0.44, W.x1 - 0.04, false, [0.24, 0.18, 0.12]);   // 왼쪽 창: 등불 쪽 커튼은 따뜻하게
    curtain(W2.x0 + 0.05, W2.x0 + 0.48); curtain(W2.x1 - 0.55, W2.x1 - 0.05, true);
    // 바깥 디테일(실사): 문 앞 두 단 계단과 짙은 발판, 왼쪽 끝 짙은 나무 기둥, 오른쪽 옆 건물의 어두운 틈, 보도에 늘어진 전선, 낙엽
    box(-5.6, 4.15, SW, 0.01, Z1 + 0.42, Z1 + 0.84, plinth);                                         // 아랫단
    for (const [y, z, x0] of [[0.16, Z1 + 0.42, -4.5], [0.01, Z1 + 0.84, -5.6]]) box(x0, 4.15, y - 0.012, y, z - 0.03, z, new THREE.MeshStandardMaterial({ color: 0x3a3833, roughness: 0.8, envMapIntensity: 0.06 }));   // 계단 모서리(조금 밝은 띠)
    const mat = new THREE.MeshStandardMaterial({ color: 0x15130f, roughness: 1, envMapIntensity: 0.03 });
    box(D.x0 - 0.15, D.x1 + 0.1, 0.16, 0.172, Z1 + 0.04, Z1 + 0.42, mat);                            // 발판
    const darkWood = new THREE.MeshStandardMaterial({ color: 0x1a120c, roughness: 0.7, envMapIntensity: 0.06 });
    box(4.0, 4.6, 0.16, FY, Z1 - 0.2, Z1 + 0.02, mat);                                               // 오른쪽 옆 건물과의 어두운 틈
    // 왼쪽 모서리(실사 front·hero): 아치 창 옆 밝은 기둥 → 짙은 나무 기둥 → 비스듬히 꺾여 들어가는 유리 칸(짙은 틀, 안이 따뜻하게) · 위의 간판 띠와 윗층 벽도 같이 꺾임 → 옆 건물(밝은 타일 벽, 어두운 출입구)
    box(-4.15, W.x0, 0.16, FY, Z1, Z1 + 0.08, new THREE.MeshStandardMaterial({ color: new THREE.Color(0.42, 0.38, 0.32), roughness: 0.75, envMapIntensity: 0.06 }));   // 아치 창 옆 밝은 기둥
    box(-4.5, -4.15, 0.16, FY, Z1 - 0.05, Z1 + 0.12, darkWood);                                     // 짙은 나무 기둥
    {
      const A = new THREE.Vector3(-4.5, 0, Z1 + 0.1), B = new THREE.Vector3(-5.4, 0, Z1 - 0.3), len = A.distanceTo(B);
      const g = new THREE.Group(); g.position.copy(A); g.rotation.y = Math.atan2(-(B.z - A.z), B.x - A.x); shop.add(g);   // 그룹의 +x가 A→B, -z가 길 쪽
      const lb = (x0, x1, y0, y1, z0, z1, m) => { const o = new THREE.Mesh(RBox(x1 - x0, y1 - y0, z1 - z0, 0.01).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), m); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
      const gl2 = new THREE.MeshStandardMaterial({ color: 0x0b0a09, transparent: true, opacity: 0.35, roughness: 0.2, metalness: 0.2, envMapIntensity: 0.35, depthWrite: false, side: THREE.DoubleSide });
      noAO.push(lb(0, len, 0.42, W.y1, 0.04, 0.045, gl2));                                                           // 유리
      for (const x of [0.02, len * 0.5, len - 0.02]) lb(x - 0.025, x + 0.025, 0.16, W.y1, 0, 0.08, alu);              // 세로 틀
      for (const y of [0.42, 2.3, W.y1]) lb(0, len, y - 0.025, y + 0.025, 0, 0.08, alu);                              // 가로 틀
      lb(0, len, SW, 0.42, -0.02, 0.3, plinth);                                                                         // 아래 짙은 턱
      lb(0, len, W.y1, FY, -0.02, 0.1, new THREE.MeshStandardMaterial({ color: 0x4a4844, roughness: 0.8, envMapIntensity: 0.06 }));
      lb(0, len, FY, 5.2, -0.2, 0.1, paint);                                                                            // 꺾인 간판 띠
      lb(0, len, 5.2, 7.5, 0.05, 0.3, new THREE.MeshStandardMaterial({ color: new THREE.Color(0.32, 0.31, 0.29), roughness: 0.85, envMapIntensity: 0.06 }));                                               // 꺾인 윗층 벽
      const warm = new THREE.Mesh(new THREE.PlaneGeometry(len, 2.6), new THREE.MeshBasicMaterial({ map: canvasTex(64, 128, (c, w, h) => { const gr = c.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, '#2a1a10'); gr.addColorStop(0.55, '#6a3c1c'); gr.addColorStop(1, '#2a1a10'); c.fillStyle = gr; c.fillRect(0, 0, w, h); }) }));
      warm.position.set(len / 2, 1.6, 0.55); warm.rotation.y = Math.PI; g.add(warm); noAO.push(warm);              // 유리 너머 따뜻한 안쪽(은은히)
    }
    const tile = new THREE.MeshStandardMaterial({ map: canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#d8d4cc'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(80,76,70,.55)'; c.lineWidth = 2; for (let y = 0; y <= h; y += 32) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); } for (let x = 0; x <= w; x += 64) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); } }, [6, 12]), color: new THREE.Color(0.42, 0.41, 0.39), roughness: 0.6, envMapIntensity: 0.06 });
    box(4.05, 12, SW, 7.5, Z1, Z1 + 0.04, new THREE.MeshStandardMaterial({ color: 0x121211, roughness: 0.9, envMapIntensity: 0.03 }));   // 오른쪽 옆 건물: 실사처럼 거의 까만 벽
    box(-0.82, -0.58, 5.2, 5.28, FZ - 0.05, FZ + 0.25, alu); { const lmp = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.08), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.95, 0.85).multiplyScalar(2) })); lmp.position.set(-0.7, 5.2, FZ + 0.22); shop.add(lmp); noAO.push(lmp); }   // 간판 위 작은 등
    { const line = new THREE.MeshStandardMaterial({ color: 0x9a968e, roughness: 0.7, envMapIntensity: 0.05 }), yR = -0.255;   // 차도의 흰 주차선
      box(-14, 14, yR, yR + 0.004, 6.55, 6.67, line);
      for (const x of [-6.2, -2.2, 1.8, 5.8]) { const o = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.004, 2.6), line); o.position.set(x, yR + 0.002, 8.0); o.rotation.y = 0.35; shop.add(o); } }
    box(-14, -5.4, SW, 7.5, Z1 - 0.7, Z1 - 0.3, tile);                                                 // 옆 건물: 밝은 타일 벽
    box(-7.4, -6.3, SW, 2.4, Z1 - 0.31, Z1 - 0.29, mat); box(-9.6, -8.2, 1.0, 2.2, Z1 - 0.31, Z1 - 0.29, mat);   // 옆 건물 어두운 출입구와 창
    { const c = new THREE.CatmullRomCurve3([[4.0, 0.17, 0.12], [3.2, 0.17, 0.38], [2.4, 0.02, 0.6], [1.4, 0.02, 0.8], [0.2, SW + 0.01, 1.1], [-0.8, SW + 0.01, 1.7]].map(([x, y, z]) => new THREE.Vector3(x, y, Z1 + z)));
      add(new THREE.TubeGeometry(c, 80, 0.006, 6, false), mat, false); }                             // 보도에 늘어진 전선
    { const leaf = new THREE.MeshStandardMaterial({ color: 0x3a2412, roughness: 0.9, side: THREE.DoubleSide, envMapIntensity: 0.05 });
      for (let i = 0; i < 26; i++) { const r = (n) => ((Math.sin(i * 91.7 + n * 13.1) * 43758.5) % 1 + 1) % 1, l = add(new THREE.PlaneGeometry(0.05 + r(1) * 0.04, 0.035 + r(2) * 0.03).rotateX(-Math.PI / 2), leaf, false);
        const onStep = r(3) < 0.4; l.position.set(D.x0 - 0.6 + r(4) * 2.4, onStep ? 0.175 : SW + 0.01, onStep ? Z1 + 0.1 + r(5) * 0.3 : Z1 + 0.95 + r(5) * 1.2); l.rotation.y = r(6) * 6.28; } }   // 낙엽
    // 보도의 흰 입간판(아무것도 안 쓴 판 두 장이 A자로)
    const board = new THREE.MeshStandardMaterial({ color: 0xe6e2da, roughness: 0.75, envMapIntensity: 0.06 });
    { const ab = new THREE.Group(); ab.position.set(-2.4, SW, ROOM.z1 + 1.75); ab.rotation.y = -0.75; shop.add(ab);   // 실사처럼 비스듬히 놓인 A자 입간판
      const frameM = new THREE.MeshStandardMaterial({ color: 0x6e6a63, roughness: 0.6, envMapIntensity: 0.06 });
      for (const sgn of [-1, 1]) { const leaf = new THREE.Group(); leaf.position.set(0, 0.92, 0); leaf.rotation.x = -sgn * 0.12; ab.add(leaf);   // 위 경첩에서 두 판이 벌어짐
        const b = new THREE.Mesh(RBox(0.58, 0.9, 0.022, 0.009), board); b.castShadow = true; b.position.set(0, -0.45, sgn * 0.012); leaf.add(b);
        for (const x of [-0.3, 0.3]) { const f = new THREE.Mesh(RBox(0.024, 0.94, 0.03, 0.006), frameM); f.position.set(x, -0.46, sgn * 0.012); leaf.add(f); } }
      const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.6, 12).rotateZ(Math.PI / 2), frameM); hinge.position.set(0, 0.925, 0); ab.add(hinge); }
    // 창 너머(실사 front.webp를 크게 보고 맞춤): 길에서 창으로 보이는 가게 앞쪽 공간. 홀 카메라(안쪽을 보는 쪽)의 화면 밖 자리에만 둠
    // 왼쪽: 두꺼운 아치 벽 너머 작은 구석 — 등불에 주황으로 물든 왼쪽 벽, 두꺼운 회색 선반 위 종이 등불·짙은 나무 상자·화분·촛불·가는 꽃병, 아래 세로 칸 수납장과 병
    // 오른쪽: 베이지 바 카운터(위에 쌓은 나무 장난감·찻주전자·작은 화분), 바 의자, 모니터 놓인 흰 책상, 흰 틀 창 너머 환한 흰 방(칸 선반·화분), 커튼 뒤 나무 의자
    const arch = new THREE.MeshStandardMaterial({ name: 'Arch plaster', envMapIntensity: 0.15 }), oak = new THREE.MeshStandardMaterial({ name: 'Front oak', envMapIntensity: 0.15 });
    const solid = (c, rough = 0.8, emi) => new THREE.MeshStandardMaterial({ color: new THREE.Color(...c), roughness: rough, envMapIntensity: 0.08, ...(emi ? { emissive: new THREE.Color(...emi) } : {}) });
    const cyl = (r0, r1, h, x, y, z, m, seg = 16) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), m); o.position.set(x, y + h / 2, z); o.castShadow = true; shop.add(o); return o; };
    const leafG = (() => { const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.quadraticCurveTo(0.45, 0.45, 0, 1); sh.quadraticCurveTo(-0.45, 0.45, 0, 0); return new THREE.ShapeGeometry(sh, 6); })();
    const leaves = (x, y, z, n, size, m) => { m.side = THREE.DoubleSide; for (let i = 0; i < n; i++) { const l = new THREE.Mesh(leafG, m), a = i / n * 6.283 + i * 0.7, s = size * (1.6 + (i % 3) * 0.5);   // 가는 잎을 화분에서 부채꼴로 뻗게(둥근 덩이 대신)
        l.scale.set(s, s * 1.8, s); l.position.set(x, y - size * 0.6, z); l.rotation.set(0.55 + (i % 4) * 0.18, a, 0, 'YXZ'); l.castShadow = true; shop.add(l); } };
    const leafM = solid([0.16, 0.22, 0.1], 0.8);
    {
      const cx = (W.x0 + W.x1) / 2, r = 1.0, ys = 1.72, NZ = 2.56;   // 아치 가운데, 반지름, 아치가 시작하는 높이, 구석 뒤 벽
      const sh = new THREE.Shape(); sh.moveTo(ROOM.x0, 0); sh.lineTo(-1.56, 0); sh.lineTo(-1.56, 3.14); sh.lineTo(ROOM.x0, 3.14); sh.lineTo(ROOM.x0, 0);
      const h = new THREE.Path();
      h.moveTo(cx - r, 0.02); h.lineTo(cx + r, 0.02); h.lineTo(cx + r, ys); h.absarc(cx, ys, r, 0, Math.PI, false); h.lineTo(cx - r, 0.02); sh.holes.push(h);
      add(new THREE.ExtrudeGeometry(sh, { depth: 0.24, bevelEnabled: false, curveSegments: 40 }).translate(0, 0, 3.38), arch);   // 두꺼운 아치 벽(실사: 아치 안쪽 면이 깊게 보임)
      const niche = solid([0.3, 0.19, 0.11], 0.9), warm = solid([0.55, 0.34, 0.17], 0.9);
      box(ROOM.x0, -1.56, 0, 3.14, NZ - 0.06, NZ, niche);                                                                          // 구석 뒤 벽
      box(-1.62, -1.56, 0, 3.14, NZ, 3.38, niche);                                                                                 // 오른쪽 옆 벽
      box(cx - r - 0.06, cx - r, 0, 3.14, NZ, 3.38, warm);                                                                         // 왼쪽 옆 벽: 등불에 주황으로 물듦
      // 두꺼운 회색 선반과 아래 세로 칸 수납장(안에 병 그림자)
      const shelfM = solid([0.42, 0.4, 0.36], 0.7), cab = solid([0.05, 0.045, 0.04], 0.6), slat = solid([0.12, 0.1, 0.08], 0.7);
      box(cx - 0.95, cx + 0.95, 1.02, 1.16, NZ, NZ + 0.4, shelfM);
      box(cx - 0.8, cx + 0.8, 0, 1.02, NZ, NZ + 0.34, cab);
      for (let i = 0; i <= 4; i++) box(cx - 0.8 + i * 0.4 - 0.012, cx - 0.8 + i * 0.4 + 0.012, 0.02, 1.0, NZ + 0.34, NZ + 0.36, slat);
      const bottle = solid([0.1, 0.08, 0.06], 0.3);
      for (let i = 0; i < 6; i++) cyl(0.03, 0.035, 0.2 + (i % 3) * 0.06, cx - 0.65 + i * 0.26, 0.45, NZ + 0.2, bottle, 10);
      // 선반 위: 종이 등불(속에서 빛남), 짙은 나무 상자, 화분, 촛불, 가는 꽃병
      const paper = new THREE.MeshStandardMaterial({ color: 0xf0d2a8, emissive: new THREE.Color(1, 0.55, 0.2), emissiveIntensity: 0.55, roughness: 0.9 });
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.2, 40, 1, true), Object.assign(paper, { side: THREE.DoubleSide })); lamp.position.set(cx - 0.1, 1.44, NZ + 0.18); shop.add(lamp); noAO.push(lamp);   // 천 갓 스탠드(네모 덩이 대신)
      { const baseM = new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: 0.35, metalness: 0.2 }); const st = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 12), baseM); st.position.set(cx - 0.1, 1.26, NZ + 0.18); shop.add(st);
        const ft = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.025, 32), baseM); ft.position.set(cx - 0.1, 1.17, NZ + 0.18); shop.add(ft); }
      const ll = new THREE.PointLight(0xff7a26, 0.45, 1.0, 2); ll.position.set(cx - 0.1, 1.35, NZ + 0.45); shop.add(ll);       // 종이 등불 빛
      box(cx + 0.1, cx + 0.42, 1.16, 1.42, NZ + 0.05, NZ + 0.3, solid([0.09, 0.06, 0.04], 0.5));                               // 짙은 나무 상자
      box(cx + 0.14, cx + 0.38, 1.2, 1.38, NZ + 0.302, NZ + 0.305, solid([0.04, 0.03, 0.025], 0.4));                            // 상자 앞 짙은 그물(스피커처럼)
      cyl(0.05, 0.04, 0.09, cx - 0.62, 1.16, NZ + 0.22, solid([0.35, 0.2, 0.12], 0.7)); leaves(cx - 0.62, 1.27, NZ + 0.22, 9, 0.045, leafM);   // 작은 토분과 잎
      cyl(0.03, 0.03, 0.035, cx - 0.42, 1.16, NZ + 0.3, new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.7, 0.35).multiplyScalar(1.4) }), 12);   // 촛불
      cyl(0.025, 0.035, 0.22, cx + 0.6, 1.16, NZ + 0.18, solid([0.12, 0.1, 0.08], 0.3), 12);                                     // 가는 꽃병
      for (let i = 0; i < 4; i++) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.32, 4), leafM); st.position.set(cx + 0.6 + (i - 1.5) * 0.02, 1.52, NZ + 0.18); st.rotation.z = (i - 1.5) * 0.12; shop.add(st); }   // 꽃병의 마른 가지
    }
    {
      // 안쪽 벽과 두 큰 창 구멍(흰 틀), 그 너머 환한 흰 방
      const RZ = 2.38, BZ = 1.55;   // 안쪽 벽, 흰 방 뒤 벽
      const wallM = solid([0.34, 0.3, 0.25], 0.85), wf = solid([0.9, 0.89, 0.86], 0.6), whiteRoom = solid([0.8, 0.85, 0.9], 0.9, [0.06, 0.08, 0.11]);
      const iw = new THREE.Shape(); iw.moveTo(0.9, 0); iw.lineTo(ROOM.x1, 0); iw.lineTo(ROOM.x1, 3.14); iw.lineTo(0.9, 3.14); iw.lineTo(0.9, 0);
      const OP = [[1.1, 1.95], [2.1, 2.95]];
      for (const [x0, x1] of OP) { const hp = new THREE.Path(); hp.moveTo(x0, 0.75); hp.lineTo(x1, 0.75); hp.lineTo(x1, 2.35); hp.lineTo(x0, 2.35); hp.lineTo(x0, 0.75); iw.holes.push(hp); }
      add(new THREE.ExtrudeGeometry(iw, { depth: 0.06, bevelEnabled: false }).translate(0, 0, RZ - 0.03), wallM);
      for (const [x0, x1] of OP) for (const [a0, a1, b0, b1] of [[x0 - 0.05, x0, 0.72, 2.38], [x1, x1 + 0.05, 0.72, 2.38], [x0 - 0.05, x1 + 0.05, 2.33, 2.38], [x0 - 0.05, x1 + 0.05, 0.72, 0.77]]) box(a0, a1, b0, b1, RZ + 0.03, RZ + 0.07, wf);   // 흰 틀
      box(0.9, 3.3, 0, 3.14, BZ - 0.05, BZ, whiteRoom); box(0.9, 0.96, 0, 3.14, BZ, RZ - 0.03, whiteRoom); box(3.24, 3.3, 0, 3.14, BZ, RZ - 0.03, whiteRoom);   // 흰 방 벽
      box(0.9, 3.3, 2.9, 2.95, BZ, RZ - 0.03, whiteRoom); box(0.9, 3.3, 0, 0.02, BZ, RZ - 0.03, solid([0.7, 0.7, 0.68], 0.8));       // 흰 방 천장·바닥
      // 흰 칸 선반장(물건 몇 개)과 위의 화분
      box(2.3, 3.2, 0.7, 1.6, BZ, BZ + 0.32, wf);
      const cub = solid([0.75, 0.75, 0.73], 0.7);
      for (const y of [0.7, 1.0, 1.3]) for (let i = 0; i < 3; i++) box(2.33 + i * 0.29, 2.58 + i * 0.29, y + 0.03, y + 0.27, BZ + 0.3, BZ + 0.33, cub);   // 칸 안쪽(조금 어둡게)
      for (const [x, y, c] of [[2.42, 1.03, [0.5, 0.3, 0.2]], [2.75, 0.74, [0.2, 0.3, 0.45]], [3.02, 1.33, [0.7, 0.6, 0.3]], [2.45, 1.34, [0.3, 0.45, 0.3]]]) box(x, x + 0.12, y, y + 0.13, BZ + 0.08, BZ + 0.22, solid(c, 0.6));
      cyl(0.07, 0.06, 0.12, 2.9, 1.6, BZ + 0.16, wf); leaves(2.9, 1.74, BZ + 0.16, 12, 0.06, solid([0.3, 0.45, 0.22], 0.8));     // 선반 위 화분
      // 흰 방은 스스로 밝은 칠(whiteRoom의 emissive)로 충분해 조명은 뺌(렉 줄이기)                   // 흰 방을 환하게(가게 쪽으로는 거의 안 닿음)
      // 모니터 놓인 흰 책상(실사: 카운터 왼쪽, 바 의자 뒤)과 왼쪽 커튼 뒤 흰 기둥
      box(0.92, 1.3, 0.9, 0.93, 2.45, 2.75, wf); for (const x of [0.93, 1.26]) box(x, x + 0.03, 0, 0.9, 2.47, 2.73, wf);
      box(0.98, 1.26, 0.96, 1.16, 2.52, 2.54, solid([0.05, 0.05, 0.05], 0.3)); box(1.1, 1.14, 0.93, 0.96, 2.53, 2.57, solid([0.05, 0.05, 0.05], 0.3));
      noAO.push(add(new THREE.PlaneGeometry(0.26, 0.18).translate(1.12, 1.06, 2.542), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.75, 0.82, 0.92) }), false));   // 모니터 화면
      box(0.25, 0.5, 0, 3.14, 3.3, 3.6, wf);                                                                                         // 흰 기둥(홀 카메라 화면 밖)
      // 베이지 바 카운터와 위의 소품
      const beige = solid([0.55, 0.47, 0.37], 0.65);
      box(1.25, 2.35, 0, 1.15, 2.75, 3.3, beige); box(1.2, 2.4, 1.15, 1.19, 2.7, 3.33, beige);
      const toy = solid([0.62, 0.45, 0.25], 0.6);
      { const vg = new THREE.LatheGeometry([[0, 0], [0.05, 0], [0.065, 0.04], [0.055, 0.12], [0.03, 0.17], [0.032, 0.2]].map(([x, y]) => new THREE.Vector2(x, y)), 32); const v = new THREE.Mesh(vg, solid([0.78, 0.72, 0.62], 0.45)); v.position.set(2.02, 1.19, 2.98); v.castShadow = true; shop.add(v); }   // 매끈한 도자기 화병(쌓은 고리 대신)
      { const tp = solid([0.2, 0.22, 0.2], 0.4), pot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), tp); pot.scale.y = 0.85; pot.position.set(1.75, 1.245, 3.0); shop.add(pot); cyl(0.02, 0.025, 0.03, 1.75, 1.29, 3.0, tp, 10); }   // 찻주전자
      cyl(0.035, 0.03, 0.06, 1.55, 1.19, 3.05, beige); leaves(1.55, 1.27, 3.05, 6, 0.03, leafM);                                    // 작은 화분
      // 바 의자, 커튼 뒤 나무 의자
      for (const [x, z, hgt, m] of [[0.82, 3.1, 0.78, oak], [3.05, 2.95, 0.46, solid([0.5, 0.28, 0.12], 0.6)]]) {
        box(x - 0.17, x + 0.17, hgt, hgt + 0.04, z - 0.15, z + 0.15, m);
        for (const ax of [-1, 1]) for (const az of [-1, 1]) box(x + ax * 0.15 - 0.018, x + ax * 0.15 + 0.018, 0, hgt, z + az * 0.13 - 0.018, z + az * 0.13 + 0.018, m);
        box(x - 0.15, x + 0.15, hgt * 0.36, hgt * 0.36 + 0.03, z - 0.14, z - 0.11, m);
        if (hgt < 0.6) box(x - 0.17, x + 0.17, hgt, hgt + 0.42, z - 0.17, z - 0.14, m);                                            // 낮은 의자는 등받이
      }
      const fl = new THREE.PointLight(0xffb070, 2.4, 1.4, 2); fl.position.set(W2.x1 - 0.3, 1.9, Z0 - 0.3); shop.add(fl);           // 오른쪽 커튼 뒤 스탠드(실사: 커튼이 따뜻하게 빛남)
    }
    Object.assign(SKIN, { 'Grey render': ['dplaster', 1.5, 1, 0.85], 'Plinth stone': ['pave', 1.5, 1, 0.8], 'Arch plaster': ['plaster', 2, 1, 0.92], 'Front oak': ['oak', 1, 1, 0.55] });
  }
  // 카운터 가운데 둥근 판도 나무 대신 윗면과 같은 대리석
  { let top; shop.getObjectByName('counter')?.traverse((o) => { if (o.isMesh && o.material.name === 'Basalt and shell terrazzo') top = o.material; });
    if (top) shop.getObjectByName('counter_center')?.traverse((o) => { if (o.isMesh) o.material = top; }); }
  // 황동은 닦아 둔 것처럼 밝고 매끈하게(어둡게 녹슨 황동은 낡아 보임)
  shop.traverse((o) => { if (o.isMesh && o.material.name === 'Aged brass') Object.assign(o.material, { roughness: 0.24, metalness: 1, envMapIntensity: 0.9 }).color.setRGB(0.78, 0.55, 0.28); });
  const glassM = shop.getObjectByName('window_glass')?.getObjectByProperty('isMesh', true)?.material ?? shop.getObjectByName('window_glass')?.material;
  if (glassM) { glassM.roughness = 0.04; glassM.metalness = 0; glassM.envMapIntensity = 0.5; }   // 창유리에 실내 불빛이 은은하게 비침
  shop.traverse((o) => { if (o.isMesh && (o.material.transparent || o.material.emissive?.getHex())) noAO.push(o); });   // 유리와 스스로 빛나는 면은 그늘 계산에서 뺌
  noAO.push(...wells.map((w) => w.dockGlow));
  shop.traverse((o) => {
    const s = o.isMesh && SKIN[o.material.name]; if (!s) return;
    const vert = o.material.name === 'Shelf walnut';   // 선반 칸 옆판은 나뭇결이 세로로(실사처럼)
    const [k, size, tint, rough] = s, g = o.geometry, P = g.attributes.position, N = g.attributes.normal, uv = new Float32Array(P.count * 2);
    nm.getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < P.count; i++) {
      vv.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); nn.fromBufferAttribute(N, i).applyMatrix3(nm);
      const ax = Math.abs(nn.x), ay = Math.abs(nn.y), az = Math.abs(nn.z), [a, b] = ay > ax && ay > az ? [vv.x, vv.z] : ax > az ? (vert ? [vv.y, vv.z] : [vv.z, vv.y]) : [vv.x, vv.y];
      uv[i * 2] = a / size; uv[i * 2 + 1] = b / size;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const m = o.material; if (skinned.has(m)) return; skinned.add(m);
    m.map = surfT(`${k}_b.jpg`); m.normalMap = surfT(`${k}_n.jpg`, false); m.roughnessMap = surfT(`${k}_r.jpg`, false);
    m.color.setScalar(tint); m.roughness = rough; m.metalness = 0; m.normalScale.setScalar(k === 'brick' ? 1.8 : k === 'floor' ? 1.3 : 1.1); m.needsUpdate = true;   // 벽돌 줄눈과 마루 이음매가 빛에 도드라지게
    // 받침은 대리석 무늬 대신 실사(jar_wave.webp)처럼 짙은 남색 무광 칠(아래 pedStone)
  });
  // 2026-12-03 3D 사실감(실사 기계 자리 사진에 맞춤): 카운터 윗면은 구운 간접광을 줄여(아래 lmTop) 위에서 떨어지는 빛 웅덩이가 보이게,
  // 나무 색은 주황 등불 아래에서 분홍빛으로 뜨지 않게 살짝 식힘
  shop.traverse((o) => { if (o.isMesh && o.material.name === 'Basalt and shell terrazzo' && !o.material.userData.honey) { o.material.userData.honey = true; o.material.normalScale?.setScalar(0.8); o.material.color.setRGB(0.37, 0.36, 0.3); o.material.roughness = 0.66; o.material.userData.lmTop = true; } });
  const TINT = { 'Shelf base': [0.2, 0.3, 0.75], 'Wet aggregate': [1.9, 1.85, 1.75], 'Blue limestone': [1.3, 1.25, 1.2], 'Arch plaster': [0.3, 0.26, 0.22], 'Front oak': [0.66, 0.56, 0.42], 'Grey render': [0.72, 0.71, 0.68], 'Plinth stone': [0.85, 0.8, 0.72], 'Lime and chalk': [6.2, 5.5, 4.5], 'Ceiling plaster': [3.9, 3.4, 2.8], 'Floor boards': [2.3, 2.2, 2.05], 'Trim oak': [0.45, 0.3, 0.16], 'Lower plaster': [3.9, 3.35, 2.65] };   // 2026-12-03 홀 실사 색에 맞춘 값(회벽 사진이 회색이라 따뜻한 크림으로 올림)
  shop.traverse((o) => { const t = o.isMesh && TINT[o.material.name]; if (t) o.material.color.setRGB(...t); });
  // 2026-12-03 실내를 깔끔하게: 얼룩진 회벽 사진 대신 고르게 칠한 따뜻한 흰 회벽(색은 단색, 결은 아주 얕은 요철만), 천장도 같은 칠
  shop.traverse((o) => { if (o.isMesh && o.material.name === 'Drawer pull') o.material.color.setRGB(0.22, 0.18, 0.14); });
  const PAINT = { 'Lime and chalk': [1.15, 1.04, 0.89], 'Lower plaster': [1.35, 1.15, 0.88], 'Ceiling plaster': [0.8, 0.73, 0.62] };
  shop.traverse((o) => { const c = o.isMesh && PAINT[o.material.name]; if (!c || o.material.userData.painted) return; o.material.userData.painted = true;
    Object.assign(o.material, { map: null, roughness: 0.92, envMapIntensity: 0.12 }); o.material.normalScale.setScalar(0.18); o.material.color.setRGB(...c); o.material.needsUpdate = true; });
  shop.traverse((o) => { if (o.isMesh && o.material.name === 'Shelf walnut') o.material.color.setRGB(0.64, 0.43, 0.18); });   // 2026-12-03 실사 선반의 꿀빛 오크(회색 오크 사진을 따뜻하게)
  // 손때: 넓은 면에 아주 낮은 주파수의 얼룩을 곱해 같은 사진이 반복되는 티를 깨고, 바닥에서 50cm 안쪽은 살짝 어둡게(발길·먼지)
  {
    const GRIME = `float gH(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
      float gN(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(mix(gH(i),gH(i+vec3(1,0,0)),f.x),mix(gH(i+vec3(0,1,0)),gH(i+vec3(1,1,0)),f.x),f.y),mix(mix(gH(i+vec3(0,0,1)),gH(i+vec3(1,0,1)),f.x),mix(gH(i+vec3(0,1,1)),gH(i+vec3(1,1,1)),f.x),f.y),f.z);}
`;
    const PUD = new Set([]);   // 2026-12-03 실사처럼 마른 길이라 물웅덩이 없음(예전: 길, 연석·보도)   // 물웅덩이가 고이는 재질: 길, 연석·보도
    const grime = (m) => {
      if (m.transparent || m.emissive?.getHex() || m.userData.grime) return; m.userData.grime = true;
      m.onBeforeCompile = (sh) => {
        sh.vertexShader = `varying vec3 vGW;
` + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
 vGW=(modelMatrix*vec4(transformed,1.)).xyz;`);
        sh.fragmentShader = `varying vec3 vGW;
` + GRIME + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          float gn=gN(vGW*.8)*.6+gN(vGW*2.7)*.4;
          diffuseColor.rgb*=mix(.8,1.06,gn)*mix(.74,1.,smoothstep(.02,.5,vGW.y));
          float pd=${PUD.has(m.name) ? 'smoothstep(.56,.66,gN(vGW*.45)*.8+gN(vGW*2.3)*.2)' : '0.'};   // 길 위 물웅덩이
          diffuseColor.rgb*=1.-.5*pd;`).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          roughnessFactor=mix(roughnessFactor,.03,pd);`);
      };
      m.customProgramCacheKey = () => 'mori-grime' + (PUD.has(m.name) ? '-pud' : '');
    };
    const DIRTY = new Set(['Umbrian earth render', 'Wet aggregate', 'Blue limestone', 'Oxidised bottle green', 'Iron rich earthenware']);   // 손때는 바깥에만(고급 실내는 깨끗하게)
    shop.traverse((o) => { if (o.isMesh && DIRTY.has(o.material.name)) grime(o.material); });
  }
  // 가게 앞 소품(Fab Quixel Megascans 실물 스캔): 문 옆 보도의 토분과 고사리
  {
    const pot = await new GLTFLoader().loadAsync(new URL('assets/fab/prop_pot.glb', import.meta.url).href).catch(() => null);
    const put = (g, x, z, size, ry, y = 0.12) => {                                                    // y 기본값은 연석 높이
      if (!g) return; const o = g.scene.clone(true), b = new THREE.Box3().setFromObject(o), s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()), w = new THREE.Group();
      o.position.set(-c.x, -b.min.y, -c.z); w.add(o); w.scale.setScalar(size / Math.max(s.x, s.y, s.z)); w.rotation.y = ry; w.position.set(x, y, z);
      w.traverse((m) => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; m.material.envMapIntensity = 0.06; } }); scene.add(w);
    };
    const zf = ROOM.z1 + 0.15;                                                                       // 겉벽 앞면
    // 나무 통·상자는 낡은 창고 같아서 2026-11-27 고급스럽게 바꾸며 뺌. 화분만 문 양옆에 둠
    // 2026-12-03 실사 가게 앞에는 보도 화분이 없어 문 옆 토분·고사리는 뺌(창 안쪽 화분만 둠)
    // 화분에 심은 고사리(Megascans 실물 스캔): 문 옆 토분 둘, 창가 안쪽 바닥에 큰 화분 둘(길에서 창 너머로 보임)
    const fern = await new GLTFLoader().loadAsync(new URL('assets/fab/fern/fern.gltf', import.meta.url).href).catch(() => null);
    const fs = fern ? ['SM_rmAsg_VarA', 'SM_rmAsg_VarB', 'SM_rmAsg_VarC', 'SM_rmAsg_VarD'].map((n) => fern.scene.getObjectByName(n)).filter(Boolean) : [];
    const plant = (i, x, y, z, size, ry) => { if (!fs.length) return; const f = fs[i % fs.length].clone(true); f.position.set(0, 0, 0); f.rotation.set(0, 0, 0); f.scale.set(1, 1, 1); put({ scene: f }, x, z, size, ry, y); };
    put(pot, -3.1, 3.55, 0.5, 0.3, 0); plant(2, -3.1, 0.42, 3.55, 0.7, 1.1);
    put(pot, -1.4, 3.6, 0.44, 1.9, 0); plant(3, -1.4, 0.37, 3.6, 0.6, 2.7);
  }
  // 카운터 몇 자리에 마시다 둔 유리잔과 펠트 받침(손님이 다녀간 흔적). 0번 자리(체험하는 자리)는 비움
  {
    const glass = new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, roughness: 0.04, clearcoat: 1, envMapIntensity: 1.2, depthWrite: false });
    const drink = new THREE.MeshStandardMaterial({ color: 0x7a3d0e, transparent: true, opacity: 0.72, roughness: 0.1, emissive: 0x3a1804, emissiveIntensity: 0.4 });
    const felt = new THREE.MeshStandardMaterial({ color: 0x2b2420, roughness: 1 });
    const cup = new THREE.LatheGeometry([[0, 0], [0.031, 0], [0.034, 0.004], [0.036, 0.095], [0.034, 0.095], [0.032, 0.008], [0, 0.008]].map(([x, y]) => new THREE.Vector2(x, y)), 40);
    for (const [i, da, fill] of [[1, 0.32, 0.45], [2, -0.3, 0], [4, 0.28, 0.6], [5, -0.34, 0.3]]) {
      const c = polar(seatAng(i) + da, R_WELL + 0.02, TOP + 0.001);
      keep(mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.004, 32), felt, c.x, c.y + 0.002, c.z, false));
      const g = keep(mesh(cup, glass, c.x, c.y + 0.004, c.z, false)); noAO.push(g);
      if (fill) { const d = keep(mesh(new THREE.CylinderGeometry(0.031, 0.03, 0.09 * fill, 32), drink, c.x, c.y + 0.012 + 0.045 * fill, c.z, false)); noAO.push(d); }
    }
  }
  // 블렌더 Cycles로 구운 간접광(벽·바닥에서 튕겨 퍼지는 빛)과 구석 그늘을 두 번째 UV(uv1)로 붙임. 굽는 법은 model/bake/README.md
  // 구운 빛이 바닥 밝기를 맡으므로, 고르게 밝히던 반사 조명(env)과 하늘빛(hemi)은 실내에서 낮춤
  {
    const tl = new THREE.TextureLoader(), lt = (f, srgb) => { const t = tl.load(new URL(`assets/models/${f}`, import.meta.url).href); t.flipY = false; t.channel = 1; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
    const LM = lt('shop_lm.webp', true), AO = lt('shop_ao.webp', false), done = new Set();
    shop.traverse((o) => {
      if (!o.isMesh || !o.geometry.attributes.uv1 || done.has(o.material)) return; done.add(o.material);
      Object.assign(o.material, { lightMap: LM, lightMapIntensity: o.material.userData.lmTop ? X.lmI * 0.3 : X.lmI, aoMap: AO, aoMapIntensity: 0.85 }); o.material.needsUpdate = true;   // 카운터 윗면은 구운 간접광을 줄여 위에서 떨어지는 빛 웅덩이가 보이게
      X.lmMats.push(o.material);
    });
  }
  if (innerPanel) innerPanel.material = Object.assign(innerPanel.material.clone(), { lightMap: null, aoMap: null });   // 구운 빛용 두 번째 UV가 없는 판이라 구운 빛은 빼고 씀
  const glbDoor = shop.getObjectByName('door');
  glbDoor.visible = false;   // 2026-12-03 나무 문 대신 실사처럼 짙은 알루미늄 틀의 유리문(왼쪽 경첩, 안으로 열림)
  {
    const alu = new THREE.MeshStandardMaterial({ color: 0x121314, roughness: 0.45, metalness: 0.5, envMapIntensity: 0.3 });
    const gl = new THREE.MeshStandardMaterial({ color: 0x0b0a09, transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0.2, envMapIntensity: 0.35, depthWrite: false });
    const w = D.x1 - D.x0 - 0.01, h = D.leaf - 0.01, t = 0.06, part = (bw, bh, x, y, m, d = 0.045) => { const o = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, d), m); o.position.set(x, y, 0); o.castShadow = m === alu; door.add(o); return o; };
    part(t, h, t / 2, h / 2, alu); part(t, h, w - t / 2, h / 2, alu); part(w, t, w / 2, h - t / 2, alu); part(w, 0.12, w / 2, 0.06, alu);   // 틀(아래는 넓은 걸레판)
    noAO.push(part(w - 2 * t, h - t - 0.12, w / 2, 0.12 + (h - t - 0.12) / 2, gl, 0.01));
    part(0.025, 0.9, w - 0.12, 1.05, M.brass, 0.03).position.z = 0.06;                             // 세로 손잡이
    door.position.z = ROOM.z1 + 0.22;
  }
  // 2026-12-03 렉 줄이기: 코드로 만든 움직이지 않는 상자·원기둥(띠, 의자, 가게 앞 소품, 창 너머 소품)을 재질별로 한 덩어리로 합쳐 그리기 횟수를 줄임
  {
    const groups = new Map(), drop = [];
    shop.updateMatrixWorld(true);
    for (const o of [...shop.children]) {
      if (!o.isMesh || o.name || o.material.transparent || noAO.includes(o) || o.geometry.attributes.uv1 || !o.visible || o.material.onBeforeCompile?.toString().includes('uCubK')) continue;
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      g.applyMatrix4(o.matrixWorld);
      const key = o.material.uuid + (o.castShadow ? 's' : '');
      if (!groups.has(key)) groups.set(key, { m: o.material, cast: o.castShadow, list: [] });
      groups.get(key).list.push(g); drop.push(o);
    }
    for (const { m, cast, list } of groups.values()) { if (list.length < 2) { drop.splice(drop.findIndex((d) => d.material === m && d.castShadow === cast), 1); continue; } const mm = new THREE.Mesh(mergeGeometries(list), m); mm.castShadow = cast; mm.receiveShadow = true; shop.add(mm); }
    for (const o of drop) o.removeFromParent();
  }
  scene.add(shop);
  sign.position.set(-0.98, 4.0, ROOM.z1 + 0.6); sign.scale.set(2.3, 2.3, 1);   // 2026-12-03 짙은 회색 간판 띠 앞면(실사처럼 왼쪽으로 치우친 가는 글씨)

  // 병: 유리·끈은 병 바닥 기준 좌표 그대로, 코르크는 0.212 높이 기준(코드가 0.212 위에 올림)
  const part = (n, centered) => {
    const o = jarM.getObjectByName(n), m = o.isMesh ? o : o.getObjectByProperty('isMesh', true);
    const T = m.matrixWorld.clone(); if (centered) T.setPosition(0, 0, 0);
    return { g: m.geometry.clone().applyMatrix4(T), mat: m.material };
  };
  // jar.glb: Tripo AI로 만든 병(부품별 생성)을 블렌더에서 크기만 맞추고, 코르크·끈에 Megascans 스캔 재질(Cork, Wound Rope · Fab Standard License)을 입힘(2026-11-28)
  // 선반의 많은 병은 가벼운 _lo, 가까이 보는 다섯 병은 자세한 쪽
  const glass = part('jar_glass'), cork = part('jar_cork', true), twine = part('jar_twine');
  const gLo = part('jar_glass_lo'), cLo = part('jar_cork_lo', true), tLo = part('jar_twine_lo');
  const mm = new THREE.Matrix4();
  glassI.geometry = gLo.g; corkI.geometry = cLo.g; corkI.material = cLo.mat; twineI.geometry = tLo.g; twineI.material = tLo.mat;
  for (let i = 0; i < nJar; i++) { glassI.getMatrixAt(i, mm); twineI.setMatrixAt(i, mm); }
  twineI.instanceMatrix.needsUpdate = true;
  for (let k = 1; k <= 5; k++) {
    const J = jars[k], [, , , tw0, tw1] = J.g.children;
    J.glass.geometry = glass.g; J.cork.geometry = cork.g; J.cork.material = cork.mat;
    tw0.geometry = twine.g; tw0.material = twine.mat; tw0.position.set(0, 0, 0); tw0.rotation.set(0, 0, 0); tw1.visible = false;
    // 2026-12-03 실사 병: 코르크는 구멍마다 그늘이 깊고 옆면이 어두움, 끈은 짙은 회갈색
    if (!cork.mat.userData.deep) { cork.mat.userData.deep = true; cork.mat.color.multiplyScalar(0.62); if (cork.mat.normalScale) cork.mat.normalScale.setScalar(2.4); cork.mat.roughness = 0.95; if (cork.mat.aoMapIntensity != null) cork.mat.aoMapIntensity = 1.5; }
    if (!twine.mat.userData.deep) { twine.mat.userData.deep = true; twine.mat.color.multiplyScalar(0.55); if (twine.mat.normalScale) twine.mat.normalScale.setScalar(1.8); }
  }

  // 내용물: 묶음의 직접 자식 순서를 그대로 씀(touch.js가 순서로 흙덩이·모래·물 재질을 찾음)
  // 재질이 여럿이라 하위 메시로 나뉜 노드는 가장 큰 메시의 geometry·material을 노드에 달아 둠(touch.js가 덩이 크기와 재질을 읽음)
  const flat = (node) => {
    if (node.isMesh) return node;
    const ms = []; node.traverse((o) => { if (o.isMesh) ms.push(o); });
    const big = ms.sort((a, b) => b.geometry.attributes.position.count - a.geometry.attributes.position.count)[0];
    node.geometry = big.geometry; node.material = big.material;
    return node;
  };
  [[1, 'k1_wave'], [2, 'k2_blanket'], [4, 'k4_moss'], [5, 'k5_moon']].forEach(([k, n]) => {
    const J = jars[k], kids = cont.getObjectByName(n).children.slice().map(flat);
    J.inner.clear(); J.mats.length = 0;
    kids.forEach((o) => {
      J.inner.add(o);
      o.traverse((m) => {
        if (!m.isMesh) return;
        m.castShadow = true; m.userData.kind = k;
        const t = m.material;                                                         // 코드 재질처럼 같은 색으로 스스로 조금 밝아짐(인식할 때 더 밝아짐)
        if (!t.userData.dim) {   // 2026-12-03 내용물이 램프 아래에서 희뿌옇게 떠서 한 단계 어둡게(실사: 짙은 파랑, 회색 모래) + 병 속이라 둥근 명암
          t.userData.dim = true; if (/sand/.test(m.name)) t.color.multiply(new THREE.Color(0.21, 0.2, 0.185)); else t.color.multiplyScalar(/water/.test(m.name) ? 0.2 : 0.7);   // 모래는 실사처럼 회색 기   // 2026-12-03 실사 병을 재서 맞춤: 파랑은 아주 짙게(밝기 35~48), 모래는 가운데 110 정도
          const grainy = /sand/.test(m.name) ? 1 : /water/.test(m.name) ? 0.5 : 0;   // 실사 모래: 회색 알갱이 사이 검은 알갱이·흰 알갱이가 촘촘, 파랑도 고운 결
          if (/water/.test(m.name) && t.map) { t.map = null; t.color.multiplyScalar(0.55); }   // 물 그림의 세로 결이 실사에 없는 세로 줄로 보여서 그림은 빼고 고른 색만(밝기는 재서 맞춤)
          t.onBeforeCompile = (sh) => {
            sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
varying vec3 vCp; varying vec3 vRN;`).replace('#include <begin_vertex>', `#include <begin_vertex>
vCp = position; vRN = normalize(normalMatrix * normalize(vec3(position.x, 0.0001, position.z)));`);
            sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vCp; varying vec3 vRN;
float gH(vec3 p){ return fract(sin(dot(floor(p), vec3(127.1, 311.7, 74.7))) * 43758.5453); }`).replace('#include <opaque_fragment>', `#include <opaque_fragment>
            vec3 nV = normalize(vRN); float rim = abs(dot(nV, normalize(vViewPosition)));   // 면이 각진 모델이라 면 방향 대신 병 축에서 바깥으로 향하는 매끈한 방향으로 재야 세로 줄이 안 생김
            float key = smoothstep(-.7, .8, dot(nV, normalize(vec3(-.65, .45, .6))));
            gl_FragColor.rgb *= mix(.3, 1., smoothstep(.0, .8, rim)) * mix(.85, 1.05, key);   // 양쪽 가장자리가 같이 어두워지는 둥근 명암(실사를 재서 맞춤)
            float g1 = gH(vCp * 850.), g2 = gH(vCp * 600. + 17.);
            gl_FragColor.rgb *= 1. + ${grainy.toFixed(2)} * (step(.84, g1) * -.78 + step(.92, g2) * .65 + (g1 - .5) * .16);   // 알갱이: 검은 알 14%, 흰 알 7%, 나머지 살짝 얼룩
            gl_FragColor.rgb *= mix(.72, 1., smoothstep(.0, .03, vCp.y));`);   // 병 바닥 두꺼운 유리 아래는 그늘
          };
          t.needsUpdate = true;
        }
        t.emissive = t.color.clone().multiplyScalar(0.025); if (t.map) t.emissiveMap = t.map;   // 평소엔 거의 안 빛나게(플라스틱처럼 납작해 보였음), 인식할 때만 밝아짐
        if (!J.mats.includes(t)) J.mats.push(t);
      });
    });
  });
}

// 2026-12-03 병 유리에 가게의 실제 빛이 비치게: 선반 받침 자리와 기계 자리에서 가게를 한 번씩 둘러 찍어(큐브 카메라) 유리 반사로 씀.
// 기본 환경(RoomEnvironment)은 회색 상자 방이라 유리에 등불·병 벽이 안 비쳤음
// 2026-12-07 아래 둘러 찍기가 가게 전체를 처음 그리는 순간이라, 재질 34종의 셰이더를 여기서 한꺼번에 기다리며 화면이 7초쯤 통째로 멈췄음.
// 찍기 전에 그래픽 드라이버가 뒤에서 컴파일하게 맡기고 기다림(그동안 화면의 글·움직임은 멈추지 않음). 20초가 지나면 그냥 진행
const precompile = () => {
  renderer.setRenderTarget(composer.readBuffer);        // 실제로 그리는 조건(후처리 버퍼)과 같게 맞춰 컴파일. 둘러 찍는 버퍼도 같은 조건
  const done = renderer.compileAsync(scene, camera).catch(() => {});
  renderer.setRenderTarget(null);
  return Promise.race([done, new Promise((r) => setTimeout(r, 20000))]);
};
await precompile();
const envJar = (() => {
  const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType }), cc = new THREE.CubeCamera(0.03, 30, rt), pm = new THREE.PMREMGenerator(renderer);
  // 사진가가 유리병을 찍을 때 옆에 세우는 길쭉한 조명판처럼: 반사에만 보이는(카메라엔 안 보이는, 5번 층) 따뜻한 세로 띠를 병 앞 왼쪽 위에 둠 → 유리 가장자리에 긴 하이라이트
  const stripM = (k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.86, 0.68).multiplyScalar(k), side: THREE.DoubleSide });
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 1.4), stripM(0.6)), strip2 = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 1.2), stripM(0.4));   // 왼쪽 큰 띠 + 오른쪽 작은 띠
  strip.layers.set(5); strip2.layers.set(5); scene.add(strip, strip2);
  cc.children.forEach((c) => c.layers.enable(5));
  const shot = (p, from) => {
    const hid = [1, 2, 3, 4, 5].map((k) => [jars[k].g, jars[k].g.visible]); hid.forEach(([g]) => { g.visible = false; });
    strip.position.copy(p).add(from); strip.lookAt(p); strip2.position.copy(p).add(new THREE.Vector3(-from.x * 0.8, from.y, from.z)); strip2.lookAt(p);
    const k0 = CUB.value; CUB.value = 0.35; cc.position.copy(p); cc.update(renderer, scene); CUB.value = k0; hid.forEach(([g, v]) => { g.visible = v; });
    return pm.fromCubemap(rt.texture).texture;
  };
  const env = { shelf: shot(SPOT.clone().setY(PL_H + 0.12), new THREE.Vector3(-0.75, 0.3, 0.3)), seat: shot(wells[0].dock.clone().setY(TOP + 0.12), new THREE.Vector3(-0.75, 0.45, -0.2)) };
  strip.visible = strip2.visible = false;
  return env;
})();
glassPick.envMap = envJar.shelf;
// 2026-12-03 유리병 명암(두 유리 공통): 램프 쪽(왼쪽) 가장자리에 세로로 긴 밝은 줄, 반대쪽(오른쪽) 가장자리는 두꺼운 유리라 짙게,
// 바닥 두꺼운 유리는 짙은 고리, 어깨(목 아래 둥근 곳)에 짧은 반사
const jarShade = (sh, thin) => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
varying float vJy; varying vec3 vJN;`).replace('#include <begin_vertex>', `#include <begin_vertex>
vJy = position.y; vJN = normalize(normalMatrix * normalize(vec3(position.x, 0.0001, position.z)));`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying float vJy; varying vec3 vJN;`).replace('#include <opaque_fragment>', `#include <opaque_fragment>
    vec3 nJ = normalize(vJN); float fJ = pow(1. - abs(dot(nJ, normalize(vViewPosition))), 1.6);
    float lit = smoothstep(.88, .985, -nJ.x) * smoothstep(.35, .7, fJ), dark = smoothstep(.15, .9, nJ.x) * smoothstep(.05, .45, fJ);
    float lit2 = smoothstep(.5, .58, -nJ.x) * (1. - smoothstep(.62, .7, -nJ.x)), shade = smoothstep(-.1, .8, nJ.x);   // 안쪽 둘째 반사 줄, 오른쪽 절반 전체 그늘   // 밝은 줄은 왼쪽 끝에 가늘게, 오른쪽 끝은 짙게
    float base = 1. - smoothstep(.006, .03, vJy), shoulder = smoothstep(.15, .17, vJy) * (1. - smoothstep(.175, .19, vJy)) * smoothstep(.2, .7, -nJ.x + .3);
    vec3 warm = vec3(1., .9, .74);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * .2, clamp(fJ * .9 + base * .85, 0., 1.)) + warm * (shoulder * .2 + smoothstep(.93, .995, fJ) * .28);   // 맨 가장자리에만 가는 밝은 선(실사 유리 두께)   // 실사: 유리는 거의 안 보이고 양쪽 가장자리만 짙게, 번쩍이는 띠 없음
    ${thin ? 'gl_FragColor.a = clamp(gl_FragColor.a + lit * .7 + lit2 * .2 + dark * .85 + shade * .25 + base * .65 + shoulder * .4, 0., 1.);' : ''}`);
};
// 2026-12-03 병 자체의 명암: 기계 자리에서는 투과(뒤를 한 번 그려 비춰 보이는 방식)가 작은 병 속을 뭉개 희뿌옇게 만들어,
// 속은 그대로 보이고 유리는 가장자리만 짙게 보이는 얇은 유리로 바꿈. 빛 쪽(왼쪽 위)은 반사가 밝고, 반대쪽 가장자리는 유리 두께가 짙은 선으로 보이게
const glassThin = new THREE.MeshPhysicalMaterial({ color: 0xf4f7f2, roughness: 0.02, metalness: 0, transparent: true, depthWrite: false, envMapIntensity: 0.6, specularIntensity: 0.6, clearcoat: 0.3, clearcoatRoughness: 0.05 });
glassThin.onBeforeCompile = (sh) => {
  jarShade(sh, true);
  sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>
    float fr = pow(1. - abs(dot(normal, normalize(vViewPosition))), 2.2);
    float lum = dot(outgoingLight, vec3(.333));
    vec3 edge = vec3(.16, .19, .17);                                                    // 가장자리: 두꺼운 유리가 짙은 청록 선으로
    gl_FragColor.rgb = mix(outgoingLight, edge + outgoingLight * .6, smoothstep(.45, .95, fr) * (1. - smoothstep(.5, 1.2, lum)));
    gl_FragColor.a = clamp(mix(.02, .55, fr) + smoothstep(1.1, 2.4, lum) * .7, 0., 1.);`);   // 정면은 거의 비침, 아주 밝은 반사만 맺힘
};
glassThin.envMap = envJar.seat;
glassPick.onBeforeCompile = (sh) => jarShade(sh, false); glassPick.needsUpdate = true;
// 인식할 때 병을 따라 올라가는 빛 띠
const scanMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.8, 0.55).multiplyScalar(2.4), transparent: true, opacity: 0 });
const scan = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.003, 6, 48), scanMat);
scan.rotation.x = Math.PI / 2;
scene.add(scan);

// ---------- 카메라 자리 ----------
const W0 = wells[0];
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const dockTop = () => W0.dock.clone().setY(TOP + 0.036);
const POSE = {
  hero: { p: V(-1.55, 1.76, 13.06), t: V(-0.31, 1.82, 4.22) },   // 2026-12-03 첫 화면 실사(img/store/hero.webp)의 창 모서리로 역산한 자리(왼쪽에서 비스듬히)
  front: { p: V(-0.29, 1.86, 11.9), t: V(-0.3, 1.82, 4.22), roll: -0.022 },   // 2026-12-03 실사 사진의 창 모서리 8곳으로 카메라를 역산(solvePnP): 자리·높이·살짝 기운 각도까지   // 2026-12-03 실사 가게 앞처럼 정면에서, 간판 띠·두 창·문이 한 화면에   // 문과 간판, 창 한쪽이 함께 보이는 거리(문짝만 꽉 차면 밋밋함)
  hall: { p: V(-0.1, 2.0, 3.75), t: V(-1.7, 1.0, -3.4) },   // 2026-12-03 홀 실사(img/store/hall.webp)와 같은 구도: 문 쪽 뒤에서 왼쪽 벽·선반·카운터를 함께
  shelf: { p: V(DISP.x, PL_H + 0.195, DISP.z + 0.87), t: V(DISP.x, PL_H + 0.1, DISP.z) },   // 좁은 화각(30도)에 맞춰 0.64m → 0.87m로 물러섬   // 받침 위 병 하나가 화면 가운데에 크게
  seat: { p: V(W0.c.x + 0.1, 1.8, W0.c.z + 1.2), t: V(W0.c.x - 0.02, TOP - 0.05, W0.c.z + 0.1) },
  // 넓은 화면에서는 왼쪽 안내판을 피해 홈을 오른쪽으로 비켜 놓음
  get touch() { const k = camera.aspect > 1 ? 1 : 0; return { p: V(W0.c.x - 0.1 * k, 1.58, W0.c.z + 0.6), t: V(W0.c.x - 0.17 * k, TOP - 0.1, W0.c.z) }; },
  swap: { p: V(W0.c.x + 0.05, 1.85, W0.c.z + 1.3), t: V(W0.c.x - 0.05, TOP - 0.05, W0.c.z + 0.12) },
};

const cam = { p: POSE.hero.p.clone(), t: POSE.hero.t.clone() };
const pointer = { x: 0, y: 0 };
const focus = { d: 1, want: 1, t: 0, aim: false };
addEventListener('pointermove', (e) => { pointer.x = e.clientX / innerWidth - 0.5; pointer.y = e.clientY / innerHeight - 0.5; focus.aim = true; }, { passive: true });
// 마우스가 가리키는 물체까지의 깊이(카메라 앞 방향 거리). 숨긴 것과 userData.noFocus가 붙은 것(화면 덮개, 하늘, 셰이더로만 모양을 만드는 바닥)은 건너뜀.
// 아무것도 안 맞으면 X.focusY 높이의 바닥판, 그것도 없으면 멀리(40m)
const fRay = new THREE.Raycaster(), fNdc = new THREE.Vector2(), fPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), fHit = new THREE.Vector3();
const seen = (o) => { for (; o; o = o.parent) if (!o.visible || o.userData.noFocus) return false; return true; };
function aimFocus() {
  fNdc.set(pointer.x * 2, -pointer.y * 2); fRay.setFromCamera(fNdc, camera);
  let p = fRay.intersectObjects(scene.children, true).find((h) => h.object.isMesh && seen(h.object))?.point;
  if (!p && X.focusY != null) { fPlane.constant = -X.focusY; p = fRay.ray.intersectPlane(fPlane, fHit); }
  return p ? Math.max(0.05, -fHit.copy(p).applyMatrix4(camera.matrixWorldInverse).z) : 40;
}

// ---------- 시간에 따른 움직임 ----------
const io = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
let tweens = [];
function tween(dur, fn, ease = io) {
  return new Promise((res) => tweens.push({ t: 0, dur, fn, ease, res }));
}
function stopTweens() { tweens.forEach((tw) => tw.res()); tweens = []; }
const DOORWAY = [V((D.x0 + D.x1) / 2, 1.62, ROOM.z1 + 1.0), V((D.x0 + D.x1) / 2, 1.7, ROOM.z1 - 0.7)];
function camVia(via, pose, dur) {
  const t0 = cam.t.clone(), c = new THREE.CatmullRomCurve3([cam.p.clone(), ...via, pose.p.clone()]);
  return tween(dur, (k) => { c.getPoint(k, cam.p); cam.t.lerpVectors(t0, pose.t, k); });
}
function camTo(pose, dur = 1.6) {
  const p0 = cam.p.clone(), t0 = cam.t.clone();
  return tween(dur, (k) => { cam.p.lerpVectors(p0, pose.p, k); cam.t.lerpVectors(t0, pose.t, k); });
}
const lerp = (a, b, k) => a + (b - a) * k;
function setDoor(k) { door.rotation.y = 1.35 * k; }
function fly(obj, to, dur, arc) {
  const a = obj.position.clone(), b = to.clone();
  const m = a.clone().lerp(b, 0.5); m.y = Math.max(a.y, b.y) + arc;
  return tween(dur, (k) => {
    const u = 1 - k;
    obj.position.set(u * u * a.x + 2 * u * k * m.x + k * k * b.x, u * u * a.y + 2 * u * k * m.y + k * k * b.y, u * u * a.z + 2 * u * k * m.z + k * k * b.z);
  });
}
function setDock(f) {
  W0.dockGlow.material.color.setRGB(1, 0.75, 0.45).multiplyScalar(0.25 + 1.6 * f);
  W0.glow.intensity = 0.35 + 0.6 * f;
}
function wellFill(target, dur) {
  const f0 = W0.mat.uniforms.uFill.value;
  return tween(dur, (k) => { W0.mat.uniforms.uFill.value = lerp(f0, target, k); });
}
function recognize() {
  W0.mat.uniforms.uKind.value = kind;
  const base = dockTop();
  onStep(step, 'scan');
  return tween(1.3, (k) => {
    scan.position.set(base.x, base.y + 0.01 + k * 0.23, base.z);
    scanMat.opacity = Math.sin(k * Math.PI);
    setDock(k);
    jars[kind].light.intensity = 0.15 + 0.5 * k;
  }).then(() => { scanMat.opacity = 0; onStep(step, 'known'); });
}
// 상태를 애니메이션 없이 맞춤 (뒤로 가거나 건너뛸 때)
function settle(n) {
  setDoor(n >= 1 ? 1 : 0);
  for (let k = 1; k <= 5; k++) { jars[k].g.position.copy(jars[k].home); jars[k].light.intensity = 0; }
  if (n === 2) jars[kind].g.position.copy(SPOT);
  if (n >= 3) jars[kind].g.position.copy(dockTop());
  W0.mat.uniforms.uKind.value = kind;
  W0.mat.uniforms.uFill.value = n >= 4 ? 1 : 0;
  setDock(n >= 4 ? 1 : 0);
  if (n >= 4) jars[kind].light.intensity = 0.65;
  scanMat.opacity = 0;
}

// ---------- 둘러보기 단계 ----------
// 2026-12-03: 가게 안에서 손 넣기·병 바꾸기는 뺌. 05 인식 다음은 바로 그 병의 풍경(touch/)으로
export const STEPS = [
  { t: '가게 앞', d: '골목 끝, 불 켜진 작은 가게. 간판에는 소문자 mori.' },
  { t: '문을 열고 들어감', d: '둥근 카운터와 벽을 채운 촉감 병들. 자리마다 기계 하나: 병을 올리는 받침과 손이 들어가는 둥근 홈.' },
  { t: '선반에서 병 고르기', d: '병마다 다른 촉감. 마음이 가는 병을 하나 골라 꺼내기.' },
  { t: '기계에 병 올리기', d: '고른 병을 자리 옆 받침에 올림.' },
  { t: '기계가 병을 인식함', d: '받침이 병을 읽고, 홈이 그 병의 촉감으로 천천히 차오름.' },
];
let step = -1, active = false, mode = 'hero';
let touchOn = false, pickOn = false, busy = false;

let seq = 0;   // 단계가 바뀌면 이전 단계에서 기다리던 다음 움직임은 버림(빨리 넘기면 문 여는 카메라가 병 고르기 카메라를 덮어쓰던 문제)
async function enter(n, dir) {
  stopTweens();
  const my = ++seq, live = () => my === seq;
  const from = step;
  step = n;
  busy = false;
  pickOn = n === 2;
  touchOn = n === 5 || n === 6;
  canvas.classList.toggle('touch', touchOn || pickOn);
  onStep(n);
  glassPick.envMap = n >= 3 ? envJar.seat : envJar.shelf;                             // 병이 있는 자리의 반사로
  for (let k = 1; k <= 5; k++) jars[k].glass.material = n >= 3 ? glassThin : glassPick;   // 기계 자리는 얇은 유리(속이 또렷하게)
  const fwd = dir > 0 && n === from + 1;
  const P = [POSE.front, POSE.hall, POSE.shelf, POSE.seat, POSE.seat, POSE.touch, POSE.swap][n];
  if (!fwd) { settle(n); return n === 0 && from === 1 ? camVia([...DOORWAY].reverse(), P, 1.8) : camTo(P, 1.4); }
  if (n === 1) { camTo(POSE.front, 0.8); await tween(1.2, setDoor); return live() && camVia(DOORWAY, POSE.hall, 2.8); }   // 문을 지나 들어감(기둥·벽을 뚫지 않게 문 앞·문 안 두 점을 거침)
  if (n === 2) { camTo(POSE.shelf, 1.8); return fly(jars[kind].g, SPOT, 1.4, 0.15); }
  if (n === 3) {
    const J = jars[kind];
    J.light.intensity = 0.5;
    camTo(POSE.seat, 2.4);
    return fly(J.g, dockTop(), 2.2, 0.5);
  }
  if (n === 4) { await recognize(); return live() && wellFill(1, 2.4); }
  return camTo(P, 1.6);
}

let onStep = () => {}, onHover = () => {};
export function bind(cb, hoverCb) { onStep = cb; if (hoverCb) onHover = hoverCb; }
export function go(n) {
  n = Math.max(0, Math.min(STEPS.length - 1, n));
  if (n !== step) enter(n, n - step);
}
export const getStep = () => step;
// 2026-12-03 실사 영상 대신 3D만 보여 줄 때, 장면 위 버튼·카드를 붙일 3D 자리(문, 병 벽, 받침 위 병, 기계 홈)를 지금 카메라로 화면 좌표(px)로 바꿔 줌
const ANCHOR = [V(D.x0 + (D.x1 - D.x0) * 0.5, 1.15, ROOM.z1 + 0.2), V(0.9, 1.75, ROOM.z0 + 0.3), V(SPOT.x, PL_H + 0.12, SPOT.z), V(W0.c.x, TOP, W0.c.z), V(W0.c.x, TOP, W0.c.z)];
const _a = new THREE.Vector3();
export function anchor(n) { const p = ANCHOR[n]; if (!p) return null; _a.copy(p).project(camera); return _a.z > 1 ? null : [(_a.x + 1) / 2 * innerWidth, (1 - _a.y) / 2 * innerHeight]; }
export const getKind = () => kind;
// 선반에서 고르기 (2단계)
export function pick(k) {
  if (step !== 2) return;
  kind = k;
  go(3);
}
// 받침 위 병을 다른 병으로 바꿔 보기 (2단계): 보던 병은 선반 칸으로, 새 병은 받침으로
export async function preview(k) {
  if (step !== 2 || busy || k === kind) return;
  busy = true;
  const old = jars[kind];
  kind = k; onStep(step, 'preview');
  fly(old.g, old.home, 0.7, 0.08);
  await fly(jars[k].g, SPOT, 0.8, 0.1);
  busy = false;
}
// 다른 병으로 바꾸기 (6단계)
export async function swap(k) {
  if (step !== 6 || busy || k === kind) return;
  busy = true;
  const old = jars[kind], J = jars[k];
  wellFill(0, 1.0);
  old.light.intensity = 0;
  setDock(0);
  await fly(old.g, old.home, 1.4, 0.6);
  kind = k;
  J.light.intensity = 0.4;
  await fly(J.g, dockTop(), 1.6, 0.6);
  await recognize();
  await wellFill(1, 2.0);
  busy = false;
}
export function setMode(m) {
  if (m === mode) return;
  mode = m;
  if (m === 'hero') { stopTweens(); step = -1; settle(-1); cam.p.copy(POSE.hero.p); cam.t.copy(POSE.hero.t); canvas.classList.remove('touch'); }
  if (m === 'tour' && step < 0) enter(0, 0);
}
export function setActive(a) { active = a; }
// 촉감 화면에서 돌아올 때: 날아오는 움직임 없이 n단계 자리로 바로(병 k를 받침 위에 올려 둔 채)
export function jump(n, k) {
  if (k) kind = k;
  mode = 'tour'; enter(n, 0); stopTweens();
  const P = [POSE.front, POSE.hall, POSE.shelf, POSE.seat, POSE.seat, POSE.touch, POSE.swap][n];
  cam.p.copy(P.p); cam.t.copy(P.t); camera.position.copy(P.p); camera.lookAt(P.t);
}

// ---------- 포인터: 병 고르기와 홈 누르기 ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
const hand = { on: false, p: new THREE.Vector2(9, 9), amt: 0 };
const handLight = { intensity: 0, position: new THREE.Vector3() };
const jarMeshes = [];
jars.slice(1).forEach((j) => j.g.traverse((o) => { if (o.isMesh) jarMeshes.push(o); }));
let hoverKind = 0;
function aim(e) {
  ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
}
function handAt(e) {
  aim(e);
  const h = ray.intersectObject(hitDisc)[0];
  if (!h) return false;
  hand.p.set((h.point.x - W0.c.x) / WELL_R, -(h.point.z - W0.c.z) / WELL_R);
  handLight.position.set(h.point.x, TOP + 0.12, h.point.z);
  return true;
}
function hoverAt(e) {
  aim(e);
  const h = ray.intersectObjects(jarMeshes)[0];
  const k = h ? h.object.userData.kind : 0;
  if (k !== hoverKind) { hoverKind = k; canvas.style.cursor = k ? 'pointer' : ''; }
  onHover(k, e.clientX, e.clientY);
}
canvas.addEventListener('pointerdown', (e) => {
  if (!e.isPrimary) return;   // 2026-12-03 터치 화면: 두 번째 손가락은 무시
  if (pickOn) { hoverAt(e); if (hoverKind === kind) pick(kind); else if (hoverKind) preview(hoverKind); return; }
  if (touchOn && !busy && handAt(e)) { hand.on = true; canvas.setPointerCapture(e.pointerId); onStep(step, 'press'); }
});
canvas.addEventListener('pointermove', (e) => {
  if (pickOn) hoverAt(e);
  else if (touchOn && hand.on) handAt(e);
});
const release = () => { hand.on = false; };
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);

// ---------- 그리기 ----------
// 2026-12-03 선반 앞은 실사 사진처럼 좁은 화각(30도)으로 조금 물러서서 봄: 넓은 화각이면 칸 옆판이 실사보다 두 배로 넓게 보임. 화면 속 병 크기는 그대로
let fov0 = 40; const zoom = { k: 1 }, SHELF_Z = Math.tan(15 * Math.PI / 180) / Math.tan(20 * Math.PI / 180);
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  composer.setSize(w, h);
  bloom.resolution.set(w, h);
  camera.aspect = w / h;
  fov0 = w / h < 0.8 ? 58 : 40; camera.fov = 2 * Math.atan(Math.tan(fov0 * Math.PI / 360) * zoom.k) * 180 / Math.PI;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

const clock = new THREE.Clock();
let time = 0;
// 느린 컴퓨터에서는 화면 해상도를 한 단계씩 낮춤: 1.5초 넘게 45fps 아래로 떨어지면 0.25씩, 0.75까지
let slow = 0, ssaoOff = false;
function govern(dt) {
  if (document.hidden) return;
  slow = dt > 1 / 45 ? slow + dt : Math.max(0, slow - dt * 0.5);
  const pr = renderer.getPixelRatio();
  if (slow > 1.0 && ssao.enabled && !ssaoOff) { slow = 0; ssaoOff = true; ssao.enabled = false; return; }   // 2026-12-03 느리면 먼저 그늘(SSAO)을 끔: 화면 전체를 한 번 더 그리는 가장 무거운 후처리
  if (slow > 1.5 && pr > 0.75) { slow = 0; renderer.setPixelRatio(Math.max(0.75, pr - 0.25)); composer.setPixelRatio(renderer.getPixelRatio()); dispatchEvent(new Event('resize')); }
}
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.1);
  if (!active || !compiled) return;
  govern(dt);
  update(dt);
  if (tweens.length || shadowFrames > 0) { renderer.shadowMap.needsUpdate = true; shadowFrames = Math.max(0, shadowFrames - 1); }   // 병이 날아가거나 문이 열리는 동안만
  composer.render();
}
// 점검용: 화면이 가려져 프레임이 멈춰 있을 때 시간을 직접 흘려 봄
window.__moriScene = scene; window.__moriCub = CUB; window.__moriCam = camera; window.__moriZoom = zoom;   // 헤드리스 점검용
window.__moriDbg = () => ({ well: ((v) => [Math.round((v.x + 1) / 2 * innerWidth), Math.round((1 - v.y) / 2 * innerHeight)])(W0.c.clone().setY(TOP - 0.1).project(camera)), fill: W0.mat.uniforms.uFill.value, kind: W0.mat.uniforms.uKind.value, tweens: tweens.length, step, mode, active });
window.__moriTick = (sec) => { for (let t = 0; t < sec; t += 0.05) update(0.05); composer.render(); return camera.position.toArray().map((v) => +v.toFixed(2)); };
window.__moriLook = (p, t) => { cam.p.set(...p); cam.t.set(...t); camera.position.copy(cam.p); camera.lookAt(cam.t); composer.render(); };
function update(dt) {
  time += dt;
  for (const tw of tweens.slice()) {
    tw.t += dt;
    const k = Math.min(tw.t / tw.dur, 1);
    tw.fn(tw.ease(k));
    if (k >= 1) { tweens.splice(tweens.indexOf(tw), 1); tw.res(); }
  }
  // 고르는 중에는 손을 댄 병이 살짝 앞으로 나옴
  for (let k = 1; k <= 5; k++) {
    const J = jars[k], want = pickOn && hoverKind === k && k !== kind ? 1 : 0;
    const d = (want - J.lift) * Math.min(1, dt * 8);
    if (Math.abs(d) > 1e-5 && step === 2 && k !== kind) { J.lift += d; J.g.position.z = J.home.z + J.lift * 0.08; J.light.intensity = J.lift * 0.5; }
  }
  hand.amt += ((hand.on ? 1 : 0) - hand.amt) * Math.min(1, dt * (hand.on ? 7 : 1.6));
  W0.mat.uniforms.uHand.value.copy(hand.p);
  W0.mat.uniforms.uPress.value = hand.amt;
  handLight.intensity = hand.amt * 0.5;
  for (const w of wells) w.mat.uniforms.uTime.value = time;
  lens.uniforms.uT.value = time;
  dust.uT.value = time; dust.uPx.value = renderer.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360));
  const fl = 1 + 0.035 * Math.sin(time * 7.3) * Math.sin(time * 2.9) + 0.015 * Math.sin(time * 13.1);   // 등불이 아주 조금씩 흔들림
  pend.intensity = 5 * fl; sconce.intensity = 3 * (1 + 0.03 * Math.sin(time * 5.1 + 1)); spillWin.intensity = spillWin2.intensity = 0.45 * fl;   // 2026-12-03 가게 앞 실사 밝기에 맞춘 값(예전 6, 2.2)
  const sway = X.sway ?? (mode === 'hero' ? 0.45 : touchOn || pickOn ? 0.03 : 0.12);
  const drift = mode === 'hero' ? Math.sin(time * 0.12) * 0.25 : 0;
  camera.position.copy(cam.p).add(V(pointer.x * sway + drift + Math.sin(time * 0.6) * 0.004, -pointer.y * sway * 0.4 + Math.sin(time * 0.9 + 1) * 0.003, 0));   // 손에 든 카메라처럼 아주 작은 숨결
  { const want = step === 0 && mode !== 'hero' ? POSE.front.roll : 0; cam.roll = (cam.roll ?? 0) + (want - (cam.roll ?? 0)) * (1 - Math.exp(-dt * 3)); camera.up.set(cam.roll, 1, 0).normalize(); }   // 가게 앞만 실사처럼 살짝 기움
  camera.lookAt(cam.t);
  { const want = step === 2 ? SHELF_Z : 1; if (Math.abs(zoom.k - want) > 1e-4) { zoom.k += (want - zoom.k) * (1 - Math.exp(-dt * 2.5)); camera.fov = 2 * Math.atan(Math.tan(fov0 * Math.PI / 360) * zoom.k) * 180 / Math.PI; camera.updateProjectionMatrix(); } }
  const fd = camera.position.distanceTo(cam.t);
  bokeh.enabled = dofOn && fd < (skyMode ? 12 : 1.8);   // 가까이 볼 때만 얕은 초점
  if (bokeh.enabled) {                                     // 초점은 마우스가 가리키는 곳(사진기 자동 초점처럼 0.2초쯤에 걸쳐 따라감). 마우스를 안 쓰면 카메라가 바라보는 곳
    const seat = step === 3 || step === 4;                 // 기계 자리: 홈과 그 옆에 놓인 병이 둘 다 또렷하게(실사 사진처럼) 둘 사이에 초점
    if ((focus.t -= dt) <= 0) { focus.t = 0.09; focus.want = focus.aim ? aimFocus() : seat ? (fd + camera.position.distanceTo(dockTop())) / 2 : fd; }
    focus.d += (focus.want - focus.d) * (1 - Math.exp(-dt * 5));
  } else focus.d = focus.want = fd;
  bokeh.uniforms.focus.value = focus.d;
  const seatK = step === 3 || step === 4 ? 0.4 : step === 2 ? 0.45 : 1;   // 기계 자리는 조리개를 조여 초점 깊이를 넓게. 선반 앞도 실사처럼 뒤 선반 병이 알아볼 만큼만 흐리게(2026-12-03)
  bokeh.uniforms.aperture.value = (skyMode ? 0.0045 : 0.009) * seatK; bokeh.uniforms.maxblur.value = skyMode ? 0.0045 : step === 2 ? 0.0022 : 0.0055;
  for (const f of X.hooks) f(dt, time);
}
// ---------- 다른 페이지(touch/)가 이 장면 위에 덧붙일 때 쓰는 손잡이 ----------
// 병 k를 받침에 올려 둔 상태로 바로 맞춤 (애니메이션 없음)
export function place(k) { stopTweens(); kind = k; step = 3; pickOn = touchOn = false; canvas.classList.remove('touch'); settle(3); }
// hooks: 매 프레임 끝에 불림 (dt, time). sway: 숫자를 넣으면 포인터에 따른 카메라 흔들림 크기를 덮어씀
Object.assign(X, { scene, camera, renderer, cam, tween, camTo, jars, TOP, GLSL, dockTop, setDock, setAO, ssao, hooks: [], sway: null });
export { X };
// 2026-12-07 첫 프레임도 셰이더가 다 준비된 뒤에 그림(위 precompile 설명 참고)
let compiled = false;
precompile().then(() => { compiled = true; performance.mark('mori-ready'); });           // 둘러 찍은 뒤에 더해진 재질(병 유리 등)
frame();
