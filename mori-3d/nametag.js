// 2026-12-14 이름표: 병에 달린 종이 한 장이 촉감 화면 왼쪽 위까지 따라오고, 끝나면 내려와 뒤집혀 편지가 됨
// (12/7 교수 피드백 "마지막에 나만의 이름표를 붙이는 흐름", "담긴 건 이불이 아니라 너의 무언가").
// 여정(journey.js)이 병을 열 때 만들고 촉감 화면(touch/touch.js)이 이어 씀. 주소(?k=)로 바로 들어오면 촉감 화면이 만듦. 모양은 interface.css
import { tagOf } from './memory.js';

// 화면에 하나뿐인 이름표를 만들거나 글만 바꿔 돌려줌. name: 이름표를 안 적었을 때 쓸 병 이름
export function nametag(id, name) {
  let el = document.querySelector('#nametag');
  if (!el) { el = document.createElement('div'); el.id = 'nametag'; el.append(document.createElement('b')); document.body.append(el); }
  const text = tagOf(id) || name;
  el.firstChild.textContent = text;
  el.classList.toggle('long', text.length > 10);
  return el;
}

// from(화면 좌표 상자)에서 제자리로 날아옴. 영상이 도는 동안 뒤에서 무거운 준비를 하므로 브라우저가 따로 그리는 transform만 움직임
export function flyFrom(el, from, ms = 1100) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  const to = el.getBoundingClientRect();
  const dx = from.left + from.width / 2 - (to.left + to.width / 2), dy = from.top - to.top;
  return el.animate([{ transform: `translate(${dx}px,${dy}px) scale(${from.width / to.width}) rotate(4deg)` }, { transform: 'rotate(-2.5deg)' }],
    { duration: ms, easing: 'cubic-bezier(.35,.05,.2,1)' });
}

// 병마다 하나씩 쓰는 잉크 자국. 이름표를 뒤집으면 같은 무늬가 남는다.
const ink = {
  wave: 'M1 11Q6 12 10 7C15 0 22 2 21 6C20 9 17 9 17 7Q21 13 27 7C30 4 35 3 38 6Q34 5 34 8C35 12 40 11 44 8T55 7',
  moss: 'M3 12C12 12 15 11 19 8Q13 3 10 5C10 8 14 9 19 8L27 10Q23 2 30 1Q34 6 27 10Q34 9 38 7Q41 1 46 3Q44 9 38 7C43 10 47 11 53 10',
  blanket: 'M1 9C5 1 11 4 12 9C13 14 8 14 9 9C10 4 18 1 22 8C26 15 18 15 20 8C22 1 30 3 32 8C34 14 27 15 30 8C33 1 40 4 42 8C44 14 38 15 40 8C42 2 51 4 55 9',
  cloud: 'M2 10C8 11 10 8 14 7Q17 4 20 7C21 0 32 0 34 6C39 3 43 7 40 9Q50 7 54 11M36 11Q30 12 22 11',
  pool: 'M2 10Q10 8 19 10M19 7Q14 7 16 6M30 1C19 4 25 15 34 8C29 9 27 4 30 1M23 12Q30 13 39 11M39 7Q44 8 53 7'
};
export function penMark(name, d, box) {
  const el = document.createElementNS('http://www.w3.org/2000/svg','svg');
  el.setAttribute('class',name); el.setAttribute('aria-hidden','true'); el.setAttribute('viewBox', box);
  const path = document.createElementNS(el.namespaceURI,'path');
  path.setAttribute('d',d); path.setAttribute('pathLength','1'); el.append(path);
  return el;
}
export function stitch(id) { return penMark('stitch',ink[id], '0 0 56 15'); }
