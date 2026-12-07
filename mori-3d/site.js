// 가게 앞 → 둘러보기 → 병 고르기 → 기계에 올리기 → 병 열어 쏟기(touch/)
import * as S from './store.js';
import { createJourney, gesture } from './journey.js';

const $ = (s) => document.querySelector(s);
const hero = $('#hero'), store = $('#store'), stepsEl = $('#steps'), cap = $('#cap'), choices = $('#choices');
const readout = $('#readout'), hint = $('#hint'), open = $('#open');
const prev = $('#tprev'), next = $('#tnext');
const LAST = S.STEPS.length - 1;
const NAME = { 1: 'wave', 2: 'blanket', 3: 'cloud', 4: 'moss', 5: 'pool' }, KOF = { wave: 1, blanket: 2, cloud: 3, moss: 4, pool: 5 };   // 촉감 풍경이 있는 병(다섯 병 모두)
const TOUCH = Object.fromEntries(Object.entries(NAME).map(([k, n]) => [k, `./?k=${n}`]));
// 2026-12-04 공간 여정: 홀(02) 다음은 3D 선반 대신 '신비로운 공간 → 병 다섯을 하나씩' 영상 여정(journey.js), 병을 고르면 그 병의 촉감 공간으로.
// 주소에 ?journey=0을 붙이면 예전 3D 흐름(선반 → 기계 → 인식)으로 비교해 볼 수 있음
const JOURNEY = !/[?&]journey=0/.test(location.search);
const J = JOURNEY ? createJourney({
  kinds: S.KINDS,
  onPick: (k, opts) => startTouch(k, false, true, opts),
  onCover: (on) => S.setActive(!on),
  onAlign: align3D,
}) : null;
// 2026-12-04 홀 → 여정 이음새: 전환 영상(t_gate) 첫 장면은 1280×720(16:9)에서 손 흔들림 없이 찍은 3D 홀.
// 화면이 16:9보다 넓으면 영상이 위아래로 잘려 3D보다 크게 보이므로, 덮개가 올라오는 동안 3D 카메라를 같은 화각으로 살짝 당기고 흔들림을 0으로 맞춤.
// 돌아올 때(on=false)는 원래 화각(넓은 화면 40°, 세로 화면 58°)과 흔들림으로 풀어 줌. 홀(02)에서만 쓰므로 선반 확대(zoom)는 따지지 않음
let alignRaf = 0;
function align3D(on, ms) {
  const cam = S.X.camera; if (!cam) return;
  const tan = (f) => Math.tan(f * Math.PI / 360), deg = (t) => 2 * Math.atan(t) * 180 / Math.PI;
  const f0 = cam.fov, f1 = on ? deg(tan(40) * Math.min(1, 16 / 9 / cam.aspect)) : deg(tan(cam.aspect < 0.8 ? 58 : 40));
  const s0 = S.X.sway ?? 0.12, s1 = on ? 0 : 0.12, t0 = performance.now();
  cancelAnimationFrame(alignRaf);
  const tick = (t) => {
    const k = ms > 0 ? Math.min(1, (t - t0) / ms) : 1, e = k * k * (3 - 2 * k);
    cam.fov = f0 + (f1 - f0) * e; cam.updateProjectionMatrix();
    S.X.sway = s0 + (s1 - s0) * e;
    if (k < 1) alignRaf = requestAnimationFrame(tick);
    else if (!on) S.X.sway = null;
  };
  tick(t0);
}

S.STEPS.forEach((s, i) => {
  const li = document.createElement('li'), b = document.createElement('button');
  b.type = 'button'; b.innerHTML = `<i>${String(i + 1).padStart(2, "0")}</i>${s.t}`; b.onclick = () => S.go(i);
  li.appendChild(b); stepsEl.appendChild(li);
});

