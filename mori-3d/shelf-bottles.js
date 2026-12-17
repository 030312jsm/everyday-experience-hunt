// 2026-12-17 진열장에서 손까지 같은 병을 쓴다. 수업자료/제작/jars의 Cycles 원본과
// 같은 단면을 돌리고 같은 카메라로 결을 입힌다. 병, 마개, 종이는 각각 깊이를 가진다.
import * as THREE from 'three';
import { tagOf } from './memory.js';

// glass.py의 단위는 10cm. 입구·세 겹의 노끈·어깨·유리굽에 꼭 필요한 고리만 남긴다.
const glass = [
  [.001,.048],[.51,.041],[.65,.009],[.68,.003],[.704,.004],[.727,.013],
  [.743,.028],[.752,.05],[.756,.079],[.756,.118],[.752,.202],[.75,.57],
  [.75,.86],[.751,1.17],[.751,1.445],[.749,1.529],[.741,1.592],
  [.731,1.62],[.713,1.653],[.693,1.68],[.644,1.723],[.613,1.768],[.606,1.794],
  [.626,1.801],[.649,1.818],[.652,1.843],[.644,1.867],[.659,1.885],
  [.659,1.921],[.651,1.941],[.647,1.967],[.609,1.991],[.636,1.996],
  [.647,2.003],[.653,2.033],[.653,2.084],[.642,2.113],[.615,2.124],[.54,2.124],[.536,2.085]
];
const cap = [
  [.501,2.092],[.523,2.114],[.535,2.127],[.558,2.131],[.564,2.137],
  [.579,2.311],[.58,2.329],[.576,2.345],[.568,2.353],[.55,2.356],[.501,2.357],[.001,2.357]
];
const spin = rings=>new THREE.LatheGeometry(rings.map(([r,h])=>new THREE.Vector2(.1*r,.1*h)),88);

// 병을 원통으로 펴서 감으면 매듭이 늘어난다. 183mm 원본으로 되비추되,
// 시선이 옆으로 갈 때 유리 속의 얕은 층과 표면의 반사는 조금씩 다르게 움직인다.
const vertexShader = /* glsl */`
  varying vec3 vP, vEye, vN;
  varying vec2 vUv;
  void main(){
    vP=position; vN=normal; vUv=uv;
    mat3 axis=mat3(modelMatrix);
    vec3 r=cameraPosition-modelMatrix[3].xyz;
    vEye=vec3(dot(r,axis[0]),dot(r,axis[1]),dot(r,axis[2]))/dot(axis[1],axis[1]);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`;
