// 2026-12-17 뽑힌 코르크 아래의 실제 병을 따라 내려간다. 왼쪽은 같은 블렌더 병의 시점 이동,
// 오른쪽 위는 유리의 외곽, 아래는 병목을 카메라에 투영한 타원까지의 거리다.
import * as THREE from 'three';

export const glassView = /* glsl */ `
uniform sampler2D tGlass;
uniform vec4 uGlass;                       // 화면상 병목 중심, 촬영창의 너비 / 화면 높이, 밝기
uniform vec4 uFlight;                      // 영상의 한 화소, 이동 프레임 수, 진입 방향
uniform vec3 uTint;
uniform float uWorld;                     // 풍경 영상의 가로세로 비
vec3 throughNeck(vec3 beyond) {
  vec2 unit=uFlight.xy;
  // 화면을 그리다가 한 장이 늦어져도 입구와 그 안의 풍경은 같은 프레임 번호를 따른다.
  vec2 n=vec2(texture2D(tGlass,vec2(2./3.,1.)+unit*vec2(12.,-12.)).r,
              texture2D(tGlass,vec2(2./3.,1.)+unit*vec2(36.,-12.)).r);
  float t=clamp(dot(floor((n*255.-8.)/24.+.5),vec2(10.,1.))/uFlight.z,0.,1.);
  float travel=smoothstep(.005,.654,t);
  float approach=smoothstep(.035,.60,t);
  float drop=smoothstep(.46,.80,t);
  vec2 c=mix(uGlass.xy,vec2(.5),travel);
  c+=vec2(.023*uFlight.w/uAspect,-.041)*sin(3.14159*travel);
  vec2 v=vec2(vUv.x,1.-vUv.y), d=(v-c)*vec2(uAspect,1.);
  float mid=max(1.405*uGlass.z,min(1.58,uAspect*1.55));
  float span=mix(mix(uGlass.z,mid,approach),max(mid*1.245,max(1.17*uAspect,1.088)),drop);
  vec2 st=d/(span*vec2(1.,1.25))+vec2(.5,.208+.292*smoothstep(.213,.62,t));
  vec2 packedUV=clamp(st,vec2(.0038),vec2(.9962));
  vec2 m=vec2(2./3.+packedUV.x/3.,1.-packedUV.y*.5);
  float a=texture2D(tGlass,m).r;
  float r=(1.-texture2D(tGlass,m-vec2(0.,.5)).r)*(255./146.);
  a*=step(0.,min(min(st.x,st.y),min(1.-st.x,1.-st.y)));
  a*=step(.055,st.y)+step(st.y,.055)*step(.138,st.x);
  vec2 screen=vec2(packedUV.x*(2./3.),1.-packedUV.y);
  vec3 jar=texture2D(tGlass,screen).rgb;
  // 초점이 안쪽으로 이동한 뒤 지나가는 앞 유리만 부드럽게 풀린다. 코르크가 떨어질 때의 반사는 선명하게 유지.
  float shift=smoothstep(.392,.834,t);
  if (shift>0. && r>.58) {
    vec2 b=unit*shift*mix(1.8,4.4,smoothstep(.68,1.4,r));
    vec2 p=b*vec2(.934,.36),q=b*vec2(.36,-.934);
    jar=(jar*2.+texture2D(tGlass,screen+p).rgb+texture2D(tGlass,screen-p).rgb+
         texture2D(tGlass,screen+q).rgb+texture2D(tGlass,screen-q).rgb)/6.;
  }
  // 눈이 목의 축을 따라 기울 때, 유리 속 반사에서 실제 풍경까지 초점이 이어진다.
  float edge=smoothstep(.35,1.,r);
  float away=smoothstep(.52,.94,t);
  float mouth=(1.-smoothstep(mix(.607,.865,away),mix(.979,.998,away),r))*smoothstep(.163,.405,t);
  float crest=smoothstep(.237,.688,t);
  float scale=mix(min(.884,max(.32,.535*span/max(.58,uAspect))),1.,smoothstep(.25,.749,t));
  vec2 ray=d/vec2(uAspect,1.);
  ray.y+=.031*(1.-away)*crest;
  ray.y*=mix(1.87,1.,smoothstep(.157,.715,t));
  ray*=1.-.102*edge*(1.-away);
  vec2 cover=uAspect>uWorld ? vec2(1.,uWorld/uAspect) : vec2(uAspect/uWorld,1.);
  vec2 address=vec2(.5)+ray*vec2(1.,-1.)*cover/scale;
  vec3 world=texture2D(tC,clamp(address,vec2(.002),vec2(.998))).rgb;
  vec3 skin=world*(1.-.38*edge*(1.-away));
  skin+=(uTint*.085+vec3(.052,.029,.009))*(1.-away);
  skin+=(vec3(.78,.58,.42)+uTint)*.066*exp(-abs(r-.839)*14.)*(1.-away);
  vec2 glow=d/vec2(.357,.198+.16*travel);
  float warmth=exp(-dot(glow,glow))*(1.-smoothstep(.05,.405,t));
  vec3 lamp=vec3(1.,.706,.372);
  vec3 bead=lamp*.30*warmth+uTint*.042*exp(-abs(r-.956)*14.)*(1.-away);
  jar=mix(jar,skin,mouth);
  vec3 background=beyond*(1.-.43*approach)+vec3(.04,.019,.005)*approach;
  vec3 col=mix(background,jar,smoothstep(.025,.973,a));
  col+=bead+lamp*.48*warmth*exp(-dot(glow,glow)*4.);
  // 화면 가장자리까지 지난 순간부터 영상 원본과 같은 구도·색으로 놓는다.
  return mix(col,world,smoothstep(.815,.938,t));
}
`;

