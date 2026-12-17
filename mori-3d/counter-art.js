// 2026-12-17 원탁에서 다섯 병으로. t_gate의 궤적과 gate의 단면을 현재 가게의 실제 상판에 맞춘다.
// 상판 밑에서 갈라지는 네 면은 서로 다른 깊이와 휨을 가진다. 질문 중에도 빛과 시점은 손을 따라간다.
import * as THREE from 'three';

const clamp = x => Math.max(0,Math.min(1,x));
const mix = (a,b,x) => a+(b-a)*x;
const ease = (a,b,x) => { const v=clamp((x-a)/(b-a));return v*v*(3-2*v); };
const V = THREE.Vector3, Q = THREE.Quaternion;

// 현재 모델의 변환을 읽는다. 상판과 같은 높이에 붙인 놋쇠·패임·이름표 도구도 함께 든다.
// 물건을 다른 부모로 옮기지 않으므로 되돌아가면 부모 좌표, 조명, 그림자 설정이 그대로 남는다.
export function counterSurface(world) {
  const disk=world.scene.getObjectByName('counter_5');
  if (!disk) return null;
  world.scene.updateMatrixWorld(true);
  const box=new THREE.Box3().setFromObject(disk);
  const center=box.getCenter(new V()), r=(box.max.x-box.min.x)/2;
  const pieces=[], shift=new THREE.Matrix4(), tmp=new THREE.Matrix4();
  const base=new THREE.Matrix4().makeTranslation(-center.x,-center.y,-center.z);
  const test = new THREE.Box3();
  world.scene.traverse(node=>{
    if (!node.isMesh || node.isInstancedMesh || !node.geometry?.attributes.position) return;
    const geo=node.geometry;
    if (!geo.boundingBox) geo.computeBoundingBox();
    test.copy(geo.boundingBox).applyMatrix4(node.matrixWorld);
    if(test.min.y < box.min.y-.154 || test.max.y > box.max.y+.25 ||
       test.min.x < box.min.x-.015 || test.max.x > box.max.x+.015 ||
       test.min.z < box.min.z-.015 || test.max.z > box.max.z+.015) return;
    const parent=node.parent.matrixWorld.clone();
    pieces.push({node,parent,inverse:parent.clone().invert()});
  });
  const point=new V(),ray=new THREE.Raycaster(),ndc=new THREE.Vector2();
  const deck=new THREE.Plane(new V(0,1,0),-box.max.y);
  let offset=0;
  return {
    camera:world.camera,center,r, thickness:box.max.y-box.min.y,
    over(x,y) {
      ndc.set(x/innerWidth*2-1,1-y/innerHeight*2);
      ray.setFromCamera(ndc,world.camera);
      return !!ray.ray.intersectPlane(deck,point) && Math.hypot(point.x-center.x,point.z-center.z)<r;
    },
    lift(height,rotation) {
      if (!height && !offset) return;
      if (height) {
        shift.makeRotationFromQuaternion(rotation);
        shift.setPosition(center.x,center.y+height,center.z).multiply(base);
      }
      for(const piece of pieces) {
        const {node,parent,inverse}=piece;
        if (!offset) {
          piece.initial=node.matrix.clone();
          piece.auto=node.matrixAutoUpdate;
          node.matrixAutoUpdate=false;
        }
        if(height) {
          tmp.multiplyMatrices(inverse,shift).multiply(parent);
          node.matrix.multiplyMatrices(tmp,piece.initial);
        } else {
          node.matrix.copy(piece.initial);node.matrixAutoUpdate=piece.auto;
          piece.initial=null;
        }
        node.matrixWorldNeedsUpdate=true;
      }
      offset=height;
    }
  };
}

// 거친 종이 섬유와 가장자리를 따라 번지는 호박빛. 광원은 면의 좌표에 고정하지 않는다.
const grain = /* glsl */ `
float hash(vec2 p){
  vec3 p3=fract(p.xyx*vec3(.1031,.1030,.0973));
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float cloud(vec2 p){
  vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),u.x),u.y);
}
float mist(vec2 p){
  mat2 r=mat2(1.72,1.21,-1.21,1.72);
  return .54*cloud(p)+.27*cloud(r*p)+.13*cloud(r*r*p)+.06*cloud(p*17.2);
}
`;

