// 첫 화면 → 홀에서 맞이하는 말 → 공간 여정(journey.js) → 촉감 화면(touch/) → 돌아온 가게 → 나가기
import * as S from './store.js';
import { counterSurface } from './counter-art.js?v=fold17e';
import { createJourney, gesture, createShelf } from './journey.js?v=fold17e';
import { memories, visit, placedName, leave } from './memory.js';
import { counterTags, foldSlip } from './counter-tags.js';
import { rise, resurface } from './well.js';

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
// 2026-12-17 가게에 있는 원탁을 질문의 첫 단면으로 쓴다. 원탁을 누를 때도 같은 길을 따른다.
const table = JOURNEY ? counterSurface(S.X) : null;
let J = JOURNEY ? newJourney() : null;
function newJourney() { return createJourney({
  kinds: S.KINDS, primeBottle: S.primeBottle, table,
  onPick: (k, opts) => startTouch(k, opts || {}),
  onCover: (on) => { S.setActive(!on); if (on) covered(); },
  onExit: uncovered,
  offer: offerFromShelf,
}); }
// 2026-12-17 재방문 때만 다음 유리와 영상을 준비한다. 가게 자체는 그대로 둔다.
function ensureJourney() {
  if (!J?.disposed) return;
  J=newJourney();
  layer=$('#journey');layer.inert=true;
}
// 2026-12-16 가게에서 시작할 때만 실제 진열장과 병을 움직인다. 카운터의 기록과 사진판은 각자의 출발점을 유지한다.
function offerFromShelf() {
  if (store.dataset.at!=='hall') return null;
  const visit=S.visitRack();
  visit.release=S.leaveRack;
  return visit;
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
  if (ev === 'preview') { jarButtons(S.preview); showPick(true); setSpot(2); return; }
  document.body.classList.toggle('sign', n === 0);                                 // 문 앞에서는 간판 mori가 위 가운데에 와서 로고·단계 표시를 잠깐 숨김
  setSpot(n);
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
  side(prev, n > 0 && pad(n), n > 0 && S.STEPS[n - 1].t);                                // 왼쪽 가운데: 지난 단계
  side(next, n === LAST ? '' : pad(n + 2), n === LAST ? '이 병의 풍경 펼치기' : n === 2 ? '이 병으로' : S.STEPS[n + 1].t);   // 오른쪽 가운데: 다음 단계(마지막은 그 병의 풍경으로)
}
const pad = (n) => String(n).padStart(2, '0');
// ── 장면 위 버튼·떠 있는 카드(레퍼런스: omnyalab의 Claude+Higgsfield 타워 분양 사이트 — 실사 장면 속 층 자리에 붙은 표시와 유리 카드).
//    다음 단계로 가는 길을 사진 속 물건(문, 병 벽, 받침 위 병, 기계 홈)에 바로 붙임. 아래 버튼(←/→)은 그대로 둠 ──
// 2026-12-14 새 흐름에서는 쓰지 않음(교수 "뭐 눌러야 돼?" → 누를 것은 단추 하나). ?journey=0에서만 보임
const CARD = [0, 0, 120, 0, -190];   // 단계마다 카드를 물건에서 띄울 거리(1280×720 화면 기준 px, 음수면 왼쪽: 홈 오른쪽 병을 가리지 않게)
const SPOT_LABEL = ['문 열고 들어가기', '선반에서 병 고르기', '', '기계에 병 읽히기', ''];
const spots = $('#spots'), spotB = $('#spot'), tag = $('#tag');
function act(label, fn, ghost) { const b = document.createElement('button'); b.type = 'button'; b.className = ghost ? 'ghost' : 'cta'; b.textContent = label; b.onclick = fn; return b; }
function setSpot(n) {
  const card = n === 2 || n === 4;
  spots.classList.add('on'); spots.classList.toggle('card', card); store.classList.toggle('tagged', card);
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
// 카메라가 움직여도 버튼이 물건 자리에 붙어 있게 매 프레임 자리를 다시 잼
function place() {
  if (touching) return;                                                            // 촉감 화면으로 넘어가면 멈춤
  requestAnimationFrame(place);
  const n = S.getStep(), a = S.anchor(n); if (!a || !spots.classList.contains('on')) return;
  let [x, y] = a;
  // 2026-12-12 새 카메라에서 문과 선반 안내가 세로 화면 바깥으로 나가지 않도록 고정
  if (n < 2) x = Math.max(34, Math.min(innerWidth - 34, x));
  spots.style.setProperty('--x', `${x.toFixed(1)}px`); spots.style.setProperty('--y', `${y.toFixed(1)}px`);
  const dx = CARD[n] * Math.max(innerWidth / 1280, innerHeight / 720);
  spots.style.setProperty('--dx', `${Math.abs(dx).toFixed(1)}px`);
  spots.classList.toggle('flip', n < 2 ? x > innerWidth / 2 : dx < 0 || x + Math.abs(dx) + 380 > innerWidth);
}
// 받침 위 병: 번호·이름·감각 문구를 왼쪽 한 칸에 모음(2026-11-28 팀 의견: 병 양옆에 나누지 않기)
function showPick(on) {
  store.classList.toggle('pick', on);
  if (on) show(`No. ${S.KINDS[S.getKind()].no}`, S.getKind(), true);
}
function side(b, no, label) { b.disabled = !label; b.querySelector('i').textContent = no || ''; b.querySelector('span').textContent = label || ''; }
S.setActive(true);

// ── 2026-12-14 맞이하는 말, 돌아온 가게, 나가는 길(12/7 교수 "큐레이터처럼 환영하고 고르는 기준을 말해 줘") ──
// 글은 왼쪽 아래에 한 줄씩 쌓이고 단추는 늘 그 아래 같은 자리. 지금 어디인지는 #store의 data-at: walk(걷는 중) hall(홀) back(돌아온 가게) out(가게 앞)
const door = window.moriDoor;                                                      // 첫 화면 단추와 덮개(app.html의 작은 스크립트)
const say = $('#say'), lines = $('#say .lines'), yes = $('#say .cta'), no = $('#say .quiet');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
// 여정 화면은 열어 둔 동안에만 눌리고 초점을 받음: 불러올 때와 걷힌 뒤 잠깐 투명하게 떠 있어(journey.js의 .warm) 문 단추의 누름과 Tab을 가로챘음
let layer = $('#journey') || {}; layer.inert = true;
let labels;
// 안쪽 선반의 실제 좌표를 카메라에 투영한다. 당겨지는 병이 아닌 칸의 위치로 손을 받는다.
function mountRack(){
  const { camera, hooks, jars } = S.X;
  const positions = jars.slice(1).map(({home}) => {
    const center=home.clone(); center.y+=.119;
    return {center,v:center.clone()};
  });
  const rack = createShelf({
    host:store, kinds:S.KINDS, leave:yes, onLight:S.reachFor, resetView:S.reseatRack,
    inHall:()=>!store.hidden && store.dataset.at==='hall' && !store.inert && !J.active,
    onChoose(k) {
      choose(J.indexOf(k),{direct:true,fromRack:true});
    },
    project(slots) {
      camera.updateMatrixWorld();
      for (const cell of slots) {
        const {center,v}=positions[cell.k-1];
        v.copy(center).project(camera);
        cell.x = Math.round((1+v.x)*innerWidth*.5);
        cell.y = Math.round((1-v.y)*innerHeight*.5);
      }
    }
  });
  hooks.push(rack.measure);
  return rack;
}
const rack = J ? mountRack() : null;
if (table) {
  const overTable=e=>store.dataset.at==='hall' && !store.inert && !store.hidden && !J.active &&
    !e.target.closest('button,a,input,[role=button]') && table.over(e.clientX,e.clientY);
  let hold;
  addEventListener('pointermove',e=>{
    if (e.pointerType!=='touch') store.classList.toggle('near-counter',overTable(e));
  },{passive:true});
  addEventListener('pointerdown',e=>{
    hold=e.isPrimary&&!e.button&&overTable(e) ? {id:e.pointerId,x:e.clientX,y:e.clientY} : null;
  },{passive:true});
  addEventListener('pointercancel',()=>{hold=null;});
  addEventListener('pointerup',e=>{
    const h=hold;hold=null;
    if (!h || h.id!==e.pointerId || Math.hypot(h.x-e.clientX,h.y-e.clientY)>9 || !overTable(e)) return;
    store.classList.remove('near-counter');
    yes.click();
  },{passive:true});
}

const choose = (i, opts) => {
  labels?.dismiss();
  ensureJourney();store.inert = true; layer.inert = false; return J.open(i, opts);
};
// 2026-12-16 문을 지나면 진열장에 불이 들어온다. 같은 상태를 화면 읽기 도구에도 알린다.
const HALL = [['오늘은 다섯 병에 불을 켜 두었어요.', 0, S.welcome]];
let left = [], timer = 0, told = 0;
// 한 줄. 문장과 ‘이름표’를 한 덩어리씩 묶어, 좁은 화면에서는 그 사이에서 먼저 줄이 바뀜
function line(text) {
  const p = document.createElement('p');
  if (/\S{12}/u.test(text)) p.className = 'unspaced';
  text.replace(/(’도|[.?!’]) /g, '$1\n').split('\n').forEach((t, i) => p.append(i ? ' ' : '', Object.assign(document.createElement('span'), { textContent: t })));
  return p;
}
// 다음 줄을 쌓음. 앞 줄들은 새 줄의 키만큼 부드럽게 밀려 올라감
function tell() {
  clearTimeout(timer);
  const [text, ms, act] = left.shift(), h = lines.offsetHeight;
  lines.append(line(text));
  if (!calm && h) lines.animate([{ transform: `translateY(${lines.offsetHeight - h}px)` }, { transform: 'none' }], { duration: 700, easing: 'cubic-bezier(.2,.7,.2,1)' });
  told = performance.now(); act?.();
  if (left.length) timer = setTimeout(tell, ms);
}
const hush = () => { clearTimeout(timer); left = []; };
function talk(at, list, [label, go], [label2, go2] = []) {
  hush(); store.dataset.at = at; left = list.slice(); lines.replaceChildren(); say.classList.remove('go');
  yes.textContent = label; yes.onclick = go; no.hidden = !label2; no.textContent = label2 || ''; no.onclick = go2 || null;
  if (left.length) tell();
}
const ask = () => { say.classList.add('go'); yes.focus({ preventScroll: true }); };   // 단추를 내보임. 키보드로 온 손님은 바로 Enter
// 방금 끝난 스크롤의 관성으로 다음 공간까지 넘어가지 않게 한다.
function onward(rest) {
  const t = performance.now() - told;
  if (left.length) { if (t > 350) tell(); } else if (store.dataset.at === 'hall' && t > rest) yes.click();
}
const toHall = () => { talk('hall', HALL, ['병 고르러 가기', () => choose(0)]); ask(); };
async function enter() {
  hero.classList.add('out'); setTimeout(() => { hero.hidden = true; }, 800);
  store.hidden = false;
  if (!J) { S.setMode('tour'); return; }
  store.dataset.at = 'walk'; J.prime();                                            // 2026-12-16 병을 먼저 준비해 홀에서 기다리는 시간을 줄인다.
  await S.walkIn();
  toHall();
}
// 여정이 화면을 다 덮으면: 돌아왔을 때 맞이하는 말을 다시 하지 않게 마지막 줄과 단추만 남겨 둠
function covered() {
  rack?.settle();
  door.lift(); land();
  if (left.length) lines.append(line(left.at(-1)[0]));
  hush(); while (lines.children.length > 1) lines.firstChild.remove();
  if (store.dataset.at === 'hall') { S.lamps(1); S.stand('near'); }               // 2026-12-16 다시 올 때 방금 선 자리를 보여 준다.
}
function uncovered() { rack?.settle(); store.inert = false; layer.inert = true; if (store.dataset.at === 'hall') S.welcome(); if (!labels?.restore() && !rack?.restore()) yes.focus({ preventScroll: true }); }
// 돌아온 가게(?back=): 이번에 다녀온 병의 홈이 차오른 뒤에야 불 이야기를 함
async function comeBack(k, trip=null) {
  const id = NAME[k], all = visit.opened.includes(id) ? visit.opened : [...visit.opened, id], n = all.length;
  const again = visit.revisited === id;
  S.seat(all.map((o) => KOF[o]), again ? 0 : k);
  S.lamps(0);
  all.forEach((o) => { if (again || o !== id) S.glow(KOF[o], 1); });
  if(trip) S.stand('back'); else S.comeBack();
  // 2026-12-16 그 손님이 직접 남긴 순간만 종이에 씀. 다섯 병을 다 열어도 여섯째 자리는 비워 둠.
  const cards=all.map(cardOf);
  await Promise.all([S.ready, document.fonts.load('500 22px Hahmlet','오늘의 온기').catch(() => {})]);
  labels = counterTags(S, cards, k, store, again, (n, fromSeat) => {
    if (J.active || store.dataset.at !== 'back' || store.inert) return;
    choose(J.indexOf(n), {direct:true, fromSeat});
  },trip?.slip);
  if(!trip) {await labels.compile;await frames(2);door.lift();}
  talk('back', [], ['다른 병 고르기', () => choose(0, { direct: true })], ['가게 나가기', goOut]);
  if(trip) {
    await resurface(S,k,trip.capture,{labels,again,slip:trip.slip,hurry:trip.hurry,calm});
    store.inert=false;
  } else {
    await Promise.all([wait(calm ? 176 : 720), land(k)]);
    await S.fill(k, labels.grow, again);
  }
  labels.ready();
  const who = visit.placed[id] ? '‘' + placedName(id) + '’' : placedName(id);
  const arrival = again ? ' 자리엔 아직 불이 켜져 있어요.' : ' 자리에 불을 켜 두었어요.';
  left = [[who + arrival + (n === 5 ? ' 남은 한 자리는 비워 둘게요.' : ''), 0, ask]];
  tell();
}
// 2026-12-14 덮개 가운데에 걸려 함께 온 이름표(app.html)가 제자리로 내려앉음: 가게에서는 다녀온 병(k)의 홈으로 떨어지고, 병 앞에서는 병에 달린 종이가 됨
function land(k) {
  const el = $('#nametag.mid'), paper = k ? null : $('.jbottle.on .jpaper'); if (!el) return; if (calm || !(k || paper)) { el.remove(); return; }
  return new Promise((done) => {
    const b = el.getBoundingClientRect(), p = paper?.getBoundingClientRect(), x0 = b.x + b.width / 2, y0 = b.y + b.height / 2;
    const to = () => { if (p) return [p.x + p.width / 2, p.y + p.height / 2, paper.offsetWidth / el.offsetWidth, 4]; const [x, y, w] = S.wellAt(k); return [x, y, w * .34 / b.width, 22]; };
    const start = performance.now();
    el.classList.add('cut'); if (p) paper.style.cssText = 'opacity:0;transition:none';   // 내려앉을 때까지 병에는 빈 종이만
    (function fall() {
      // 2026-12-16 느린 기기에서 이름표가 30프레임을 기다리느라 단추까지 수십 초 늦게 나왔음.
      const u = Math.min(1, (performance.now() - start) / (k ? 995 : 1080));
      const e = u * u * (3 - 2 * u), [x, y, s, r] = to();
      el.style.transform = `translate(${(x - x0) * e}px,${(y - y0) * (p ? e : u ** 2.4)}px) rotate(${(r + 2.5) * e - 2.5}deg) scale(${1 + (s - 1) * e})`;
      if (k || !paper.classList.contains('named')) el.style.opacity = Math.min(1,(1-u)*(k?9:3));
      if (u < 1) return requestAnimationFrame(fall);
      if (p) { paper.style.opacity = ''; requestAnimationFrame(() => { paper.style.transition = ''; }); }
      el.remove(); done();
    })();
  });
}
async function goOut() {
  hush(); labels?.dismiss(); store.dataset.at = 'walk';
  await S.walkOut();
  labels?.destroy(); labels = null;
  const bye = visit.opened.length === 5 ? '가게 불은 저희가 끌게요. 손끝에 온기가 남았으면 해요.' :
    visit.opened.length ? '오늘 떠오른 사람이 있었다면, 그걸로 충분해요.' : '따뜻한 게 필요한 밤에 또 들르세요.';
  // 2026-12-16 다음 손님에게 이름표가 이어지지 않게 출구에서 방문 기록을 비움.
  leave();
  talk('out', [[bye, 0, ask]], ['처음으로 돌아가기', home]);
}
// 기억을 지우고 첫 화면을 새로 부름: 앞 손님이 적은 이름표나 켜 둔 불이 다음 손님에게 하나도 남지 않게
function home() { leave(); door.veil('front'); setTimeout(() => location.replace(location.pathname), 380); }
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const frames = async (n) => { while (n--) await new Promise(requestAnimationFrame); };

// ── 병 열기: 다른 페이지로 넘어가지 않고 지금 화면에서 그대로 촉감 체험(touch/touch.js)으로 이어짐 ──
// 2026-12-14 촉감 화면의 글·버튼은 touch.js가 스스로 만듦. 기계가 병을 읽는 예전 3D 장면과 위쪽 병 목록(moriSwitch)은 없앰:
// 어디서 들어오든 화면을 덮은 채 풍경을 다 펼친 뒤(mori-open) 덮개를 걷음
// journey: 공간 여정에서 고른 경우 { video: 다이브 영상이 끝나는 약속 }, 주소(?k=)로 바로 들어오면 없음
// 2026-12-17 새 주소에 머물러도 문과 가구는 다시 받지 않는다. 같은 홈에 도착할 때까지 입력은 한 번만 받는다.
async function returnToShop(k,pick) {
  const {q,paper}=pick, root=document.documentElement;
  const id=NAME[k], index=visit.opened.indexOf(id);
  const ctrl=new AbortController();
  let fast=false,slip=null;
  const hurry=()=>fast;
  const quick=e=>{
    if(e.type==='keydown'&&(!['Enter',' ','Escape'].includes(e.key)||e.repeat))return;
    if(e.type==='pointerdown'&&(!e.isPrimary||e.button!==0))return;
    e.preventDefault();e.stopImmediatePropagation();fast=true;slip?.speed();
  };
  root.classList.add('to-counter');
  const shield=e=>{e.preventDefault();e.stopImmediatePropagation();};
  for(const type of ['pointerdown','keydown']) addEventListener(type,quick,{capture:true,signal:ctrl.signal});
  addEventListener('click',shield,{capture:true,signal:ctrl.signal});
  try {
    if(!calm&&paper) slip=foldSlip(cardOf(id),Math.max(index,0),paper,pick.hand);
    window.moriBgm?.level(1,calm ? .39:1.14);
    const capture=await rise(S,{...pick,calm,hurry});
    if (J?.active) J.destroy();
    history.pushState(null,'','app.html'+q);syncTop();
    hero.hidden=true;store.hidden=false;store.inert=true;$('#still')?.classList.add('off');
    S.jump(1);
    if (paper) {
      await comeBack(k,{capture,slip,hurry});
    } else {
      // 아직 읽지 않은 병에는 불을 켜지 않는다. 풍경 위로 그 병만 다시 올린다.
      S.lamps(1);S.seat(visit.opened.map(id=>KOF[id]));S.stand('near');
      talk('hall',HALL,['병 고르러 가기',()=>choose(0)]);say.classList.add('go');
      ensureJourney();
      await choose(J.indexOf(k),{direct:true});
    }
  } finally {
    ctrl.abort();slip?.card.remove();
    root.classList.remove('to-counter');
    touching=false;
    if(paper && !store.inert) yes.focus({preventScroll:true});
  }
}
const cardOf=key=>({k:KOF[key],no:S.KINDS[KOF[key]].no,short:memories[key].short,name:placedName(key)});

let touching = false;
async function startTouch(k, journey) {
  if (touching) return; touching = true;
  labels?.destroy(); labels = null;
  if (!journey) J?.destroy();
  const opened = new Promise((r) => { addEventListener('mori-open', r, { once: true }); });
  if (journey?.video) {
    const current=J;
    // 2026-12-04 다이브 영상: 여정 화면이 영상으로 촉감 공간 첫 화면까지 이어지는 동안 그 뒤에서 풍경을 펼쳐 둠.
    // 영상이 끝나고 풍경도 다 열리면(mori-open) 여정 화면만 걷음. 어느 한쪽이 늦어도 30초 뒤엔 걷음
    // (2026-12-04 12초 → 30초: 느린 기기에서 풍경이 덜 열린 채 드러나 구도가 튀었음. 기다리는 동안엔 영상 끝 장면이 멈춰 있어 티가 안 남)
    Promise.all([Promise.race([journey.video, wait(9000)]), Promise.race([opened, wait(30000)])]).then(() => { if(!current?.disposed)current?.reveal(); });
  }
  // 2026-12-14 뒤로 가기를 누르면 첫 화면이 아니라 방금 그 병 앞으로 돌아가게, 지금 자리의 주소를 바꿔 두고 넘어감
  // 2026-12-17 브라우저 뒤로·앞으로 이동 때도 지금 띄운 가게 문서에 그대로 돌아온다.
  if (journey) history.replaceState(null, '', `?pick=${NAME[k]}`);
  if (location.search !== `?k=${NAME[k]}`) history.pushState(null, '', `?k=${NAME[k]}`);   // touch.js가 주소의 k로 촉감을 정함
  syncTop();
  let css = $('link[href="touch/touch.css"]');
  if(css) css.media='all';
  else {
    css = Object.assign(document.createElement('link'), { rel:'stylesheet',href:'touch/touch.css' });
    await new Promise(r=>{css.onload=css.onerror=r;$('link[href="interface.css"]').before(css);});
  }
  $('link[href="style.css"]').media='not all';
  try {
    const {mountTouch}=await import('./touch/touch.js');
    mountTouch(css,J ? pick=>returnToShop(k,pick) : null,journey?.filmAspect);
  } catch(e) {door.veil('k');door.fail();throw e;}
  syncTop();                                                                       // touch.js가 바꾼 제목을 탭 제목에도
  // 2026-12-07 풍경 셰이더를 뒤에서 준비하는 동안(느린 기기) 덜 열린 화면이 드러나지 않게 최대 25초까지 덮어 둠
  await Promise.race([opened, wait(25000)]);
  await frames(2); door.lift();                                                    // 주소로 바로 들어온 경우 어두운 덮개(app.html)를 걷음
}
// 바깥 틀의 주소창과 탭 제목을 안쪽 화면과 같게. 2026-12-14 뒤로 가기로 안쪽만 바뀌어도 새로 고침이 지금 화면을 부르게 시작할 때마다 맞춤
function syncTop() { try { if (parent !== window) { parent.history.replaceState(null, '', `./${location.search}`); parent.document.title = document.title; } } catch { /* 다른 사이트 안이면 건너뜀 */ } }
open.onclick = (e) => { e.preventDefault(); startTouch(S.getKind()); };
addEventListener('popstate', () => location.reload());                           // 뒤로 가기: 그 주소의 화면으로 다시
addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });     // 2026-12-14 덮개를 올린 채 떠난 화면이 그대로 되살아나 멈춰 보이지 않게
syncTop();
const q = new URLSearchParams(location.search);
const kindAt = (key) => Object.hasOwn(KOF, q.get(key)) ? KOF[q.get(key)] : null;
const k0 = kindAt('k'), pick = kindAt('pick'), back = kindAt('back');
// 가게 앞은 처음 그리는 프레임부터 소등 상태다. 다른 경로는 원래 밝기로 바로 이어진다.
const ignite = k0 || pick || back ? null : S.openShop();
S.ready.then(() => frames(2)).then(async () => {
  door.ready(enter);
  if (!ignite) return;
  // 로고가 출발하고 실제 가게가 그려지는 동안에만 점등 시계가 진행된다.
  const moveLogo = await window.moriOpening?.present();
  await ignite(moveLogo);
  document.documentElement.classList.add('door-ready');
});
if (k0 || pick || back) { hero.hidden = true; store.hidden = false; }
if (k0) { J?.prime(); startTouch(k0); }                                                           // 주소에 촉감이 있으면 바로 그 병 앞에서 시작
else if (!J) {                                                                    // 예전 3D 흐름(?journey=0): 받침에 병을 올린 채 병 고르기 단계에서
  S.bind(render); place();   // 병에 마우스를 올려도 이름표는 띄우지 않음(2026-11-28)
  if (pick || back) { S.jump(2, pick || back); S.ready.then(() => door.lift()); }
} else {
  S.lamps(0); S.seat(visit.opened.map((id) => KOF[id]));
  // 2026-12-17 카운터로 바로 돌아와도 이름 붙인 병을 같은 마감으로 준비한다.
  if (back) { J.prime(); S.jump(1); comeBack(back); }
  // 2026-12-04 촉감 화면에서 '병으로 돌아가기': 홀 자리에 3D를 두고 그 위 여정에서 그 병 앞으로 바로 엶(위로 올라가면 질문 → 홀)
  else if (pick) { S.jump(1); talk('hall', HALL, ['병 고르러 가기', () => choose(0)]); say.classList.add('go'); choose(J.indexOf(pick), { direct: true }); }
}

