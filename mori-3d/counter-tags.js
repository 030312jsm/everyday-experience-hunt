// 2026-12-16 편지를 읽고 돌려놓은 자리에는 같은 글을 적은 종이를 접어 세움.
// 카드의 그림과 손이 닿는 위치를 같은 3D 좌표에서 계산해 기울기나 화면 폭이 바뀌어도 따라감.
import * as THREE from 'three';

const WIDTH = .45, HEIGHT = .18;
const node = (name, cls, value) => {
  const el = document.createElement(name);
  el.className = cls;
  if (value) el.textContent = value;
  return el;
};

// 접힌 윗선부터 바닥까지의 미세한 그늘, 펄프 결, 병의 번호와 글. 종이는 새 파일 없이 이 방문 중에만 만듦.
function paperTexture(item, index, stock) {
  const paper = document.createElement('canvas');
  paper.width = 640; paper.height = 256;
  const g = paper.getContext('2d');
  const tint = g.createLinearGradient(40, 0, 48, 256);
  for (const [p, c] of [[0,'#fff0cf'],[.016,'#ead2a9'],[.18,'#f6e7ce'],[.91,'#efd6ae'],[1,'#c29d6d']]) tint.addColorStop(p, c);
  g.fillStyle = tint; g.fillRect(0, 0, 640, 256);
  let seed = (index + 13) * 2377;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 8500; i++) {
    g.fillStyle = i % 2 ? '#91663715' : '#fffaf431';
    g.fillRect(640 * random(), 256 * random(), random() * 3 + .3, random() * 2 + .4);
  }
  // 2026-12-16 크게 보는 종이도 같은 펄프와 접힌 가장자리. 이름을 인쇄하기 전에 한 장만 떠 둔다.
  if (stock) {
    stock.width=paper.width;stock.height=paper.height;
    const pulp=stock.getContext('2d');
    pulp.drawImage(paper,0,0);
    for(let f=0;f<620;f++) {
      const x=random()*640,y=random()*256;
      pulp.strokeStyle=f%2?'#78471c19':'#fffff17a';
      pulp.lineWidth=.35+random()*.89;
      pulp.beginPath();pulp.moveTo(x,y);
      pulp.quadraticCurveTo(x+3,y+random()*5-2,x+random()*9-4,y+random()*7-4);
      pulp.stroke();
    }
  }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  // 2026-12-16 얇은 놋쇠 고리 두 곳과 잉크가 밴 가장자리를 같은 종이에 인쇄해 작은 화면에서도 결을 보임.
  for (const x of [40,600]) {
    const foil = g.createRadialGradient(x - 3, 49, 1, x, 54, 11);
    foil.addColorStop(0,'#fff2ce'); foil.addColorStop(.46,'#c48c46'); foil.addColorStop(1,'#775128');
    g.fillStyle=foil; g.beginPath(); g.arc(x,54,10,0,Math.PI*2); g.fill();
    g.fillStyle='#492b17'; g.beginPath(); g.arc(x,54,4,0,Math.PI*2); g.fill();
  }
  g.fillStyle = '#633814'; g.font = '500 36px "Hahmlet",serif';
  g.fillText('No. ' + item.no + '    ' + item.short, 320, 53);
  g.fillRect(59, 54, 113, 1.9); g.fillRect(468, 54, 113, 1.9);
  g.fillStyle = '#24130b';
  const name = Array.from(item.name);
  if (name.length <= 11) {
    g.font = '500 61px "Hahmlet",serif';
    g.fillText(item.name, 320, 147, 576);
  } else {
    const spaces = name.map((c, i) => c === ' ' ? i : 0).filter(i => i >= name.length - 11 && i <= 11);
    const cut = spaces.sort((a, b) => Math.abs(a - name.length / 2) - Math.abs(b - name.length / 2))[0] || Math.ceil(name.length / 2);
    g.font = '500 56px "Hahmlet",serif';
    g.fillText(name.slice(0,cut).join('').trim(), 320, 115, 570);
    g.fillText(name.slice(cut).join('').trim(), 320, 181, 570);
  }
  const tex = new THREE.CanvasTexture(paper);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function creaseShadow() {
  const sheet = document.createElement('canvas');
  sheet.width = 240; sheet.height = 84;
  const ctx = sheet.getContext('2d');
  ctx.shadowColor = '#230b01'; ctx.shadowBlur = 14;
  ctx.fillStyle = '#2c1003'; ctx.fillRect(25,24,190,38);
  ctx.shadowBlur = 4; ctx.fillRect(21,59,198,2);
  return new THREE.CanvasTexture(sheet);
}