// 카메라의 실제 광선이 상판의 윗면, 옆면, 몸통을 만나는 거리를 따로 잰다.
// 주변 불빛은 먼저 잦아들고 상판 바깥의 나무살은 끝까지 남는다.
const roomVS = /* glsl */ `
uniform mat3 uView,uRoom;
uniform vec2 uSlope;
varying vec2 screen;
varying vec3 ray,baseRay;
void main(){
  screen=position.xy;
  vec3 direction=vec3(position.xy*uSlope,-1.);
  ray=uView*direction;
  baseRay=uRoom*direction;
  gl_Position=vec4(position.xy,.999,1.);
}
`;
const roomFS = /* glsl */ grain + `
varying vec2 screen;
varying vec3 ray,baseRay;
uniform vec3 uEye,uTarget,uStart;
uniform float uT,uPhase,uAspect,uThick,uBed;
void main(){
  float p=uPhase;
  vec2 d=(screen-uTarget.xy)*vec2(uAspect,1.);
  vec2 tilt=mat2(.915,-.404,.404,.915)*d;
  float pool=dot(tilt*vec2(.86,1.48),tilt*vec2(.86,1.48));
  float falloff=exp(-pool*1.34);
  float m=mist(vec2(screen.x*uAspect,screen.y)*1.84+vec2(.009*uT,-.003*uT));
  vec3 c=vec3(.043,.021,.018)+vec3(.069,.036,.022)*falloff;
  c+=vec3(.049,.021,.010)*(m-.49)+vec3(.016,.012,.01)*(hash(gl_FragCoord.xy)-.5);
  // 가장자리 밖으로 조금만 흩어지는 빛
  float pen=length(tilt*vec2(.90,1.82))/max(.16,uTarget.z);
  c+=vec3(.074,.033,.019)*exp(-6.7*abs(pen-.96))*smoothstep(.38,.9,p)*(1.-uBed);
  c+=vec3(.084,.041,.018)*exp(-11.*dot(d-vec2(-.31,.12),d-vec2(-.31,.12)))*smoothstep(.44,1.,p);
  float a=1.;
  if(p<.76){
    float down=max(.00001,-ray.y);
    float radial=length(uEye.xz+ray.xz*((uEye.y-uThick)/down));
    float edge=length(uEye.xz+ray.xz*((uEye.y+uThick)/down));
    float face=1.-smoothstep(.978,1.006,min(radial,edge));
    vec2 rd=normalize(ray.xz);
    float nearZ=dot(-uEye.xz,rd);
    float dist=length(uEye.xz+rd*nearZ);
    float meet=nearZ-sqrt(max(.0,1.-dist*dist));
    float dy=uEye.y+ray.y*meet/max(.001,length(ray.xz));
    float side=(1.-smoothstep(.997,1.003,dist))*(1.-smoothstep(.015,.035,dy))*smoothstep(-.035,-.008,dy);
    // 원목의 몸통은 움직이지 않는다. 나무살, 상판, 벽을 각기 다른 시점에 어둡게 한다.
    vec2 br=normalize(baseRay.xz);
    float nb=dot(-uStart.xz,br);
    float db=length(uStart.xz+br*nb);
    float hb=uStart.y+baseRay.y*(nb-sqrt(max(.0,.882-db*db)))/max(.001,length(baseRay.xz));
    float legs=(1.-smoothstep(.932,.943,db))*(1.-smoothstep(-.04,-.015,hb))*smoothstep(-.548,-.48,hb);
    float dark=smoothstep(.009,.296+.066*(1.-screen.y),p);
    float board=1.-smoothstep(.395,.485,p);
    a=dark*(1.-max(face,side)*board)*(1.-.66*legs*(1.-smoothstep(.371,.731,p)));
    float seam=abs(dy+uThick*.77);
    float hot=exp(-seam*130.)+.27*exp(-seam*23.);
    float foot=exp(-abs(hb+.469)*158.)*(1.-smoothstep(.902,.948,db));
    float lit=(hot*(1.-smoothstep(.994,1.011,dist))+.364*foot)*smoothstep(.024,.204,p)*(1.-smoothstep(.341,.513,p));
    float run=.38+.62*smoothstep(-.63,-.12,p*5.2-.89-abs(screen.x-.33));
    float v=clamp(lit*run,0.,1.);
    c=mix(c,vec3(1.,.759,.493),v/max(.001,a+v-a*v));
    a+=v*(1.-a);
  }
  gl_FragColor=vec4(max(vec3(0.),c),a*(1.-smoothstep(.52,.88,p-1.)));
}
`;

