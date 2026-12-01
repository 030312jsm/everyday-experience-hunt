// 가게 앞 → 둘러보기 → 병 고르기 → 기계에 올리기 → 병 열어 쏟기(touch/)
import * as S from './store.js';

const $ = (s) => document.querySelector(s);
const hero = $('#hero'), store = $('#store'), stepsEl = $('#steps'), cap = $('#cap'), choices = $('#choices');
const readout = $('#readout'), hint = $('#hint'), open = $('#open');
const prev = $('#tprev'), next = $('#tnext');
const LAST = S.STEPS.length - 1;
const NAME = { 1: 'wave', 2: 'blanket', 3: 'cloud', 4: 'moss', 5: 'pool' }, KOF = { wave: 1, blanket: 2, cloud: 3, moss: 4, pool: 5 };   // 촉감 풍경이 있는 병(다섯 병 모두)
const TOUCH = Object.fromEntries(Object.entries(NAME).map(([k, n]) => [k, `./?k=${n}`]));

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
    b.classList.toggle('on', (S.getStep() === 2 || S.getStep() === 6) && k === S.getKind());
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
  if (ev === 'scan') { show('병을 읽는 중', S.getKind(), false); open.hidden = true; if (n === 6) jarButtons(S.swap); else choices.innerHTML = ''; return; }
  if (ev === 'known') { show('인식됨', S.getKind(), true); if (n === 6) jarButtons(S.swap); openLink(n); return; }
  if (ev === 'press') { hint.hidden = true; return; }
  if (ev === 'preview') { jarButtons(S.preview); showPick(true); dip(still(2)); return; }
  realStep(n);
  [...stepsEl.children].forEach((li, i) => li.classList.toggle('on', i === n));
  cap.textContent = S.STEPS[n].d;
  choices.innerHTML = '';
  if (n === 2) jarButtons(S.preview);
  showPick(n === 2);
  if (n === 6) jarButtons(S.swap);
  if (n >= 4) show('인식됨', S.getKind(), true); else if (n !== 2) readout.hidden = true;
  openLink(n);
  hint.hidden = !(n === 5 || n === 6);
  hint.textContent = n === 5 ? '홈을 누른 채 움직여 보기' : '병을 바꾼 뒤 다시 만져 보기';
  $('#stepno').textContent = pad(n + 1); $('#steptitle').textContent = S.STEPS[n].t; $('#count').textContent = `${pad(n + 1)} / ${pad(LAST + 1)}`;
  store.classList.toggle('stage', n === 2);                                         // 병을 고를 때는 진열대만 밝게
  store.classList.toggle('d3', n > 2);                                              // 3D 구간은 앞 실사 사진처럼 가장자리를 어둡게
  side(prev, n > 0 && pad(n), n > 0 && S.STEPS[n - 1].t);                          // 왼쪽 가운데: 지난 단계
  side(next, n === LAST ? '01' : pad(n + 2), n === LAST ? '처음으로' : n === 2 ? '이 병으로' : S.STEPS[n + 1].t);   // 오른쪽 가운데: 다음 단계
}
const pad = (n) => String(n).padStart(2, '0');
// ── 실사 장면: 첫 화면·01 문 앞·02 들어선 홀·03 병 고르기는 사진, 한 단계씩 앞으로 갈 때는 영상
//    (첫 화면→01 문으로 다가가기, 01→02 문 열고 들어가기, 02→03 카운터로 다가가기). 04부터는 3D ──
// 실제 사진(Unsplash, sq lim, 간판만 mori로 바꿈)에서 Seedance 2.5로 찍은 영상들. 사진은 각 영상의 첫·끝 프레임이라 이음매가 안 보임.
// 03 병 사진은 카운터 영상 끝 프레임에 병(3D 렌더 참고)을 올려 만든 것 — 병을 바꾸면 사진만 바뀜
const real = $('#real'), [rImg, ...rVid] = real.children;
const STILL = ['img/store/front.webp', 'img/store/hall.webp'];
const still = (n) => n < 2 ? STILL[n] : `img/store/jar_${NAME[S.getKind()]}.webp`;
let rStep = -1;
function dip(src) {                                                                // 보이는 사진을 잠깐 어둡게 했다가 바꿈
  if (rImg.getAttribute('src') === src) return;
  rImg.style.opacity = 0; setTimeout(() => { rImg.src = src; rImg.style.opacity = 1; }, 300);
}
function realStep(n) {
  const from = rStep; rStep = n;
  rVid.forEach((v) => { v.onended = null; v.pause(); v.classList.remove('on'); });
  real.classList.toggle('off', n > 2);
  if (n > 2) return;
  const v = n === from + 1 && rVid[n];
  const done = () => { rImg.src = still(n); v.classList.remove('on'); };
  if (!v) {                                                                        // 뒤로 오거나 건너뛸 때: 사진만 바꿈(가려져 있었으면 바로, 보이는 중이면 잠깐 어둡게)
    if (from > 2) rImg.src = still(n); else dip(still(n));
    return;
  }
  v.currentTime = 0; v.classList.add('on'); v.onended = done;
  v.play().catch(done);                                                            // 영상을 못 틀면 바로 다음 사진으로
}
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
async function startTouch(k, smooth) {
  if (touching) return; touching = true;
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
    + '<p id="hint" role="status">기계가 병을 읽고 있어요</p><button id="uncork" type="button" class="sr">이 병의 풍경 펼치기</button><button id="again" type="button" hidden>가게로 돌아가기</button>';
  document.querySelector('#gl').insertAdjacentHTML('afterend', '<svg id="drop" width="40" height="40" viewBox="-20 -20 40 40" aria-hidden="true"><path class="halo" d="M0-11C4-5 7-1 7 3A7 7 0 0 1-7 3C-7-1-4-5 0-11Z"/><path class="b" d="M0-11C4-5 7-1 7 3A7 7 0 0 1-7 3C-7-1-4-5 0-11Z"/></svg>');
  document.body.className = 'sealed';
  window.__moriSmooth = smooth;                                                   // 둘러보기에서 넘어오면 카메라가 끊기지 않고 병 앞으로 다가감
  await import('./touch/touch.js');
  syncTop();                                                                       // touch.js가 바꾼 제목을 탭 제목에도
  const root = document.documentElement;
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('k', 'in')));   // 준비되면 어두운 덮개를 걷음(둘러보기에서 이어 들어온 경우엔 덮개 없이 그대로)
  document.querySelectorAll('#kinds a').forEach((a) => { a.onclick = (e) => {                   // 다른 촉감으로: 어둡게 덮고 넘어감. 브금은 끊지 않고(풍경에서 꺼져 있었다면 다시 올리며) 이어 감
    e.preventDefault(); if (a.getAttribute('aria-current')) return;
    root.classList.remove('in'); window.moriBgm?.level(1, 0.8); setTimeout(() => { location.href = a.href; }, 380);
  }; });
}
open.onclick = (e) => { e.preventDefault(); startTouch(S.getKind(), true); };
addEventListener('popstate', () => location.reload());                           // 뒤로 가기: 처음부터 다시
const k0 = KOF[new URLSearchParams(location.search).get('k')];
if (k0) { hero.hidden = true; startTouch(k0, false); }                              // 주소에 촉감이 있으면 바로 그 병 앞에서 시작
const back = KOF[new URLSearchParams(location.search).get('pick')];               // 촉감 화면에서 '병 고르러 돌아가기'로 온 경우: 그 병을 받침에 올린 채 병 고르기 단계에서 시작
if (!k0 && back) { hero.hidden = true; store.hidden = false; S.jump(2, back); }

// ── 브금(bgm.js): 바깥 틀이 들고 있어 소리 끔 상태도 화면이 새로 불린 뒤 그대로 이어짐 ──
const bgm = window.moriBgm, shopMute = $('#mute');
const showMute = () => { shopMute.textContent = bgm.muted ? '소리 켜기' : '소리 끄기'; shopMute.setAttribute('aria-pressed', bgm.muted); };
shopMute.onclick = () => { bgm.mute(!bgm.muted); showMute(); }; showMute();

next.onclick = () => { const s = S.getStep(); if (s === 2) S.pick(S.getKind()); else S.go(s < LAST ? s + 1 : 0); };
prev.onclick = () => S.go(S.getStep() - 1);
$('#enter').onclick = () => { bgm.start(); hero.classList.add('out'); setTimeout(() => { hero.hidden = true; }, 800); store.hidden = false; S.setMode('tour'); };
addEventListener('keydown', (e) => {
  if (touching) return;
  if (!hero.hidden && (e.key === 'Enter' || e.key === 'ArrowRight')) { $('#enter').click(); return; }
  if (store.hidden) return;
  if (e.key === 'ArrowRight') next.click();
  if (e.key === 'ArrowLeft' && !prev.disabled) prev.click();
});
