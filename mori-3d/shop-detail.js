// 2026-12-15 실제 가게의 면에만 간접광을 입힘. 카메라·문·병·선반은 그대로 움직임.
// 좌표는 x 좌우, y 높이, z 깊이의 미터 단위. 각 면의 투영 방향과 빛 지도에서 차지하는 픽셀.
import * as THREE from 'three';
import { bindLights, circuit, connect } from './shop-lights.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const planes = {"floor": ["xz", -5, 5, -6, 4, 8, 8, 1024, 1024],
  "ceiling": ["xz", -5, 5, -6, 4, 1048, 8, 618, 618],
  "counter": ["xz", -1.94, 1.94, -3.14, 0.74, 1682, 8, 608, 608],
  "west": ["zy", -6, 4, 0, 3.14, 1048, 642, 1228, 384],
  "street": ["xz", -6.25, 6.25, 4.03, 8.87, 8, 1048, 1256, 486],
  "east": ["zy", -6, 4, 0, 3.14, 1278, 1048, 1012, 318],
  "fascia": ["xy", -4.5, 4.05, 3.45, 5.2, 8, 1552, 1256, 257],
  "threshold": ["xz", -4.51, 4.16, 4.27, 4.73, 8, 1825, 1256, 69],
  "header": ["xy", -4.5, 4.05, 3.14, 3.45, 8, 1910, 1256, 54],
  "step": ["xz", -5.61, 4.16, 4.69, 5.14, 8, 1980, 1256, 60],
  "niche": ["xy", -3.86, -1.54, 0, 3.15, 1280, 1382, 320, 452],
  "atelier": ["xy", 0.6, 3.54, 0, 3.15, 1616, 1382, 424, 452],
  "jamb": ["xy", -0.52, 0.2, 0.16, 3.45, 2056, 1382, 128, 628],
  "cupboard": ["xy", 1.25, 2.35, 0.095, 1.15, 1280, 1850, 182, 184],
  "alcove": ["xy", 0.91, 3.28, 0.6, 2.52, 1478, 1850, 212, 184],
  "niche_top": ["xz", -3.75, -1.85, 2.56, 2.96, 1706, 1850, 266, 61],
  "cupboard_top": ["xz", 1.2, 2.4, 2.7, 3.33, 1706, 1927, 266, 99],
  "jamb2": ["xy", 3.35, 4, 0.16, 3.45, 2202, 1382, 88, 628]};

function lightAt(key) {
  const [axes, l, r, b, t, x, y, w, h] = planes[key];
  const offset = `vec2(${l},${b})`, box = `vec2(${r - l},${t - b})`;
  return `lightField((pt.${axes}-${offset})/${box},vec4(${x},${y},${w},${h}))`;
}

// 2026-12-15 조명 지도는 선형 밝기를 1/4로 담은 sRGB. 타일 사이로 엉뚱한 방의 불빛이 새지 않게 모서리에서 반 픽셀 안으로.
const field = `uniform sampler2D uRoomLight;
varying vec3 vRoomPoint;
vec3 lightField(vec2 p,vec4 bounds){
  vec2 a=bounds.xy + clamp(p*bounds.zw, vec2(.75), bounds.zw-.75);
  return 4.*texture2D(uRoomLight,a/vec2(2304.,2048.)).rgb;
}
`;