// 2026-12-17 모서리를 얇게 굴린 회전체. 위아래 두께는 각기 다르고 아래 겹이 조금 더 볼록하다.
function skin() {
  const profile=[];
  for(let i=0;i<21;i++)profile.push(new THREE.Vector2(.972*i/20,-.014));
  for(let i=0;i<=14;i++){
    const a=-Math.PI/2+Math.PI*i/14;
    profile.push(new THREE.Vector2(.980+.020*Math.cos(a),.014*Math.sin(a)));
  }
  for(let i=20;i>=0;i--)profile.push(new THREE.Vector2(.972*i/20,.014));
  return new THREE.LatheGeometry(profile,164);
}

const foldVS=/* glsl */ `
uniform float uPhase,uLeaf,uT,uTouch,uBed,uKind,uAspect;
uniform vec2 uHand;
varying vec3 localP,eyeP,normV;
varying float apron,radius,seam;
void main(){
  float z=uLeaf;
  vec3 p=position;
  float r=length(p.xz);
  localP=p; radius=r; seam=normal.y;
  float s=smoothstep(.315,.847,uPhase);
  float b=uBed, k=z/3.;
  float bend=sin(1.61*p.x+.91*p.z+z*.79+uT*.36);
  float blade=1.-r*r;
  float spring=smoothstep(.343+.033*z,.63+.062*z,uPhase);
  float gap=(.044+.013*p.x+.011*bend)*spring+.006;
  // 왼쪽은 책등처럼 붙어 있고 위쪽 끝은 조금씩 다른 속도로 벌어진다.
  float tip=smoothstep(-.998,.44,p.x);
  float delta=length((position.xz-vec2(uHand.x,.76))*vec2(1.,.64));
  gap+=.038*exp(-3.2*delta*delta)*uTouch*spring;
  float lensing=smoothstep(.303,.48,uPhase)*(1.-smoothstep(.53,.819,uPhase));
  float convex=(.064-.027*k)*s+(.123-.035*k)*lensing;
  p.y-=convex*blade*(1.-.42*k);
  p.y+=s*(.033+.014*k)*(p.x*p.x-.29)+s*.017*bend;
  p.y+=(z-1.04)*gap*mix(.405,1.155,tip);
  p.y+=s*k*(.054*sin(4.3*p.x+.12-1.98*k)-.023)*(1.-.91*abs(p.x));
  p.y+=s*.020*(k-.45)*cos(4.31*p.z+uT*.34-1.18*k);
  p.y+=s*(.029+.014*k)*p.x*p.z;
  p.z+=s*k*.048*(1.-p.x*p.x);
  p.y-=.044*spring*(1.-k)*lensing;
  p.y+=s*.027*k*(1.-r*r)*p.z;
  p.z*=1.-k*s*.023;
  p.x*=1.-s*.009*z;
  p.x-=s*.0088*z;
  // 답을 눌렀을 때 원둘레가 시야 양옆으로 나가고 각 단면이 해당 풍경의 낮은 능선으로 이어진다.
  float roll=smoothstep(.349,.784,b+.013*(3.-z));
  float cloth=sin(4.8*p.x-2.*p.z+z*.74+uT*.19);
  float dunes=cos(p.x*3.6+2.97*p.z+z*1.6);
  float ripple=sin(8.*p.z-1.2*p.x+uT*.4);
  float variation=uKind==4.? .006*cloth : uKind==2.? (.027*cloth+.014*dunes)
                  : uKind==3.? (.031*cloth+.017*dunes+.019*ripple) : uKind==1.? .012*ripple+.012*cloth : .009*dunes;
  p.y+=roll*(.105*p.x*p.x-.018*p.x+.008*sin(p.z*4.+k*3.)+variation*.46);
  p.y-=roll*(z-1.5)*.014;
  p.y-=roll*.146*smoothstep(.53,1.,p.z);
  apron=roll;
  vec3 n=normal;
  float slopeX=2.*position.x*(convex+.033+.014*k)*s + .024*cos(1.61*p.x+.91*p.z+z*.79+uT*.36)*s;
  slopeX+=s*(.249*k*cos(3.73*position.x-.45-1.98*k)*(1.-.74*abs(position.x)) + .047*position.z);
  float slopeZ=2.*position.z*convex*(1.-.42*k) + .014*cos(1.61*p.x+.91*p.z+z*.79+uT*.36)*s;
  slopeZ+=.047*s*position.x;
  n.xz-=n.y*vec2(slopeX+roll*.564*position.x,slopeZ);
  normV=normalize(normalMatrix*n);
  vec4 v=modelViewMatrix*vec4(p,1.);
  // 2026-12-17 영상에서 가장자리가 프레임을 벗어난 뒤의 네 마루.
  // 굽이 닿을 높이와 실제 세로 화각으로 폭을 정해, 가까운 겹부터 반대쪽 끝으로 흐른다.
  if (b>.05) {
    float side=position.x, along=position.z;
    float depth=4.65+(.51-along)*1.54+1.15*k;
    float profile=.342*side*side + .017*side;
    float grit=sin(side*11.6+2.1*k+uT*.41);
    float weight=smoothstep(.496,.934,b);
    float mid=.012*sin(side*4.6+1.5*k+.35*uT);
    if(uKind==1.) profile=mix(profile,.131*side+.166*side*side+.028*sin(6.*side+uT*1.72+k*2.),weight);
    if(uKind==2.) profile=mix(profile,.102*side*side+.038*sin(6.8*side+k*7.+along*.39)+.007*grit,weight);
    if(uKind==3.) profile=mix(profile,.184*side*side+.027*grit+.036*sin(side*6.8+uT*.73-5.1*k),weight);
    if(uKind==5.) profile=mix(profile,.191*side*side+.011*sin(side*8.-uT*.72+k),weight);
    float rim=profile + mid*(.6+.4*k) + (.106*k-.083) - (.32+.083*k)*(1.-along);
    vec3 terrain=vec3(side*uAspect*.934*depth*2./projectionMatrix[1][1],rim*depth*2./projectionMatrix[1][1],-depth);
    float mount=smoothstep(.341+.016*k,.716+.085*k,b);
    v.xyz=mix(v.xyz,terrain,mount);
    normV=normalize(mix(normV,normalize(vec3(.31*side,-.61,.55)),mount));
  }
  eyeP=v.xyz;
  gl_Position=projectionMatrix*v;
}
`;

