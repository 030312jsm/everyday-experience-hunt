// 2026-12-16 창가 화분의 잎과 주맥. 창 사이에 같은 잎 실루엣이 반복되지 않도록 종과 방향을 달리한다.
import * as THREE from 'three';
export function windowPlant(parent,x,y,z,count,unit) {
  const positions=[],colors=[],uv=[],triangles=[];
  const low=x<0;
  const droop=x>2.4;
  const seed=x*873.662+z*462.219;
  const random=(i,j)=>THREE.MathUtils.euclideanModulo(Math.sin(seed+157.21*i+171.432*j)*69494.256,1);
  const steps=16, span=6;
  for(let i=0;i<count;i++) {
    const a=i*2.399963+seed+.23*random(i,1);
    const angle=(i+.4)/count;
    const radial=unit*(.32+angle*2.44)*(.83+.42*random(i,3));
    const len=unit*(3.58+1.45*random(i,4))*(low ? .79 : droop ? .94:1.07);
    const w=unit*(low ? .40 : droop ? .41:.57)*(.692+random(i,5)*.573);
    const offset=positions.length/3;
    const front=new THREE.Vector3(Math.sin(a),0,Math.cos(a));
    const side=new THREE.Vector3(front.z,0,-front.x);
    const root=new THREE.Vector3(x,y-unit*.49,z);
    const tip=(random(i,6)-.5)*unit*.68;
    const tint=new THREE.Color((low?[0x687040,0x475527,0x6f813b]:droop?[0x465d39,0x678153,0x75814e]:[0x49653b,0x577945,0x667b37])[i%3]);
    const curl=droop?1.11:low ? .66 : .864;
    for(let j=0;j<=steps;j++) {
      const t=j/steps;
      const lift=len*t*(1.-angle*curl*Math.pow(t,1.73));
      const p=root.clone().addScaledVector(front,radial*(.22*t+.78*t*t+.071))
        .addScaledVector(side,tip*Math.sin(t*3.42));
      p.y+=lift;
      const r=Math.max(.006,Math.pow(Math.sin(t*Math.PI),droop?.72:1.05))*w*(.21+t*1.27);
      for(let k=0;k<=span;k++){
        const u=k*2/span-1, edge=Math.abs(u);
        const q=p.clone().addScaledVector(side,r*u);
        q.y+=r*(.23*u*Math.sin(a*7+t*3.)-.388*edge*edge+.087*Math.cos(t*17+a)*edge);
        q.addScaledVector(front,-r*.35*edge*edge*(1.-t));
        const c=tint.clone().multiplyScalar((.43+.93*t)*(.91+.26*random(i,7))*(k===span/2?1.46:1));
        positions.push(q.x,q.y,q.z);colors.push(c.r,c.g,c.b);uv.push(k/span,t);
        if(j<steps&&k<span){
          const b=offset+j*(span+1)+k;
          triangles.push(b,b+span+1,b+1,b+1,b+span+1,b+span+2);
        }
      }
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setIndex(triangles);
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.computeVertexNormals();
  const wax=new THREE.MeshStandardMaterial({name:'Leaf lamina',vertexColors:true,roughness:.572,envMapIntensity:.26,side:THREE.DoubleSide});
  // 얇은 잎을 통과하는 산란광은 두꺼운 잎보다 연하다.
  wax.onBeforeCompile=sh=>{sh.fragmentShader=sh.fragmentShader.replace('#include <opaque_fragment>', [
    'outgoingLight+=diffuseColor.rgb*(.072+.124*(1.-abs(dot(normal,normalize(vViewPosition)))));',
    '#include <opaque_fragment>'].join('\n'));};
  wax.customProgramCacheKey=()=>'mori-soft-leaves';
  const plant=new THREE.Mesh(geo,wax);
  plant.receiveShadow=true;plant.castShadow=true;parent.add(plant);
}

// 2026-12-16 근경용 병은 유리와 내용물은 그대로 두고, 측정한 목 지름에 맞춰 끈 세 줄을 꼰다.
export function bottleCord(merge) {
  const pieces=[];
  function tube(curve,steps,r,sides=6,wrap=false){
    pieces.push(new THREE.TubeGeometry(curve,steps,r,sides,wrap));
  }
  const pi=Math.PI, V=(x,y,z)=>new THREE.Vector3(x,y,z);
  class Plait extends THREE.Curve {
    constructor(row,strand){super();this.row=row;this.strand=strand;}
    getPoint(t,target=new THREE.Vector3()){
      const a=2*pi*t, b=a*51+this.strand*pi*2/3+this.row*.923;
      const r=.059+.00161*Math.cos(b)+.00041*Math.sin(5*a+1.1)+this.row*.00036;
      return target.set(r*Math.sin(a),.1618+.00672*this.row+.0014*Math.sin(b)+.00057*Math.cos(4*a+1.4),r*Math.cos(a));
    }
  }
  for(let row=0;row<3;row++)for(let strand=0;strand<3;strand++)tube(new Plait(row,strand),255,.00186,5,true);
  const cord=(r,...p)=>tube(new THREE.CatmullRomCurve3(p.map(a=>V(...a))),p.length*8,r,7);
  // 방향이 다른 두 매듭 고리와 아래로 내려온 짧은 끈 끝
  cord(.00263,[-.028,.161,.055],[-.023,.165,.063],[-.016,.176,.062],[-.01,.177,.059],[-.007,.167,.057],[-.008,.159,.063],[-.017,.161,.067],[-.014,.168,.069],[-.004,.172,.063],[.004,.172,.059]);
  cord(.00246,[-.023,.175,.056],[-.016,.173,.060],[-.009,.16,.065],[-.002,.161,.064],[.002,.15,.072],[.007,.143,.079]);
  cord(.00222,[-.012,.172,.064],[-.017,.168,.063],[-.02,.161,.065],[-.026,.156,.063],[-.03,.153,.066]);
  // 2026-12-16 접힌 자리에서 조금씩 빠져나온 짧은 섬유. 기존 감은 실과 묶어 한 번에 그린다.
  let s=29511;
  const f=()=>((s=s*16807%2147483647)/2147483647);
  for(let i=0;i<65;i++){
    const row=i%3,t=(f()-.5)*.49;
    const plait=new Plait(row,i%2),p=plait.getPoint(t),r=V(p.x,0,p.z).normalize();
    const side=plait.getTangent(t<0?t+1:t).normalize().multiplyScalar(.00146+f()*.00366);
    const end=p.clone().addScaledVector(r,.00283+.0016*f()).add(side);
    end.y+=(f()-.5)*.00643;
    const via=p.clone().addScaledVector(r,.00281).addScaledVector(side,.41);
    tube(new THREE.QuadraticBezierCurve3(p,via,end),3,.000105+.000085*f(),3);
  }
  return merge(pieces);
}
// 2026-12-16 모서리를 자른 종이가 병에 닿으며 휘는 모양. 고리 한가운데는 실제로 뚫려 있다.
function paperStock(k) {
  const w=.044,h=.064,half=w/2,c=.0094;
  const s=new THREE.Shape();
  s.moveTo(-half+c,0);s.lineTo(half-c,0);s.lineTo(half,-c);
  for(let i=1;i<9;i++) s.lineTo(half,-c-(h-c)*i/8);
  for(let i=1;i<9;i++) s.lineTo(half-w*i/8,-h);
  for(let i=1;i<9;i++) s.lineTo(-half,-h+(h-c)*i/8);
  s.closePath();
  const hole=new THREE.Path();
  hole.absarc(0,-.008,.00228,0,Math.PI*2,false);s.holes.push(hole);
  const g=new THREE.ExtrudeGeometry(s,{curveSegments:8,bevelEnabled:false,depth:.00058});
  const p=g.getAttribute('position'), uv=g.getAttribute('uv'), n=g.getAttribute('normal');
  const pigment=new Float32Array(3*p.count);
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i),y=p.getY(i),u=x/half,t=-y/h;
    const wave=.00152*Math.sin((u+.5)*2+k)*t*t*t;
    const f=.00042+.00031*Math.cos(k+2.16),v=Math.max(0,u+t-1.2),fold=f*v*v;
    p.setZ(i,p.getZ(i)-.00029-.00279*u*u*(.18+.82*t)+wave+fold);
    uv.setXY(i,.5+x/w,1-t);
    const nz=n.getZ(i),ink=Math.abs(nz)<.5?.47:1;
    if (ink===1) {
      const zx=(-.00558*u*(.18+.82*t)+.00304*Math.cos((u+.5)*2+k)*t*t*t+2*f*v)/half;
      const zy=(.00279*u*u*.82-.00456*Math.sin((u+.5)*2+k)*t*t-2*f*v)/h;
      const m=nz/Math.hypot(zx,zy,1);
      n.setXYZ(i,-zx*m,-zy*m,m);
    }
    pigment[i*3]=ink;pigment[i*3+1]=ink;pigment[i*3+2]=ink;
  }
  g.setAttribute('color',new THREE.BufferAttribute(pigment,3));
  return g;
}

