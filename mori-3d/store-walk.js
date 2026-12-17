// 2026-12-16 발을 떼고 멈출 때만 느려진다. 점이 촘촘한 문턱·모서리에서 속도가 튀지 않게 길이로 걷는다.
import { CatmullRomCurve3, Vector3, MathUtils } from 'three';
const V = (x,y,z) => new Vector3(x,y,z);
const {smoothstep:ease, lerp, clamp} = MathUtils;
// 2026-12-17 첫 그리기 때문에 한 프레임이 늦으면 그 시간만큼 복도나 병이 점프하지 않는다.
// 느린 기기에서도 한 동작이 길어지는 시간에는 상한을 둔다. 손으로 잡은 동안에는 이 시계를 쓰지 않는다.
export function moveTime(m) {
  const now=performance.now(), gap=now-(m.lastTick ?? m.started);
  m.lastTick=now;
  const saved=m.late || 0;
  const spare=Math.min(345,m.dur*171)-saved;
  const rest=Math.max(0,Math.min(gap-48,spare));
  m.late=saved+rest;
  m.started+=rest;
  return Math.max(0,(now-m.started)*.001);
}

function pace(t,start=.17,end=.23) {
  const distance = 1-(start+end)*.5;
  const toe = u => u*u*u*(1-u*.5);
  if (t<start) return toe(t/start)*start/distance;
  if (t>1-end) return 1-toe((1-t)/end)*end/distance;
  return (t-start*.5)/distance;
}
function steps(cam,points,leg=1) {
  const route = new CatmullRomCurve3(points);
  const length = route.getLength();
  const bearing=V(), side=V();
  const follow = (t,weight,beat) => {
    route.getPointAt(t,cam.p);
    // 발이 바닥에 닿을 때 작게 내려앉고 좌우 흔들림은 한 박자 늦는다. 멈추면 발의 움직임도 함께 멈춘다.
    const walk = weight * ease(t,0,.107) * (1-ease(t,.79,1));
    // 2026-12-17 바깥 거리를 짧은 시간에 지나도 한 걸음마다 시선이 과하게 튀지 않도록 보폭을 늘려 걷는다.
    const phase = Math.PI * (beat + .052*Math.sin(t*7.3));
    route.getTangentAt(t,bearing);
    side.set(-bearing.z,0,bearing.x).normalize();
    cam.p.addScaledVector(side,leg*.018*walk*Math.sin(phase-.57));
    cam.p.y += walk*(.0077*Math.sin(2*phase-.88)+leg*.0024*Math.cos(phase));
    cam.bank = .0022*leg*walk*Math.sin(phase-.89);
  };
  follow.meters=length;
  follow.upTo=z=>{
    let lo=0,hi=1;
    for (let j=0;j<14;j++) {
      const m=(lo+hi)*.5;
      if (route.getPointAt(m,bearing).z>z) lo=m; else hi=m;
    }
    return length*(lo+hi)*.5;
  };
  return follow;
}

// 2026-12-17 두 돌계단이 시작되는 위치를 기준으로 감속한다. 족적의 길이는 화면 비율과 문을 민 거리에 따라 달라진다.
function atDoor(path,held) {
  const first=path.upTo(5.18), brisk=3.57, short=1.37;
  const start=.562-.176*held, slow=.923, stop=.59;
  const street=(first-start*brisk*.5-slow*(brisk+short)*.5)/brisk;
  const inside=(path.meters-first)/short-stop*.5;
  const time=start+street+slow+inside+stop;
  const integral=x=>x*x*x*(1-.5*x);
  function progress(t) {
    const s=t*time;
    if (s<start) return start*brisk*integral(s/start);
    if (s<=start+street) return (s-start*.5)*brisk;
    const approach=s-start-street;
    if (approach<slow) return (s-start*.5)*brisk-(brisk-short)*slow*integral(approach/slow);
    if (s<=time-stop) return first+(approach-slow)*short;
    return path.meters-stop*short*integral((time-s)/stop);
  }
  const rhythm=t=>1.58*t*time+.209*progress(t);
  return {time,rhythm,at:t=>clamp(progress(t)/path.meters,0,1)};
}

