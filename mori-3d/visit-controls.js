// 2026-12-16 시연 도중 손님이 바뀌어도, 방금 쓴 이름표와 카운터에 놓인 이름표를 한꺼번에 비울 수 있게 함.
// 가게에서 촉감으로 넘어갈 때 #bar가 통째로 바뀌므로 공통 상위 문서에서 한 번만 받음.
import { leave, visit } from './memory.js';

const preview = location.pathname.endsWith('/light.html');
const target = new URL(preview ? 'light.html' : 'app.html', document.baseURI);
function reset() {
  leave();
  // 바깥 틀이 있다면 그 안쪽의 주소와 계속 흐르던 음악까지 함께 첫 화면으로.
  try {
    if (parent !== window && parent.document.getElementById('app')?.contentWindow === window) {
      parent.location.replace(preview ? target.href : new URL('./', document.baseURI).href);
      return;
    }
  } catch { /* 다른 사이트 안에서 열린 경우 이 창에서만 처음으로 */ }
  location.replace(target.href);
}

const dialog = document.createElement('dialog');
dialog.className = 'finish-visit';
dialog.setAttribute('aria-labelledby', 'finish-head');
dialog.setAttribute('aria-describedby', 'finish-copy');
dialog.innerHTML = '<form method="dialog"><h2 id="finish-head">처음으로 돌아갈까요?</h2>'
  + '<p id="finish-copy">이번에 쓴 이름표와 켜 둔 불이 모두 사라져요.</p>'
  + '<div><button type="submit" value="stay" autofocus>이어서 보기</button>'
  + '<button type="submit" value="reset">비우고 처음으로</button></div></form>';
document.body.append(dialog);
dialog.addEventListener('close', () => { if (dialog.returnValue === 'reset') reset(); });
// Enter나 방향키가 뒤쪽의 병을 움직이거나, 대화창의 Esc가 편지까지 닫지 않도록 함.
for (const type of ['keydown','keyup','click','pointerdown','wheel']) dialog.addEventListener(type, e => e.stopPropagation());

document.addEventListener('click', (e) => {
  const link = e.target.closest?.('#bar .mark, [data-finish-visit]');
  if (!link || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.button !== 0) return;
  e.preventDefault();
  e.stopPropagation();
  // 문 앞에서는 빈 방문을 다시 불러올 필요가 없음.
  const arrived = !visit.opened.length && !Object.keys(visit.tags).length && !visit.asked
    && (!location.search || ['?light=1','?light=slow','?render=3d'].includes(location.search)) && (preview ? !document.body.classList.contains('journey') : document.querySelector('#hero:not([hidden])'));
  if (arrived) return;
  if (dialog.open) return;
  dialog.returnValue = 'stay';
  dialog.showModal();
}, true);
