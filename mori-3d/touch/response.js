// 2026-12-17 다섯 풍경의 표면은 같은 위치에서 눌리되, 눌리는 깊이·밀리는 방향·남는 시간이 다르다.
// 그릴 때와 손의 위치를 잴 때 같은 값을 읽는다. 수면과 젖은 모래는 shore.js에서 따로 계산한다.

// 2026-12-17 부호가 있는 그리기 버퍼를 못 쓰는 기기에서도 왼쪽으로 밀리는 결이나 파문의 골이 잘리지 않도록 한다.
export function codec(kind,half) {
  if(half||kind==='wave')return `
    vec4 field(vec4 v){return v;}
    vec4 packField(vec4 v){return v;}`;
  const [offset,scale]={
    moss:['0.,0.,128.,128.','255.,255.,124.,124.'],
    blanket:['68.,128.,0.,128.','187.,125.,255.,125.'],
    cloud:['0.,128.,128.,0.','255.,124.,124.,255.'],
    pool:['128.,128.,0.,0.','620.,620.,255.,255.']
  }[kind];
  return `
    const vec4 zeroField=vec4(${offset}),rangeField=vec4(${scale});
    vec4 field(vec4 v){
      if(dot(v,vec4(1.))==0.)return vec4(0.);
      return (v*255.-zeroField)/rangeField;
    }
    vec4 packField(vec4 v){return (v*rangeField+zeroField)/255.;}`;
}

// 2026-12-17 고정된 같은 표면을 양쪽 버퍼에 번갈아 그린다. 속도 단위는 m/s, dt는 초.
export function response(kind,side,pixels,calm,half,beach=false){
  if(kind==='wave')return '';
  return `
    const float px=1./${pixels}.,side=${side.toFixed(2)},quiet=${calm?'1.':'0.'};
    float dt=min(.05,uK/60.);
    ${beach?`
    vec2 seaPoint=uFc+(vUv-.5)*side;
    float inside=smoothstep(.002,.074,frontAt(seaPoint.x)-seaPoint.y+shoreZ(seaPoint.x));
    if(inside<.001){gl_FragColor=packField(vec4(0.));return;}` : ''}
    vec4 c=field(texture2D(uPrev,vUv));
    vec2 a=(vUv-uA)*side, delta=(uB-uA)*side;
    float proj=clamp(dot(a,delta)/max(dot(delta,delta),.00000001),0.,1.);
    vec2 rel=a-delta*proj;
    float rad=max(.002,side*uRad), speed=length(uVel);
    float slide=smoothstep(.014,.71,speed);
    vec2 dir=speed>.01?uVel/speed:vec2(.0,-1.);
    vec2 across=vec2(-dir.y,dir.x);
    vec2 q=rel/rad, local=vec2(dot(q,dir),dot(q,across));
    vec2 p=vUv*side;
    ${passes[kind]}
    ${beach?'v*=inside*exp(-dt*1.93);':''}
    ${half?'':'v-=sign(v)*min(abs(v),vec4(.0027,.0042,.0042,.0042)*step(.0001,dt));'}
    gl_FragColor=packField(v);`;
}