const fragmentShader = /* glsl */`
  uniform sampler2D printMap;
  uniform float paper, exposure, air;
  varying vec3 vP, vEye, vN;
  varying vec2 vUv;
  // 원본은 이미 인화된 색이다. 가게에서 다시 AgX를 거치기 전에 장면의 밝기로 돌린다.
  vec3 toScene(vec3 col){
    vec3 c=clamp(col-.5,vec3(-.478),vec3(.458));
    vec3 e=exp2(-2.812+c*(7.388+c*(.37+c*13.576)));
    float grey=dot(e,vec3(.26,.65,.09));
    return max(vec3(.002),mix(vec3(grey),e,1.164));
  }
  void main(){
    vec3 V=normalize(vEye-vP);
    if(paper>.5){
      vec4 s=texture2D(printMap,vUv);
      if(s.a<.43)discard;
      float light=(.931+.069*V.z)*(.92+.08*vUv.y);
      gl_FragColor=vec4(toScene(s.rgb)*light*exposure,1.);
      return;
    }
    vec2 axis=normalize(vEye.xz+vec2(0.,.00001));
    float side=dot(vP.xz,vec2(axis.y,-axis.x));
    float front=dot(vP.xz,axis);
    float h=vP.y-.1259;
    float d=1.03734-front*.9881-h*.15375;
    vec2 at=vec2(.46,.5)+vec2(side,(h*.9881-front*.15375)*.638298)*5.08333/d;
    float center=1.-smoothstep(.046,.073,abs(side));
    float body=smoothstep(.006,.03,vP.y)*(1.-smoothstep(.147,.17,vP.y));
    at.x+=axis.x*center*(.062*body+.028);
    at.y+=clamp((vEye.y-.126)/max(.42,length(vEye.xz))-.155,-.27,.26)*body*.056;
    // 소수점 오차로 얇은 유리 끝이 사진 바깥을 읽지 않게 가장자리 두 화소만 안쪽을 본다.
    vec2 probe=vec2(.46,.5)+(at-vec2(.46,.5))*vec2(.992,.995);
    vec4 sample0=texture2D(printMap,probe);
    if(sample0.a<.95){
      vec2 inner=vec2(.46,.5)+(probe-vec2(.46,.5))*.966;
      sample0=mix(texture2D(printMap,inner),sample0,sample0.a);
    }
    vec3 base=sample0.rgb;
    float backLight=air*(1.-smoothstep(.125,.176,vP.y))*
      smoothstep(.058,.127,vP.y)*(.57+.43*center);
    base+=vec3(.034,.024,.012)*backLight;
    base*=.46+.54*smoothstep(.0,.015,vP.y);
    // 매듭에서 내려온 종이가 유리에 던지는 짧은 그림자.
    vec2 q=abs(vec2(vP.x-.024,vP.y-.129));
    float shade=(1.-smoothstep(.026,.037,q.x))*(1.-smoothstep(.032,.048,q.y))*smoothstep(.018,.056,vP.z);
    base*=1.-.198*shade;
    vec3 radiance=toScene(base);
    float edge=pow(1.-max(0.,dot(normalize(vN),V)),3.);
    float wall=1.-smoothstep(.16,.181,vP.y);
    float rim=pow(max(0.,1.-abs(side+.051+.018*axis.x)*35.),7.);
    float glint=edge*(.0038+.006*wall)+rim*.048*body*smoothstep(.03,.088,vP.y);
    radiance+=vec3(.91,.79,.64)*glint;
    gl_FragColor=vec4(radiance*exposure,1.);
  }`;

function ink(map,exposure,air=0,paper=false) {
  return new THREE.ShaderMaterial({vertexShader,fragmentShader,side:paper ? THREE.DoubleSide:THREE.FrontSide,
    uniforms:{printMap:{value:map},exposure,air:{value:air},paper:{value:+paper}}});
}

// 2026-12-17 종이 윗구멍에 원점을 두면 유리병을 들었다 놓아도 매듭은 같은 자리에 걸린다.
function ticket(){
  const g=new THREE.PlaneGeometry(.0597,.0756,10,5).translate(0,-.0305,0);
  const p=g.attributes.position;
  for(let i=0;i<p.count;i++){
    const u=p.getX(i)/.02985;
    p.setZ(i,-.0036*u*u+.00048*Math.sin(3*u)*(1.-p.getY(i)*11.));
  }
  g.computeVertexNormals();
  return g;
}

function sheet(width,height){
  const c=document.createElement('canvas'); c.width=width;c.height=height;
  const ctx=c.getContext('2d');
  if(!ctx)return null;
  ctx.imageSmoothingQuality='high';
  const map=new THREE.CanvasTexture(c);
  // 두 겹의 렌더는 이미 인화된 sRGB로 읽고, 조명 변환은 위에서 한 번만 한다.
  map.anisotropy=2;
  return {map,ctx};
}
function letter(t,stock,no,title){
  const {ctx,map}=t, w=ctx.canvas.width,h=ctx.canvas.height;
  ctx.clearRect(0,0,w,h);
  ctx.drawImage(stock,0,0,w,h);
  ctx.fillStyle='#462915'; ctx.textAlign='center';ctx.textBaseline='middle';
  const size=title ? w*(title.length>10 ? .146 : .16) : w*.22;
  ctx.font='500 '+size+'px '+(title ? '"Hahmlet",serif':'"Bodoni Moda",Georgia,serif');
  const lines=[];
  let row='';
  for(const word of title.split(/(\s+)/u)){
    if(row && ctx.measureText(row+word).width>.812*w){lines.push(row.trim());row='';}
    for(const c of word.trimStart() || (row ? ' ' : '')){
      if(ctx.measureText(row+c).width>.82*w){lines.push(row.trim());row='';}
      row+=c;
    }
  }
  if(row.trim())lines.push(row.trim());
  if(!title)lines.push('No. '+no);
  const lead=Math.min(1.4*size,h*.71/Math.max(1,lines.length-1));
  lines.forEach((l,i)=>ctx.fillText(l,.5*w,.556*h+(i-(lines.length-1)/2)*lead,w*.86));
  map.needsUpdate=true;
}