const hues={wave:0x8dbbc4,moss:0xbdcd74,blanket:0xf7a258,cloud:0xffdfb4,pool:0x94b9df};
export function glassUniforms(){
  return {tGlass:{value:null},uFlight:{value:new THREE.Vector4(1,1,64,0)},
    uGlass:{value:new THREE.Vector4(0,0,0,0)},uTint:{value:new THREE.Color()},uWorld:{value:16/9}};
}


// 2026-12-17 이 병과 맞는 촬영분만 미리 읽는다. 준비가 늦거나 절전 모드에서 영상이 막히면 기존 풍경으로 이어 간다.
export function createLens({root, U, gl, reduce, closeView, vC, ready, firstFrame}) {
  let current=null, closed=false;
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const limit=(job,ms)=>Promise.race([job,wait(ms).then(()=>false)]);
  function drop(){
    const job=current;if(!job)return;
    current=null;
    job.finish(false);
    job.texture.dispose();
    const v=job.v;
    v.onloadeddata=v.onerror=null;v.pause();v.removeAttribute('src');v.remove();v.load();
    U.tGlass.value=null;
  }
  function preload(id) {
    if (closed||!gl||reduce||navigator.connection?.saveData) return;
    if(current?.id===id)return current;
    drop();
    const v=document.createElement('video');
    v.muted=true;v.defaultMuted=true;v.playsInline=true;v.preload='auto';v.className='jsrc joptics';v.setAttribute('aria-hidden','true');
    root.insertBefore(v,vC);
    const texture=new THREE.VideoTexture(v);
    texture.minFilter=texture.magFilter=THREE.LinearFilter;texture.generateMipmaps=false;
    const job=current={v,texture,id};
    job.loaded=new Promise(finish=>{
      job.finish=finish;
      v.onloadeddata=()=>{
        if(current!==job||!v.videoWidth||!isFinite(v.duration))return finish(false);
        U.tGlass.value=texture;
        texture.needsUpdate=true;
        finish(true);
      };
      v.onerror=()=>finish(false);
      v.src='img/journey/neck_'+id+'.mp4';
      v.load();
    });
    return job;
  }
  async function cross(id,seal,fast) {
    const job=preload(id);
    if(!job || !await limit(job.loaded,174) || !ready() || fast() || current!==job)return false;
    const {v}=job;
    // 두 영상 모두 첫 프레임을 실제로 그릴 수 있을 때만 나아간다.
    vC.playbackRate=.58;
    v.playbackRate=1.08;
    if(!await limit(Promise.all([firstFrame(vC),firstFrame(v)]).then(a=>a.every(Boolean)),415)
        ||!ready()||current!==job){
      if(current===job){vC.pause();vC.playbackRate=1;v.pause();}
      return false;
    }
    const frames=64;
    const arm=()=> {
      const z=closeView.getBoundingClientRect();
      const x=(z.x+z.width*.46)/innerWidth,y=(z.y+z.height*.23172)/innerHeight;
      U.uGlass.value.set(x,y,z.width*(7/6)/innerHeight,1);
      U.uFlight.value.set(1/v.videoWidth,1/v.videoHeight,frames,seal.turn);
      U.uTint.value.setHex(hues[id]);
      U.uWorld.value=vC.videoWidth/Math.max(1,vC.videoHeight);
    };
    arm();root.classList.add('descending');
    const start=performance.now();
    let w=innerWidth,h=innerHeight;
    await new Promise(resolve=>{
      let last=0, recent=start;
      const check=now=>{
        if(current!==job || closed)return resolve();
        if(w!==innerWidth||h!==innerHeight){w=innerWidth;h=innerHeight;arm();}
        const r=v.currentTime/v.duration;
        if (r!==last || document.hidden){last=r;recent=now;}
        if(fast()){v.playbackRate=3.6;vC.playbackRate=4;}
        else {
          // 병목이 시야 가장자리를 스치는 곳에서만 전진을 완만하게 한다.
          const slow=THREE.MathUtils.smoothstep(r,.343,.647);
          const push=1.08-.295*slow+.218*THREE.MathUtils.smoothstep(r,.796,.944);
          if(Math.abs(v.playbackRate-push)>.028)v.playbackRate=push;
          const rate=.58+.42*THREE.MathUtils.smoothstep(r,.453,.942);
          if(Math.abs(vC.playbackRate-rate)>.028)vC.playbackRate=rate;
        }
        if(v.ended||v.error||vC.error||r>.945||now-recent>700||now-start>3730)return resolve();
        requestAnimationFrame(check);
      };
      requestAnimationFrame(check);
    });
    if(current!==job||closed)return false;
    v.pause();vC.playbackRate=fast()?4:1;
    return vC.readyState>=2&&!vC.error;
  }
  function dispose(){closed=true;drop();}
  return {preload, cross, dispose};
}
