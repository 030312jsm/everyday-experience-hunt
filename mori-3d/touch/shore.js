// 2026-12-17 해변을 따라 도착 시각·도달 거리·빠지는 시간을 다르게 둔다.
// 모래 홈과 눈에 보이는 물은 매 프레임 같은 수면선을 읽는다. 모래에 남은 물기와 포말은 별도 격자에서 천천히 빠진다.
import * as THREE from 'three';
import { codec,response } from './response.js';
const samples=768, width=12, step=width/samples;
const {sin,cos,min,max,exp,abs,PI}=Math;
// 2026-12-17 조개와 유목 아래 땅도 물결 계산에 쓰는 해안 곡선에 맞춘다.
export const beachOffset=x=>.113*sin(.903*x-.37)+.046*cos(2.17*x+1.41)+.013*sin(8.73*x);
const half=THREE.DataUtils.toHalfFloat;
function smooth(v,a,b) {
  const f=max(0,min(1,(v-a)/(b-a)));
  return f*f*(3-2*f);
}
const signed=(n)=>sin(n*7.54619+3.849)*.7+cos(n*2.89771)*.3;

// 같은 파도 안에서 방향이 갈리는 곳, 길게 뻗는 곳을 미리 계산한다.
// 움직일 때마다 임의의 숫자를 뽑으면 수면선이 제자리에서 끓어 보인다.
function banks(id) {
  const strips=new Float32Array(samples*4);
  const angle=signed(id)*.155, a=id*2.735, b=id*4.073;
  for(let i=0,j=0;i<samples;i++,j+=4) {
    const x=(i+.5)*step-width/2;
    const long=sin(1.47*x+a), bend=sin(3.34*x-b)+.48*cos(5.53*x+.43*a);
    const curl=sin(9.47*x+a+.7*bend)+.51*cos(21.7*x-1.6*bend+b)+.23*sin(51.2*x+a);
    strips[j]=x*angle+.145*long+.048*bend+.013*curl;
    strips[j+1]=.123+.106*cos(x*1.81+b)+.072*bend+.019*curl;
    strips[j+2]=1+.15*sin(x*1.15-b)+.057*bend;
    strips[j+3]=.686+.212*cos(x*2.41+a)+.156*curl;
  }
  return strips;
}

