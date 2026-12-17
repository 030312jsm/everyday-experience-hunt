// mori 가게 3D 장면: 첫 화면의 가게 앞 + 05장의 가게 안 둘러보기
import { finishSurfaces, entrance, hangCurtains, laneReflection, windowDisplay, joinery, lampGlass, windowFurniture } from './shop-detail.js';
import * as THREE from 'three';
import { enterShop, atShelf, moveTime } from './store-walk.js';
import { windowPlant, finishBottle } from './shop-cabinet.js';
import { bindLights, circuit, connect, power, switchOn, lightSign } from './shop-lights.js';
export { openShop } from './shop-lights.js';
import { bottleSet } from './shelf-bottles.js';
import { sideDoor, wallSpans, laneShops, teaWindow, doorNotice, workTools, alcoveFinish } from './shop-window.js';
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
performance.mark('mori-code');   // 2026-12-14 코드를 다 받음(app.html이 이것을 보고 연결이 멈췄는지 앎)
// 2026-12-03 가게 앞·창 너머 물건이 '도형'처럼 보이지 않게: 모서리를 살짝 둥글린 상자(빛이 모서리에 가늘게 맺힘)
const RBox = (w, h, d, r = 0.012) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, Math.min(w, h, d) * 0.45));

const $ = (s) => document.querySelector(s);
const X = { lmI: 1.25, lmMats: [] };   // lmI: 구운 간접광 세기. 굽기 배율이 0.066→0.041로 바뀐 만큼(2.0×0.62) 낮춤(2026-11-27 고급 재질로 다시 구움)   // 다른 파일(touch/)과 조율용 손잡이. 아래쪽에서 나머지를 채움
const canvas = $('#gl');
const mobile = matchMedia('(max-width: 760px)').matches;

if (window.moriOpening) await moriOpening.emblem;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.25 : 1.5));   // 2026-12-03 렉 줄이기: 레티나(2배) 화면에서 1.75배로 그리면 후처리까지 화소가 너무 많음
renderer.toneMapping = THREE.AgXToneMapping;             // ACES보다 채도·대비를 덜 과장해 사진에 가까움
renderer.toneMappingExposure = 1.25;   // 2026-12-03 1.05는 너무 어둡고 1.45는 너무 밝다는 의견으로 중간
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;   // 2026-12-03 렉 줄이기: 장면이 거의 멈춰 있어 그림자는 무언가 움직일 때만 다시 그림(frame에서 needsUpdate)
// 2026-12-16 재질을 동시에 준비하지 못하는 환경에선 가벼운 입구도 첫 그리기 전에 먼저 연다.
const serialShaders = !renderer.getContext().getExtension('KHR_parallel_shader_compile');
if (serialShaders) window.moriDoor?.offer?.();
// 같은 작은 등을 10여 번 복제하면 첫 점등 전에 창틀과 유리 재질마다 컴파일 비용이 커진다.
// 그림자 맵이 없는 점광원만 한 반복문으로 순서대로 계산한다. 방향등·그림자·병 재질은 그대로 쓴다.
{
  const chunk=THREE.ShaderChunk;
  const lit=chunk.lights_fragment_begin;
  const first=lit.indexOf('#if ( NUM_POINT_LIGHTS > 0 )');
  const after=lit.indexOf('#if ( NUM_SPOT_LIGHTS > 0 )',first);
  if (first>=0 && after>first) {
    const point=lit.slice(first,after);
    const loop=[
      '#if ( NUM_POINT_LIGHTS >= 8 ) && ( NUM_POINT_LIGHT_SHADOWS == 0 ) && defined( RE_Direct )',
      'for ( int lamp=0; lamp<NUM_POINT_LIGHTS; ++lamp ) {',
      '  getPointLightInfo( pointLights[lamp], geometryPosition, directLight );',
      '  if ( directLight.visible ) {',
      '    RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );',
      '  }',
      '}',
      '#else',point,'#endif',''
    ].join('\n');
    chunk.lights_fragment_begin=lit.slice(0,first)+loop+lit.slice(after);
  }
}
// 광도 변화에는 그림자 지도를 재사용하고, 문짝이 회전할 때만 다시 그린다.
let shadowFrames = 3;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x08070a);
scene.fog = new THREE.Fog(0x08070a, 10, 30);
const camera = new THREE.PerspectiveCamera(40, 1, 0.03, 80);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;

const composer = new EffectComposer(renderer);
// 2026-12-14 계단 현상: 후처리를 거치는 화면에는 위의 antialias가 듣지 않아 액자·선반·네온 글자 가장자리가 게임처럼 톱니로 보였음. 장면을 그리는 버퍼에서 한 화소를 네 번 나눠 섞음(휴대폰은 화소가 촘촘해 그대로)
const soften = (n) => { for (const t of [composer.renderTarget1, composer.renderTarget2]) { t.samples = n; t.dispose(); } };
if (!mobile) soften(4);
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
// 2026-12-12 아주 어두운 모서리에서 AgX의 거듭제곱에 음수가 들어가 주변까지 검게 번지는 현상 방지
const output = new OutputPass();
output.material.fragmentShader = output.material.fragmentShader.replace(/AgXToneMapping\(\s*gl_FragColor.rgb\s*\)/g,
  'max(AgXToneMapping(max(gl_FragColor.rgb,vec3(.0015))),0.)');   // 2026-12-14 짙은 초록(이끼)은 계산한 뒤에도 음수가 나와 돌아온 가게의 홈에 검은 점이 생겼음. r160에는 뒤쪽 자르기가 빠져 있음
composer.addPass(output);
// 렌즈: 가장자리가 살짝 어두워지고(비네트), 아주 옅은 필름 알갱이가 흐름
const lens = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uCool: { value: 1 }, uInterior: {value:0}, uShelf: {value:0}, uTable: {value:0} },
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `uniform sampler2D tDiffuse;uniform float uT,uCool,uInterior,uShelf,uTable;varying vec2 vUv;
    float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    vec3 filmSample(vec2 uv) {
      vec3 s = texture2D(tDiffuse,uv).rgb;
      // 2026-12-16 isnan 검사를 생략할 수 있다는 그래픽 드라이버 경고가 발생함. 지수부가 전부 1인 채널만 대체.
      uvec3 exponent = floatBitsToUint(s) & uvec3(0x7f800000u);
      return mix(s,vec3(.026,.016,.012),equal(exponent,uvec3(0x7f800000u)));
    }
    void main(){vec4 c=vec4(filmSample(vUv),1.);vec2 d=vUv-.5;c.rgb*=1.-.32*smoothstep(.25,.85,dot(d,d)*2.2);
      vec2 o=d*dot(d,d)*mix(.0032,.0014,uInterior);float vg=1.-.32*smoothstep(.25,.85,dot(d,d)*2.2);c.r=filmSample(vUv+o).r*vg;c.b=filmSample(vUv-o).b*vg;   // 화면 가장자리의 옅은 색 번짐(렌즈)
      // 2026-12-12 먼 선반과 조명 끝에서 계단이 보이지 않게 센서 한 화소 안에서 빛을 섞음
      if (uInterior > .001) {
        vec2 dx = vec2(.58) / vec2(textureSize(tDiffuse,0));
        vec3 avg = (filmSample(vUv+dx) + filmSample(vUv-dx)
          + filmSample(vUv+vec2(-dx.x,dx.y)) + filmSample(vUv+vec2(dx.x,-dx.y))) * (.25*vg);
        c.rgb = mix(c.rgb,avg,.29*uInterior);
      }
      float l=dot(c.rgb,vec3(.299,.587,.114));
      c.rgb=mix(c.rgb*mix(vec3(1.),vec3(.94,.99,1.08),uCool),c.rgb*vec3(1.05,1.,.93),smoothstep(.06,.55,l));   // 그늘은 차갑게, 밝은 곳은 따뜻하게
      c.rgb=mix(vec3(l),c.rgb,1.06);
      // 선반에 다가갈 때 밝은 무채색에만 은은한 전구색을 남긴다. 유리와 내용물 재질은 그대로 둔다.
      float neutral = 1.-smoothstep(.081,.235,max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b)));
      float light = uShelf*neutral*smoothstep(.43,.765,l);
      c.rgb *= 1.+vec3(.071,-.016,-.144)*light;
      // 2026-12-17 fill_wave의 원목 반사처럼 정면의 등은 남겨 두고 비스듬히 보이는 양옆의 노출만 낮춘다.
      if (uTable>.0001) {
        float wing=smoothstep(.091,.401,abs(d.x-.041)+.23*abs(d.y));
        vec3 wood=mix(vec3(1.026,.99,.924),vec3(.776,.709,.633),wing);
        float streak=1.-smoothstep(.012,.163,abs(d.x-.047));
        wood+=vec3(.224,.203,.178)*streak*smoothstep(.091,.27,-d.y)*smoothstep(.24,.665,l);
        c.rgb=mix(c.rgb,max(vec3(.0),c.rgb*wood-vec3(.024)*(1.-smoothstep(.16,.6,l))),uTable);
      }
      c.rgb=c.rgb/(1.+max(c.rgb-.8,0.)*.9);   // 밝은 곳은 필름처럼 부드럽게 눌림(하얗게 날아가지 않게)
      c.rgb=c.rgb*.965+vec3(.02,.018,.016);   // 가장 어두운 곳도 완전한 검정이 아니라 살짝 뜬 검정(필름 인화)
      float g=mix(.022,.015,uInterior)*(1.-clamp(abs(l-.42)*1.6,0.,.7));   // 입자는 중간 밝기에서 가장 많이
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
  // 2026-12-12 선반 전용 유리는 안쪽 벽의 반사와 어깨, 바닥의 두께를 따로 표현. 체험용 다섯 병과 분리
  glass: (() => {
    const m = new THREE.MeshStandardMaterial({ color: 0x483c32, roughness: 0.19, transparent: true, depthWrite: false, envMapIntensity: 0.36 });
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = 'varying vec3 vBottle;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvBottle = position;');
      sh.fragmentShader = 'varying vec3 vBottle;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `
        vec3 viewDir = normalize(vViewPosition);
        vec3 refl = reflect(-viewDir, normal);
        float fres = pow(1.0 - clamp(dot(normal, viewDir), 0.0, 1.0), 1.5);
        float thick = max(1.0 - smoothstep(.008,.022,vBottle.y),smoothstep(.154,.188,vBottle.y));
        float softbox = exp(-pow(abs(refl.x + .72) * 6.,2.)) * smoothstep(.0,.6,refl.z);
        float led = smoothstep(.72,.98,refl.y) * smoothstep(.10,.17,vBottle.y);
        float band = smoothstep(.006,.046,vBottle.y)*(1.-smoothstep(.11,.16,vBottle.y));
        float strip=exp(-pow(abs(refl.x-.56)*13.,2.))*smoothstep(.0,.42,refl.z);
        float arc = exp(-pow(abs(refl.y-.72)*14.,2.))*smoothstep(.16,.72,refl.z);
        // 2026-12-12 유리의 반사 띠를 선반에 가려지는 높이와 보는 각도에 맞춤
        float breakup=.37+.63*smoothstep(.03,.17,vBottle.y);
        float glint=(softbox*(.062+.09*band)+strip*(.061+.12*band))*breakup+led*.24+arc*.38;
        glint+=.19*exp(-pow(abs(vBottle.y-.014)*215.,2.))*max(0.,refl.z);
        float edgeSpot=exp(-pow(abs(refl.x+.772)*27.,2.))*smoothstep(.23,.45,refl.z);
        float brow=exp(-abs(vBottle.y-.164)*174.)*smoothstep(.12,.71,refl.z);
        float cap=exp(-abs(vBottle.y-.192)*410.);
        glint+=.318*edgeSpot*(.26+.74*band)+.192*brow+.2*cap;
        outgoingLight=outgoingLight*.44+vec3(.95,.846,.673)*glint*1.23;
        diffuseColor.a = min(.945, .32 + .63 * fres + .34 * thick + glint);
        #include <opaque_fragment>`);
    };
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
  const frame = new THREE.Mesh(RBox(0.62, 1.12, 0.03,.004), M.oakDark);
  frame.position.z = 0.015;
  const p = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 1.06), new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.10, roughness: 0.82 }));
  p.position.z = 0.032;
  // 2026-12-12 액자 턱을 종이보다 앞으로 빼고 안쪽에 미색 여백을 둠
  const mat = new THREE.Mesh(new THREE.PlaneGeometry(.582,1.082), new THREE.MeshStandardMaterial({color:0xc7af85,roughness:.96}));
  mat.position.z = .034; p.position.z = .038;
  p.scale.set(.96,.96,1);
  const profile = [];
  for (const side of [-1,1]) {
    profile.push(RBox(.022,1.126,.042,.003).translate(side*.3,0,.026));
    profile.push(RBox(.584,.022,.042,.003).translate(0,side*.55,.026));
  }
  const edges = new THREE.Mesh(mergeGeometries(profile),M.oakDark);
  edges.castShadow = true;
  g.add(frame,mat,p,edges);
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
const doorGleam = { value: 0 };
let swingCard = null, teaPhase = null;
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
// 2026-12-12 간판의 둥근 모서리와 옆면에 빛이 맺히도록 가는 금속 글자를 곡선으로 제작
const strokes = [];
function signStroke(points) {
  const path = new THREE.CatmullRomCurve3(points.map(([x, y]) => new THREE.Vector3(x, y, 0)));
  strokes.push(new THREE.TubeGeometry(path, points.length * 5, 0.011, 8, false));
}
for (const x of [-0.57, -0.4, 0.18, 0.405]) signStroke([[x, 0], [x, 0.245]]);
for (const x of [-0.57, -0.4]) signStroke([[x, 0.16], [x + 0.027, 0.221], [x + 0.085, 0.245], [x + 0.15, 0.218], [x + 0.17, 0.15], [x + 0.17, 0]]);
strokes.push(new THREE.TorusGeometry(0.122, 0.011, 8, 48).translate(-0.023, 0.122, 0));
signStroke([[0.18, 0.14], [0.21, 0.213], [0.263, 0.246], [0.315, 0.246]]);
strokes.push(new THREE.SphereGeometry(0.020, 16, 10).translate(0.405, 0.338, 0));
const sign = new THREE.Mesh(mergeGeometries(strokes), new THREE.MeshStandardMaterial({
  color: 0xfff6e3, roughness: 0.32, metalness: 0.28, emissive: 0xfde6bf, emissiveIntensity: 1.77
}));
sign.castShadow = false;
scene.add(sign);
// 창과 문틈에서 보도로 새어 나오는 따뜻한 빛(밤거리에서 가게 안이 실제로 켜져 있는 느낌)
const spillWin = new THREE.PointLight(0xffb072, 1.0, 4.5, 2); spillWin.position.set((W.x0 + W.x1) / 2, 0.45, ROOM.z1 + 1.2);   // 보도 쪽 낮은 곳(창 안을 정면으로 비추지 않게)
const spillDoor = new THREE.PointLight(0xffb072, 0.9, 3, 2); spillDoor.position.set((D.x0 + D.x1) / 2, 1.3, ROOM.z1 + 0.45);
connect(circuit.entry,spillDoor,'intensity',.074);
scene.add(spillDoor);   // 2026-12-03 창 앞 불빛은 유리에 점으로 비쳐 빼고(실사에 없음) 문 앞만 둠
const spillWin2 = new THREE.PointLight(0xffb072, 1.0, 4.5, 2); spillWin2.position.set((W2.x0 + W2.x1) / 2, 0.45, ROOM.z1 + 1.2);   // 오른쪽 큰 창(실사에서 가장 밝음)
const streetFill = new THREE.SpotLight(0xffe4c8, 12, 16, 0.57, 0.9, 1.6);   // 2026-12-03 거리 쪽에서 가게 앞을 고르게 비추는 은은한 빛(실사: 간판·기둥·보도·입간판이 고르게 보임)
streetFill.position.set(-0.6, 3.0, 12); streetFill.target.position.set(-0.6, 0.1, ROOM.z1 + 1.6);   // 낮게: 간판보다 창·기둥·계단을 비춤
const signLight = new THREE.SpotLight(0xffedce, 17, 3.7, 1.05, 1, 1.42);   // 간판 띠 위에서 아래로 쏘는 등(실사: 간판 가운데 위가 가장 밝고 양끝·아래로 어두워짐)
signLight.castShadow = true; signLight.shadow.mapSize.set(1024, 1024); signLight.shadow.bias = -0.0005;   // 간판 띠가 아래 기둥 윗부분을 가림(실사: 띠 밑은 그늘)
signLight.position.set(-.865, 5.24, ROOM.z1 + 0.91); signLight.target.position.set(-.865, 4.16, ROOM.z1 + .56); scene.add(signLight, signLight.target); scene.add(streetFill, streetFill.target);
const sconce = new THREE.PointLight(0xffd2a0, 3, 4, 2);   // 간판 띠를 위에서 은은하게(실사: 띠 위쪽이 밝음). 문 양옆 황동 벽등은 실사에 없어 뺌(2026-12-03)
sconce.position.set(-0.9, 5.4, ROOM.z1 + 1.3);
scene.add(sconce);
connect(circuit.sign,signLight);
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
connect(circuit.near,counterLight,'intensity',.09);
mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.1, 64), M.oak, C.x, TOP + 0.05, C.z);

// ---------- 홈 표면 셰이더 ----------
const GLSL = /* glsl */`
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y);}
float fbm(vec2 p){float v=0.,a=.5;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<int(5.5*viewMatrix[3][3]);i++){v+=a*vnoise(p);p=m*p;a*=.5;}return v;}   // 2026-12-14 되풀이 횟수(5)를 값으로 적음: 상수면 부르는 곳마다 통째로 펼쳐져 셰이더 준비가 길었음(구름 바닥 .95초→.3초, 병 속 .4초→.1초). 그림과 그리는 속도는 같음
vec2 rot(vec2 p,float a){float c=cos(a),s=sin(a);return vec2(c*p.x-s*p.y,s*p.x+c*p.y);}
float sandMask(vec2 p,float t){vec2 q=rot(p,1.7*length(p)-.5);return smoothstep(.44,.62,fbm(q*1.7+vec2(t*.015,0.))+.32*q.x);}
// 1 파도 2 이불 3 구름 4 이끼 5 달 그늘 물결
float field(vec2 p,int k,float t){
  // 2026-12-16 값이 없는 종류도 0에서 시작하도록 한 곳에서 초기화.
  float value=0.;
  if(k==1){vec2 q=rot(p,1.7*length(p)-.5);float s=sandMask(p,t);value=mix(.22*fbm(q*5.+vec2(t*.12,-t*.07)),.55+.06*vnoise(p*150.)+.1*fbm(p*6.),s);}
  else if(k==2){float f=sin(p.x*4.2+2.4*fbm(p*1.4+3.)+.9*sin(p.y*2.6));value=.5+.38*f+.05*fbm(p*9.);}
  else if(k==3){float c=fbm(p*2.1+vec2(0.,t*.012));value=.12+.88*pow(smoothstep(.3,.8,c),.8)+.07*fbm(p*8.+t*.02);}
  else if(k==4){float st=floor((p.y+1.)*1.6)/1.6;value=.32*st+.42*fbm(p*3.)+.22*vnoise(p*36.);}
  else if(k==5){value=.5+.34*sin(p.x*3.2+5.*fbm(p*1.15+vec2(t*.035,0.)))*(.55+.45*fbm(p*2.));}
  return value;
}
float amp(int k){return k==1?.024:k==2?.05:k==3?.075:k==4?.05:k==5?.018:0.;}
float soft(int k){return k==1?.016:k==2?.035:k==3?.06:k==4?.022:k==5?.012:0.;}
`;

