// 2026-12-17 병에서 나오기. 가게와 촉감이 함께 쓰는 캔버스의 마지막 색을 GPU에 한 장 남긴다.
// Shader.se의 화면과 카메라 정렬 사례처럼 도착 지점의 실제 면과 광선을 교차시킨다.
// 손이 떠나는 순간은 화면 좌표 그대로, 고개가 들리면 카운터의 둥근 홈에 붙은 좌표로 읽는다.
import * as THREE from 'three';
const smooth=THREE.MathUtils.smoothstep, mix=THREE.MathUtils.lerp;
const v3=(...args)=>new THREE.Vector3(...args);

const surface = /* glsl */ `
uniform sampler2D uLast;
uniform float uTime,uFade,uAspect,uPlate;
uniform mat3 uEye;
uniform vec3 uPosition;
uniform vec4 uWell;
uniform vec2 uHalf;
varying vec2 v;
void main() {
  vec2 k=uAspect>uPlate?vec2(1.,uPlate/uAspect):vec2(uAspect/uPlate,1.);
  vec2 original=(v-.5)*k;
  vec3 ray=uEye*vec3((v*2.-1.)*uHalf,-1.);
  vec3 spot=uPosition+ray*((uWell.y-uPosition.y)/min(-.0001,ray.y));
  vec2 d=(spot.xz-uWell.xz)*vec2(1.,-1.)/uWell.w;
  float r=length(d);
  float on=smoothstep(.05,.24,uTime);
  float edge=mix(.001,.046,on);
  float amount=1.-smoothstep(.992-edge,.994,r);
  float sink=smoothstep(.018,.445,uTime);
  vec2 local=d*.484*vec2(min(1./uPlate,1.),min(uPlate,1.));
  // 곡면을 따라 살짝 꺾여 보이는 유리 가장자리와 조명의 가는 반사.
  vec2 uv=mix(original,local,sink);
  uv*=1.+.041*on*pow(min(1.,r),6.);
  vec3 col=texture2D(uLast,clamp(.5+uv,.001,.999)).rgb;
  float lip=exp(-abs(r-.934)*39.);
  float sheen=smoothstep(.45,1.,r)*on;
  float top=clamp(dot(d,vec2(-.76,.65)),0.,1.);
  col*=1.-.267*sheen;
  col+=vec3(1.,.76,.46)*on*lip*(.088+.38*pow(top,4.));
  float alpha=mix(1.,amount,on)*(1.-uFade);
  gl_FragColor=vec4(col,alpha);
}
`;