// 2026-12-15 기존 재질의 나뭇결과 미장, 상판 반사를 유지하면서 빛만 보태기 위해 마지막 색 계산에 이어 붙임.
export async function finishSurfaces(shop) {
  const texture = await new THREE.TextureLoader().loadAsync(new URL('./assets/models/shop_bounce.webp', import.meta.url).href).catch(() => null);
  if (!texture) return;
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 6;
  const installed = new Set();
  function attach(material, tag, operation) {
    if (installed.has(material)) return;
    installed.add(material);
    const original = material.onBeforeCompile.bind(material);
    const oldKey = material.customProgramCacheKey();
    material.onBeforeCompile = (sh,renderer) => {
      original(sh,renderer);
      bindLights(sh);
      sh.uniforms.uRoomLight = { value: texture };
      sh.vertexShader = 'varying vec3 vRoomPoint;\n'+sh.vertexShader.replace('#include <project_vertex>',
        'vRoomPoint=(modelMatrix*vec4(transformed,1.)).xyz;\n#include <project_vertex>');
      sh.fragmentShader = field + sh.fragmentShader.replace('#include <opaque_fragment>',`{
        // 2026-12-17 실내 전구와 창가의 등은 각각 자기 자리의 간접광만 올린다.
        vec3 pt=vRoomPoint;
        vec3 pigment=diffuseColor.rgb;
        vec3 spec=reflectedLight.directSpecular+reflectedLight.indirectSpecular;
        vec3 faceN=inverseTransformDirection(normal,viewMatrix);
        `+operation+'}\n#include <opaque_fragment>');
    };
    material.customProgramCacheKey = () => oldKey+'-bounce-'+tag;
    material.needsUpdate = true;
  }
  const lit = lightAt;
  const finish = {
    // 2026-12-15 아래 가려진 곳에도 벽과 마루에서 돌아오는 소량의 빛만 남김.
    'Floor boards': `
       vec3 bounced=max(`+lit('floor')+`,vec3(.018,.011,.007));
       vec3 dry=clamp(pigment,vec3(.018),vec3(.82))*bounced*vec3(.575,.592,.628);
       outgoingLight=mix(outgoingLight,dry+spec*.31,.67);
       vec3 reflectedRay=reflect(normalize(pt-cameraPosition),faceN);
       vec2 line=pt.xz+reflectedRay.xz*2.52/max(.18,reflectedRay.y)-vec2(-2.36,-.5);
       float sheen=exp(-dot(line*vec2(.62,.3),line*vec2(.62,.3)));
       outgoingLight+=vec3(.059,.033,.013)*sheen*clamp(bounced.r,.0,.87);
       float gap=max(.0,length(pt.xz-vec2(0.,-1.2))-1.775);
       outgoingLight*=.427+.573*smoothstep(.0,.683,gap);
       float perimeter=min(5.-abs(pt.x),6.+pt.z);
       float halo=exp(-dot(line*vec2(.93,.36),line*vec2(.93,.36)));
       outgoingLight*=.738+.421*smoothstep(-.075,1.13,perimeter);
       outgoingLight+=vec3(.073,.042,.018)*halo*clamp(pigment.r*4.87,.16,1.);
       float floorGlow=mix(uShopLights.z,uShopLights.y,smoothstep(-3.,.5,pt.z));
       outgoingLight*=.197+.803*max(floorGlow,.54*uFrontLights.w*smoothstep(.38,3.37,pt.z));

    `,
    'Ceiling plaster': `
       vec3 bounced=`+lit('ceiling')+`;
       vec3 ivory=vec3(.718,.631,.501)*clamp(pigment/vec3(3.45,2.98,2.09),.7,1.42);
       outgoingLight=mix(outgoingLight,ivory*bounced*1.04+spec*.12,.619);
       // 같은 위치에 매달린 전등에서 천장으로 되돌아오는 빛. 보와 선반에 가까운 곳은 가려진다.
       vec2 a=pt.xz-vec2(-2.36,-.5),b=pt.xz-vec2(-2.38,-2.2),c=pt.xz-vec2(.95,-2.6),d=pt.xz-vec2(2.6,.6);
       float shafts=uShopLights.y*(exp(-dot(a,a)*1.56)+exp(-dot(d,d)*1.67))+
                    uShopLights.z*(exp(-dot(b,b)*1.59)+exp(-dot(c,c)*1.9));
       outgoingLight*=.196+.804*mix(uShopLights.z,uShopLights.y,smoothstep(-2.84,.46,pt.z));
       float upperEdge=min(5.-abs(pt.x),pt.z+6.);
       outgoingLight=outgoingLight*(.531+.344*shafts)*(.59+.41*smoothstep(.04,.76,upperEdge));
       outgoingLight+=vec3(.308,.174,.092)*shafts;

    `,
    'Basalt and shell terrazzo': `
       vec2 p=pt.xz+vec2(0.,1.2);
       vec3 irradiance=`+lit('counter')+`;
       float penumbra=smoothstep(.506,.557,length(p))*smoothstep(.77,.998,faceN.y);
       vec3 toned=pigment*irradiance*vec3(.704,.759,.893);
       outgoingLight=mix(outgoingLight,toned+spec*.378,.373*penumbra);
       outgoingLight*=.72+.28*smoothstep(.984,1.049,pt.y);
       outgoingLight*=.249+.751*mix(uShopLights.z,uShopLights.y,smoothstep(-2.84,.35,pt.z));
    `,
    'Satin fascia': `
       vec3 irradiance=`+lit('fascia')+`;
       float crown=smoothstep(.22,.82,faceN.z);
       vec3 grazing=vec3(.19,.169,.132)*irradiance*clamp(.51+pigment*vec3(1.72,1.8,1.98),.78,1.24);
       // 2026-12-16 가로로 긴 등갓에서 간판을 비추는 폭과 그 옆 시멘트 면의 하늘빛을 분리한다.
       float chiefX=max(abs(pt.x+.863)-.392,.0),chiefY=4.907-pt.y;
       float beam=exp(-chiefX*chiefX*1.03-chiefY*chiefY*1.02);
       vec3 edgeLight=vec3(.006,.008,.01)*smoothstep(.58,2.02,abs(pt.x+.863));
       outgoingLight=mix(outgoingLight,grazing+.17*spec,(.17+.50*uFrontLights.x)*crown);
       // 2026-12-16 도장면은 등 아래에서만 밝다. 간판 외곽에 남는 하늘빛은 차갑게.
       float reveal = exp(-abs(pt.x+.869)*.56);
       outgoingLight *= .565+.401*reveal;
       outgoingLight*=1.-.64*(1.-uFrontLights.x)*reveal;
       outgoingLight+=crown*(beam*vec3(.116,.082,.043)*uFrontLights.x+edgeLight*.651);
       // 전면 발광 글자 뒤판에 과한 간판등 반사가 겹치지 않게 아래로 갈수록 감쇠한다.
       float under=(1.-smoothstep(.396,1.739,abs(pt.x+.869)));
       float baffle=mix(.627*reveal,0.75*under,uFrontLights.x);
       outgoingLight*=1.-baffle*crown*(1.-smoothstep(4.41,4.99,pt.y));
       outgoingLight*=.84+.16*smoothstep(.04,.62,abs(pt.y-3.47));
       outgoingLight*=.59+.41*smoothstep(3.435,3.563,pt.y);
       outgoingLight*=.49+.51*smoothstep(-.88,.035,faceN.y);
    `,
    'Recessed header': `outgoingLight=mix(.53*outgoingLight,`+lit('header')+`*pigment*.72,.63);`,
    'Shop jamb': `
       vec3 reflected=pt.x<1.?`+lit('jamb')+' : '+lit('jamb2')+`;
       float shelter=.55+.45*smoothstep(0.,.68,3.43-pt.y);
       outgoingLight=mix(outgoingLight,reflected*pigment*.56+spec*.25,.45)*shelter;
       float returnEdge=exp(-8.7*min(abs(pt.x+.51),abs(pt.x-.44)));
       outgoingLight*=.999-.181*returnEdge;
       outgoingLight*=.61+.39*max(uFrontLights.z,.89*uFrontLights.w);
    `,
    'Window niche': `
       vec3 shadows=`+lit('niche')+`;
       outgoingLight=mix(outgoingLight*.29,shadows*vec3(.265,.107,.036)+.059*spec,.793);
       // 2026-12-16 갓 윗면·아랫면을 통과한 빛이 안쪽 벽을 따라 퍼진다.
       vec2 flame = pt.xy-vec2(-3.111,1.42);
       vec2 rim = flame / vec2(.293+.196*max(flame.y,.0),.583);
       float plume=exp(-dot(rim,rim))*smoothstep(.04,.29,abs(flame.y));
       outgoingLight+=vec3(.045,.017,.003)*plume*smoothstep(1.149,1.245,pt.y);
       outgoingLight*=mix(vec3(.106,.139,.176),vec3(1.),uFrontLights.y);
    `,
    'Niche stone': `
       vec3 irradiance=`+lit('niche_top')+`;
       outgoingLight=mix(.40*outgoingLight,irradiance*pigment*.61,.77*smoothstep(.33,.89,faceN.y));
       outgoingLight*=.18+.82*uFrontLights.y;
    `,
    'Window return': `
       vec3 wall=`+lit('atelier')+`;
       outgoingLight=mix(outgoingLight,min(wall,vec3(.28,.222,.17))*pigment*.795+.22*spec,.48*smoothstep(.6,.98,faceN.z));
       vec2 reach=(pt.xy-vec2(2.01,1.528))*vec2(1.17,1.23);
       outgoingLight+=vec3(.152,.079,.034)*exp(-dot(reach,reach))*(1.-smoothstep(1.8,2.33,pt.y));
       outgoingLight*=.121+.879*uFrontLights.z;
    `,
    'Workroom': `
       vec3 bounce=`+lit('alcove')+`;
       // 2026-12-16 안쪽 작업등은 청회색, 찻잔 쪽은 전구색. 창 전체에서 빛이 나지 않게 위와 옆의 틀과 약장에 가려지는 정도를 계산.
       vec3 fieldBlue=clamp(bounce*vec3(.874,1.238,1.575),vec3(.064,.098,.137),vec3(.462,.637,.868));
       float openSky=.53+.47*exp(-dot((pt.xy-vec2(2.12,2.2))*vec2(.78,1.6),(pt.xy-vec2(2.12,2.2))*vec2(.78,1.6)));
       float cupboard=1.-.43*smoothstep(2.1,2.36,pt.x)*(1.-smoothstep(1.57,2.02,pt.y));
       float notch=1.-.44*exp(-abs(pt.y-1.699)*7.)*(1.-smoothstep(2.16,2.38,pt.x));
       outgoingLight=mix(outgoingLight*vec3(.541,.598,.648),fieldBlue,.67*smoothstep(.6,.96,faceN.z))*openSky*1.089;
       // 작업등이 꺼진 뒤에도 창밖의 푸른 빛은 남지만, 조리대 뒷벽은 선반 아래에서 어두워진다.
       outgoingLight*=mix(.071+.043*openSky,1.,uFrontLights.z);
       vec2 throwXY=(pt.xy-vec2(2.164,1.913))*vec2(1.924,2.76);
       float spill=uFrontLights.z*exp(-dot(throwXY,throwXY))*(1.-.75*smoothstep(2.,2.34,pt.y));
       float mullion=1.-.41*exp(-29.*abs(pt.x-2.228))*(1.-smoothstep(1.46,2.13,pt.y));
       outgoingLight=(outgoingLight+vec3(.165,.094,.043)*spill*mullion)*cupboard*notch;
    `,
    'Front oak': `
       vec3 litOak=`+lit('cupboard')+`;
       float door=smoothstep(3.29,3.304,pt.z)*smoothstep(.6,.95,faceN.z);
       outgoingLight=mix(outgoingLight,pigment*litOak*1.14+spec*.18,.66*door);
       outgoingLight*=.181+.819*uFrontLights.z;
    `,
    'Display stone': `
       vec3 shadow=`+lit('cupboard_top')+`;
       outgoingLight=mix(outgoingLight,shadow*pigment*.54+.46*spec,.46*smoothstep(.36,.9,faceN.y));
       float ledge=smoothstep(.0,.034,abs(pt.x-1.56))*smoothstep(.0,.034,abs(pt.z-3.266));
       outgoingLight*=(.71+.29*ledge)*(.255+.745*uFrontLights.z);
    `,
    'Plinth stone': `
       vec3 incoming=pt.y>.12?`+lit('threshold')+' : '+lit('step')+`;
       float tread=smoothstep(.25,.83,faceN.y)*(1.-smoothstep(.182,.3,pt.y));
       outgoingLight=mix(outgoingLight*.695,pigment*incoming*1.415+spec*.2,.74*tread);
       outgoingLight*=.56+.44*smoothstep(.005,.108,min(abs(pt.y+.14),abs(pt.y-.032)));
       vec2 treadP=pt.xz-vec2(-1.027,4.284);
       float rubberEdge=max(abs(treadP.x)-.611,abs(treadP.y)-.135);
       outgoingLight*=1.-.48*exp(-abs(rubberEdge)*93.)*tread*smoothstep(.15,.17,pt.y);
       vec2 beam=(treadP+vec2(.023,-.44))*vec2(1.79,1.);
       // 2026-12-17 안으로 미는 문의 손잡이 쪽에서 시작해 경첩 쪽으로 열리는 작은 빛의 쐐기.
       float gap=smoothstep(.54,1.,uFrontLights.w);
       float widen=.083+.175*max(0.,pt.z-4.25);
       float hinge=smoothstep(.39-gap*1.05-widen,.39-gap*1.05+widen,treadP.x);
       float jamb=1.-smoothstep(.49-widen,.49+widen,treadP.x);
       float slit=gap*jamb*hinge*tread;
       outgoingLight+=pigment*vec3(.89,.415,.137)*slit;
       float welcome=exp(-dot(beam,beam))*tread;
       outgoingLight*=1.-(.57*welcome)*(1.-uFrontLights.w);
       outgoingLight+=pigment*vec3(.63,.326,.109)*welcome*uFrontLights.w;

    `,
  };
  for (const key of ['Lime and chalk','Lower plaster']) {
    finish[key] = `
       float edge=smoothstep(4.88,4.96,abs(pt.x));
       vec3 globes=pt.x<0.?`+lit('west')+' : '+lit('east')+`;
       vec3 lampLight=max(globes,vec3(.051,.032,.024))*pigment;
       outgoingLight=mix(outgoingLight,lampLight*`+(key==='Lower plaster'?'vec3(.413,.447,.529)':'vec3(.925,1.053,1.215)')+`+spec*.16,edge*.51);
       // 벽등이 쏘는 위아래의 빛과 코너 테이블의 전구. 하부 미장과 몰딩 밑에는 음영이 남는다.
       vec3 delta=pt-vec3(-4.978,2.09,-2.564);
       float spot=exp(-dot(delta*vec3(2.9,2.67,4.12),delta*vec3(2.9,2.67,4.12)));
       vec3 oil=pt-vec3(-4.61,.974,-5.497);
       float low=exp(-dot(oil,oil)*2.95);
       float darkFoot=.77+.23*smoothstep(.012,.724,pt.y);
       outgoingLight*=(.844+.079*smoothstep(.034,1.875,pt.y))*darkFoot;
       // 전구 아래의 밝은 띠는 남기고 위쪽 벽과 모서리의 반사광을 누른다.
       outgoingLight*= .946+.129*exp(-dot(delta,delta)*1.68)+.155*low+.269*(1.-smoothstep(.73,.986,pt.y));
       outgoingLight*=.26+.41*uShopLights.x+.33*uShopLights.z;
       outgoingLight+=vec3(1.94,1.26,.66)*(spot*uShopLights.x+.55*low)*clamp(pigment*2.5,vec3(.39),vec3(1.28));
       outgoingLight*=1.-.27*exp(-24.*abs(pt.y-.859));
    `;
  }
  for (const key of ['Blue limestone','Wet aggregate']) {
    finish[key]=`
       vec3 pavement=`+lit('street')+`;
       float m=smoothstep(.21,.86,faceN.y)*(1.-smoothstep(5.12,6.17,abs(pt.x)))*(1.-smoothstep(7.5,8.62,pt.z));
       outgoingLight=mix(outgoingLight,pigment*pavement*`+(key==='Blue limestone'?'.558':'.737')+`+spec*.2,m*.65);
       outgoingLight*=.73+.41*smoothstep(.0,.14,abs(pt.z-6.2));
       // 2026-12-16 비스듬한 입간판 아래. 네 발은 닿는 쪽이 짙고, 가게에서 나온 빛은 길 쪽으로 퍼진다.
       vec2 board=pt.xz-vec2(-2.076,5.86);
       vec2 under=mat2(.92338,-.38389,.38389,.92338)*board;
       vec2 shoe=(abs(under)-vec2(.335,.201))*vec2(18.,16.);
       float contact=exp(-dot(shoe,shoe));
       vec2 edge=max(abs(under)-vec2(.297,.125),0.)*vec2(7.15,8.53);
       float penumbra=exp(-dot(edge,edge));
       vec2 signPen=(board-vec2(-.126,.191))*vec2(2.64,3.452);
       outgoingLight*=1.-m*(.235*penumbra+.535*contact+.179*exp(-dot(signPen,signPen)));
       // 문 앞 보도에 남는 따뜻한 반사광. 석재와 아스팔트의 경계를 따라 끊긴다.
       vec2 strip=(pt.xz-vec2(-1.04,5.147))*vec2(2.,1.31);
       outgoingLight+=pigment*vec3(.362,.19,.067)*exp(-dot(strip,strip))*m*uFrontLights.w;

    `;
  }
  // 2026-12-15 아스팔트 요철을 따라 흰 선이 끊어지고, 창에서 멀어질수록 가게의 반사가 흐려짐.
  finish['Wet aggregate']+=`
       float fine=texture2D(map,vMapUv*1.23).r;
       float coarse=texture2D(map,vMapUv*.27).r;
       float run=pt.z-6.625;
       float side=abs(mod(pt.x-1.554-run*.365+2.,4.)-2.)*.94;
       float gap=min(abs(run)-.061,max(side-.063,max(-run,run-2.47)));
       float aa=max(.002,fwidth(gap));
       float line=(1.-smoothstep(-aa,aa,gap))*smoothstep(.65,.92,faceN.y);
       float wear=smoothstep(.049,.286,fine*.68+.51*coarse);
       outgoingLight+=line*vec3(.087,.069,.049)*(.19+.81*wear)*(.55+.45*m);
       vec3 roadRay=reflect(normalize(pt-cameraPosition),faceN);
       vec2 hit=pt.xy+roadRay.xy*(pt.z-4.28)/max(.22,-roadRay.z);
       vec2 cone=(hit-vec2(-.926,4.21))*vec2(.67,.37);
       float reflection=exp(-dot(cone,cone));
       vec2 shine=(hit-vec2(-3.12,1.4))*vec2(1.46,.91);
       float lamp=exp(-dot(shine,shine));
       outgoingLight+=vec3(.056,.038,.018)*(.8*reflection*uFrontLights.x+lamp*uFrontLights.y)*(.15+wear)*m;
    `;
  shop.traverse(o=>{
    const key=o.material?.name;
    if(o.isMesh && Object.hasOwn(finish,key))attach(o.material,key,finish[key]);
  });
}