function show(small, k, withSense) {
  const K = S.KINDS[k];
  readout.hidden = false;
  readout.querySelector('small').textContent = small;
  readout.querySelector('b').textContent = K.name;
  readout.querySelector('p').textContent = withSense ? K.sense : '';
}
function jarButtons(fn) {
  choices.innerHTML = '';
  for (let k = 1; k <= 5; k++) {
    const b = document.createElement('button');
    b.type = 'button'; b.innerHTML = `<i>${S.KINDS[k].no}</i>${S.KINDS[k].name}`;
    b.classList.toggle('on', S.getStep() === 2 && k === S.getKind());
    b.onclick = () => fn(k);
    choices.appendChild(b);
  }
}
function openLink(n) {
  const url = TOUCH[S.getKind()];
  open.hidden = !(n >= 4 && url);
  if (url) open.href = url;
}

function render(n, ev) {
  if (touching) return;   // 촉감 화면으로 넘어가면 가게 안내판(단계·목록·문구)은 이미 없음
  if (ev === 'scan') { show('병을 읽는 중', S.getKind(), false); open.hidden = true; choices.innerHTML = ''; return; }
  if (ev === 'known') { show('인식됨', S.getKind(), true); openLink(n); return; }
  if (ev === 'press') { hint.hidden = true; return; }
  if (ev === 'preview') { jarButtons(S.preview); showPick(true); if (rStep === 2) { paint(still(2), 450); setSpot(2); } return; }
  realStep(n);
  [...stepsEl.children].forEach((li, i) => li.classList.toggle('on', i === n));
  cap.textContent = S.STEPS[n].d;
  choices.innerHTML = '';
  if (n === 2) jarButtons(S.preview);
  showPick(n === 2);
  if (n >= 4) show('인식됨', S.getKind(), true); else if (n !== 2) readout.hidden = true;
  openLink(n);
  hint.hidden = true;
  $('#stepno').textContent = pad(n + 1); $('#steptitle').textContent = S.STEPS[n].t; $('#count').textContent = `${pad(n + 1)} / ${pad(LAST + 1)}`;
  document.body.classList.toggle('kinds', n >= 2);                                 // 위쪽 병 목록은 선반 앞(03)부터
  store.classList.toggle('stage', n === 2);                                         // 병을 고를 때는 진열대만 밝게
  store.classList.toggle('d3', !VIDEO || n > REAL_LAST);                                      // 3D 구간은 앞 실사 사진처럼 가장자리를 어둡게
  side(prev, n > 0 && pad(n), n > 0 && S.STEPS[n - 1].t);                          // 왼쪽 가운데: 지난 단계
  side(next, n === LAST ? '' : pad(n + 2), n === LAST ? '이 병의 풍경 펼치기' : n === 2 ? '이 병으로' : S.STEPS[n + 1].t);   // 오른쪽 가운데: 다음 단계(마지막은 그 병의 풍경으로)
  if (J && n === 1) side(next, '03', '안쪽 공간으로');
}
const pad = (n) => String(n).padStart(2, '0');
// ── 실사 장면(촉감을 느끼기 전까지): 첫 화면·01 문 앞·02 홀·03 병 고르기·04 기계에 올리기·05 인식은 사진,
//    한 단계씩 앞으로 갈 때는 영상(문으로 다가가기, 문 열고 들어가기, 진열대로 다가가기, 진열대→자리). 06 손을 넣어 느끼기부터 3D ──
// 이전 한국식 가게 사진(daf2be7)을 첫 장면으로, 원본 3D 녹화를 움직임으로 넣어 Seedance 2.5로 찍음(물품·움직임은 원본, 가게는 한국식 실사).
// 03~05 사진은 병마다 따로(jar_/seat_/fill_<병>): 영상 끝 장면에서 병 내용물·홈 속만 바꾼 Nano Banana 사진이라 자리가 겹침
const real = $('#real'), cam = real.querySelector('.cam'), rImg = cam.querySelector('img.base'), rTop = cam.querySelector('img.top');
const vids = [...cam.querySelectorAll('video')];
// 단계 사이 영상: f는 n-1→n으로 가는 영상, b는 n→n-1로 되돌아가는 영상(f를 거꾸로 돌린 것). data-k가 있으면 그 병 전용(병이 같이 움직이거나 홈이 그 촉감으로 차오름)
const clipFor = (cls, n) => cam.querySelector(`video.${cls}[data-n="${n}"][data-k="${NAME[S.getKind()]}"]`) || cam.querySelector(`video.${cls}[data-n="${n}"]:not([data-k])`);
const REAL_LAST = 4;
// 2026-12-03 Higgsfield 실사 사진·영상 덮개를 끄고 3D 가게만 보여 줌(3D를 실사 장면에 맞춰 다시 만듦). 장면 위 버튼·카드는 3D 물건 자리에 붙임. 다시 켜려면 true
const VIDEO = false;
if (!VIDEO) real.classList.add('off');   // 첫 화면부터 3D(실사 hero 사진도 끔)
const still = (n) => `img/store/${['front', 'hall', 'jar', 'seat', 'fill'][n]}${n > 1 ? '_' + NAME[S.getKind()] : ''}.webp`;
let rStep = -1, rTok = 0;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// 사진 바꾸기: 같은 장면의 다음 프레임이면 바로 바꿔 끼우고(ms=0), 같은 자리에서 병 속·홈 속만 바뀔 때만 위 겹으로 짧게 겹침.
// 화면 전체를 어둡게 했다 밝히는(dip) 전환은 쓰지 않음
async function paint(src, ms = 0) {
  if (rImg.getAttribute('src') === src) return;
  if (!ms) { const im = new Image(); im.src = src; await im.decode().catch(() => {}); rImg.src = src; return; }
  rTop.style.transition = 'none'; rTop.style.opacity = 0; rTop.src = src;
  await rTop.decode().catch(() => {});
  rTop.style.transition = `opacity ${ms}ms ease-in-out`; rTop.style.opacity = 1;
  await wait(ms);
  rImg.src = src; await rImg.decode().catch(() => {});
  rTop.style.transition = 'none'; rTop.style.opacity = 0;
}
// 영상 틀기: 첫 프레임이 실제로 그려진 뒤에 사진 위로 올리고, 끝나면 마지막 프레임에 멈춘 채 다음 사진이 준비되면 내림 → 이음매가 안 보임
function clip(v, endSrc, my) {
  return new Promise((done) => {
    v.currentTime = 0;
    const up = () => { if (my === rTok) v.classList.add('on'); };
    v.onended = async () => { v.onended = null; if (my !== rTok) return done(); await paint(endSrc); if (my === rTok) v.classList.remove('on'); done(); };
    v.play().then(() => ('requestVideoFrameCallback' in v ? v.requestVideoFrameCallback(up) : up()))
      .catch(async () => { await paint(endSrc); done(); });                        // 영상을 못 틀면 바로 다음 사진으로
  });
}
async function realStep(n) {
  const from = rStep, my = ++rTok; rStep = n;
  document.body.classList.toggle('sign', n === 0);                                 // 문 앞 사진은 간판 mori가 위 가운데에 와서 로고·단계 표시를 잠깐 숨김
  const playing = vids.find((v) => v.classList.contains('on'));
  vids.forEach((v) => { v.onended = null; v.pause(); });
  real.classList.toggle('off', !VIDEO || n > REAL_LAST);
  setSpot(n);
  if (!VIDEO) return;
  if (n > REAL_LAST) { if (playing) playing.classList.remove('on'); return; }
  const v = (n === from + 1 && clipFor('f', n)) || (n === from - 1 && clipFor('b', from));
  if (playing && playing !== v) { await paint(still(from)); playing.classList.remove('on'); }   // 도는 중에 다른 단계로: 원래 자리 사진으로 바꿔 끼우고 시작
  if (!v) {
    const same = from >= 2 && from <= REAL_LAST && n >= 2;                         // 병 고르기~인식 사이는 같은 자리라 병 속·홈 속만 바뀜
    await paint(still(n), n === 4 && from === 3 ? 2400 : same ? 450 : 0);
    if (my === rTok) spots.classList.add('on');
    return;
  }
  spots.classList.remove('on');                                                    // 영상이 도는 동안은 장면 위 버튼을 숨김
  await clip(v, still(n), my);
  if (my === rTok) spots.classList.add('on');
}
// ── 장면 위 버튼·떠 있는 카드(레퍼런스: omnyalab의 Claude+Higgsfield 타워 분양 사이트 — 실사 장면 속 층 자리에 붙은 표시와 유리 카드).
//    다음 단계로 가는 길을 사진 속 물건(문, 병 벽, 받침 위 병, 기계 홈)에 바로 붙임. 아래 버튼(←/→)은 그대로 둠 ──
const SPOT = [[550, 360], [864, 200], [629, 330, 120], [664, 312], [664, 312, -190]];   // 사진(1280×720) 속 자리: 문, 병 벽, 받침 위 병, 기계 홈, 차오른 홈. 셋째 값은 카드를 물건에서 띄울 거리(음수면 왼쪽: 홈 오른쪽 병을 가리지 않게)
const SPOT_LABEL = ['문 열고 들어가기', JOURNEY ? '안쪽 공간으로' : '선반에서 병 고르기', '', '기계에 병 읽히기', ''];
const spots = $('#spots'), spotB = $('#spot'), tag = $('#tag');
function act(label, fn, ghost) { const b = document.createElement('button'); b.type = 'button'; b.className = ghost ? 'ghost' : 'cta'; b.textContent = label; b.onclick = fn; return b; }
function setSpot(n) {
  const on = n >= 0 && n <= REAL_LAST, card = n === 2 || n === 4;
  spots.classList.toggle('on', on); spots.classList.toggle('card', on && card); store.classList.toggle('tagged', on && card);
  if (!on) return;
  spotB.querySelector('span').textContent = SPOT_LABEL[n];
  spotB.setAttribute('aria-label', SPOT_LABEL[n] || '이 병으로');
  spotB.onclick = () => next.click();
  if (!card) return;
  const k = S.getKind(), K = S.KINDS[k];
  tag.querySelector('small').textContent = n === 2 ? 'NO.' : '인식됨 · NO.';
  tag.querySelector('i').textContent = K.no;
  tag.querySelector('b').textContent = K.name;
  tag.querySelector('p').textContent = K.sense;
  tag.querySelector('.acts').replaceChildren(...(n === 2
    ? [act('이 병으로', () => next.click())]
    : [act('이 병의 풍경 펼치기', () => open.click()), act('다른 병 고르기', () => S.go(2), true)]));
}
(function place() {                                                                // 사진이 천천히 움직여도(.cam) 버튼이 물건 자리에 붙어 있게 매 프레임 자리를 다시 잼
  if (!real.isConnected) return;                                                   // 촉감 화면으로 넘어가면 멈춤(3D만 쓸 때도 real은 남아 있다가 촉감 화면에서 지워짐)
  requestAnimationFrame(place);
  const p = SPOT[rStep]; if (!p || !spots.classList.contains('on')) return;
  let x, y, s, z = 1;
  if (VIDEO) { const w = real.clientWidth, h = real.clientHeight, r = cam.getBoundingClientRect(); s = Math.max(w / 1280, h / 720); z = r.width / w; x = r.left + ((w - 1280 * s) / 2 + p[0] * s) * z; y = r.top + ((h - 720 * s) / 2 + p[1] * s) * z; }
  else { const a = S.anchor(rStep); if (!a) return; [x, y] = a; s = Math.max(innerWidth / 1280, innerHeight / 720); }   // 3D 물건 자리를 따라감(카메라가 움직여도)
  spots.style.setProperty('--x', `${x.toFixed(1)}px`); spots.style.setProperty('--y', `${y.toFixed(1)}px`);
  const dx = (p[2] || 0) * s * z;
  spots.style.setProperty('--dx', `${Math.abs(dx).toFixed(1)}px`);
  spots.classList.toggle('flip', dx < 0 || x + Math.abs(dx) + 380 > innerWidth);
})();
// 받침 위 병: 번호·이름·감각 문구를 왼쪽 한 칸에 모음(2026-11-28 팀 의견: 병 양옆에 나누지 않기)
function showPick(on) {
  store.classList.toggle('pick', on);
  if (on) show(`No. ${S.KINDS[S.getKind()].no}`, S.getKind(), true);
}
function side(b, no, label) { b.disabled = !label; b.querySelector('i').textContent = no || ''; b.querySelector('span').textContent = label || ''; }
S.bind(render);   // 병에 마우스를 올려도 이름표는 띄우지 않음(2026-11-28)
S.setActive(true);