// 홈 속 촉감 면에 쓰는 실제 재질 사진(Fab Quixel Megascans): 이끼(0.5m 한 장)와 물결 모래(2m 한 장)
// 2026-12-15 같은 색과 요철을 쓰는 바닥·가구끼리 GPU 텍스처를 공유. 반복 간격을 따로 바꾸는 뒷판만 별도.
const surfaceCache = new Map();
const surfT=(file,color=true,separate=false)=>{
  const key=(color?'color/':'data/')+file;
  if(!separate && surfaceCache.has(key))return surfaceCache.get(key);
  const t=new THREE.TextureLoader().load(new URL(`assets/fab/surf/${file}`,import.meta.url).href);
  t.wrapS=t.wrapT=THREE.RepeatWrapping; t.anisotropy=8;
  if(color)t.colorSpace=THREE.SRGBColorSpace;
  if(!separate)surfaceCache.set(key,t);
  return t;
};
const SURF = { uMossT: { value: surfT('moss_b.jpg') }, uMossNT: { value: surfT('moss_n.jpg', false) }, uSandT: { value: surfT('sand_b.jpg') }, uHoleT: { value: surfT('hole_atlas.jpg') } };   // uHoleT: 실사 '홈이 찬' 사진에서 홈 안쪽만 잘라 편 다섯 병(2026-12-03)
function surfaceMaterial(kind, fill) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...SURF,
      uHall: { value: 1 }, uTime: { value: 0 }, uKind: { value: kind }, uFill: { value: fill },
      uHand: { value: new THREE.Vector2(9, 9) }, uPress: { value: 0 },
    },
    vertexShader: GLSL + /* glsl */`
      uniform float uHall,uTime,uFill,uPress;uniform int uKind;uniform vec2 uHand;
      varying vec2 vP;varying vec3 vW;varying float vH;
      // 2026-12-17 fill_wave와 홈 사진의 비스듬한 물가를 따라 얕은 물이 오간다.
      // z는 홈의 실제 높이. 안쪽에서 올라오는 낮은 마루와 젖은 모래의 경사를 합친다.
      varying vec3 vShallows;
      vec3 shoal(vec2 p,float time){
        float x=p.x;
        float shore=.251-.089*smoothstep(-.91,-.55,x)-.376*smoothstep(-.507,.025,x)
                      -.239*smoothstep(-.16,.54,x)-.217*smoothstep(.563,.87,x);
        float a=fract(time*.143+.013*sin(time*.94)+.037*x+.017*sin(x*5.4)+.077);
        float up=min(a/.337,1.),down=clamp((a-.337)/.663,0.,1.);
        float rise=up*(2.-up),drain=.5+.5*cos(3.141593*down);
        float reach=.91+.075*sin(6.*x+time*.53)+.053*cos(2.3*x-time*.63);
        float rim=1.-smoothstep(.731,.979,length(p));
        float flow=(.288*rise*drain*reach-.143)*rim;
        float d=p.y-shore+flow+.018*sin(x*15.4+2.33+flow*7.)+.009*cos(x*42.2+flow*8.);
        float cap=.158*exp(-abs(d-.054)*25.)*(.81+.38*(1.-up));
        float ripple=.033*sin(33.*d+3.05*time+.9*sin(x*9.-.45*time));
        float h=.412-.20*p.y+cap+ripple*smoothstep(.013,.151,d);
        return vec3(d,flow,h);
      }
      void main(){
        vec2 p=uv*2.-1.;vP=p;
        vShallows=vec3(0.);
        bool inlet=uKind==1 && uHall<.997 && uFill>.001;
        if(inlet)vShallows=shoal(p,uTime);
        float h=inlet?vShallows.z:field(p,uKind,uTime);vH=h;
        vec2 d=p-uHand;float dent=uPress*soft(uKind)*exp(-dot(d,d)/.09);
        vec3 pos=position;pos.z+=(1.-uHall)*uFill*h*amp(uKind)-dent;
        vec4 w=modelMatrix*vec4(pos,1.);vW=w.xyz;
        gl_Position=projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader: GLSL + /* glsl */`
      uniform float uHall,uTime,uFill,uPress;uniform int uKind;uniform vec2 uHand;uniform sampler2D uMossT,uMossNT,uSandT,uHoleT;
      varying vec2 vP;varying vec3 vW;varying float vH;
      // 2026-12-17 홈 안에서도 모래는 고정하고 얕은 물과 포말만 이동한다.
      // 원본 사진에서 먼 바다와 마른 바닥, 금속 안쪽 벽을 남기고, 움직일 폭만 물 깊이로 나눈다.
      varying vec3 vShallows;
      vec3 waveBasin(vec2 p,vec3 photo,float t){
        float r=length(p),d=vShallows.x,flow=vShallows.y;
        float b=d-flow;
        float mask=(1.-smoothstep(.772,.959,r))*smoothstep(-.271,-.105,b)*(1.-smoothstep(.254,.596,b));
        if(mask<.001)return photo;
        vec2 sandUV=vec2(.281+.129*p.x,.226+.105*p.y)+.042*vec2(vnoise(p*17.),vnoise(p*24.));
        vec3 tint=texture2D(uHoleT,vec2(sandUV.x*.2,clamp(sandUV.y,.209,.77))).rgb;
        float grains=texture2D(uSandT,p*.25+.3).g+.132*(vnoise(p*178.)-.5);
        float shine=pow(max(0.,1.-abs(p.x-.293)),7.);
        vec3 sand=mix(vec3(.648,.415,.233),tint,.42)*(.879+.53*grains+.278*shine);
        vec2 v=p+vec2(.022*sin(t*.97+p.y*13.),flow*.67+.027*sin(2.*p.x+t*.76));
        float n=vnoise(v*vec2(16.1,19.2)+.46);
        float cell=vnoise(v*51.4+1.62*n);
        float ridge=1.-smoothstep(.007,.06+.041*n,abs(d-.031));
        float threads=smoothstep(.57,.778,n*.59+cell*.46)*(1.-smoothstep(.024,.49,d));
        float milk=clamp((.346+.49*cell)*ridge+.681*threads,0.,1.);
        float deep=smoothstep(.026,.58,d);
        vec3 sea=mix(sand*.768,mix(vec3(.084,.272,.39),photo,.46),deep);
        sea+=vec3(.14,.12,.096)*smoothstep(.58,.98,cell+.21*n)*(.46+shine);
        sea=mix(sea,vec3(.89,.887,.865),milk);
        sand*=1.-.17*smoothstep(-.159,.008,d)-.212*exp(-abs(d+.012)*67.);
        return mix(photo,mix(sand,sea,smoothstep(-.009,.011,d+.022*(cell-.62))),mask);
      }
      void main(){
        vec2 p=vP;float r=length(p);if(r>.985)discard;
        float t=uTime,h=vH;
        vec3 N=normalize(cross(dFdx(vW),dFdy(vW)));
        if(N.y<0.)N=-N;
        vec3 V=normalize(cameraPosition-vW);
        vec3 L=normalize(vec3(.25,1.,.45));
        vec3 col;float spec=.2,shin=12.;vec3 emi=vec3(0.);
        if(uKind==1){
          vec2 q=rot(p,1.7*r-.5);float s=1.-smoothstep(-.012,.044,vShallows.x);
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
        if(uKind==1 && uHall<.997 && uFill>.001)photo=waveBasin(p,photo,t);
        vec3 c=mix(off,photo*(.92+.16*diff)+s*.35,uFill);
        c*=mix(mix(.88,.45,uFill),1.,smoothstep(1.,.78,r));                                // 빈 홈은 가장자리를 거의 어둡게 하지 않음(어두운 띠가 볼록한 돔처럼 보였음)
        // 2026-12-12 홀에서는 빛이 거의 안 닿는 홈 안쪽이 보이고 가까이 다가가면 원래 풍경이 나타남
        // 빈 홈도 판 두께만큼 파여 있다. 쓰인 자리는 설계된 각 촉감이 그대로 드러난다.
        vec2 seat=vW.xz-.30*vec2(p.x,-p.y);
        float stain=.86+.22*vnoise(vW.xz*27.1)+.12*(vnoise(vW.xz*126.)-.5);
        float underLip=1.-smoothstep(.64,.985,r);
        float wallShade=1.-smoothstep(.53,.968,length(p+vec2(.067,.136)));
        vec3 liner=vec3(.024,.012,.006) * (.12+.88*underLip)*(.32+.68*wallShade)*stain;
        vec2 spot=p-vec2(-.24,.36)+seat*.059;
        float lamp=exp(-dot(spot*vec2(2.2,1.31),spot*vec2(2.2,1.31)));
        liner+=vec3(.015,.008,.003)*lamp*underLip*(.84+.3*stain);
        float cut=.012+fwidth(r);
        float foot=1.-smoothstep(0.,cut,abs(r-.818));
        liner*=1.-.32*foot;
        liner+=vec3(.012,.005,.002)*(1.-smoothstep(0.,cut,abs(r-.842)))*(.63+.34*p.y);
        c=mix(c,liner,uHall);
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
  wells.push({ a, c, surf, mat, dock: dp, dockGlow, glow, on: 0 });
}
const hitDisc = new THREE.Mesh(new THREE.CircleGeometry(WELL_R, 48), new THREE.MeshBasicMaterial({ visible: false }));
hitDisc.rotation.x = -Math.PI / 2;
hitDisc.position.set(wells[0].c.x, TOP - 0.03, wells[0].c.z);
scene.add(hitDisc);

// 2026-12-03 3D 사실감: 기계 자리 위로 떨어지는 따뜻한 빛 웅덩이(뒤쪽 왼편 위에서, 병 그림자가 앞 오른쪽으로 짧게 떨어짐)
{
  const w = wells[0].c, pool = new THREE.SpotLight(0xffb978, 5, 4.5, 0.36, 0.95, 2);
  pool.position.set(w.x - 0.7, ROOM.h - 0.35, w.z - 0.75); pool.target.position.set(w.x + 0.05, TOP, w.z + 0.05);
  pool.castShadow = true; pool.shadow.mapSize.set(1024, 1024); pool.shadow.bias = -0.0003; pool.shadow.normalBias = 0.006; pool.shadow.radius = 4;
  scene.add(pool, pool.target);
  connect(circuit.far,pool,'intensity',.064);
  // 옆 자리 홈 곁의 작은 초(양철 컵·흰 초·불꽃)와 그 둘레만 데우는 빛
  const cp = polar(seatAng(0) + 0.62, R_WELL + 0.02, TOP);
  keep(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.017, 32, 1, true), M.brass, cp.x, TOP + 0.0085, cp.z));
  keep(mesh(new THREE.CylinderGeometry(0.0185, 0.0185, 0.015, 32), new THREE.MeshStandardMaterial({ color: 0xf4eee4, roughness: 0.6, emissive: 0xffb070, emissiveIntensity: 0.25 }), cp.x, TOP + 0.0075, cp.z));
  const flame = keep(mesh(new THREE.SphereGeometry(0.004, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.75, 0.4).multiplyScalar(3) }), cp.x, TOP + 0.024, cp.z, false));
  flame.scale.set(1, 2.2, 1);
  const candle = new THREE.PointLight(0xff9a50, 0.078, 0.5, 2); candle.position.set(cp.x, TOP + 0.04, cp.z); scene.add(candle);
}
// 의자
for (let i = 0; i < SEATS; i++) {
  const p = polar(seatAng(i), 2.45, 0.34);
  mesh(new THREE.CylinderGeometry(0.19, 0.17, 0.68, 40), M.oak, p.x, 0.34, p.z);
}

// 위에서 내리는 빛
const spot = new THREE.SpotLight(0xffdaac, 12.1, 9, 1.12, 0.86, 2);
spot.position.set(C.x - .6, 2.97, C.z - .72);
spot.target.position.copy(C);
spot.castShadow = true;
spot.shadow.mapSize.set(1024, 1024);
spot.shadow.bias = -0.0004; spot.shadow.normalBias = 0.012;
scene.add(spot, spot.target);
connect(circuit.far,spot,'intensity',.05);
const hemi = new THREE.HemisphereLight(0x4a3a2c, 0x120c08, 0.3); scene.add(hemi); X.hemi = hemi;   // 구운 간접광이 들어와서 0.6에서 낮춤
// 천장에서 내려온 작은 등 (창밖에서도 가게 안이 따뜻하게 보이도록)
for (const [x, z] of [[-1.6, 0.2], [-2.6, -2.2], [1.7, -2.6], [2.6, 0.6]]) {
  mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.9, 6), M.dark, x, ROOM.h - 0.45, z, false);
  mesh(new THREE.SphereGeometry(0.07, 20, 12), M.glow, x, ROOM.h - 0.95, z, false);
}
const pend = new THREE.PointLight(0xffb070, 5, 5, 2);
pend.position.set(-2.2, 2.45, .2);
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
  const streak = (id, x, z, w, len, a) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, len).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: a })); m.position.set(x, -0.134, z); scene.add(m); noAO.push(m); connect(id,m.material,'opacity'); };   // 2026-12-03 내린 보도 높이
  streak(circuit.entry,(D.x0 + D.x1) / 2 - 0.25, ROOM.z1 + 1.15, 0.7, 2.0, 0.22);                           // 문틈 불빛
  streak(circuit.linen,(W.x0 + W.x1) / 2, ROOM.z1 + 1.1, 2.4, 1.9, 0.12);                                    // 창에서 새는 불빛
  streak(circuit.tea,(W2.x0 + W2.x1) / 2, ROOM.z1 + 1.1, 3.1, 1.9, 0.14);   // 2026-12-03 마른 보도라 은은하게
  // 2026-12-12 움직인 천장 등의 번짐은 실제 발광체에서만 계산
}