// 2026-12-15 맞은편 건물과 가로수를 유리에 맺히는 방향으로만 사용. 문을 열면 반사 방향도 함께 돌아감.
// 2026-12-16 첫 두 채널은 유리의 잔잔한 휨, 마지막은 역광에서 보이는 닦은 결이다.
// 큰 간판이나 소품이 반복돼 보이지 않도록 얼룩의 명암 폭은 작게 유지한다.
function paneSurface(){
  const c=document.createElement('canvas'),w=768,h=512;
  c.width=w;c.height=h;
  const g=c.getContext('2d');
  g.fillStyle='rgb(128,128,1)';g.fillRect(0,0,w,h);
  let state=9371;
  const rand=()=>((state=Math.imul(state,48271)>>>0)/4294967296);
  for(let i=0;i<88;i++){
    const x=rand()*w,y=rand()*h,r=13+rand()*110;
    const grad=g.createRadialGradient(x,y,.3,x,y,r);
    grad.addColorStop(0,'rgba('+Math.floor(237*rand())+','+Math.floor(237*rand())+',0,.24)');
    grad.addColorStop(1,'rgba(130,130,0,0)');
    g.fillStyle=grad;g.fillRect(x-r,y-r,2*r,2*r);
  }
  g.globalCompositeOperation='lighter';
  for(let i=0;i<31;i++){
    const x=rand()*w,y=rand()*h,r=39+86*rand(),a=rand()*6;
    for(let n=0;n<16;n++){
      g.strokeStyle='rgba(0,0,44,'+(.02+rand()*.06)+')';g.lineWidth=.52+rand()*1.7;
      g.beginPath();g.arc(x,y,r+rand()*15,a,a+.22+rand()*1.3);g.stroke();
    }
  }
  for(let i=0;i<5400;i++){
    g.fillStyle='rgb(0,0,'+(i%29===0?133:39)+')';
    g.fillRect(w*rand(),h*rand(),rand()*.86+.24,rand()*.9+.22);
  }
  const smear=new THREE.CanvasTexture(c);
  smear.wrapS=smear.wrapT=THREE.RepeatWrapping;smear.anisotropy=2;
  return smear;
}