// 2026-12-17 얕은 물이 먼저 내달리고, 끝에서 속도가 0이 된 뒤 더 긴 시간에 걸쳐 돌아간다.
// 마루가 닿는 시각은 기존 소리의 큰 부분(길이의 28%)을 기준으로 유지한다.
export function beachProfile(data,wood) {
  const profiles=new Map(), last=new Float32Array(samples), currents=new Float32Array(samples);
  let tick=-999;
  return function advance(time,waves,out,cap,quiet=false) {
    const dt=time-tick;
    if(dt===0) return false;
    tick=time;
    const initial=dt<=0||dt>.32;
    const alpha=initial?1:1-exp(-dt*13);
    const layers=[];
    for(const w of waves) {
      const age=time-w.y;
      if(age < -3 || age>w.z*1.07)continue;
      let sheet=profiles.get(w.x);
      if(!sheet){
        // 같은 물결의 도달 거리를 손을 댄 순간에 바꾸지 않는다.
        const extent=w.x===2?1.045:1.01+.237*signed(w.x);
        const reach=extent/(1+extent*cap);
        sheet={id:w.x,strips:banks(w.x),reach};
        profiles.set(w.x,sheet);
      }
      sheet.age=age;sheet.rise=w.z*.28;sheet.drain=w.z*.433;
      sheet.force=w.w>0;
      sheet.high=sheet.force?w.w:sheet.reach;
      layers.push(sheet);
    }
    if(profiles.size>4)for(const key of profiles.keys()) if(!waves.some(w=>w.x===key))profiles.delete(key);
    for(let i=0,j=0;i<samples;i++,j+=4) {
      const x=(i+.5)*step-width/2;
      const wrinkle=.014*sin(13.44*x-1.07*time)+.005*sin(33.9*x+.91*time)+.002*cos(69.11*x-1.37*time);
      const rest=-out+(quiet?0:.053*sin(time*1.68-x*.83)+.030*sin(x*3.65+time*2.8)+wrinkle*.53);
      let front=rest, surf=-50, breaker=0;
      for(const layer of layers) {
        const tape=layer.strips;
        const age=layer.age-tape[j], up=layer.rise;
        const down=layer.drain*tape[j+2];
        if(age>up+down)continue;
        const peak=layer.high+tape[j+1]*(layer.force?1:.82)+wrinkle;
        // 이렇게 얕은 바닷가에서는 앞쪽에 부서진 물이 먼저 닿고, 뒤의 마루가 납작해진다.
        const f=age<0?0:age<up?1-(1-age/up)**2:.5+.5*cos(PI*((age-up)/down)**1.17);
        const linear=rest+(peak-rest)*f;
        // 물이 깊을 때 직선이던 앞이 얕아질수록 골을 따라 앞으로 갈라진다.
        const crawl=sin(x*6.83-linear*2.43)+.52*sin(16.1*x+linear*4.47+.7*cos(8.85*x))+.26*cos(31.7*x+linear*4.11);
        let edge=linear+.032*crawl*f*(1.25-f*.61);
        // 유목에 닿으면 앞에서 잠시 줄고, 물러날 때는 나무 뒤에 더 오래 걸린다.
        if(wood[j+2]>0) {
          const side=edge-wood[j];
          const block=wood[j+2]*exp(-side*side*4.37);
          edge+=block*(.193*smooth(age,up*.78,up+.22*down)-.117);
        }
        if(!quiet)front=max(front,edge);
        const power=smooth(age,-2.4,-.73)*(1-smooth(age,.026,up*.81))*tape[j+3]*(layer.force?1:.77);
        if(power>breaker){
          const speed=min(3.64,max(1.18,1.87*(peak-rest)/up));
          surf=age<0?rest-.183+age*speed:edge-.183-age*.21;
          breaker=power;
        }
        // 첫 물이 빠지는 동안 다음 너울의 일부만 멀리서 낮게 부서진다. 뒤의 물을 앞선 물끝에 붙이지 않는다.
        const late=age-up+sin(1.7*x+layer.id)*.18;
        const short=.58*smooth(late,-.09,1.11)*(1-smooth(late,1.48,2.95))*smooth(tape[j+3],.35,.91);
        if(short>breaker){
          surf=rest-4.7+late*1.47+.194*cos(2.1*x+time*.36);
          breaker=short;
        }
      }
      // 연속한 두 프레임의 거리로 물살을 재면 손글씨까지 덮는 긴 파도에도 거품이 따라간다.
      const delta=initial||quiet?0:(front-last[i])/dt;
      currents[i]+=(max(-3.6,min(5.2,delta))-currents[i])*alpha;
      last[i]=front;
      data[j]=half(front);
      data[j+1]=half(currents[i]);
      data[j+2]=half(surf);
      data[j+3]=half(quiet?0:breaker);
    }
    return true;
  };
}

// 2026-12-17 지워지는 획, 수면, 젖은 바닥을 한 좌표로 읽는다. 길이는 m, 시간은 초 단위다.
export const contour=/* glsl */ `
  uniform float uZ0,uOut,uBack;
  uniform sampler2D uCoast,uSwash,uWood;
  float shoreZ(float x){
    return uZ0+.113*sin(.903*x-.37)+.046*cos(2.17*x+1.41)+.013*sin(8.73*x);
  }
  vec4 tide(float x){return texture2D(uCoast,vec2(.5+x/12.,.5));}
  float frontAt(float x){return tide(x).r;}
  vec2 mapped(vec2 p){return (p+vec2(5.8,5.85))/vec2(11.6,10.2);}
`;