// ---------- 병 선반 ----------
// 2026-12-03 실사 선반(img/store/jar_wave.webp)에 맞춘 칸: 가로가 세로의 1.17배, 화면 속 크기도 실사처럼(칸 폭 35cm), 얇은 판(선반판 1.4cm, 칸막이 2cm)
// 예전 Blender 선반(shelf_1, 40×38cm 칸)은 칸 간격이 고정이라 숨기고 이 격자로 다시 짬(가게 모델을 불러온 뒤)
const SH = { cols: 17, rows: 7, x0: -4, cw: 8 / 17, y0: 0.45, rh: 2.64 / 7, bt: 0.022, dt: 0.026, z: ROOM.z0 + 0.16, d: 0.3 };
// 2026-12-03 실사 선반(img/store/jar_wave.webp)처럼: 칸마다 윗판 밑에 붙은 작은 등이 아래로 비춰, 칸 안쪽 뒤판·옆판·바닥이 위에서부터 환함
// 2026-12-12 선반 119칸에 조명을 각각 추가하지 않고, 칸 안 위치(칸 격자 SH)로 그 등빛을 셰이더에서 계산함(뒤판 위쪽 가운데 둥근 빛, 옆판은 위가 밝고 아래로 어둡게)
const CUB = { value: .87 };   // 2026-12-12 넓어진 칸 안에서 뒷판의 밝은 부분이 과하게 퍼지지 않도록 조절
// 2026-12-14 체험 병 다섯 칸의 등빛 세기(왼쪽부터). .86은 예전 그대로이고, 병에 불이 켜지고 꺼질 때 아래 glow가 바꿈
const BAY = { value: [.86, .86, .86, .86, .86] };
// 2026-12-12 목공 도면과 간접등이 같은 칸 너비를 읽도록 함. 아래에서 위 순서, 중앙 셋째 줄 위는 체험 병 다섯 자리
const bays = [
  [1,2, 2,1, 1,1,1,1,1, 3, 1,2],
  [3, 1,1,1, 2,1,2, 1,2, 1,1,1],
  [1,1,1, 3, 1,1,1,1,1, 1,1,1, 3],
  [2,1, 1,2, 1,1,1,1,1, 2,1, 1,2],
  [1,1,1, 1,1,1, 2,1,2, 1,1,1, 1,1,1],
  [3, 2,1, 1,1,1,1,1, 3, 2,1],
  [1,1,1, 1,1,1, 1,3,1, 1,1,1, 1,1,1]
];
const uprights = [0,3,6,11,14,17];
const archive = new Set(['0/1','0/4','1/5','2/0','2/13','4/5','4/16','5/1','5/10','6/12']);
const pairs = new Set(['1/2','1/12','2/5','2/11','3/1','3/14','4/2','4/7','4/11','5/4','5/15','6/7']);
const grouping = {
  '0/11':.215,'0/12':.062,'0/13':-.15, '1/0':.331,'1/1':.09,'1/2':-.102,
  '1/9':.057,'1/10':-.112, '2/3':.08,'2/4':-.133,
  '2/14':.052,'2/15':-.095,'2/16':-.313, '3/11':-.044,'3/12':-.217,
  '4/6':.144,'4/7':-.008, '4/9':.22,'4/10':.017,
  '5/11':.045,'5/12':-.154, '5/14':.121,'5/15':-.011,
  '6/7':.136,'6/8':.007,'6/9':-.156
};
const spans = new Uint8Array(SH.cols * SH.rows * 4);
const shelves = bays.map((row,j)=>{
  let start=0;
  return row.map(width=>{
    const left=start; start+=width;
    const accent = j===3 && left>=6 && left<11;
    const variation=.84+.154*Math.cos(left*2.13+j*4.67);
    const intensity=accent ? 1 : [.254,.425,.686,.823,.766,.558,.316][j]*variation*(archive.has(j+"/"+left) ? .52:1);
    for(let col=left;col<start;col++) spans.set([left,width,Math.round(intensity*255),accent?255:0],4*(j*SH.cols+col));
    return {left,width};
  });
});
const layout = new THREE.DataTexture(spans,SH.cols,SH.rows);
layout.needsUpdate=true;
// 2026-12-12 진열병과 상자의 실제 위치를 등록하고 뒤판과 선반 위에 각각 퍼지는 그늘을 한 장에 저장
const occluders=[];
const shelfShadow={value:null};
const rising={value:new THREE.Vector3(-10,0,0)};
function cubbyLit(m) {
  m.onBeforeCompile = (sh) => {
    bindLights(sh);
    sh.uniforms.uCubK = CUB; sh.uniforms.uBay = BAY; sh.uniforms.uBays={value:layout}; sh.uniforms.uShelfShadow=shelfShadow; sh.uniforms.uRising=rising;
    sh.vertexShader = `varying vec3 vCW, vCN;
` + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vCW = (modelMatrix * vec4(transformed, 1.)).xyz; vCN = normalize(mat3(modelMatrix) * objectNormal);`);
    sh.fragmentShader = `uniform vec3 uRising; uniform sampler2D uBays, uShelfShadow; uniform float uCubK, uBay[5]; varying vec3 vCW, vCN;
` + sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { float cx = (vCW.x - (${SH.x0.toFixed(3)})) / ${SH.cw.toFixed(3)}, cy = (vCW.y - ${SH.y0.toFixed(3)} + .004) / ${SH.rh.toFixed(3)};   // 칸 바닥 윗면이 정확히 칸 경계라 살짝 올려 어느 칸인지 흔들리지 않게
        float face = step(.5, vCN.z) * step(${(ROOM.z0 + 0.29).toFixed(3)}, vCW.z) * step(vCW.y, ${(SH.y0 + SH.rows * SH.rh + 0.02).toFixed(3)});   // 칸막이·선반판의 앞면: 칸 안 등빛이 닿지 않아 실사처럼 어두운 가는 테두리
        reflectedLight.directDiffuse *= 1. - .5 * face; reflectedLight.indirectDiffuse *= 1. - .5 * face; reflectedLight.indirectSpecular *= 1. - .5 * face;
        if (cy > 0. && cy < ${SH.rows}. && cx > 0. && cx < ${SH.cols}.) {
          vec4 bay=texture2D(uBays,vec2(cx/17.,cy/7.));
          float span=max(1.,floor(bay.g*255.+.5));
          float localX=cx-floor(bay.r*255.+.5);
          float clearance=min(localX,span-localX)*.470588;
          vec3 p=vec3((localX-.5*span)*.470588,fract(cy)*.377143,vCW.z+5.99);
          float edge=smoothstep(.0,.134,clearance);
          // 선반 앞쪽에 숨겨 둔 등은 뒤로 약간 기울어 있다. 칸의 긴 방향으로 퍼지되 귀퉁이까지 닿지 않는다.
          float band=fract(sin(dot(vec2(floor(cx-localX+.5),floor(cy)),vec2(17.831,44.667)))*7123.109);
          float halfWidth=.235294*span-.123-.088*(span-1.);
          float luminaire=clamp(p.x-(band-.5)*.036,-halfWidth,halfWidth)+(band-.5)*.036;
          vec3 d=vec3(luminaire,.336,.158)-p;
          float r=max(.001,length(d));
          float back=1.-smoothstep(.005,.107,p.z);
          float yRatio=fract(cy);
          float lobe=(yRatio-.623+.048*band)/.401;
          float wash=.408+.642*exp(-lobe*lobe);
          float along=exp(-pow(abs(p.x-luminaire)*6.8,2.));
          float falloff=.598+.402*smoothstep(.0,4.49,min(cx,17.-cx));
          float seamAO=(.65+.35*smoothstep(.0,.089,clearance))*(.54+.46*smoothstep(.0,.095,p.y))*(1.-.32*smoothstep(.824,.985,yRatio));
          // 2026-12-16 인접 칸의 오크 측면에서 돌아오는 밝기. 가장자리부터 어두워진다.
          float power=(.686+.314*edge)*bay.b*falloff*1.764*seamAO;
          power*=mix(1.,wash*(.46+.54*along)*(.63+.37*edge),back);
          power*=mix(1.,uBay[clamp(int(cx)-6,0,4)],bay.a);
          float maskY=mix(clamp(p.z/.34,.01,.99),fract(cy),back);
          vec2 atlasUv=vec2(cx/17.,(floor(cy)+maskY)/7.);
          // 2026-12-16 선택한 칸의 접촉 그늘은 굽을 따라오다 들리는 만큼 풀린다.
          float loose=step(abs(vCW.x-uRising.x),.232)*step(3.,cy)*step(cy,3.997);
          float slide=min(.36,uRising.z)*loose;
          atlasUv.y-=slide*(1.-back)/2.38;
          vec2 density=texture2D(uShelfShadow,atlasUv).rg;
          if (loose>.5) {
            density.r*=1.-smoothstep(.012,.192,uRising.z);
            density.g*=(1.-smoothstep(.045,.184,uRising.z))*(1.-.81*smoothstep(0.,.039,uRising.y));
          }
          float transmission=1.-mix(density.g*max(0.,vCN.y),density.r,back);
          power*=transmission;
          reflectedLight.indirectDiffuse*=transmission;
          reflectedLight.directDiffuse*=transmission;
          vec3 warm=mix(vec3(1.,.60,.285),vec3(1.,.69,.392),band);
          warm=mix(warm,vec3(1.,.705,.404),bay.a);
          // 판재의 아래와 모서리는 빛을 받는 면적이 작아지고, 유리 너머 비치는 따뜻한 빛만 남는다.
          float corner=(.713+.287*smoothstep(.0,.068,clearance))*(.738+.262*smoothstep(.0,.055,p.y));
          reflectedLight.indirectDiffuse *= (1. - .60*back)*corner;
          reflectedLight.directDiffuse *= (1. - .65*back)*corner;
          float ndl = max(dot(normalize(vCN), d / r), 0.), cone = smoothstep(-.3, .5, d.y / r);
          reflectedLight.indirectDiffuse *= .913;
          float lightEdge=exp(-pow(abs(p.z-.258)*11.,2.));
          // 2026-12-16 홀 전체가 켜졌을 때 판재에서 돌아오는 빛. 선반 앞턱을 살리고, 다섯 칸만 켜면 잦아든다.
          // 2026-12-17 세 구간의 간접등. 문을 지날 때 밑판과 뒷판, 유리에 맺히는 빛이 함께 오른다.
          float delay=step(6.,cx)*.131+step(11.,cx)*.131;
          float rail=smoothstep(delay,.738+delay,uShopLights.w);
          float roomLight=smoothstep(.385,.87,uCubK)*(.053+.947*rail);
          power*=(.081+.919*rail);
          float woodFill=(1.-.34*back)*(.35+.65*corner)*transmission;
          reflectedLight.indirectDiffuse+=vec3(1.073,.466,.101)*diffuseColor.rgb*woodFill*roomLight*(.36+.581*face);
          power*=1.-roomLight*.024;
          warm*=mix(vec3(1.),vec3(1.179,.994,.683),roomLight);
          reflectedLight.indirectDiffuse+=warm * diffuseColor.rgb * (.047+.076*lightEdge)*(.38+.62*rail) * (1.-back*.537)*corner;
          reflectedLight.directDiffuse += diffuseColor.rgb * warm * power * uCubK * (.191 + .291 * p.y / ${SH.rh.toFixed(3)}) * step(p.z, .3);   // 칸 안에서 튄 빛: 옆판·바닥도 고르게 환함(실사)
          reflectedLight.directDiffuse += diffuseColor.rgb * warm * power * uCubK * ndl * cone / (r + .055) * .578;
          float under = step(vCN.y, -.5) * step(${(SH.rh - SH.bt - 0.02).toFixed(3)}, p.y);   // 칸 천장(윗판 밑면): 바닥에서 튄 빛을 받아 따뜻하게 환함, 등 바로 둘레가 가장 밝음
          reflectedLight.directDiffuse += diffuseColor.rgb * warm * power * uCubK * under * (.53 + 1.16 * exp(-pow(max(abs(p.x) - halfWidth, 0.), 2.) * 400. - pow(abs(p.z - .12), 2.) * 300.));
          // 2026-12-17 병 바닥 바로 아래의 빛만 유리굽이 가린다. 들어 올리면 그 자리에는 등빛이 다시 닿는다.
          if (bay.a>.5 && vCN.y>.0) {
            float radial=length(vec2(p.x,(p.z-.15-slide)*.94));
            float onWood=(1.-.94*smoothstep(.001,.042,uRising.y*loose))*(1.-smoothstep(.012,.14,slide));
            float contact=1.-onWood*vCN.y*(.55*(1.-smoothstep(.064,.081,radial))+.27*(1.-smoothstep(.066,.113,radial)));
            reflectedLight.directDiffuse*=contact;
            reflectedLight.indirectDiffuse*=contact;
            reflectedLight.indirectSpecular*=contact;
          }
        } }`);
  };
  m.customProgramCacheKey = () => 'mori-cubby';
  return m;
}
// 2026-12-12 선반 뒤판은 이어지는 참나무 판으로 마감
const backOak = surfT('oak_b.jpg', true, true); backOak.repeat.set(5.1,1.7);
const backMat = cubbyLit(new THREE.MeshStandardMaterial({map:backOak, color: new THREE.Color(1.26, 1.021, .84), roughness: 0.9, envMapIntensity: 0 }));   // 뒤판: 크림빛 칠한 판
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
    speckle(no ? '#c69f72' : '#b28a5d', 1800)(g, 220, 320);
    g.strokeStyle='rgba(57,28,9,.36)';g.lineWidth=1.76;
    g.beginPath();g.moveTo(10,310);g.lineTo(210,310);g.lineTo(210,56);g.lineTo(166,10);g.lineTo(56,10);g.lineTo(10,56);g.closePath();g.stroke();
    // 2026-12-16 압착 자국과 종이 섬유. 앞과 뒷면의 빛을 분리해 종이 두께가 보인다.
    const ring=g.createRadialGradient(110,40,11,110,40,24);
    ring.addColorStop(0,'rgba(66,27,3,.87)');ring.addColorStop(.39,'rgba(96,48,9,.54)');ring.addColorStop(1,'rgba(133,67,8,0)');
    g.fillStyle=ring;g.fillRect(84,14,52,52);
    g.strokeStyle='rgba(87,45,19,.115)';g.lineWidth=.7;g.beginPath();
    for(let i=0;i<1450;i++){
      const x=110*(1+Math.sin(i*415.16)),y=160*(1+Math.sin(i*8.547+3.41));
      g.moveTo(x,y);g.lineTo(x+Math.cos(i*9.31)*4.2,y+Math.sin(i*1.97)*2.8);
    }
    g.stroke();
    g.fillStyle = '#1a120c'; g.beginPath(); g.arc(110, 40, 11, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#231609';
    if (no) {
      g.font = '500 30px "Cormorant Garamond", serif'; g.fillText('No. ' + no, 26, 112);
      g.font = '600 25px "Noto Serif KR", serif'; lines.forEach((l, i) => g.fillText(l, 23, 162 + i * 36,174));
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

const nCells = SH.cols*SH.rows;
const nJar = nCells+pairs.size;
let extra = nCells;
// 내용물 색: 2026-12-03 실사 선반(img/store/jar_wave.webp)처럼 짙고 진한 색 위주(남색, 짙은 초록, 자주, 숯, 쪽빛, 녹, 청록, 흑갈색), 밝은 것은 황토·모래 둘만
const CONTENT = [0x2a3f86, 0x2f6a3e, 0x7a2a30, 0x4a2e58, 0x2a2622, 0x3a68b0, 0x8f3a22, 0x24676a, 0x5a3a22, 0xa8742e, 0x2e4a20, 0xb89a62];
// 2026-12-12 진열용 병 표본의 윗면을 고르지 않게 하고 병 바닥에 닿는 모서리는 둥글게 처리
const fillGeo = new THREE.LatheGeometry([[.0001,-.06],[.056,-.06],[.065,-.054],[.068,-.04],[.068,.047],[.066,.057],[.039,.061],[.0001,.06]].map(([x,y])=>new THREE.Vector2(x,y)),32);
{
  const pos=fillGeo.attributes.position;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    if(y>.04)pos.setY(i,y+.007*Math.sin(x*67+z*53)+.003*Math.cos(x*112-z*74));
  }
  fillGeo.computeVertexNormals();
}
const fillTex = canvasTex(128, 128, (g, w, h) => {                  // 알갱이 결
  g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) { const v = Math.random() * 255 | 0; g.fillStyle = `rgba(${v},${v},${v},.22)`; g.fillRect(Math.random() * w, Math.random() * h, 1.6, 1.6); }
}, [3, 1]);
const fillMat = new THREE.MeshStandardMaterial({ map: fillTex, bumpMap: fillTex, bumpScale: 0.004, roughness: 0.9, envMapIntensity: 0.1 });
fillMat.onBeforeCompile=sh=>{
  sh.vertexShader='varying vec3 samplePos;\n'+sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nsamplePos=position;');
  sh.fragmentShader='varying vec3 samplePos;\n'+sh.fragmentShader.replace('#include <opaque_fragment>',`
    float topLayer=smoothstep(-.025,.06,samplePos.y);
    vec3 grain=texture2D(map,vMapUv*vec2(1.,2.1)).rgb;
    outgoingLight*=(.53+1.42*topLayer)*(.53+grain);
    outgoingLight+=diffuseColor.rgb*(.085+.43*topLayer)*grain;
    #include <opaque_fragment>`);
};
fillMat.customProgramCacheKey=()=>'mori-stock';
const glassI = new THREE.InstancedMesh(jarGeo, M.glass, nJar);
const fillI = new THREE.InstancedMesh(fillGeo, fillMat, nJar);
const fill2I = new THREE.InstancedMesh(fillGeo, fillMat, nJar);     // 두 겹으로 담긴 병의 윗겹
const corkI = new THREE.InstancedMesh(corkGeo, corkMat, nJar);
const twineI = new THREE.InstancedMesh(twineGeo, twineMat, nJar);
// 2026-12-12 진열용 병의 목과 밑동에 얇은 금속 테를 두르고, 작은 종이표에 실제로 매달리는 끈을 더함
const collar = mergeGeometries([
  new THREE.TorusGeometry(0.076, 0.0024, 5, 28).rotateX(Math.PI / 2).translate(0, 0.011, 0),
  new THREE.TorusGeometry(0.057, 0.0025, 5, 28).rotateX(Math.PI / 2).translate(0, 0.183, 0),
  new THREE.CylinderGeometry(0.002, 0.002, 0.05, 5).rotateX(-0.78).translate(0.028, 0.169, 0.068)
]);
const collarI = new THREE.InstancedMesh(collar, new THREE.MeshStandardMaterial({ color: 0x84603c, metalness: 0.64, roughness: 0.38, envMapIntensity: 0.4 }), nJar);
const tagI = new THREE.InstancedMesh(tagGeo, new THREE.MeshStandardMaterial({ map: tagTex(), roughness: 0.95, side: THREE.DoubleSide }), nJar);
// 병 밑 그늘: 위 띠 조명 아래에서 병이 선반에 붙어 보이게
const shadI = new THREE.InstancedMesh(new THREE.CircleGeometry(0.115, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
  map: canvasTex(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 8, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,.85)'); gr.addColorStop(0.55, 'rgba(0,0,0,.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }),
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), nJar);
noAO.push(shadI);
const cellPos = [], planted=[];
const tmp = new THREE.Object3D(), col = new THREE.Color(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
for (let c = 0, i = 0; c < SH.cols; c++) for (let r = 0; r < SH.rows; r++, i++) {
  const x0 = SH.x0 + c * SH.cw + SH.cw / 2, y = SH.y0 + r * SH.rh;   // Blender 선반의 칸 바닥 윗면이 y0 + r·rh
  cellPos.push(new THREE.Vector3(x0, y, SH.z));
  const key = r+'/'+c;
  if(archive.has(key) || ['0/5','1/15','4/12','6/3','4/13','5/13','6/15'].includes(key)){hideCell(i);continue;}
  if(pairs.has(key)){
    stockJar(i,c,r,x0-.079,y,.84);
    stockJar(extra++,c,r,x0+.083,y,.59);
  } else stockJar(i,c,r,x0,y,1);
}
// 2026-12-12 두 병 칸은 폭에 맞춰 같은 표본의 큰 병과 작은 병을 조금 비켜 둠
function stockJar(i,c,r,x0,y,scale) {
  const rnd = (n) => ((Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1 + 1) % 1;
  const type=rnd(5), S=scale*(type<.27 ? .78:type<.54?1.12:.86+rnd(13)*.16);
  const Y=(type<.27?1.38:type<.54 ? .71:.93)+rnd(18)*.19;
  const offset=grouping[r+'/'+c]||0;
  const x=x0+offset+(rnd(7)-.5)*(scale===1 ? (offset ? .025:.132):.013),z=SH.z+(rnd(8)-.5)*.06+(scale<.7 ? .057:0);
  const at = (px, py, pz, sx = S, sy = S, m) => { tmp.position.set(px, py, pz); tmp.scale.set(sx, sy, sx); tmp.updateMatrix(); m.setMatrixAt(i, tmp.matrix); };
  tmp.rotation.set(0, 0, 0);
  const SY = S * Y;
  if (r!==3 || c<6 || c>10) occluders.push([x,r,z,.078*S,.227*SY,false]);
  tmp.rotation.y = -.83 + rnd(3)*1.92 - .39; at(x, y, z, S, SY, collarI); tmp.rotation.y = 0; at(x, y, z, S, SY, glassI); at(x, y + 0.212 * SY, z, S * 1.04, SY, corkI); at(x, y + 0.002, z, S, S, shadI);   // 코르크는 실사처럼 넓고 납작하게
  tmp.rotation.y=rnd(15)*6.283;
  const f = 0.27 + rnd(1) * 0.66, f2 = rnd(9) < 0.25 ? 0.1 + rnd(10) * 0.15 : 0;               // 아랫겹 높이(실사: 몸통의 1/3~1/2), 윗겹(넷에 하나쯤)
  at(x, y + (0.006 + 0.06 * f) * SY, z, S, f * SY, fillI);
  if (f2) at(x, y + (0.006 + 0.12 * f + 0.06 * f2) * SY, z, S, f2 * SY, fill2I); else fill2I.setMatrixAt(i, ZERO);
  const ci = (c * 7 + r * 3 + (c * r) % 5) % CONTENT.length, shade = 0.82 + rnd(11) * 0.3;
  if ((r!==3 || c<6 || c>10) && f<.68 && !f2 && rnd(27)<.419 && scale>=.8) {
    tmp.position.set(x,y,z);tmp.rotation.set(0,rnd(23)*Math.PI*2,0);
    tmp.scale.set(S,SY*(.925+.075*rnd(25)),S);tmp.updateMatrix();
    planted.push(tmp.matrix.clone());
  }
  fillI.setColorAt(i, col.set(CONTENT[ci]).multiplyScalar(shade));
  fill2I.setColorAt(i, col.set(CONTENT[(ci + 3 + (rnd(12) * 4 | 0)) % CONTENT.length]).multiplyScalar(shade));
  tmp.rotation.set(Math.PI / 2, 0, 0); at(x, y + 0.186 * SY, z, S, S, twineI);
  tagI.setColorAt(i,col.set([0xfff5df,0xe3bd86,0xe8dcc5,0xf8d599][rnd(28)*4|0]));
  const a = -.83 + rnd(3)*1.92;                                                               // 꼬리표: 실사처럼 대개 앞쪽 오른편 목에 매달림
  tmp.rotation.set(0, a, (rnd(4) - 0.5) * 0.3); at(x + Math.sin(a) * (JR + 0.006) * S, y + 0.162 * SY, z + Math.cos(a) * (JR + 0.009) * S, S * (.7+.37*rnd(22)), SY * (.67+.47*rnd(23)), tagI);
}
for (let c=6;c<=10;c++) occluders.push([SH.x0+(c+.5)*SH.cw,3,SH.z,.078,.23,false]);
for (const key of archive) {
  const [row,col]=key.split('/').map(Number);
  occluders.push([SH.x0+(col+.5)*SH.cw,row,SH.z,.18,.084*((col+row)%2+2),true]);
}
shelfShadow.value=canvasTex(2048,768,(g,w,h)=>{
  g.fillStyle='#000';g.fillRect(0,0,w,h);
  g.globalCompositeOperation='lighter';
  const wash=(x,y,rx,ry,channel,power)=>{
    g.save();g.translate(x,y);g.scale(rx,ry);
    const gr=g.createRadialGradient(0,0,0,0,0,1);
    gr.addColorStop(0,'rgba('+channel+','+power+')');
    gr.addColorStop(.46,'rgba('+channel+','+power*.64+')');
    gr.addColorStop(1,'rgba('+channel+',0)');
    g.fillStyle=gr;g.fillRect(-1,-1,2,2);g.restore();
  };
  g.translate(0,h);g.scale(w/8,-h/2.64);
  for(const [x0,row,z,radius,height,solid] of occluders){
    const x=x0+4,y=row*SH.rh,depth=(z+5.99)*SH.rh/.34;
    g.save();g.beginPath();g.rect(0,y,8,SH.rh);g.clip();
    // 불투명한 코르크와 서류함이 가리는 광량, 투명한 어깨와 몸통을 통해 퍼지는 반그늘을 구분.
    const shift=.027*Math.sin(x*3.1+row*.6);
    wash(x+shift,y+height*.305,radius*2.08,height*1.05,'255,0,0',solid ? .94:.62);
    wash(x+shift*.67,y+height*.70,radius*1.325,height*.354,'255,0,0',solid ? .54:.203);
    wash(x,y+depth,radius*1.09,radius*1.23,'0,255,0',.37);
    wash(x,y+depth,radius*1.7,radius*1.97,'0,255,0',.84);
    wash(x-.015,y+depth+.04,radius*2.1,radius*1.46,'0,255,0',.3);
    g.restore();
  }
});
shelfShadow.value.colorSpace=THREE.NoColorSpace;
scene.add(glassI, fillI, fill2I, corkI, twineI, collarI, tagI, shadI);
// 2026-12-16 키가 서로 다른 마른 세 줄기. 밀봉한 표본은 일부 진열 병에만 넣는다.
function driedSpecimens(seats){
  if(!seats.length)return;
  const pos=[],shade=[];
  const facet=(a,b,c,ink,k=1)=>{
    const col=new THREE.Color(ink).multiplyScalar(k);
    for(const p of [a,b,c]){pos.push(...p);shade.push(col.r,col.g,col.b);}
  };
  let seed=57954;
  const rnd=()=>((seed=seed*16807%2147483647)/2147483647);
  for(let i=0;i<3;i++){
    const h=[.156,.134,.149][i], turn=i*2.31+.11;
    const point=t=>{
      const r=(.013+t*(i===1?.012:.021))*(1+.11*Math.sin(7*t));
      return [Math.cos(turn)*r,t*(h-.026)+.026,Math.sin(turn)*r];
    };
    for(let j=0;j<6;j++){
      const a=point(j/6),b=point((j+1)/6);
      for (let d=0;d<2;d++) {
        const offset=p=>p.map((x,l)=>x+(l===2*d?.00132:0));
        facet(a,b,offset(b),0x967749);facet(a,offset(b),offset(a),0x967749);
      }
    }
    for(let j=0;j<13;j++){
      const t=.282+.707*(j+rnd()*.52)/13,a=point(t);
      const rad=.011+.011*rnd(), angle=j*2.407+i*1.3;
      const x=Math.cos(angle),z=Math.sin(angle), w=.0047+.0027*rnd();
      const lift=(.23+.86*rnd())*rad;
      const tip=[a[0]+x*rad,a[1]+lift,a[2]+z*rad];
      const mid=[a[0]+x*rad*.49,a[1]+lift*.68,a[2]+z*rad*.49];
      const hue=[0x96a074,0x959853,0xb99253,0x81844d,0xbda378][Math.floor(rnd()*5)];
      for(const dir of [-1,1]){
        const c=[mid[0]+dir*w*z,mid[1]-w*.36,mid[2]-dir*w*x];
        facet(a,mid,c,hue,.91+dir*.19);facet(mid,tip,c,hue,.99+dir*.12);
      }
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(shade,3));
  g.computeVertexNormals();
  const foliage=new THREE.InstancedMesh(g,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.97,side:THREE.DoubleSide,envMapIntensity:.24}),seats.length);
  foliage.name='Pressed stems';
  seats.forEach((frame,i)=>foliage.setMatrixAt(i,frame));
  scene.add(foliage);
}
driedSpecimens(planted);

for (const x of [-2, 2]) {
  const l = new THREE.PointLight(0xffb070, 1.55, 3.6, 2);
  connect(circuit.shelf,l,'intensity',.094);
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
// 2026-12-14 병마다의 글(마음·이유·짧은 글·건네는 것·편지)은 memory.js에 모음. 여기에는 3D 이름표와 제목에 쓰는 것만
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
    // 12/16. 눌린 솜은 아랫가닥이 넓고 병 어깨 가까이에서 모인다. 열 덩이의 순서와 기존 재질은 그대로다.
    const tufts = [
      [ -.004, .041, -.007, .055, .65], [ .031, .034, .022, .031, .78],
      [ -.031, .042, -.022, .043, .78], [ .021, .062, -.025, .046, .68],
      [ -.015, .031, .034, .041, .63], [ .019, .076, .015, .043, .79],
      [ -.031, .081, .012, .033, 1.01], [ .029, .099, -.023, .039, .94],
      [ -.018, .116, -.011, .039, .83], [ .012, .109, .024, .037, .76],
    ];
    return tufts.map(([x,y,z,r,compression], i) => {
      const geom = ball(10), p = geom.attributes.position;
      for (let n=0; n<p.count; n++) {
        const dx=p.getX(n), dy=p.getY(n), dz=p.getZ(n);
        const strand=dx*4.3+dz*2.7+dy*(i%3 ? 6.5 : -4.2)+i*2.7;
        const fold=Math.sin(strand + 1.04*Math.sin(dy*4.8+i)) * Math.sin(dz*3.49+dx*4.81+i*.51);
        const grain=Math.sin(strand*2.67+dy*4.2)*Math.cos(dx*13.7+dz*10.25-i);
        const d=r*(1+.138*fold+.045*grain+.082*dx*dy+.025*Math.sin(dy*21.7+dz*14.6+dx*12.1+i));
        const h=Math.max(.008,Math.min(.162,y+dy*d*compression+dx*r*.246*Math.sin(i*1.73)));
        const xx=x+d*dx, zz=z+d*dz, rad=Math.hypot(xx,zz);
        const lim=R_IN-.0015-.006*THREE.MathUtils.smoothstep(h,.139,.168);
        const start=lim-.013;
        const f=rad>start ? (start+.013*(1-Math.exp((start-rad)/.013)))/rad : 1;
        p.setXYZ(n,xx*f-x,h-y,zz*f-z);
      }
      geom.computeVertexNormals();
      // 비스듬히 빠져나온 짧은 섬유도 같은 솜 재질로 그린다. 매번 바뀌지 않게 꼭짓점에서 자란다.
      const end=[], normal=geom.attributes.normal, dir=new THREE.Vector3(), u=new THREE.Vector3(), v=new THREE.Vector3();
      const base=new THREE.Vector3(), a=new THREE.Vector3(), b=new THREE.Vector3(), c=new THREE.Vector3();
      let seed = 47365 + 1429*i;
      const rnd=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0) / 4294967296);
      const write=(pos,w)=>{end.push(pos.x+v.x*w,pos.y+v.y*w,pos.z+v.z*w);};
      for(let j=0;j<p.count;j+=3){
        base.fromBufferAttribute(p,j);
        dir.fromBufferAttribute(normal,j);
        if(base.y+y<.011||base.z+z<-.019||Math.hypot(base.x+x,base.z+z)>.061)continue;
        v.set(rnd()-.5,rnd()-.5,rnd()-.5).cross(dir).normalize();
        u.crossVectors(dir,v);
        const len=.002+.006*rnd(), width=.00009+.00019*rnd();
        a.copy(base).addScaledVector(dir,-.00043);
        b.copy(base).addScaledVector(dir,len*.55).addScaledVector(u,len*.36);
        c.copy(base).addScaledVector(dir,len*.72).addScaledVector(u,len*.955).addScaledVector(v,.00153*(rnd()-.5));
        write(a,-width); write(a,width); write(b,width*.64);
        write(a,-width); write(b,width*.64); write(b,-width*.64);
        write(b,-width*.64); write(b,width*.64); write(c,0);
      }
      const filaments=new THREE.BufferGeometry();
      filaments.setAttribute('position',new THREE.Float32BufferAttribute(end,3)); filaments.computeVertexNormals();
      geom.deleteAttribute('uv');
      filaments.setIndex(Array.from({length:end.length/3},(_,k)=>k));
      const tuft=new THREE.Mesh(mergeGeometries([geom,filaments]),puff);
      geom.dispose();filaments.dispose();
      tuft.position.set(x,y,z); return tuft;
    });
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
// 2026-12-16 무광 남색 받침. 가장자리를 깎은 단면과 금속 띠에만 선반 불빛이 맺힌다.
const pedStone = new THREE.MeshStandardMaterial({
  color: new THREE.Color(.014,.025,.033), roughness:.715, metalness:.094, envMapIntensity:.285
});
pedStone.onBeforeCompile = sh => {
  sh.vertexShader = 'varying vec3 vStand;\n'+sh.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\nvStand=position;');
  sh.fragmentShader = 'varying vec3 vStand;\n'+sh.fragmentShader.replace('#include <opaque_fragment>', `
    float standR=length(vStand.xz);
    float downFromTop=.96 - vStand.y;
    float side=1.-smoothstep(.58,.995,normal.y);
    float cut=max(.00023,fwidth(downFromTop)*.56);
    float brassBand=1.-smoothstep(.00088-cut,.00112+cut,abs(downFromTop-.017));
    float seam=1.-smoothstep(.00059-cut,.00086+cut,abs(downFromTop-.020));
    float grain=fract(52.982*fract(dot(vStand,vec3(52.92,91.155,24.14))))-.5;
    grain*=1.-smoothstep(.001,.004,max(fwidth(vStand.x),fwidth(vStand.y)));
    float bevel=smoothstep(.142,.149,standR)*(1.-smoothstep(.0048,.0077,downFromTop));
    // 원통의 양쪽에 서린 둥근 등과 기둥의 세로 반사
    vec3 nStand=inverseTransformDirection(normal,viewMatrix);
    float edge=1.-max(0.,dot(normal,normalize(vViewPosition)));
    float pool=pow(max(0.,dot(nStand,normalize(vec3(-.83,.12,.53)))),13.)
              +.74*pow(max(0.,dot(nStand,normalize(vec3(.96,.14,.27)))),29.);
    float dusk=.22+.13*nStand.y+.41*pool+.55*bevel+.15*edge*edge;
    vec3 enamel=outgoingLight*.51 + vec3(.022,.021,.017)*dusk;
    enamel*=1.+grain*.19;
    enamel+=vec3(.047,.033,.018)*bevel*(.28+.55*pool+edge*.45);
    enamel*=1.-.65*seam;
    vec3 metal=vec3(.201,.119,.051)*(.21+.96*pool+.61*edge+.18*grain);
    outgoingLight=mix(enamel,metal,brassBand*side);
    #include <opaque_fragment>`);
};
pedStone.customProgramCacheKey = ()=>'turned-plinth';
{
  const profile=[[.15,0],[.157,.003],[.16,.009],[.16,.015],[.1502,PL_H-.0235],
    [.1495,PL_H-.021],[.1494,PL_H-.0195],[.15,PL_H-.0187],[.15,PL_H-.0063],
    [.14952,PL_H-.0036],[.1483,PL_H-.0017],[.1464,PL_H-.00043],[.144,PL_H],[0,PL_H]];
  const lathe = new THREE.LatheGeometry(profile.map(([r,h])=>new THREE.Vector2(r,h)),80);
  keep(mesh(lathe, pedStone, DISP.x, 0, DISP.z));
  const sp = new THREE.SpotLight(0xfff3e4, 7, 3.2, 0.26, 1, 2);
  sp.position.set(DISP.x - 0.25, ROOM.h - 0.4, DISP.z + 0.9); sp.target.position.copy(SPOT);
  connect(circuit.shelf,sp,'intensity',.09);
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
  const cell = (Math.floor(SH.cols / 2) + k - 3) * SH.rows + PICK_ROW;   // 2026-12-12 선반 너비가 달라져도 가운데 다섯 칸 유지
  hideCell(cell);
  const home = cellPos[cell].clone().setZ(SH.z);
  g.position.copy(home);
  scene.add(g);
  // 빛 대신 내용물이 스스로 밝아짐 (조명 수를 줄여 가볍게)
  const light = { set intensity(v) { mats.forEach((m) => { m.emissiveIntensity = 1 + v * 2.2; }); } };
  jars.push({ g, home, light, lift: 0, cork: ck, label: tag, inner, glass: gl, mats });
}
function hideCell(i) {
  [glassI, fillI, fill2I, corkI, twineI, collarI, tagI, shadI].forEach((m) => { m.setMatrixAt(i, ZERO); m.instanceMatrix.needsUpdate = true; });
}
let kind = 1;

