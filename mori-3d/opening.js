// 2026-12-17 가게를 여는 첫 장면. 병과 카운터로 바로 갈 때는 방문 중인 흐름을 이어 간다.
(() => {
  const root = document.documentElement;
  const q = new URLSearchParams(location.search);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  if (reduced.matches || !Element.prototype.animate || history.state?.moriLoad ||
      ['k','pick','back','scene','light'].some(key => q.get(key))) return;

  let finish, cover, timer;
  const events = new AbortController();
  const options = { capture:true, signal:events.signal };
  window.moriOpening = new Promise(resolve => { finish = resolve; });
  root.classList.add('mori-opening');

  function uncover(soft = false) {
    if (events.signal.aborted) return;
    events.abort();
    clearTimeout(timer);
    root.classList.remove('mori-opening');
    if (!cover || !soft) { cover?.remove(); finish(); return; }
    cover.style.pointerEvents = 'none';
    // 간판이 그려지기 시작하면 실제 머리글과 겹쳐서 같은 자리에서 넘긴다.
    const reveal = () => { cover.remove(); finish(); };
    cover.animate([{opacity:1},{opacity:0}], {
      duration:520, easing:'cubic-bezier(.32,0,.18,1)', fill:'forwards'
    }).finished.then(reveal, reveal);
  }
  const skip = () => uncover();
  timer = setTimeout(skip, 4500);
  window.addEventListener('pagehide',skip,options);
  window.addEventListener('keydown',skip,options);
  window.addEventListener('wheel',skip,options);
  reduced.addEventListener?.('change',skip,options);

  async function play() {
    const mark = document.querySelector('#bar .mark');
    if (!mark || events.signal.aborted) return skip();
    cover = document.createElement('div');
    cover.id = 'mori-intro';
    cover.setAttribute('aria-hidden','true');
    cover.innerHTML = '<div class="dawn"></div><div class="seal">'+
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
    cover.classList.add('drawing');
    const travel = seal.animate([
      {transform:pose(0,0,1), easing:'cubic-bezier(.56,0,.88,.52)'},
      {transform:pose(dx*.42,dy*.42-lift,1-(1-k)*.48),offset:.44,easing:'cubic-bezier(.14,.50,.29,1)'},
      {transform:pose(dx,dy,k)}
    ],{duration:850,delay:1280,fill:'both'});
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