const foldFS=/* glsl */ grain+`
uniform vec2 uScreen;
uniform vec3 uFit;
uniform sampler2D tBed;
uniform float uHas;
uniform float uPhase,uLeaf,uT,uTouch,uBed,uKind,uAspect;
uniform vec2 uHand;
varying vec3 localP,eyeP,normV;
varying float apron,radius,seam;
void main() {
  vec3 n=normalize(normV);
  vec3 wo=normalize(-eyeP);
  vec2 q=localP.xz;
  float k=uLeaf/3.;
  float f=clamp(dot(n,wo),0.,1.);
  float fres=pow(1.-f,3.);
  float curve=1.-smoothstep(.0,.068,1.-radius);
  float thread=1.-smoothstep(.001,.013+fwidth(radius),1.-radius);
  float shine=.54+.46*cos(q.x*2.57+q.y*.94+uLeaf*.66-uT*.34);
  float roll=smoothstep(.311,.59,uPhase);
  float shade=mist(q*3.1+uLeaf*2.)+.23*(mist(q*13.)-.5);
  float pore=cloud(q*81.)-.5;
  vec3 l=normalize(vec3(-.42,.66,.53));
  vec3 h=normalize(l+wo);
  float light=dot(n,l)*.5+.5;
  float bevel=pow(max(0.,dot(n,h)),15.);
  float key=exp(-1.4*pow(abs(q.x+.16),2.)-2.1*pow(abs(q.y-.64),2.));
  float trough=exp(-1.98*pow(abs(q.y+.07-.25*q.x),2.));
  float bounce=exp(-6.*pow(abs(q.y+.69),2.))*(.43+.57*smoothstep(-.7,.6,q.x));
  float rimLight=pow(max(.0,.5+.5*dot(n,normalize(vec3(-.33,.88,.34)))),9.);
  vec3 ink=vec3(.482,.354,.277);
  vec3 bone=vec3(1.022,.941,.878);
  float tone=.202+.33*light+.36*key+.58*bounce-.225*trough+.10*bevel;
  tone+=.067*q.x+.232*(shade-.5)+.044*pore-.088*exp(-2.4*dot(q-vec2(.66,.63),q-vec2(.66,.63)));
  vec3 col=mix(ink,bone,clamp(tone,0.,1.055));
  float showBottom=1.-smoothstep(.01,.49,uLeaf);
  float dark=(1.-showBottom)*(.358-.163*k+.117*q.x);
  col*=1.-dark*(1.-.63*curve);
  col+=vec3(.071,.064,.054)*(shine+.15)*curve;
  col+=vec3(.106,.098,.089)*rimLight;
  float band=.16+.84*pow(.5+.5*cos(q.x*2.3-1.24+uT*.42-uLeaf*.72),2.);
  float trace=.79+.21*sin(2.*q.x+4.*q.y+uT*.24);
  float catchLight=exp(-12.*(q.x-uHand.x)*(q.x-uHand.x))*uTouch;
  float fire=(.3+.55*band+.33*catchLight)*trace;
  float lip=thread*(.073+.155*fire)+fres*.097;
  col+=vec3(1.,.654,.381)*lip;
  col+=vec3(.209,.098,.039)*(curve+.18)*catchLight;
  col+=vec3(.126,.055,.018)*curve*fire;
  col-=vec3(.041,.039,.048)*(1.-q.y*q.y);
  col-=vec3(.087,.077,.061)*(.5+.5*q.x)*(.16+.84*curve);
  col*=vec3(.952,.956,.977);
  vec3 roof=vec3(.865,.761,.663);
  vec3 excess=max(vec3(0.),col-roof);
  col=min(roof,col)+excess/(1.+excess*vec3(5.2,4.8,4.6));
  col=mix(vec3(.512,.306,.156)+vec3(.165,.1,.073)*thread,col,max(roll,.67*showBottom));
  // 얇은 유백층의 테두리 안쪽으로 모이는 금빛. 윗겹에는 작은 역광만 남긴다.
  float vein=(1.-smoothstep(.0003,.004+fwidth(radius),abs(1.-radius)))*smoothstep(.024,.28,q.y+.08);
  float caustic=vein*.64+exp(-max(0.,1.-radius)*46.)*.28;
  float gather=exp(-2.22*(q.x+.49)*(q.x+.49))*.81+.23;
  float ember=(.32+.68*gather)*(.77+.34*shine+.19*catchLight);
  col+=vec3(.34,.185,.073)*caustic*ember*mix(.36,1.,showBottom);
  // 1280×720 원본의 중간색. 면 위의 반사광을 살리고 테두리에서만 흰색을 눌러 준다.
  col+=vec3(.067,.046,.026)*(1.-smoothstep(.62,.927,col.r));
  col+=vec3(.098,.071,.059)*pow(max(.0,.5+.5*cos(q.x*5.7+uLeaf*1.6+uT*.22)),3.)*curve;
  col-=vec3(.061,.048,.035)*exp(-8.*abs(q.x-.85))*(1.-curve);
  col+=vec3(.088,.032,.009)*curve*showBottom*fire;
  col-=vec3(.061,.059,.055)*(1.-showBottom)*(1.-curve)*smoothstep(.22,.79,q.y);
  col+=vec3(.115,.064,.022)*pow(max(.0,-q.x),6.)*exp(-7.*abs(q.y-.19));

  vec3 film=max(vec3(0.),col-vec3(.875,.764,.693));
  col=col-film+film/(1.+film*vec3(6.91,7.31,7.66));
  // 03 촉촉한 이끼, 07 모래, 09 직물, 13 안개, 14 깊은 물. 이름이 드러나기 전에 아래쪽에 색이 먼저 번진다.
  vec3 material=uKind==4.?vec3(.335,.343,.208):uKind==1.?vec3(.536,.347,.19):
                uKind==2.?vec3(.524,.332,.189):uKind==3.?vec3(.617,.524,.465):vec3(.175,.212,.235);
  // 2026-12-17 면 위에서부터 재질이 스며든다. 모래·직조·이끼·안개·물결은 빛과 골의 움직임도 따로 둔다.
  if(uBed>.001) {
    float v=localP.z;
    float edge=pow(max(.0,v),4.);
    float across=q.x*.94;
    float sweep=smoothstep(.24,.85,uBed+.074*(shade-.5)-.083*across);
    float rolling=cos(q.x*4.+v*3.-uT*2.52);
    vec3 tint=material;
    float detail=pore*.074;
    if(uKind==4.) {
      tint*=mix(vec3(1.3,1.12,.82),vec3(.791,.915,.776),k);
      detail+=.071*(cloud(q*331.)-.5);
    } else if (uKind==1.) {
      float wet=smoothstep(.12,.9,rolling*.5+.22+.37*k);
      tint=mix(material,vec3(.299,.316,.339),wet);
      detail+=.081*(hash(gl_FragCoord.xy)-.5)*(1.-wet);
      detail+=.18*exp(-44.*abs(rolling-.41));
    } else if (uKind==2.) {
      float thread=sin(q.x*513.+v*34.)*cos(v*394.-q.x*109.);
      detail+=.046*thread*(1.-smoothstep(.001,.009,fwidth(q.x)));
      tint*=vec3(1.32,1.29,1.49);
    } else if (uKind==3.) {
      tint+=vec3(.62,.48,.31)*max(0.,shade-.38);
      detail+=.142*pow(max(.0,rolling),3.);
    } else {
      detail+=.092*pow(max(.0,rolling*.5+.5),6.);
      tint+=vec3(.082,.109,.132)*(.5+.5*rolling);
    }
    float crest=exp(-12.*abs(1.-radius));
    vec3 finish=tint*(.341+.41*shade+.42*edge+.251*crest)+detail;
    finish+=vec3(.39,.26,.16)*caustic*(.43+edge)*(.5+shine);
    col=mix(col,finish,sweep*(.36+.64*apron));
    // 병 발밑 실제 원단의 사진을 마지막 겹에 매핑. 렌즈와 높이가 일치할 때만 배경으로 넘긴다.
    if (uHas>.5 && uBed>.188) {
      vec2 point=gl_FragCoord.xy/uScreen;
      vec2 sampleUV=(point-vec2(.5,0.))*uFit.xy+vec2(.5,uFit.z);
      vec2 fixedUV=vec2(.5+across*uFit.x,1.-(.738+.102*(1.-k)+.162*(1.-v)));
      float reach=smoothstep(.426,.821,uBed);
      vec3 fabric=texture2D(tBed,clamp(mix(fixedUV,sampleUV,reach),.001,.999)).rgb;
      float wall=smoothstep(.506,.873,uBed-.067*q.x-.041*k+.083*(shade-.38));
      col=mix(col, fabric+vec3(.24,.139,.061)*caustic*(1.-wall), wall);
    }
  }
  float traceUp=smoothstep(.0,.99,.78*radius-.143*q.x+.092*shade+.144);
  float at=.425-.113*traceUp+.014*uLeaf+.056*smoothstep(.1,.6,seam);
  float alpha=smoothstep(at,at+.105,uPhase)*(1.-smoothstep(.769,.98,uPhase-1.));
  col+=(hash(gl_FragCoord.xy)-.5)*.017;
  gl_FragColor=vec4(col,alpha);
}
`;

