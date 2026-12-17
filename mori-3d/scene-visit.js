// 2026-12-17 가게와 촉감은 같은 카메라와 캔버스를 빌려 쓴다.
// 바뀌지 않는 가게의 재질과 문 단추는 보존하고, 이번 병에서 만든 것만 회수한다.
import * as THREE from 'three';

export function visitScene(X) {
  const {renderer, scene, hooks, cam} = X, canvas = renderer.domElement;
  const $ = selector => document.querySelector(selector);
  const hall = {
    nodes: scene.children.slice(), sky: scene.environment, color: scene.background.clone(),
    sway: X.sway, focus: X.focusY, title: document.title, main: $('main'), bar: $('#bar'),
    attributes: ['tabindex','role','aria-label'].map(name=>[name,canvas.getAttribute(name)])
  };
  hall.main.replaceWith(document.createElement('main'));

  const ctrl = new AbortController(), tasks = new Set(), targets = new Set(), passes = [];
  const watch = (obj, event, fn, options) => obj.addEventListener(event,fn,{...options, signal:ctrl.signal});
  const track = fn => { tasks.add(fn); hooks.push(fn); };
  const remember = target => { targets.add(target); return target; };
  const buffer = (...args) => remember(new THREE.WebGLRenderTarget(...args));
  const pass = () => { const s = new THREE.Scene(); passes.push(s); return s; };
  function release(nodes) {
    const resources=new Set(targets);
    function collect(t) {
      if (t?.isTexture && t!==hall.sky && !t.isRenderTargetTexture) resources.add(t);
    }
    for (const root of nodes) root.traverse(o => {
      if (o.geometry) resources.add(o.geometry);
      if (o.isInstancedMesh) resources.add(o);
      if (o.isLight && o.shadow) resources.add(o.shadow);
      for (const m of [].concat(o.material || [])) {
        if (!m || resources.has(m)) continue;
        resources.add(m);
        Object.values(m).forEach(collect);
        for(const u of Object.values(m.uniforms || {})) collect(u.value);
      }
    });
    for (const r of resources) r.dispose();
    targets.clear();
  }
  let closed=false;
  function unmount(css,done,keepTag) {
    if (closed) return;
    closed=true;
    ctrl.abort();
    for (const f of tasks) { const i=hooks.indexOf(f); if (i>=0) hooks.splice(i,1); }
    tasks.clear();
    const spent=scene.children.slice();
    scene.remove(...spent); scene.add(...hall.nodes);
    scene.background.copy(hall.color); scene.environment=hall.sky;
    cam.bank=cam.roll=cam.drift=0;
    X.landing=null; X.sway=hall.sway; X.focusY=hall.focus;
    X.restoreShop();
    // 한참 늦게 도착한 모델도 이번 방문 안에서 처리한다.
    Promise.resolve(done).catch(()=>{}).then(()=>setTimeout(()=>release([...spent,...passes]),64));
    $('#bar').replaceWith(hall.bar);
    $('main').replaceWith(hall.main);
    $('#drop')?.remove();
    if (!keepTag) $('#nametag')?.remove();
    for (const [name,value] of hall.attributes) {
      if (value==null) canvas.removeAttribute(name);
      else canvas.setAttribute(name,value);
    }
    document.body.className='';
    document.title=hall.title;
    // 스타일시트를 다시 불러오는 한 프레임에 흰 여백이 새지 않도록, 읽어 둔 두 장의 적용 범위만 맞바꾼다.
    $('link[href="style.css"]').media='all';
    css.media='not all';
    const mute=$('#mute'), quiet=!!window.moriBgm?.muted;
    mute.dataset.label=mute.textContent=quiet?'소리 켜기':'소리 끄기';
    mute.setAttribute('aria-pressed',String(quiet));
    delete window.mori;
  }
  return {watch,track,remember,pass,buffer,unmount,get closed(){return closed;}};
}
