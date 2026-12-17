// 12월 15일 인수본. 12월 3일과 7일에 직접 고른 소리와 재생값을 유지한다.
// 가게에서 넘겨받은 출력에 연결하고, 풍경이 닫히면 이 풍경의 노드만 정리한다.
export function createFoley(AC, master, kind) {
  const WAVE = kind === 'wave', MOSS = kind === 'moss', POOL = kind === 'pool', BLANKET = kind === 'blanket';
  const KIND = { wave: 1, blanket: 2, cloud: 3, moss: 4, pool: 5 }[kind];
  const RUBMIX = WAVE ? ['sandscratch', 'rub_sand_1', 'rub_sand_2'] : MOSS ? ['rub_moss', 'rub_moss_2'] : BLANKET ? ['rub_blanket_1', 'rub_blanket_2', 'rub_blanket_3', 'rub_blanket_4', 'rub_blanket_5'] : POOL ? ['rub_pool_1', 'rub_pool_2', 'rub_pool_3', 'rub_pool_4', 'rub_pool_5'] : ['rub_cloud_1', 'rub_cloud_2'];   // 여러 녹음을 잘게 섞어 쓰는 쓸기(반복이 안 느껴지게)
  const PRESS = WAVE ? ['sandscratch', 'press_sand_1', 'press_sand_2', 'press_sand_3', 'press_sand_4'] : MOSS ? ['press_moss', 'press_moss_2', 'press_moss_3', 'press_moss_4'] : POOL ? ['press_pool_1', 'press_pool_2'] : BLANKET ? ['press_blanket_1', 'press_blanket_2', 'press_blanket_3'] : ['squeeze_cloud'];   // 누를 때마다 하나를 고름
  const PGAIN = { press_pool_1: 2 };                     // 아주 짧게 톡 하는 물방울이라 같은 크기로 맞추면 작게 들려서 더 키움
  const WAVES = WAVE ? ['wave_1', 'wave_2', 'wave_3', 'wave_4'] : [];   // 파도가 밀려와 자국을 지울 때 한 번(5초)
  const SND = [...new Set(['drip', 'swell', ...RUBMIX, ...PRESS, ...WAVES])];   // 이 촉감에 쓰는 것만 받음
  const buf = Object.create(null), playing = new Set();
  let closed = false;
  const tPan = AC.createStereoPanner(); tPan.connect(master);
  const tGain = AC.createGain(); tGain.gain.value = 0; tGain.connect(tPan);
  const tLP = AC.createBiquadFilter(); tLP.type = 'lowpass'; tLP.frequency.value = 3000; tLP.connect(tGain);
  SND.forEach(async (name) => {
    try {
      const res = await fetch('touch/sound/' + name + '.mp3');
      if (!res.ok || closed) return;
      const sound = await AC.decodeAudioData(await res.arrayBuffer());
      if (!closed) buf[name] = sound;
    } catch { /* 남은 녹음으로 계속 재생한다. */ }
  });
  function track(s, g, pan) {
    playing.add(s);
    s.onended = () => {
      playing.delete(s);
      s.disconnect(); g.disconnect();
      if (pan && pan !== master) pan.disconnect();
    };
  }
  const out = (pan) => { if (pan === undefined) return master; const p = AC.createStereoPanner(); p.pan.value = pan; p.connect(master); return p; };
  // 한 번 재생: gain 크기, pan 좌우, rate 빠르기(음높이), at 시작 지점(초), dur 길이(초), fade [몇 초 뒤, 몇 초에 걸쳐] 사라짐
  function sfx(n, o = {}) {
    if (closed || !buf[n]) return false;
    const s = AC.createBufferSource(), g = AC.createGain(), t = AC.currentTime, v = o.gain ?? 1;
    s.buffer = buf[n]; s.playbackRate.value = o.rate || 1; g.gain.value = v;
    if (o.fade) { g.gain.setValueAtTime(v, t + o.fade[0]); g.gain.linearRampToValueAtTime(0.0001, t + o.fade[0] + o.fade[1]); }
    const pan = out(o.pan); track(s, g, pan);
    s.connect(g); g.connect(pan); s.start(t, o.at || 0, o.dur);
    return true;
  }
  // 섞어 쓰는 쓸기: 고른 녹음 여럿에서 0.5~1.3초 조각을 무작위 자리·조금 다른 빠르기로 꺼내, 앞뒤를 부드럽게 겹쳐 이어 붙임(같은 구간이 되풀이되는 느낌이 없게)
  let grainAt = 0;
  function grains(rub) {
    const t = AC.currentTime, have = RUBMIX.filter((n) => buf[n]);
    if (!have.length || rub < 0.02) { grainAt = Math.max(grainAt, t); return; }
    while (grainAt < t + 0.12) {
      const b = buf[have[Math.random() * have.length | 0]], len = Math.min(b.duration * 0.9, 0.5 + Math.random() * 0.8), at = Math.random() * Math.max(0.01, b.duration - len);
      const s = AC.createBufferSource(), g = AC.createGain(), t0 = Math.max(grainAt, t), fi = len * 0.35;
      s.buffer = b; s.playbackRate.value = 0.94 + Math.random() * 0.12;
      g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.9 + Math.random() * 0.2, t0 + fi); g.gain.setValueAtTime(1, t0 + len - fi); g.gain.linearRampToValueAtTime(0, t0 + len);
      track(s, g); s.connect(g); g.connect(tLP); s.start(t0, at, len + 0.05);
      grainAt = t0 + len * (0.55 + Math.random() * 0.1);
    }
  }
  function press(x) {
    const pn = PRESS[Math.random() * PRESS.length | 0], sc = pn === 'sandscratch';
    sfx(pn, { gain: (WAVE ? 0.4 : POOL ? 0.5 : MOSS ? 0.42 : 0.45) * (PGAIN[pn] || 1), at: sc ? Math.random() * 10 : 0, dur: sc ? 0.3 : undefined, rate: POOL ? 0.7 + Math.random() * 0.65 : KIND === 3 ? 0.92 + Math.random() * 0.16 : undefined, pan: x });   // 물방울은 누를 때마다 음높이가 달라짐
  }
  function release(live, x, power) {
    if (MOSS && live && power > 0.3) sfx('drip', { gain: 0.35, rate: 0.85 + Math.random() * 0.4, pan: x });
  }
  function step(pressed, speed, x, on) {
    if (closed) return;
    const t = AC.currentTime;
    const rub = on ? Math.min(0.9, speed / 2.2) + (pressed ? 0.12 : 0) : 0;            // 빨리 쓸수록 크게
    if (RUBMIX.length) grains(rub);
    tGain.gain.setTargetAtTime(rub * (WAVE ? 1 : MOSS ? 0.7 : BLANKET ? 0.55 : POOL ? 0.6 : 0.5), t, 0.08);   // 2026-12-07 구름도 쓸 때 천 스치는 소리(바람·잡음 아님)
    if (on) tPan.pan.setTargetAtTime(x, t, 0.06);
    tLP.frequency.setTargetAtTime(MOSS ? 2200 + speed * 1500 : WAVE ? 5000 : BLANKET || KIND === 3 ? 1800 + speed * 1800 : 2500 + speed * 2500, t, 0.1);   // 빨리 쓸수록 밝게
  }
  function wave(bell, late = 0) {
    if (!WAVE || closed || AC.state !== 'running') return false;
    const n = WAVES[Math.random() * WAVES.length | 0];
    // 이미 지나간 물마루를 늦게 처음부터 재생하지 않는다.
    return sfx(n, late > .08 ? { ...bell, at: late * (bell.rate || 1) } : bell);
  }
  function hush() {
    const t = AC.currentTime;
    for (const s of playing) { try { s.stop(t); } catch {} }
    playing.clear();
    tGain.gain.cancelScheduledValues(t);
    tGain.gain.setValueAtTime(0, t);
    grainAt = t;
  }
  function dispose() {
    if (closed) return;
    closed = true; hush();
    tLP.disconnect(); tGain.disconnect(); tPan.disconnect();
    for (const n of SND) delete buf[n];
  }
  return {press,release,step,hush,sfx,wave,dispose};
}