// 2026-12-16 유리문을 민 자리에서 출발해 손잡이 → 문 너머의 등 → 카운터로 시선이 먼저 넘어간다.
export function enterShop({cam,camera,hall,door,open,run}) {
  const held = clamp(door.rotation.y/1.35,0,.79);
  const old = cam.t.clone();
  const aim = V(-1.018,1.56,4.12), inside=V(-.945,1.63,-.96);
  const ratio=camera.aspect, end=hall();
  const path=steps(cam,[cam.p.clone(),V(.53,1.565,10.52),V(-.536,1.528,7.74),
    V(-.995,1.523,5.61),V(-1.024,1.724,4.46),V(-.91,1.683,3.91),
    end.p.clone().lerp(V(-.70,1.68,3.7),.74),end.p],-1);
  const up = V(-.82,1.68,-3.25);
  const walk=atDoor(path,held);
  return run(walk.time,t=>{
    const f=walk.at(t);
    path(f,.82,walk.rhythm(t));
    const z=cam.p.z;
    cam.p.y+=.014*Math.exp(-((z-5.142)**2)/.019)-.018*Math.exp(-((z-4.917)**2)/.018);
    const target = camera.aspect===ratio ? end : hall();
    if (target!==end) cam.p.addScaledVector(target.p.clone().sub(end.p),ease(f,.89,1));
    // 힌지에서 87cm 떨어진 손잡이. 몸은 열린 문의 자유단을 지난 뒤에야 꺾인다.
    const swing = 1-ease(z,4.494,6.377+.324*held);
    open(held+(1-held)*swing);
    aim.x=-1.52+.87*Math.cos(door.rotation.y)+.092*Math.sin(door.rotation.y);
    aim.z=4.22-.87*Math.sin(door.rotation.y)+.092*Math.cos(door.rotation.y);
    cam.t.lerpVectors(old,aim,ease(f,0,.59)*.86)
      .lerp(inside,ease(f,.425,.803)).lerp(up,ease(f,.65,.89)).lerp(target.t,ease(f,.776,1));
    cam.bank+=.0058*ease(f,.55,.83)*(1-ease(f,.84,1));
  });
}