// ── 병 열기: 다른 페이지로 넘어가지 않고, 지금 보던 가게 장면에서 그대로 촉감 체험(touch/touch.js)으로 이어짐 ──
let touching = false;
async function startTouch(k, smooth, fromJourney, opts) {
  if (touching) return; touching = true;
  // 실사에서 풍경으로: 홈 쪽으로 빨려 들 듯 확대되며 하얗게 번진 뒤(가게 css가 살아 있을 때), 흰 막을 덮고 그 뒤에서 풍경을 바로 펼쳐 두었다가 막을 걷음
  // (Higgsfield '홈 속으로 들어가는' 영상이 생기면 이 자리에 넣을 것)
  let flash = null;
  if (smooth && !real.classList.contains('off')) {
    const sp = getComputedStyle($('#spots'));
    real.style.setProperty('--hx', sp.getPropertyValue('--x') || '50%'); real.style.setProperty('--hy', sp.getPropertyValue('--y') || '50%');
    real.classList.add('dive'); window.__moriDirect = true;
    await new Promise((r) => setTimeout(r, 950));
    flash = Object.assign(document.createElement('div'), { style: 'position:fixed;inset:0;z-index:50;background:#f3ead9;transition:opacity .9s ease-out;pointer-events:none' });
    document.body.appendChild(flash);
  }
  // 2026-12-04 공간 여정에서 고른 경우: 여정 화면이 크림색으로 번져 끝난 그대로 같은 색 막을 이어 덮고, 그 뒤에서 풍경을 바로 펼침
  if (fromJourney) {
    window.__moriDirect = true;
    if (opts?.video) {
      // 2026-12-04 다이브 영상: 여정 화면이 영상으로 촉감 공간 첫 화면까지 이어지는 동안 그 뒤에서 풍경을 펼쳐 둠.
      // 영상이 끝나고 풍경도 다 열리면(mori-open) 크림색 막 없이 여정 화면만 걷음. 어느 한쪽이 늦어도 30초 뒤엔 걷음
      // (2026-12-04 12초 → 30초: 느린 기기에서 풍경이 덜 열린 채(카메라가 움직이는 중) 드러나 구도가 튀었음. 기다리는 동안엔 영상 끝 장면 = 풍경 첫 화면이 멈춰 있어 티가 안 남)
      const late = (ms) => new Promise((r) => setTimeout(r, ms));
      const opened = new Promise((r) => { addEventListener('mori-open', r, { once: true }); });
      Promise.all([Promise.race([opts.video, late(9000)]), Promise.race([opened, late(30000)])]).then(() => J?.reveal());
    } else {
      flash = Object.assign(document.createElement('div'), { style: 'position:fixed;inset:0;z-index:50;background:#f3ead9;transition:opacity .9s ease-out;pointer-events:none' });
      document.body.appendChild(flash);
      J?.destroy();
    }
  }
  real.remove();                                                                   // 촉감 화면은 3D만
  if (location.search !== `?k=${NAME[k]}`) history.pushState(null, '', `./?k=${NAME[k]}`);   // touch.js가 주소의 k로 촉감을 정함
  const syncTop = () => { try { if (parent !== window) { parent.history.replaceState(null, '', `./?k=${NAME[k]}`); parent.document.title = document.title; } } catch { /* 다른 사이트 안이면 건너뜀 */ } };
  syncTop();                                                                       // 바깥 틀의 주소창도 지금 촉감으로
  const css = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'touch/touch.css' });
  await new Promise((r) => { css.onload = css.onerror = r; document.head.appendChild(css); });
  document.querySelector('link[href="style.css"]').disabled = true;
  document.querySelector('#bar').outerHTML = '<header id="bar"><a href="./" class="mark">mori</a><nav id="kinds" aria-label="촉감 고르기">'
    + '<a href="./?k=moss" data-k="moss">No. 03 이끼</a><a href="./?k=wave" data-k="wave">No. 07 파도</a><a href="./?k=blanket" data-k="blanket">No. 09 이불</a><a href="./?k=cloud" data-k="cloud">No. 13 구름</a><a href="./?k=pool" data-k="pool">No. 14 달그늘</a>'
    + '</nav><button id="mute" type="button" aria-pressed="false">소리 끄기</button></header>';
  document.querySelector('main').innerHTML = '<div id="copy"><p class="kicker"></p><h1></h1><p id="sense"></p></div>'
    + '<p id="hint" role="status">기계가 병을 읽고 있어요</p><button id="uncork" type="button" class="sr">이 병의 풍경 펼치기</button><button id="again" type="button" hidden>가게로 돌아가기</button><button id="view" type="button" aria-pressed="false" hidden>위에서 보기</button>';
  document.querySelector('#gl').insertAdjacentHTML('afterend', '<svg id="drop" width="40" height="40" viewBox="-20 -20 40 40" aria-hidden="true"><path class="halo" d="M0-11C4-5 7-1 7 3A7 7 0 0 1-7 3C-7-1-4-5 0-11Z"/><path class="b" d="M0-11C4-5 7-1 7 3A7 7 0 0 1-7 3C-7-1-4-5 0-11Z"/></svg>');
  document.body.className = 'sealed';
  // 2026-12-03 풍경 화면에서 위의 다른 병으로 바꿔 온 경우: 가게 카운터·기계가 읽는 장면 없이 어두운 덮개 뒤에서 바로 그 병의 풍경을 펼친 뒤 덮개를 걷음
  const switched = (() => { try { const v = sessionStorage.getItem('moriSwitch'); sessionStorage.removeItem('moriSwitch'); return !smooth && !!v; } catch { return false; } })();
  if (switched) window.__moriDirect = true;
  window.__moriSmooth = smooth;                                                   // 둘러보기에서 넘어오면 카메라가 끊기지 않고 병 앞으로 다가감
  await import('./touch/touch.js');
  if (flash) {                                                                     // 풍경이 다 펼쳐진 뒤 흰 막을 걷음
    const lift = () => { flash.style.opacity = 0; setTimeout(() => flash.remove(), 1000); };
    addEventListener('mori-open', lift, { once: true }); setTimeout(lift, 25000);   // 2026-12-07 6초 → 25초: 셰이더를 뒤에서 준비하는 동안(느린 기기) 덜 열린 화면이 드러나지 않게
  }
  syncTop();                                                                       // touch.js가 바꾼 제목을 탭 제목에도
  const root = document.documentElement;
  const reveal = () => requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('k', 'in')));
  if (switched) {                                                                  // 바깥 틀이 뒤에서 불러 둔 화면: 풍경이 다 펼쳐지면 덮개 없이 드러내고 바깥 틀에 바꿔 달라고 알림
    let done = false;
    const go = () => { if (done) return; done = true; root.classList.add('noveil'); reveal(); requestAnimationFrame(() => requestAnimationFrame(() => { try { parent.moriReady?.(window); } catch { /* 틀 밖 */ } })); };
    addEventListener('mori-open', go, { once: true }); setTimeout(go, 25000);   // 2026-12-07 8초 → 25초(위와 같은 이유)
  } else (window.mori?.ready || Promise.resolve()).then(reveal);   // 2026-12-07 풍경 셰이더가 준비된 뒤에. 준비되면 어두운 덮개를 걷음(둘러보기에서 이어 들어온 경우엔 덮개 없이 그대로)
  document.querySelectorAll('#kinds a').forEach((a) => { a.onclick = (e) => {                   // 다른 촉감으로: 어둡게 덮고 넘어감. 브금은 끊지 않고(풍경에서 꺼져 있었다면 다시 올리며) 이어 감
    e.preventDefault(); if (a.getAttribute('aria-current')) return;
    try { sessionStorage.setItem('moriSwitch', '1'); } catch { /* 저장 못 하면 예전처럼 기계 장면부터 */ }
    try { if (parent !== window && parent.moriSwap) { a.setAttribute('aria-current', 'page'); parent.moriSwap(a.href); return; } } catch { /* 틀 밖이면 아래처럼 새로 불러옴 */ }
    root.classList.remove('in'); window.moriBgm?.level(1, 0.8); setTimeout(() => { location.href = a.href; }, 380);
  }; });
}
open.onclick = (e) => { e.preventDefault(); startTouch(S.getKind(), true); };
addEventListener('popstate', () => location.reload());                           // 뒤로 가기: 처음부터 다시
const k0 = KOF[new URLSearchParams(location.search).get('k')];
if (k0) { hero.hidden = true; startTouch(k0, false); }                              // 주소에 촉감이 있으면 바로 그 병 앞에서 시작
const back = KOF[new URLSearchParams(location.search).get('pick')];               // 촉감 화면에서 '병 고르러 돌아가기'로 온 경우: 그 병을 받침에 올린 채 병 고르기 단계에서 시작
if (!k0 && back && !J) { hero.hidden = true; store.hidden = false; S.jump(2, back); }
// 2026-12-04 공간 여정을 쓸 때는 홀(02) 자리에 3D를 두고, 그 위 여정에서 돌아온 병 앞으로 바로 엶(위로 올라가면 신비로운 공간 → 홀)
if (!k0 && back && J) { hero.hidden = true; store.hidden = false; S.jump(1, back); J.open(J.indexOf(back), { direct: true }); }

