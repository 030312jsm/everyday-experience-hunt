// 촉감 풍경을 헤드리스로 열고 진짜 터치 이벤트로 바닥을 세 번 쓸어 봄(쓰는 도중·쓴 뒤를 찍음).
// node tools/touch.mjs <촉감: wave|moss|blanket|cloud|pool> <출력 폴더> [--top] [--mouse] [--base http://127.0.0.1:8765]
//   --top   먼저 '위에서 보기'를 눌러 카메라 이동을 0.4초 간격으로 찍고, 평면도에서 쓸어 본 뒤 풍경으로 되돌림
//   --mouse 터치 대신 마우스로 쓸어 봄(둘을 비교할 때)
import { open, sleep } from './cdp.mjs';

const args = process.argv.slice(2), flag = (f) => args.includes(f), opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const [kind, out] = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--base');
if (!kind || !out) { console.log('사용법: node tools/touch.mjs <wave|moss|blanket|cloud|pool> <출력 폴더> [--top] [--mouse]'); process.exit(1); }
const base = opt('--base', 'http://127.0.0.1:8765'), mouse = flag('--mouse');
const c = await open(`${base}/mori-3d/?k=${kind}&nc=${Date.now()}`, { w: 1280, h: 720, touch: !mouse, out });
const state = () => c.ev("(()=>{const w=document.querySelector('iframe')?.contentWindow;return w&&w.mori&&w.mori.state})()");
for (let i = 0; i < 160 && (await state()) !== 'open'; i++) await sleep(500);   // 풍경이 다 펼쳐질 때까지
await sleep(1500);
await c.shot('a_open');
const view = () => c.ev("(()=>{const b=document.querySelector('iframe').contentDocument.querySelector('#view');b.click();return b.textContent})()");
if (flag('--top')) { console.log('보기:', await view()); for (let i = 0; i < 7; i++) { await sleep(400); await c.shot(`b_move_${i}`); } await sleep(600); }

for (const y of [300, 380, 460]) {   // 가로로 물결치며 세 번 쓸기
  const pts = Array.from({ length: 31 }, (_, i) => [340 + i * 20, y + Math.sin(i * 0.4) * 10]);
  if (mouse) {
    await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pts[0][0], y: pts[0][1], button: 'left', buttons: 1, clickCount: 1 });
    for (const [x, yy] of pts) { await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y: yy, button: 'left', buttons: 1 }); await sleep(16); }
    await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pts.at(-1)[0], y: pts.at(-1)[1], button: 'left', buttons: 0, clickCount: 1 });
  } else {
    await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pts[0][0], y: pts[0][1], id: 1 }] });
    let j = 0; for (const [x, yy] of pts) { await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: yy, id: 1 }] }); await sleep(16); if (++j === 22) await c.shot(`c_mid_${y}`); }
    await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  await sleep(150);
}
await sleep(400); await c.shot('d_after');
if (flag('--top')) { console.log('보기:', await view()); await sleep(2800); await c.shot('e_back'); }
console.log('상태:', await state());
console.log(c.logs.join('\n') || 'no errors');
c.close();