export function laneReflection() {
  const surface=paneSurface();
  const street=new THREE.TextureLoader().load(new URL('./assets/models/street_reflection.webp',import.meta.url).href);
  street.colorSpace=THREE.SRGBColorSpace;street.anisotropy=4;
  return (mat,portal=false)=>{
    mat.onBeforeCompile=sh=>{
      bindLights(sh);
      sh.uniforms.uEntryPane={value:+portal};
      sh.uniforms.uStreet={value:street};
      sh.uniforms.uPaneFilm={value:surface};
      sh.vertexShader='varying vec3 pane;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npane=(modelMatrix*vec4(transformed,1.)).xyz;');
      sh.fragmentShader='uniform float uEntryPane;uniform sampler2D uStreet,uPaneFilm;varying vec3 pane;\n'+sh.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 I=normalize(vViewPosition);
        vec3 R=inverseTransformDirection(reflect(-I,normal),viewMatrix);
        float cosT=clamp(abs(dot(normal,I)),0.,1.);
        float f=pow(1.-cosT,4.);
        vec3 streetHit=pane+R*((15.7-pane.z)/max(.13,R.z));
        vec2 q=vec2(.5,.264)+streetHit.xy/vec2(43.,13.4375);
        q+=vec2(sin(pane.y*3.44+pane.x*.47)*.00052,sin(pane.x*4.58+.4*pane.y)*.00083);
        float tea= smoothstep(.204,.91,pane.x)*(1.-smoothstep(1.994,3.042,pane.y));
        // 2026-12-16 복층유리의 뒤쪽 반사와 먼지. 바깥 유리의 작은 굴곡은 보는 방향에 따라 움직인다.
        vec2 windowUV = pane.xy*vec2(.312,.438);
        vec3 film=texture2D(uPaneFilm,windowUV).rgb;
        vec2 bend=(film.rg-.5)*vec2(.0022,.0014);
        q+=bend;
        vec3 tint=texture2D(uStreet,q,.15+tea*.48).rgb;
        vec3 ghost=texture2D(uStreet,q+vec2(.00231,.00136)*(1.+3.2*f),1.31).rgb;
        float streetMask=smoothstep(.191,.297,q.y)*(1.-smoothstep(.37,.484,abs(q.x-.5)))*smoothstep(.19,.46,R.z);
        float sky=smoothstep(.08,.8,R.y);
        vec3 night=mix(vec3(.005,.009,.015),.825*tint+.175*ghost,streetMask);
        float top=smoothstep(1.39,3.06,pane.y);
        night+=vec3(.007,.012,.022)*top;
        float sill=smoothstep(.39,.521,pane.y)*(1.-smoothstep(2.68,3.16,pane.y));
        float lintel=1.-smoothstep(2.27,2.44,pane.y);
        float door=step(.42,opacity);
        float left=1.-smoothstep(-1.68,-1.52,pane.x);
        float varnish=.278+.062*left+.145*sky+.061*top;
        vec3 sheen = night*(1.-.085*tea)*vec3(.871,.965,1.)*(varnish+.057*door+f*.67)*(.566+.434*sill);
        float streaks=clamp(film.b*1.6,0.,.9);
        float speckle=(.15+.85*max(max(sheen.r,sheen.g),sheen.b))*streaks;
        outgoingLight=outgoingLight*(.26-.137*tea)+sheen+vec3(.84,.764,.64)*speckle;
        // 2026-12-16 옆 가게의 짙은 유리는 꺼진 실내보다 맞은편 불이 아주 약하게만 드러난다.
        // 회전하는 유리문에만 실내등의 넓은 반사와 유리 단면이 지나간다.
        if (uEntryPane>.5) {
          vec3 leftLamp = normalize(vec3(-2.36,2.60,-.50)-pane);
          vec3 rightLamp = normalize(vec3(2.60,2.60,.60)-pane);
          vec3 reflected = vec3(.94,.63,.34) * (pow(max(0.,dot(leftLamp,R)),280.) + pow(max(0.,dot(rightLamp,R)),230.));
          float inner = smoothstep(-.25,.75,-R.z);
          float height = exp(-abs(R.y-.29)*9.);
          outgoingLight += uShopLights.y*(reflected*.77 + vec3(.060,.035,.016)*inner*(.38+height));
          outgoingLight += vec3(.085,.076,.064)*f + night*.119;
        }
        float neighbor = 1.-smoothstep(-5.9,-5.5,pane.x);
        float rim = smoothstep(.06,.68,pane.y)*(1.-.72*smoothstep(1.97,2.4,pane.y));
        vec3 lowSky=vec3(.013,.015,.0185)*(.34+.66*rim)*(.62+.32*smoothstep(.1,.42,R.y+.12));
        outgoingLight=mix(outgoingLight,outgoingLight*.45+lowSky,neighbor);
        diffuseColor.a=clamp(opacity+.129*left+.55*f+.19*(1.-sill)+.115*door*(1.-lintel)-.033*tea+.055*streaks,.0,.86);
        #include <opaque_fragment>`);
    };
    mat.customProgramCacheKey=()=>'mori-lane-glass-3';
  };
}


// 2026-12-15 자리에 앉기 전 창 너머로 보이는 찻주전자, 뚜껑과 잔. 선반 속 그릇과 같은 낮은 어깨선.
export function windowDisplay({add,box,steel,oak,alu}) {
  const ceramic=new THREE.MeshStandardMaterial({color:0xa99678,roughness:.335,envMapIntensity:.28});
  const iron=new THREE.MeshStandardMaterial({color:0x343027,roughness:.48,metalness:.53,envMapIntensity:.22});
  const clay=new THREE.MeshStandardMaterial({color:0x976042,roughness:.694,envMapIntensity:.16});
  const tea=(x,y,z,profile,m)=>{
    const g=new THREE.LatheGeometry(profile.map(([r,h])=>new THREE.Vector2(r,h)),36);
    add(g.translate(x,y,z),m);
  };
  const bent=(a,r,m)=>{
    const p=new THREE.CatmullRomCurve3(a.map(p=>new THREE.Vector3(...p)));
    add(new THREE.TubeGeometry(p,16,r,8,false),m);
  };
  tea(1.732,1.194,3.038,[[0,0],[.063,0],[.074,.014],[.086,.068],[.081,.107],[.072,.123],[.052,.134],[.052,.148],[.034,.149],[.008,.152]],iron);
  tea(1.732,1.345,3.038,[[.051,0],[.049,.008],[.017,.014],[.012,.026],[.018,.031],[.014,.04],[0,.04]],steel);
  bent([[1.79,1.301,3.038],[1.853,1.31,3.04],[1.865,1.239,3.039],[1.801,1.222,3.035]],.008,iron);
  bent([[1.666,1.235,3.04],[1.61,1.266,3.039],[1.574,1.315,3.039]],.013,iron);
  for(const [x,z] of [[1.902,3.178],[2.032,3.138]])tea(x,1.198,z,[[.005,0],[.03,0],[.032,.008],[.041,.031],[.046,.069],[.042,.07],[.036,.027],[.02,.011],[.004,.008]],ceramic);
  tea(2.128,1.194,3.006,[[.003,0],[.057,0],[.068,.021],[.068,.155],[.057,.178],[.043,.181],[.043,.191],[.047,.199],[.032,.207],[.012,.207],[0,.207]],clay);
  for(const [y,r] of [[1.226,.069],[1.355,.066],[1.394,.041]])add(new THREE.TorusGeometry(r,.0021,5,32).rotateX(Math.PI/2).translate(2.128,y+.004,3.006),ceramic);
  box(1.22,2.39,1.139,1.151,2.765,3.329,oak);
  // 2026-12-15 유백등의 위·아래는 얇은 황동 띠로 마무리
  for(const [r,y] of [[.139,1.566],[.146,1.23]])add(new THREE.TorusGeometry(r,.0031,6,40).rotateX(Math.PI/2).translate(-3.12,y,2.768),steel);
  // 뜬 선반 아래에는 안쪽으로 물린 걸레받이와 문 틈
  box(-3.6,-2,.091,.111,2.879,2.914,alu);
  for(let i=0;i<4;i++){
    const x=-3.6+i*.4;
    box(x+.01,x+.39,.115,.991,2.897,2.905,iron);
    box(x+.16,x+.24,.935,.947,2.905,2.923,steel);
  }
}


