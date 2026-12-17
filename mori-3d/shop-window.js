// 2026-12-16 창 안을 지나갈 때 작업대 위 유백등과 그 뒤쪽 방의 깊이가 보이게 한다.
// 재질에 더하는 빛은 실제 전구 위치에서 계산한다. 이미 있는 창가 조명을 그대로 옮겨 쓴다.
import * as THREE from 'three';
import { connect, circuit } from './shop-lights.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

function kit() {
  const groups=new Map();
  const put=(m,g)=>{
    if(!groups.has(m)) groups.set(m,[]);
    groups.get(m).push(g.index?g.toNonIndexed():g);
  };
  const rod=(m,a,b,r,r2=r,n=12)=>{
    const v=new THREE.Vector3(...a),d=new THREE.Vector3(...b).sub(v);
    const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),d.clone().normalize());
    v.addScaledVector(d,.5);
    put(m,new THREE.CylinderGeometry(r2,r,d.length(),n).applyQuaternion(q).translate(v.x,v.y,v.z));
  };
  const ball=(m,p,size)=>put(m,new THREE.SphereGeometry(1,20,14).scale(...size).translate(...p));
  const hoop=(m,p,r,t,vertical=false)=>{
    const g=new THREE.TorusGeometry(r,t,7,48);
    if(!vertical) g.rotateX(Math.PI*.5);
    put(m,g.translate(...p));
  };
  const sheet=(m,p,size,angle=0)=>put(m,new THREE.BoxGeometry(...size).rotateY(angle).translate(...p));
  const turn=(m,p,points,n=54)=>put(m,new THREE.LatheGeometry(points.map(v=>new THREE.Vector2(...v)),n).translate(...p));
  const flush=parent=>{
    for(const [m,list] of groups) {
      const mesh=new THREE.Mesh(mergeGeometries(list),m);
      mesh.receiveShadow=true;parent.add(mesh);
      for(const g of list)g.dispose();
    }
  };
  return {put,rod,ball,hoop,sheet,turn,flush};
}
function brass(m){
  const mat=m.clone();
  mat.color.setHex(0xb48b51);mat.roughness=.34;mat.metalness=.71;
  mat.envMapIntensity=.46;
  return mat;
}
export function teaWindow({shop,steel,oak,alu,wf,fl,add,canvasTex,noAO}) {
  const {rod,ball,hoop,sheet,turn,flush}=kit();
  const gold=brass(steel);
  const x=2.098,z=3.044,y=2.106;
  // 법랑 갓을 돌려 깎은 단면과 실제 두께를 잡는다. 내부의 뜨거운 면은 아래에서만 보인다.
  const enamel=new THREE.MeshStandardMaterial({color:0x354038,metalness:.24,roughness:.36,envMapIntensity:.48});
  const milk=new THREE.MeshBasicMaterial({color:new THREE.Color(1,.697,.372).multiplyScalar(3.8)});
  const under=new THREE.MeshBasicMaterial({color:new THREE.Color(1,.485,.156).multiplyScalar(1.54)});
  rod(alu,[x,3.15,z],[x,3.308,z],.076,.067,32);
  rod(alu,[x,3.15,z],[x,y+.164,z],.0055);
  rod(gold,[x,3.107,z],[x,3.159,z],.0125);
  turn(gold,[x,y,z],[[0,.103],[.042,.103],[.045,.118],[.041,.129],[.028,.132],[.025,.166],[.012,.168],[.012,.20],[0,.202]]);
  turn(enamel,[x,y,z],[[.197,.004],[.198,.013],[.189,.019],[.152,.028],[.116,.05],[.095,.076],[.067,.115],[.034,.12],[.002,.115]]);
  hoop(gold,[x,y+.009,z],.195,.0056);
  turn(under,[x,y,z],[[.004,.065],[.045,.061],[.161,.013],[.197,.004]]);
  ball(milk,[x,y+.006,z],[.079,.072,.079]);
  hoop(gold,[x,y+.108,z],.056,.004);
  // 유백등 아래만 보이는 얇은 빛. 금속 갓과 천장 뒤로는 빛이 새지 않는다.
  fl.position.set(x,y-.056,z+.064);fl.color.setHex(0xffcd8c);fl.intensity=1.82;fl.distance=1.58;
  connect(circuit.tea,fl);
  connect(circuit.tea,milk,'color',.014);
  connect(circuit.tea,under,'color',.026);
  // 작업대의 얕은 다반과 컵 밑에 드리운 그늘. 손잡이와 주둥이는 위로 나온다.
  const tray=new THREE.MeshStandardMaterial({color:0x65402a,roughness:.515,envMapIntensity:.19});
  const rim=new THREE.MeshStandardMaterial({color:0xbd9264,roughness:.52,envMapIntensity:.23});
  sheet(tray,[1.903,1.192,3.088],[.70,.004,.348]);
  for (const z0 of [2.915,3.262]){
    sheet(tray,[1.903,1.202,z0],[.696,.024,.009]);
    sheet(rim,[1.903,1.214,z0],[.696,.002,.008]);
  }
  for (const x0 of [1.555,2.251]) sheet(tray,[x0,1.202,3.09],[.009,.024,.352]);
  for (const [a,b] of [[1.902,3.178],[2.032,3.138]]){
    turn(rim,[a,1.194,b],[[0,0],[.035,0],[.054,.004],[.057,.009],[.055,.011],[.034,.004],[.001,.004]]);
  }
  // 2026-12-16 뒤쪽 유리 칸의 얕은 창대와 상부 블라인드. 주방 선반은 전면 유리와 떨어져 있어 시차가 생긴다.
  for(const [a,b,count] of [[1.035,1.99,8],[2.098,3.114,6]]) {
    const left=a-.01,right=b+.01,m=(a+b)*.5;
    sheet(wf,[m,.744,2.407],[b-a+.09,.029,.113]);
    sheet(steel,[m,2.508,2.439],[b-a+.02,.039,.042]);
    for(let i=0;i<count;i++){
      const g=new THREE.BoxGeometry(b-a-.004,.004,.047).rotateX(-.60);
      add(g.translate(m,2.477-i*.036,2.437),wf,false);
    }
    for(const xx of [left+.1,right-.1])rod(alu,[xx,2.496,2.441],[xx,2.48-count*.036,2.441],.002);
    sheet(wf,[m,2.487-count*.036,2.443],[b-a,.012,.031]);
    const cordX=count>6 ? left+.049 : right-.052;
    for (const side of [-1,1]) {
      const z=2.472, a=cordX+.008*side, b=cordX+.0018*side;
      rod(wf,[a,2.492,z],[b,2.038,z+.013],.00136,.00112,6);
    }
    turn(gold,[cordX,2.016,2.485],[[.001,0],[.008,.001],[.0073,.007],[.004,.021],[.001,.024]],14);
    rod(alu,[cordX,2.032,2.485],[cordX,2.039,2.485],.004);
    // 뒷방 틀 안쪽 흔적. 유리칸 프레임과 4mm 간격을 둔다.
    for (const xx of [a+.002,b-.002])sheet(steel,[xx,1.622,2.414],[.007,1.745,.006]);
  }
  // 뒷방에 작은 나무 선반과 둥근 빈 찻잔. 앞쪽 탁자보다 어둡고 차가운 반사.
  const celadon=new THREE.MeshStandardMaterial({color:0xced6cd,roughness:.25,envMapIntensity:.44,emissive:0x131815});
  const walnut=new THREE.MeshStandardMaterial({color:0x624530,roughness:.58,envMapIntensity:.19});
  sheet(walnut,[1.62,1.718,1.679],[1.168,.031,.25]);
  sheet(walnut,[1.62,1.69,1.77],[1.163,.026,.021]);
  for(const xx of [1.134,2.089]){
    sheet(alu,[xx,1.627,1.594],[.015,.161,.029]);
    rod(alu,[xx,1.558,1.595],[xx,1.7,1.754],.008);
  }
  for(const [a,h,r] of [[1.224,.201,.065],[1.39,.138,.055],[1.758,.15,.06]]){
    turn(a>1.4?celadon:walnut,[a,1.734,1.685],[[0,0],[r*.87,0],[r,.008],[r,h*.73],[r*.72,h*.83],[r*.42,h*.88],[r*.42,h],[.001,h]],32);
    rod(steel,[a,1.734+h,1.685],[a,1.742+h,1.685],r*.46);
  }
  for(let i=0;i<3;i++)turn(celadon,[1.556,1.734+i*.021,1.692],[[0,0],[.039,.002],[.056,.02],[.064,.05],[.064,.055],[.058,.055],[.032,.01],[0,.012]],36);
  flush(shop);
  return teaDetails({shop,steel,add,canvasTex,noAO});
}
// 창 안 찻자리. 접어 놓은 린넨은 손잡이 위를 반 바퀴 감고, 뒤쪽 자락은 조금 짧다.
function teaDetails({shop,steel,add,canvasTex,noAO}) {
  const m = kit();
  const linen = canvasTex(192,768,(c,w,h)=>{
    c.fillStyle='#d1c7ae';c.fillRect(0,0,w,h);
    for (const edge of [0,h]) {
      const d=edge ? -1 : 1;
      for (const [at,size] of [[16,2],[32,12],[50,3],[57,2]]) {
        c.fillStyle=at===16?'#8e775864':'#405356';c.fillRect(0,edge+d*at,w,d*size);
      }
      c.fillStyle='#f0eedd9b';c.fillRect(0,edge+12*d,w,2*d);
    }
    for(let i=0;i<w;i+=2){
      c.fillStyle=i%4?'#391c061a':'#fff8d21e';c.fillRect(i,0,1,h);
    }
    for(let i=0;i<h;i+=2){
      c.fillStyle=i%4?'#6938121c':'#fff8f327'; c.fillRect(0,i,w,1);
    }
    for(const edge of [4,w-4]){
      c.fillStyle='#694f3926';c.fillRect(edge,0,2,h);
      c.fillStyle='#f7ecd7bc';for(let i=0;i<h;i+=5)c.fillRect(edge,i,1,3);
    }
  });
  const fabric=new THREE.MeshStandardMaterial({map:linen,roughness:.94,side:THREE.DoubleSide,envMapIntensity:.32});
  const spacers=new THREE.MeshStandardMaterial({color:0x24211d,roughness:.73,envMapIntensity:.24});
  const tea=new THREE.MeshStandardMaterial({color:0x4c2105,roughness:.17,metalness:.03,envMapIntensity:.8});
  m.rod(tea,[1.902,1.250,3.178],[1.902,1.256,3.178],.0392,.0401,36);
  m.hoop(tea,[1.902,1.256,3.178],.0397,.0007);
  for (const cx of [1.5275,2.0725]) {
    m.rod(steel,[cx-.084,1.027,3.349],[cx+.084,1.027,3.349],.0072,.0072,18);
    for (const d of [-1,1]){
      const x=cx+d*.073;
      m.rod(spacers,[x,1.027,3.307],[x,1.027,3.311],.013);
      m.rod(steel,[x,1.027,3.309],[x,1.027,3.35],.007);
      m.ball(steel,[cx+d*.084,1.027,3.349],[.0023,.00715,.00715]);
    }
  }
  m.flush(shop);
  const cols=34, rows=84, data=[],uv=[],indices=[];
  for(let j=0;j<=rows;j++){
    // 윗면에서 굽어지는 부분에 정점을 집중시킨다.
    const f=j/rows, a=f*2-1, t=Math.abs(a), side=Math.sign(a);
    for(let i=0;i<=cols;i++){
      const u=i/cols*2-1;
      const length=a<0 ? .227:.326+u*.009+.005*Math.cos(7*u+.8);
      const reach=t*(.029+(length-.029)*t);
      const rad=.01+.0007*Math.cos(u*6);
      const angle=Math.min(Math.PI/2,reach/rad), free=Math.max(0,reach-rad*Math.PI/2);
      const fall=free/.314;
      const edge=1-Math.exp(-free*18);
      const folds=Math.sin(8*u+.2+fall*.59)+.6*Math.sin(u*12.4-1+fall);
      const x=1.529+.057*u+edge*(.011*u-.004*Math.cos(u*5.2)+fall*.012);
      const y=1.027+rad*Math.cos(angle)-free;
      const z=3.349+side*(rad*Math.sin(angle)+edge*(.0089+.0061*folds+.0017*Math.sin(13*u+3*fall)));
      data.push(x,y,z);
      uv.push(i/cols,1-(.227+side*reach)/(.227+(a>0?length:.326)));
      if(i<cols&&j<rows){
        const id=j*(cols+1)+i,next=id+cols+1;
        indices.push(id,next,id+1,next,next+1,id+1);
      }
    }
  }
  const cloth=new THREE.BufferGeometry();
  cloth.setAttribute('position',new THREE.Float32BufferAttribute(data,3));cloth.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  cloth.setIndex(indices);cloth.computeVertexNormals();add(cloth,fabric);
  const shadowTex=canvasTex(128,256,(c,w,h)=>{
    c.filter='blur(7px)';c.fillStyle='#180f09b0';c.fillRect(26,21,74,195);
    c.filter='blur(4px)';c.fillStyle='#180f09b6';c.fillRect(27,20,62,98);
  });
  const shade=add(new THREE.PlaneGeometry(.244,.424).translate(1.526,.859,3.3076),
    new THREE.MeshBasicMaterial({map:shadowTex,transparent:true,opacity:.42,depthWrite:false}),false);
  noAO.push(shade);
  return cupVapour(shop,noAO);
}
// 잔 안의 차 표면에서 시작해 천천히 흐트러지는 김. 가까운 잔 위의 작은 부피만 따라간다.
function cupVapour(shop,noAO) {
  const phase={value:.7}, centre=new THREE.Vector3(1.902,1.264,3.178);
  const mat=new THREE.ShaderMaterial({
    uniforms:{cup:{value:centre},phase},transparent:true,side:THREE.BackSide,
    depthWrite:false,depthTest:true,
    vertexShader:`varying vec3 backPoint;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        backPoint=p.xyz;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`
      uniform float phase;uniform vec3 cup;varying vec3 backPoint;
      void main(){
        vec3 view=normalize(cameraPosition-backPoint);
        vec3 point=backPoint-cup+view*.0075;
        float mist=0.;
        for(int i=0;i<17;i++){
          if(point.y>.0 && point.y<.285){
            float h=point.y/.285;
            float wind=phase-point.y*7.6;
            float bend=.004+.020*h;
            vec2 centre=vec2(sin(2.07*wind+1.5*h)+.38*sin(5.2*wind+h),
                             cos(2.57*wind+.65*h)) * bend;
            centre.x+=.032*h*h;
            float radius=.012+.010*h+.003*sin(wind*3.);
            vec2 v=(point.xz-centre)/radius;
            vec2 u=(point.xz-centre*.84-vec2(.018*cos(2.5*wind),.009*sin(wind*5.)))/(radius*.61);
            float layer=exp(-dot(v,v))+.66*exp(-dot(u,u));
            mist+=layer*smoothstep(.0,.055,h)*(1.-smoothstep(.21,1.,h))*(.78+.22*cos(wind*3.6));
          }
          point+=view*.015;
        }
        gl_FragColor=vec4(.83,.709,.567,min(.285,mist*.086));
      }`
  });
  const cloud=new THREE.Mesh(new THREE.BoxGeometry(.232,.294,.215),mat);
  cloud.position.copy(centre);cloud.position.y+=.147;
  cloud.name='mori-tea';cloud.frustumCulled=true;shop.add(cloud);noAO.push(cloud);
  return (time,z,still)=>{
    cloud.visible=z>3.58;
    if(cloud.visible && !still) phase.value=time;
  };
}

// 2026-12-16 문 안쪽에 걸린 종이표는 손잡이와 같은 축으로 회전한다. 앞뒤 인쇄가 반대로 비치지 않게 뒷면을 막는다.
// 유리문의 안쪽 상단에 달린 도어 클로저. 문짝과 상부 문틀 사이 두 팔의 길이는 고정이다.
function doorFittings(door, steel) {
  const H=2.219, main=kit(), wall=kit();
  const alloy=(color,roughness,metalness)=>new THREE.MeshStandardMaterial({
    color,roughness,metalness,envMapIntensity:.42
  });
  const bronze=alloy(0x635142,.44,.61), cap=brass(steel);
  const anodized=alloy(0x272525,.51,.48), rubber=alloy(0x130f0c,.87,.02);
  const surround=new THREE.Group();surround.position.copy(door.position);
  surround.name='mori-door-head';door.parent.add(surround);
  const casting=(m,x,y,z,w,h,d,r)=>main.put(m,new RoundedBoxGeometry(w,h,d,2,r).translate(x,y,z));
  const screw=(parts,x,y,z,r,sign=1)=>{
    parts.rod(bronze,[x,y,z],[x,y,z+sign*.0019],r,r*.91,10);
    parts.sheet(rubber,[x,y,z+sign*.00201],[r*1.42,r*.26,.00038]);
  };
  // 위쪽 알루미늄 바에 고정된 주물 하우징과 양 끝의 검은 플러그, 세로축의 얇은 와셔.
  main.sheet(rubber,[.223,H-.033,-.025],[.251,.051,.006]);
  casting(bronze,.223,H-.047,-.053,.244,.073,.055,.006);
  casting(anodized,.224,H-.064,-.054,.248,.038,.052,.004);
  for(const x of [.097,.348]) {
    main.sheet(anodized,[x,H-.047,-.055],[.01,.065,.044]);
    screw(main,x,H-.045,-.077,.0037,-1);
  }
  const px=.163,pz=-.061;
  main.rod(bronze,[px,H-.018,pz],[px,H+.012,pz],.012);
  main.rod(cap,[px,H+.006,pz],[px,H+.010,pz],.014);
  main.rod(anodized,[px,H+.019,pz],[px,H+.026,pz],.009,.009,6);
  // 문틀 쪽 암의 위치는 문이 움직여도 바뀌지 않는다.
  const bx=.382,bz=-.088;
  wall.sheet(anodized,[bx,H+.036,-.045],[.078,.036,.012]);
  wall.sheet(bronze,[bx,H+.045,-.071],[.052,.013,.055]);
  wall.rod(bronze,[bx,H+.021,bz],[bx,H+.052,bz],.009);
  for(const x of [bx-.029,bx+.029]) screw(wall,x,H+.036,-.051,.0035,-1);
  // 유리와 손잡이 사이의 얇은 고무링과 접시나사. 반대쪽 손잡이도 같은 축을 공유한다.
  for(const side of [-1,1]) {
    for(const y of [.835,1.445]){
      const x=.87;
      main.rod(rubber,[x,y,.005*side],[x,y,.009*side],.0345,.0345,20);
      main.hoop(bronze,[x,y,.0169*side],.027,.0011,true);
      for(const u of [-1,1]) screw(main,x+u*.022,y,.017*side,.0028,side);
    }
    // 문 손잡이와 같은 쪽 세로 바의 잠금장치 마감.
    const x=.96,y=1.105;
    main.rod(rubber,[x,y,side*.0223],[x,y,side*.0245],.0208,.0207,24);
    main.rod(bronze,[x,y,side*.0245],[x,y,side*.0284],.0196,.0178,24);
    main.rod(cap,[x,y,side*.0284],[x,y,side*.0306],.012,.011,24);
    main.hoop(bronze,[x,y,.0307*side],.009,.0008,true);
    main.sheet(rubber,[x,y-.002,side*.03087],[.0028,.012,.00032]);
  }
  main.sheet(bronze,[.9907,1.119,0],[.0018,.192,.03]);
  wall.sheet(bronze,[.9988,1.119,-.001],[.0018,.144,.036]);
  wall.sheet(rubber,[.9977,1.133,0],[.0006,.035,.015]);
  for(const y of [1.04,1.195]){
    main.rod(anodized,[.9916,y,0],[.9925,y,0],.0038,.0036,10);
    main.sheet(rubber,[.9925,y,0],[.0003,.001,.0049]);
  }
  // 유리 둘레 안쪽에 물린 검은 패킹. 유리와 다른 깊이에 둬 비스듬히 볼 때 옆면이 보인다.
  const lip=.0065;
  for (const x of [.062,.928]) main.sheet(rubber,[x,1.1395,0],[lip,2.039,.018]);
  main.sheet(rubber,[.495,H-.062,0],[.874,lip,.018]);
  main.sheet(rubber,[.495,.123,0],[.874,lip,.018]);
  main.flush(door);wall.flush(surround);
  const A=.238,B=.248;
  function arm(length,y,inner){
    const link = new THREE.Group(), bars=kit();
    link.name=inner?'mori-lever':'mori-link';
    link.position.y=y;
    bars.put(anodized,new RoundedBoxGeometry(length,.0115,.017,1,.002).translate(length*.5,0,0));
    bars.rod(bronze,[0,-.006,0],[0,.006,0],.013,.0125);
    bars.rod(anodized,[length,-.006,0],[length,.007,0],.012);
    if(inner) {
      bars.rod(bronze,[length,-.009,0],[length,.025,0],.0064);
      bars.rod(cap,[length,.021,0],[length,.025,0],.0095);
    } else {
      bars.sheet(bronze,[.093,0,0],[.068,.013,.0185]);
    }
    bars.flush(link);surround.add(link);return link;
  }
  const lever=arm(A,H+.016,true), link=arm(B,H+.031,false);
  let then=NaN;
  function update(angle) {
    if (angle===then) return;
    then=angle;
    const ax=px*Math.cos(angle)+pz*Math.sin(angle), az=pz*Math.cos(angle)-px*Math.sin(angle);
    const dx=bx-ax,dz=bz-az,d=Math.hypot(dx,dz);
    const along=(A*A-B*B+d*d)/(2*d), off=Math.sqrt(Math.max(0,A*A-along*along));
    const ex=ax+(along*dx+off*dz)/d,ez=az+(along*dz-off*dx)/d;
    lever.position.x=ax;lever.position.z=az;lever.rotation.y=-Math.atan2(ez-az,ex-ax);
    link.position.x=bx;link.position.z=bz;link.rotation.y=-Math.atan2(ez-bz,ex-bx);
  }
  update(door.rotation.y);
  return update;
}

export function doorNotice({door,canvasTex,steel}) {
  const fit=doorFittings(door,steel);
  const {put,rod,hoop,ball,flush}=kit();
  const gold=brass(steel);
  const dark=new THREE.MeshStandardMaterial({color:0x4a3421,roughness:.61,envMapIntensity:.19});
  const tag=new THREE.Group();
  const angle = -.025;
  const hanger = new THREE.Group();
  hanger.position.set(.46,1.609,.023);
  hanger.rotation.z=angle;door.add(hanger);
  tag.scale.setScalar(.756);tag.position.set(0,-.149,0);hanger.add(tag);
  const print=canvasTex(768,304,(ctx,w,h)=>{
    ctx.fillStyle='#e6d1ae';ctx.fillRect(0,0,w,h);
    ctx.lineWidth=3;ctx.strokeStyle='#96734d';ctx.strokeRect(16,16,w-32,h-32);
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#332012';
    ctx.font='600 117px "IBM Plex Sans KR","Malgun Gothic",sans-serif';
    ctx.fillText('영 업 중',w*.5,h*.52);
    for(const x of [89,w-89]){ctx.fillStyle='#947347';ctx.fillRect(x-27,h*.52-2,54,4);}
  });
  const paper=new THREE.MeshStandardMaterial({map:print,color:0xfffaea,roughness:.85,envMapIntensity:.25,emissiveMap:print,emissive:0xffefd3,emissiveIntensity:.36});
  put(dark,new RoundedBoxGeometry(.306,.128,.012,2,.005));
  // 2026-12-16 골목에서 종이와 나무 바탕의 깊이가 같은 값으로 반올림돼 생기던 점멸을 막는다.
  // 실제 종이 두께는 유지하고, 그릴 때만 나무보다 앞에 둔다.
  Object.assign(paper,{polygonOffset:true,polygonOffsetFactor:0,polygonOffsetUnits:-3});
  put(paper,new THREE.PlaneGeometry(.294,.116).translate(0,0,.0063));
  for(const k of [-1,1]){
    rod(dark,[k*.108,.059,0],[k*.005,.197,-.007],.0027);
    hoop(gold,[k*.109,.061,0],.006,.0019,true);
    ball(gold,[k*.133,0,.007],[.0035,.0035,.002]);
  }
  rod(gold,[0,.194,-.018],[0,.194,-.004],.011,.008);
  ball(gold,[0,.194,-.003],[.01,.01,.007]);
  flush(tag);
  // 닫혀 있던 문이 돌면 걸쇠가 먼저 움직이고, 가벼운 판은 끈 길이에 맞춰 뒤따라 정지한다.
  let prior=0, velocity=0, offset=0;
  return (rotation,delta,still)=>{
    fit(rotation);
    const dt=Math.min(delta,.067), speed=(rotation-prior)/Math.max(delta,.001);prior=rotation;
    if (still || Math.abs(speed)>4) { offset=velocity=0; hanger.rotation.z=angle; return; }
    if (Math.abs(speed)+Math.abs(velocity)+Math.abs(offset)<.0003) return;
    const out=Math.min(.083,.0173*speed*speed);
    velocity+=((out-offset)*59.-velocity*5.64)*dt;
    offset+=velocity*dt;
    hanger.rotation.z=angle+offset;
  };
}

// 2026-12-16 가게에서 쓰는 종이표 묶음과 둥글게 감은 끈, 육각 연필.
// 가운데 상판의 실제 높이를 읽기 때문에 카운터 모델을 바꾸어도 떠 있지 않다.
export function workTools({shop,canvasTex,noAO}){
  const table=shop.getObjectByName('counter_center');
  if(!table)return;
  const surface=new THREE.Box3().setFromObject(table);
  const origin=surface.getCenter(new THREE.Vector3());
  const parent=new THREE.Group();
  parent.position.set(origin.x-.092,surface.max.y+.00038,origin.z-.045);
  parent.rotation.y=.342;
  parent.name='Tag work';
  const items=[];
  function piece(g,c) {
    const o=g.index?g.toNonIndexed():g;
    const colors=new Float32Array(o.attributes.position.count*3);
    const color=new THREE.Color(c);
    for(let i=0;i<colors.length;i+=3)color.toArray(colors,i);
    o.setAttribute('color',new THREE.BufferAttribute(colors,3));
    items.push(o);
  }
  const disk=(r,h,x,y,z,c,n=42,top=r)=>piece(new THREE.CylinderGeometry(top,r,h,n).translate(x,y,z),c);
  const tor=(r,t,x,y,z,c)=>piece(new THREE.TorusGeometry(r,t,6,48).rotateX(Math.PI/2).translate(x,y,z),c);
  const loop=(points,r,c)=>{
    const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
    piece(new THREE.TubeGeometry(curve,26,r,5,false),c);
  };
  // 종이표의 두 모서리를 잘라 냈다. 실이 걸린 구멍은 진한 종이 안쪽까지 보인다.
  const tag=new THREE.Shape();
  tag.moveTo(-.083,-.053);tag.lineTo(.062,-.053);tag.lineTo(.083,-.032);
  tag.lineTo(.083,.032);tag.lineTo(.062,.053);tag.lineTo(-.083,.053);tag.lineTo(-.083,-.053);
  const hole=new THREE.Path();hole.absarc(.061,0,.006,0,Math.PI*2,true);tag.holes.push(hole);
  const stack=new THREE.ExtrudeGeometry(tag,{depth:.0026,bevelEnabled:false,curveSegments:8}).rotateX(-Math.PI/2);
  for(let i=0;i<8;i++){
    piece(stack.clone().rotateY((i%2?1:-1)*.026*i).translate(-.034,.0027*i,.024),[0xc7a475,0xe4c68f,0xdbba80,0xffeaca][i%4]);
  }
  tor(.007,.0013,.026,.0223,.035,0x997137);
  loop([[-.052,.0031,.083],[-.05,.021,.087],[-.05,.024,.062],[-.049,.023,.005],[-.049,.022,-.039],[-.048,.001,-.042]],.00164,0x92623a);
  loop([[-.045,.003,.083],[-.046,.019,.085],[-.045,.023,.065],[-.046,.023,.006],[-.046,.022,-.042],[-.045,.001,-.043]],.00193,0xcd9960);
  // 6각 목재 연필. 끝부분은 깎아 연필심이 보이도록 한다.
  const pencil=(c,x,y,l,r,r2,n=6)=>{
    const g=new THREE.CylinderGeometry(r2,r,l,n).rotateZ(-Math.PI/2).translate(x,y,.112);
    piece(g,c);
  };
  pencil(0x354337,-.019,.006,.151,.0065,.0065);
  pencil(0xcca768,-.104,.006,.019,.00137,.0065);
  pencil(0x2f2924,-.115,.006,.004,.0003,.00137,10);
  pencil(0xc19259,.056,.006,.005,.00665,.00665,12);
  pencil(0x673425,.061,.006,.006,.0064,.0058,12);
  // 나무 실패와 꼬인 마끈. 한쪽 끝은 판에 닿을 때까지 내려와 있다.
  const sx=.139,sz=.013;
  disk(.044,.008,sx,.004,sz,0x915e39);
  disk(.039,.059,sx,.037,sz,0xb68752);
  for(let i=0;i<13;i++)tor(.0378+.00057*Math.sin(i*2.38),.0028,sx,.011+i*.00434,sz,[0xb68a5a,0xc99c65,0xb98552,0xad7f52][i%4]);
  disk(.044,.009,sx,.069,sz,0xcd9965);
  disk(.013,.001,sx,.0739,sz,0x744822);
  disk(.009,.001,sx,.0745,sz,0x392110);
  loop([[sx+.017,.019,.048],[.196,.003,.048],[.205,.0018,-.017],[.183,.0018,-.056],[.11,.0018,-.087],[.066,.0018,-.082]],.0017,0xc99a67);
  // 2026-12-16 종이표를 적는 가죽판. 단면과 눌린 테두리, 실이 끊겨 보이는 바늘땀.
  const padH=.0065,padW=.446,padD=.287,pcx=.023,pcz=.006,stampX=.312,stampZ=.056;
  for(const g of items)g.translate(0,padH,0);
  const roundPath=(g,x,z,w,h,r)=>{
    g.beginPath();g.moveTo(x+r,z);
    for(const [a,b,c,d] of [[x+w,z,x+w,z+h],[x+w,z+h,x,z+h],[x,z+h,x,z],[x,z,x+w,z]])g.arcTo(a,b,c,d,r);
    g.closePath();
  };
  const leather=canvasTex(762,490,(g,w,h)=>{
    let seed=5367;const rnd=()=>((seed=seed*16807%2147483647)/2147483647);
    const im=g.createImageData(w,h);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=(y*w+x)*4, edge=Math.min(x,y,w-x,h-y);
      const grain=Math.sin(y*.12+x*.07)*Math.sin(x*.027-y*.051);
      const n=(rnd()-.42)*23+(rnd()-.5)*18+7*grain+24*Math.exp(-edge/9);
      im.data[i]=80+n;im.data[i+1]=82+n;im.data[i+2]=57+n*.82;im.data[i+3]=255;
    }
    g.putImageData(im,0,0);
    roundPath(g,7,7,w-14,h-14,21);
    g.strokeStyle='#34311ede';g.lineWidth=3.2;g.stroke();
    roundPath(g,14,14,w-28,h-28,13);
    g.setLineDash([5,5]);g.strokeStyle='#3b281e';g.lineWidth=3.8;g.stroke();
    g.strokeStyle='#b48d53';g.lineWidth=1.94;g.stroke();
  });
  const matG=new RoundedBoxGeometry(padW,padH,padD,2,.0028);
  const uv=matG.getAttribute('uv'),pos=matG.getAttribute('position');
  for(let i=0;i<pos.count;i++)uv.setXY(i,.5+pos.getX(i)/padW,.5-pos.getZ(i)/padD);
  const pad=new THREE.Mesh(matG,new THREE.MeshStandardMaterial({map:leather,roughness:.68,envMapIntensity:.197}));
  pad.position.set(pcx,padH/2,pcz);pad.receiveShadow=true;parent.add(pad);
  // 나무 도장. 손잡이는 따로 깎고, 밑판의 잉크 고무와 황동 띠는 끊어 준다.
  const seal=(pts,c)=>piece(new THREE.LatheGeometry(pts.map(([x,y])=>new THREE.Vector2(x,y)),32).translate(stampX,0,stampZ),c);
  disk(.039,.0038,stampX,.002,stampZ,0x241712);
  seal([[.04,.0036],[.041,.004],[.044,.007],[.044,.018],[.041,.021],[.021,.027],[.02,.032],[.013,.033]],0x633518);
  tor(.0428,.00124,stampX,.016,stampZ,0x3e2315);
  disk(.0204,.009,stampX,.0364,stampZ,0xb07a3b,36,.018);
  seal([[.017,.04],[.015,.043],[.013,.051],[.013,.061],[.015,.071],[.019,.081],[.026,.094],[.029,.102],[.0295,.108],[.027,.116],[.022,.122],[.015,.126],[.007,.127],[0,.127]],0x58301c);
  tor(.0177,.0016,stampX,.041,stampZ,0x8d5a2e);
  tor(.0287,.00135,stampX,.101,stampZ,0x71381d);
  disk(.0062,.0017,stampX,.127,stampZ,0xb08a57,20);
  // 닫힌 원형 인주. 경첩을 끼우는 이음과 뚜껑의 말아 올린 가장자리.
  const abx=.313,abz=-.083;
  disk(.058,.018,abx,.009,abz,0x2c2820);
  disk(.059,.008,abx,.021,abz,0x405044);
  tor(.058,.0014,abx,.018,abz,0x9c7442);
  tor(.0564,.0018,abx,.0246,abz,0x747656);
  tor(.044,.00097,abx,.025,abz,0x283527);
  disk(.02,.0005,abx,.0255,abz,0x58624a,36);
  // 상판의 작은 접촉 그림자는 박스보다 조금 넓게. 높이 차이가 작은 물품은 한 장으로 그린다.
  const grounding=canvasTex(686,429,(g,w,h)=>{
    g.setTransform(820,0,0,820,w*.5-63,h*.5);
    g.fillStyle='#1e1009';g.shadowColor='rgba(27,10,3,.88)';g.shadowOffsetX=2;g.shadowOffsetY=3;g.shadowBlur=10;
    roundPath(g,pcx-padW/2,pcz-padD/2,padW,padD,.01);g.fill();
    for(const [x,z,r] of [[stampX,stampZ,.041],[abx,abz,.058]]){
      g.beginPath();g.arc(x,z,r,0,Math.PI*2);g.fill();
    }
    g.fillStyle='rgba(32,12,6,.32)';g.shadowBlur=17;
    g.beginPath();g.ellipse(stampX+.025,stampZ+.036,.031,.058,-.63,0,Math.PI*2);g.fill();
  });
  const under=new THREE.Mesh(new THREE.PlaneGeometry(686/820,429/820).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({map:grounding,transparent:true,depthWrite:false,opacity:.72}));
  under.position.set(63/820,.00012,0);parent.add(under);noAO.push(under);
  const all=new THREE.Mesh(mergeGeometries(items),new THREE.MeshStandardMaterial({vertexColors:true,metalness:.026,roughness:.69,envMapIntensity:.28}));
  all.receiveShadow=true;
  parent.add(all);
  for(const g of items)g.dispose();
  // 높이와 재질이 다른 종이, 끈, 연필의 접촉 그림자를 한 장으로 만들어 한 번에 그린다.
  const cover=canvasTex(512,512,(g,w,h)=>{
    g.setTransform(930,0,0,930,w*.5,h*.5);
    g.fillStyle='rgba(21,9,4,.74)';
    g.shadowColor='#210b03';g.shadowOffsetX=3;g.shadowOffsetY=4;g.shadowBlur=16;
    g.fillRect(-.117,-.031,.166,.111);g.beginPath();g.arc(sx,sz,.044,0,Math.PI*2);g.fill();
    g.shadowBlur=4;g.shadowOffsetY=1;
    g.fillRect(-.112,.107,.173,.01);
  });
  const shade=new THREE.Mesh(new THREE.PlaneGeometry(.55,.55).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({map:cover,transparent:true,depthWrite:false,opacity:.73,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
  shade.position.y=padH+.0002;
  parent.add(shade);noAO.push(shade);
  shop.add(parent);
}
// 왼쪽 아치 안에는 등갓을 감싼 린넨, 나무 스피커의 천 그릴과 금속 다이얼만 보탠다.
export function alcoveFinish({shop,cx,NZ,lamp,canvasTex,steel,alu}){
  const {hoop,rod,put,sheet,flush}=kit();
  const B=brass(steel);
  const linen=canvasTex(512,256,(g,w,h)=>{
    let seed=3578;
    const rnd=()=>((seed=seed*16807%2147483647)/2147483647);
    const sh=g.createLinearGradient(0,0,0,h);
    for(const [t,c] of [[0,'#694b2d'],[.025,'#a18560'],[.105,'#ceaf83'],[.573,'#fff8e8'],[.94,'#d9ba88'],[.98,'#b2976d'],[1,'#775834']])sh.addColorStop(t,c);
    g.fillStyle=sh;g.fillRect(0,0,w,h);
    for(let i=0;i<w;i+=1.8){
      g.fillStyle='rgba(84,44,9,'+(.019+.066*rnd())+')';
      g.fillRect(i,0,.8+rnd()*.562,h);
    }
    for(let i=0;i<h;i+=2.1){
      g.fillStyle='rgba(119,79,17,'+(.03+.079*rnd())+')';
      g.fillRect(0,i,w,.82+rnd()*.5);
    }
  });
  const paper=lamp.material;
  paper.emissiveMap=linen;paper.map=linen;paper.emissive.setRGB(1,.448,.117);
  paper.emissiveIntensity=2.879; paper.needsUpdate=true;
  hoop(B,[cx-.32,1.566,NZ+.208],.139,.0032);
  hoop(B,[cx-.32,1.23,NZ+.208],.146,.0037);
  hoop(B,[cx-.32,1.183,NZ+.208],.065,.0024);
  const grille=canvasTex(256,160,(g,w,h)=>{
    g.fillStyle='#412c22';g.fillRect(0,0,w,h);
    for(let i=0;i<w;i+=3){g.fillStyle='#886645';g.fillRect(i,0,1,h);}
    for(let i=0;i<h;i+=4){g.fillStyle='#301d16';g.fillRect(0,i,w,1.4);}
  });
  const cloth=new THREE.MeshStandardMaterial({color:0xc29c6a,roughness:.92,map:grille,envMapIntensity:.22});
  put(cloth,new THREE.PlaneGeometry(.203,.182).translate(cx+.239,1.291,NZ+.307));
  for(const y of [1.247,1.328]){
    rod(alu,[cx+.37,y,NZ+.302],[cx+.37,y,NZ+.328],.021,.019,24);
    rod(B,[cx+.37,y,NZ+.329],[cx+.37,y,NZ+.333],.018,.017,24);
    sheet(alu,[cx+.37,y+.009,NZ+.3333],[.0018,.012,.0011]);
  }
  sheet(B,[cx+.237,1.193,NZ+.309],[.205,.003,.002]);
  // 크림색 표지의 얇은 종이책 두 권을 눕혀 둔다.
  const paperStock=new THREE.MeshStandardMaterial({color:0xd7be94,roughness:.926,envMapIntensity:.19});
  for(const [height,a,x] of [[1.18,.16,.809],[1.214,.08,.785]]){
    sheet(paperStock,[cx+x,height,NZ+.178],[.166,.028,.202],a);
    sheet(alu,[cx+x,height-.0155,NZ+.178],[.172,.003,.208],a);
    sheet(alu,[cx+x,height+.0155,NZ+.178],[.172,.003,.208],a);
  }
  flush(shop);
}

// 2026-12-16 넓은 화면에서 드러나는 양옆의 닫힌 가게. 간판은 mori 하나만 켜 둔다.
// 안쪽에 조명을 추가하지 않고 타일 줄눈과 건물 모서리·비가림 아래의 그늘을 한 장으로 읽는다.
export function laneShops({shop,Z1,SW,add,canvasTex,alu,steel,mat,glazing,noAO}){
  const {put,rod,sheet,flush}=kit();
  const z=Z1-.30, r=Z1+.04;
  const finish=canvasTex(1536,640,(c,w,h)=>{
    let seed=489;
    const rand=()=>((seed=1664525*seed+1013904223>>>0)/4294967296);
    const rect=(a,b,l,t,color)=>{c.fillStyle=color;c.fillRect(a,b,l,t);};
    const shade=(a,b,l,t,f)=>{const grad=c.createLinearGradient(a,b,a+l,b);f.forEach(([p,color])=>grad.addColorStop(p,color));rect(a,b,l,t,grad);};
    // 왼쪽의 작은 벽타일은 서로 다른 소성색이고 낮은 한 단은 빗물이 튀어 어둡다.
    rect(0,0,640,h,'#76736f');
    for(let j=0;j<74;j++)for(let i=-1;i<27;i++){
      const x=i*24+(j%2)*12,y=j*9;
      const v=180+Math.floor(26*rand());
      rect(x+.4,y+.34,23.24,8.18,'rgb('+v+','+(v+3)+','+(v+6)+')');
      rect(x+.65,y+.52,22.82,.72,'#fafcff40');
    }
    // 0~640 왼쪽 8.6m, 640~1536 오른쪽 16m. 셔터 덮개 위에만 멀리서 온 가게 불빛을 남긴다.
    rect(640,0,896,h,'#717879');
    const glow=c.createRadialGradient(654,288,4,654,288,196);
    glow.addColorStop(0,'#deba8a');glow.addColorStop(.55,'#9788775a');glow.addColorStop(1,'#76655500');
    rect(640,0,896,h,glow);
    for(let i=0;i<610;i++)rect(641+rand()*895,0,.6+rand()*3.2,h,'#06070806');
    for(let i=0;i<7700;i++)rect(rand()*w,rand()*h,.63+rand()*2,.7+rand()*1.6,i%2?'#26221f17':'#ccd9ec16');
    shade(0,0,640,h,[[0,'#080e18b0'],[.7,'#1931431f'],[.95,'#07121726'],[1,'#0c0a08a7']]);
    shade(640,0,896,h,[[0,'#0f1117c7'],[.026,'#09090710'],[.32,'#0d101713'],[1,'#0c1016de']]);
    const band=(a,b,l,t,up,down)=>{
      const gr=c.createLinearGradient(a,b,a,b+t);gr.addColorStop(0,up);gr.addColorStop(1,down);rect(a,b,l,t,gr);
    };
    band(0,0,w,191,'#080c10bb','#06070400');
    band(0,574,w,66,'#1a141000','#0d0a08e0');
    band(0,343,640,44,'#0302039b','#06060600');
    band(641,322,225,55,'#020303a1','#06060800');
    for(const [x,y,dx,dy] of [[-7.42,2.44,1.14,2.6],[-9.64,2.25,1.48,1.3]]){
      const a=(x+14)*640/8.6,b=(7.5-y)*h/7.64;
      c.save();c.shadowColor='#09080a';c.shadowBlur=9;c.shadowOffsetY=4;rect(a,b,dx*640/8.6,dy*h/7.64,'#131418');c.restore();
    }
    for(const a of [594,879])shade(a-7,0,19,h,[[0,'#09090800'],[.51,'#09090965'],[1,'#0b0a0900']]);
  });
  const skin=new THREE.MeshStandardMaterial({map:finish,color:0xa4a6a7,roughness:.83,envMapIntensity:.075});
  function wall(a,b,depth,u,v){
    const g=new THREE.PlaneGeometry(b-a,7.5-SW).translate((a+b)/2,(7.5+SW)/2,depth);
    const uv=g.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setX(i,(u+uv.getX(i)*(v-u))/1536);
    put(skin,g);
  }
  wall(-14,-5.4,z,1,639);wall(4.05,20.05,r,641,1535);
  const frame=new THREE.MeshStandardMaterial({color:0x515457,roughness:.52,metalness:.34,envMapIntensity:.118});
  const lip=new THREE.MeshStandardMaterial({color:0x807f78,roughness:.54,metalness:.43,envMapIntensity:.154});
  const box=(m,x0,x1,y0,y1,z0,z1)=>sheet(m,[(x0+x1)/2,(y0+y1)/2,(z0+z1)/2],[x1-x0,y1-y0,z1-z0]);
  // 닫힌 가게의 유리도 같은 건너편 거리를 반사하고, 점포 안은 불이 꺼져 있다.
  const glass=[];
  for(const [a,b,low,high,isDoor] of [[-7.4,-6.3,SW,2.4,true],[-9.6,-8.2,1,2.2,false]]){
    const bottom=isDoor ? .046 : low+.025, top=isDoor ? 2.10 : high-.02;
    box(mat,a,b,low,high,z+.004,z+.014);
    for(const x of [a,b]) {
      box(frame,x-.032,x+.032,low,high+.036,z+.008,z+.109);
      box(lip,x+.007,x+.017,low,high,z+.11,z+.116);
    }
    for(const y of (isDoor?[bottom,top,high]:[bottom,top]))box(frame,a,b,y-.035,y+.031,z+.015,z+.104);
    if(isDoor) {
      box(frame,a+.018,b-.018,SW,.071,z+.012,z+.085);
      box(lip,a-.066,b+.08,SW,-.046,z-.01,z+.376);
      box(alu,a-.08,b+.08,SW,-.08,z+.379,z+.411);
      box(frame,a,b,.119,.229,z+.056,z+.074);
      for(const y of [.765,1.223])rod(lip,[b-.131,y,z+.081],[b-.131,y,z+.197],.015);
      rod(lip,[b-.131,.707,z+.197],[b-.131,1.284,z+.197],.019);
      rod(steel,[b-.076,.65,z+.093],[b-.076,.65,z+.119],.022);
    } else {
      box(frame,(a+b)/2-.023,(a+b)/2+.023,low,high,z+.019,z+.106);
      box(lip,a-.044,b+.044,low-.028,low+.015,z+.013,z+.199);
    }
    for(const [y1,y2] of [[bottom,top],...(isDoor?[[top,high]]:[])]){
      glass.push(new THREE.PlaneGeometry(b-a-.057,y2-y1-.044).translate((a+b)/2,(y1+y2)/2,z+.044));
    }
  }
  const pane=add(mergeGeometries(glass),glazing,false);noAO.push(pane);
  for(const g of glass)g.dispose();
  // 얇은 빗물받이, 벽면을 따라 내려가는 홈통. 동선에서만 보이는 모서리에 골을 남긴다.
  for(const [x,d,a,b,h] of [[-6.017,z,-14,-5.4,3.41],[8.34,r,4.09,20,3.67]]){
    box(frame,a,b,h-.057,h+.025,d,d+.146);
    box(lip,a,b,h-.014,h+.004,d+.14,d+.156);
    box(alu,a,b,h-.106,h-.053,d+.009,d+.067);
    box(frame,a,b,SW,.083,d+.001,d+.062);
    box(lip,a,b,.074,.083,d+.05,d+.083);
    rod(frame,[x,.221,d+.089],[x,h-.019,d+.089],.044);
    for(const y of [.19,1.69,3.186]){
      rod(lip,[x,y,d+.089],[x,y+.026,d+.089],.051);
      box(frame,x-.073,x+.072,y,y+.024,d+.004,d+.076);
    }
    const bend=new THREE.CatmullRomCurve3([new THREE.Vector3(x,.23,d+.089),new THREE.Vector3(x,.104,d+.09),new THREE.Vector3(x,.003,d+.133),new THREE.Vector3(x,-.043,d+.244)]);
    put(frame,new THREE.TubeGeometry(bend,12,.044,12,false));
  }
  // 오른쪽 셔터의 끝막이와 말림통, 그 뒤 벽은 초광폭 화면 바깥까지 이어진다.
  box(frame,4.175,8.059,3.51,3.642,Z1+.055,Z1+.267);
  box(lip,4.185,8.047,3.506,3.521,Z1+.251,Z1+.275);
  for(const x of [4.708,7.929]){
    box(frame,x-.022,x+.022,.024,3.316,Z1+.099,Z1+.187);
    box(lip,x-.004,x+.004,.02,3.318,Z1+.195,Z1+.21);
  }
  box(frame,4.72,7.919,.039,.189,Z1+.086,Z1+.127);
  box(lip,4.72,7.919,.133,.149,Z1+.127,Z1+.145);
  for(const x of [5.243,7.433])box(alu,x-.105,x+.105,.066,.11,Z1+.129,Z1+.142);
  box(frame,8.13,8.164,.088,3.649,r,r+.112);
  for(let i=0;i<2;i++)box(alu,9.66+2.012*i,9.677+2.012*i,.08,3.59,r+.004,r+.012);
  // 모퉁이에서 돌아 나가는 벽체. 기존 골목 모형의 수직면이 x=13.5에 있다.
  box(frame,13.348,13.556,SW,5.44,r-.125,r+.121);
  box(alu,13.336,13.372,.063,5.44,r,r+.128);
  box(frame,13.414,13.514,SW,.101,r,6.148);
  box(frame,13.408,13.51,3.586,3.664,r,6.158);
  // 2026-12-16 부재는 조명별로 나누지 않고 같은 재질끼리 한 번만 그린다.
  flush(shop);
}

// 2026-12-16 옆문과 벽의 각 띠가 같은 문틀 치수를 공유한다. z가 클수록 가게 입구 쪽이다.
const jamb={lo:-.95,hi:-.05,h:2.30,trim:.095};
export const wallSpans=(x,start,end)=>x<0
  ? [[start,jamb.lo-jamb.trim],[jamb.hi+jamb.trim,end]]
  : [[start,end]];

export function sideDoor({shop,surfT,X}){
  // 원본 황동 한 덩어리에는 양쪽 벽등과 옷걸이가 함께 들어 있다. 옛 옷걸이 삼각형만 제외한다.
  const details=shop.getObjectByName('wall_details');
  details?.updateWorldMatrix(true,true);
  details?.traverse(o=>{
    if(!o.isMesh)return;
    if(o.material.name==='Smoked oak'){o.visible=false;return;}
    if(o.material.name!=='Aged brass')return;
    const g=o.geometry, v=new THREE.Vector3(), p=g.attributes.position;
    const indices=g.index?.array, n=indices?.length??p.count;
    const kept=[];
    for(let i=0;i<n;i+=3){
      const a=indices?indices[i]:i;
      v.fromBufferAttribute(p,a).applyMatrix4(o.matrixWorld);
      if(v.x<X+.24 && v.y>1.53 && v.y<1.81 && v.z>-.21 && v.z<1.04)continue;
      kept.push(a,indices?indices[i+1]:i+1,indices?indices[i+2]:i+2);
    }
    if(kept.length<n){o.geometry=g.clone();o.geometry.setIndex(kept);}
  });
  const {put,sheet,rod,ball,flush}=kit();
  const {lo,hi,h,trim}=jamb;
  const oak=new THREE.MeshStandardMaterial({name:'Passage oak',map:surfT('oak_b.jpg'),normalMap:surfT('oak_n.jpg',false),roughness:.66,envMapIntensity:.15,vertexColors:true});
  oak.normalScale.setScalar(.31);
  const dark=new THREE.MeshStandardMaterial({name:'Jamb shadow',color:0x382519,roughness:.79,envMapIntensity:.067});
  const metal=new THREE.MeshStandardMaterial({name:'Satin knob',color:0x947451,metalness:.62,roughness:.53,envMapIntensity:.32});
  // 널판마다 긴 쪽에 목리를 두고, 곡면이 얇게 빛을 받도록 가장자리를 둥글린다.
  const board=(x0,x1,a,b,l,r,tint,upright=b-a>r-l,round=.003)=>{
    const m=(a+b)*.5,c=(l+r)*.5;
    const g=new RoundedBoxGeometry(x1-x0,b-a,r-l,1,round).translate(X+(x0+x1)*.5,m,c);
    const {position:p,uv}=g.attributes, color=new Float32Array(p.count*3);
    for(let i=0;i<p.count;i++){
      const x=p.getX(i)-X,y=p.getY(i),z=p.getZ(i);
      uv.setXY(i,(upright?y:z)/1.64+c*1.16,(upright?z:y)/1.14+m*.72+x*.84);
      const shade=tint*(.83+.17*Math.min(1,y*5));
      color[i*3]=1.045*shade;color[i*3+1]=.938*shade;color[i*3+2]=.766*shade;
    }
    g.setAttribute('color',new THREE.BufferAttribute(color,3));
    put(oak,g);
  };
  // 문선, 문틀 홈과 아래의 닳은 문지방
  sheet(dark,[X+.022,h/2,(lo+hi)/2],[.018,h,hi-lo+.009]);
  for(const [left,right] of [[lo-trim,lo],[hi,hi+trim]]){
    board(-.002,.078,0,h,left,right,.77);
    board(.073,.082,.004,h,left+.009,right-.009,.83,true,.002);
  }
  board(-.002,.078,h,h+trim,lo-trim,hi+trim,.76);
  board(.073,.082,h,h+trim-.009,lo-trim+.009,hi+trim-.009,.84);
  board(.03,.097,0,.012,lo,hi,.54,false);
  // 44 mm 문짝. 두 판 사이 가로대가 벽의 몰딩과 다른 높이를 지나도록 한다.
  const L=lo+.005,R=hi-.005,le=L+.117,ri=R-.117;
  for(const z of [L,ri])board(.019,.063,.02,h-.004,z,z+.117,1.07);
  for(const [a,b] of [[.02,.207],[.832,1.001],[h-.14,h-.004]])
    board(.02,.063,a,b,le,ri,1.01);
  for(const [a,b] of [[.207,.832],[1.001,h-.14]]){
    board(.028,.052,a,b,le,ri,.93,true);
    const t=.019;
    for(const z of [le,ri-t])board(.048,.059,a,b,z,z+t,.745,true,.005);
    for(const y of [a,b-t])board(.048,.059,y,y+t,le+t,ri-t,.76,false,.005);
  }
  for(const y of [.286,1.18,h-.25]){
    rod(metal,[X+.071,y-.045,lo+.003],[X+.071,y+.045,lo+.003],.0068);
    sheet(metal,[X+.07,y,lo+.001],[.014,.068,.009]);
  }
  // 소형 무광 손잡이. 유리 현관의 긴 손잡이, 문패, 등은 이 안쪽 문에 반복하지 않는다.
  const y=.993,z=R-.06;
  rod(dark,[X+.062,y,z],[X+.066,y,z],.037,.037,20);
  rod(metal,[X+.065,y,z],[X+.073,y,z],.035,.032,20);
  rod(metal,[X+.072,y,z],[X+.111,y,z],.014,.012);
  ball(metal,[X+.117,y,z],[.025,.031,.031]);
  // 문에서 한 뼘 떨어진 벽에만 세 개의 고리를 고정한다.
  board(-.002,.036,1.597,1.718,.321,1.293,.865,false,.006);
  for(const z of [.369,1.245])rod(metal,[X+.034,1.653,z],[X+.038,1.653,z],.005,.005,8);
  for(const z of [.484,.807,1.13]){
    rod(metal,[X+.035,1.663,z],[X+.048,1.663,z],.023,.02);
    rod(metal,[X+.046,1.663,z],[X+.103,1.638,z],.008,.007);
    rod(metal,[X+.099,1.639,z],[X+.128,1.693,z],.008,.007);
    ball(metal,[X+.128,1.693,z],[.011,.013,.011]);
  }
  flush(shop);
}
