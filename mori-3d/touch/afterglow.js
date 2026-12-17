// 2026-12-16 손을 댄 자리에 잠시 빛이 남다가 편지가 열리기 직전 이름표의 구멍으로 이어지게 함.
// 손길은 이 화면에만 둠. 이름표의 글 외에 좌표나 손동작을 저장하거나 보내지 않음.
const ns = 'http://www.w3.org/2000/svg';
const svg = (name, attrs) => {
  const el = document.createElementNS(ns, name);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  return el;
};

export function createAfterglow(id, tag) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const layer = document.createElement('div');
  layer.className = 'hand-light';
  layer.dataset.kind = id;
  layer.setAttribute('aria-hidden', 'true');
  tag.before(layer);
  const marks = [];
  let held = null, origin = null, last = null, used = false, distance = 0, seconds = 0;
  let stroke = 0, previous = null, lastAt = 0, lastX = 0, lastY = 0;
  const point = (x, y) => ({ x: x / innerWidth, y: y / innerHeight });

  // 자국은 일곱 개까지만 돌려 씀. 가만히 누르면 한 곳에만 빛이 고이고, 손을 떼면 천천히 사그라듦.
  function paint(x, y, begin) {
    if (motion.matches) return;
    const t = performance.now(), delta = Math.hypot(x - lastX, y - lastY);
    if (held && !begin && (delta < 14 || t - lastAt < 74)) {
      if (delta < 14) held.style.transform = 'translate(' + x + 'px,' + y + 'px)';
      return;
    }
    releaseLight();
    if (marks.length < 7) {
      const el = document.createElement('i');
      layer.append(el);
      marks.push(el);
    }
    held = marks[stroke++ % marks.length];
    held.style.transform = 'translate(' + x + 'px,' + y + 'px)';
    held.classList.add('lit');
    lastX = x; lastY = y; lastAt = t;
  }
  function releaseLight() {
    held?.classList.remove('lit');
    held = null;
  }
  function sample(x, y, automatic, dt, begin = false) {
    if (!Number.isFinite(x + y) || x < 0 || y < 0 || x > innerWidth || y > innerHeight) return;
    if (!automatic) {
      if (!begin && previous) distance += Math.min(64, Math.hypot(x - previous.x, y - previous.y));
      previous = { x, y };
      seconds += dt;
      used = true;
      origin = point(x, y);
    }
    last = point(x, y);
    paint(x, y, begin);
  }
  function release() {
    previous = null;
    releaseLight();
  }
  function personal() {
    if (!used) return false;
    if (id === 'pool') return true;
    if (id === 'wave' || id === 'blanket') return distance >= 26;
    return seconds >= (id === 'cloud' ? .6 : .25);
  }
  function clear() {
    release();
    layer.replaceChildren();
    marks.length = 0; stroke = 0;
    tag.classList.remove('kindled');
  }

  // 한 줄기 반사광이 종이의 황동 고리에 닿음. 배경을 새로 그리거나 파도에 입자를 더하지 않음.
  async function gather() {
    release();
    const p = origin || last;
    if (!motion.matches && p && tag.isConnected) {
      const b = tag.getBoundingClientRect(), w = innerWidth, h = innerHeight;
      const x = p.x * w, y = p.y * h, tx = b.left + b.width * .5, ty = b.top + b.height * .105;
      const span = Math.hypot(tx - x, ty - y);
      if (span > 45) {
        const map = svg('svg', { viewBox: '0 0 ' + w + ' ' + h, preserveAspectRatio: 'none', fill: 'none' });
        // 끝점이 바뀌는 회전 중에는 긴 선을 남기지 않음.
        const bend = Math.min(span * .24, h * .19, w * .13);
        const c1x = Math.min(w - 8, x + bend * .58), c1y = y + (ty - y) * .57;
        const c2x = tx + (x - tx) * .26, c2y = ty + (y - ty) * .58;
        const d = 'M' + x + ' ' + y + ' C' + c1x + ' ' + c1y + ' ' + c2x + ' ' + c2y + ' ' + tx + ' ' + ty;
        // 2026-12-16 길이가 다른 선들의 머리를 맞춰 꼬리는 가늘고 천천히 흐려지는 반사광으로 만듦.
        const glow = svg('g', { 'stroke-linecap': 'round' });
        const silk = id === 'wave' || id === 'pool' ? '#fff3d6' : '#ffe0a6';
        const layers = [[23, .045, '#ed9135', 96],[11, .11, '#ffb746', 138],[4, .19, '#ffbe61', 210],
          [.8, .23, silk, 457],[1.1, .24, silk, 338],[1.35, .43, silk, 192],[2, .73, '#fff2cc', 59],[3, .98, '#fffbe8', 8]];
        const paths = layers.map(([width, opacity, color, size]) => {
          const line = svg('path', { d, pathLength: 1000, stroke: color, 'stroke-width': width, 'stroke-opacity': opacity,
            'stroke-dasharray': size + ' 1600', 'stroke-dashoffset': size });
          glow.append(line);
          return line;
        });
        map.append(glow);
        layer.append(map);
        const fade = () => map.remove();
        addEventListener('resize', fade, { once: true });
        const timing = { duration: 1780, easing: 'cubic-bezier(.32,0,.56,1)', fill: 'both' };
        const flights = paths.map((line, i) => {
          const len = layers[i][3];
          return line.animate([
            { strokeDashoffset: String(len), opacity: 0 },
            { strokeDashoffset: String(len - 185), opacity: .86, offset: .23 },
            { strokeDashoffset: String(len - 1000), opacity: 1, offset: .91 },
            { strokeDashoffset: String(len - 1000), opacity: 0 }
          ], timing);
        });
        await flights[0].finished.catch(() => {});
        map.remove();
        removeEventListener('resize', fade);
      }
    }
    tag.classList.add('kindled');
  }
  return { sample, release, gather, personal, clear };
}