// ---------- Astra가 Blender로 만든 모델(model/ASTRA_BRIEF.md)로 가게·병·내용물을 바꿔 끼움 ----------
// 빛, 간판 글씨, 포스터, 선반 뒤 불빛, 홈 표면, 꼬리표는 위의 코드 것을 그대로 씀. 구름 내용물은 코드 덩이가 더 나아서 유지
{
  // 2026-12-17 입구 로고가 보일 때 내려받은 모델은 여기서 한 번만 해석한다.
  const load = async (name) => {
    const folder=name==='prop_pot.glb' ? 'assets/fab/' : 'assets/models/';
    const url = new URL(folder + name, import.meta.url);
    const loader = new GLTFLoader();
    const data = await window.moriDoor?.models?.get(name);
    window.moriDoor?.models?.delete(name);
    const g = data ? await loader.parseAsync(data, new URL('.', url).href) : await loader.loadAsync(url.href);
    g.scene.updateMatrixWorld(true);
    return g.scene;
  };
  const planter=load('prop_pot.glb').catch(()=>null);
  const [shop, jarM, cont] = await Promise.all(['shop_lm.glb', 'jar.glb', 'contents.glb'].map(load));   // shop_lm.glb = shop.glb + 빛 굽기용 두 번째 UV(model/bake)
  const glowUp = (m) => { if (m.emissive && m.emissive.getHex()) m.emissiveIntensity = Math.max(m.emissiveIntensity, 2.2); };   // 블룸이 잡히도록 전구·문틈을 밝게
  window.moriDoor?.loading?.();
  legacy.forEach((m) => { if (!m.userData.keep) m.visible = false; });
  door.children.forEach((m) => { m.visible = false; });
  // 2026-12-12 반사 광선이 건너편 건물과 만나는 곳을 계산해 시점과 문짝 회전에 따라 창에 비치게 함
  // 2026-12-15 창과 문에 같은 맞은편 거리를 비춰, 문이 돌아가면 풍경도 함께 돌아감
  const reflectStreet = laneReflection();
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
  SKIN['Basalt and shell terrazzo'] = ['oak', 1.95, 0.5, 0.5];   // 2026-12-03 실사 기계 자리 사진과 같은 밝은 오크(흠집·물자국): Higgsfield로 만든 오크 사진을 이음매 없게 다듬어 씀(assets/fab/surf/oak_*)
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
    const c = new THREE.Box3().setFromObject(p).getCenter(new THREE.Vector3()); p.visible = false;
    // 2026-12-12 실사처럼 등 높이를 엇갈리게 하고 천장에 고정하는 덮개 추가
    const y = [2.54, 2.44, 2.68, 2.49][i];
    if (i === 0) { c.x = -2.36; c.z = -.5; }   // 2026-12-14 홀과 돌아온 가게 두 화면에서 왼쪽 위 로고 바로 뒤에 걸려 글자가 안 읽히던 것을 비켜 줌(홀은 실사처럼 왼쪽 위 4분의 1 자리)
    if (i === 1) c.x = -2.38;
    if (i === 2) c.x = .95;
    keep(mesh(new THREE.CylinderGeometry(0.062, 0.055, 0.04, 20), M.brass, c.x, 3.12, c.z, false));
    // 2026-12-12 갓의 가장자리와 소켓이 유리구의 밝은 중심과 분리되도록 함
    const opal = new THREE.MeshStandardMaterial({ color: 0xfff3db, roughness: .37, emissive: 0xffe8c8, emissiveIntensity: 2.03 });
    // 2026-12-12 유백 유리 가장자리와 소켓 아래는 확산광이 줄어듦
    const front=i===0 || i===3;
    connect(front?circuit.near:circuit.far,opal,'emissiveIntensity');
    opal.onBeforeCompile=sh=>{bindLights(sh);sh.fragmentShader=sh.fragmentShader.replace('#include <opaque_fragment>',`
      float incidence = max(dot(normal,normalize(vViewPosition)),0.);
      float rise=inverseTransformDirection(normal,viewMatrix).y;
      // 2026-12-15 유백등 중심은 맑게, 황동 소켓 바로 아래와 유리 가장자리만 부드럽게 감광
      float current=uShopLights.${front?'y':'z'};
      outgoingLight *= mix(.263,.196+2.65*pow(incidence,.655),current)*(1.-.77*smoothstep(.375,.93,rise));
      outgoingLight+=vec3(.88,.59,.27)*exp(-36.*abs(rise+.397))*current;
      #include <opaque_fragment>`);};
    opal.customProgramCacheKey=()=>'mori-opal-'+front;
    keep(mesh(new THREE.SphereGeometry(.118, 48, 32).scale(1,.902,1), opal,c.x,y,c.z,false));
    keep(mesh(new THREE.CylinderGeometry(.045,.072,.034,44), M.brass,c.x,y+.098,c.z,false));
    keep(mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 3.11 - y - 0.1, 8), M.oakDark, c.x, (3.11 + y + 0.1) / 2, c.z, false));
    keep(mesh(new THREE.CylinderGeometry(0.022, 0.048, 0.056, 32), M.brass, c.x, y + 0.11, c.z, false));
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
    const box = (w, h, d, x, y, z) => { const m = new THREE.Mesh(RBox(w, h, d, 0.003).translate(x, y, z), dark); m.receiveShadow = true; shop.add(m); };
    for (let r = 0; r <= SH.rows; r++) box(W + SH.dt, SH.bt, D, SH.x0 + W / 2, SH.y0 + r * SH.rh - SH.bt / 2, zc);                    // 선반판: 윗면이 칸 바닥(y0 + r·rh)
    // 2026-12-12 통기둥 사이의 짧은 칸막이를 줄마다 엇갈리게 배치
    for(const col of uprights) box(.044,H-SH.bt,D,SH.x0+col*SH.cw,SH.y0+(H-SH.bt)/2,zc);
    shelves.forEach((row,j)=>row.forEach(({left})=>{
      if(!uprights.includes(left))box(.021,SH.rh-SH.bt,D-.01,SH.x0+left*SH.cw,SH.y0+j*SH.rh+(SH.rh-SH.bt)/2,zc);
    }));
  }
  SKIN['Shelf walnut'] = ['oak', 1.1, 0.62, 0.55];   // 2026-12-03 실사처럼 밝은 오크 칸막이(불빛을 받아 환하게)
  // 2026-12-03 홀 실사(img/store/hall.webp)에 맞춤: 벽·천장은 거친 크림색 회벽, 아래 벽도 회벽(위에 얇은 나무 띠, 아래 걸레받이), 천장 가장자리에 나무 띠,
  // 마루는 바랜 회갈색 넓은 판, 카운터 살은 밝은 오크, 의자는 밝은 오크 네모 의자
  {
    const cloneIn = (obj, from, name) => { let m; shop.getObjectByName(obj)?.traverse((o) => { if (o.isMesh && o.material.name === from) o.material = m ??= Object.assign(o.material.clone(), { name }); }); };
    cloneIn('room_walls', 'Smoked oak', 'Wainscot plaster'); cloneIn('room_ceiling', 'Smoked oak', 'Ceiling plaster');
    shop.getObjectByName('room_walls')?.traverse((o) => { if (o.isMesh && (o.material.name === 'Quarter sawn oak' || o.material.name === 'Wainscot plaster')) o.visible = false; });   // 벽 아랫단 나무 살과 판(실사는 회벽이 바닥까지, 얇은 띠와 걸레받이만)
    Object.assign(SKIN, { 'Lime and chalk': ['plaster', 2, 1, 0.92], 'Wainscot plaster': ['plaster', 2, 1, 0.92], 'Ceiling plaster': ['plaster', 2.5, 1, 0.95], 'Floor boards': ['floor', 2.57, 1, 0.56], 'Quarter sawn oak': ['oak', 1, 0.22, 0.55], 'Trim oak': ['oak', 1, 0.55, 0.55], 'Lower plaster': ['plaster', 2, 1, 0.92] });
    // 2026-12-12 좌판과 다리를 분리해 긴 쪽을 따라 목리가 이어지고, 좌판 아래 짜임은 더 어둡게
    const chair = new THREE.MeshStandardMaterial({name:'Seat walnut',envMapIntensity:.15});
    const legs = new THREE.MeshStandardMaterial({name:'Leg walnut',envMapIntensity:.13});
    SKIN['Seat walnut']=['oak',.577,.32,.819]; SKIN['Leg walnut']=['walnut',1.28,.31,.68];
    const rails = new THREE.MeshStandardMaterial({name:'Cabinet rail',envMapIntensity:.14});
    SKIN['Cabinet rail']=['oak',1.52,.43,.88];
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
      // 2026-12-16 문선에 닿는 자리까지만 띠와 걸레받이를 자른다.
      for(const [l,r] of wallSpans(x,ROOM.z0,ROOM.z1)){
        bx(.024,.05,r-l,x,.93,(l+r)*.5);
        bx(.016,.10,r-l,sx*(ROOM.x1-.008),.05,(l+r)*.5);
      }
      bx(.06,.12,10,sx*(ROOM.x1-.03),CH-.06,-1);
    }
    for (const sx of [-1, 1]) { const x = sx * (ROOM.x1 - sideW / 2); bx(sideW, 0.05, 0.024, x, 0.93, ROOM.z0 + 0.012); bx(sideW, 0.1, 0.016, x, 0.05, ROOM.z0 + 0.008); bx(sideW, 0.12, 0.06, x, CH - 0.06, ROOM.z0 + 0.03); }   // 뒤 벽(선반 양옆)
    bx(10, 0.12, 0.06, 0, CH - 0.06, ROOM.z1 - 0.19);                                                  // 앞 벽 천장 띠
    // 2026-12-12 천장 판자 틈이 멀리서 검은 점으로 깜박여 보와 보 사이에 연속된 회벽 마감재를 댐
    const plaster = new THREE.MeshStandardMaterial({ name: 'Ceiling plaster' });
    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(9.99, 9.8).rotateX(Math.PI / 2).translate(0, 3.136, -1.09), plaster);
    ceiling.receiveShadow = true;
    shop.add(ceiling);
    for (const z of [-4.95,-1.86,1.23]) {
      bx(9.9, 0.073, 0.138, 0, 3.099, z);
      bx(9.9, 0.018, 0.153, 0, 3.06, z);
    }
    // 2026-12-12 마루 표면은 스캔한 판재 한 겹으로 이어 먼 거리의 틈새 깜박임을 없앰
    const boards = new THREE.Mesh(new THREE.PlaneGeometry(9.99,9.99).rotateX(-Math.PI/2).translate(0,.0006,-1),
      new THREE.MeshStandardMaterial({name:'Floor boards',envMapIntensity:.29}));
    boards.receiveShadow = true; shop.add(boards);
    // 2026-12-12 네 등에서 좌판과 다리, 발걸이와 상판을 통과하는 빛을 미리 계산한 값. 마루 좌표에 고정
    const lampMap = new THREE.TextureLoader().load(new URL('assets/models/hall_irradiance.png',import.meta.url).href);
    lampMap.flipY = false; lampMap.anisotropy = 8;
    boards.material.onBeforeCompile = sh => {
      sh.uniforms.uLamps = {value:lampMap};
      sh.vertexShader = 'varying vec3 vBoards;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvBoards=(modelMatrix*vec4(transformed,1.)).xyz;');
      sh.fragmentShader = 'uniform sampler2D uLamps;varying vec3 vBoards;\n'+sh.fragmentShader.replace('#include <opaque_fragment>',`
        float radiant = texture2D(uLamps,(vBoards.xz+vec2(5.,6.))*.1).r*1.7;
        vec3 bounced = mix(vec3(.75,.66,.63),vec3(1.18,1.03,.85),smoothstep(.2,.93,radiant));
        outgoingLight *= (.14+1.23*radiant) * bounced;
        #include <opaque_fragment>`);
    };
    boards.material.customProgramCacheKey=()=>'mori-floor-direct';
    shop.getObjectByName('room_floor').visible = false;

    // 2026-12-12 선반 정면의 두꺼운 오크 테두리와 칸 아래 턱, 천장과 만나는 몰딩
    const face = ROOM.z0 + 0.35, H = SH.rh * SH.rows;
    const molding=(...args)=>{const o=bx(...args);o.material=rails;};
    for (const x of [-4.04, 4.04]) molding(0.085, H + 0.06, 0.39, x, SH.y0 + H / 2, face - 0.16);
    for (const y of [SH.y0 - 0.033, SH.y0 + H - 0.008]) molding(8.18, 0.066, 0.41, 0, y, face - 0.15);
    for (let i = 1; i < SH.rows; i++) molding(8, 0.027, 0.028, 0, SH.y0 + i * SH.rh - 0.014, face - 0.012);
    for(const col of uprights.slice(1,-1)){
      const x=SH.x0+col*SH.cw;
      molding(.056,H,.058,x,SH.y0+H/2,face-.002);
      molding(.034,H-.074,.014,x,SH.y0+H/2,face+.032);
      for(const y of [SH.y0+.029,SH.y0+H-.05])molding(.081,.055,.073,x,y,face);
    }
    shelves.forEach((row,j)=>row.forEach(({left})=>{
      if(!uprights.includes(left))molding(.023,SH.rh-.027,.035,SH.x0+left*SH.cw,SH.y0+j*SH.rh+(SH.rh-.027)/2,face-.019);
    }));
    // 2026-12-12 낮은 표본 서랍의 나뭇결과 얇은 뚜껑, 홈에 끼운 황동 손잡이
    const caseWood = new THREE.MeshStandardMaterial({name:'Sample case',envMapIntensity:.14});
    SKIN['Sample case']=['walnut',.68,.39,.58];
    const handle=new THREE.MeshStandardMaterial({color:0xb7955e,metalness:.69,roughness:.44,envMapIntensity:.58});
    for(const key of archive){
      const [row,col]=key.split('/').map(Number);
      const x=SH.x0+(col+.5)*SH.cw, y=SH.y0+row*SH.rh;
      const piece=(w,h,d,u,v,z,m)=>{const o=new THREE.Mesh(RBox(w,h,d,.003).translate(x+u,y+v,face+z),m);o.receiveShadow=true;shop.add(o);};
      const count=(col+row)%2+2;
      for(let j=0;j<count;j++){
        const v=j*.084, shift=j===count-1?-.035:0;
        piece(.369,.078,.236,0,v+.039,-.154+shift,caseWood);
        piece(.374,.007,.24,0,v+.08,-.154+shift,trim);
        piece(.081,.031,.005,0,v+.041,-.033+shift,handle);
        piece(.064,.018,.006,0,v+.041,-.031+shift,caseWood);
        piece(.058,.008,.015,0,v+.032,-.024+shift,handle);
      }
    }
    for (const x of [-4.95, 4.95]) bx(0.11, 0.032, 10, x, CH - 0.125, -1);
    // 2026-12-12 회전판과 상판 사이의 가는 틈에 목재 모서리와 짙은 접촉 그림자를 붙임
    const seam = new THREE.MeshStandardMaterial({color:0x291607,roughness:.89,envMapIntensity:.08});
    const lip = new THREE.Mesh(new THREE.CylinderGeometry(.497,.498,.009,96).translate(C.x,TOP+.006,C.z),seam);
    shop.add(lip);
    // 2026-12-12 세로 살 사이로 기계 내부가 비치지 않게 안쪽에 굽은 나무 판을 댐
    const liner = new THREE.CylinderGeometry(1.751,1.751,.83,144,1,true).translate(C.x,.527,C.z);
    const backing = new THREE.MeshStandardMaterial({color:0x1a100a,roughness:.92,envMapIntensity:.037});
    shop.add(new THREE.Mesh(liner,backing));
    // 2026-12-14 이 판 바로 앞의 예전 판(counter_2)에 윤이 남아 살 사이로 네모난 빛이 번쩍이던 것을 같은 재질로 가라앉히고, 멀리서 흰 점선으로 보이던 밑단의 가는 황동 띠(counter_4)를 끔
    { const back = shop.getObjectByName('counter_2'), trim = shop.getObjectByName('counter_4'); if (back) back.material = backing.clone(); if (trim) trim.visible = false; }
    const contact = canvasTex(256,256,(g) => {
      const gr = g.createRadialGradient(128,128,94,128,128,128);
      gr.addColorStop(0,'rgba(24,10,2,.68)'); gr.addColorStop(.25,'rgba(24,10,2,.31)'); gr.addColorStop(1,'rgba(24,10,2,0)');
      g.fillStyle=gr; g.fillRect(0,0,256,256);
    });
    const contactMat = new THREE.MeshBasicMaterial({map:contact,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
    const cut = (x,z,r) => new THREE.PlaneGeometry(2*r,2*r).rotateX(-Math.PI/2).translate(x,TOP+.0015,z);
    shop.add(new THREE.Mesh(mergeGeometries([cut(C.x,C.z,.602), ...wells.map(w=>cut(w.dock.x,w.dock.z,.084))]),contactMat));
    // 2026-12-12 상판 아래 이중 턱과 발을 올리는 황동 레일. 연결대를 세로 살에 고정
    // 2026-12-12 서랍마다 매립한 황동 번호표. 종이와 이를 덮은 얇은 테를 별도로 제작
    const bronze = new THREE.MeshStandardMaterial({ color: 0xb68951, metalness: 0.72, roughness: 0.38, envMapIntensity: 0.42 });
    const fit = (geo, mat) => {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = m.receiveShadow = true;
      shop.add(m);
    };
    const stock=canvasTex(2048,1024,(g,w,h)=>{
      g.fillStyle='#ebd3a9';g.fillRect(0,0,w,h);g.fillStyle='#372213';
      g.textBaseline='middle';g.textAlign='center';g.font='bold 42px Georgia,serif';
      for(let row=0;row<16;row++)for(let col=0;col<8;col++)g.fillText('Nº  '+String(row*8+col+1).padStart(2,'0'),128+col*256,32+row*64);
    });
    const cards=[], rims=[];
    for(let i=0;i<SH.cols;i++)for(let j=1;j<SH.rows;j++){
      // 2026-12-15 켜지는 병 다섯 개 아래에는 실제 병 번호를 붙임
      const picked=j===PICK_ROW && i>=6 && i<=10;
      if (!picked && (archive.has(j+'/'+i) || (i*7+j*11)%9>3)) continue;
      const x = SH.x0+(i+.5)*SH.cw+(grouping[j+'/'+i]||0), y=SH.y0+j*SH.rh-.013, z=face+.009;
      const card = new THREE.PlaneGeometry(picked ? .084 : .072, picked ? .018 : .015).translate(x,y,z);
      const uv=card.attributes.uv;
      const id = picked ? Number(KINDS[i - 5].no) - 1 : i * SH.rows + j;
      for(let k=0;k<uv.count;k++)uv.setXY(k,(uv.getX(k)+id%8)/8,(uv.getY(k)+15-Math.floor(id/8))/16);
      cards.push(card);
      rims.push(RBox(picked ? .105 : .094,.023,.008,.002).translate(x,y,z-.005));
    }
    fit(mergeGeometries(cards),new THREE.MeshStandardMaterial({map:stock,roughness:.91,envMapIntensity:.16}));
    fit(mergeGeometries(rims),bronze);
    const ring = (radius, tube, y, mat) => fit(new THREE.TorusGeometry(radius, tube, 8, 128).rotateX(Math.PI / 2).translate(C.x, y, C.z), mat);
    ring(1.883, 0.012, 0.979, trim);
    ring(1.855, 0.009, 0.965, bronze);
    ring(1.928, 0.019, 0.205, bronze);
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      const pin = (r, h, d) => fit(new THREE.CylinderGeometry(r, r, h, 16).rotateX(Math.PI / 2).translate(0, 0, d).rotateY(a).translate(C.x, 0.205, C.z), bronze);
      pin(0.013, 0.16, 1.846); pin(0.04, 0.016, 1.784);
    }
    // 2026-12-12 바닥에 닿는 다리 네 곳과 좌판이 등 아래에 만드는 넓은 그림자를 한 장에 구움
    const footprints = [];
    // 의자: 가죽·황동 둥근 의자를 숨기고, 같은 자리에 밝은 오크 네모 의자(앉는 판 42×32cm, 높이 68cm, 다리는 살짝 벌어지고 가로대 둘)
    for (let i = 0; i < 6; i++) {
      const st = shop.getObjectByName('stool_' + i); if (!st) continue;
      const b = new THREE.Box3().setFromObject(st), c = b.getCenter(new THREE.Vector3()); st.visible = false;
      if (i === 1) { c.x -= .462; c.z -= .11; }
      if (i === 0) { c.x -= .48; c.z -= .27; }
      const ry = Math.atan2(c.x, c.z + 1.2) + (i===1 ? -.33 : i===0 ? .113 : i % 2 ? 0.25 : -0.2), cs = Math.cos(ry), sn = Math.sin(ry);
      const P = (lx, lz) => [c.x + lx * cs + lz * sn, c.z - lx * sn + lz * cs];
      const at = (w, h, d, lx, y, lz, rz = 0, rx = 0) => { const [x, z] = P(lx, lz); bx(w, h, d, x, y, z, ry, rz, rx); };
      // 2026-12-12 통판의 가운데를 깎아 앉는 면을 만들고, 다리는 아래가 가늘도록 가공
      const seat = RBox(.455,.041,.35,.019), pos = seat.attributes.position;
      for (let j = 0; j < pos.count; j++) {
        const x = pos.getX(j), z = pos.getZ(j);
        pos.setY(j,pos.getY(j) - .013 * Math.cos(6.7*x) * Math.cos(8.5*z));
      }
      seat.computeVertexNormals();
      fit(seat.rotateY(ry).translate(c.x,.659,c.z),chair);
      // 2026-12-12 좌판 아래 보강목과 양 끝의 나무 촉
      fit(RBox(.403,.023,.298,.007).rotateY(ry).translate(c.x,.624,c.z),legs);
      for (const ax of [-1,1]) for (const az of [-1,1]) {
        const [x,z]=P(ax*.154,az*.108);
        fit(new THREE.CylinderGeometry(.006,.006,.008,12).translate(x,.677,z),legs);
      }
      for (const side of [-1,1]) {
        at(.28,.048,.022,0,.61,side*.108);
        at(.022,.048,.188,side*.154,.61,0);
        at(.36,.033,.024,0,.212,side*.141);
        at(.024,.033,.29,side*.181,.29,0);
      }
      const feet = [];
      for (const ax of [-1,1]) for (const az of [-1,1]) {
        const leg = RBox(.048,.645,.048,.005), q = leg.attributes.position;
        for (let j = 0; j < q.count; j++) {
          const r = .5 - q.getY(j)/.645;
          q.setX(j,q.getX(j)*(1.-.23*r)+ax*(.154+.05*r));
          q.setZ(j,q.getZ(j)*(1.-.23*r)+az*(.108+.047*r));
        }
        leg.computeVertexNormals();
        fit(leg.rotateY(ry).translate(c.x,.3225,c.z),legs);
        feet.push(P(ax*.204,az*.155));
      }
      footprints.push({c,feet});
    }
    const shadows = canvasTex(1536,1536,(ctx,w) => {
      ctx.scale(w/10,w/10); ctx.translate(5,6);
      const shade = (x,z,a,b,alpha) => {
        ctx.save(); ctx.translate(x,z); ctx.scale(a,b);
        const g = ctx.createRadialGradient(0,0,0,0,0,1);
        g.addColorStop(0,'rgba(18,9,4,'+alpha+')');
        g.addColorStop(.55,'rgba(18,9,4,'+alpha*.67+')');
        g.addColorStop(1,'rgba(18,9,4,0)');
        ctx.fillStyle = g; ctx.fillRect(-1,-1,2,2); ctx.restore();
      };
      shade(C.x,C.z,2.54,2.52,.88);
      shade(C.x,C.z,2.02,2.02,.92);
      shade(-4.54,-4.83,.4,.34,.8);
      for (const {c,feet} of footprints) {
        shade(c.x,c.z,.51,.44,.18);

        for (const [x,z] of feet) {
          shade(x,z,.061,.051,.82);
          shade(x,z,.115,.107,.219);
        }
      }
      for (const sx of [-1,1]) shade(5*sx,-1,.34,11,.66);
      shade(0,-5.65,7,.44,.6);
    });
    const ao = new THREE.Mesh(new THREE.PlaneGeometry(10,10).rotateX(-Math.PI/2).translate(0,.0025,-1),
      new THREE.MeshBasicMaterial({map:shadows,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
    shop.add(ao);
  }
  // 2026-12-16 왼쪽 벽의 닫힌 옆문과 탁자, 옆 벽으로 번지는 등잔빛
  {
    const oakT = new THREE.MeshStandardMaterial({ name: 'Trim oak' });
    const bx2 = (x0, x1, y0, y1, z0, z1, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), m); o.castShadow = o.receiveShadow = true; shop.add(o); return o; };
    sideDoor({shop,surfT,X:ROOM.x0});
    // 선반 왼쪽 끝 작은 탁자와 유리 등잔
    const tx = SH.x0 - 0.5, tz = ROOM.z0 + 0.4;
    bx2(tx - 0.32, tx + 0.32, 0.7, 0.74, tz - 0.22, tz + 0.22, oakT);
    for (const ax of [-1, 1]) for (const az of [-1, 1]) bx2(tx + ax * 0.28 - 0.02, tx + ax * 0.28 + 0.02, 0, 0.7, tz + az * 0.18 - 0.02, tz + az * 0.18 + 0.02, oakT);
    // 2026-12-12 유리 등잔에 황동 받침과 심지 조절 손잡이를 단다
    const oilBase = new THREE.LatheGeometry([[0,0],[.097,0],[.102,.013],[.086,.023],[.071,.03],[.082,.054],[.054,.077],[.038,.08],[.038,.102],[.049,.108]].map(([r,y])=>new THREE.Vector2(r,y)),32);
    const foot = new THREE.Mesh(oilBase.translate(tx-.05,.74,tz),M.brass);
    foot.castShadow=true; shop.add(foot);
    bx2(tx-.048,tx+.038,.831,.841,tz-.008,tz+.008,M.brass);
    const glassL = new THREE.Mesh(new THREE.LatheGeometry([[.04,0],[.052,.04],[.05,.08],[.029,.102],[.026,.157],[.032,.16]].map(([r,y])=>new THREE.Vector2(r,y)),24), new THREE.MeshStandardMaterial({ color: 0xffe2b0, emissive: new THREE.Color(1, 0.6, 0.25), emissiveIntensity: 2.6, transparent: true, opacity: 0.9, roughness: 0.1 }));
    glassL.position.set(tx - 0.05, 0.845, tz); shop.add(glassL); noAO.push(glassL);

    const oil = new THREE.PointLight(0xffa342, 1.04, 2.4, 2); oil.position.set(tx - 0.05, 0.95, tz + 0.1); shop.add(oil);
    // 2026-12-12 등잔 곁의 작은 장부. 재단면, 책등, 가죽 표지와 끼워 둔 책갈피를 따로 만듦
    const pages=new THREE.MeshStandardMaterial({color:0xaf9066,roughness:.95});
    const binding=new THREE.MeshStandardMaterial({color:0x452214,map:surfT('leather_b.jpg'),roughness:.64});
    for(let i=0;i<3;i++){
      const a=[.08,-.13,.19][i], x=tx+.174-.009*i, y=.74+.033*i;
      const piece=(w,h,d,u,v,k,m)=>{
        const geo=RBox(w,h,d,.002).translate(u,v,k).rotateY(a).translate(x,y,tz+.045);
        const book=new THREE.Mesh(geo,m);book.receiveShadow=book.castShadow=true;shop.add(book);
      };
      piece(.198,.025,.142,0,.016,0,pages);
      piece(.012,.032,.154,-.099,.016,0,binding);
      for(const v of [.002,.03])piece(.211,.004,.155,0,v,0,binding);
      piece(.019,.001,.056,.049,.02,.081,binding);
    }                                       // 탁자 위 짙은 상자
    // 벽등 불빛
    // 벽등 둘레에 번지는 빛: 조명 대신 벽에 붙인 둥근 빛 판(렉 줄이기)
    { const gt = canvasTex(128, 128, (g) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,190,120,.55)'); gr.addColorStop(0.45, 'rgba(255,170,100,.18)'); gr.addColorStop(1, 'rgba(255,160,90,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); });
      const gm = new THREE.MeshBasicMaterial({ map: gt, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
      connect(circuit.wall,gm,'opacity');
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
    const glazing = new THREE.MeshStandardMaterial({ color: 0x101620, transparent: true, opacity: 0.218,   // 실사처럼 유리가 짙게 비쳐 안이 한 톤 가라앉음
      roughness: 0.2, metalness: 0.2, envMapIntensity: 0.35, depthWrite: false });
    reflectStreet(glazing);
    const add = (g, m, cast = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; shop.add(o); return o; };
    const box = (x0, x1, y0, y1, z0, z1, m) => add(RBox(x1 - x0, y1 - y0, z1 - z0, 0.01).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), m);
    const Z0 = ROOM.z1 - 0.15, Z1 = ROOM.z1 + 0.28;   // 겉벽 두께(예전 Blender 겉벽과 같은 자리)
    const wall = new THREE.Shape(); wall.moveTo(-4.5, 0); wall.lineTo(12, 0); wall.lineTo(12, 7.5); wall.lineTo(-4.5, 7.5); wall.lineTo(-4.5, 0);   // 왼쪽 끝은 -4.5에서 비스듬한 모서리로(아래 CORNER)
    const hole = (x0, x1, y0, y1) => { const h = new THREE.Path(); h.moveTo(x0, y0); h.lineTo(x0, y1); h.lineTo(x1, y1); h.lineTo(x1, y0); h.lineTo(x0, y0); return h; };
    wall.holes.push(hole(W.x0, W.x1, W.y0, W.y1), hole(W2.x0, W2.x1, W2.y0, W2.y1), hole(D.x0, D.x1, 0, D.y1));
    add(new THREE.ExtrudeGeometry(wall, { depth: Z1 - Z0, bevelEnabled: false }).translate(0, 0, Z0), grey);
    // 간판 띠(실사: 창 위로 한참 올라간 자리, 매끈하게 칠한 회색 판, 아래에 짙은 띠 한 줄)
    const FY = 3.45, FZ = Z1 + 0.3;                                                                  // 간판 띠 밑면·앞면
    const paint = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.23, 0.23, 0.20), roughness: 0.78, envMapIntensity: 0.06 }), pil = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.24, 0.23, 0.22), roughness: 0.7, envMapIntensity: 0.06 });
    // 2026-12-15 얇게 미장한 간판과 금속 기둥에 각기 다른 빛이 떨어짐
    paint.name='Satin fascia'; pil.name='Shop jamb';
    box(-4.5, 4.05, FY, 5.2, Z1, FZ, paint);                                                        // 간판 띠
    box(-4.5, 4.05, FY - 0.037, FY + .016, Z1 + 0.012, FZ + .003, alu);                                     // 띠 밑 모서리 그늘
    box(-4.5, 4.0, W.y1, FY - 0.025, Z1, Z1 + 0.03, new THREE.MeshStandardMaterial({ name: 'Recessed header', color: 0x625b52, roughness: 0.83, envMapIntensity: 0.06 }));   // 창 머리와 띠 사이 짙은 띠
    for (const [x0, x1] of [[D.x1, W2.x0], [W2.x1, 4.0]]) {                             // 회색 기둥(세로 홈 둘)
      box(x0, x1, 0.16, FY, Z1, Z1 + 0.1, pil);   // 매끈하게 칠한 회색
      for (const f of [0.34, 0.66]) box(x0 + (x1 - x0) * f - 0.006, x0 + (x1 - x0) * f + 0.006, 0.2, FY - 0.05, Z1 + 0.1, Z1 + 0.104, alu);
    }
    // 2026-12-03 실사처럼 가게 앞에 두 단 계단: 보도·차도를 0.26m 내리고(SW), 짙은 단(0.16) → 아랫단(0.01) → 보도(-0.14)
    const SW = -0.14;
    for (const n of ['curb', 'street']) { const o = shop.getObjectByName(n); if (o) o.position.y -= 0.26; }
    box(-4.5, 4.15, SW, 0.16, Z1, Z1 + 0.42, plinth);                                               // 윗단(문턱 높이)
    for (const o of [W, W2]) box(o.x0 - 0.05, o.x1 + 0.05, 0.16, o.y0, Z1 - 0.02, Z1 + 0.06, plinth);   // 창 아래 짙은 턱(실사: 창이 0.42m부터)
    // 2026-12-12 창 주위 금속 물끊기와 턱, 틈새 고무, 기둥 하단 받침판
    const steel = new THREE.MeshStandardMaterial({ color: 0x73675a, metalness: 0.62, roughness: 0.38, envMapIntensity: 0.32 });
    for (const o of [W, W2]) {
      box(o.x0 - 0.05, o.x1 + 0.05, o.y0 - 0.052, o.y0, Z1 - 0.05, Z1 + 0.111, steel);
      box(o.x0, o.x1, o.y1 - 0.06, o.y1, Z1 - 0.01, Z1 + 0.096, alu);
      for (const x of [o.x0 + 0.012, o.x1 - 0.012]) {
        box(x - 0.012, x + 0.012, o.y0, o.y1, Z1 - 0.02, Z1 + 0.038, steel);
        box(x - 0.024, x + 0.024, o.y0, o.y1, Z1 - 0.019, Z1 + 0.002, alu);
      }
    }
    for (const [a,b] of [[D.x1,W2.x0],[W2.x1,4]]) {
      box(a, b, 0.16, 0.31, Z1 + 0.098, Z1 + 0.117, steel);
      box(a, b, 0.308, 0.321, Z1 + 0.099, Z1 + 0.12, alu);
    }
    // 바닥 석판과 계단 코를 별개로 잘라 줄눈에 실제 깊이를 줌
    for (const [x0, y, z] of [[-4.5,0.16,Z1],[-5.6,0.01,Z1 + 0.42]]) {
      const count = Math.round((4.15 - x0) / 0.72), w = (4.15 - x0) / count;
      for (let i = 0; i < count; i++) {
        const x = x0 + w * i;
        box(x + 0.003,x + w - 0.003,y,y + 0.019,z,z + 0.436,plinth);
      }
    }
    // 간판 하단 접힌 판재와 매입된 천장, 금속 이음매
    box(-4.5, 4.05, FY - 0.034, FY - 0.024, Z1 + 0.04, FZ, steel);
    for (const x of [-3.45,1.56,3.07]) box(x - 0.004,x + 0.004,FY + 0.006,5.2,FZ + 0.001,FZ + 0.01,steel);
    // 창·문 틀(짙은 알루미늄)과 유리
    const frame = (o, y0) => { const t = 0.045, z = Z1 - 0.06; box(o.x0, o.x1, o.y1 - t, o.y1, z - 0.04, z + 0.04, alu); box(o.x0, o.x1, y0, y0 + t, z - 0.04, z + 0.04, alu); box(o.x0, o.x0 + t, y0, o.y1, z - 0.04, z + 0.04, alu); box(o.x1 - t, o.x1, y0, o.y1, z - 0.04, z + 0.04, alu); };
    for (const o of [W, W2]) { frame(o, o.y0); const g = add(new THREE.PlaneGeometry(o.x1 - o.x0, o.y1 - o.y0).translate((o.x0 + o.x1) / 2, (o.y0 + o.y1) / 2, Z1 - 0.06), glazing, false); noAO.push(g); }
    box(D.x0, D.x1, D.leaf, D.leaf + 0.045, Z1 - 0.1, Z1 - 0.02, alu);                               // 문 위 가로대
    frame({ x0: D.x0, x1: D.x1, y1: D.y1 }, D.leaf);
    noAO.push(add(new THREE.PlaneGeometry(D.x1 - D.x0, D.y1 - D.leaf).translate((D.x0 + D.x1) / 2, (D.leaf + D.y1) / 2, Z1 - 0.06), glazing, false));   // 채광창
    // 얇은 커튼(2026-12-03 실사 front.webp를 크게 보고 맞춤): 크림색 얇은 천, 뒤가 희미하게 비침, 불규칙한 세로 주름, 창 머리 위부터 바닥까지.
    // 오른쪽 창의 오른쪽 커튼은 뒤 스탠드 불빛이 천을 지나 번짐(실사에서 가장 밝은 곳)
    hangCurtains({W,W2,Z0,canvasTex,add,noAO,steel,box});
    box(-5.6, 4.15, SW, 0.01, Z1 + 0.42, Z1 + 0.84, plinth);                                         // 아랫단
    for (const [y, z, x0] of [[0.16, Z1 + 0.42, -4.5], [0.01, Z1 + 0.84, -5.6]]) box(x0, 4.15, y - 0.012, y, z - 0.03, z, new THREE.MeshStandardMaterial({ color: 0x3a3833, roughness: 0.8, envMapIntensity: 0.06 }));   // 계단 모서리(조금 밝은 띠)
    const mat = new THREE.MeshStandardMaterial({ color: 0x171615, roughness: .91, envMapIntensity: 0.042 });
    box(D.x0 - 0.15, D.x1 + 0.1, 0.179, 0.189, Z1 + 0.04, Z1 + 0.42, mat);                            // 발판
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
      lb(0, len, W.y1, FY, -0.02, 0.1, new THREE.MeshStandardMaterial({ color: 0x625b52, roughness: 0.83, envMapIntensity: 0.06 }));
      lb(0, len, FY, 5.2, -0.2, 0.1, paint);                                                                            // 꺾인 간판 띠
      lb(0, len, 5.2, 7.5, 0.05, 0.3, new THREE.MeshStandardMaterial({ color: new THREE.Color(0.32, 0.31, 0.29), roughness: 0.85, envMapIntensity: 0.06 }));                                               // 꺾인 윗층 벽
      const warm = new THREE.Mesh(new THREE.PlaneGeometry(len, 2.6), new THREE.MeshBasicMaterial({ map: canvasTex(64, 128, (c, w, h) => { const gr = c.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, '#2a1a10'); gr.addColorStop(0.55, '#6a3c1c'); gr.addColorStop(1, '#2a1a10'); c.fillStyle = gr; c.fillRect(0, 0, w, h); }) }));
      warm.position.set(len / 2, 1.6, 0.55); warm.rotation.y = Math.PI; g.add(warm); noAO.push(warm);              // 유리 너머 따뜻한 안쪽(은은히)
    }
    entrance({W,W2,D,Z1,FZ,FY,add,box,steel,alu,noAO,mat,canvasTex});
    // 2026-12-16 21:9 화면에 맞춰 모서리 너머 옆 가게와 보도까지 이어짐.
    laneShops({shop,Z1,SW,add,canvasTex,alu,steel,mat,glazing,noAO});
    // 2026-12-15 입간판은 종이 양면과 바닥에 닿는 발을 따로 둠
    const board = new THREE.MeshStandardMaterial({ color: 0xe6e2da, roughness: 0.75, envMapIntensity: 0.06 });
    { const ab = new THREE.Group(); ab.position.set(-2.076, SW, ROOM.z1 + 1.86); ab.rotation.y = -.394; ab.scale.setScalar(1.116); shop.add(ab);   // 실사처럼 비스듬히 놓인 A자 입간판
      const frameM = new THREE.MeshStandardMaterial({ color: 0x775b44, roughness: 0.51, envMapIntensity: 0.13 });
      for (const sgn of [-1, 1]) { const leaf = new THREE.Group(); leaf.position.set(0, 0.92, 0); leaf.rotation.x = -sgn * .183; ab.add(leaf);   // 위 경첩에서 두 판이 벌어짐
        const b = new THREE.Mesh(RBox(0.58, 0.9, 0.022, 0.009), board); b.castShadow = true; b.position.set(0, -0.45, sgn * 0.012); leaf.add(b);
        for (const x of [-0.3, 0.3]) { const f = new THREE.Mesh(RBox(0.024, 0.94, 0.03, 0.006), frameM); f.position.set(x, -.462, sgn*.012); f.castShadow=true; leaf.add(f);
          const shoe=new THREE.Mesh(RBox(.029,.019,.039,.004),alu);
          shoe.position.set(x,-.927,sgn*.012); leaf.add(shoe); } }
      // 2026-12-12 입간판의 작은 활자와 벌어지는 다리를 잡는 가로끈
      const print = canvasTex(384, 576, (ctx,w,h) => {
        ctx.fillStyle = '#d8cbb5'; ctx.fillRect(0,0,w,h);
        ctx.textAlign = 'center'; ctx.fillStyle = '#392c21'; ctx.font = '80px Georgia'; ctx.fillText('mori',w/2,202);
        ctx.fillRect(161,262,62,2); ctx.font = '23px serif'; ctx.fillText('밤의 촉감 바',w/2,346);
      });
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.54,0.81), new THREE.MeshStandardMaterial({map:print,roughness:0.9,envMapIntensity:0.16}));
      panel.position.set(0,-0.45,0.024); ab.children[1].add(panel);
      const back=panel.clone(); back.position.z=-.024; back.rotation.y=Math.PI; ab.children[0].add(back);
      for (const x of [-0.293,0.293]) {
        const tie = new THREE.Mesh(new THREE.BoxGeometry(0.008,0.015,0.262),frameM);
        tie.position.set(x,0.28,0); ab.add(tie);
      }
      const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.6, 12).rotateZ(Math.PI / 2), frameM); hinge.position.set(0, 0.925, 0); ab.add(hinge); }
    // 창 너머(실사 front.webp를 크게 보고 맞춤): 길에서 창으로 보이는 가게 앞쪽 공간. 홀 카메라(안쪽을 보는 쪽)의 화면 밖 자리에만 둠
    // 왼쪽: 두꺼운 아치 벽 너머 작은 구석 — 등불에 주황으로 물든 왼쪽 벽, 두꺼운 회색 선반 위 종이 등불·짙은 나무 상자·화분·촛불·가는 꽃병, 아래 세로 칸 수납장과 병
    // 오른쪽: 베이지 바 카운터(위에 쌓은 나무 장난감·찻주전자·작은 화분), 바 의자, 모니터 놓인 흰 책상, 흰 틀 창 너머 환한 흰 방(칸 선반·화분), 커튼 뒤 나무 의자
    const arch = new THREE.MeshStandardMaterial({ name: 'Arch plaster', envMapIntensity: 0.15 }), oak = new THREE.MeshStandardMaterial({ name: 'Front oak', envMapIntensity: 0.15 });
    const solid = (c, rough = 0.8, emi) => new THREE.MeshStandardMaterial({ color: new THREE.Color(...c), roughness: rough, envMapIntensity: 0.08, ...(emi ? { emissive: new THREE.Color(...emi) } : {}) });
    const cyl = (r0, r1, h, x, y, z, m, seg = 16) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), m); o.position.set(x, y + h / 2, z); o.castShadow = true; shop.add(o); return o; };
    const leaves=(x,y,z,n,size)=>windowPlant(shop,x,y,z,n,size);
    const leafM = solid([0.16, 0.22, 0.1], 0.8);
    {
      const cx = (W.x0 + W.x1) / 2, r = 1.0, ys = 1.72, NZ = 2.56;   // 아치 가운데, 반지름, 아치가 시작하는 높이, 구석 뒤 벽
      const sh = new THREE.Shape(); sh.moveTo(ROOM.x0, 0); sh.lineTo(-1.56, 0); sh.lineTo(-1.56, 3.14); sh.lineTo(ROOM.x0, 3.14); sh.lineTo(ROOM.x0, 0);
      const h = new THREE.Path();
      h.moveTo(cx - r, 0.02); h.lineTo(cx + r, 0.02); h.lineTo(cx + r, ys); h.absarc(cx, ys, r, 0, Math.PI, false); h.lineTo(cx - r, 0.02); sh.holes.push(h);
      add(new THREE.ExtrudeGeometry(sh, { depth: 0.24, bevelEnabled: false, curveSegments: 40 }).translate(0, 0, 3.38), arch);   // 두꺼운 아치 벽(실사: 아치 안쪽 면이 깊게 보임)
      const niche = solid([0.3, 0.19, 0.11], 0.9), warm = solid([0.55, 0.34, 0.17], 0.9);
      niche.name='Window niche';
      box(ROOM.x0, -1.56, 0, 3.14, NZ - 0.06, NZ, niche);                                                                          // 구석 뒤 벽
      box(-1.62, -1.56, 0, 3.14, NZ, 3.38, niche);                                                                                 // 오른쪽 옆 벽
      box(cx - r - 0.06, cx - r, 0, 3.14, NZ, 3.38, warm);                                                                         // 왼쪽 옆 벽: 등불에 주황으로 물듦
      // 두꺼운 회색 선반과 아래 세로 칸 수납장(안에 병 그림자)
      const shelfM = solid([0.42, 0.4, 0.36], 0.7), cab = solid([0.05, 0.045, 0.04], 0.6), slat = solid([0.12, 0.1, 0.08], 0.7);
      shelfM.name='Niche stone';
      box(cx - 0.95, cx + 0.95, 1.02, 1.16, NZ, NZ + 0.4, shelfM);
      box(cx - 0.8, cx + 0.8, 0, 1.02, NZ, NZ + 0.34, cab);
      for (let i = 0; i <= 4; i++) box(cx - 0.8 + i * 0.4 - 0.012, cx - 0.8 + i * 0.4 + 0.012, 0.02, 1.0, NZ + 0.34, NZ + 0.36, slat);
      const bottle = solid([0.1, 0.08, 0.06], 0.3);
      for (let i = 0; i < 6; i++) cyl(0.03, 0.035, 0.2 + (i % 3) * 0.06, cx - 0.65 + i * 0.26, 0.45, NZ + 0.2, bottle, 10);
      // 선반 위: 종이 등불(속에서 빛남), 짙은 나무 상자, 화분, 촛불, 가는 꽃병
      const paper = new THREE.MeshStandardMaterial({ color: 0xf0d2a8, emissive: new THREE.Color(1, .36, .065), emissiveIntensity: 1.39, roughness: 0.9 });
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.138, .146, .336, 64, 1, true), Object.assign(paper, { side: THREE.DoubleSide })); lamp.position.set(cx - .32, 1.398, NZ + .208); shop.add(lamp); noAO.push(lamp);   // 천 갓 스탠드(네모 덩이 대신)
      { const baseM = new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: 0.35, metalness: 0.2 }); const st = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 12), baseM); st.position.set(cx - .32, 1.26, NZ + .208); shop.add(st);
        const ft = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.025, 32), baseM); ft.position.set(cx - .32, 1.17, NZ + .208); shop.add(ft); }
      alcoveFinish({shop,cx,NZ,lamp,canvasTex,steel,alu});
      connect(circuit.linen,paper,'emissiveIntensity');
      connect(circuit.linen,paper,'color',.118);
      const ll = new THREE.PointLight(0xffa55b, .505, 1.247, 2); ll.position.set(cx - .355, 1.405, NZ + .331); shop.add(ll);       // 종이 등불 빛
      connect(circuit.linen,ll);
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
      const wallM = solid([0.372, 0.3, 0.227], 0.85), wf = solid([0.9, 0.89, 0.86], 0.6), whiteRoom = solid([0.8, 0.85, 0.9], 0.9, [.123,.176,.251]);
      wallM.name='Window return'; whiteRoom.name='Workroom';
      const iw = new THREE.Shape(); iw.moveTo(0.9, 0); iw.lineTo(ROOM.x1, 0); iw.lineTo(ROOM.x1, 3.14); iw.lineTo(0.9, 3.14); iw.lineTo(0.9, 0);
      const OP = [[1.04, 1.984], [2.105, 3.112]];
      for (const [x0, x1] of OP) { const hp = new THREE.Path(); hp.moveTo(x0, 0.75); hp.lineTo(x1, 0.75); hp.lineTo(x1, 2.526); hp.lineTo(x0, 2.526); hp.lineTo(x0, 0.75); iw.holes.push(hp); }
      add(new THREE.ExtrudeGeometry(iw, { depth: 0.06, bevelEnabled: false }).translate(0, 0, RZ - 0.03), wallM);
      for (const [x0, x1] of OP) for (const [a0, a1, b0, b1] of [[x0 - 0.05, x0, 0.72, 2.549], [x1, x1 + 0.05, 0.72, 2.549], [x0 - 0.05, x1 + 0.05, 2.50, 2.549], [x0 - 0.05, x1 + 0.05, 0.72, 0.77]]) box(a0, a1, b0, b1, RZ + 0.03, RZ + 0.07, wf);   // 흰 틀
      box(0.9, 3.3, 0, 3.14, BZ - 0.05, BZ, whiteRoom); box(0.9, 0.96, 0, 3.14, BZ, RZ - 0.03, whiteRoom); box(3.24, 3.3, 0, 3.14, BZ, RZ - 0.03, whiteRoom);   // 흰 방 벽
      box(0.9, 3.3, 2.9, 2.95, BZ, RZ - 0.03, whiteRoom); box(0.9, 3.3, 0, 0.02, BZ, RZ - 0.03, solid([0.7, 0.7, 0.68], 0.8));       // 흰 방 천장·바닥
      // 2026-12-15 뒤쪽 약장의 몸통, 상판과 서랍의 앞판은 따로 만들어 창을 지날 때 깊이가 드러나게 함.
      box(2.3, 3.2, .7, 1.6, BZ, BZ + .32, wf);
      const cub = solid([.802,.789,.742],.755,[.031,.048,.082]);
      cyl(.07,.06,.12,2.9,1.643,BZ+.16,wf);
      leaves(2.9,1.768,BZ+.16,12,.06,solid([.3,.45,.22],.8));
      // 모니터 놓인 흰 책상(실사: 카운터 왼쪽, 바 의자 뒤)과 왼쪽 커튼 뒤 흰 기둥
      box(0.88, 1.3, 0.9, 0.931, 2.45, 2.75, wf); for (const x of [0.93, 1.26]) box(x, x + 0.03, 0, 0.9, 2.47, 2.73, wf);
      box(0.98, 1.26, 0.96, 1.16, 2.52, 2.54, solid([0.05, 0.05, 0.05], 0.3)); box(1.1, 1.14, 0.93, 0.96, 2.53, 2.57, solid([0.05, 0.05, 0.05], 0.3));
      noAO.push(add(new THREE.PlaneGeometry(0.26, 0.18).translate(1.12, 1.06, 2.542), new THREE.MeshBasicMaterial({color:new THREE.Color(.125,.14,.154)}), false));   // 모니터 화면
      box(0.44, 0.54, 0, 3.14, 3.48, 3.65, wf);                                                                                         // 흰 기둥(홀 카메라 화면 밖)
      // 베이지 바 카운터와 위의 소품
      const beige = solid([0.55, 0.47, 0.37], 0.65);
      // 2026-12-12 창가 수납장에 문짝, 손잡이, 위판 아래 그늘과 들어간 하부를 구성
      box(1.29, 2.31, 0, 0.095, 2.8, 3.24, oak);
      box(1.25, 2.35, 0.095, 1.15, 2.75, 3.28, beige);
      for (const x of [1.26, 1.805]) {
        box(x, x + 0.535, 0.106, 1.124, 3.28, 3.307, oak);
        // 손잡이의 봉과 받침은 teaWindow에서 수건과 함께 만든다.
      }
      box(1.25, 2.35, 1.125, 1.15, 2.75, 3.298, alu); box(1.2, 2.4, 1.15, 1.19, 2.7, 3.33, Object.assign(beige.clone(), {name:'Display stone'}));
      windowFurniture({add,oak,steel,other:alu,ivory:wf,cub});
      windowDisplay({add,box,steel,oak,alu});
      cyl(.052,.039,.079,1.434,1.19,3.045,beige); leaves(1.434,1.282,3.045,12,.046,leafM);                                    // 작은 화분
      const fl = new THREE.PointLight(0xffb070, 1.46, 1.28, 2); fl.position.set(W2.x1 - 0.3, 1.9, Z0 - 0.3); shop.add(fl);
      teaPhase=teaWindow({shop,steel,oak,alu,wf,fl,add,canvasTex,noAO});
    }
    Object.assign(SKIN, {
      'Satin fascia': ['plaster', 1.83, 1.44, .825], 'Shop jamb': ['plaster',1.44,1.334,.63],
      'Window niche': ['plaster',1.09,.911,.93], 'Window return': ['plaster',1.79,1.65,.89],
      'Niche stone':['pave',.871,2.4,.65], 'Display stone':['pave',.837,2.2,.57],
    });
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
    const rail=o.material.name==='Cabinet rail';
    if (rail) g.computeBoundingBox();
    const upright=rail && g.boundingBox.max.y-g.boundingBox.min.y>.14;
    nm.getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < P.count; i++) {
      vv.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); nn.fromBufferAttribute(N, i).applyMatrix3(nm);
      const ax = Math.abs(nn.x), ay = Math.abs(nn.y), az = Math.abs(nn.z), [a, b] = ay > ax && ay > az ? [vv.x, vv.z] : ax > az ? (vert ? [vv.y, vv.z] : [vv.z, vv.y]) : [vv.x, vv.y];
      if (upright || o.material.name === 'Leg walnut' || o.material.name === 'Quarter sawn oak') {
        uv[i*2] = vv.y/size; uv[i*2+1] = (vv.x*.86+vv.z*.61)/size; continue;
      }
      uv[i * 2] = a / size; uv[i * 2 + 1] = b / size;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const m = o.material; if (skinned.has(m)) return; skinned.add(m);
    m.map = surfT(`${k}_b.jpg`); m.normalMap = surfT(`${k}_n.jpg`, false); m.roughnessMap = surfT(`${k}_r.jpg`, false);
    m.color.setScalar(tint); m.roughness = rough; m.metalness = 0; m.normalScale.setScalar(k === 'brick' ? 1.8 : k === 'floor' ? 1.3 : 1.1); if(rail){m.normalScale.setScalar(.26);m.roughnessMap=null;m.color.setRGB(.31,.19,.094);} m.needsUpdate = true;   // 벽돌 줄눈과 마루 이음매가 빛에 도드라지게
    // 받침은 대리석 무늬 대신 실사(jar_wave.webp)처럼 짙은 남색 무광 칠(아래 pedStone)
  });
  // 2026-12-03 3D 사실감(실사 기계 자리 사진에 맞춤): 카운터 윗면은 구운 간접광을 줄여(아래 lmTop) 위에서 떨어지는 빛 웅덩이가 보이게,
  // 나무 색은 주황 등불 아래에서 분홍빛으로 뜨지 않게 살짝 식힘
  shop.traverse((o) => { if (o.isMesh && o.material.name === 'Basalt and shell terrazzo' && !o.material.userData.honey) { o.material.userData.honey = true; o.material.normalScale?.setScalar(0.8); o.material.color.setRGB(.685,.531,.269); o.material.roughness = .62; o.material.userData.lmTop = true;
    // 2026-12-12 상판을 실제 판재 폭에 맞춰 이어 붙이고 잘린 가장자리와 회전판 밑의 그늘을 반영
    o.material.onBeforeCompile = (sh) => {
      sh.vertexShader = 'varying vec3 oakPos;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\noakPos=(modelMatrix*vec4(transformed,1.)).xyz;');
      sh.fragmentShader = 'varying vec3 oakPos;\n' + sh.fragmentShader.replace('#include <map_fragment>', `
        vec2 plank = oakPos.xz + vec2(0.,1.2);
        // 2026-12-15 중앙 원판은 상판에서 끊어져 있으므로 목리도 약간 틀어짐
        vec2 boards=length(plank)<.502 && oakPos.y>1.054 ? mat2(.975,.222,-.222,.975)*plank+vec2(.47,.19) : plank;
        float row=(boards.y+.05)*5.18;
        float seed = fract(sin(floor(row)*73.49)*127.41);
        float plankRate=.95+.1*seed;
        vec2 topUV=boards*vec2(.451*plankRate,.69)+vec2(seed,seed*.59);
        // 넓은 참나무판의 옹이 주위에서 나이테가 돌고, 양쪽으로 가늘게 빠진다.
        vec2 bend=(vec2(boards.x-(seed-.47)*3.6,(fract(row)-(.35+.29*seed))*.193))*vec2(6.62,22.4);
        float knot=length(bend);
        float knotMask=smoothstep(.49,.76,seed);
        topUV.y+=.032*exp(-knot*knot*.66)*bend.y*knotMask;
        topUV.y+=.00181*sin(boards.x*4.+seed*15.)+.00097*sin(boards.x*8.9+seed*9.5);
        float side = smoothstep(.02,.12,1.-abs(normalize(cross(dFdx(oakPos),dFdy(oakPos))+vec3(0.,1.e-12,0.)).y));
        vec2 rimUV = vec2(atan(plank.x,plank.y)*.795775,oakPos.y*1.9);
        vec3 oak = mix(texture2D(map,topUV).rgb,texture2D(map,rimUV).rgb,side);
        float groove = 1.-smoothstep(0.,.008+fwidth(row),min(fract(row),1.-fract(row)));
        float rad = length(plank);
        float oilBand=smoothstep(.097,.145,abs(fract(row)-.5))*(1.-side);
        float rings=(.515+.48*cos(24.*knot-3.*sin(bend.x*3.)))*exp(-knot*knot*.85);
        oak*=1.-knotMask*(.39*exp(-knot*knot*6.)+.185*rings)*(1.-side);
        float bevel=smoothstep(1.732,1.89,rad);
        float cutEnd=abs(plank.x)/max(rad,.01);
        float endGrain=mix(.978,.813,smoothstep(.47,.93,cutEnd)*side);
        oak*=endGrain;
        // 조명 아래 기름을 먹인 참나무판. 결마다 겉면의 요철과 마모 정도가 조금씩 다르다.
        float layer=boards.y*269.+.91*sin(boards.x*5.9+seed*13.7)+.46*sin(boards.x*9.2+boards.y*31.)
          + 5.3*exp(-dot(bend,bend)*.42)*bend.y*knotMask;
        float seen=1.-smoothstep(1.5,3.15,fwidth(layer));
        float vein=sin(layer+sin(layer*.45)*.86)*seen;
        float section=.5+.5*sin(layer*.313+seed*12.1);
        float pores=clamp((oak.g-.41)*2.,-.51,.52);
        float ringsWide=.056*vein+.046*(section-.5)+pores*.24;
        float boardVar=(seed-.41)*.17;
        float split=min(fract(row),1.-fract(row));
        float line=1.-smoothstep(0.,.015+fwidth(row)*.73,split);
        // 두 개의 물자국은 바깥쪽에 남은 호만 보인다. 둥근 자국과 빛은 같은 좌표에서 계산한다.
        vec2 cup=plank-vec2(-.264,1.487);
        vec2 cup2=plank-vec2(-1.507,.141);
        float tide=abs(length(cup)-.0423-.0016*sin(cup.y*145.));
        float tide2=abs(length(cup2)-.0372+.0011*sin(cup2.x*187.));
        float mark=(1.-smoothstep(.0004,.0041+fwidth(tide),tide))*(.26+.63*smoothstep(-.03,.035,cup.x+cup.y))
          + (1.-smoothstep(.00033,.0038+fwidth(tide2),tide2))*(.57+.27*sin(cup2.y*118.));
        mark*=1.-side;
        float palm=(.41+.29*cos(atan(plank.x,plank.y)*6.-.81)+.26*section)*smoothstep(1.56,1.824,rad);
        oak*=max(.44,1.+(ringsWide+boardVar)*(1.-side)-.145*line-.248*mark);
        oak*=vec3(.946,.902,.850)*(1.-.047*groove);
        oak=mix(oak,oak*vec3(1.047,1.065,1.105),palm);

        // 2026-12-12 육각 배치를 접어서 가까운 홈과 황동 받침의 경계에 접촉 그늘, 닳은 테를 만듦
        float phi = mod(atan(plank.x,plank.y)+.523599,1.047198)-.523599;
        vec2 sector = vec2(sin(phi),cos(phi))*rad;
        float wellDist = abs(length(sector-vec2(0.,1.24))-.304);
        float dockDist = max(0.,length(sector-vec2(.4472,1.3055))-.059);
        float wear = smoothstep(1.72,1.894,rad) + .65*exp(-wellDist*56.);
        diffuseColor.rgb *= (1.-.59*exp(-dockDist*66.))*(1.-.51*exp(-wellDist*144.));
        diffuseColor.rgb *= mix(vec3(1.),vec3(1.18,1.23,1.34),wear);
        diffuseColor.rgb *= .647+.437*exp(-dot(plank+vec2(.74,.33),plank+vec2(.74,.33))*.71);
        diffuseColor.rgb *= max(vec3(.015),oak*1.896-.139) * (.862+.29*seed) * (1.-.383*groove*(1.-side));
        diffuseColor.rgb *= 1.-.42*exp(-abs(rad-.51)*32.)*(1.-smoothstep(1.05,1.07,oakPos.y));
        diffuseColor.rgb *= .8+.2*smoothstep(1.,1.05,oakPos.y);
      `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        // 2026-12-12 판재별 오일 광택과 자주 만지는 가장자리의 마찰 차이
        roughnessFactor = clamp(.343+.251*texture2D(roughnessMap,topUV).g-.145*wear+.071*seed+.04*oilBand-.076*palm+.12*mark-.036*vein,.21,.77);
      `).replace('#include <opaque_fragment>',`
        vec3 fromEye=normalize(oakPos-cameraPosition);
        vec3 mirror=reflect(fromEye,inverseTransformDirection(normal,viewMatrix));
        vec2 onCeiling=oakPos.xz+mirror.xz*(2.61-oakPos.y)/max(mirror.y,.05);
        vec2 lampDelta=onCeiling-vec2(.95,-2.6);
        vec2 leftDelta=onCeiling-vec2(-2.38,-2.2);
        float gloss=exp(-dot(lampDelta,lampDelta)*1.08)+exp(-dot(leftDelta,leftDelta)*1.26);
        // 2026-12-15 유백등 네 개와 선반의 넓은 반사. 닳은 모서리는 부드러운 하이라이트로만 보임
        vec2 nearL=onCeiling-vec2(-2.36,-.5), nearR=onCeiling-vec2(2.6,.6);
        gloss+=exp(-dot(nearL,nearL)*.97)+exp(-dot(nearR,nearR)*1.17);
        float glare=0.;
        vec2 streak=vec2(1.16,.273);
        vec2 e=lampDelta*streak;glare+=exp(-dot(e,e)*3.47);
        e=leftDelta*streak;glare+=exp(-dot(e,e)*4.21);
        e=nearL*streak;glare+=exp(-dot(e,e)*3.81);
        e=nearR*streak;glare+=exp(-dot(e,e)*4.15);
        float eye=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
        float facing=smoothstep(.08,.25,mirror.y)*(1.-side);
        float fibers=clamp(.81+1.58*(oak.g-.386),.34,1.48);
        outgoingLight+=vec3(.191,.129,.069)*facing*(gloss+1.373*glare)*fibers;
        float accent=(.16+1.18*wear)*smoothstep(.07,.31,mirror.y);
        outgoingLight+=vec3(.113,.073,.038)*accent*pow(1.-eye,1.427)*(.49+gloss)*fibers;
        outgoingLight+=vec3(.135,.068,.024)*facing*pow(1.-eye,2.)*smoothstep(.29,.94,-mirror.z);
        float rounding=smoothstep(1.856,1.906,rad)*smoothstep(1.004,1.045,oakPos.y);
        float rimLight=pow(1.-eye,2.9)*(.42+.46*section+.23*seed);
        outgoingLight+=vec3(.145,.090,.044)*rounding*(.74+rimLight);
        outgoingLight+=vec3(.084,.057,.031)*palm*rimLight*fibers;
        outgoingLight*=1.-.072*mark;
        outgoingLight*=max(.5,1.-.052*(1.-side)+.03*vein);

        #include <opaque_fragment>
      `);
    };
    o.material.customProgramCacheKey=()=>'counter-boards-worn'; } });
  const TINT = { 'Shelf base': [0.2, 0.3, 0.75], 'Wet aggregate': [1.9, 1.85, 1.75], 'Blue limestone': [1.3, 1.25, 1.2], 'Arch plaster': [0.23, 0.18, 0.14], 'Front oak': [0.66, 0.56, 0.42], 'Grey render': [0.72, 0.71, 0.68], 'Plinth stone': [0.85, 0.8, 0.72], 'Lime and chalk': [6.2, 5.5, 4.5], 'Ceiling plaster': [3.9, 3.4, 2.8], 'Floor boards': [2.36, 2.02, 1.57], 'Seat walnut':[.527,.396,.269], 'Leg walnut':[.48,.36,.235], 'Trim oak': [0.4, 0.25, 0.117], 'Lower plaster': [3.9, 3.35, 2.65] };   // 2026-12-03 홀 실사 색에 맞춘 값(회벽 사진이 회색이라 따뜻한 크림으로 올림)
  shop.traverse((o) => { const t = o.isMesh && TINT[o.material.name]; if (t) o.material.color.setRGB(...t); });
  // 2026-12-12 회벽과 천장에는 같은 미장 사진을 적용하고 색과 밝기를 따로 조절
  shop.traverse((o) => { if (o.isMesh && o.material.name === 'Drawer pull') o.material.color.setRGB(0.22, 0.18, 0.14); });
  // 2026-12-12 상판과 하부 몰딩 가까이에서 반사가 줄어드는 원목 살
  const slat = shop.getObjectByName('counter_3')?.material;
  if (slat) {
    slat.color.setRGB(.235,.174,.105); slat.roughness=.69; slat.envMapIntensity=.095;
    slat.onBeforeCompile=sh=>{
      sh.vertexShader='varying vec3 barPoint;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nbarPoint=(modelMatrix*vec4(transformed,1.)).xyz;');
      sh.fragmentShader='varying vec3 barPoint;\n'+sh.fragmentShader.replace('#include <opaque_fragment>',`
        float occlusion=.33+.67*smoothstep(.065,.44,barPoint.y)*(1.-smoothstep(.66,.991,barPoint.y));
        float under=.62+.38*smoothstep(.056,.42,barPoint.y);
        outgoingLight *= occlusion*under*.68;
        #include <opaque_fragment>`);
    };
    slat.customProgramCacheKey=()=>'mori-slat';
  }
  // 2026-12-15 얕은 미장 마감. 표면 결이 간판 획보다 앞서 보이지 않도록 높이를 줄임
  shop.traverse(({ material: m })=>{
    if(!m?.normalScale) return;
    if(m.name==='Satin fascia') m.normalScale.setScalar(.275);
    if(m.name==='Shop jamb') m.normalScale.setScalar(.105);
    if(m.name==='Window niche') m.normalScale.setScalar(.43);
    if(m.name==='Window return') m.normalScale.setScalar(.31);
  });
  const PAINT = { 'Lime and chalk': [1.16, 1.02, 0.82], 'Lower plaster': [1.21, .91, .6], 'Ceiling plaster': [3.45, 2.98, 2.09] };
  shop.traverse((o) => { const c = o.isMesh && PAINT[o.material.name]; if (!c || o.material.userData.painted) return; o.material.userData.painted = true;
    // 2026-12-12 미장의 결을 얇게 남기고 실제 벽등 위치에서 둥글게 떨어지는 빛을 계산
    const m = o.material;
    m.roughness = .91; m.envMapIntensity = .27; m.normalScale.setScalar(.72); m.color.setRGB(...c);
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = 'varying vec3 vWall;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWall = (modelMatrix * vec4(transformed,1.)).xyz;');
      sh.fragmentShader = 'varying vec3 vWall;\n' + sh.fragmentShader.replace('#include <map_fragment>', `
        vec3 tint = texture2D(map,vMapUv).rgb;
        diffuseColor.rgb *= clamp(.44 + tint * 2.88,.61,1.48);
        float base = smoothstep(.0,.54,vWall.y);

        float seam = abs(vWall.y-.93);
        diffuseColor.rgb *= (.56 + .44 * base) * (1.-.4*exp(-seam*21.));
        float side = abs(vWall.x)>4.96 ? 1.:0.;
        float edgeDist = mix(abs(abs(vWall.x)-5.),abs(vWall.z+6.),side);
        diffuseColor.rgb *= (.58+.42*smoothstep(.0,.54,edgeDist))*(1.-.38*exp(-abs(vWall.y-3.03)*9.));`).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        vec3 lampD = vWall - vec3(-4.95,2.09,-2.55);
        float lampR = dot(lampD,lampD);
        reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.,.598,.288)*(.175/(lampR+.116)+.29*exp(-lampR*1.58)+3.3*exp(-lampR*10.4));   // 2026-12-15 벽등 바로 뒤의 좁은 번짐과 벽을 타고 내려가는 빛을 따로 계산`);
    };
    m.customProgramCacheKey = () => 'mori-interior-lime'; o.material.needsUpdate = true; });
  shop.traverse((o) => { if (o.isMesh && o.material.name === 'Shelf walnut') o.material.color.setRGB(0.51, 0.32, 0.15); });   // 2026-12-03 실사 선반의 꿀빛 오크(회색 오크 사진을 따뜻하게)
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
    const pot = await planter;
    const put = (g, x, z, size, ry, y = 0.12) => {                                                    // y 기본값은 연석 높이
      if (!g) return; const o = g.clone(true), b = new THREE.Box3().setFromObject(o), s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()), w = new THREE.Group();
      o.position.set(-c.x, -b.min.y, -c.z); w.add(o); w.scale.setScalar(size / Math.max(s.x, s.y, s.z)); w.rotation.y = ry; w.position.set(x, y, z);
      w.traverse((m) => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; m.material.envMapIntensity = 0.06; } }); scene.add(w);
    };
    // 2026-12-12 멀리서 알파 잎이 점처럼 사라지지 않게 중심맥을 따라 실제로 굽은 잎을 만듦
    const green = new THREE.MeshStandardMaterial({ color: 0x56633a, side: THREE.DoubleSide, roughness: 0.62, envMapIntensity: 0.38 });
    const plant = (x,y,z,size) => {
      const blades = [];
      for (let i = 0; i < 34; i++) {
        const a = i * 2.39996, spread = 0.14 + (i % 11) * 0.061;
        const reach = size * (0.58 + 0.27 * Math.sin(12.34 * i));
        const g = new THREE.PlaneGeometry(1,1,2,10), pos = g.attributes.position;
        for (let j = 0; j < pos.count; j++) {
          const u = 2 * pos.getX(j), v = pos.getY(j) + 0.5;
          const breadth = size * (0.002 + 0.057 * Math.sin(Math.PI * v) ** 1.7);
          pos.setXYZ(j, u * breadth, reach * (v - spread * v * v) + Math.abs(u) * breadth * 0.38, reach * spread * v ** 1.4);
        }
        g.computeVertexNormals(); g.rotateY(a); g.translate(x, y, z); blades.push(g);
      }
      const leaves = new THREE.Mesh(mergeGeometries(blades), green);
      leaves.castShadow = leaves.receiveShadow = true; shop.add(leaves);
    };
    put(pot, -3.1, 3.55, 0.5, 0.3, 0); plant(-3.1, 0.36, 3.55, 0.67);
    put(pot, -3.39, 2.8, 0.19, 1.9, 1.16); plant(-3.39, 1.30, 2.8, 0.48);
    put(pot, -4.54, -4.83, 0.48, 0.1, 0); plant(-4.54, 0.33, -4.83, 0.86);
  }
  // 2026-12-12 홀 실사처럼 상판은 비워 두고 홈 둘레의 절단면과 홈 안쪽 그늘을 분리
  {
    const lining = new THREE.MeshStandardMaterial({ color: 0x28180d, roughness: .76, side: THREE.BackSide, envMapIntensity: .08 });
    const wood = new THREE.MeshStandardMaterial({ color: 0xbc884f, roughness: .58, map: surfT('oak_b.jpg'), envMapIntensity: .22 });
    const rings = [], walls = [];
    for (const { c } of wells) {
      rings.push(new THREE.TorusGeometry(.302,.005,6,80).rotateX(Math.PI/2).translate(c.x,TOP-.002,c.z));
      walls.push(new THREE.CylinderGeometry(.296,.296,.068,64,1,true).translate(c.x,TOP-.039,c.z));
    }
    shop.add(new THREE.Mesh(mergeGeometries(rings),wood),new THREE.Mesh(mergeGeometries(walls),lining));
  }
  // 블렌더 Cycles로 구운 간접광(벽·바닥에서 튕겨 퍼지는 빛)과 구석 그늘을 두 번째 UV(uv1)로 붙임. 굽는 법은 model/bake/README.md
  // 구운 빛이 바닥 밝기를 맡으므로, 고르게 밝히던 반사 조명(env)과 하늘빛(hemi)은 실내에서 낮춤
  {
    const tl = new THREE.TextureLoader(), lt = (f, srgb) => { const t = tl.load(new URL(`assets/models/${f}`, import.meta.url).href); t.flipY = false; t.channel = 1; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
    const LM = lt('shop_lm.webp', true), AO = lt('shop_ao.webp', false), done = new Set();
    shop.traverse((o) => {
      if (!o.isMesh || !o.geometry.attributes.uv1 || done.has(o.material)) return; done.add(o.material);
      Object.assign(o.material, { lightMap: LM, lightMapIntensity: o.material.userData.lmTop ? X.lmI * 0.21 : X.lmI, aoMap: AO, aoMapIntensity: 0.85 }); o.material.needsUpdate = true;   // 카운터 윗면은 구운 간접광을 줄여 위에서 떨어지는 빛 웅덩이가 보이게
      X.lmMats.push(o.material);
      connect(circuit.far,o.material,'lightMapIntensity',.26);
    });
  }
  if (innerPanel) innerPanel.material = Object.assign(innerPanel.material.clone(), { lightMap: null, aoMap: null });   // 구운 빛용 두 번째 UV가 없는 판이라 구운 빛은 빼고 씀
  // 2026-12-14 휴대폰을 가로로 들면 홀 오른쪽 끝에 오른쪽 창 안 흰 방의 옆면이 푸른 판처럼 보였음: 홀 쪽 면에 홀과 같은 벽을 덧댐
  if (innerPanel) keep(mesh(new THREE.PlaneGeometry(0.91, 3.14).rotateY(-Math.PI / 2), innerPanel.material, 0.894, 1.57, 1.955, false));
  // 2026-12-15 접합부와 선반의 모서리는 한 번에 묶어 카메라가 움직일 때도 선이 살아 있게 함
  joinery({shop,wells,SH,TOP,C,surfT,wallSpans});
  workTools({shop,canvasTex,noAO});
  const glbDoor = shop.getObjectByName('door');
  glbDoor.visible = false;   // 2026-12-03 나무 문 대신 실사처럼 짙은 알루미늄 틀의 유리문(왼쪽 경첩, 안으로 열림)
  {
    const alu = new THREE.MeshStandardMaterial({ color: 0x121314, roughness: 0.45, metalness: 0.5, envMapIntensity: 0.3 });
    const gl = new THREE.MeshStandardMaterial({ color: 0x0b0a09, transparent: true, opacity: 0.537, roughness: 0.089, metalness: 0.38, envMapIntensity: 0.29, depthWrite: false });
    reflectStreet(gl, true);
    const w = D.x1 - D.x0 - 0.01, h = D.leaf - 0.201, t = 0.06, part = (bw, bh, x, y, m, d = 0.045) => { const o = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, d), m); o.position.set(x, y, 0); o.castShadow = m === alu; door.add(o); return o; };
    part(t, h, t / 2, h / 2, alu); part(t, h, w - t / 2, h / 2, alu); part(w, t, w / 2, h - t / 2, alu); part(w, 0.12, w / 2, 0.06, alu);   // 틀(아래는 넓은 걸레판)
    noAO.push(part(w - 2 * t, h - t - 0.12, w / 2, 0.12 + (h - t - 0.12) / 2, gl, 0.01));
    // 2026-12-12 문짝의 안팎에 원통형 손잡이와 고정 나사판을 연결하고 경첩을 문 축에 맞춤
    const hardware = [];
    for (const side of [-1, 1]) {
      hardware.push(new THREE.CylinderGeometry(.020, .020, .77, 24).translate(w - 0.12, 1.14, side * 0.092));
      for (const y of [0.835,1.445]) {
        hardware.push(new THREE.CylinderGeometry(0.011,0.011,0.09,14).rotateX(Math.PI/2).translate(w - 0.12,y,side * 0.046));
        hardware.push(new THREE.CylinderGeometry(0.032,0.032,0.012,20).rotateX(Math.PI/2).translate(w - 0.12,y,side * 0.011));
      }
    }
    for (const y of [0.34,1.28,2.2]) hardware.push(new THREE.CylinderGeometry(0.014,0.014,0.132,14).translate(0,y,0.019));
    // 2026-12-12 문 가까이에서 보이는 손잡이 끝의 둥근 마감, 장식 홈과 결 방향을 따른 마모
    for(const side of [-1,1]){
      const x=w-.12,z=side*.092;
      for(const end of [-1,1]){
        hardware.push(new THREE.SphereGeometry(.020,24,12).scale(1,.46,1).translate(x,1.14+end*.385,z));
        for(const inset of [.356,.362])hardware.push(new THREE.TorusGeometry(.02,.0013,6,32).rotateX(Math.PI/2).translate(x,1.14+end*inset,z));
      }
    }
    const brushed = M.brass.clone();
    brushed.color.setHex(0xba925f); brushed.roughness=.42;
    brushed.onBeforeCompile=sh=>{
      sh.uniforms.uDoorCatch = doorGleam;
      sh.fragmentShader = 'uniform float uDoorCatch;\n' + sh.fragmentShader;
      sh.vertexShader='varying vec3 handlePoint;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nhandlePoint=position;');
      sh.fragmentShader='varying vec3 handlePoint;\n'+sh.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        float useZone=1.-smoothstep(.065,.245,abs(handlePoint.y-1.138));
        float lathe=sin(handlePoint.y*1823.)*(1.-smoothstep(.00029,.00166,fwidth(handlePoint.y)));
        float handOil=.5+.5*cos(handlePoint.y*22.37+cos(handlePoint.x*661.)*3.1);
        roughnessFactor=clamp(.391-.105*useZone+.025*lathe+.041*handOil*useZone,.227,.54);
        diffuseColor.rgb*=.75+.269*useZone+.021*lathe+.035*handOil;`);
      sh.fragmentShader=sh.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        // 문 앞에 손이 머물면 바깥쪽 황동 봉에만 좁은 띠가 비친다.
        float rod = step(.073,handlePoint.z) * smoothstep(.70,.89,handlePoint.y) * (1.-smoothstep(1.39,1.54,handlePoint.y));
        float glint = exp(-abs(handlePoint.x-.862)*114.);
        float streak = exp(-abs(handlePoint.y-.85-.56*uDoorCatch)*7.);
        float nearDoor=1.-smoothstep(2.1,6.5,distance(cameraPosition,vec3(-.65,1.36,4.255)));
        float specBand = .52+.48*cos(16.*handlePoint.y+sin(handlePoint.y*9.));
        totalEmissiveRadiance += vec3(.93,.56,.257)*rod*(.094+.64*glint)*
          ((.65-.37*nearDoor)*(.84+.37*specBand)+uDoorCatch*(.39+streak));`);
    };
    brushed.customProgramCacheKey=()=>'mori-pull-2';
    door.add(new THREE.Mesh(mergeGeometries(hardware), brushed));                             // 세로 손잡이
    door.position.set(D.x0, 0.191, ROOM.z1 + 0.22);
    swingCard = doorNotice({door,canvasTex,steel:brushed});
    // 2026-12-12 창의 아래턱 높이에 맞춘 금속 킥 플레이트와 문턱
    part(w - 2 * t, 0.135, w / 2, 0.1875, alu);
    const sill = new THREE.Mesh(RBox(w, 0.18, 0.46), alu);
    sill.position.set(D.x0 + w/2, 0.09, ROOM.z1 + 0.04); shop.add(sill);
  }
  // 2026-12-03 렉 줄이기: 코드로 만든 움직이지 않는 상자·원기둥(띠, 의자, 가게 앞 소품, 창 너머 소품)을 재질별로 한 덩어리로 합쳐 그리기 횟수를 줄임
  {
    const groups = new Map(), drop = [];
    shop.updateMatrixWorld(true);
    for (const o of [...shop.children]) {
      if (!o.isMesh || o.name || o.material.transparent || noAO.includes(o) || o.geometry.attributes.uv1 || !o.visible) continue;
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
  // 2026-12-15 큰 면 열여덟 곳에 가구와 전구가 만든 간접광을 한 번 올린 뒤 실제 화면과 같은 조건에서 미리 컴파일
  lampGlass({canvasTex,shop,noAO});
  await finishSurfaces(shop);
  scene.add(shop);
  sign.position.set(-0.76, 3.861, ROOM.z1 + 0.613); sign.scale.setScalar(1.145);
  // 2026-12-16 돌출된 금속 획의 바로 아래에 실제 단면을 따르는 얇은 음영. 가로등보다 더 밝아 보이지 않게 한다.
  const letters=new THREE.Mesh(sign.geometry,new THREE.MeshBasicMaterial({color:0x2d2013,depthWrite:false,transparent:true,opacity:.34}));
  letters.scale.set(1.17,1.16,.014);letters.position.set(-.758,3.821,ROOM.z1+.581);
  scene.add(letters);noAO.push(letters);   // 2026-12-03 짙은 회색 간판 띠 앞면(실사처럼 왼쪽으로 치우친 가는 글씨)

  const halo=lightSign(sign);scene.add(halo);noAO.push(halo);

  // 병: 유리·끈은 병 바닥 기준 좌표 그대로, 코르크는 0.212 높이 기준(코드가 0.212 위에 올림)
  const part = (n, centered) => {
    const o = jarM.getObjectByName(n), m = o.isMesh ? o : o.getObjectByProperty('isMesh', true);
    const T = m.matrixWorld.clone(); if (centered) T.setPosition(0, 0, 0);
    return { g: m.geometry.clone().applyMatrix4(T), mat: m.material };
  };
  // jar.glb: Tripo AI로 만든 병(부품별 생성)을 블렌더에서 크기만 맞추고, 코르크·끈에 Megascans 스캔 재질(Cork, Wound Rope · Fab Standard License)을 입힘(2026-11-28)
  // 선반의 많은 병은 가벼운 _lo, 가까이 보는 다섯 병은 자세한 쪽
  const glass = part('jar_glass'), cork = part('jar_cork', true);
  // 2026-12-12 멀리서도 목과 코르크가 이어지도록 단면을 돌려 병과 입구를 한 번에 만듦
  const profile = [[.001,.004],[.059,.002],[.071,.005],[.076,.012],[.077,.025],[.076,.142],
    [.074,.154],[.069,.163],[.058,.172],[.055,.18],[.056,.186],[.062,.188],[.063,.197],[.059,.202],[.052,.202],[.051,.193]];
  glassI.geometry = new THREE.LatheGeometry(profile.map(([r,y]) => new THREE.Vector2(r,y)), 24);
  corkI.geometry = new THREE.LatheGeometry([[.049,-.025],[.054,-.01],[.056,.016],[.055,.019],[.052,.021],[.0001,.021]].map(([r,y]) => new THREE.Vector2(r,y)),24);
  corkI.material = part('jar_cork_lo', true).mat;
  twineI.geometry = new THREE.TorusGeometry(.058,.0038,5,24).rotateX(Math.PI/2).translate(0,.182,0);
  const mm = new THREE.Matrix4();
  for (let i = 0; i < nJar; i++) { glassI.getMatrixAt(i, mm); twineI.setMatrixAt(i, mm); }
  twineI.instanceMatrix.needsUpdate = true;
  for (let k = 1; k <= 5; k++) {
    const J=jars[k];
    J.glass.geometry = glass.g; J.cork.geometry = cork.g;
  }
  // 2026-12-16 마개가 어두운 선반에서도 나무결로 보이도록 미세 요철의 강도를 낮춘다.
  cork.mat.color.multiply(new THREE.Color(.824,.655,.516));
  if(cork.mat.normalScale)cork.mat.normalScale.setScalar(.422);
  // 2026-12-16 스캔 코르크가 병을 덮는 실제 크기에 맞춰 결을 작게 한다. 같은 좌표를 색과 요철에 공유.
  for(const [geo,repeatX,repeatY] of [[cork.g,2.473,2.473],[corkI.geometry,1.65,.492]]){
    const uv=geo.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*repeatX,uv.getY(i)*repeatY);
  }
  cork.mat.roughness=.916;
  cork.mat.aoMapIntensity=.697;
  finishBottle({rack:jars,cork:cork.mat,merge:mergeGeometries});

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
// 불러온 모형 뒤에 가려 두고 쓰지 않는 옛 모형은 그래픽 처리 순서를 기다리지 않게 한다.
// 카메라를 돌릴 때 보이는 다른 벽과 선반은 카메라 밖이어도 전부 포함한다.
let warmed=false;
const visibleShop = new THREE.Group();
visibleShop.traverse = scene.traverseVisible.bind(scene);
const precompile = () => {
  // 2026-12-16 동시 준비가 안 되는 드라이버에서 재질이 한꺼번에 대기하면 입구와 경량 화면도 오래 멈춘다.
  // 처음 한 번, 새 프로그램이 생긴 경우에만 끝까지 보내고 다음 입력을 받는다. 매 프레임 그릴 때는 쓰지 않는다.
  if (serialShaders && !warmed) {
    warmed=true;
    return (async()=>{
      const single=new THREE.Group(), items=[];
      const gl=renderer.getContext();
      scene.traverseVisible(object=>{ if (object.material) items.push(object); });
      for (const object of items) {
        const before=renderer.info.programs.length;
        single.traverse=read=>read(object);
        renderer.setRenderTarget(composer.readBuffer);
        try { renderer.compile(single,camera,scene); }
        finally { renderer.setRenderTarget(null); }
        if (renderer.info.programs.length===before) continue;
        gl.finish();
        if (gl.isContextLost()) return;
        window.moriDoor?.loading?.();
        await new Promise(resolve=>setTimeout(resolve,8));
      }
    })();
  }

  renderer.setRenderTarget(composer.readBuffer);        // 실제로 그리는 조건(후처리 버퍼)과 같게 맞춰 컴파일. 둘러 찍는 버퍼도 같은 조건
  const done = renderer.compileAsync(visibleShop, camera, scene).catch(() => {});
  renderer.setRenderTarget(null);
  return Promise.race([done, new Promise((r) => setTimeout(r, 20000))]);
};
window.moriDoor?.loading?.();
await precompile();
window.moriDoor?.loading?.();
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
  // 2026-12-15 문 앞은 창틀과 간판의 모서리 14곳으로 다시 구한 시점. 걸어 들어갈 때 눈높이에 맞춰 12cm 올림.
  // 2026-12-12 두 창의 깊이가 드러나게 외부 시점을 옮기고 세로 화면에서는 카운터 가운데를 바라봄
  // 2026-12-16 맞은편 오른쪽에서 바라본 거리. 문을 통해 등이, 양쪽에는 서로 다른 깊이의 창이 보인다.
  get hero() {
    return {p:V(1.493,1.584,13.104),t:V(camera.aspect < .8 ? -.812 : -.352,1.962,4.22)};
  },
  front: { p: V(.192, 1.473, 12.028), t: V(-.195, 1.69, 4.22), roll: .020 },
  get hall() {
    // 2026-12-15 가로에서는 상판 끝과 등까지 한눈에, 세로에서는 가운데 홈을 기준으로 둠
    // 2026-12-16 태블릿 세로·정사각형에서도 진열장 다섯 칸이 오른쪽 밖으로 밀리지 않는다.
    const a=THREE.MathUtils.smoothstep(camera.aspect,.795,1.395);
    return { p: V(-.346,1.792,3.65).lerp(V(.049,1.646,3.218),a),
             t: V(.126,.88,-3.4).lerp(V(-1.386,.922,-3.4),a) };
  },   // 2026-12-03 홀 실사(img/store/hall.webp)와 같은 구도: 문 쪽 뒤에서 왼쪽 벽·선반·카운터를 함께
  // 2026-12-14 진열장 불이 켜질 때 홀에서 선반 쪽으로 0.7m 다가간 자리. 바라보는 방향은 홀 그대로
  get near() { const { p, t } = POSE.hall; return { p: p.addScaledVector(t.clone().sub(p).normalize(), .7), t }; },
  // 2026-12-14 돌아온 가게: 카운터 홈 여섯과 선반의 켜진 병이 한 화면에 들어오는 높은 자리. 세로 화면은 글이 아래 절반을 쓰므로 더 높은 데서 내려다보고,
  // 옆으로 긴 화면은 오른쪽이 남으므로 그만큼 더 왼쪽을 봐서 왼쪽 글과 홈이 겹치지 않게 함. 태블릿처럼 네모난 화면은 아래 zoom이 그만큼 넓혀 줌
  get back() { const a = camera.aspect; return a < .8 ? { p: V(-.6, 2.9, 3.65), t: V(.2, -1.1, -2.4) } : { p: V(-.6, 2.68, 2.5), t: V(-1.14 - Math.max(0, a - 1.78) * .9, .62, -3) }; },
  shelf: { p: V(DISP.x, PL_H + 0.195, DISP.z + 0.87), t: V(DISP.x, PL_H + 0.1, DISP.z) },   // 좁은 화각(30도)에 맞춰 0.64m → 0.87m로 물러섬   // 받침 위 병 하나가 화면 가운데에 크게
  seat: { p: V(W0.c.x + 0.1, 1.8, W0.c.z + 1.2), t: V(W0.c.x - 0.02, TOP - 0.05, W0.c.z + 0.1) },
  // 넓은 화면에서는 왼쪽 안내판을 피해 홈을 오른쪽으로 비켜 놓음
  get touch() { const k = camera.aspect > 1 ? 1 : 0; return { p: V(W0.c.x - 0.1 * k, 1.58, W0.c.z + 0.6), t: V(W0.c.x - 0.17 * k, TOP - 0.1, W0.c.z) }; },
  swap: { p: V(W0.c.x + 0.05, 1.85, W0.c.z + 1.3), t: V(W0.c.x - 0.05, TOP - 0.05, W0.c.z + 0.12) },
};