export function finishBottle({rack,cork,merge}) {
  const rope=new THREE.MeshStandardMaterial({color:0xb68a55,roughness:.907,envMapIntensity:.196});
  const thin=new THREE.MeshStandardMaterial({color:0x956034,roughness:.893,envMapIntensity:.196});
  const brass=new THREE.MeshStandardMaterial({color:0xbe8649,roughness:.374,metalness:.701,envMapIntensity:.459});
  const g=bottleCord(merge);
  for(let k=1;k<=5;k++){
    const jar=rack[k];
    const [, , cap,tw,spare,tag,thread]=jar.g.children;
    // 코르크 원본의 작은 구멍은 보이게 두고 검게 뜨는 부분만 눌러 준다.
    cap.material=cork;cap.rotation.y=[0,0,.8,-.94,1.57,-1.964][k];
    tw.geometry=g;tw.material=rope;
    tag.geometry=paperStock(k);
    tag.material.vertexColors=true;
    tag.material.envMapIntensity=.603;
    tag.rotation.y=.258+.022*Math.sin(k*1.17);
    tag.rotation.z=[0,-.086,.065,-.051,.084,-.095][k];
    tag.position.z-=.0026;
    tw.position.set(0,0,0);tw.quaternion.identity();spare.visible=false;
    const eye=new THREE.Mesh(new THREE.TorusGeometry(.00275,.00063,6,24),brass);
    eye.position.set(0,-.008,.00047);eye.userData.kind=k;tag.add(eye);
    tag.updateMatrix();
    const q=eye.position.clone().applyMatrix4(tag.matrix);
    const line=new THREE.CatmullRomCurve3([
      new THREE.Vector3(.026,.159,.054),new THREE.Vector3(.027,.172,.052),
      new THREE.Vector3(.028,.179,.056),new THREE.Vector3(.028,.172,.061),
      new THREE.Vector3(.027,.159,.073),
      new THREE.Vector3(q.x+.00052,q.y+.004,q.z+.00167),q
    ]);
    thread.geometry=new THREE.TubeGeometry(line,36,.00085,7);
    thread.position.set(0,0,0);thread.quaternion.identity();thread.material=thin;
  }
}