// 2026-12-17 손 안에서 쓰는 두 장을 다시 요청하지 않는다. 준비가 끝나기 전까지는
// 원래 유리 모형을 유지한다. 촉감 장면과 예전의 받침은 계속 원래 모형을 쓴다.
export function bottleSet(jars,kinds){
  const body=spin(glass),lid=spin(cap),card=ticket();
  const stock=new Image();stock.decoding='async';
  const items=jars.map((j,k)=>{
    if(!k)return null;
    const exposure={value:1},shell=new THREE.Group();
    const original=j.g.children.map(mesh=>[mesh,mesh.visible]);
    const coat=ink(null,exposure,[0,.7,0,0,1,.92][k]);
    const face=ink(null,exposure,0,true);
    const flask=new THREE.Mesh(body,coat), plug=new THREE.Mesh(lid,coat);
    const tag=new THREE.Mesh(card,face);
    tag.position.set(.0257,.1645,.0806);
    tag.rotation.set(.029,.12,-.0698,'YXZ');
    shell.add(flask,plug,tag);
    shell.name='mori '+kinds[k].no;
    for(const obj of shell.children){obj.userData.kind=k;obj.castShadow=true;}
    // 마지막 precompile이 유리와 종이를 모두 미리 그린다. 첫 화면부터는 update가 준비 여부를 본다.
    j.g.add(shell);
    j.shell=shell;
    j.knot=tag.position;
    return {j,k,exposure,shell,original,tag,face,coat,ready:false,title:null};
  }).slice(1);
  const selected=key=>items[key-1];
  function updateLabel(item) {
    const title=tagOf(item.id);
    if(title===item.title)return;
    letter(item.note,stock,kinds[item.k].no,title);
    item.title=title;
  }
  function prime(k,id,low,top) {
    const item=selected(k);
    if (!item || item.ready) return;
    return item.loading ??= prepare(item,id,low,top);
  }
  async function prepare(item,id,low,top) {
    try{
      if (!stock.src) stock.src='img/journey/jar_paper.webp';
      await Promise.all([low.decode(),top.decode(),stock.decode()]);
      const image=sheet(600,940),note=sheet(256,328);
      if (!image || !note) return;
      const {ctx,map}=image;
      ctx.drawImage(top,0,0,600,940);
      ctx.drawImage(low,0,0,600,940);
      item.coat.uniforms.printMap.value=map;
      item.face.uniforms.printMap.value=note.map;
      item.id=id;item.note=note;
      updateLabel(item);
      item.ready=true;
      document.fonts.ready.then(()=>{item.title=null;updateLabel(item);});
    }catch{ /* 2026-12-17 원본 하나가 늦거나 없어도 원래 병을 집을 수 있다. */ }
    finally{item.loading=null;}
  }
  function update(enabled,lit,focus) {
    for (const it of items) {
      const on=enabled&&it.ready;
      if (on!==it.shown) {
        it.shown=on;
        it.shell.visible=on;
        for(const [m,was]of it.original)m.visible=!on&&was;
      }
      if (!on) continue;
      updateLabel(it);
      const {k,j}=it;
      const flight=THREE.MathUtils.smoothstep(j.g.position.z-j.home.z,.01,.12);
      const light=.62+.38*lit[k]+.18*focus[k];
      it.exposure.value=THREE.MathUtils.lerp(light,1.04,flight);
      it.tag.rotation.z=-.0698+(j.label.rotation.z-it.rest)*(1.-flight);
    }
  }
  for (const item of items) item.rest=item.j.label.rotation.z;
  // 2026-12-17 손님이 남긴 이름은 편지를 다 읽은 뒤 바뀔 수도 있다. 그 자리에서 종이만 다시 쓴다.
  function miniature(k,onReady) {
    const item=selected(k);
    if(!item?.ready) {
      // 복귀가 이미지 해독보다 빠른 경우에도 원탁의 같은 받침과 자세를 유지한다.
      if(onReady) item?.loading?.then(()=>{ if(item.ready) onReady(miniature(k)); });
      return null;
    }
    updateLabel(item);
    const copy=item.shell.clone();
    copy.visible=true;
    return copy;
  }
  return {prime,update,miniature};
}