// 포말은 물과 함께 흐르다가 일부가 모래에 남는다. 다음 물결은 이전 물결이 남긴 물기 위로 들어온다.
// R 젖은 모래, G 떠가는 거품, B 모래에 남은 거품, A 얇게 남아 반사하는 물.
const residue=/* glsl */ `
  varying vec2 vUv;
  uniform float uSeconds,uDelta,uSeed;
  void main() {
    vec2 p=vUv*vec2(11.6,10.2)-vec2(5.8,5.85);
    vec4 e=tide(p.x);
    float d=e.x-p.y, flow=e.y;
    float velocity=max(0.,flow), ebb=max(0.,-flow);
    float drift=uSeconds*.49;
    float channels=vnoise(p*vec2(2.1,1.3)+2.);
    vec2 q=vec2(p.x,p.y-.574*e.x);
    float eddy=vnoise(q*3.2+vec2(-.07*drift,.21*drift));
    float lace=vnoise(q*10.2+vec2(15.,-.31*drift));
    float inside=smoothstep(-.022,.014,d);
    float slide=clamp((tide(p.x-.05).r-tide(p.x+.05).r)*1.94,-.264,.264);
    vec2 speed=vec2(.071*(.77*sin(1.84*p.y+drift)+2.*eddy-1.)+slide*min(abs(flow),1.3),flow);
    speed.y*=min(.987,.58+.31*eddy+.146*channels)*(1.-.59*smoothstep(.09,.97,d));
    speed.y+=.09*(eddy-.5);
    // 나무 밑동을 향하는 유속이 작아지고, 양 끝 가까이에서 물살이 나뉜다.
    vec4 beam=texture2D(uWood,vec2(.5+p.x/12.,.5));
    float trunk=(p.y-beam.x)*sign(flow);
    float edge=abs(trunk)-beam.y;
    float snag=beam.z*(1.-smoothstep(.0,.179,edge));
    speed.x+=.42*beam.w*snag*min(abs(flow),1.4);
    speed.y*=1.-.78*snag;
    vec2 from=p-speed*uDelta;
    vec4 here=texture2D(uSwash,vUv), advect=texture2D(uSwash,mapped(from));
    float wet=max(here.r*exp(-uDelta*(.062+.046*channels)),inside);
    float sheen=max(here.a*exp(-uDelta*(.581+.721*channels)),inside);
    // 2026-12-17 물끝이 얇아질수록 거품이 걷힌다. 부서진 턱 안쪽과 바깥쪽의 유속이 다르다.
    float charge=smoothstep(.032,1.16,velocity);
    float band=.038+.174*eddy+.158*min(velocity,1.)+.092*lace;
    float scalp=1.-smoothstep(.011,band,d);
    float head=smoothstep(-.009,.043,d)*scalp;
    float clump=.181+.407*eddy+.318*lace;
    float seam=1.-smoothstep(.004,.082+eddy*.065,abs(d-.064));
    float coat=(.502+.498*charge)*(.914*head*clump+.233*seam*lace);
    float breaker=e.w*(1.-smoothstep(.004,.18+.146*eddy,abs(p.y-e.z)))*(.2+.64*lace+.15*eddy);
    float seed=uSeed*head*clump;
    float gather=snag*inside*(.159+.356*lace+.149*eddy)*smoothstep(.06,1.2,abs(flow));
    float churn=max(gather,max(seed,max(coat,breaker)));
    float moving=max(churn,advect.g*exp(-uDelta*(.35+.688*channels+.123*ebb)));
    // 모래에 붙은 부분에는 속도를 다시 넣지 않는다. 물이 멀어지면 잔물길을 따라 잘게 끊긴다.
    float rock=vnoise(p*vec2(7.4,3.31));
    float vein=vnoise(p*vec2(24.4,7.73)+rock*1.62);
    float beach=.15+.66*rock+.18*vein;
    float left=here.b*exp(-uDelta*(.602+1.61*(1.-beach)));
    float hitch=smoothstep(-.021,.115,ebb)*smoothstep(-.21,-.063,d)*(1.-smoothstep(.085,.25,d));
    float comb=smoothstep(.17,.781,beach);
    left=max(left,max(here.g,moving*inside)*(.541+.276*comb)*hitch);
    left=max(left,(.087+.238*comb*comb)*seam*hitch);
    left*=1.-smoothstep(.031,.073,d);
    moving*=inside;
    gl_FragColor=vec4(wet,moving,left,sheen);
  }
`;