const cam = { p: POSE.hero.p.clone(), t: POSE.hero.t.clone() };
let rest = '';   // 2026-12-14 지금 멈춰 있는 자리(POSE 이름). 휴대폰을 돌려 화면비가 바뀌면 resize가 그 화면의 자리로 다시 맞춤
const pointer = { x: 0, y: 0 };
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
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
function tween(dur, fn, ease = io, started = null, walking = false) {
  return new Promise((res) => tweens.push({ t: 0, dur, fn, ease, res, started, walking }));
}
// 2026-12-15 소프트웨어 렌더링에서 한 프레임이 0.1초를 넘으면 문을 통과하는 시간이 길어졌음.
// 문을 드나드는 카메라에만 실제 시간을 쓰고, 촉감과 물결 계산은 기존 시간 간격을 유지.
function doorwayTween(dur, fn) {
  return tween(dur, fn, k => k * k * (3 - 2 * k), performance.now());
}
function stopTweens() { tweens.forEach((tw) => tw.res()); tweens = []; }
const DOORWAY = [V((D.x0 + D.x1) / 2, 1.62, ROOM.z1 + 1.0), V((D.x0 + D.x1) / 2, 1.7, ROOM.z1 - 0.7)];
function camVia(via, pose, dur) {
  const t0 = cam.t.clone(), c = new THREE.CatmullRomCurve3([cam.p.clone(), ...via, pose.p.clone()]);
  return tween(dur, (k) => { c.getPoint(k, cam.p); cam.t.lerpVectors(t0, pose.t, k); });
}
// 회전 도중에도 현재 비율의 시점을 따르되 그때까지 이동한 거리는 유지한다.
function roomTo(name, dur, ease) {
  let end=POSE[name], begin=cam.p.clone(), look=cam.t.clone(), aspect=camera.aspect;
  return tween(dur,k=>{
    if (camera.aspect !== aspect) {
      aspect=camera.aspect; end=POSE[name];
      if (name==='near') {
        const start=POSE.hall;
        begin.copy(start.p); look.copy(start.t);
      } else {
        begin.copy(end.p).add(V(.1,.12,.55)); begin.z=Math.min(begin.z,3.75);
        look.copy(end.t);
      }
    }
    cam.p.lerpVectors(begin,end.p,k); cam.t.lerpVectors(look,end.t,k);
  },ease,performance.now());
}
function camTo(pose, dur = 1.6, ease = io, started = null) {
  const p0 = cam.p.clone(), t0 = cam.t.clone();
  return tween(dur, (k) => { cam.p.lerpVectors(p0, pose.p, k); cam.t.lerpVectors(t0, pose.t, k); }, ease, started);
}
// 2026-12-14 움직임 줄이기: 걷는 대신 지금 장면을 한 장 떠서 얹어 두고, 자리를 옮긴 뒤 0.5초 동안 걷어 겹침.
// 그린 화면은 그 순간이 지나면 지워지므로 그리자마자 옮겨 담음
function cut(move) {
  composer.render();
  const c = Object.assign(document.createElement('canvas'), { width: canvas.width, height: canvas.height });
  c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none';
  c.getContext('2d').drawImage(canvas, 0, 0); canvas.after(c);
  move(); shadowFrames = 2; snap = true;
  return c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500, easing: 'ease-in-out' }).finished.then(() => c.remove());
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
  for (let k = 1; k <= 5; k++) { jars[k].g.position.copy(jars[k].home); jars[k].light.intensity = n < 2 ? lit[k] * JAR_LIT : 0; }
  if (n === 2) jars[kind].g.position.copy(SPOT);
  if (n >= 3) jars[kind].g.position.copy(dockTop());
  W0.mat.uniforms.uKind.value = kind;
  W0.mat.uniforms.uFill.value = n >= 4 ? 1 : 0;
  setDock(n >= 4 ? 1 : 0);
  if (n >= 4) jars[kind].light.intensity = 0.65;
  scanMat.opacity = 0;
  if (n < 2) seat(guests);   // 2026-12-14 이미 다녀온 병의 홈은 채워 둔 채로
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
  rest = n === 1 ? 'hall' : '';
  busy = false;
  pickOn = n === 2;
  touchOn = n === 5 || n === 6;
  canvas.classList.toggle('touch', touchOn || pickOn);
  onStep(n);
  glassPick.envMap = n >= 3 ? envJar.seat : envJar.shelf;                             // 병이 있는 자리의 반사로
  for (let k = 1; k <= 5; k++) jars[k].glass.material = n >= 3 ? glassThin : glassPick;   // 기계 자리는 얇은 유리(속이 또렷하게)
  const fwd = dir > 0 && (n === from + 1 || n === 1);   // 2026-12-14 첫 화면(-1)에서는 가게 앞에 멈추지 않고 홀(1)까지 한 번에
  const P = [POSE.front, POSE.hall, POSE.shelf, POSE.seat, POSE.seat, POSE.touch, POSE.swap][n];
  if (!fwd) { settle(n); return n === 0 && from === 1 ? camVia([...DOORWAY].reverse(), P, 1.8) : camTo(P, 1.4); }
  // 2026-12-12 문이 열리는 동안 다가가고 문턱을 넘은 다음 시선이 등에서 카운터로 내려옴
  if (n === 1) {
    if (calm()) return cut(() => { settle(1); cam.p.copy(P.p); cam.t.copy(P.t); });
    return enterShop({cam,camera,hall:()=>POSE.hall,door,open:setDoor,
      run:(seconds,move)=>tween(seconds,move,t=>t,performance.now(),true)});
  }   // 문을 지나 들어감(기둥·벽을 뚫지 않게 문 앞·문 안 두 점을 거침)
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