// 2026-12-15 가게 앞에서 가까이 보이는 절곡 금속, 유리 고무 패킹과 바닥 마감을 실제 두께로 둠.
// 반복 부품은 아래 store.js의 정적 메시 병합 단계에서 재질별로 모임.
export function entrance({W,W2,D,Z1,FZ,add,box:round,steel,alu,noAO,mat,FY,canvasTex}) {
  // 작은 부품은 직각으로 두어 불필요한 꼭짓점을 줄임
  const box=(a,b,c,d,e,f,m)=>Math.min(b-a,d-c,f-e)>.021 ? round(a,b,c,d,e,f,m)
    : add(new THREE.BoxGeometry(b-a,d-c,f-e).translate((a+b)/2,(c+d)/2,(e+f)/2),m,false);
  const warmSteel=new THREE.MeshStandardMaterial({color:0x786451,roughness:.46,metalness:.67,envMapIntensity:.33});
  const lining=new THREE.MeshStandardMaterial({color:0x211c18,roughness:.69,metalness:.21,envMapIntensity:.04});
  const rubber=new THREE.MeshStandardMaterial({color:0x131313,roughness:.89,envMapIntensity:.025});
  // 2026-12-15 위에서 훑는 간접등의 금속 갓과 빛이 나오는 좁은 면. 한쪽으로 쏠리지 않게 글자 중심에 맞춤.
  const mid=-.863;
  for (const dx of [-.457,.457]){
    box(mid+dx-.024,mid+dx+.024,4.862,5.034,FZ-.003,FZ+.022,warmSteel).castShadow=false;
    box(mid+dx-.014,mid+dx+.014,4.953,4.981,FZ+.017,FZ+.273,steel).castShadow=false;
    for(const y of [4.889,5.006])add(new THREE.CylinderGeometry(.006,.006,.006,10).rotateX(Math.PI/2).translate(mid+dx,y,FZ+.022),alu,false);
  }
  box(mid-.622,mid+.622,4.905,4.973,FZ+.231,FZ+.345,warmSteel).castShadow=false;
  box(mid-.615,mid+.615,4.899,4.921,FZ+.244,FZ+.333,alu).castShadow=false;
  const led=new THREE.MeshBasicMaterial({color:new THREE.Color(1,.794,.501).multiplyScalar(2.38)});
  connect(circuit.sign,led,'color',.008);
  const slit=box(mid-.578,mid+.578,4.894,4.902,FZ+.247,FZ+.312,led);slit.castShadow=false;noAO.push(slit);
  for(const x of [mid-.61,mid+.61])box(x-.006,x+.006,4.899,4.975,FZ+.229,FZ+.349,alu).castShadow=false;
  // 간판 하단에는 빗물이 끊어지는 얇은 턱과 뒤의 그늘, 창 안에는 두 겹의 마감
  box(-4.5,4.05,FY-.038,FY-.030,FZ+.002,FZ+.014,lining);
  box(-4.5,4.05,FY-.056,FY-.036,Z1+.009,Z1+.065,rubber);
  for(const opening of [W,W2]){
    const {x0,x1,y0,y1}=opening;
    box(x0,x1,y1-.182,y1-.026,Z1-.205,Z1-.124,lining);
    box(x0,x1,y1-.183,y1-.176,Z1-.148,Z1-.089,steel);
    box(x0+.032,x1-.032,y0+.041,y0+.057,Z1-.083,Z1-.05,rubber);
    for (const x of [x0+.046,x1-.046]){
      box(x-.007,x+.007,y0+.037,y1-.04,Z1-.061,Z1-.017,rubber);
      box(x-.004,x+.004,y0+.033,y1-.041,Z1-.018,Z1-.012,warmSteel);
    }
    for (let i=0;i<4;i++){
      const x=x0+(x1-x0)*(i+.42)/4;
      box(x-.025,x+.025,y0-.031,y0-.021,Z1+.109,Z1+.113,alu);
    }
    box(x0-.021,x1+.021,y0-.054,y0-.049,Z1+.084,Z1+.116,lining);
  }
  // 문틀과 위쪽 유리 사이에 가려지는 홈
  box(D.x0+.044,D.x1-.044,D.leaf+.042,W.y1-.047,Z1-.125,Z1-.097,lining);
  box(D.x0+.066,D.x1-.066,D.leaf+.07,W.y1-.075,Z1-.097,Z1-.084,alu);
  box(D.x0-.021,D.x1+.021,D.leaf-.012,D.leaf+.016,Z1-.044,Z1+.031,warmSteel);
  for(const x of [D.x0-.022,D.x1+.014]) {
    box(x-.008,x+.008,.181,D.leaf,Z1-.102,Z1+.032,lining);
    box(x-.006,x+.006,.19,D.leaf,Z1+.033,Z1+.04,steel);
  }
  // 2026-12-16 현관의 좁은 윗단. 솔 매트를 안으로 들이고, 문짝과의 사이에 문지방과 고정 나사를 둔다.
  const sillX=(D.x0+D.x1)*.5-.009, tread=Z1+.278;
  box(D.x0-.013,D.x1+.015,.188,.192,Z1+.057,Z1+.139,lining);
  for(let i=0;i<4;i++)box(D.x0-.011,D.x1+.013,.192,.195,Z1+.063+i*.018,Z1+.074+i*.018,i===3?warmSteel:steel);
  for(const x of [D.x0+.031,D.x1-.031,sillX]){
    const z=Z1+.087;
    add(new THREE.CylinderGeometry(.006,.005,.0018,10).translate(x,.195,z),alu,false);
    box(x-.004,x+.004,.19589,.1961,z-.0009,z+.0009,rubber);
  }
  // 반원 무늬와 눌린 섬유의 결을 같은 바탕에 넣어 멀리서 볼 때 깜빡이지 않게 한다.
  const coir=canvasTex(1024,206,(g,w,h)=>{
    let v=5822;const rnd=()=>((v=v*16807%2147483647)/2147483647);
    const f=g.createImageData(w,h),c=f.data;
    for(let y=0;y<h;++y)for(let x=0;x<w;++x){
      const i=(y*w+x)*4;
      const press=Math.exp(-(((x/w-.565)*4.5)**2+((y/h-.625)*1.62)**2));
      const gap=Math.abs((x+.89*Math.sin(y/35))%11-5.5);
      const pile=((rnd()-.5)*.89+(rnd()-.5)*.317)*(.93-.35*press);
      const k=.89+.17*press+pile-(gap>4?.39:.0)+(gap<1.7?.1:0);
      c[i]=168*k;c[i+1]=123*k;c[i+2]=80*k;c[i+3]=255;
    }
    g.putImageData(f,0,0);
    g.strokeStyle='rgba(31,21,12,.67)';g.lineWidth=7;g.strokeRect(14,13,w-28,h-26);
    g.lineWidth=6.2;
    for(let i=0;i<3;i++){
      const r=60-13*i;
      g.beginPath();g.moveTo(w/2-r,159);g.arc(w/2,104,r,Math.PI,2*Math.PI);g.lineTo(w/2+r,159);g.stroke();
    }
    g.strokeStyle='rgba(237,187,120,.34)';g.lineWidth=1.03;
    g.beginPath();
    for(let i=0;i<3170;i++){
      const x=w*rnd(),y=h*rnd();
      g.moveTo(x,y);g.lineTo(x+3*rnd()-1.5,y+1+5*rnd());
    }
    g.stroke();
  });
  const weave=new THREE.MeshStandardMaterial({map:coir,roughness:1,envMapIntensity:.22});
  box(sillX-.611,sillX+.611,.189,.196,Z1+.144,Z1+.412,rubber);
  box(sillX-.599,sillX+.599,.196,.201,Z1+.157,Z1+.399,lining);
  add(new THREE.PlaneGeometry(1.198,.242).rotateX(-Math.PI/2).translate(sillX,.20104,tread),weave,false);
  // 2026-12-15 창문을 가로지르던 전선은 오른쪽 기둥의 턱을 따라 끝나게 함
  const points=[[3.73,.444,.123],[3.729,.219,.136],[3.674,.19,.258],[3.547,.183,.396],[3.495,.169,.427],[3.42,.048,.48],[3.281,.037,.59],[3.046,.036,.708],[2.877,.035,.753]];
  const line=new THREE.CatmullRomCurve3(points.map(([x,y,z])=>new THREE.Vector3(x,y,Z1+z)));
  add(new THREE.TubeGeometry(line,55,.0064,7,false),mat,false);
  box(3.687,3.77,.36,.47,Z1+.107,Z1+.14,steel);
  // 보도 쪽 배수 틈과 석재 줄눈
  box(-5.32,4.7,-.259,-.253,6.227,6.254,lining).castShadow=false;
  for(let x=-5.7;x<5;x+=.97)box(x-.0025,x+.0025,-.243,-.149,6.195,6.199,rubber).castShadow=false;
  for(const x of [-3.795,2.395]){
    box(x-.223,x+.223,-.264,-.255,6.243,6.497,steel).castShadow=false;
    for(let i=-6;i<=6;i++)box(x+i*.032-.009,x+i*.032+.009,-.255,-.252,6.257,6.479,rubber).castShadow=false;
  }
  // 2026-12-15 가로수에서 떨어진 마른 잎. 접힌 잎맥을 기준으로 두 줄의 가는 면으로 만듦.
  const litter=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.87,side:THREE.DoubleSide,envMapIntensity:.29});
  const leaves=[],colors=[];
  let seed=2177;
  const rnd=()=>((seed=1664525*seed+1013904223>>>0)/4294967296);
  for(let i=0;i<71;i++){
    const door=i<14,kerb=i>59;
    const x=door?-1.604+rnd()*1.16:kerb?-.42+rnd()*.95:(i%4===1?1.81:-.46)+(rnd()-.5)*(rnd()*1.85+.12);
    const z=door?4.91+rnd()*.189:kerb?6.317+rnd()*.234:5.165+rnd()**2*.51;
    const y=door ? .031 : kerb ? -.261 : -.138;
    const a=rnd()*Math.PI*2,size=.029+rnd()*.066;
    const col=new THREE.Color([0x905331,0x995729,0x795033,0xaa7848,0x693e28,0xd19c58][i%6]);
    const vert=(u,v)=>{
      const p=(u-.5)*size,q=(v*.285+.076*u)*size*Math.sin(u*Math.PI);
      leaves.push(x+p*Math.cos(a)-q*Math.sin(a),y+size*(.015+.129*v*v+.139*u**3),z+q*Math.cos(a)+p*Math.sin(a));
      const f=1-.21*Math.abs(v)+.37*u;colors.push(col.r*f,col.g*f,col.b*f);
    };
    for(let j=0;j<5;j++) for(const v of [-1,1]) {
      const a0=j*.2,b=a0+.2;
      vert(a0,0);vert(b,0);vert(b,v);vert(b,v);vert(a0,v);vert(a0,0);
    }
  }
  const litterGeo=new THREE.BufferGeometry();
  litterGeo.setAttribute('position',new THREE.Float32BufferAttribute(leaves,3));litterGeo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  litterGeo.computeVertexNormals();add(litterGeo,litter,false);
  // 2026-12-15 옆집 셔터는 빛을 거의 받지 않고 수직 레일과 말린 철판의 모서리만 살짝 보임
  const shutter=new THREE.MeshStandardMaterial({color:0x383c40,roughness:.65,metalness:.37,envMapIntensity:.167});
  for (const x of [4.13,4.662,7.98]){
    box(x-.058,x+.058,.016,3.54,Z1+.053,Z1+.203,shutter);
    box(x-.012,x+.012,.018,3.54,Z1+.204,Z1+.212,alu);
  }
  box(4.16,7.98,3.31,3.61,Z1+.029,Z1+.27,shutter);
  box(4.16,7.98,.01,.28,Z1+.057,Z1+.117,shutter);
  for(let i=0;i<32;i++){
    const y=i*.094+.283;
    box(4.685,7.97,y,y+.089,Z1+.051,Z1+.072,shutter).castShadow=false;
  }

}