// 2026-12-16 홈의 놋쇠 안쪽에 켠 불과 상판에 번진 반사광. 같은 맵을 돌려 쓰고 실제 조명 수는 그대로 둠.
function rimTexture() {
  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = 384;
  const ctx = sheet.getContext('2d');
  const glow = ctx.createRadialGradient(192,192,0,192,192,192);
  for (const [stop, a] of [[0,0],[.51,0],[.59,.015],[.65,.08],[.679,.22],[.689,.84],[.704,1],[.712,.28],[.735,.14],[.8,.05],[1,0]]) {
    glow.addColorStop(stop,'rgba(255,255,255,' + a + ')');
  }
  ctx.fillStyle = glow; ctx.fillRect(0,0,384,384);
  const map = new THREE.CanvasTexture(sheet);
  map.anisotropy = 4;
  return map;
}

// 2026-12-17 창에 떠 있는 편지가 한 번만 접히고, 같은 결의 종이로 카운터에 선다.
// 미리 본 종이와 실제 3D 앞면은 같은 그림을 쓴다. 종이가 하나 더 솟아오르지 않게 한다.
// 2026-12-17 카운터 위 등에서 병 뒤로 퍼지는 그림자. 유리 바닥과 받침이 맞닿은 쪽을 가장 진하게 남긴다.
function bottleShadow(){
  const c=document.createElement('canvas'), n=192;
  c.width=c.height=n;
  const ctx=c.getContext('2d'), pixels=ctx.createImageData(n,n);
  for(let y=0,i=0;y<n;y++) for(let x=0;x<n;x++,i+=4){
    const u=(x+.5)/n-.5, v=(y+.5)/n-.5;
    const a=Math.max(0,Math.min(1,(v+.101)/.249));
    const z=v+.101-a*.249;
    const q=Math.sqrt(u*u+1.37*z*z)/(.18-.052*a);
    const fall=1-THREE.MathUtils.smoothstep(q,.688,1.118+.237*a);
    const contact=Math.exp(-42*(u*u+(v+.101)**2));
    pixels.data.set([17,7,3,255*Math.min(.982,.961*fall*(1-a*.092)+.25*contact)],i);
  }
  ctx.putImageData(pixels,0,0);
  const map=new THREE.CanvasTexture(c);
  map.colorSpace=THREE.SRGBColorSpace;
  return map;
}

function seatJar(S,k,group,dock,center,foot,map) {
  const jar=S.counterBottle(k);
  const floor=S.X.TOP+.003;
  const shade=new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false});
  const contact=new THREE.Mesh(foot,shade);
  contact.rotation.order='YXZ';contact.rotation.x=-Math.PI/2;
  const ang=Math.atan2(dock.x+.282,dock.z+1.627);
  contact.rotation.y=ang;
  group.add(contact,jar);
  const side=dock.clone().sub(center).setY(0).normalize();
  const yaw=Math.atan2(-.41-dock.x,3-dock.z)+.36;
  let previous;
  function set(down){
    if(previous===down) return;
    previous=down;
    const tail=1-down, knock=Math.sin(down*Math.PI);
    jar.position.copy(dock).addScaledVector(side,.201*tail);
    jar.position.y+=tail*.185+.035*knock;
    jar.position.z+=tail*.122;
    jar.rotation.set(.15*tail,yaw-.236*tail-.064*knock,-.151*tail*side.x,'YXZ');
    contact.position.set(jar.position.x+.069*Math.sin(ang),floor,jar.position.z+.069*Math.cos(ang));
    contact.scale.set(1+tail*.36,1+tail*.78,1);
    shade.opacity=.994-.81*tail;
  }
  set(1);
  return {shade,set,jar};
}