const passes={
  // R 깊이, G 눌린 속잎, BA 잎끝이 누운 방향. 먼저 패어 있다가 겉잎과 안쪽 줄기가 다른 속도로 선다.
  moss:/* glsl */`
    vec2 e=vec2(px*1.38,0.);
    vec4 n=.25*(field(texture2D(uPrev,vUv+e))+field(texture2D(uPrev,vUv-e))+
                field(texture2D(uPrev,vUv+e.yx))+field(texture2D(uPrev,vUv-e.yx)));
    vec4 v=mix(c,n,1.-exp(-dt*vec4(4.,3.,3.,3.)));
    vec2 b=v.ba;
    float depth=v.r,under=v.g;
    float force=0.;
    if((depth+under+length(b)>.002)||(uStr>.001 && dot(q,q)<10.)){
      float tuft=vnoise(p*30.), clump=vnoise(p*74.+tuft);
      float fibre=.68+.21*tuft+.24*clump;
      vec2 pinch=q*vec2(.94,1.08);
      float r=dot(pinch,pinch);
      float pad=exp(-r*(.93+.22*tuft));
      force=uStr*pad*fibre;
      // 손이 닿은 쪽만 빠르게 접힌다. 반대 방향으로 쓸면 먼저 누웠던 잎을 서서히 돌린다.
      vec2 lay=(q*(.4+.14*tuft)+dir*(.82*slide))*uStr*exp(-r*.746);
      b=mix(b,lay,1.-exp(-dt*(.91+.46*tuft+force*21.)));
      under=mix(under,force,1.-exp(-dt*(force>under?5.4:1.81+.69*tuft)));
      float target=force*.81+under*.19;
      depth=mix(depth,target,1.-exp(-dt*(target>depth?30.:6.6+2.35*clump)));
      v=vec4(depth,under,b);
    }else v=vec4(0.);
  `,
  // R 실제 솜이 눌린 깊이(가장자리에서 밀려오면 음수), GA 겉감의 가로·세로 이동, B 식는 온기.
  blanket:/* glsl */`
    vec2 e=vec2(px*1.84,0.);
    vec4 n=.25*(field(texture2D(uPrev,vUv-e))+field(texture2D(uPrev,vUv+e))+
                field(texture2D(uPrev,vUv-e.yx))+field(texture2D(uPrev,vUv+e.yx)));
    vec4 v=mix(c,n,1.-exp(-vec4(6.4,5.,3.2,5.)*dt));
    float aim=0.,heat=0.,grip=0.;
    vec2 tug=vec2(0.);
    if(uStr>.0001 && dot(q,q)<18.){
      // 손바닥의 살과 아래쪽 두툼한 부분. 압력의 중심은 손끝보다 손목에 약간 가깝다.
      vec2 palm=mat2(.9848,-.17365,.17365,.9848)*q;
      vec2 palmAxis=palm*vec2(1.185,.816);
      vec2 heel=(palm-vec2(-.19,.38))*vec2(1.36,1.4);
      float pressure=.76*exp(-dot(palmAxis,palmAxis)*1.22)+.32*exp(-dot(heel,heel)*1.15);
      float taper=exp(-.66*dot(palmAxis,palmAxis));
      float pull=smoothstep(.026,.48,speed);
      float soft=exp(-.674*local.y*local.y);
      // 쓸어 낸 솜이 손보다 한 발 앞서 모인다. 짧은 주름은 옆으로 피하고 뒤에는 편평한 결이 남는다.
      float flank=abs(palm.x+.09*palm.y);
      float wings=exp(-8.5*(flank-1.04)*(flank-1.04)-.93*palm.y*palm.y);
      float a=local.x-1.14+.16*local.y*local.y+.066*sin(local.y*5.+p.x*24.);
      float edge=exp(-9.7*a*a)*soft;
      float tuck=exp(-20.*(a-.49)*(a-.49))*soft;
      float crumple=exp(-10.3*(abs(local.y)-.94-.28*local.x)*(abs(local.y)-.94-.28*local.x)-2.*local.x*local.x);
      float spread=.124*wings*(1.-pull*.65)+.044*exp(-.53*dot(palmAxis,palmAxis));
      aim=uStr*clamp(pressure*(1.-.205*pull)-spread-pull*(.503*edge-.096*tuck+.182*crumple),-.308,.96);
      grip=uStr*taper;
      tug=(dir*(.95*pull)+q*.25)*grip;
      heat=uStr*(.84*taper+.16*pressure);
    }
    // 2026-12-17 겉감은 바로 따르고, 솜은 손을 떼면 천천히 부피를 되찾는다. 온기는 손이 머문 곳에 더 오래 남긴다.
    float rate=abs(aim)>abs(v.r)?(aim<0.?39.:21.):(v.r<0.?6.15:4.2);
    v.r=mix(v.r,aim,1.-exp(-dt*rate));
    v.ga=mix(v.ga,tug,1.-exp(-dt*(3.78+grip*31.)));
    v.ga/=max(1.,length(v.ga));
    float warm=max(heat*.21,v.b);
    v.b=mix(warm,heat,1.-exp(-dt*(heat>warm?3.5:.514)));
    if(abs(v.r)<.00024)v.r=0.;
  `,
  // R 옅어진 김, GB 가로·세로 흐름, A 밀려 올라온 가장자리. 손이 사라져도 작은 회전은 잠깐 흘러간다.
  cloud:/* glsl */`
    float spin=1.-.83*quiet;
    vec2 flow=c.gb;
    vec2 drift=spin*vec2(.035+.012*sin(2.45*p.y+uTime*.57),.012*cos(p.x*3.+uTime*.32)-.018);
    vec2 uv=vUv-(drift+.26*spin*flow)*dt/side;
    vec2 e=vec2(1.68*px,0.);
    vec4 source=field(texture2D(uPrev,uv));
    vec4 n=.25*(field(texture2D(uPrev,uv+e))+field(texture2D(uPrev,uv-e))+
                field(texture2D(uPrev,uv+e.yx))+field(texture2D(uPrev,uv-e.yx)));
    vec4 v=mix(source,n,1.-exp(-dt*vec4(8.,12.,12.,7.)));
    v*=exp(-dt*vec4(.56,1.34,1.34,.64));
    if(dot(q,q)<24. && uStr>.0001){
      // 2026-12-17 실제 안개처럼 밀도가 다른 덩어리를 비집고 들어간다. 둘레를 원으로 부풀리지 않는다.
      vec2 fp=p-.047*flow+vec2(.021,-.014)*uTime*spin;
      vec2 loft=vec2(vnoise(fp*8.25),vnoise(fp*7.3+11.1))-.5;
      float eddy=vnoise(fp*15.3+1.25*loft);
      vec2 cloud=q*vec2(.923,1.086)+(.29+.14*min(1.,length(q)))*loft;
      float r=dot(cloud,cloud);
      float w=exp(-r*(.708+.42*eddy));
      float depth=uStr*w*(.513+.422*eddy-.18*loft.x);
      // 한쪽은 시계 방향, 다른 쪽은 반대 방향으로 감긴다. 네모난 경계 너머까지 형태를 바꾸지 않는다.
      vec2 nearSide=local-vec2(-.45,1.19);
      vec2 farSide=local-vec2(-.45,-1.19);
      vec2 turn=(vec2(nearSide.y,-nearSide.x)*exp(-dot(nearSide,nearSide)*.56)
              -vec2(farSide.y,-farSide.x)*exp(-dot(farSide,farSide)*.56));
      float split=exp(-.44*r);
      vec2 curl=mat2(dir,across)*turn;
      vec2 air=spin*((cloud*.26+loft*.54)*split+(dir*w*.942-curl*.91)*slide)*min(1.,3.45*uStr);
      v.gb+=air*(1.-exp(-dt*8.4));
      v.gb/=1.+length(v.gb)*dt*4.72;
      float edge=length(cloud)-1.49+.31*loft.y;
      float bank=exp(-1.98*edge*edge);
      float shoulder=.41+.59*abs(dot(cloud,across))/max(length(cloud),.001);
      float rim=uStr*bank*(.41+.79*eddy+.21*loft.x)*mix(.285,.84*shoulder,slide);
      v.a=mix(v.a,max(v.a,rim),1.-exp(-dt*(2.68+slide*2.12)));
      v.r=mix(v.r,max(v.r,depth),1.-exp(-dt*(13.1+slide*9.3)));
    }
    v.gb*=min(1.,.97/max(.001,length(v.gb)));
    v*=smoothstep(.0,.038,min(min(vUv.x,1.-vUv.x),min(vUv.y,1.-vUv.y)));
  `,
  // R 수면 높이, G 한 걸음 동안의 속도. 상하좌우와 대각선을 같이 읽어 둥근 파문이 격자 모양으로 갈라지지 않게 한다.
  pool:/* glsl */`
    vec2 e=vec2(px,0.),f=vec2(px,px);
    vec2 near4=field(texture2D(uPrev,vUv-e)).rg+field(texture2D(uPrev,vUv+e)).rg+
               field(texture2D(uPrev,vUv-e.yx)).rg+field(texture2D(uPrev,vUv+e.yx)).rg;
    float far4=field(texture2D(uPrev,vUv+f)).r+field(texture2D(uPrev,vUv-f)).r+
               field(texture2D(uPrev,vUv+vec2(px,-px))).r+field(texture2D(uPrev,vUv+vec2(-px,px))).r;
    float lap=(4.*near4.x+far4-20.*c.r)/6.;
    float border=min(min(vUv.x,1.-vUv.x),min(vUv.y,1.-vUv.y));
    float fade=1.-smoothstep(.0,.085,border);
    float vel=c.g*exp(-dt*(4.55+fade*29.+quiet*13.));
    vel+=uK*(lap*.434+.046*(near4.y-4.*c.g)-.0016*c.r);
    float h=c.r+uK*vel;
    // 손끝을 감싸는 얇은 높낮이와 이동 중에만 생기는 작은 앞물결. 손을 떼면 외력을 바로 걷는다.
    if(dot(q,q)<12. && uStr>.0){
      float well=exp(-dot(q,q)*1.5);
      float meniscus=exp(-8.4*pow(abs(length(q)-1.18),2.));
      float bow=exp(-6.*pow(abs(local.x-1.38),2.)-.89*local.y*local.y);
      float amount=(1.-.54*quiet)*uStr;
      float desired=amount*(-.878*well+.128*meniscus+.144*slide*bow);
      float contact=1.-exp(-dt*53.*(well+.172*meniscus+.45*slide*bow));
      h=mix(h,desired,contact);
      vel*=1.-contact*.92;
    }
    h*=exp(-dt*(.78+fade*24.));
    vec4 v=vec4(clamp(h,-.18,.18),clamp(vel,-.128,.128),0.,0.);
    if(abs(h)+abs(vel)<.000004)v=vec4(0.);
  `
};
