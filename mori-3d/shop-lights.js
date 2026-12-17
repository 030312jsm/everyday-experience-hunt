// 2026-12-17 가게를 열 때 실제 등과 그 빛이 닿는 재질을 함께 켠다.
// 간판, 천 갓, 찻잔 위 등, 문턱 / 벽등, 앞 유백등, 안쪽 유백등, 선반 순서.
import * as THREE from 'three';
const street={value:new THREE.Vector4(1,1,1,1)};
const room={value:new THREE.Vector4(1,1,1,1)};
export const circuit={sign:0, linen:1, tea:2, entry:3, wall:4, near:5, far:6, shelf:7};
const letters={value:new Float32Array([1,1,1,1,1])};
const levels=Array(8).fill(1);
const loads=levels.map(()=>[]);
const {smoothstep:ramp,lerp}=THREE.MathUtils;
let armed=false, start=null;
export function openShop() { armed=true; }
// 광원과 같은 색을 돌려 쓰는 재질이 있으므로 원래 색을 보존해 둔다.
export function connect(id,target,key='intensity',rest=0) {
  const power=target[key];
  const tint=key==='emissiveIntensity' ? target.emissive : key==='color' || key==='intensity' ? target.color:null;
  const hot=tint?.clone();
  loads[id].push(level=>{
    const value=lerp(rest,1,level);
    // 불이 약할 때는 호박색이 먼저 남고, 밝아질수록 원래 유백색이 된다.
    if(hot) tint.setRGB(hot.r,hot.g*(.48+.52*level),hot.b*(.24+.76*level));
    if(key==='color') tint.multiplyScalar(value);
    else target[key]=power*value;
  });
}
export function bindLights(shader) {
  shader.uniforms.uFrontLights=street;
  shader.uniforms.uShopLights=room;
  shader.fragmentShader='uniform vec4 uFrontLights, uShopLights;\n'+shader.fragmentShader;
}
// 2026-12-17 첫 프레임이 그려질 때부터 잰다. 문을 바로 밀면 거리와 문 각도가 나머지 점등을 이끈다.
// 감속, 빠른 입장, 옆을 둘러보고 돌아올 때에도 이미 켠 등은 꺼지지 않는다.
export function switchOn(z,door,quiet) {
  if (!armed) return;
  const now=performance.now();
  const first=start===null;
  // 첫 방문에는 로고 뒤에서 시작한 간판과 창가의 점등 시간을 이어받는다.
  if(first) start=window.moriDoor?.lightStart ?? now;
  const t=quiet ? 10 : (now-start)*.001;
  const step=quiet ? 1 : ramp(13.1-z,0,3.45);
  const push=ramp(door,0,1.13);
  const path=quiet ? 0:z;
  const set=(id,value)=>{
    const v=first || id===circuit.entry ? value : Math.max(levels[id],value);
    if(v===levels[id]) return;
    levels[id]=v;
    for(const apply of loads[id])apply(v);
  };
  const {sign,linen,tea,entry,wall,near,far,shelf}=circuit;
  // 손님이 문을 일찍 열어도 글자가 화면 위로 나가기 전에 점까지 켠다.
  const panel=Math.max(t,.35+step*2.38);
  for (let i=0;i<5;i++) {
    const delay=.514+.153*i;
    letters.value[i]=ramp(panel,delay,delay+(i===4 ? .185 : .238));
  }
  set(sign,Math.max(ramp(t,.965,1.622),ramp(step,.324,.81)));
  set(linen,Math.max(ramp(t,1.303,1.974),ramp(step,.18,.73)));
  set(tea,Math.max(ramp(t,1.698,2.384),ramp(step,.43,.98)));
  // 문이 살짝 열렸다 닫히면 문턱까지 새던 빛만 걷힌다. 불을 켠 실내는 그대로 둔다.
  set(entry,quiet?1:lerp(Math.max(.41*ramp(t,1.984,2.606),.54*step),1,push));
  set(near,ramp(5.61-path,0,.93));
  set(far,ramp(5.06-path,0,.88));
  set(wall,ramp(4.41-path,0,.78));
  set(shelf,ramp(4.42-path,0,1.06));
  street.value.fromArray(levels);
  room.value.fromArray(levels,4);
  if (path<=3.36) armed=false;
}
export const power=id=>levels[id];

// 2026-12-17 전광판. 네 글자와 점은 한 메시로 유지한다. 앞쪽 확산판, 어두운 금속 옆면,
// 벽에서 33mm 띄운 획 뒤의 번짐이 같은 전원을 공유한다. 꺼진 뒤에도 윤곽과 실제 받침 그림자는 남는다.
export function lightSign(sign) {
  const m=sign.material;
  m.onBeforeCompile=sh=>{
    sh.uniforms.uLetter=letters;
    sh.vertexShader='uniform float uLetter[5]; varying float vLamp;\n'+
      sh.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vLamp=position.x<-.19 ? uLetter[0] : position.x<.145 ? uLetter[1]
          : position.x<.36 ? uLetter[2] : position.y<.298 ? uLetter[3] : uLetter[4];
      `);
    sh.fragmentShader='varying float vLamp;\n'+sh.fragmentShader.replace('#include <opaque_fragment>',`
      float normalZ=inverseTransformDirection(normal,viewMatrix).z;
      float face=smoothstep(.04,.74,normalZ);
      vec3 edge=max(vec3(.0),outgoingLight-totalEmissiveRadiance);
      vec3 ivory=mix(vec3(1.,.38,.081),vec3(1.,.817,.554),vLamp);
      outgoingLight=edge*(.071+.24*face)+vec3(.018,.015,.012)
                     +ivory*(.426+3.963*face)*vLamp;
      #include <opaque_fragment>
    `);
  };
  m.customProgramCacheKey=()=>'mori-front-letter';
  // 실제 글자와 같은 좌표계에서 획과 벽의 거리를 잰다. 간판의 자리가 움직여도 배광은 획에 고정된다.
  const mat=new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
    uniforms:{uLetter:letters},
    vertexShader:`varying vec2 p;
      void main(){
        p=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec2 p;
      uniform float uLetter[5];
      float stem(float x){return length(vec2(p.x-x,p.y-clamp(p.y,0.,.245)));}
      float arch(float x){
        vec2 v=p-vec2(x+.085,.16);
        return abs(length(vec2(v.x,max(v.y,0.)))-.085)+max(0.,-v.y);
      }
      float beam(float d){
        float r=max(0.,d-.009);
        return 0.17*exp(-r*r*396.)+0.055*exp(-r*r*84.);
      }
      void main(){
        float m=min(min(stem(-.57),stem(-.4)),min(arch(-.57),arch(-.4)));
        m=min(m,length(vec2(p.x+.23,p.y-clamp(p.y,0.,.16))));
        float o=abs(length(p-vec2(-.023,.122))-.122);
        float r=min(stem(.18),length(p-vec2(clamp(p.x,.235,.315),.241)));
        float dotI=length(p-vec2(.405,.338));
        float light=beam(m)*uLetter[0]+beam(o)*uLetter[1]+beam(r)*uLetter[2]+
          beam(stem(.405))*uLetter[3]+beam(dotI)*.575*uLetter[4];
        gl_FragColor=vec4(light*vec3(.902,.48,.219),1.);
      }`
  });
  const raised=new THREE.Mesh(new THREE.PlaneGeometry(1.82,1.08).translate(-.08,.16,0),mat);
  raised.position.copy(sign.position);raised.position.z-=.031;
  raised.scale.copy(sign.scale);
  return raised;
}