const U=value=>({value});
export function createCounterArt(renderer,plate,still) {
  const {camera:eye,center,r,thickness}=plate;
  const scene=new THREE.Scene(), lens=new THREE.PerspectiveCamera(34,1,.035,120);
  const layers=new THREE.Group(), profile=skin(), panel=new THREE.PlaneGeometry(2,2);
  const cloths=new Map();
  const ctx={
    tBed:U(null),uHas:U(0),uFit:U(new V(1,1,0)),uScreen:U(new THREE.Vector2()),
    uPhase:U(0),uBed:U(0),uT:U(0),uTouch:U(0),uKind:U(4),uAspect:U(1),
    uHand:U(new THREE.Vector2()),uTarget:U(new V()),uView:U(new THREE.Matrix3()),
    uStart:U(new V()),uRoom:U(new THREE.Matrix3()),
    uSlope:U(new THREE.Vector2()),uEye:U(new V()),uThick:U(thickness/(2*r))
  };
  const sheet=new THREE.Mesh(panel,new THREE.ShaderMaterial({
    vertexShader:roomVS,fragmentShader:roomFS,uniforms:ctx,
    transparent:true,depthTest:false,depthWrite:false,toneMapped:false
  }));
  sheet.frustumCulled=false;sheet.renderOrder=-10;sheet.name='원탁 • 조명이 닿는 자리';
  scene.add(sheet,layers);
  for(let i=0;i<4;i++){
    const face=new THREE.Mesh(profile,new THREE.ShaderMaterial({
      uniforms:{...ctx,uLeaf:U(i)},vertexShader:foldVS,fragmentShader:foldFS,
      transparent:true,depthWrite:true,toneMapped:false
    }));
    face.name='상판 • '+(i+1);face.frustumCulled=false;
    layers.add(face);
  }
  const pickup=new Q(), localEye=new Q(), inverse=new THREE.Matrix3(), rotM=new THREE.Matrix4();
  const origin=new V(), euler=new THREE.Euler(0,0,0,'ZXY'), tilt=new Q();
  let phase=0, move=null, running=false, elapsed=0;
  let down=false, px=.5,py=.5,force=0;
  function slide(to,ms,at=1) {
    move?.done(false);move?.arrival(false);move=null;
    running=true;
    return new Promise(done=>{
      if(still||Math.abs(to-phase)<.0001||ms<=0){
        phase=to;plate.lift(0);done(true);
      } else {
        const trip={start:phase,to,ms,age:0,at,done};
        trip.landed=new Promise(resolve=>{trip.arrival=resolve;});move=trip;
      }
    });
  }
  function end(){
    move?.done(false);move?.arrival(false);move=null; running=false;
    plate.lift(0);force=0;down=false;px=py=.5;
  }
  function draw(dt,hand,pressure,bedY) {
    // 2026-12-17 카메라와 상판은 같은 시간으로 간다. 탭이 숨었다 돌아와도 중간을 건너뛰지 않는다.
    if(move){
      move.age+=Math.min(.08,dt)*1000;
      const s=clamp(move.age/move.ms);
      phase=mix(move.start,move.to,s);
      if(s>=move.at) {move.done(true);move.at=2;}
      if(s>=1) {move.arrival(true);move=null;}
    }
    const p=phase, b=clamp(p-1), a=innerWidth/innerHeight;
    const folded=ease(.427,.975,p), opening=ease(.43,.936,p);
    const horizon=ease(.022,.838,b);
    if(!still) {
      elapsed+=Math.min(dt,.059);
      down=hand.down;
      px=mix(px,hand.x,1-Math.exp(-dt*4.5));
      py=mix(py,hand.y,1-Math.exp(-dt*4.5));
      force=mix(force,down?1:pressure,1-Math.exp(-dt*(down?11:3.7)));
    }
    const wide=innerWidth>innerHeight || innerWidth>900 && a>.88;
    const short=wide && innerHeight<=600;
    const size=wide ? Math.min(a*(short ? .229 : .268),.61) : Math.min(.376*a,.246);
    const baseX=wide ? (short ? .715 : .691) : .502,baseY=wide ? .485 : Math.min(.266,Math.max(.184,.197+(innerHeight-625)*.00024));
    const focus=clamp((px-baseX)*a/(2*size)+.5)-.5;
    const offY=clamp((1-py-baseY)*.84/size+.5)-.5;
    const drift=still?0:Math.sin(elapsed*.79)*.0058;
    const x=mix(baseX+focus*.012,.5,horizon),y=mix(baseY+drift+.014*offY,bedY+.017,horizon);
    renderer.getDrawingBufferSize(ctx.uScreen.value);
    ctx.uAspect.value=a;ctx.uPhase.value=p;ctx.uBed.value=b;ctx.uT.value=elapsed;
    ctx.uHand.value.set(focus*1.92,offY*1.7);
    ctx.uTouch.value=force;
    ctx.uTarget.value.set(2*x-1,1-y*2,2*size);
    // 알갱이가 반짝이는 원목이 왼쪽 끝부터 천천히 기울 때도 홈과 받침을 고정한다.
    const lift=.257*ease(.245,.578,p), hinge=ease(.276,.529,p);
    pickup.setFromEuler(euler.set(-.118*hinge,-.012*hinge,.103*hinge,'ZXY'));
    plate.lift(p<.57 ? lift : 0,pickup);
    origin.copy(center);origin.y+=lift;
    localEye.copy(pickup).invert();
    inverse.setFromMatrix4(rotM.makeRotationFromQuaternion(localEye));
    ctx.uRoom.value.setFromMatrix4(eye.matrixWorld);
    ctx.uView.value.multiplyMatrices(inverse,ctx.uRoom.value);
    ctx.uStart.value.copy(eye.position).sub(center).divideScalar(r);
    ctx.uEye.value.copy(eye.position).sub(origin).applyQuaternion(localEye).divideScalar(r);
    const f=1/eye.projectionMatrix.elements[5];
    ctx.uSlope.value.set(1/eye.projectionMatrix.elements[0],f);
    origin.applyMatrix4(eye.matrixWorldInverse);
    // 중심이 다른 구도에서도 원형이 찌그러지지 않게 완성 구도는 렌즈를 옮겨서 잡는다.
    const slope=mix(f,.158,folded);
    lens.aspect=a;lens.fov=Math.atan(slope)*360/Math.PI;lens.updateProjectionMatrix();
    lens.projectionMatrix.elements[8]=-(2*x-1)*folded;
    lens.projectionMatrix.elements[9]=-(1-2*y)*folded;
    lens.projectionMatrixInverse.copy(lens.projectionMatrix).invert();
    const span=mix(size,Math.min(1.6,Math.max(a*.878,.84)),ease(.226,.932,b));
    const radius=mix(r/(2*f*Math.max(1,-origin.z)),span,folded);
    const dist=r/(2*slope*radius);
    const cx=origin.x/(-origin.z*f*a),cy=origin.y/(-origin.z*f);
    layers.position.set(cx*(1-folded)*dist*slope*a, cy*(1-folded)*dist*slope,-dist);
    layers.scale.set(r,r,r);
    const yaw=focus*(.124+force*.239)+.016*Math.sin(elapsed*.56);
    const openingTilt=-.398-.094*offY-.011*Math.sin(elapsed*.66);
    euler.set(mix(openingTilt,-.31,ease(.028,.54,b)),yaw*(1-horizon),
              mix(.448+.118*focus+.016*Math.cos(elapsed*.46),.008,horizon),'ZXY');
    tilt.setFromEuler(euler);
    layers.quaternion.copy(eye.quaternion).invert().multiply(pickup).slerp(tilt,opening);
    for(let i=0;i<4;i++){
      const leaf=layers.children[i];
      leaf.renderOrder=p<.428 ? i : 3-i;
      leaf.visible=p>.267 && b<.985;
    }
    if(p>1) renderer.clearDepth();
    const clear=renderer.autoClear;
    renderer.autoClear=p<=1;
    renderer.render(scene,lens);
    renderer.autoClear=clear;
  }
  function dispose(){
    end();scene.clear();profile.dispose();panel.dispose();
    for (const tex of cloths.values()) tex.dispose();cloths.clear();
    sheet.material.dispose();
    for(const m of layers.children) m.material.dispose();
  }
  return {
    get active(){return running;},get phase(){return phase;},
    theme(k,image,fit){
      ctx.uKind.value=k;
      let tex=cloths.get(k);
      if(image?.naturalWidth && !tex) {
        tex=new THREE.Texture(image);tex.needsUpdate=true;cloths.set(k,tex);
      }
      ctx.tBed.value=tex||null;ctx.uHas.value=tex&&fit?1:0;
      if(fit)ctx.uFit.value.copy(fit);
    },
    crop(fit){if(fit)ctx.uFit.value.copy(fit);},
    slide,draw,end,dispose,
    settled(){return move?.landed ?? Promise.resolve(true);},
    warm(){return renderer.compileAsync?.(scene,lens).catch(()=>{});}
  };
}