// 2026-12-16 홀에서 고른 칸까지 한 카메라로 간다. 병은 턱을 벗어나기 전까지 항상 선반의 자식과 같은 위치에 있다.
export function atShelf({camera,cam,jars,point,shadow,cut}) {
  const pick=V(), a=V(), b=V(), start=V(), look=V(), next=V(), gaze=V();
  const eye = V(), target=V(), shoulder=V(), follow=V();
  let k=0, browser=false, first=true, motion=null, paint=null, live=true;
  let x=0, hint=0, reach=0, closing=false;
  const glassMid=.117, seam=jars[1].home.z;
  const tilt=jars.map(j=>j?.label?.rotation.z || 0);
  const lens={still:0,near:0,blur:0};
  const portrait=()=>matchMedia('(max-width:900px) and (orientation:portrait)').matches;
  let stillPath=false;
  // 손님과 유리 사이 간격은 86cm. 고르기 전에는 옆 칸이 보이게 반 걸음 뒤에 선다.
  function pose(offset,amount,out,at) {
    const j=jars[k].home;
    const h=j.y+glassMid, f=camera.aspect<.8 ? Math.tan(29*Math.PI/180) : Math.tan(20*Math.PI/180)*1.071;
    // 2026-12-17 마음을 고르는 질문은 홀에 남는다. 선반에서는 고른 칸을 손 뻗을 거리 정면에 놓는다.
    const tall=camera.aspect<.8;
    const d=lerp(.863,tall ? .918:1.044,amount);
    // 2026-12-17 선반에서는 병목 아래를 올려다보지 않고, 손이 닿는 유리 어깨를 내려다본다.
    const y=lerp(1.784,1.792,amount);
    out.set(offset,y,seam+d);
    at.set(offset,h-.021*2*f*d*amount,seam);
  }
  // 한 번에 하나의 움직임만 맡긴다. 칸을 연달아 바꾸면 방금 본 지점에서 다시 출발한다.
  function cancel() {
    const old=motion; motion=null;
    old?.finish(false);
  }
  function run(seconds,move,type) {
    cancel();
    if(stillPath)seconds=.064;
    return new Promise(finish=>{
      motion={move,dur:seconds,finish,type,started:performance.now()};
    });
  }
  function select(id) {
    if (!live || (id===k && !first)) return;
    if (k && reach) {
      const prev = jars[k];
      prev.g.position.copy(prev.home);prev.g.rotation.set(0,0,0);
      if (prev.label) prev.label.rotation.z=tilt[k];
      reach=hint=0;
    }
    k=id;point(k);
    x=jars[k].home.x;
    pick.copy(jars[k].home);pick.y+=glassMid;
  }
  // 2026-12-17 시선이 유리를 떠나 옆 칸을 볼 때에는 몸도 수평으로 반 걸음 따라간다.
  // 손가락 길이를 눈높이의 실제 이동 거리로 환산하고 양 끝칸 바깥은 탄성 있게 막는다.
  let peek=0, offset=0;
  function slide(pixels) {
    if (!live || !browser || motion || closing) return;
    if (pixels===0) {offset=0;return;}
    const span=jars[2].home.x-jars[1].home.x;
    const edge=k===1 && pixels>0 || k===5 && pixels<0;
    const room=span*(edge ? .129 : 1.13);
    const meters=pixels*2*1.045*Math.tan(camera.fov*Math.PI/360)/innerHeight;
    hint=bend=0;
    offset=-room*Math.tanh(meters*1.07/room);
  }
  function idle(lead=0) {
    cam.bank=0;
    pose(x+peek,browser ? 1 : 0,cam.p,cam.t);
    cam.t.x+=lead;
    lens.still=1; lens.near=1;
  }
  // 2026-12-17 둘러보는 동안에도 카메라 위치는 통로를 벗어나지 않는다.
  const lookAround={yaw:0,pitch:0,x:0,y:0,yawRate:0,pitchRate:0,touch:false,slow:0};
  function lookTo(x,y,down) {
    const r=lookAround;
    r.x=-Math.tanh(x*4.3)*lerp(.171,.291,ease(camera.aspect,.54,1.35));
    r.y=Math.tanh(y*4.4)*.126;
    r.touch=down;
  }
  function easeLook(m,dt) {
    // 뷰를 놓는 프레임에 방향이 갑자기 바뀌지 않도록, 고개를 돌리던 속도도 물려받는다.
    const r=lookAround, f=1-Math.exp(-dt*(r.touch?10:5.9));
    const speed=r.touch?18:8.86, decay=Math.exp(-dt*speed);
    const a=r.yaw-r.x, b=r.pitch-r.y;
    const sx=(r.yawRate+speed*a)*dt, sy=(r.pitchRate+speed*b)*dt;
    r.yaw=r.x+(a+sx)*decay;r.pitch=r.y+(b+sy)*decay;
    r.yawRate=(r.yawRate-speed*sx)*decay;
    r.pitchRate=(r.pitchRate-speed*sy)*decay;
    r.slow+=f*((r.touch ? .558 : 0)-r.slow);
    const t=(performance.now()-m.started)/(1000*m.dur);
    m.started+=dt*1000*r.slow*(1-ease(t,.74,.93));
  }
  async function walk(id,browse,quiet=false) {
    stillPath=quiet;
    select(id); first=false;browser=browse;
    start.copy(cam.p);look.copy(cam.t);
    const side=k<4 ? -1 : 1;
    pose(x,browser ? 1 : 0,eye,target);
    if(stillPath){idle();return true;}
    // 오른쪽 차 준비실은 x=.9부터 z=1.5까지다. 틈을 따라 걷고 난 뒤에 방향을 튼다.
    const corners=side>0 ? [
      V(.146,1.638,1.73),V(.477,1.649,1.222),V(1.16,1.657,1.009),
      V(2.18,1.657,.781),V(2.792,1.663,.426)
    ] : [V(-1.435,1.655,2.076),V(-2.855,1.66,1.02)];
    // 마지막 모퉁이에서는 한 걸음 먼저 몸을 돌려, 서랍 옆에서 목을 급히 꺾지 않는다.
    const turn=side*Math.max(1.11,Math.abs(eye.x)+.424);
    const path=steps(cam,[
      start.clone(),...corners,V(side*3.264,1.67,-.619),V(side*3.048,1.68,-2.222),
      V(side*2.365,1.686,-3.282),V(turn,1.719,-4.152),
      eye.clone().lerp(V(turn,1.736,-4.622),.405),eye.clone()
    ],side);
    const lead=V(side*1.15,1.316,-4.39);
    const duration=4.48 + Math.min(.36,Math.abs(eye.x-side)*.27);
    const ok=await run(duration,t=>{
      const u=pace(t,.17,.392);
      path(u,1,1.61*duration*t+.23*path.meters*u);
      lens.still=ease(u,0,.39);lens.near=ease(u,.68,.992);
      pose(x,browser ? 1 : 0,next,gaze);
      cam.p.addScaledVector(a.copy(next).sub(eye),ease(u,.79,1));
      // 시선은 모퉁이 안쪽을 비추고 어깨는 한발 늦게 돈다. 마지막에는 고른 병에 초점을 둔다.
      cam.t.lerpVectors(look,lead,ease(t,0,.289)).lerp(pick,ease(u,.065,.642)).lerp(gaze,ease(u,.615,.992));
      // 2026-12-17 둥근 상판을 피해 나갈 때 첫발보다 먼저 통로 안쪽을 잠깐 본다.
      // 세로 화면에서는 고른 병을 잃어버리지 않게 어깨만 조금 기울인다.
      const settle=1-ease(u,.689,.965);
      const lookAhead=lookAround.yaw*settle + side*lerp(.155,.318,ease(camera.aspect,.56,1.36))*
        (ease(t,.003,.184)-ease(t,.15,.536));
      const rx=cam.t.x-cam.p.x, rz=cam.t.z-cam.p.z;
      cam.t.x=cam.p.x+rx*Math.cos(lookAhead)-rz*Math.sin(lookAhead);
      cam.t.z=cam.p.z+rx*Math.sin(lookAhead)+rz*Math.cos(lookAhead);
      cam.t.y+=Math.hypot(rx,rz)*lookAround.pitch*settle-.083*Math.abs(lookAhead);
      cam.bank+=side*.0072*(ease(u,.055,.27)-ease(u,.295,.54)-ease(u,.55,.747)+ease(u,.766,.987));
    },'walk');
    if (ok) idle();
    return ok;
  }
  function glance(id) {
    if (!live || closing || !browser || k===id || motion?.type==='walk') return;
    const from=x+peek;
    peek=offset=0;
    select(id);
    const to=x; x=from;
    const gap=Math.abs(to-from);
    if(gap<.004) { cancel();x=to;idle();return; }
    return run(.268+.454*Math.sqrt(gap),t=>{
      x=lerp(from,to,ease(t,0,1));
      const swing=Math.sin(t*Math.PI);
      idle(Math.sign(to-from)*Math.min(.048,gap*.077)*swing*swing);
      cam.p.z+=Math.min(.032,gap*.046)*swing*swing;
      cam.bank=-Math.sign(to-from)*.0035*swing;
    },'glance');
  }

  // 2026-12-17 유리를 짚은 상대 위치를 보관한다. 꺼내는 동안은 그 부분을 따라 고개를 돌리고
  // 손이 떨어진 뒤에만 손목과 시선이 원래 경로로 돌아오게 한다.
  const contact={down:false,x:0,y:0,rx:0,ry:0,fx:0,fy:0,weight:0};
  const toward=V(), across=V(), vertical=V(), glassPoint=V();
  function finger(x,y,bounds) {
    if (x==null) { contact.down=false;return; }
    const r=contact;
    if (bounds) {
      r.down=true;r.weight=0;
      const h=Math.max(1,bounds.height-22);
      r.rx=(x-bounds.x-.5*bounds.width)/h;
      r.ry=(y-bounds.y-.5*bounds.height)/h;
      r.fx=x/innerWidth;r.fy=y/innerHeight;
    }
    r.x=x/innerWidth;r.y=y/innerHeight;
  }
  function easeFinger(dt) {
    const r=contact;
    r.weight=clamp(r.weight+(r.down ? dt/.114 : -dt/.444),0,1);
    if (r.down) {
      const f=1-Math.exp(-dt*23);
      r.fx+=f*(r.x-r.fx);r.fy+=f*(r.y-r.fy);
    }
  }
  function faceGlass(g) {
    const r=contact;
    if (!r.weight) return;
    // 카메라의 좌우축과 위쪽 축을 쓴다. 선반과 유리가 각각 올바른 거리만큼 움직인다.
    const f=Math.tan(camera.fov*Math.PI/360);
    toward.copy(cam.t).sub(cam.p);
    const length=toward.length();toward.normalize();
    across.set(-toward.z,0,toward.x).normalize();
    vertical.crossVectors(across,toward);
    const delta=glassPoint.copy(g.position).sub(cam.p);
    delta.y+=glassMid;
    const depth=Math.max(.35,delta.dot(toward));
    const size=.234/Math.max(.37,depth-.055);
    const dx=(2*r.fx-1)*f*camera.aspect-r.rx*size;
    const dy=(1-2*r.fy)*f+r.ry*size;
    const yaw=Math.atan(delta.dot(across)/depth)-Math.atan(dx);
    const pitch=Math.atan(delta.dot(vertical)/depth)-Math.atan(dy);
    const keep=length*ease(r.weight,0,1);
    // 옆으로 긴 화면일수록 유리가 눈의 중심에서 멀다. 고개를 돌릴 수 있는 범위만 조금 넓힌다.
    const swing=lerp(.175,.253,ease(camera.aspect,1.61,2.12));
    cam.t.addScaledVector(across,.928*keep*clamp(yaw,-swing,swing));
    cam.t.addScaledVector(vertical,.974*keep*clamp(pitch,-.177,.177));
  }

  // 2026-12-16 먼저 유리를 들어 올린 뒤 턱 밖으로 당긴다. 팔이 접힐 때 머리도 조금 뒤로 물러나면서 시선은 병을 따라간다.
  function carry(u,room=browser ? 1 : 0) {
    const j=jars[k], g=j.g, hand=ease(u,.252,.704), step=ease(u,.302,.895);
    const up=ease(u,.095,.283), settle=ease(u,.557,.985);
    const outside=ease(u,.357,.746);
    const side=k===1 || k===2 ? 1 : -1;
    // 2026-12-17 손을 누른 자리를 곧장 가로질러 가지 않고, 병이 칸을 벗어나면서 어깨를 돌린다.
    const drift=portrait() ? ease(u,.039,.482) : ease(u,.188,.637);
    pose(x+peek,room*(1-drift),cam.p,cam.t);
    const lower=settle*.153;
    cam.p.z+=step*.107;
    cam.p.y+=step*.012-.017*Math.sin(up*Math.PI);
    cam.p.x-=side*.022*step;
    cam.bank=side*.0043*(up-settle);
    g.position.copy(j.home);
    // 2026-12-17 들어 올릴 때 매듭은 병에 남고 종이만 한 박자 늦게 흔들린다.
    if (j.label) {
      const weight=ease(u,.063,.392);
      const trail=(1-ease(u,.291,.49))*Math.sin(weight*4.6);
      j.label.rotation.z=lerp(tilt[k],-.070,weight)+side*.057*trail;
    }
    g.position.y+=up*.038-lower-.005*Math.sin(hand*Math.PI);
    g.position.z+=.326*hand+.045*outside;
    const turn=wrist*ease(u,.074,.305);
    g.position.x+=side*(.013*hand-.043*settle)+.036*turn;
    g.rotation.set(.071*ease(u,.203,.407)-.052*settle,side*(.071*hand-.098*settle)+.076*turn,side*(.03*hand-.046*settle)-.058*turn);
    shoulder.copy(g.position);shoulder.x-=turn*.022;shoulder.y+=glassMid-.008*up;
    follow.copy(shoulder).sub(cam.p);
    follow.y+=.014*settle;
    cam.t.lerp(a.copy(cam.p).add(follow),ease(u,.25,.65));
    faceGlass(g);
    lens.blur=ease(u,.487,.78);
    lens.expose=u>.672 && !g.visible;
    shadow();
  }
  // 2026-12-17 홀에서 병을 바로 골라도 손을 포개면 자동 동작을 멈추고 같은 진행 위치에서 손을 따른다.
  let origin=0, wrist=0, bend=0;
  function catchJar() {
    if (motion?.type!=='hold' || reach>.5) return false;
    motion.held=true;
    motion.locked=motion.want=reach;
    return true;
  }
  function draw(amount,dx) {
    bend=Math.tanh(dx);
    if (motion?.held) motion.want=lerp(motion.locked,.695,clamp(amount,0,1));
  }
  function letGo() {
    bend=0;
    if (!motion?.held) return;
    motion.held=false;
    motion.lastTick=performance.now();
    motion.started=motion.lastTick-(reach-origin)*1000*motion.dur/(1-origin);
  }
  function touch(u,dx=0) {
    bend=Math.tanh(dx);
    if (!live || closing || motion || !browser) return;
    hint=clamp(u,0,1)*.412;
  }
  async function take(id,frame) {
    if (!live) return false;
    offset=0;
    if (id!==k) glance(id);
    if (motion?.type==='glance') {
      const old=motion;
      await new Promise(resolve=>{
        const finish=old.finish;
        old.finish=done=>{finish(done);resolve();};
      });
    }
    if (!live) return false;
    closing=true; hint=0;
    bend=0;
    const from=reach;
    origin=from;paint=frame;
    return run((browser ? 1.792 : 1.752)*(1-from),t=>{
      reach=lerp(from,1,t);
      carry(reach);
    },'hold');
  }
  // 2026-12-17 마음을 바꾸면 놓아 둔 병을 다시 집어 왔던 칸에 내려놓는다.
  // 유리가 턱에 닿기 전에 살짝 들려야 하므로 꺼낸 경로를 거슬러 올라간다.
  async function replaceJar(id,frame,partial=false) {
    if (!live) return false;
    // 2026-12-17 꺼내다 되밀면 지금 높이에서 되돌리고, 끝나기 전에 이웃 칸까지 보이는 곳으로 물러선다.
    const near=partial && !browser;
    if (!partial) {select(id);first=false;reach=1;}
    const from=reach;
    browser=true;closing=true;paint=frame;
    const seconds=partial ? .68+.69*from : 1.347;
    const ok=await run(seconds,t=>{
      reach=from*(1-pace(t,.142,.107));
      carry(reach,near ? ease(t,.055,.986) : 1);
    },'replace');
    if (!ok || !live) return false;
    paint=null;closing=false;reach=origin=0;
    carry(0);idle();
    return true;
  }
  const left=V(),right=V(),heel=V(),crown=V(),knot=V();
  let handle=null, show=null, hidden=null;
  // 걸어가거나 옆 칸으로 이동하는 동안에는 같은 입체 병을 유지한다.
  // 병을 올리는 동안만 손에 들 원본을 겹치고, 되돌리면 같은 경로를 거슬러 간다.
  function conceal(g) {
    if (g===hidden) return;
    if (hidden) hidden.visible=true;
    if (g) g.visible=false;
    hidden=g;shadow();
  }
  function after() {
    if (!live || !k) return;
    const j=jars[k], g=j.g;
    camera.updateMatrixWorld();
    const w=innerWidth*.5,h=innerHeight*.5;
    const project=(v,x,y,z)=>v.set(x,y,z).applyQuaternion(g.quaternion).add(g.position).project(camera);
    // 실제 15.1cm의 병 축과 유리굽을 투영한다. 크기와 기울기를 따로 구해야 흔들 때 병이 눌리지 않는다.
    project(a,0,.2356,0);project(b,0,.00035,0);
    project(left,-.0755,glassMid,0);project(right,.0755,glassMid,0);
    project(heel,0,.00035,.068);
    const wide=Math.hypot((right.x-left.x)*w,(right.y-left.y)*h);
    // 가까이서 내려다본 마개의 윗단과 굽을 그대로 맞추고, 손 안에서만 원본 비율로 돌아간다.
    project(crown,0,.2357,-.055);
    const angle=Math.atan2((a.x-b.x)*w,(a.y-b.y)*h);
    const relax=ease(reach,.29,.52);
    const height=(crown.y-heel.y)*h/Math.max(.9,Math.cos(angle));
    const top=lerp(height,wide*(1.251/.742),relax);
    const x=(1+(left.x+right.x)*.5)*w,y=(1-heel.y)*h-.5*top*Math.cos(angle);
    const p={k,x,y,h:top,w:wide,angle,reach,held:ease(contact.weight,0,1),
      swing:j.label ? (tilt[k]-j.label.rotation.z)*(1-ease(reach,.28,.52)) : 0};
    p.detail=ease(reach,.09,.363);
    // 종이의 구멍은 노끈 매듭에 붙인다. 원근이 강할 때 번호가 두 번 보이지 않게 한다.
    if (p.detail && relax<1 && j.knot) {
      const pin=j.knot;
      project(knot,pin.x,pin.y,pin.z);
      const dx=(1+knot.x)*w-x,dy=(1-knot.y)*h-y;
      const co=Math.cos(angle),si=Math.sin(angle);
      p.pinX=(1-relax)*((dx*co+dy*si)/wide-.1846);
      p.pinY=(1-relax)*((dy*co-dx*si)/top+.1502);
    }
    const ready=paint ? paint(reach,p) : show?.(p.detail>0 ? p:null);
    conceal(ready && p.detail===1 ? g:null);
    if (paint) return;
    if (browser && !motion) {
      const center=i=>{
        const neighbor=jars[i];
        if (!neighbor) return null;
        a.copy(neighbor.home);a.y+=glassMid;a.project(camera);
        return {k:i,x:(1+a.x)*w,y:(1-a.y)*h};
      };
      p.sides=[center(k-1),center(k+1)];
      handle?.(p);
    }
  }
  function before(dt) {
    if (!live) return;
    easeFinger(dt);
    wrist+=(bend-wrist)*(1-Math.exp(-dt*17));
    peek+=(offset-peek)*(1-Math.exp(-dt*(offset ? 26 : 14)));
    if (!offset && Math.abs(peek)<.0001) peek=0;
    if (!motion) {
      if (closing) return;
      idle();
      if (hint || reach) {
        reach+=(hint-reach)*(1-Math.exp(-dt*(hint ? 22 : 13)));
        if (!hint && reach<.001) reach=0;
        carry(reach);
      }
      return;
    }
    const m=motion;
    if (m.held) {
      reach+=(m.want-reach)*(1-Math.exp(-dt*22));
      carry(reach);
      return;
    }
    if (m.type==='walk') easeLook(m,dt);
    const t=clamp(moveTime(m)/m.dur,0,1);
    m.move(t);
    if (t===1 && m===motion) {motion=null;m.finish(true);}
  }
  function skip() {
    const m=motion;
    if (m?.type!=='walk' || performance.now()-m.started < 390) return;
    return cut(()=>{m.move(1);motion=null;m.finish(true);});
  }
  function dispose() {
    if (!live) return;
    live=false;
    cancel();
    conceal(null);paint=handle=show=null;cam.bank=0;
    if (!k) return;
    const j=jars[k];
    j.g.visible=true;
    if (j.label) j.label.rotation.z=tilt[k];
    j.g.position.copy(j.home);j.g.rotation.set(0,0,0);
    shadow();
  }
  return { walk, lookTo, glance, slide, finger, touch, take, replaceJar, skip, catchJar, draw, letGo, dispose, before, after, lens,
    resume(start,elapsed) {
      if (!motion || motion.started>start) return;
      motion.started+=elapsed;
      if (motion.lastTick!=null) motion.lastTick+=elapsed;
    },
    grip(fn,place) { handle=fn;show=place; }, get busy(){return !!motion;}, get k(){return k;} };
}