export function foldSlip(item,index,paper,hand) {
  const grain=node('canvas','counter-grain');
  const texture=paperTexture(item,index,index===0?grain:null);
  const card=texture.image;
  card.className='keepsake';
  card.setAttribute('aria-hidden','true');
  const size=()=>{
    const portrait=innerWidth<innerHeight;
    // 2026-12-17 받침이 있는 손과 반대편으로 편지를 받아 마개가 가려지지 않게 한다.
    const side=index>=2 ? 1 : -1;
    return {x:innerWidth*(.5+side*(portrait ? .114 : .224)),y:innerHeight*(portrait ? .203 : .218),
      w:Math.min(innerWidth*(portrait ? .507 : .218),innerHeight*.469,286)};
  };
  const start=getComputedStyle(paper).transform;
  if(hand) paper.style.transform='';
  const b=paper.getBoundingClientRect(), pos=size();
  const turn=hand?Math.round(464-296*hand.progress):464;
  const w=Math.min(b.width*.79,pos.w*1.23);
  const x=THREE.MathUtils.lerp(b.x+b.width/2,pos.x,.48);
  const y=THREE.MathUtils.lerp(b.y+b.height/2,pos.y,.43);
  const dx=x-b.x-b.width/2,dy=y-b.y-b.height/2;
  const end='translate('+dx+'px,'+dy+'px) perspective(1050px) rotateZ(-4deg) rotateX(-90deg) scale('+w/b.width+')';
  const first=paper.animate([
    {transform:start,opacity:1},
    ...(hand ? [] : [{transform:'translate('+dx*.16+'px,'+(dy*.26-6)+'px) perspective(1050px) rotateZ(-1deg) rotateX(-9deg) scale(.974)',offset:.34}]),
    {transform:end,opacity:1}
  ],{duration:turn,easing:hand?'cubic-bezier(.22,.04,.65,.57)':'cubic-bezier(.5,0,.75,.47)',fill:'forwards'});

  document.body.append(card);
  function hold() {
    const a=size();
    card.style.transform='translate3d('+(a.x-320)+'px,'+(a.y-128)+'px,0) scale('+a.w/640+')';
    return a;
  }
  hold();
  const at=(x,y,w,roll,pitch)=>'translate3d('+(x-320)+'px,'+(y-128)+'px,0) perspective(1050px) '+
      'rotateZ('+roll+'deg) rotateX('+pitch+'deg) scale('+w/640+')';
  const second=card.animate([
    {transform:at(x,y,w,-4,90),opacity:0},
    {transform:at(x,y-1,w,-4,86),opacity:1,offset:.01},
    {transform:at(pos.x-2,pos.y-3,pos.w*1.015,-2.3,3),opacity:1,offset:.77},
    {transform:at(pos.x,pos.y,pos.w,0,0),opacity:1}
  ],{delay:turn-5,duration:626,easing:'cubic-bezier(.15,.64,.21,1)',fill:'backwards'});
  paper.parentNode.querySelector('.acts').getAnimations().forEach(a=>a.cancel());
  paper.parentNode.querySelector('.acts').animate({opacity:[hand ? .12 : 1,0]},{duration:155,fill:'forwards'});
  return {texture,card,grain,hold,speed(){for(const a of [first,second])a.updatePlaybackRate?.(3.25);}};
}

