// 실사 사진 위에서 기계 홈 속만 만지는 표면(2026-12-03). 카운터·테두리·병·빛은 사진 그대로 두고,
// 홈 안쪽 타원만 WebGL로 그 병의 '홈이 찬' 사진을 다시 그려, 누른 자리가 눌리고(병마다 다른 탄성) 물결이 번지게 함.
// 3D(Tripo 병·셰이더 홈)로 넘어가지 않아 실사 영상과 같은 장면이 그대로 이어짐
const IW = 1280, IH = 720;
const HOLE = { x: 662, y: 314, rx: 206, ry: 108 };                   // 사진 속 홈 안쪽 타원(img/store/seat_·fill_ 공통)
// 병마다 감촉: dent 누르면 들어가는 깊이, back 돌아오는 빠르기(초당), ripple 물결 세기, shine 젖은 반짝임
const FEEL = {
  wave: { dent: 0.9, back: 1.6, ripple: 1.0, shine: 0.8 },
  blanket: { dent: 1.1, back: 0.5, ripple: 0.0, shine: 0.0 },
  cloud: { dent: 1.3, back: 0.35, ripple: 0.15, shine: 0.1 },
  moss: { dent: 0.7, back: 2.4, ripple: 0.0, shine: 0.45 },
  pool: { dent: 0.5, back: 2.0, ripple: 1.4, shine: 1.0 },
};
const N = 12;                                                          // 동시에 남는 손자국 수