// ---------- 2026-12-14 홀에서 맞이하기, 돌아온 가게, 나가는 길(site.js가 글과 함께 부름) ----------
// 병 k의 불(0 꺼짐 ~ 1 켜짐): 선반 칸의 등빛과 병 속 빛이 함께 오르고, 하나라도 켜지면 나머지 칸은 어둑해져 켜진 병이 홀에서도 또렷함. 새 조명은 늘리지 않음
const lit = [0, 0, 0, 0, 0, 0], JAR_LIT = .98;   // 2026-12-15 불이 들어오는 칸에서도 병 안의 색과 종이표를 살림
export const glow = (k, v) => {
  lit[k] = v; jars[k].light.intensity = v * JAR_LIT;
  CUB.value = lerp(.889, .383, Math.max(...lit));
  for (let i = 1; i <= 5; i++) BAY.value[i - 1] = lerp(.4, 1.115 / CUB.value, lit[i]);
};
export const lamps = (v) => { for (let k = 1; k <= 5; k++) glow(k, v); };
// 카운터 홈: 연 순서대로 눈앞의 홈(0)부터 오른쪽으로 돌아가며 하나씩 참. 왼쪽 앞 홈(1)은 다섯을 다 열어도 비워 둠
const SEAT = [0, 5, 4, 3, 2];
let guests = [];
// 속은 처음부터 다 찬 모습으로 두고 어둠만 걷음(uHall = 1 - on): 빈 홈의 크림색 판이 회색 원으로 떠올랐다가 바뀌던 것
function setWell(i, k, v) { const w = wells[i], u = w.mat.uniforms; w.on = v; u.uKind.value = k; u.uFill.value = v && 1; if (!i) setDock(v); }
// 다녀온 병들(연 순서)을 홈에 앉힘. now는 이번에 다녀온 병: 비워 두었다가 fill에서 차오름
export function seat(list, now = 0) { guests = list; list.forEach((k, i) => setWell(SEAT[i], k, k === now ? 0 : 1)); }
// 그 병이 앉은 홈의 한가운데가 지금 화면에서 놓인 자리와 홈의 너비(px)
export function wellAt(k) {
  const c = wells[SEAT[guests.indexOf(k)]].c, at = (dx) => { _a.set(c.x + dx, TOP, c.z).project(camera); return [(_a.x + 1) / 2 * innerWidth, (1 - _a.y) / 2 * innerHeight]; };
  const [x, y] = at(0); return [x, y, at(WELL_R)[0] - at(-WELL_R)[0]];
}
// 2026-12-16 돌아온 이름표를 그 홈과 같은 곳에 놓고, 프레임이 느려도 가게 불은 실제 시간에 맞춰 켬.
export function counterZoom() { return (camera.aspect < .8 ? 1.3 : 1.14 * Math.max(1, 1.72 / camera.aspect)); }
export function lightWell(k, amount) {
  setWell(SEAT[guests.indexOf(k)],k,amount);
  glow(k,amount);
}
// 2026-12-17 img/store/fill_*.webp의 구도처럼 작은 병은 해당 홈 옆 황동판에 놓는다.
// 선반에 쓰는 유리와 내부, 마개, 꼬리표는 공유한다. 조명과 그림자 맵을 더 만들지 않는다.
export function counterBottle(k) {
  const jar=jars[k];
  const noShadow=node=>{node.castShadow=false;};
  const fromShelf=shelfFinish.miniature(k,ready=>{
    // 움직이는 병의 부모와 각도, 위치는 건드리지 않고 안쪽 부품만 한 차례 바꾼다.
    if(!miniature.parent) return;
    ready.traverse(noShadow);
    miniature.clear().add(...ready.children);
  });
  const miniature=fromShelf || jar.g.clone(true);
  miniature.name='placed '+k;
  if (!fromShelf) {
    miniature.children[jar.g.children.indexOf(jar.glass)].material=glassThin;
    // 2026-12-17 재방문 시 아직 준비되지 않은 원본은 카운터에서도 겹쳐 보이지 않게 한다.
    miniature.children[jar.g.children.indexOf(jar.shell)].visible=false;
  }
  miniature.traverse(noShadow);
  miniature.scale.setScalar(.957);
  miniature.visible=true;
  return miniature;
}
export function wellCenter(k) { return wells[SEAT[guests.indexOf(k)]].c.clone(); }
// 2026-12-16 이름표를 읽는 손을 같은 자리의 홈과 황동 받침까지 받도록, 카운터의 실제 치수를 넘김.
export function wellRim(k) {
  const w = wells[SEAT[guests.indexOf(k)]];
  return { dock:w.dock.clone().setY(TOP+.036), radius:WELL_R };
}