// ── 브금(bgm.js): 바깥 틀이 들고 있어 소리 끔 상태도 화면이 새로 불린 뒤 그대로 이어짐 ──
const bgm = window.moriBgm, shopMute = $('#mute');
const showMute = () => { shopMute.textContent = bgm.muted ? '소리 켜기' : '소리 끄기'; shopMute.setAttribute('aria-pressed', bgm.muted); };
shopMute.onclick = () => { bgm.mute(!bgm.muted); showMute(); }; showMute();

next.onclick = () => {
  const s = S.getStep();
  if (J && s === 1) { J.open(0); return; }
  if (s === 2) S.pick(S.getKind()); else if (s === LAST) open.click(); else S.go(s + 1);
};   // 05 인식 다음은 바로 풍경. 공간 여정을 쓰면 02 홀 다음이 여정
prev.onclick = () => S.go(S.getStep() - 1);
// 2026-12-05 가게에 들어오는 순간 홀 → 첫 공간 전환 영상을 미리 받아 둠(J.prime): 카운터를 누른 뒤 첫 장면이 0.4초쯤 비던 것 줄임
$('#enter').onclick = () => { bgm.start(); hero.classList.add('out'); setTimeout(() => { hero.hidden = true; }, 800); store.hidden = false; S.setMode('tour'); J?.prime?.(); };
// 2026-12-04 아래 방향키·PageDown도 다음, 위 방향키·PageUp도 이전(공간 여정이 열려 있으면 여정이 받음)
const FWD = ['ArrowRight', 'ArrowDown', 'PageDown'], BWD = ['ArrowLeft', 'ArrowUp', 'PageUp'];
addEventListener('keydown', (e) => {
  if (touching || J?.active) return;
  if (!hero.hidden && (e.key === 'Enter' || FWD.includes(e.key))) { $('#enter').click(); return; }
  if (store.hidden) return;
  if (FWD.includes(e.key)) next.click();
  if (BWD.includes(e.key) && !prev.disabled) prev.click();
});
// 2026-12-04 스크롤·위로 쓸기도 한 걸음씩: 첫 화면에서는 가게에 들어가기, 가게 안에서는 다음·이전 단계
gesture((dir) => {
  if (!hero.hidden) { if (dir > 0) $('#enter').click(); return; }
  if (store.hidden) return;
  if (dir > 0) next.click(); else if (!prev.disabled) prev.click();
}, () => !touching && !J?.active);
