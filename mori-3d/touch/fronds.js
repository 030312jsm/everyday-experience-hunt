// 2026-12-17 손이 닿는 앞마당의 솔이끼. 줄기마다 잎이 방사형으로 감기고 누르면 뿌리는 남아 잎끝만 굽는다.
import * as THREE from 'three';

export function plantMat({scene,transfer,seaU,SEA_Y,phone}){
  const geo=new THREE.InstancedBufferGeometry();
  const count=phone?9600:17500;
  let seed=3906643;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  // 잎 한 장의 뿌리, 벌어진 중간, 바깥쪽 반쪽과 가는 끝.
  const v=[],index=[];
  for(let j=-1;j<6;j++){
    const a=v.length/3;
    v.push(j,0,0, j,.39,-1, j,.39,1, j,1,0);
    index.push(a,a+1,a+2,a+2,a+1,a+3);
  }
  geo.setAttribute('position',new THREE.Float32BufferAttribute(v,3));
  geo.setIndex(index);
  const mat=new Float32Array(count*4);
  let x,y,n=0,span=.06;
  for(let i=0;i<count;i++){
    if(n<=0){
      n=5+Math.floor(rnd()*21);
      x=(rnd()-.5)*(i<count*.62?(phone?1.3:2.45):3.98);
      y=i<count*.62?(rnd()-.5)*1.25+.53:(rnd()-.5)*2.92+.35;
      span=.02+rnd()*.072;
    }
    n--;
    const a=rnd()*6.28319, d=Math.sqrt(rnd())*span;
    mat.set([x+Math.cos(a)*d,y+Math.sin(a)*d,rnd(),rnd()],i*4);
  }
  geo.setAttribute('iRoot',new THREE.InstancedBufferAttribute(mat,4));
  geo.instanceCount=count;
  const cover=new THREE.ShaderMaterial({
    uniforms:{...seaU,uY:{value:SEA_Y}},transparent:true,depthWrite:false,side:THREE.DoubleSide,
    vertexShader:transfer+/* glsl */`
      uniform sampler2D uGround,uTrail,uLush,uShade;
      uniform float uY,uTR,uEnd;
      uniform vec2 uFc;
      attribute vec4 iRoot;
      varying vec4 vLeaf;
      varying vec3 vColor;
      void main(){
        vec2 b=uFc+iRoot.xy, uv=.5+iRoot.xy/uTR;
        vec4 bed=texture2D(uGround,uv);
        vec4 t=field(texture2D(uTrail,uv));
        float growth=smoothstep(.09,.84,bed.b);
        float tall=bed.g*.025;
        float height=uY+bed.r-t.r*tall;
        vec3 root=vec3(b.x,height-.0014,b.y);
        vec4 projected=projectionMatrix*viewMatrix*vec4(root,1.);
        gl_Position=vec4(-2.,0.,0.,1.);
        if(growth<.07||projected.w<.05||any(greaterThan(abs(projected.xy),vec2(projected.w+.06))))return;
        float j=position.x,u=position.y,wing=position.z, stem=1.-step(-.5,j);
        float h=iRoot.z*6.283185+j*2.39996;
        vec2 axis=vec2(cos(h),sin(h));
        float k=fract(iRoot.w*33.7+j*7.6543);
        float lifted=clamp(t.r*.83+t.g*.163,0.,1.);
        float bright=texture2D(uLush,uv).r,shade=texture2D(uShade,uv).r;
        float lay=clamp(lifted+.45*length(t.ba),0.,1.);
        float shoot=mix(.0085,.0213,iRoot.w)*(.65+.45*growth);
        float crown=(1.-lay*.77);
        vec2 bend=t.ba*shoot*1.82;
        float s=mix(.19+.13*j,u,stem);
        vec3 p=root+vec3(bend.x*s*s,crown*s*shoot,bend.y*s*s);
        float leaf=(.0048+.0063*k)*(.79+.24*growth);
        vec2 fan=(axis*(.9+.32*lay)+t.ba*.8)*leaf*u*(1.-stem);
        p+=vec3(fan.x,leaf*(.48+.41*k)*u*(1.-.45*u)*crown*(1.-stem),fan.y);
        vec3 V=normalize(cameraPosition-p);
        vec3 tangent=normalize(vec3(axis.x,.68,axis.y));
        vec3 span=normalize(cross(V,tangent+stem*vec3(.0,2.,0.))+vec3(.0001));
        p+=span*wing*mix(.00072+.00057*k,.00052,stem);
        vec3 amber=vec3(.099,.128,.022), green=vec3(.034,.084,.016);
        vec3 hue=mix(green,amber,iRoot.z*.79);
        float wrap=.5+.5*dot(axis,vec2(.171,-.984));
        float sheen=(.75+.53*wrap)*(.75+.6*k)*(.64+.36*shade);
        float tip=mix(.34,1.,s*.5+.5*u);
        vColor=hue*sheen*tip*(.77+.54*growth)*(1.-.54*lifted)*(.91+.54*min(1.,bright+uEnd));
        // 2026-12-17 일부 잎 끝에만 가느다란 이슬 반사. 매 프레임 다른 난수를 만들지 않는다.
        vColor+=vec3(.24,.29,.215)*step(.912,k)*wrap*pow(u,5.)*(1.-stem)*(1.-lifted);
        vLeaf=vec4(u,wing,growth*(1.-.44*lay),stem);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:/* glsl */`
      varying vec3 vColor;
      varying vec4 vLeaf;
      void main(){
        float vein=1.-smoothstep(.04,.25,abs(vLeaf.y));
        float coverage=(.56+.31*vLeaf.x)*vLeaf.z;
        gl_FragColor=vec4(vColor*(.79+.28*vein),coverage);
      }`
  });
  cover.forceSinglePass=true;
  const patch=new THREE.Mesh(geo,cover);
  patch.frustumCulled=false;patch.raycast=()=>{};patch.renderOrder=-2;patch.position.y=-99;
  scene.add(patch);
}