export function createTide({room,tU,renderer,tCam,GLSL,half:floatBuffer,calm,center,side}) {
  const wood=new Float32Array(samples*4);
  const data=new Uint16Array(samples*4), write=beachProfile(data,wood);
  const line=new THREE.DataTexture(data,samples,1,THREE.RGBAFormat,THREE.HalfFloatType);
  line.minFilter=line.magFilter=THREE.LinearFilter;
  line.generateMipmaps=false;
  const params={type:floatBuffer ? THREE.HalfFloatType:THREE.UnsignedByteType,
    minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,depthBuffer:false,stencilBuffer:false};
  let source=room.buffer(640,512,params), target=room.buffer(640,512,params), last=null;
  const shared={uCoast:{value:line},uSwash:{value:source.texture}};
  const relief=new THREE.DataTexture(new Uint16Array(samples*4),samples,1,THREE.RGBAFormat,THREE.HalfFloatType);
  relief.minFilter=relief.magFilter=THREE.LinearFilter;
  relief.needsUpdate=true;
  shared.uWood={value:relief};
  Object.assign(tU,shared);
  const shader={...shared,uSeconds:{value:0},uDelta:{value:0},uSeed:{value:1}};
  const foamStage=room.pass();
  const pass=new THREE.ShaderMaterial({
    uniforms:shader,depthTest:false,depthWrite:false,
    vertexShader:'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:GLSL+contour+residue
  });
  foamStage.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),pass));
  function passAt(t) {
    if(!write(t,tU.uWv.value,tU.uOut.value,tU.uCap.value,calm))return;
    line.needsUpdate=true;
    shader.uSeconds.value=t;
    shader.uDelta.value=last==null ? .016 : Math.min(.115,Math.max(0,t-last));
    shader.uSeed.value=last==null?1:0;
    const current=renderer.getRenderTarget();
    try {
      if(last==null) {
        const saved=renderer.getClearColor(new THREE.Color()), a=renderer.getClearAlpha();
        renderer.setRenderTarget(source);
        renderer.setClearColor(0x000000,0);renderer.clear(true,false,false);
        renderer.setClearColor(saved,a);
      }
      renderer.setRenderTarget(target);
      renderer.render(foamStage,tCam);
      [source,target]=[target,source];
      shared.uSwash.value=source.texture;
      last=t;
    } finally {renderer.setRenderTarget(current);}
  }
  function advance(t) {
    if(last===t)return;
    if(last!=null && (t<last||t-last>.32))last=null;
    // 2026-12-17 병목 안쪽의 마지막 영상에도 들어 있던 거품을 되살린다.
    // 1초 동안의 물살만 미리 흘려 두어서 영상이 걷히자마자 수면이 바뀌지 않는다.
    if(last==null&&!calm&&tU.uWv.value[0].x===2) {
      for(let i=12;i>=1;i--)passAt(t-i/12);
    }
    passAt(t);
  }
  function past(lo,hi,mark) {
    const a=max(0,Math.floor((lo+width*.5-.06)/step));
    const b=min(samples-1,Math.ceil((hi+width*.5+.06)/step));
    for(let i=a;i<=b;i++) {
      if(THREE.DataUtils.fromHalfFloat(data[i*4])+.021>=mark)return false;
    }
    return true;
  }
  // 2026-12-17 나뭇조각의 실제 모양을 따라, 모래 위에 나온 단면만 한 번 읽는다.
  // 한 줄의 앞뒤 폭과 높이를 저장하므로 매 프레임 모델과 충돌 검사를 다시 하지 않는다.
  function obstacle(object,level) {
    const pts=new THREE.Vector3();
    const lo=new Float32Array(samples).fill(10), hi=new Float32Array(samples).fill(-10), ht=new Float32Array(samples);
    let start=samples,end=0;
    object.updateWorldMatrix(true,true);
    object.traverse(m=>{
      const a=m.geometry?.getAttribute('position');
      if(!m.isMesh||!a||a.count<20)return;
      for(let n=0;n<a.count;n++){
        pts.fromBufferAttribute(a,n).applyMatrix4(m.matrixWorld);
        if(pts.y<=level)continue;
        const x=Math.floor((pts.x+width/2)/step),s=pts.z-tU.uZ0.value-beachOffset(pts.x);
        for(let i=max(0,x-2);i<=min(samples-1,x+2);i++){
          start=min(start,i);end=max(end,i);
          lo[i]=min(lo[i],s);hi[i]=max(hi[i],s);ht[i]=max(ht[i],pts.y-level);
        }
      }
    });
    for(let i=start;i<=end;i++){
      if(!ht[i])continue;
      const j=i*4;
      wood[j]=.5*(hi[i]+lo[i]);
      wood[j+1]=.5*(hi[i]-lo[i]);
      wood[j+2]=smooth(min(i-start,end-i),0,7)*min(1.,ht[i]*18.);
      wood[j+3]=2*(i-start)/max(1,end-start)-1;
      for(let k=j;k<j+4;k++)relief.image.data[k]=half(wood[k]);
    }
    relief.needsUpdate=true;
  }
  // 2026-12-17 녹음과 손길도 바로 아래의 물끝을 따른다.
  function onSand(x,z){
    const i=max(0,min(samples-1,(.5+x/width)*samples-.5)), a=Math.floor(i);
    const edge=THREE.MathUtils.lerp(THREE.DataUtils.fromHalfFloat(data[4*a]),
      THREE.DataUtils.fromHalfFloat(data[4*min(samples-1,a+1)]),i-a);
    return smooth(z-tU.uZ0.value-beachOffset(x)-edge,-.022,.06);
  }
  // 2026-12-17 물을 가르는 손. 수면의 기울기만 바뀌며 해안선과 모래의 물기, 포말에는 쓰지 않는다.
  // 물가를 넘어간 부분만 연못의 파동식으로 계산하고 얕아진 곳에서는 빨리 감쇠한다.
  const grid=640, skimScene=room.pass();
  let wetA=room.buffer(grid,grid,params),wetB=room.buffer(grid,grid,params),rest=0;
  const input={
    uFc:{value:center},uZ0:tU.uZ0,uCoast:shared.uCoast,uPrev:{value:wetA.texture},
    uA:{value:new THREE.Vector2()},uB:{value:new THREE.Vector2()},uVel:tU.uVel,
    uK:{value:1},uRad:{value:.01},uStr:{value:0}
  };
  const skimMaterial=new THREE.ShaderMaterial({
    uniforms:input,depthTest:false,depthWrite:false,
    vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:GLSL+contour+codec('pool',floatBuffer)+`
      varying vec2 vUv;
      uniform sampler2D uPrev;uniform vec2 uFc,uA,uB,uVel;
      uniform float uK,uRad,uStr;
      void main(){
        ${response('pool',side,grid,calm,floatBuffer,true)}
      }`
  });
  skimScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),skimMaterial));
  shared.uSkim={value:wetA.texture};shared.uFilm={value:0};
  function skim(dt){
    const from=tU.uA.value,to=tU.uB.value;
    const under=v=>onSand(center.x+(v.x-.5)*side,center.y+(v.y-.5)*side)<.72;
    const dipped=tU.uStr.value>0 && (under(to)||under(from));
    if(rest<=0 && !dipped)return;
    const current=renderer.getRenderTarget(),n=min(7,max(1,Math.ceil(dt*60-.002)));
    try{
      if(rest<=0){
        renderer.setRenderTarget(wetA);
        // 이전 물결을 다시 보여 주지 않도록 마른 다음 처음 한 번만 비운다.
        const old=renderer.getClearColor(new THREE.Color()),a=renderer.getClearAlpha();
        renderer.setClearColor(0,0);renderer.clear(true,false,false);renderer.setClearColor(old,a);
      }
      rest=dipped?1.44:max(0,rest-dt);
      input.uK.value=min(1.003,dt*60/n);
      input.uStr.value=dipped?tU.uStr.value*.082:0;
      input.uRad.value=(.016+.011*tU.uStr.value)/side;
      for(let i=0;i<n;i++){
        input.uA.value.lerpVectors(from,to,i/n);
        input.uB.value.lerpVectors(from,to,(i+1)/n);
        input.uPrev.value=wetA.texture;
        renderer.setRenderTarget(wetB);renderer.render(skimScene,tCam);
        [wetA,wetB]=[wetB,wetA];
      }
      shared.uSkim.value=wetA.texture;
      shared.uFilm.value=smooth(rest,0,.46);
    }finally{renderer.setRenderTarget(current);}
  }
  function warmSkim(){
    const current=renderer.getRenderTarget();
    try{
      renderer.setRenderTarget(wetB);
      return renderer.compileAsync(skimScene,tCam).catch(()=>{});
    }finally{renderer.setRenderTarget(current);}
  }
  return {advance,shared,past,obstacle,onSand,skim,warmSkim};
}