export function fill(k, placed, again = false) {
  const i = SEAT[guests.indexOf(k)], start = performance.now();
  return tween(calm() ? .25 : again ? .81 : 1.63, (v) => {
    const level = again ? 1 : v;
    setWell(i, k, level); glow(k, level);
    placed?.(v);
  }, (v) => v * v * (3 - 2 * v), start);
}
// 움직이지 않고 바로 그 자리에 섬
export function stand(name) { stopTweens(); rest = name; snap = true; cam.p.copy(POSE[name].p); cam.t.copy(POSE[name].t); }
export function walkIn() { mode = 'tour'; return enter(1, 1); }
// 홀에 도착하면 다섯 병에 왼쪽부터 0.25초 간격으로 불이 켜지고, 그동안 선반 쪽으로 아주 천천히 다가감
// 다섯 병에 쏟는 빛은 선반의 조명과 유리 안의 빛을 같이 바꾼다.
// 카운터나 촉감 장면으로 넘어갈 때는 홈과 선반의 원래 밝기로 돌아간다.
let pointing = 0, rackHot = false;
const attention = new Float32Array(6);
export function reachFor(k) {
  pointing = k;
  if (k) rackHot = true;
}
// 2026-12-16 홀에서 선반까지의 이동과 꺼내는 동작은 같은 카메라 안에서 계산한다.
let shelfView=null;
export function visitRack() {
  stopTweens();
  rest='';
  shelfView?.dispose();
  reseatRack(); lamps(1);
  shelfView=atShelf({camera,cam,jars,point:reachFor,cut,shadow:()=>{shadowFrames=2;}});
  return shelfView;
}
export function leaveRack(back=false) {
  if (!shelfView) return;
  shelfView.dispose();shelfView=null;rising.value.set(-10,0,0);
  canvas.style.removeProperty('filter');canvas.style.removeProperty('scale');
  const reset=()=>{reseatRack();lamps(1);stand('near');};
  if (back) cut(reset); else reset();
}
function focusRack(dt) {
  if (!rackHot) return;
  const still = calm(), target = pointing;
  let peak = 0;
  for (let k=1;k<=5;k++) {
    const want = k === target ? 1 : 0;
    const f = still ? 1 : 1 - Math.exp(-dt*(want ? 15 : 7.8));
    attention[k] += (want-attention[k])*f;
    peak = Math.max(peak,attention[k]);
  }
  for (let k=1;k<=5;k++) {
    const j = jars[k], a=attention[k];
    const base = lerp(.4,1.115/CUB.value,lit[k]);
    // 손을 댄 병의 칸은 넓게 밝아지고 양옆은 잠시 가라앉는다.
    BAY.value[k-1] = base*(1-.54*peak) + a*(1.58/CUB.value-base*.46);
    j.light.intensity = JAR_LIT * (lit[k]*(1-.53*peak) + a*.77);
    if (!still && !shelfView) {
      j.g.position.z=j.home.z+a*.016;
    }
  }
  if (!target && peak < .002) reseatRack();
}
export function reseatRack() {
  if (!rackHot) return;
  pointing = 0;
  rackHot = false; attention.fill(0);
  for (let k=1;k<=5;k++) {
    jars[k].g.position.copy(jars[k].home);
    jars[k].light.intensity = JAR_LIT * lit[k];
    BAY.value[k-1] = lerp(.4,1.115/CUB.value,lit[k]);
  }
}