function lastView({renderer,camera}) {
  let shot;
  const vars={uLast:{value:null},uTime:{value:0},uFade:{value:0},uEye:{value:new THREE.Matrix3()},
    uAspect:{value:camera.aspect},uPlate:{value:camera.aspect},uPosition:{value:camera.position},
    uWell:{value:new THREE.Vector4(0,0,0,1)},uHalf:{value:new THREE.Vector2()}};
  const overlay=new THREE.Scene(), screen=new THREE.OrthographicCamera(-1,1,1,-1,0,2);
  const pass=new THREE.ShaderMaterial({uniforms:vars,
    vertexShader:'varying vec2 v; void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:surface, transparent:true, depthTest:false, depthWrite:false, toneMapped:false});
  const plane=new THREE.Mesh(new THREE.PlaneGeometry(2,2),pass);
  plane.frustumCulled=false;
  overlay.add(plane);
  function draw(progress,opacity,mid,radius) {
    if (opacity<=0) return;
    if (mid) vars.uWell.value.set(mid.x,mid.y+.005,mid.z,radius);
    vars.uEye.value.setFromMatrix4(camera.matrixWorld);
    vars.uHalf.value.set(1/camera.projectionMatrix.elements[0],1/camera.projectionMatrix.elements[5]);
    vars.uAspect.value=camera.aspect;
    vars.uTime.value=progress;
    vars.uFade.value=1-opacity;
    const clear=renderer.autoClear;
    renderer.autoClear=false;
    try { renderer.render(overlay,screen); }
    finally { renderer.autoClear=clear; }
  }
  renderer.compileAsync(overlay,screen).catch(()=>{});
  function take(){
    const size=renderer.getDrawingBufferSize(new THREE.Vector2());
    shot=new THREE.FramebufferTexture(size.x,size.y);
    shot.minFilter=shot.magFilter=THREE.LinearFilter;
    renderer.copyFramebufferToTexture(new THREE.Vector2(),shot);
    vars.uLast.value=shot;
    vars.uPlate.value=size.x/size.y;
  }
  const dispose=()=>{shot?.dispose();pass.dispose();plane.geometry.dispose();};
  return {draw,take,dispose};
}

// 첫 프레임을 그린 뒤부터만 센다. 숨긴 탭, 셰이더 준비 시간은 이동 거리에 넣지 않는다.
function clock(ms,hurry) {
  let at=0,elapsed=0;
  return (dt)=>{
    const now=performance.now();
    if (at) elapsed+=Math.min(now-at,Math.max(70,dt*1000))*(hurry()?3.25:1);
    at=now;
    return Math.min(1,elapsed/ms);
  };
}

// 2026-12-17 편지를 건네며 내려다보는 동작의 처음과 끝을 같이 쓴다.
// 손을 되돌리면 지금 쥔 높이에서 편지와 시야가 함께 제자리로 온다.
function liftPath(X,over) {
  const {cam}=X, from=cam.p.clone(), aim=cam.t.clone(), top=over();
  const sway=X.sway, far=aim.clone().sub(from).normalize();
  const weight=1-smooth(-far.y,.69,.986);
  const newP=from.clone().lerp(top.p,.22*weight);
  newP.y+=.129+.036*weight; newP.z+=.098;
  const close=top.t.clone().sub(newP).normalize();
  const direction=v3();
  const bend=from.clone().lerp(newP,.51);
  bend.z+=.083*weight; bend.x-=.027*weight;
  const arc=new THREE.QuadraticBezierCurve3(from,bend,newP);
  return t=>{
    arc.getPoint(t*t*(1.9-.9*t),cam.p);
    direction.lerpVectors(far,close,smooth(t,0,1)*.78*weight).normalize();
    cam.t.copy(cam.p).addScaledVector(direction,aim.distanceTo(from));
    cam.bank=-Math.sin(t*Math.PI)*.008*weight;
    X.sway=sway*(1-smooth(t,0,.9));
  };
}

export function holdLetter({X,watch,letter,over,allowed,post}) {
  const paper=letter.querySelector('.paper'), acts=letter.querySelector('.acts');
  let grip=null;
  function eligible() {
    const fits=!letter.hidden && paper.scrollHeight<=paper.clientHeight+1;
    paper.classList.toggle('canFold',fits);
    return fits;
  }
  function reset(){
    const g=grip;
    if(!g)return;
    grip=null;
    if (X.carry===g) X.carry=null;
    if (paper.hasPointerCapture(g.id)) paper.releasePointerCapture(g.id);
    g.travel(0);
    paper.style.transform=acts.style.opacity='';
    letter.classList.remove('in-hand');
  }
  function spring(){
    if (!grip || grip.recall) return;
    if (grip.dy<3) return reset();
    grip.recall=true;grip.elapsed=0;
  }
  function down(e) {
    if(grip||X.carry||!allowed()||!e.isPrimary||e.button!==0||!eligible()) return;
    if(paper.getAnimations().some(a=>a.playState==='running')) return;
    const g=grip={id:e.pointerId,x:e.clientX,y:e.clientY,last:e.timeStamp,dy:0,dx:0,
      vy:0,still:0,progress:0,travel:liftPath(X,over),
      limit:Math.min(122,Math.max(72,innerHeight*.133)),
      before(dt){
        if (grip!==g) return;
        if (g.recall) g.elapsed+=dt;
        const u=g.recall?1-smooth(g.elapsed,0,.342):1;
        if (!u) return reset();
        const a=g.dy*u/g.limit, turn=Math.min(a,1.35);
        const y=g.limit*(a<.66 ? a*.86 : .5676+.593*(1-Math.exp((.66-a)*1.375)));
        g.progress=Math.min(.48,.356*turn);
        g.travel(g.progress);
        paper.style.transform='translate('+(g.dx*u)+'px,'+y+'px) perspective(1050px) rotateZ('+
          (g.dx*u*.065-turn*1.6)+'deg) rotateX('+(-turn*23)+'deg) scale('+(1-.138*turn)+')';
        acts.style.opacity=String(1-.88*smooth(a,0,.735));
      }
    };
    try {paper.setPointerCapture(e.pointerId);}
    catch {grip=null;return;}
    e.preventDefault();
    acts.style.animation='none';
    letter.classList.add('in-hand');
    X.carry=g;
  }
  function move(e) {
    const g=grip;
    if(!g||g.recall||e.pointerId!==g.id)return;
    const dy=Math.max(0,e.clientY-g.y);
    const dt=e.timeStamp-g.last;
    if(dt>0)g.vy=mix(g.vy,(dy-g.dy)/dt,1-Math.exp(-dt/42));
    g.dy=dy;g.last=e.timeStamp;
    g.dx=32*Math.tanh((e.clientX-g.x)/102)*smooth(dy,0,28);
  }
  function up(e) {
    const g=grip;
    if (!g||e.pointerId!==g.id||g.recall)return;
    const velocity=g.vy*Math.exp(-Math.max(0,e.timeStamp-g.last)/93);
    const walked=Math.max(0,e.clientY-g.y)/g.limit;
    // 작은 스침이나 위로 되돌리는 손길은 확정하지 않는다.
    const deliberate=walked>=.94 || (walked>.55 && velocity>.53);
    if (!allowed()||velocity<-.24||!deliberate||Math.abs(e.clientX-g.x)>walked*g.limit*1.25) return spring();
    e.preventDefault();
    move(e);
    g.before(0);
    grip=null;X.carry=null;
    if(paper.hasPointerCapture(g.id))paper.releasePointerCapture(g.id);
    post(g);
  }
  watch(paper,'pointerdown',down);
  watch(paper,'pointermove',move);
  watch(paper,'pointerup',up);
  for(const type of ['pointercancel','lostpointercapture']) watch(paper,type,spring);
  watch(window,'pointerdown',e=>{if(grip&&e.pointerId!==grip.id)spring();},{capture:true});
  watch(window,'keydown',e=>{
    if(grip&&e.key==='Escape'){
      e.preventDefault();e.stopImmediatePropagation();spring();
    }
  },{capture:true});
  watch(window,'blur',reset);
  watch(document,'visibilitychange',reset);
  watch(window,'resize',()=>{reset();eligible();});
  return {reset,eligible};
}

// 시선이 땅으로 기울 때까지는 손을 댔던 3D 풍경을 계속 그린다. 위에서 이미 보고 있었다면 더 돌리지 않는다.
export function rise(S,{over,calm,paper,hurry,finished,hand}) {
  const X=S.X, focus=paper?lastView(X):null;
  const travel=hand?.travel ?? liftPath(X,over);
  const start=hand?.progress || 0;
  const tick=clock(calm?135:paper?960*(1-start*.8):735,hurry);
  return new Promise((resolve,reject)=>{
    let t;
    const path={
      still:0,
      before(dt) {
        t=mix(start,1,tick(dt));
        if (!calm) travel(t);
      },
      after() {
        if (t<1) return;
        X.carry=null;
        try {
          focus?.take();
          S.setActive(false);
          finished();
          resolve(focus);
        } catch (e) { focus?.dispose();reject(e); }
      }
    };
    X.carry=path;
  });
}

// 2026-12-17 1~5번째 어느 홈이든 같은 크기로 보이는 거리에서 출발. 같은 시간에 거리의 같은 비율을 물러난다.
// 처음에는 홈을 놓치지 않고 바라보며, 마지막에 어깨를 펴면서 몸과 시선을 차례로 원래 위치에 놓는다.
export function resurface(S,k,capture,{labels,again,slip,hurry,calm}) {
  const X=S.X, {camera,cam}=X;
  const center=S.wellCenter(k);
  const {radius,dock}=S.wellRim(k);
  const side=THREE.MathUtils.clamp((dock.x-center.x)/.45,-1,1);
  const target=v3(), lastRay=v3(), gaze=v3(), zero=v3(), up=v3(0,1,0);
  const basis=new THREE.Matrix4(), direction=new THREE.Quaternion();
  const duration=calm?509:3130;
  const tick=clock(duration,hurry);
  let time=0;
  return new Promise((resolve,reject)=>{
    const flight={
      still:1,
      before(dt,end) {
        time=tick(dt);
        const light=again?1:smooth(time,.028,.55);
        S.lightWell(k,light);
        if (calm) return;
        flight.still=1-smooth(time,.73,1);
        const t=time;
        const angle=.16;
        const half=Math.tan((camera.aspect<.8?58:40)*Math.PI/360)*S.counterZoom();
        const dist=radius/(Math.hypot(camera.aspect,1)*half*1.36);
        const finish=lastRay.copy(center).sub(end.p).length();
        // 2026-12-17 카메라가 보는 방향과 홈이 화면에서 움직이는 경로를 따로 맞춘다.
        // 뒤쪽 홈에서 천장까지 올려다본 뒤 다시 고개를 숙이지 않도록 끝 구도의 광선을 먼저 구한다.
        direction.setFromRotationMatrix(basis.lookAt(end.p,end.t,up));
        lastRay.applyQuaternion(direction.invert()).normalize();
        gaze.copy(end.t).sub(end.p).normalize();
        const finalTilt=Math.acos(-gaze.y);
        // 기준 사진 fill_wave의 홈이 가로로 긴 타원으로 보이는 각도를 지나 선반을 향한다.
        const lean=Math.min(.997,finalTilt-.055);
        const lift=mix(angle,lean,smooth(t,.029,.527))+(finalTilt-lean)*smooth(t,.489,1);
        const yaw=Math.atan2(gaze.x,-gaze.z)*smooth(t,.273,.989);
        const z=mix(smooth(t,0,1),1-(1-t)**2,.523);
        // 2026-12-17 좁은 화면에서는 병을 내릴 자리가 보일 만큼 먼저 한 발 물러선다.
        // 실제 받침의 좌우 방향을 써야 네 번째 병이 왼쪽에 놓여도 반대로 시선을 옮기지 않는다.
        const narrow=1-smooth(camera.aspect,.426,.795);
        const follow=narrow*smooth(t,.219,.497)*(1-smooth(t,.511,.861));
        const size=Math.exp(mix(Math.log(dist),Math.log(finish),z+.062*follow));
        target.set(Math.sin(yaw)*Math.sin(lift),-Math.cos(lift),-Math.cos(yaw)*Math.sin(lift));
        direction.setFromRotationMatrix(basis.lookAt(zero,target,up));
        // 2026-12-17 가로 사진의 홈 중심(662, 312)과 유리 받침을 함께 지나도록 병을 내리는 중에만 시선을 조금 낮춘다.
        const table=smooth(t,.186,.483)*(1-smooth(t,.493,.839));
        const glance=table*smooth(camera.aspect,.659,1.57);
        cam.p.set(.023*glance-.354*half*camera.aspect*side*follow,.081*glance-.041*follow,-1)
          .lerp(lastRay,smooth(t,.493,1)).normalize().applyQuaternion(direction);
        flight.table=table;
        cam.p.multiplyScalar(-size).add(center);
        cam.t.copy(cam.p).addScaledVector(target,mix(size,end.t.distanceTo(end.p),smooth(t,.64,1)));
        cam.bank=.008*Math.sin(t*Math.PI*2)*smooth(t,0,.3)*(1-smooth(t,.58,1));
      },
      placed() {
        if (calm) labels.grow(smooth(time,0,.52));
        else labels.carry(time,slip);
      },
      after(){
        const fade=calm?smooth(time,.035,.944):smooth(time,.277,.476);
        try {capture.draw(calm?0:time,1-fade,center,radius);}
        catch (e) { X.carry=null;capture.dispose();reject(e);return; }
        if(time<1) return;
        X.carry=null;cam.bank=0;capture.dispose();
        resolve();
      }
    };
    X.carry=flight;
    S.setActive(true);
  });
}