// 2026-12-15 창가 린넨은 위쪽 주름핀의 간격과 아래로 풀리는 방향을 다르게 하고 양 끝에는 접어 박은 단을 둠.
export function hangCurtains({W,W2,Z0,canvasTex,add,noAO,steel,box}) {
  const textile=canvasTex(256,1024,(ctx,w,h)=>{
    let seed=3314;
    const rnd=()=>((seed=1664525*seed+1013904223>>>0)/4294967296);
    ctx.fillStyle='#ede4d3';ctx.fillRect(0,0,w,h);
    for(let i=0;i<w;i++){
      ctx.fillStyle='rgba(91,66,41,'+(.019+.145*rnd())+')';ctx.fillRect(i,0,1,h);
    }
    for(let j=0;j<h;j++){
      ctx.fillStyle='rgba(84,68,59,'+(.021+rnd()*.086)+')';ctx.fillRect(0,j,w,1);
    }
    for(const x of [2,7,w-3,w-8]){ctx.fillStyle='rgba(67,52,33,.33)';ctx.fillRect(x,0,1.55,h);}
    for(const y of [9,13,985,989]){ctx.fillStyle='rgba(89,54,26,.31)';ctx.fillRect(0,y,w,1.8);}
  });
  function panel(x0,x1,side,seed) {
    const width=x1-x0,H=3.109;
    const g=new THREE.PlaneGeometry(1,1,96,49);
    const p=g.attributes.position;
    const phase=seed*1.341;
    for(let i=0;i<p.count;i++){
      const s=p.getX(i)+.5, h=p.getY(i)+.5, edge=(side<0?s:1-s);
      const pull=Math.sin(h*Math.PI)*(.073+.17*edge)+.048*Math.sin(5.2*h+phase)*edge;
      const u=side<0?s:1-s;
      const x=side<0?x0+width*u*(1.-pull-.061*h):x1-width*u*(1.-pull-.061*h);
      const t=u*21.1+phase+1.12*Math.sin(u*5.8+h*.81+phase)+.63*Math.sin(h*3.48+phase);
      const pleat=.049*Math.sin(t)+.011*Math.sin(2.*t+.7)+.006*Math.sin(3.*t+u);
      const z=Z0-.084+pleat*(.71+.29*h)+.033*Math.cos(h*3.1-u);
      p.setXYZ(i,x,.123+h*H+.022*(1.-h)*Math.sin(t+.38),z);
    }
    g.computeVertexNormals();
    const pale=x0>0;
    const m=new THREE.MeshStandardMaterial({ map:textile, color:pale?0xb3a390:0x817866,
      roughness:.965, envMapIntensity:.044, transparent:true, opacity:pale ? .71 : .65,
      side:THREE.DoubleSide, depthWrite:false });
    m.forceSinglePass=true;
    m.onBeforeCompile=sh=>{
      bindLights(sh);
      sh.vertexShader='varying vec3 clothPos;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nclothPos=position;');
      sh.fragmentShader='varying vec3 clothPos;\n'+sh.fragmentShader.replace('#include <opaque_fragment>',`
        float fold=clamp(abs(dot(normalize(vViewPosition),normal)),.0,1.);
        float right=smoothstep(.04,.23,clothPos.x);
        vec2 glowDist=(clothPos.xy-vec2(3.08,1.93))/vec2(.275,.51);
        float lightPool=exp(-dot(glowDist,glowDist))*uFrontLights.z;
        float hem=smoothstep(.025,.052,min(vMapUv.x,1.-vMapUv.x));
        vec3 cream=mix(vec3(.138,.076,.034),vec3(.202,.14,.084),right);
        cream*=.06+.94*mix(uFrontLights.y,uFrontLights.z,right);
        // 2026-12-16 빛이 가장자리를 따라 가는 린넨의 굵은 주름과 안쪽으로 겹친 시접.
        float band=(1.-smoothstep(.0,.022,min(vMapUv.y,1.-vMapUv.y)));
        float weave=clamp(.53+diffuseColor.r*.71,.5,1.);
        vec3 luminance=outgoingLight*.37+cream*(.36+.78*diffuseColor.rgb)+vec3(1.63,.908,.407)*lightPool;
        luminance*=weave*(.77+.23*smoothstep(.0,.074,hem))*(1.-.28*band);
        outgoingLight=luminance*(.39+.61*fold)*(.64+.36*hem);
        diffuseColor.a=clamp(opacity+.19*(1.-fold)+.14*(1.-hem)-.112*lightPool,.36,.925);
        #include <opaque_fragment>`);
    };
    m.customProgramCacheKey=()=>'mori-curtain';
    const cloth=add(g,m,false);cloth.renderOrder=-2;noAO.push(cloth);
  }
  panel(W.x0-.005,W.x0+.395,-1,0);
  panel(W.x1-.39,W.x1+.035,1,1);
  panel(W2.x0-.02,W2.x0+.486,-1,2);
  panel(W2.x1-.56,W2.x1+.025,1,3);
  for(const a of [W,W2])box(a.x0,a.x1,3.016,3.039,Z0-.175,Z0-.023,steel);
}