export function welcome() {
  if (calm()) {lamps(1);return;}
  const from = lit.slice();
  tween(1.8, (v) => { for (let k = 1; k <= 5; k++) glow(k, Math.max(from[k], THREE.MathUtils.smoothstep(v * 1.8, (k - 1) * .25, (k - 1) * .25 + .8))); }, (v) => v, performance.now());
  // 2026-12-16 불이 차례로 켜지는 동안 남은 한 걸음만 옮기고 멈춘다.
  rest = 'near'; roomTo('near', 2.14, v=>v*v*(3-2*v));
}
// 돌아온 가게: 덮개가 걷히는 동안 조금 뒤에서 제자리로 다가섬
export function comeBack() {
  stand('back');
  if (calm()) return;
  cam.p.add(V(.1, .12, .55)); cam.p.z = Math.min(cam.p.z, 3.75); roomTo('back', 3.12, (v) => 1 - (1 - v) ** 3);   // 문 쪽 벽(3.85) 안에서
}
// 가게를 나섬: 안쪽을 바라본 채 문을 지나 물러나고, 문이 닫히며 첫 화면 자리에 섬
export function walkOut() {
  stopTweens(); rest = '';
  const P = POSE.hero;
  if (calm()) return cut(() => { setDoor(0); cam.p.copy(P.p); cam.t.copy(P.t); });
  const path = new THREE.CatmullRomCurve3([cam.p.clone(), V(-.95, 1.82, Math.max(3.35, cam.p.z)), V(-1.02, 1.68, 4.3), DOORWAY[0], V(-.48, 1.66, 8), P.p]);
  const start = cam.t.clone(), inside = V(-2.25, 1.6, -2.4), ease = THREE.MathUtils.smoothstep;
  return doorwayTween(4.24, (u) => {
    path.getPoint(u, cam.p);
    cam.t.lerpVectors(start, inside, ease(u, 0, .3)).lerp(P.t, ease(u, .42, .95));
    setDoor(1 - ease(u, .66, .95));
  });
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
let fov0 = 40, snap = false; const zoom = { k: 1 }, SHELF_Z = Math.tan(15 * Math.PI / 180) / Math.tan(20 * Math.PI / 180);
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  composer.setSize(w, h);
  bloom.resolution.set(w, h);
  camera.aspect = w / h;
  fov0 = w / h < 0.8 ? 58 : 40; camera.fov = 2 * Math.atan(Math.tan(fov0 * Math.PI / 360) * zoom.k) * 180 / Math.PI;
  camera.updateProjectionMatrix();
  if (rest && !tweens.length) {
    cam.p.copy(POSE[rest].p); cam.t.copy(POSE[rest].t);
    // 2026-12-16 화면을 돌리면 카운터의 자리와 화각도 한 프레임에 맞춰 오른쪽 홈이 가려지지 않게 한다.
    if (rest==='back') snap=true;
  }
  else if (mode==='hero' && step===-1 && !tweens.length) cam.t.copy(POSE.hero.t);
}
addEventListener('resize', resize);
resize();

const clock = new THREE.Clock();
let time = 0;
// 느린 컴퓨터에서는 화면 해상도를 한 단계씩 낮춤: 1.5초 넘게 45fps 아래로 떨어지면 0.25씩, 0.75까지
let slow = 0, ssaoOff = false, stalled = 0, offeredLight = false;
function govern(dt, elapsed) {
  if (document.hidden) { stalled = 0; return; }
  // 2026-12-16 초당 여섯 장도 못 그리는 상태가 계속되면 가게의 비싼 후처리를 먼저 쉬게 함.
  // 첫 한두 프레임의 준비 비용만으로는 화질을 낮추지 않음. 촉감의 진행 시간과 물결 계산은 유지.
  stalled = elapsed > .17 ? stalled + 1 : 0;
  if (stalled >= 4 && !skyMode) {
    if (!offeredLight) { offeredLight = true; window.moriDoor?.offer(); }
    ssaoOff = true; ssao.enabled = false;
    if (composer.renderTarget1.samples) soften(0);
    slow = 1.5;
  }
  slow = dt > 1 / 45 ? slow + dt : Math.max(0, slow - dt * 0.5);
  const pr = renderer.getPixelRatio();
  if (slow > 1.0 && ssao.enabled && !ssaoOff) { slow = 0; ssaoOff = true; ssao.enabled = false; return; }   // 2026-12-03 느리면 먼저 그늘(SSAO)을 끔: 화면 전체를 한 번 더 그리는 가장 무거운 후처리
  if (slow > 1.5 && composer.renderTarget1.samples) { slow = 0; soften(0); return; }
  if (slow > 1.5 && pr > 0.75) { slow = 0; renderer.setPixelRatio(Math.max(0.75, pr - 0.25)); composer.setPixelRatio(renderer.getPixelRatio());
    // 2026-12-17 가게의 내부 화소 수를 바꿀 때 문을 밀거나 병을 짚은 손을 떼지 않는다.
    if (skyMode) dispatchEvent(new Event('resize')); else resize();
  }
}
// 2026-12-17 다른 창에서 돌아왔을 때, 보지 못한 걸음과 병이 통째로 건너뛰지 않게 한다.
let away=null;
document.addEventListener('visibilitychange',()=>{
  if (document.hidden) {
    if (active && compiled && !skyMode && step<=1 && (shelfView || tweens.length))
      away={at:performance.now(),moves:tweens.slice(),view:shelfView};
    return;
  }
  if (!away) return;
  const wait=performance.now()-away.at;
  for (const t of away.moves) if (t.started!=null) {
    t.started+=wait;
    if (t.lastTick!=null) t.lastTick+=wait;
  }
  if (shelfView===away.view) shelfView?.resume(away.at,wait);
  away=null;clock.getDelta();
});
function frame() {
  requestAnimationFrame(frame);
  const elapsed = clock.getDelta(), dt = Math.min(elapsed, 0.1);
  if (!active || !compiled || away) return;
  govern(dt, elapsed);
  update(dt);
  if (tweens.length || shadowFrames > 0) { renderer.shadowMap.needsUpdate = true; shadowFrames = Math.max(0, shadowFrames - 1); }   // 병이 날아가거나 문이 열리는 동안만
  composer.render();
  X.carry?.after?.();
  if (shelfView?.lens.expose && shelfView.capture) {
    shelfView.capture(canvas);
    shelfView.capture=null;
  }
}
// 점검용: 화면이 가려져 프레임이 멈춰 있을 때 시간을 직접 흘려 봄
window.__moriScene = scene; window.__moriCub = CUB; window.__moriBay = BAY; window.__moriCam = camera; window.__moriZoom = zoom;   // 헤드리스 점검용
window.__moriDbg = () => ({ well: ((v) => [Math.round((v.x + 1) / 2 * innerWidth), Math.round((1 - v.y) / 2 * innerHeight)])(W0.c.clone().setY(TOP - 0.1).project(camera)), fill: W0.mat.uniforms.uFill.value, kind: W0.mat.uniforms.uKind.value, tweens: tweens.length, step, mode, active });
window.__moriTick = (sec) => { for (let t = 0; t < sec; t += 0.05) update(0.05); composer.render(); return camera.position.toArray().map((v) => +v.toFixed(2)); };
window.__moriLook = (p, t) => { cam.p.set(...p); cam.t.set(...t); camera.position.copy(cam.p); camera.lookAt(cam.t); composer.render(); };
function update(dt) {
  time += dt;
  for (const tw of tweens.slice()) {
    if (tw.walking) tw.t=moveTime(tw);
    else {
      tw.t += dt;
      if (tw.started != null) tw.t = Math.max(tw.t, (performance.now() - tw.started) * .001);
    }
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
  // 2026-12-12 홀에서만 유백등 주변의 과한 번짐을 줄이고 촉감 화면은 원래 값으로 복귀
  shelfView?.before(dt);
  // 2026-12-17 병을 돌려놓는 시선도 가게의 카메라 한 대를 사용한다. 가까이서 숨결에 따른 확대와 회전을 억제한다.
  X.landing?.adjust(dt);
  X.carry?.before(dt,POSE.back);
  const held=shelfView?.lens.still ?? X.carry?.still ?? 0;
  const far = step >= 3 ? 0 : THREE.MathUtils.smoothstep(cam.p.distanceTo(C), 3.25, 4.7);
  lens.uniforms.uInterior.value = far * (1 - THREE.MathUtils.smoothstep(cam.p.z, 4, 6));
  // 진열대에 가까울 때 유백등 대신 작은 유리 반사만 렌즈에 번지도록 조절한다.
  const closeFocus = shelfView ? shelfView.lens.near : 1 - THREE.MathUtils.smoothstep(cam.p.distanceTo(SPOT), 1.04, 1.92);
  bloom.strength = (.329 - .164 * lens.uniforms.uInterior.value) * (1 - .966 * closeFocus);
  bloom.threshold = .9 + closeFocus * 2.75;
  lens.uniforms.uShelf.value = closeFocus;
  lens.uniforms.uTable.value=X.carry?.table || 0;
  const settledSea=calm();
  for (const w of wells) {
    w.mat.uniforms.uTime.value=settledSea && w.mat.uniforms.uKind.value===1 ? 0 : time;
    const dark = step < 2 ? 1 - w.on : far;   // 2026-12-14 홀과 돌아온 가게에서는 다녀온 병의 홈만 속이 보이고, 나머지는 다가가도 어둡게 비어 있음
    w.mat.uniforms.uHall.value = dark;
    if (!skyMode) w.dockGlow.visible = dark < 0.95;
  }
  lens.uniforms.uT.value = time;
  dust.uT.value = time; dust.uPx.value = renderer.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360));
  // 2026-12-17 실제 등과 반사광이 함께 켜진다. 전기등은 깜박이지 않고, 다섯 번째 병이 돌아오면 약간 더 밝아진다.
  switchOn(cam.p.z,door.rotation.y,settledSea,dt);
  const full = rest === 'back' && guests.length === 5 ? Math.min(...lit.slice(1)) : 0;
  pend.intensity = 3.7 * (.044+.956*power(circuit.near)) * (1 + full * .13);
  sconce.intensity = 1.21 * power(circuit.sign) * (1 + full * .14);
  // 2026-12-12 포인터가 갑자기 옮겨져도 카메라가 튀지 않도록 관성을 적용
  const damping = 1 - Math.exp(-dt * 4.8);
  // 2026-12-14 첫 화면의 큰 흔들림이 걷기 시작하는 순간 뚝 끊기지 않게 여기도 관성을 적용
  const sway0 = mode === 'hero' ? 0.45 : touchOn || pickOn ? 0.03 : 0.12;
  cam.sway = lerp(cam.sway ?? sway0, sway0, damping);
  cam.drift = lerp(cam.drift ?? 0, mode === 'hero' ? Math.sin(time * 0.12) * 0.25 : 0, damping);
  const sway = (X.sway ?? cam.sway)*(1-.965*held);
  cam.pan = lerp(cam.pan ?? 0,pointer.x,damping);
  cam.tilt = lerp(cam.tilt ?? 0,pointer.y,damping);
  const quiet=1-(X.carry?.still ?? X.landing?.amount ?? 0);
  camera.position.copy(cam.p).add(V(cam.pan * sway + cam.drift + Math.sin(time * 0.6) * 0.004, -cam.tilt * sway * 0.4 + Math.sin(time * 0.9 + 1) * 0.003, 0).multiplyScalar(quiet));   // 손에 든 카메라처럼 아주 작은 숨결
  { const want = step === 0 && mode !== 'hero' ? POSE.front.roll : 0; cam.roll = (cam.roll ?? 0) + (want - (cam.roll ?? 0)) * (1 - Math.exp(-dt * 3)); camera.up.set(cam.roll+(cam.bank||0), 1, 0).normalize(); }   // 가게 앞만 실사처럼 살짝 기움
  camera.lookAt(cam.t);
  { const want = X.landing ? X.landing.zoom : step === 2 ? SHELF_Z : rest === 'back' ? counterZoom() : step === 1 && !skyMode && camera.aspect > 1 ? 1 + .071 * (1 - THREE.MathUtils.smoothstep(cam.p.z, 3.8, 6.4)) : 1; if (Math.abs(zoom.k - want) > 1e-4) { zoom.k += (want - zoom.k) * (snap || X.landing ? 1 : 1 - Math.exp(-dt * 2.5)); camera.fov = 2 * Math.atan(Math.tan(fov0 * Math.PI / 360) * zoom.k) * 180 / Math.PI; camera.updateProjectionMatrix(); } snap = false; }
  const fd = camera.position.distanceTo(cam.t);
  bokeh.enabled = dofOn && !shelfView && (!X.carry || skyMode) && fd < (skyMode ? 12 : 1.8);   // 가까이 볼 때만 얕은 초점
  if (bokeh.enabled) {                                     // 초점은 마우스가 가리키는 곳(사진기 자동 초점처럼 0.2초쯤에 걸쳐 따라감). 마우스를 안 쓰면 카메라가 바라보는 곳
    const seat = step === 3 || step === 4;                 // 기계 자리: 홈과 그 옆에 놓인 병이 둘 다 또렷하게(실사 사진처럼) 둘 사이에 초점
    if ((focus.t -= dt) <= 0) { focus.t = 0.09; focus.want = focus.aim ? aimFocus() : seat ? (fd + camera.position.distanceTo(dockTop())) / 2 : fd; }
    focus.d += (focus.want - focus.d) * (1 - Math.exp(-dt * 5));
  } else focus.d = focus.want = fd;
  bokeh.uniforms.focus.value = focus.d;
  const seatK = step === 3 || step === 4 ? 0.4 : step === 2 ? 0.45 : 1;   // 기계 자리는 조리개를 조여 초점 깊이를 넓게. 선반 앞도 실사처럼 뒤 선반 병이 알아볼 만큼만 흐리게(2026-12-03)
  bokeh.uniforms.aperture.value = (skyMode ? 0.0045 : 0.009) * seatK; bokeh.uniforms.maxblur.value = skyMode ? 0.0045 : step === 2 ? 0.0022 : 0.0055;
  focusRack(dt);
  X.carry?.placed?.();
  // 2026-12-16 손안의 유리로 초점을 옮길 때 배경만 흐린다. 느린 장치에 새 심도 셰이더를 올리지 않는다.
  if (shelfView) {
    const blur=shelfView.lens.blur;
    if (blur || canvas.style.filter) {
      canvas.style.filter=blur ? 'blur('+(blur*Math.min(9,innerHeight*.009)).toFixed(2)+'px) brightness('+(1-.403*blur).toFixed(3)+')' : '';
      canvas.style.scale=blur ? (1+.052*blur).toFixed(4) : '';
    }
    shelfView.after();
    const moving=jars[shelfView.k];
    if (moving) {
      const {g,home}=moving;
      rising.value.set(home.x,g.position.y-home.y,g.position.z-home.z);
    }
  }
  shelfFinish.update(step===1 && !skyMode,lit,attention);
  if (teaPhase) teaPhase(time,camera.position.z,calm());
  if (swingCard) swingCard(door.rotation.y,dt,calm());
  for (const f of X.hooks) f(dt, time);
}
// ---------- 다른 페이지(touch/)가 이 장면 위에 덧붙일 때 쓰는 손잡이 ----------
// 병 k를 받침에 올려 둔 상태로 바로 맞춤 (애니메이션 없음)
export function place(k) { stopTweens(); kind = k; step = 3; rest = ''; pickOn = touchOn = false; canvas.classList.remove('touch'); settle(3); }
// hooks: 매 프레임 끝에 불림 (dt, time). sway: 숫자를 넣으면 포인터에 따른 카메라 흔들림 크기를 덮어씀
Object.assign(X, { scene, camera, renderer, cam, tween, camTo, jars, TOP, GLSL, dockTop, setDock, setAO, ssao, hooks: [], sway: null });
// 2026-12-17 저사양 기기에서 이미 낮춘 그림자 품질은 이전과 같이 둔다.
X.restoreShop=()=>{setAO(true); if(ssaoOff)ssao.enabled=false;shadowFrames=2;snap=true;};
export { X, precompile as prepareCounter };

// 2026-12-16 카메라가 움직여도 실제 유리문이 눌린 경우에만 입장한다.
// 가게 안 또는 첫 화면에서 벗어나면 듣던 입력을 모두 놓는다. 원래 단추와 같은 경로로 들어간다.
function welcomeDoor() {
  const entry = $('#enter'), hero = $('#hero');
  if (!entry || !hero || hero.hidden) return;
  const events = new AbortController(), option = { passive:true, signal:events.signal };
  const ray = new THREE.Raycaster(), p = new THREE.Vector2(), hit = new THREE.Vector3();
  const surface = new THREE.Plane(V(0,0,1), -(ROOM.z1+.22));
  let hand = null, over = false, overButton = false, amount = 0, lean=0;
  const closer=V(.593,1.541,11.747), grip=V(-.782,1.497,4.213);
  function atDoor(e) {
    if (mode !== 'hero' || entry.disabled || entry.dataset.s !== 'ready' || hero.hidden ||
        !document.documentElement.classList.contains('door-ready')) return false;
    p.set(2*e.clientX/innerWidth - 1, 1 - 2*e.clientY/innerHeight);
    ray.setFromCamera(p, camera);
    if (!ray.ray.intersectPlane(surface,hit)) return false;
    return hit.x >= D.x0 && hit.x <= D.x1 && hit.y >= .19 && hit.y <= D.leaf;
  }
  function hover(value) {
    if (over === value) return;
    over = value;
    canvas.style.cursor = value ? 'pointer' : '';
  }
  function cancel() {
    const id=hand?.id;
    hand=null;overButton=false;hover(false);
    if (id!=null && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    canvas.style.cursor='';
  }
  entry.addEventListener('pointerenter',()=>{overButton=true;},option);
  entry.addEventListener('pointerleave',()=>{overButton=false;},option);
  function pressDoor(e) {
    if (!e.isPrimary) { cancel(); return; }
    if (e.button || hand || entry.dataset.s!=='ready' || (e.currentTarget!==entry && !atDoor(e))) return;
    hand={id:e.pointerId,x:e.clientX,y:e.clientY,max:0,amount:0,icon:e.currentTarget===entry};
    canvas.setPointerCapture(e.pointerId);
    hover(true);
    canvas.style.cursor='grabbing';
  }
  for (const el of [canvas,entry]) el.addEventListener('pointerdown',pressDoor,option);
  canvas.addEventListener('pointermove',e=>{
    if (!e.isPrimary) return;
    if (hand?.id===e.pointerId) {
      hand.amount=window.moriDoor.push(hand,e).amount;
    } else hover(atDoor(e) && e.pointerType==='mouse');
  },option);
  canvas.addEventListener('pointerup',e=>{
    if (hand?.id!==e.pointerId) return;
    const {tap,open}=window.moriDoor.push(hand,e);
    const through=(open || (tap && (hand.icon || atDoor(e)))) && mode==='hero' && !hero.hidden;
    cancel();
    if (through) entry.click();
  },option);
  for(const key of ['pointercancel','lostpointercapture','pointerleave']) canvas.addEventListener(key,e=>{
    if (!hand || (hand.id===e.pointerId && (key!=='pointerleave'||!canvas.hasPointerCapture(hand.id)))) cancel();
  },option);
  addEventListener('blur',cancel,option);
  addEventListener('resize',cancel,option);
  addEventListener('keydown',e=>{if (e.key==='Escape') cancel();},{signal:events.signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden) cancel();},option);
  // 손잡이와 함께 움직인다. 유리문을 밀 때는 표시를 걷고 손의 이동만 보여 준다.
  const anchor=V();
  let lastX,lastY;
  const frame = (dt) => {
    if (events.signal.aborted) return;
    const outside = mode === 'hero' && !hero.hidden && !entry.disabled;
    if (outside && entry.dataset.s==='ready') {
      anchor.set(D.x1-D.x0-.13,1.14,.092).applyMatrix4(door.matrixWorld).project(camera);
      const x=Math.round((1+anchor.x)*.5*innerWidth), y=Math.round((1-anchor.y)*.5*innerHeight);
      if (x!==lastX || y!==lastY) {
        entry.style.setProperty('--door-x',x+'px');entry.style.setProperty('--door-y',y+'px');
        lastX=x;lastY=y;
      }
      entry.classList.toggle('pushing',!!hand);
      entry.classList.toggle('nearby',over);
    }
    const catchLight = outside && (over || overButton || document.activeElement === entry);
    amount += ((catchLight ? 1 : 0) - amount) * (1 - Math.exp(-dt * 6.4));
    doorGleam.value = amount;
    // 문턱에서 가만히 누를 때에는 6cm, 밀 때는 손을 따라 열린다. 다음 이동은 현재 각도에서 출발.
    if (outside && !calm()) {
      const target=hand?.amount||0;
      // 2026-12-17 문을 미는 손을 따라 상체가 살짝 앞서는 동안 카메라의 출발점도 같은 쪽으로 옮긴다.
      if (hand || lean) {
        lean+=((hand ? .042+.337*target : 0)-lean)*(1-Math.exp(-dt*(hand ? 9 : 7)));
        if (lean<.0003) lean=0;
        const outside=POSE.hero;
        cam.p.lerpVectors(outside.p,closer,lean);
        cam.t.lerpVectors(outside.t,grip,lean*.85);
      }
      const theta=hand ? .06 + .438*target*(1.47-.47*target) : 0;
      if (Math.abs(theta-door.rotation.y)>.0001) shadowFrames=2;
      door.rotation.y += (theta-door.rotation.y)*(1-Math.exp(-dt*(hand?19:8.5)));
    } else if (!outside && amount < .003) {
      cancel(); doorGleam.value = 0; events.abort();
    }
  };
  X.hooks.push(frame);
}
welcomeDoor();

// 2026-12-07 첫 프레임도 셰이더가 다 준비된 뒤에 그림(위 precompile 설명 참고)
// 2026-12-17 확대에 쓰는 병의 마감도 최초 조명 준비에 포함한다. 원래 모델은 예전 경로와 로딩 중에 계속 쓴다.
const shelfFinish=bottleSet(jars,KINDS);
export const primeBottle=shelfFinish.prime;
let compiled = false;
window.moriDoor?.loading?.();
export const ready = precompile().then(() => { compiled = true; performance.mark('mori-ready'); });           // 둘러 찍은 뒤에 더해진 재질(병 유리 등). 2026-12-14 site.js가 문 단추를 켤 때 기다림
frame();
