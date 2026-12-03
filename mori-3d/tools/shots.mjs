// 가게 화면(app.html)을 헤드리스로 열고, 흐름 파일(flows/*.json)의 순서대로 버튼을 누르거나 카메라를 옮기며 찍음.
// node tools/shots.mjs <url> <출력 폴더> <흐름.json> [가로 세로]
// 흐름 한 칸: { name: 사진 이름, js: 페이지에서 돌릴 코드(선택), p/t: 카메라 자리·바라볼 곳 [x,y,z](선택), tick: 시간 흘리기(초), wait: 찍기 전 기다림(ms) }
import { readFileSync } from 'node:fs';
import { open, sleep } from './cdp.mjs';

const [url, out, flowFile, W = '1600', H = '900'] = process.argv.slice(2);
if (!flowFile) { console.log('사용법: node tools/shots.mjs <url> <출력 폴더> <흐름.json> [가로 세로]'); process.exit(1); }
const views = JSON.parse(readFileSync(flowFile, 'utf8'));
const c = await open(url, { w: +W, h: +H, out });
for (let i = 0; i < 240; i++) { if (await c.ev('!!window.__moriLook')) break; await sleep(250); }   // 3D 장면이 준비될 때까지
await sleep(1500);
for (const v of views) {
  if (v.js) { const r = await c.ev(v.js); if (typeof r === 'string') console.log(v.name, r); }
  if (v.p) {
    await c.ev("document.querySelectorAll('body *').forEach((e) => { if (e.tagName !== 'CANVAS' && !e.querySelector('canvas')) e.style.visibility = 'hidden'; }); 1");
    await c.ev(`window.__moriTick(${v.tick ?? 0.5}); window.__moriLook(${JSON.stringify(v.p)}, ${JSON.stringify(v.t)}); 1`);
  }
  await sleep(v.wait ?? 400);
  await c.shot(v.name);
}
console.log(c.logs.join('\n') || 'no errors');
c.close();