// 2026-12-15 상판에 파인 홈과 놋쇠 받침, 창가 선반의 얇은 단차에 실제 깊이를 줌.
// 그림자와 광택이 움직이는 방향이 다르므로 손이 만지는 모서리를 별도의 회전 단면으로 만듦.
export function joinery({shop,wells,SH,TOP,C,surfT,wallSpans}) {
  const lathe=(p,x,y,z,segments=96)=>new THREE.LatheGeometry(p.map(([r,h])=>new THREE.Vector2(r,h)),segments).translate(x,y,z);
  const pieces=new Map();
  function put(g,m){
    if(!pieces.has(m))pieces.set(m,[]);
    pieces.get(m).push(g);
  }
  function rail(m,x,y,z,w,h,d){
    put(new THREE.BoxGeometry(w,h,d).translate(x,y,z),m);
  }
  const metal=new THREE.MeshStandardMaterial({name:'Aged lip',color:0xb58b53,metalness:.73,roughness:.36,envMapIntensity:.46,emissive:0x35200e,emissiveIntensity:.67,side:THREE.DoubleSide});
  const dark=new THREE.MeshStandardMaterial({name:'Bronze groove',color:0x382113,roughness:.56,metalness:.47,envMapIntensity:.14,side:THREE.DoubleSide});
  const edge=new THREE.MeshStandardMaterial({name:'Cut end',color:0x794925,roughness:.562,envMapIntensity:.13,side:THREE.DoubleSide,map:surfT('oak_b.jpg')});
  const inside=new THREE.MeshStandardMaterial({name:'Inset liner',color:0x82542e,roughness:.46,metalness:.51,envMapIntensity:.21,side:THREE.DoubleSide});
  // 2026-12-16 안쪽 황동 띠 아래로 빛이 감긴다. 모서리 가까이에서는 테의 그림자가 생긴다.
  inside.onBeforeCompile=sh=>{
    sh.vertexShader='varying vec3 insetPoint;\n'+sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ninsetPoint=(modelMatrix*vec4(transformed,1.)).xyz;');
    sh.fragmentShader='varying vec3 insetPoint;\n'+sh.fragmentShader.replace('#include <opaque_fragment>',`
      float below=clamp((1.05-insetPoint.y)/.076,0.,1.);
      float bounce=.19+.81*smoothstep(.09,.275,below)*(1.-smoothstep(.36,1.,below));
      vec3 N=inverseTransformDirection(normal,viewMatrix);
      vec3 R=reflect(normalize(insetPoint-cameraPosition),N);
      vec2 mirror=normalize(R.xz+vec2(.0001));
      float pendant=pow(max(0.,dot(mirror,normalize(vec2(-2.36,-.5)-insetPoint.xz))),23.)
                    +pow(max(0.,dot(mirror,normalize(vec2(2.60,.6)-insetPoint.xz))),22.);
      float machining=sin(96.*below)*(1.-smoothstep(.015,.034,fwidth(below)));
      float stripe=.043*machining+.085*cos(24.*below);
      vec3 bronze=vec3(.124,.058,.021)*(.63+.43*N.z+.13*N.x+stripe);
      bronze+=vec3(.24,.14,.067)*pendant;
      // 2026-12-16 안감까지 빛이 들지 않게 하고 손이 스치는 턱 바로 밑만 남긴다.
      float falloff=1.-smoothstep(.06,.91,below);
      outgoingLight=outgoingLight*(.107+.22*falloff)+bronze*bounce*(.25+.53*falloff);
      #include <opaque_fragment>`);
  };
  inside.customProgramCacheKey=()=> 'brushed-recess';
  for(const {c,dock} of wells){
    put(lathe([[.292,-.017],[.292,-.007],[.293,-.003],[.297,.001],[.301,.002],[.304,.001]],c.x,TOP,c.z),edge);
    put(lathe([[.2915,-.076],[.2915,-.024],[.292,-.019],[.291,-.016],[.2915,-.011]],c.x,TOP,c.z),inside);
    put(new THREE.TorusGeometry(.292,.00265,8,96).rotateX(Math.PI/2).translate(c.x,TOP-.014,c.z),metal);
    put(new THREE.TorusGeometry(.291,.0034,8,96).rotateX(Math.PI/2).translate(c.x,TOP-.071,c.z),dark);
    put(lathe([[.292,-.005],[.293,-.002],[.295,.001],[.298,.0025],[.3005,.002]],c.x,TOP,c.z),metal);
    put(lathe([[.068,0],[.068,.0012],[.066,.0038],[.062,.005],[.059,.005]],dock.x,TOP,dock.z,56),dark);
    put(lathe([[.06,.022],[.061,.0245],[.059,.028],[.055,.03],[.052,.031],[.049,.03]],dock.x,TOP,dock.z,56),metal);
  }
  // 2026-12-15 중심 원판은 두께가 드러나는 턱에 얹고, 밝은 상판의 아래쪽에는 그늘을 받는 받침목을 더함.
  put(lathe([[.503,0],[.506,.002],[.505,.006],[.5,.009],[.496,.013]],C.x,TOP,C.z,124),edge);
  put(lathe([[1.747,.895],[1.782,.90],[1.793,.925],[1.793,.938],[1.79,.943],[1.786,.955],[1.834,.974],[1.868,.981]],C.x,0,C.z,172),dark);
  put(new THREE.TorusGeometry(1.79,.0027,5,168).rotateX(Math.PI/2).translate(C.x,.936,C.z),metal);
  // 2026-12-15 선반은 앞판 아래 작은 그늘과 이음매만 보이도록 함.
  for(let j=0;j<8;j++) {
    const y=SH.y0+j*SH.rh;
    rail(dark,0,y-.024,-5.647,8.02,.004,.004);
    if(j<7)rail(edge,0,y-.003,-5.646,8.02,.003,.004);
  }
  for(const x of [-4.078,4.078])rail(dark,x,1.76,-5.614,.008,2.64,.008);
  // 벽 위의 나무 띠와 천장 사이 얕은 틈
  for(const x of [-4.965,4.965]){
    rail(dark,x,3.011,-1,.027,.008,9.79);
    for(const [l,r] of wallSpans(x,-5.895,3.895))rail(edge,x,.899,(l+r)*.5,.026,.009,r-l);
  }
  for(const [m,list] of pieces) {
    const geo=mergeGeometries(list);
    const o=new THREE.Mesh(geo,m);
    o.receiveShadow=true;shop.add(o);
    for(const part of list)part.dispose();
  }
}