next.onclick = () => {
  const s = S.getStep();
  if (s === 2) S.pick(S.getKind()); else if (s === LAST) open.click(); else S.go(s + 1);
};   // 05 인식 다음은 바로 풍경
prev.onclick = () => S.go(S.getStep() - 1);
// 2026-12-04 아래 방향키·PageDown도 다음, 위 방향키·PageUp도 이전(공간 여정이 열려 있으면 여정이 받음)
const FWD = ['ArrowRight', 'ArrowDown', 'PageDown'], BWD = ['ArrowLeft', 'ArrowUp', 'PageUp'];
addEventListener('keydown', (e) => {
  if (touching || J?.active) return;                                              // 촉감 화면의 키보드는 touch.js, 여정은 journey.js가 맡음
  // 2026-12-14 길게 누르고 있으면 같은 키가 계속 들어와 화면을 건너뛰던 것을 막음(단추 위 Enter도)
  if (e.repeat) { if (e.key === 'Enter' || e.key === ' ') e.preventDefault(); return; }
  if (!hero.hidden) { if (FWD.includes(e.key)) $('#enter').click(); return; }     // 첫 화면의 Enter는 app.html의 작은 스크립트가 맡음
  if (store.hidden) return;
  const enterKey = e.key === 'Enter' && e.target === document.body;               // 단추 위 Enter는 브라우저가 그 단추를 누르므로 여기서 또 누르지 않음
  if (J) { if (FWD.includes(e.key)) onward(520); else if (enterKey && say.classList.contains('go')) yes.click(); return; }
  if (FWD.includes(e.key) || enterKey) next.click();
  if (BWD.includes(e.key) && !prev.disabled) prev.click();
});
// 2026-12-04 스크롤·위로 쓸기도 한 걸음씩: 첫 화면에서는 가게에 들어가기, 가게 안에서는 다음·이전 단계
gesture((dir) => {
  if (!hero.hidden) { if (dir > 0) $('#enter').click(); return; }
  if (store.hidden) return;
  if (J) { if (dir > 0) onward(900); return; }
  if (dir > 0) next.click(); else if (!prev.disabled) prev.click();
}, () => !touching && !J?.active);
// 2026-12-14 홀과 돌아온 가게에서는 화면 아무 곳이나 눌러도 다음 줄이 바로 나옴
addEventListener('click', (e) => { if (J && !J.active && !touching && !e.target.closest('a,button')) onward(Infinity); });
