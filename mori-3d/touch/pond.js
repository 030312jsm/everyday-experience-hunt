// 2026-12-17 달그늘. 해 뜨듯 정해진 시간표를 재생하지 않고 물에서 손을 뗀 뒤의 고요로 시야가 열린다.
// 가까운 물은 response.js의 수면을 쓴다. 더 멀리 비친 달과 나무는 이 충격이 닿은 자리에서만 흐트러진다.
import * as THREE from 'three';
const {clamp,smoothstep}=THREE.MathUtils;
export function lakeMotion(u,calm){
  const waves=Array.from({length:5},()=>new THREE.Vector4(0,0,8,0));
  const leaf=new THREE.Vector4(0,0,0,0), velocity=new THREE.Vector2();
  const bank=new THREE.Vector4();
  u.uKicks={value:waves}; u.uLeafBoat={value:leaf}; u.uBank={value:bank};
  let still=0,rest=0,wet=false,turn=0,lean=0,reach=0;
  let planted=false,active=false,spin=0,lastX=0,lastZ=0,age=0;
  let shift=0,approach=0;
  const emit=(x,z,a)=>{
    const w=waves[turn++%waves.length];
    w.set(x,z,0,a*(calm ? .38:1));
    lastX=x; lastZ=z; age=0;
  };
  function down(p,force){
    wet=active=true;
    still=0;
    emit(p.x,p.z,.795*force);
  }
  // 2026-12-17 얇은 잎의 무게중심을 수면에 얹는다. 시선을 바꿔도 물 위에 남고, 건드린 쪽에 따라 밀리며 돈다.
  function seed(B,aspect,y){
    if(planted)return;
    const k=clamp((aspect-.48)/1.16,0,1);
    leaf.set(B.p.x-.142-.288*k,B.p.z-1.07-.289*k,-.52-.226*k,.037+.013*k);
    bank.set(B.p.x,B.p.z,y,0);
    planted=true;
  }
  function floatLeaf(dt,x,z,vx,vz,force){
    const dx=leaf.x-x,dz=leaf.y-z;
    const radius=Math.hypot(dx,dz);
    const speed=Math.min(1.,Math.hypot(vx,vz));
    const weak=calm ? .24:1;
    // 눌린 물이 먼저 물러난 뒤 바깥으로 퍼지는 낮은 물결이 잎을 들었다 놓는다.
    if(force>.01 && radius<.315){
      const k=(1-smoothstep(radius,.024,.281))*force*weak;
      const normal=(.65+speed*1.36)*k/Math.max(radius,.026);
      velocity.x+=dt*(clamp(vx,-1,1)*4.38*k+normal*dx);
      velocity.y+=dt*(clamp(vz,-1,1)*4.38*k+normal*dz);
      spin+=dt*k*clamp((dx*vz-dz*vx)*86.+.26,-4.,4.);
    }
    let bob=0;
    for(const w of waves){
      if(w.z>=2.45)continue;
      const x=leaf.x-w.x,z=leaf.y-w.y,r=Math.hypot(x,z),d=(r-.45*w.z);
      if(Math.abs(d)>.187)continue;
      const pulse=Math.exp(-d*d*128.-w.z*1.4)*w.w;
      const sideways=.238*pulse/Math.max(.04,r);
      velocity.x+=dt*sideways*x;
      velocity.y+=dt*sideways*z;
      bob+=Math.cos(42.*d)*pulse;
      spin+=dt*pulse*(x*1.93+z*1.42);
    }
    // 물이 멎은 뒤 원래 자리로 자석처럼 돌아가지 않는다.
    velocity.multiplyScalar(Math.exp(-dt*2.26)).clampLength(0,.372);
    spin=clamp(spin*Math.exp(-dt*2.41),-.9,.9);
    leaf.x+=dt*velocity.x; leaf.y+=dt*velocity.y; leaf.z+=dt*spin;
    bank.w=bob*.73+Math.min(velocity.length()*.67,.18);
  }
  function step(dt,p,vel,force,contact,atEnd,across,above){
    for(const w of waves)w.z=Math.min(8,w.z+dt);
    age+=dt;
    if(contact){
      still=0;
      const travel=Math.hypot(p.x-lastX,p.z-lastZ);
      if(!active || (age>.077 && travel>.079)){
        emit(p.x,p.z,(.124+.286*Math.min(1.,travel*4.2))*force);
      }
    }else if(wet){
      if(active && !calm && force>.24)emit(lastX,lastZ,.205*force);
      still+=dt;
      rest+=dt*smoothstep(still,.19,1.26);
    }
    active=contact;
    if(planted)floatLeaf(dt,p.x,p.z,vel.x,vel.y,contact?force:0);
    // 2026-12-17 손을 다시 대면 별은 더 뜨지 않는다. 돌아온 어둠은 보존하고 손 근처 반사만 뒤섞는다.
    const next=calm?(atEnd?u.uEnd.value+(contact?0:dt*.935):0):
      Math.min(atEnd?1:.58,Math.max(0,(rest-1.39)/13.45));
    u.uEnd.value=Math.max(u.uEnd.value,Math.min(1,next));
    const near=contact && !calm && !above;
    if(near)shift=.042*clamp(across,-1,1);
    if(!near)shift*=Math.exp(-dt*.59);
    approach+=((near ? .019*Math.min(1,force):0)-approach)*(1-Math.exp(-dt*2.67));
    lean+=(shift-lean)*(1-Math.exp(-dt*3.4));
    reach+=(approach-reach)*(1-Math.exp(-dt*4.9));
  }
  function follow(B){
    // 2026-12-17 손을 뻗을 때 시점만 몇 cm 이동한다. 가까운 잎과 물밑은 움직이고 먼 산과 달은 제자리에 남는다.
    B.p.x+=lean;B.p.y-=.47*reach;B.p.z-=reach;
    B.t.x+=lean;B.t.y-=.47*reach;B.t.z-=reach;
    return B;
  }
  return {down,step,seed,follow,
    ready:()=>still>(calm ? .32:1.26),
    settled:()=>u.uEnd.value>=1 && still>(calm ? .42:1.65)};
}