// 2026-12-15 유리갓 가장자리에서 번지는 작은 빛만 더함. 바닥에 떨어진 빛과 선반의 빛은 별도로 계산.
export function lampGlass({canvasTex,shop,noAO}) {
  const lobe=canvasTex(192,192,(g,w,h)=>{
    const l=g.createRadialGradient(w*.5,h*.5,0,w*.5,h*.5,w*.5);
    for(const [p,a] of [[0,.67],[.075,.51],[.164,.252],[.31,.097],[.54,.039],[.79,.009],[1,0]])l.addColorStop(p,'rgba(255,237,209,'+a+')');
    g.fillStyle=l;g.fillRect(0,0,w,h);
  });
  const bulb=(id,x,y,z,r,c,a,s=1)=>{
    const sm=new THREE.SpriteMaterial({map:lobe,color:c,opacity:a,blending:THREE.AdditiveBlending,transparent:true,depthWrite:false});
    connect(id,sm,'opacity');
    const ball=new THREE.Sprite(sm);
    ball.scale.set(r,r*s,1);ball.position.set(x,y,z);ball.renderOrder=2;shop.add(ball);noAO.push(ball);
  };
  // 2026-12-15 빛의 중심이 갓 뒤에 숨지 않도록 바깥으로 8cm. 같은 재질인 건너편 골목등은 그대로 둠.
  const wall=shop.getObjectByName('wall_details');
  wall?.traverse(o=>{
    if(o.material?.name !== 'Opal amber')return;
    const mat=o.material.clone();
    mat.emissive.setRGB(1,.659,.318);
    mat.emissiveIntensity=4.9;
    connect(circuit.wall,mat,'emissiveIntensity');
    o.material=mat;
  });
  bulb(circuit.wall,-4.657,2.09,-2.49,1.82,0xffde9c,.92,1.181);
  bulb(circuit.wall,-4.47,.98,-5.45,1.47,0xffc564,.91);
  bulb(circuit.linen,-3.12,1.39,2.963,1.013,0xffac52,.553,1.178);
  bulb(circuit.tea,2.098,2.062,3.183,.95,0xffcc92,.393,1.03);
  bulb(circuit.sign,-.865,4.895,4.931,1.26,0xffe4ba,.238,.434);
  // 2026-12-15 유리병을 고르는 원경에서도 네 전구의 위치는 그대로 둠
  for(const [x,y,z] of [[-2.36,2.54,-.5],[-2.38,2.44,-2.2],[.95,2.68,-2.6],[2.6,2.49,.6]])bulb(z>-1?circuit.near:circuit.far,x,y,z+.046,1.645,0xffdea6,.394);
}



// 2026-12-15 창 뒤에 두는 의자 두 개. 안으로 좁아지는 다리, 안장이 눌린 면, 휜 등받이가 창을 비껴 볼 때도 이어지도록 함.
export function windowFurniture({add,oak,steel,other,ivory,cub}) {
  const yAxis=new THREE.Vector3(0,1,0);
  function chair(x,z,h,angle,back) {
    const place=(geometry,m=oak) => add(geometry.rotateY(angle).translate(x,0,z),m);
    const pin=(a,b,start,end,m=oak) => {
      const direction=new THREE.Vector3().subVectors(b,a);
      const center=new THREE.Vector3().addVectors(a,b).multiplyScalar(.5);
      const g=new THREE.CylinderGeometry(end,start,direction.length(),12);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(yAxis,direction.normalize()));
      place(g.translate(center.x,center.y,center.z),m);
    };
    const curve=(path,r,m=oak)=>place(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path),24,r,8,false),m);
    const v=(x,y,z)=>new THREE.Vector3(x,y,z);
    const dish=[[.001,-.037],[.154,-.037],[.182,-.031],[.194,-.023],[.196,-.006],
                [.191,.006],[.18,.011],[.139,.005],[.082,0],[.001,-.002]];
    place(new THREE.LatheGeometry(dish.map(([r,y])=>new THREE.Vector2(r,h+y)),48));
    for(const i of [-1,1])for(const j of [-1,1]){
      pin(v(i*.146,.012,j*.141),v(i*.103,h-.029,j*.103),.013,.022);
      pin(v(i*.146,0,j*.141),v(i*.145,.018,j*.14),.014,.014,other);
    }
    if(back){
      for(const i of [-1,1]){
        pin(v(i*.135,h*.39,-.135),v(i*.135,h*.39,.135),.011,.011);
        curve([v(.118*i,h-.047,-.108),v(.154*i,h+.07,-.126),v(.168*i,h+.316,-.192),
               v(.157*i,h+.405,-.181),v(.128*i,h+.427,-.161)],.016);
      }
      for(const i of [-1.5,-.5,.5,1.5]){
        const dx=i*.058;
        curve([v(dx,h,-.143),v(dx,h+.203,-.211+.022*i*i),v(dx,h+.394,-.208+.022*i*i)],.008);
      }
      const arch=[-1,-.5,0,.5,1].map(f=>v(.158*f,h+.417-.018*f*f,-.216+.049*f*f));
      curve(arch,.034);
      pin(v(-.136,h*.34,-.131),v(.136,h*.34,-.131),.012,.012);
    } else {
      place(new THREE.TorusGeometry(.181,.008,8,48).rotateX(Math.PI/2).translate(0,.29,0),steel);
      place(new THREE.TorusGeometry(.154,.006,6,48).rotateX(Math.PI/2).translate(0,h-.039,0),other);
    }
  }
  chair(.927,3.092,.834,.127,false);
  chair(2.813,3.054,.551,-.456,true);
  // 2026-12-15 뒷방에 놓인 약장의 서랍은 안쪽으로 살짝 넣고, 얇은 틈 사이로 놋쇠 손잡이를 세움.
  const cut=(x,y,z,w,h,d,m)=>add(new THREE.BoxGeometry(w,h,d).translate(x,y,z),m,false);
  cut(2.75,1.62,1.716,.936,.042,.354,ivory);
  cut(2.75,.677,1.719,.837,.045,.31,ivory);
  cut(2.75,1.15,1.876,.884,.882,.01,other);
  for(let row=0;row<3;row++)for(let col=0;col<3;col++){
    const x=2.455+.295*col,y=.855+.295*row,z=row===1&&col===0?1.929:1.897;
    cut(x,y,z-.011,.289,.285,.039,cub);
    cut(x,y+.023,z+.012,.109,.038,.007,steel);
    cut(x,y+.023,z+.016,.096,.025,.003,ivory);
    cut(x,y-.018,z+.031,.084,.01,.011,steel);
    for(const sign of [-1,1])cut(x+sign*.037,y-.018,z+.019,.011,.011,.024,steel);
  }
  // 병 두 개는 창틀에 자연스럽게 가려지도록 약장 깊이에 맞춤.
  for(const [x,r,h] of [[2.395,.044,.176],[2.491,.036,.119]]){
    const pts=[[0,0],[.9,0],[1,.035],[1,.63],[.95,.708],[.53,.775],[.44,.882],[.5,.895],[.5,.946],[.381,.967]];
    const g=new THREE.LatheGeometry(pts.map(([a,b])=>new THREE.Vector2(a*r,b*h)),18);
    add(g.translate(x,1.641,1.723),other);
    add(new THREE.CylinderGeometry(.49*r,.428*r,.029,18).translate(x,1.643+h,1.723),oak);
  }
}