export function counterTags(S, items, current, host, again=false, recall=null, slip=null) {
  const { scene, camera, renderer, hooks, TOP } = S.X;
  const group = new THREE.Group(), shadowMap = creaseShadow();
  group.name = 'Folded paper at the counter';
  group.userData.noFocus = true;
  const marks = node('div','counter-labels'), peek = node('div','counter-peek');
  peek.setAttribute('aria-hidden','true');
  const number = node('span',''), name = node('b','');
  peek.append(number, name);
  const stock = slip?.grain || node('canvas','counter-grain');
  stock.setAttribute('aria-hidden','true');peek.prepend(stock);
  // 받침에서 미끄러진 손이 새 병을 골라 버리지 않도록 닿은 자리에서 처리한다.
  for(const el of [marks,peek]) el.addEventListener('touchstart',e=>e.stopPropagation(),{passive:true});

  // 2026-12-16 첫 누름은 크게 읽기. 고정된 종이를 누른 경우에만 그 자리의 병을 다시 꺼낸다.
  const read=node('button','counter-recall');
  read.type='button'; read.hidden=true; peek.append(read);
  let returnTo=null;

  host.append(marks, peek);
  const sharedBack = new THREE.MeshStandardMaterial({ color: 0x513821, roughness: .95, side: THREE.DoubleSide });
  const shade = new THREE.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false, opacity: .65 });
  const face = new THREE.PlaneGeometry(WIDTH, HEIGHT), foot = new THREE.PlaneGeometry(.55,.21);
  const view = new THREE.Vector3();
  const footJar=new THREE.PlaneGeometry(.46,.602), shadowJar=bottleShadow();
  const ringMap = rimTexture(), ringPlane = new THREE.PlaneGeometry(.86,.86);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cards = items.map((item, i) => {
    const base = new THREE.Group(), center = S.wellCenter(item.k);
    const flame = new THREE.MeshBasicMaterial({ map:ringMap, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending });
    const ring = new THREE.Mesh(ringPlane,flame);
    ring.position.copy(center); ring.position.y = TOP+.012;
    ring.rotation.x = -Math.PI/2;
    group.add(ring);
    const shine = (power) => flame.color.setRGB(2.6,.96,.21).multiplyScalar(power);
    shine(item.k === current ? (again ? .93 : 0) : .59);
    base.position.copy(center);
    base.position.y = TOP + .004;
    base.position.z -= .359;
    base.position.x += [.026,-.091,.14,.042,.05][i];
    base.rotation.y = Math.atan2(-.55 - base.position.x, 2.7 - base.position.z) + [.06,-.045,.052,-.035,.075][i];
    // 2026-12-16 카운터에서 반사된 빛은 종이 결에만 보태고, 검은 잉크에는 더하지 않음.
    const sheet = slip && item.k===current ? slip.texture : paperTexture(item,i,i===0?stock:null);
    const ink = new THREE.MeshLambertMaterial({ map: sheet, color: 0x99795a, emissiveMap: sheet, emissive: 0xffd9ad, emissiveIntensity: .6 });
    const front = new THREE.Mesh(face, ink), back = new THREE.Mesh(face, sharedBack), shadow = new THREE.Mesh(foot, shade);
    const angle = .38;
    front.position.set(0,HEIGHT * Math.cos(angle) * .5,-HEIGHT * Math.sin(angle) * .5);
    front.rotation.x = -angle;
    back.position.set(0,front.position.y,3 * front.position.z); back.rotation.x = angle;
    shadow.rotation.x = -Math.PI / 2; shadow.position.set(.021,0,-.008);
    base.add(back, front);
    shadow.position.applyQuaternion(base.quaternion).add(base.position);
    shadow.quaternion.premultiply(base.quaternion);
    group.add(shadow);
    base.scale.setScalar(item.k === current && !again ? .0001 : 1);
    shadow.scale.copy(base.scale);
    group.add(base);
    const btn = node('button','counter-mark');
    btn.type = 'button'; btn.setAttribute('aria-expanded','false');
    btn.setAttribute('aria-label',item.short + ' 이름표 크게 보기, ' + item.name);
    btn.disabled = true;
    const basin=node('span','counter-pool'), socket=node('span','counter-dock'), sheetSpot=node('span','counter-paper');
    const {dock,radius}=S.wellRim(item.k);
    btn.append(basin,socket,sheetSpot);
    marks.append(btn);
    const bottle=seatJar(S,item.k,group,dock,center,footJar,shadowJar);
    return { item, bottle, base, front, ink, btn, shadow, shine, flame, center, dock, radius, basin, socket, heat:0, x:0, y:0, width:0 };
  });
  scene.add(group);
  // 2026-12-16 새 종이 재질이 처음 켜지는 순간을 기다리지 않게 미리 준비. 따로 등을 더하지 않음.
  for (const c of cards) renderer.initTexture(c.ink.map);
  renderer.initTexture(shadowMap); renderer.initTexture(ringMap);
  const compile = S.prepareCounter();
  let showing = null, pinned = false, enabled = false;
  function inspect(card, hold = false) {
    if (showing) showing.btn.setAttribute('aria-expanded','false');
    showing = card; pinned = hold && !!card;
    const canOpen = pinned && !!recall;
    peek.classList.toggle('pinned',canOpen); read.hidden=!canOpen;
    peek.setAttribute('aria-hidden',String(!canOpen));
    peek.classList.toggle('show',!!card);
    if (!card) return;
    card.btn.setAttribute('aria-expanded','true');
    read.setAttribute('aria-label',card.item.short+' 병 다시 꺼내기');
    number.textContent = 'No. ' + card.item.no + '　' + card.item.short;
    name.textContent = card.item.name;
    placePeek();
  }
  function placePeek() {
    const {x,y} = showing;
    const w = peek.offsetWidth, h = peek.offsetHeight;
    // 2026-12-16 앞쪽 종이를 확대해도 뒤쪽 다른 홈은 비워 둔다. 낮은 가로 화면은 왼쪽, 짧은 세로 화면은 의자 위 여백.
    const edge=12, bar=document.getElementById('bar'), acts=host.querySelector('#say .acts');
    const top=(bar?.getBoundingClientRect().bottom||52)+3;
    const end=(acts?.getBoundingClientRect().top||innerHeight)-edge;
    const above=Math.min(...cards.map(c=>c.btn.t))-h-5;
    const below=Math.max(...cards.map(c=>c.btn.t+Math.max(c.basin.t+c.basin.h,c.socket.t+c.socket.h)))+8;
    const side=Math.min(...cards.map(c=>c.btn.l+Math.min(0,c.basin.l,c.socket.l)))-edge-w;
    let X=Math.max(edge,Math.min(innerWidth-w-edge,x-w*.5));
    let Y=above;
    // 짧은 이름과 두 줄짜리 이름을 번갈아 짚어도 펼쳐지는 방향이 바뀌지 않게 한다.
    const room=Math.max(h,innerHeight<=440 ? 86 : 112);
    if (above+h-room<top) {
      if (below+room<end) Y=below;
      else if (side>=edge) {
        X=Math.min(side,Math.round(innerWidth*.08));
        Y=Math.max(top,(top+end-h)*.5);
      } else Y=Math.max(top,Math.min(innerHeight-h-edge,y-h-16));
    }
    peek.style.setProperty('--hinge',Math.max(0,Math.min(w,Math.round(x-X)))+'px');
    peek.style.transform = 'translate(' + X.toFixed(1) + 'px,' + Y.toFixed(1) + 'px)';
  }
  for (const c of cards) {
    c.btn.onpointerenter = e => { if (e.pointerType === 'mouse' && !pinned) inspect(c); };
    c.btn.onpointerleave = () => { if (!pinned && showing === c) inspect(null); };
    c.btn.onfocus = () => { if (c.btn.matches(':focus-visible')) inspect(c); };
    c.btn.onblur = e => {
      if (showing === c && e.relatedTarget!==read && !pinned) inspect(null);
    };
    c.btn.onclick = e => {
      inspect(showing === c && pinned ? null : c, true);
      if (!e.detail && pinned && !read.hidden) read.focus({preventScroll:true});
    };
    c.btn.onkeydown = e => { if (e.key === 'Escape') { inspect(null); e.preventDefault(); } };
  }
  read.onclick = e => {
    if (!showing || !pinned || !enabled || !recall) return;
    const c = showing;
    returnTo = e.detail ? null : c;
    inspect(null);
    // 새로 꺼낼 때는 종이 위치가 아니라 방금 돌려놓은 유리의 중심에서 출발.
    view.copy(c.dock);view.y+=.114;view.project(camera);
    recall(c.item.k, {x:(1+view.x)*innerWidth*.5, y:(1-view.y)*innerHeight*.5, h:Math.max(30, c.diameter*.398)});
  };
  read.onkeydown = e => {
    if (e.key !== 'Escape' || !showing) return;
    e.preventDefault();e.stopPropagation();
    const btn=showing.btn;
    btn.focus({preventScroll:true});inspect(null);
  };
  function outside(event) {
    if (showing && !marks.contains(event.target) && !peek.contains(event.target)) inspect(null);
  }
  document.addEventListener('focusin',outside);
  document.addEventListener('pointerdown',outside);
  // 2026-12-16 불을 켠 홈과 황동 받침도 같은 이름표의 일부로 다룬다. 종이의 초점은 자리마다 하나.
  const under = new THREE.Vector3();
  function spot(el, x, y, w, h) {
    const l = Math.round(x-w/2), t = Math.round(y-h/2);
    if (el.l!==l) { el.l=l;el.style.left=l+'px'; }
    if (el.t!==t) { el.t=t;el.style.top=t+'px'; }
    if (el.w!==w) { el.w=w;el.style.width=w+'px'; }
    if (el.h!==h) { el.h=h;el.style.height=h+'px'; }
  }
  function follow(c, height) {
    const { basin, socket, center, dock, radius }=c;
    const X=innerWidth*.5, Y=innerHeight*.5;
    spot(c.btn,c.x,c.hitY,c.width,Math.round(height));
    const {l,t}=c.btn;
    // 탁자에 난 원의 앞뒤와 양옆을 렌즈로 투영해 멀어질수록 납작해지는 타원에 맞춘다.
    view.set(center.x,TOP,center.z-radius).project(camera);
    under.set(center.x,TOP,center.z+radius).project(camera);
    const h=Math.round(Math.max(23,(view.y-under.y)*Y+6));
    const y=Y*(1-(view.y+under.y)*.5);
    view.set(center.x,TOP,center.z).project(camera);
    spot(basin,X*(1+view.x)-l,y-t,Math.max(36,Math.round(c.diameter*1.065)),h);
    under.copy(dock).project(camera);
    const pad=Math.round(Math.min(54,Math.max(27,c.diameter*.42)));
    // 2026-12-17 마개부터 받침까지 같은 손길로 읽는다.
    view.copy(dock);view.y+=.211;view.project(camera);
    const top=Y*(1-view.y),low=Y*(1-under.y);
    spot(socket,X*(1+(under.x+view.x)*.5)-l,(top+low)*.5-t,pad,Math.round(low-top+pad*.72));
  }
  function glint(c,dt) {
    const target=showing===c ? 1 : 0;
    if (c.heat===target) return;
    c.heat=calm || Math.abs(target-c.heat)<.005 ? target :
      c.heat+(target-c.heat)*(1-Math.exp(-Math.min(dt,.12)*(target?16:9)));
    c.shine((c.item.k===current?1.07:.59) + .95*c.heat);
    c.ink.emissiveIntensity=.6+.31*c.heat;
  }
  function project(dt=0) {
    if (!enabled || host.dataset.at !== 'back' || document.body.classList.contains('journey')) return;
    camera.updateMatrixWorld();
    let moved = false;
    const height = Math.min(72, Math.max(42,innerHeight*.067));
    for (const c of cards) {
      c.front.getWorldPosition(view).project(camera);
      const x = Math.round((1 + view.x) * innerWidth * .5), y = Math.round((1 - view.y) * innerHeight * .5);
      glint(c,dt);
      const diameter = S.wellAt(c.item.k)[2];
      if (Math.round(c.diameter)!==Math.round(diameter)) moved=true;
      c.diameter=diameter;
      const width = Math.max(42, Math.round(diameter * .66));
      if (x !== c.x || y !== c.y || width !== c.width || height !== c.height) {
        c.x = x; c.y = y; c.width = width; c.height = height; moved = true;
      }
    }
    if (!moved) return;
    // 2026-12-16 작은 화면에서 오른쪽 두 자리가 가까운 경우, 터치 영역을 줄이지 않고 경계만 떨어뜨림.
    // 종이 자체와 크게 읽기 창은 여전히 원래의 3D 위치를 따름.
    for (const c of cards) c.hitY=c.y;
    for (let i=0;i<cards.length;i++) for (let j=i+1;j<cards.length;j++) {
      const a=cards[i], b=cards[j];
      if (Math.abs(a.x-b.x) >= (a.width+b.width)/2+1) continue;
      const overlap=height+2-Math.abs(a.hitY-b.hitY);
      if (overlap <= 0) continue;
      const delta=Math.ceil(overlap/2)*(a.hitY>b.hitY ? 1 : -1);
      a.hitY+=delta; b.hitY-=delta;
    }
    for (const c of cards) {
      follow(c,height);
    }
    if (showing) placePeek();
  }
  hooks.push(project);
  const arriving = cards.find(c => c.item.k === current);
  // 2026-12-16 방금 쓴 표를 먼저 정면으로 읽고, 종이가 접힌 그대로 해당 홈 곁에 놓이는 과정을 보여 줌.
  // 카메라 화각으로 거리를 구하므로 가로와 세로에서 종이의 실제 크기와 글자 비례가 달라지지 않음.
  const base = arriving.base, rest = base.position.clone(), turned = base.quaternion.clone();
  const near = new THREE.Vector3(), offset = new THREE.Vector3(), facing = new THREE.Quaternion();
  const unbend = arriving.front.quaternion.clone().invert();
  const smooth = THREE.MathUtils.smoothstep;
  function grow(progress) {
    const fire = smooth(progress,.015,.45);
    const burst = calm ? 0 : Math.sin(Math.PI * progress);
    arriving.shine((again ? 1 : fire) * (1.07 + burst * 1.25));
    if (again) return;
    if (calm) {
      base.scale.setScalar(Math.max(.0001,fire)); arriving.shadow.scale.copy(base.scale);
      return;
    }
    const read = smooth(progress,.005,.13) * (1 - smooth(progress,.56,.999));
    const port = innerWidth < innerHeight;
    const targetWidth = Math.min(innerWidth * (port ? .61 : .315), innerHeight * .7, 296);
    const depth = WIDTH * camera.projectionMatrix.elements[0] * innerWidth / (2 * targetWidth);
    const px = port ? 0 : .33, py = port ? .35 : .06;
    near.set(px * depth / camera.projectionMatrix.elements[0],py * depth / camera.projectionMatrix.elements[5],-depth);
    near.applyQuaternion(camera.quaternion).add(camera.position);
    facing.copy(camera.quaternion).multiply(unbend);
    near.sub(offset.copy(arriving.front.position).applyQuaternion(facing));
    base.position.copy(rest).lerp(near,read);
    base.position.y += .08 * Math.sin(Math.PI * read);
    base.quaternion.copy(turned).slerp(facing,read);
    base.scale.setScalar(Math.max(.0001,smooth(progress,.001,.075)));
    arriving.shadow.scale.setScalar(Math.max(.0001,smooth(progress,.74,1)));
  }
  // 2026-12-17 같은 접은 종이 한 장을 눈앞에서 홈 뒤편까지 내려놓는다.
  // 카메라가 아직 테이블에 너무 가까울 때는 작은 종이를 앞에 고정하고, 뒷장과 접지 그림자는 낮아지며 보인다.
  function carry(t,slip) {
    const show=smooth(t,.458,.491), drop=smooth(t,.472,.887);
    // 2026-12-17 세로 구도에서 먼저 받침이 화면 안에 들어온 다음 놓는다.
    const turn=1-smooth(camera.aspect,.426,.795);
    arriving.bottle.set(again?1:smooth(t,.154+turn*.066,.478+turn*.066));
    arriving.shine((again?1:smooth(t,.07,.51))*(.253+.695*smooth(t,.597,.963)));
    const {card,hold}=slip;
    if (show===0) { base.scale.setScalar(.0001);arriving.shadow.scale.setScalar(.0001);hold();return; }
    if (drop===1) {
      base.position.copy(rest);base.quaternion.copy(turned);
      base.scale.setScalar(1);arriving.shadow.scale.setScalar(1);card.style.opacity=0;
      arriving.ink.emissiveIntensity=.6;
      return;
    }
    const {x,y,w}=hold();
    card.style.opacity=1-show;
    const wanted=WIDTH*camera.projectionMatrix.elements[0]*innerWidth/(2*w);
    const span=rest.distanceTo(camera.position);
    const depth=Math.min(wanted,span*.398);
    const scale=depth/wanted;
    near.set((x*2/innerWidth-1)*depth/camera.projectionMatrix.elements[0],
      (1-y*2/innerHeight)*depth/camera.projectionMatrix.elements[5],-depth);
    near.applyQuaternion(camera.quaternion).add(camera.position);
    facing.copy(camera.quaternion).multiply(unbend);
    near.sub(offset.copy(arriving.front.position).multiplyScalar(scale).applyQuaternion(facing));
    // 종이를 따라가며 읽을 수 있도록 앞면이 마지막에만 카운터 쪽으로 기운다.
    base.position.lerpVectors(near,rest,drop);
    base.position.y+=.094*Math.sin(Math.PI*drop);
    base.quaternion.copy(facing).slerp(turned,smooth(drop,.06,1));
    base.rotateZ(-.059*Math.sin(drop*Math.PI*1.69)*(1-smooth(drop,.77,1)));
    base.scale.setScalar(THREE.MathUtils.lerp(scale,1,drop));
    arriving.shadow.scale.setScalar(Math.max(.0001,smooth(drop,.7,1)));
    arriving.ink.emissiveIntensity=.6+.155*(1-drop);
  }
  return {
    compile, grow, carry,
    ready() {
      enabled = true;
      for (const c of cards) c.btn.disabled = false;
      project();
    },
    dismiss() { inspect(null); },
    restore() {
      if (!returnTo || !enabled || host.dataset.at !== 'back') return false;
      const card=returnTo; returnTo=null;
      card.btn.focus({preventScroll:true});
      return document.activeElement===card.btn;
    },
    destroy() {
      enabled = false;
      document.removeEventListener('pointerdown',outside);
      document.removeEventListener('focusin',outside);
      const i = hooks.indexOf(project); if (i >= 0) hooks.splice(i,1);
      marks.remove(); peek.remove(); group.removeFromParent();
      for (const c of cards) { c.ink.map.dispose(); c.ink.dispose(); c.flame.dispose(); }
      ringPlane.dispose(); footJar.dispose(); shadowJar.dispose(); for (const c of cards) c.bottle.shade.dispose(); ringMap.dispose(); sharedBack.dispose(); face.dispose(); foot.dispose(); shadowMap.dispose(); shade.dispose();
    }
  };
}
