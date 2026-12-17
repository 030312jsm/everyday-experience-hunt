// 2026-12-17. 병을 열면 시간과 장소도 옮겨 간다.
// 원본과 방향은 ../assets/env/숲과_바다.md. 방위각은 카메라가 아닌 월드 좌표.
// 배경은 먼 곳뿐이며, 모래/파도/풀잎/운해는 각각의 실시간 표면이다.
import * as THREE from 'three';

const photos = { moss:'grove', wave:'evening', cloud:'morning' };

export function atmosphere(kind, room) {
  const name=photos[kind], uniforms = { uPlace:{ value:null }, uHasPlace:{ value:0 } };
  // 가까운 곳을 만지는 동안에도 같은 창과 방향을 공유한다.
  const ready=name ? new THREE.TextureLoader().loadAsync(
    new URL('../assets/env/'+name+'.webp',import.meta.url).href
  ).then(texture=>{
    if (room.closed) { texture.dispose(); return null; }
    texture.colorSpace=THREE.SRGBColorSpace;
    texture.wrapS=THREE.RepeatWrapping;
    texture.name='mori-'+name;
    uniforms.uPlace.value=room.remember(texture);
    uniforms.uHasPlace.value=1;
    return texture;
  }).catch(()=>null) : null;
  return {uniforms,ready};
}

const angles = /* glsl */`
  uniform sampler2D uPlace;
  uniform float uHasPlace;
  const float invTau=.1591549431;
  float heading(vec3 d) { return atan(d.x,-d.z); }
  float latitude(float y) { return asin(clamp(y,-.999,.999))*.3183098862; }
`;

// 수면의 법선이 흔들릴 때 같은 하늘을 다른 방향으로 읽는다. 물 밑을 향한 광선은 수평선에 걸린다.
export const summerSea = angles + /* glsl */`
  vec3 july(vec3 d,float blur) {
    float h=max(d.y,0.);
    float x=heading(d);
    float az=.651+.137*atan((x-.154)*1.192);
    float height=.503+latitude(h)*1.04;
    vec3 c=texture2D(uPlace,vec2(az,height),blur).rgb;
    // 뒤의 건물, 항구 대신 멀리 남은 바다의 잔광을 쓴다.
    float coast=1.-smoothstep(.744,.798,az);
    vec3 dusk=mix(vec3(.71,.277,.13),vec3(.112,.16,.29),smoothstep(.0,.41,h));
    float sun=exp(-abs(x-.154)*6.8-abs(h-.036)*13.);
    c*=vec3(.721,.656,.722);
    c+=vec3(1.,.365,.092)*.42*sun;
    return mix(dusk,c,coast*uHasPlace);
  }
`;

// 안개가 낀 숲은 주변 밝기를 받아들이되 가까운 고사리와 이끼가 가장 진하게 남는다.
export const rainGrove=angles+ /* glsl */`
  vec3 grove(vec3 d,float blur) {
    float a=heading(d);
    vec2 uv=vec2(.842+a*invTau,.487+latitude(d.y)*1.32);
    vec3 photo=texture2D(uPlace,uv,blur).rgb;
    vec3 fog=mix(vec3(.072,.135,.092),vec3(.34,.48,.442),smoothstep(-.1,.33,d.y));
    vec3 trees=photo*vec3(.387,.599,.575)+vec3(.008,.022,.019);
    float gap=exp(-2.71*abs(a+.115)-3.13*abs(d.y-.146));
    trees+=vec3(.094,.118,.092)*gap;
    return mix(fog,trees,uHasPlace);
  }
`;

// 먼 하늘에 얇은 새벽 구름을 남긴다. 손 아래 구름은 깊이와 흐름을 계속 계산한다.
export const highAir=angles+ /* glsl */`
  vec3 morning(vec3 d,vec3 sky,vec3 key,float k) {
    float a=heading(d)-heading(key);
    float u=.679+.116*atan(a*1.37);
    float h=max(0.,d.y);
    vec3 high=texture2D(uPlace,vec2(u,.551+.72*latitude(h)),.12).rgb;
    float up=smoothstep(.018,.107,h);
    vec3 blue=mix(vec3(.065,.284,.715),vec3(.022,.131,.383),smoothstep(.064,.29,h));
    vec3 pearl=high*mix(vec3(.59,.26,.644),vec3(.92,.589,.616),k);
    float coral=smoothstep(.05,.43,high.r-high.g+.11*high.b);
    vec3 day=mix(blue,pearl,.17+.51*coral)*mix(.73,1.17,smoothstep(.17,.64,high.g));
    return mix(sky,day,up*uHasPlace*.911);
  }
`;

// 베개, 머리판과 이불 모두 한쪽에서 비스듬히 드는 같은 빛을 받는다.
// 원근과 천의 높낮이에 따라 빛이 꺾이고, 손이 남긴 살구빛은 이 빛과 따로 계산한다.
export const roomLight=/* glsl */`
  float softLight(vec3 p) {
    float u=p.x*.78+.31*p.z+.95*p.y;
    float v=p.x-.42*p.y;
    float pane=smoothstep(-1.32,-.46,v)*(1.-smoothstep(.22,1.21,v));
    float edge=smoothstep(-.74,-.56,u)*(1.-smoothstep(-.15,.076,u));
    float slat=1.-.61*exp(-pow(abs(u+.377)*19.,2.));
    return max(.0,pane*(.06+.94*edge*slat));
  }
`;