// 2026-12-17 손끝에서부터 나아가는 짧은 수면 기울기. 노출된 수평선 부근에서도 화면에 다 그린 고리를 겹치지 않는다.
export const lakeField=/* glsl */`
  uniform vec4 uKicks[5],uLeafBoat,uBank;
  vec2 kicks(vec2 p,float fp,float eyeDist,float nearEdge){
    vec2 slope=vec2(.0);
    for(int z=0;z<5;z++){
      vec4 k=uKicks[z];
      if(k.z>2.62||k.w<.001)continue;
      vec2 v=p-k.xy;
      float d=length(v);
      float s=clamp(.15*length(cameraPosition.xz-k.xy),1.,3.1);
      float a=(d-.407*s*k.z)/s;
      if(a>.39||a<-.58)continue;
      float fade=1.-smoothstep(.048,.29,fp/s);
      float trail=exp(-a*a/(.013+.009*k.z));
      float rip=sin(32.*a+9.*a*a-1.22);
      float val=rip*trail*exp(-k.z*1.53)*(1.-smoothstep(1.9,2.6,k.z));
      float frg=mix(.0042,.040,nearEdge)*(.96+.04*min(1.,eyeDist*.37));
      slope+=v/max(.019,d)*val*fade*frg*k.w;
    }
    return slope;
  }

  // 물가 앞쪽은 비스듬히 볼수록 수면의 반사에 덮인다. 굴절한 시선으로 같은 바닥 결을 짚는다.
  vec3 lakebed(vec3 deep,vec2 p,vec3 V,vec3 N,float dark){
    vec2 shorePoint=p-uBank.xy;
    float light=smoothstep(.277,.577,V.y);
    float channel=.6*vnoise(p*3.17)+.4*vnoise(p*7.2+.8);
    float edge=1.-smoothstep(1.03,2.14,length(shorePoint*vec2(.26,1.))+.43*(channel-.43));
    float exposed=light*edge*(1.-.82*dark);
    if(exposed<.006)return deep;
    vec3 rd=refract(-V,N,.7502);
    float depth=.145+.205*channel+.065*abs(shorePoint.x);
    vec2 q=p+rd.xz*(depth/max(.36,-rd.y));
    vec2 bed=q*.654+vec2(.521,.317);
    float mound=texture2D(uPebH,bed).r;
    bed+=rd.xz*(.022-.044*mound);
    vec3 stone=texture2D(uPeb,bed).rgb;
    float smoothStone=.42+.61*smoothstep(.06,.82,mound);
    float shade=.46+.54*vnoise(4.13*q);
    vec3 base=vec3(.0028,.0053,.009)+min(vec3(.034),stone*.153)*smoothStone*shade*vec3(.52,.72,.97);
    return mix(deep,base,.67*exposed);
  }

  // 한 장의 얇은 낙엽. 평면의 그림자와 가장자리에 말린 물, 젖은 잎맥은 시선과 수면 기울기에 따라 따로 읽힌다.
  vec3 raft(vec3 c,vec2 p,vec3 V,vec2 rp,float e){
    vec2 v=p-uLeafBoat.xy;
    float size=uLeafBoat.w;
    float fp=length(fwidth(v))/max(size,.0001);
    if(size<.001||dot(v,v)>size*size*3.5)return c;
    float turn=uLeafBoat.z+.135*uBank.w;
    vec2 along=vec2(cos(turn),sin(turn)),crossway=vec2(-along.y,along.x);
    vec2 q=vec2(dot(v,along),dot(v,crossway))/size;
    float x=q.x,t=x*.5+.5,sg=smoothstep(.9,1.,x);
    float width=pow(max(.0,1.-x*x),.822)*(.431-x*.114);
    float mid=.054-.102*x*x+.027*sin(x*6.-.75);
    float y=q.y-mid;
    float serration=.012*sin(x*38.71+2.76*sign(y))*smoothstep(.01,.29,width);
    float side=abs(y)-width-serration-.013*sin(14.*x+sign(y)*1.61);
    float dist=max(abs(x)-1.,side);
    float stem=length(q-vec2(clamp(x,-1.49,-.85),-.029+.115*(x+1.)-.086*(x+1.)*(x+1.)))-.0152;
    float d=min(stem,dist);
    float aa=clamp(fp*.372,.011,.191);
    float meniscus=1.-smoothstep(.01,.088+aa,abs(d-.051-.024*sin(11.*x)));
    float up=dot(crossway,vec2(.171,-.984));
    float edge=clamp(-.46*up*sign(y)+.37+.176*sin(t*15.4)+.25*uBank.w,.04,1.);
    c*=1.-.292*(1.-smoothstep(.002,.27,d));
    c+=vec3(.084,.097,.118)*meniscus*edge*edge*(1.-.76*e);
    float core=1.-smoothstep(-aa,aa,d);
    if(core<.003)return c;
    float scuff=vnoise(q*16.7)+.34*vnoise(q*69.7);
    float branch=abs(fract(6.71*(x-.671*abs(y)-.147*y*y)+.23*sign(y))-.5);
    float vein=1.-smoothstep(.011,.027+aa,abs(y));
    float ribs=(1.-smoothstep(.035,.077+aa,branch))*(1.-smoothstep(.0,.41,abs(y)));
    float fold=.71+.25*sign(y)*up+.143*scuff+.15*cos(x*8.5-1.42);
    vec3 leaf=mix(vec3(.027,.0098,.0032),vec3(.165,.068,.011),smoothstep(.12,1.22,scuff+.16*x));
    leaf*=fold*mix(1.,.39,smoothstep(.56,.97,-x));
    leaf+=vec3(.115,.079,.029)*(.37*vein+.16*ribs);
    leaf+=vec3(.103,.118,.126)*edge*pow(max(.0,1.-abs(d)/(.058+aa)),2.);
    leaf+=vec3(.062,.064,.072)*pow(max(.0,.5+.45*cos(12.*y-2.11*x+uBank.w+5.*rp.x)),11.)*edge;
    leaf=mix(leaf,vec3(.041,.021,.007),1.-smoothstep(-.04,.0,stem));
    return mix(c,leaf*(1.-.663*e),core*(.92-.061*sg));
  }`;