const VS = `attribute vec2 p; varying vec2 v; void main(){ v = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;
const FS = `precision mediump float;
varying vec2 v;
uniform sampler2D tex; uniform vec2 res; uniform vec4 map; uniform vec4 hole;
uniform vec4 pts[${N}]; uniform vec4 feel;
// map: 화면 픽셀 → 사진 픽셀(cover 배치) / hole: 사진 속 타원 / pts: x,y(사진 픽셀), 누른 세기, 뗀 뒤 지난 시간(누르는 중이면 0)
float height(vec2 q) {
  float h = 0.;
  for (int i = 0; i < ${N}; i++) {
    vec4 P = pts[i];
    if (P.z > 0.) {
      vec2 d = (q - P.xy) * vec2(1., hole.z / hole.w); float r = length(d);
      float rel = exp(-P.w * feel.y);                                  // 손을 뗀 뒤 천천히 돌아옴
      h -= feel.x * P.z * rel * exp(-r * r / 900.);                    // 손가락 크기만큼 눌림
      h += feel.z * P.z * .35 * sin(r * .12 - P.w * 9.) * exp(-r / 70.) * exp(-P.w * 1.2);   // 번지는 물결
    }
  }
  return h;
}
void main() {
  vec2 px = vec2(v.x, 1. - v.y) * res;
  vec2 q = map.xy + px * map.zw;                                       // 사진 좌표
  vec2 e = (q - hole.xy) / hole.zw; float rr = dot(e, e);
  float edge = 1. - smoothstep(.9, 1., rr);
  if (edge <= 0.) discard;
  float h = height(q);
  float hx = height(q + vec2(2., 0.)) - h, hy = height(q + vec2(0., 2.)) - h;
  vec2 off = vec2(hx, hy) * 9. * edge;                                 // 기울기만큼 비친 무늬가 밀림
  vec3 c = texture2D(tex, (q + off) / vec2(${IW}., ${IH}.)).rgb;
  vec3 n = normalize(vec3(-hx, -hy, .35));
  float lit = dot(n, normalize(vec3(-.2, -.6, .78)));                  // 위쪽 램프에서 오는 빛
  c *= clamp(.86 + .25 * lit + .16 * h, .62, 1.2);                       // 눌린 곳은 살짝 그늘짐
  c += feel.w * pow(max(0., dot(reflect(vec3(0., 0., -1.), n), normalize(vec3(-.1, -.5, .86)))), 40.) * .5;
  gl_FragColor = vec4(c, edge);
}`;

export function makeRealTouch(cam, onPress) {
  const cv = document.createElement('canvas');
  cv.className = 'touchsurf';
  cam.appendChild(cv);
  const gl = cv.getContext('webgl', { premultipliedAlpha: false, alpha: true });
  if (!gl) return { show() {}, hide() {} };
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s)); return s; };
  const pg = gl.createProgram(); gl.attachShader(pg, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pg, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pg); gl.useProgram(pg);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pg, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = (n) => gl.getUniformLocation(pg, n);
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
  [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.uniform4f(U('hole'), HOLE.x, HOLE.y, HOLE.rx, HOLE.ry);

  const pts = []; let on = false, down = false, last = 0, t0 = performance.now(), raf = 0, ready = false;
  const toImg = (cx, cy) => {                                          // 화면 좌표 → 사진 좌표(.cam의 느린 확대까지 반영)
    const r = cv.getBoundingClientRect(), w = cv.clientWidth, h = cv.clientHeight, s = Math.max(w / IW, h / IH);
    const lx = (cx - r.left) * (w / r.width), ly = (cy - r.top) * (h / r.height);
    return [(lx - (w - IW * s) / 2) / s, (ly - (h - IH * s) / 2) / s];
  };
  const inHole = ([x, y]) => ((x - HOLE.x) / HOLE.rx) ** 2 + ((y - HOLE.y) / HOLE.ry) ** 2 < 0.93;
  const release = () => pts.forEach((p) => { if (p.up < 0) p.up = 0; });
  const add = (q, force) => { pts.unshift({ x: q[0], y: q[1], f: force, up: -1 }); pts.length = Math.min(pts.length, N); };
  addEventListener('pointerdown', (e) => {
    if (!on) return; const q = toImg(e.clientX, e.clientY); if (!inHole(q)) return;
    down = true; last = performance.now(); add(q, 1); onPress?.();
  });
  addEventListener('pointermove', (e) => {                             // 누른 채 움직이면 지나간 자리마다 자국
    if (!on || !down) return; const now = performance.now(); if (now - last < 45) return; last = now;
    const q = toImg(e.clientX, e.clientY); if (inHole(q)) { release(); add(q, 0.8); }
  });
  addEventListener('pointerup', () => { down = false; release(); });

  function frame(now) {
    if (!on) return; raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - t0) / 1000); t0 = now;
    const dpr = Math.min(devicePixelRatio, 2), w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    if (!ready) return;
    const s = Math.max(w / IW, h / IH);
    gl.uniform2f(U('res'), w, h); gl.uniform4f(U('map'), -(w - IW * s) / 2 / s, -(h - IH * s) / 2 / s, 1 / s, 1 / s);
    const a = new Float32Array(N * 4);
    pts.forEach((p, i) => { if (p.up >= 0) p.up += dt; a.set([p.x, p.y, p.f, Math.max(0, p.up)], i * 4); });
    while (pts.length && pts[pts.length - 1].up > 6) pts.pop();      // 다 돌아온 자국은 버림
    gl.uniform4fv(U('pts'), a);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  return {
    show(src, kind) {                                                  // src: 그 병의 홈이 찬 사진
      const f = FEEL[kind] || FEEL.wave; gl.uniform4f(U('feel'), f.dent, f.back, f.ripple, f.shine);
      if (cv.dataset.src !== src) {
        ready = false; cv.dataset.src = src; pts.length = 0;
        const im = new Image(); im.onload = () => { gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im); ready = true; }; im.src = src;
      }
      if (!on) { on = true; cv.classList.add('on'); t0 = performance.now(); raf = requestAnimationFrame(frame); }
    },
    hide() { on = false; down = false; cancelAnimationFrame(raf); cv.classList.remove('on'); },
    press(x, y) { if (on) { add([x, y], 1); release(); } },          // 확인용: 사진 좌표로 한 번 누름
  };
}
