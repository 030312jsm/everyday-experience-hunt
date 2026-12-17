// 2026-12-17 가게를 여는 첫 장면. 병과 카운터로 바로 갈 때는 방문 중인 흐름을 이어 간다.
(() => {
  const root = document.documentElement;
  const q = new URLSearchParams(location.search);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const unlock = () => root.classList.add('door-ready');
  if (reduced.matches || !Element.prototype.animate || history.state?.moriLoad ||
      ['k','pick','back','scene','light'].some(key => q.get(key))) return unlock();

  const hold = 1850, glide = 1850, lights = 2110;
  let finish, cover, timer, gate, lightStart;
  const events = new AbortController();
  const options = { capture:true, signal:events.signal };
  window.moriOpening = new Promise(resolve => { finish = resolve; });
  root.classList.add('mori-opening');

  function uncover(soft = false) {
    if (events.signal.aborted) return;
    events.abort();
    clearTimeout(timer);
    // 느린 기기에서 3D 준비가 끝나도 사진에서 켠 등을 다시 끄지 않는다.
    const now = performance.now();
    if (gate && (!lightStart || now < lightStart)) {
      gate.style.removeProperty('--start');
      lightStart = now;
    }
    if (gate && window.moriDoor) moriDoor.lightStart = lightStart;
    // 먼저 문 안쪽까지 밝힌다. 렌더러가 늦어도 손님의 첫 누름은 기억한다.
    if (!gate || reduced.matches) unlock();
    else {
      const remaining = Math.max(0,lightStart+2470-now);
      const timer = setTimeout(unlock,remaining+70);
      gate.addEventListener('animationend',function lit(e) {
        if (e.animationName !== 'gate-open' || e.pseudoElement !== '::after') return;
        gate.removeEventListener('animationend',lit);
        clearTimeout(timer); unlock();
      });
    }
    root.classList.remove('mori-opening','mori-travel');
    if (!cover || !soft) { cover?.remove(); finish(); return; }
    cover.style.pointerEvents = 'none';
    // 실제 머리글로 넘기면서 입장 버튼을 천천히 드러낸다.
    for (const el of document.querySelectorAll('#bar > :not(.mark),.hero-copy,#caption')) {
      el.animate([{opacity:0},{}], {duration:720, easing:'ease-out'});
    }
    const reveal = () => { cover.remove(); finish(); };
    cover.animate([{opacity:1},{opacity:0}], {
      duration:180, easing:'cubic-bezier(.32,0,.18,1)', fill:'forwards'
    }).finished.then(reveal, reveal);
  }
  const skip = () => uncover();
  timer = setTimeout(skip, 6300);
  window.addEventListener('pagehide',skip,options);
  window.addEventListener('keydown',skip,options);
  window.addEventListener('wheel',skip,options);
  reduced.addEventListener?.('change',skip,options);

  async function play() {
    const mark = document.querySelector('#bar .mark');
    if (!mark || events.signal.aborted) return skip();
    gate = document.getElementById('gate');
    const still = document.getElementById('still');
    if (still) {
      gate = document.createElement('div');
      gate.id = 'gate';
      gate.setAttribute('aria-hidden','true');
      still.append(gate);
    }
    cover = document.createElement('div');
    cover.id = 'mori-intro';
    cover.setAttribute('aria-hidden','true');
    cover.innerHTML = '<div class="dusk"></div><div class="dawn"></div><div class="seal">'+
      '<svg viewBox="0 0 34 40" fill="none" stroke="currentColor" stroke-width="1.4">'+
      '<path pathLength="1" d="M2 37V18a15 15 0 0 1 30 0v19"/>'+
      '<path pathLength="1" d="M7 37V18a10 10 0 0 1 20 0v19"/>'+
      '<path pathLength="1" d="M12 37V18a5 5 0 0 1 10 0v19"/>'+
      '<path pathLength="1" d="M17 37V18"/>'+
      '<path pathLength="1" d="M2 37H32"/>'+
      '<circle cx="17" cy="18" r="1.15" fill="#fff3ce" stroke="none"/>'+
      '</svg><span class="word"></span></div>';
    document.body.prepend(cover);
    cover.addEventListener('click',e => { e.stopPropagation(); skip(); },options);
    const seal = cover.querySelector('.seal'), word = seal.querySelector('.word');
    word.textContent = mark.textContent;
    const text = getComputedStyle(mark);
    if (document.fonts) await Promise.race([
      document.fonts.load(text.fontWeight+' '+text.fontSize+' '+text.fontFamily, word.textContent),
      new Promise(resolve => setTimeout(resolve,300))
    ]);
    // 첫 페인트와 그래픽 장치 준비가 끝난 프레임부터 선을 그린다.
    await new Promise(resolve => {
      let last = 0, count = 0;
      const begin = performance.now();
      function painted(now) {
        count = now-last < 44 ? count+1 : 0;
        last = now;
        if (count >= 3 || now-begin > 540 || events.signal.aborted) resolve();
        else requestAnimationFrame(painted);
      }
      requestAnimationFrame(painted);
    });
    if (events.signal.aborted) return;

    // 머리글의 실측값으로 큰 원본을 만들고 축소해, 작은 활자를 키울 때 생기는 흐림을 피한다.
    const bounds = mark.getBoundingClientRect();
    if (!bounds.width) return skip();
    const icon = getComputedStyle(mark,'::before');
    const scale = Math.min(innerWidth*.58, innerHeight*.56, 346) / bounds.width;
    const size = v => (parseFloat(v)*scale)+'px';
    const svg = seal.querySelector('svg');
    svg.style.width = size(icon.width);
    svg.style.height = size(icon.height);
    seal.style.gap = size(text.columnGap);
    word.style.fontSize = size(text.fontSize);
    word.style.letterSpacing = size(text.letterSpacing);
    const dx = bounds.left+bounds.width/2-innerWidth/2;
    const dy = bounds.top+bounds.height/2-innerHeight/2;
    const k = 1/scale;
    const pose = (x,y,s) => 'translate('+x+'px,'+y+'px) scale('+s+')';
    const lift = Math.min(28,innerHeight*.038);
    // 하나의 시간축에서 이동 중 어두운 가게, 간판, 창 순으로 이어진다.
    lightStart = performance.now() + lights;
    gate?.style.setProperty('--start',lights+'ms');
    root.classList.add('mori-travel');
    cover.classList.add('drawing');
    cover.querySelector('.dusk').animate([{opacity:1},{opacity:0}], {
      delay:hold, duration:glide-90, easing:'cubic-bezier(.36,0,.26,1)', fill:'both'
    });
    // 단일 가감속 곡선을 따라 이동해 중간 지점에서 속도가 튀지 않는다.
    const arc = Array.from({length:21},(_,i) => {
      const f = i/20, arch = 4*f*(1-f);
      return {transform:pose(dx*f,dy*f-lift*arch,1-(1-k)*(f+.045*arch))};
    });
    const travel = seal.animate(arc,{
      duration:glide,delay:hold,easing:'cubic-bezier(.46,0,.18,1)',fill:'both'
    });
    const w=innerWidth,h=innerHeight;
    window.addEventListener('resize',() => {
      if (Math.abs(innerWidth-w)>2 || Math.abs(innerHeight-h)>24) skip();
    },options);
    await travel.finished;
    uncover(true);
  }
  const start = () => play().catch(skip);
  if (document.readyState==='loading') document.addEventListener('readystatechange',start,{once:true});
  else start();
})();
