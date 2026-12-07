// 헤드리스 Chrome(창 없음)을 띄워 DevTools 프로토콜로 조종하는 공통 부분. shots.mjs, touch.mjs가 씀.
// Chrome 위치는 환경 변수 CHROME이 있으면 그것, 없으면 Windows·맥·리눅스의 기본 설치 자리에서 찾음.
import { spawn } from 'node:child_process';
import { existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir, platform } from 'node:os';
import { join } from 'node:path';

const CANDIDATES = {
  win32: ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'],
  darwin: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'],
  linux: ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'],
};
export function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const hit = (CANDIDATES[platform()] || []).find((p) => existsSync(p));
  if (!hit) throw new Error('Chrome을 찾지 못함: 환경 변수 CHROME에 실행 파일 경로를 넣어 주세요');
  return hit;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// url을 열고 { send, ev, shot, logs, close }를 돌려줌. touch: true면 터치 화면으로 흉내 냄
// flags: Chrome에 더 넘길 실행 옵션(예: 프레임 제한을 풀어 그리는 비용을 잴 때 ['--disable-gpu-vsync', '--disable-frame-rate-limit'])
export async function open(url, { w = 1600, h = 900, touch = false, out = '.', flags = [] } = {}) {
  mkdirSync(out, { recursive: true });
  const port = 9333 + Math.floor(Math.random() * 500);
  const gpu = platform() === 'win32' ? ['--use-angle=d3d11'] : [];   // Windows는 D3D11로 GPU를 씀(없으면 WebGL이 느린 소프트웨어로 돎)
  const chrome = spawn(findChrome(), ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${join(tmpdir(), `mori-cdp-${port}`)}`,
    '--enable-gpu', ...gpu, '--ignore-gpu-blocklist', `--window-size=${w},${h}`, '--autoplay-policy=no-user-gesture-required', ...flags, 'about:blank'], { stdio: 'ignore' });
  let list;
  for (let i = 0; i < 200 && !list?.length; i++) { try { list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); } catch { /* 아직 안 뜸 */ } if (!list?.length) await sleep(250); }
  if (!list?.length) { chrome.kill(); throw new Error('Chrome 디버그 포트에 연결하지 못함'); }
  const ws = new WebSocket(list.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  let id = 0; const pend = new Map(); const logs = [];
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') logs.push('EXC ' + JSON.stringify(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 300));
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') logs.push('ERR ' + m.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 300));
  });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value;
  const shot = async (name) => { const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 88 }); writeFileSync(join(out, `${name}.jpg`), Buffer.from(r.result.data, 'base64')); };
  await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable'); await send('Network.setCacheDisabled', { cacheDisabled: true });
  if (touch) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Page.navigate', { url });
  return { send, ev, shot, logs, close: () => { ws.close(); chrome.kill(); } };
}
