// 예배당 밖 "하늘에 떠 있는 섬" (노을, 겨울에는 눈·트리·눈사람)
// 미리보기에서 정한 배치를 그대로 만든다. 섬은 예배당과 다른 장면(scene)이고, 월드 좌표 x 를 OX 만큼 옮겨 둔다.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const ISLAND_OX = 300; // 섬의 월드 x 위치 (예배당은 x -22..22)
export const ISLAND_DOOR = { x: 0, z: 25.5 }; // 섬 교회 문 앞 (섬 기준 좌표)

export async function buildIsland(T, { winter = false, ver = '' } = {}) {
const BASE = './island/'; const VER = ver ? `?v=${ver}` : '';
const Q = { m: '1', c: '1', cs: '26', cz: '0', cl: '2', tod: 'sunset', tm: '1', bush: 'ball', blend: '1', m2: '1', ptr: '1.5708', pst: '1.5', plz: '1', edge: '2', md: '19', pond: '1', ps: '13', py: '-0.56', wf: '2', wfc: '1', props: '1', pmist: '1', gold: '1', winter: winter ? '1' : '0' };
const q = { get: (k) => (k in Q ? Q[k] : null) };
let WF_PTS_ = null, XLIGHTS_ = [], SNOWP_ = null, SNOWY_ = null; const WF_TEX_ = []; const SNB = 120, SNH = 70;
const SCN=new T.Scene();const sc=new T.Group();SCN.add(sc);
// sky gradient
const sk=document.createElement('canvas');sk.width=4;sk.height=512;const sg=sk.getContext('2d');const gr=sg.createLinearGradient(0,0,0,512);gr.addColorStop(0,'#6fb6ff');gr.addColorStop(.45,'#a8d8ff');gr.addColorStop(.75,'#ffe9f2');gr.addColorStop(1,'#fff6e6');sg.fillStyle=gr;sg.fillRect(0,0,4,512);
function skyG(deep){if(!deep)return;if(SUNSET){sg.clearRect(0,0,4,512);const g3=sg.createLinearGradient(0,0,0,512);g3.addColorStop(0,'#3b4f9a');g3.addColorStop(.3,'#7b74c4');g3.addColorStop(.5,'#e68fb0');g3.addColorStop(.64,'#ffb27a');g3.addColorStop(.75,'#ffd59a');g3.addColorStop(1,'#ffe9c8');sg.fillStyle=g3;sg.fillRect(0,0,4,512);skyTex.needsUpdate=true;SCN.fog.color.set('#f2b8a8');return;}sg.clearRect(0,0,4,512);const g2=sg.createLinearGradient(0,0,0,512);g2.addColorStop(0,'#3f8fe8');g2.addColorStop(.42,'#8cc6ff');g2.addColorStop(.62,'#cfe6ff');g2.addColorStop(1,'#f4f8ff');sg.fillStyle=g2;sg.fillRect(0,0,4,512);skyTex.needsUpdate=true;}
const skyTex=new T.CanvasTexture(sk);skyTex.colorSpace=T.SRGBColorSpace;
const sky=new T.Mesh(new T.SphereGeometry(400,32,16),new T.MeshBasicMaterial({map:skyTex,side:T.BackSide,fog:false}));sc.add(sky);
SCN.fog=new T.Fog('#d9ecff',120,330);
const SUNSET=q.get('tod')==='sunset';const hemi=new T.HemisphereLight(SUNSET?'#ffd6c0':'#ffffff',SUNSET?'#6a5a8a':'#9fb38a',SUNSET?1.15:1.6);sc.add(hemi);
const sun=new T.DirectionalLight(SUNSET?'#ffb070':'#fff4e0',SUNSET?2.8:2.4);sun.position.set(...(SUNSET?[-110,42,70]:[-60,90,40]));sun.castShadow=true;sc.add(sun.target);sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-80,right:80,top:80,bottom:-80,far:300});sc.add(sun);
const std=(c,o={})=>new T.MeshStandardMaterial({color:c,roughness:.85,...o});
// rng
let seed=7;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
const TM=q.get('tm')==='1'?await Promise.all(['tree_round','tree_cloud','tree_cypress'].map(n=>new GLTFLoader().loadAsync(BASE+n+'.glb'+VER).then(g=>{g.scene.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.material.metalness=0;}});return g.scene;}))):null;
const TMS=[6.5,7.5,7];
const M2=q.get('m2')==='1'?Object.fromEntries(await Promise.all(['islet','fountain','pathtile',...(q.get('pond')==='1'?['pond']:[]),...(q.get('props')==='1'?['bench','fence','flowers']:[]),...(q.get('winter')==='1'?['snowman','xtree']:[])].map(n=>new GLTFLoader().loadAsync(BASE+n+'.glb'+VER).then(g=>{g.scene.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.material.metalness=0;}});return [n,g.scene];})))):null;
const PTR=+(q.get('ptr')||0);const XT=[13,37];
// ---------- island ----------
const IC=new T.Vector3(0,0,14), IR=58;
function island(cx,cz,R,depth,y=0){
 const g=new T.Group();g.position.set(cx,y,cz);
 // grass top (slightly irregular)
 const top=new T.CircleGeometry(R,96);const p=top.attributes.position;
 for(let i=1;i<p.count;i++){const x=p.getX(i),yy=p.getY(i);const a=Math.atan2(yy,x);const k=1+0.06*Math.sin(a*5)+0.04*Math.sin(a*11+1);if(Math.hypot(x,yy)>R*0.98){p.setXY(i,x*k,yy*k);}}
 const grass=new T.Mesh(top,std('#8fd16a'));grass.rotation.x=-Math.PI/2;grass.receiveShadow=true;g.add(grass);
 // dirt rim
 const rim=new T.CylinderGeometry(R*1.0,R*0.96,2.2,96,1,true);const rp=rim.attributes.position;
 for(let i=0;i<rp.count;i++){const x=rp.getX(i),z=rp.getZ(i);const a=Math.atan2(z,x);const k=1+0.06*Math.sin(-a*5)+0.04*Math.sin(-a*11+1);rp.setX(i,x*k);rp.setZ(i,z*k);}
 const rimM=new T.Mesh(rim,std('#7a5a3a'));rimM.position.y=-1.1;g.add(rimM);
 // rocky underside cone
 const cone=new T.ConeGeometry(R*0.98,depth,64,12,true);cone.rotateX(Math.PI);const cp=cone.attributes.position;
 for(let i=0;i<cp.count;i++){const x=cp.getX(i),yy=cp.getY(i),z=cp.getZ(i);const a=Math.atan2(z,x);const n=1+0.12*Math.sin(a*7+yy*.3)+0.08*Math.sin(a*13-yy*.5)+0.1*(rnd()-.5);cp.setX(i,x*n);cp.setZ(i,z*n);}
 cone.computeVertexNormals();
 const rock=new T.Mesh(cone,std('#9b8a7a',{flatShading:true}));rock.position.y=-2.2-depth/2;g.add(rock);
 // moss band
 const moss=new T.Mesh(new T.CylinderGeometry(R*1.01,R*0.9,3,64,1,true),std('#6fb34d',{side:T.DoubleSide}));moss.position.y=-0.6;moss.scale.set(1,1,1);g.add(moss);
 sc.add(g);return g;
}
let main;
if(q.get('m')==='1'){const g=await new GLTFLoader().loadAsync(BASE+'island_m.glb'+VER);const S=IR/0.93;g.scene.scale.setScalar(S);g.scene.position.set(IC.x,-0.73*S+0.02,IC.z);g.scene.traverse(o=>{if(o.isMesh){o.receiveShadow=true;o.material.metalness=0;}});sc.add(g.scene);main=g.scene;}
else main=island(IC.x,IC.z,IR,48);
// small floating islets
const islets=[[-95,-10,10,14,6],[92,25,8,12,-4],[70,-55,6,9,12],[-75,70,7,10,-8],[20,95,5,8,4]];
if(M2){islets.forEach(([x,z,R,d,y],i)=>{const m=M2.islet.clone();const S=R*1.9;m.scale.setScalar(S);m.position.set(x,y-0.63*S*0.2,z);m.rotation.y=i*1.3;sc.add(m);});}
else islets.forEach(([x,z,R,d,y])=>{const g=island(x,z,R,d,y);for(let i=0;i<3;i++){tree(g,(rnd()-.5)*R,(rnd()-.5)*R,0.6+rnd()*0.4);} });
// ---------- chapel exterior (room: x -22..22, z -6.2..23.5, h 11.5) ----------
const ch=new T.Group();sc.add(ch);const CS=+(q.get('cs')||12.5);if(q.get('c')==='1'){ch.visible=false;const cg=await new GLTFLoader().loadAsync(BASE+'church_m.glb'+VER);cg.scene.scale.setScalar(CS);const CZ=+(q.get('cz')||12);cg.scene.position.set(0,0.95*CS,CZ);cg.scene.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.material.metalness=0;}});cg.scene.userData.isChurch=true;sc.add(cg.scene);}
const wallM=std('#fbf6ec'),trimM=std('#e8d9b8'),roofM=std('#6f8fd8',{roughness:.6}),winM=std('#bfe4ff',{emissive:'#7fb8e8',emissiveIntensity:.25,roughness:.2});
const body=new T.Mesh(new T.BoxGeometry(44.6,11.8,30.2),wallM);body.position.set(0,5.9,8.65);body.castShadow=true;body.receiveShadow=true;ch.add(body);
// base trim
const base=new T.Mesh(new T.BoxGeometry(45.4,1.2,31),trimM);base.position.set(0,0.6,8.65);ch.add(base);
// roof (gable along z)
const roofShape=new T.Shape();roofShape.moveTo(-24,0);roofShape.lineTo(0,10);roofShape.lineTo(24,0);roofShape.lineTo(-24,0);
const roofG=new T.ExtrudeGeometry(roofShape,{depth:32,bevelEnabled:false});roofG.translate(0,0,-16);
const roof=new T.Mesh(roofG,roofM);roof.position.set(0,11.8,8.65);roof.castShadow=true;ch.add(roof);
// steeple at entry side
const st=new T.Group();st.position.set(0,0,23.9);ch.add(st);
const tower=new T.Mesh(new T.BoxGeometry(7,26,7),wallM);tower.position.y=13;tower.castShadow=true;st.add(tower);
const spire=new T.Mesh(new T.ConeGeometry(5.4,11,4),roofM);spire.rotation.y=Math.PI/4;spire.position.y=31.5;spire.castShadow=true;st.add(spire);
const crossM=std('#f2c54a',{metalness:.6,roughness:.3,emissive:'#a8701a',emissiveIntensity:.3});
const cv1=new T.Mesh(new T.BoxGeometry(0.5,4,0.5),crossM);cv1.position.y=39;st.add(cv1);const ch1=new T.Mesh(new T.BoxGeometry(2.4,0.5,0.5),crossM);ch1.position.y=39.6;st.add(ch1);
// round window on tower
const rw=new T.Mesh(new T.CircleGeometry(1.6,32),winM);rw.position.set(0,20,3.52);st.add(rw);
const rwr=new T.Mesh(new T.TorusGeometry(1.7,0.25,8,32),trimM);rwr.position.set(0,20,3.55);st.add(rwr);
// door (on tower front, matches room door at x=0, z=23.5)
const doorM=std('#9a6a3e');const door=new T.Mesh(new T.BoxGeometry(4.2,6.4,0.4),doorM);door.position.set(0,3.2,3.6);st.add(door);
const arch=new T.Mesh(new T.CylinderGeometry(2.1,2.1,0.4,24,1,false,0,Math.PI),doorM);arch.rotation.x=Math.PI/2;arch.rotation.z=Math.PI/2;arch.position.set(0,6.4,3.6);st.add(arch);
const archT=new T.Mesh(new T.TorusGeometry(2.4,0.3,8,24,Math.PI),trimM);archT.position.set(0,6.4,3.7);st.add(archT);
// steps
for(let i=0;i<3;i++){const s=new T.Mesh(new T.BoxGeometry(8-i,0.35,1.2),trimM);s.position.set(0,0.18+i*0.0,4.3+(2-i)*1.1);s.position.y=0.175;st.add(s);}
// arched side windows
function archWin(x,y,z,ry){const g=new T.Group();g.position.set(x,y,z);g.rotation.y=ry;const w=new T.Mesh(new T.PlaneGeometry(2.6,4),winM);g.add(w);const a=new T.Mesh(new T.CircleGeometry(1.3,24,0,Math.PI),winM);a.position.y=2;g.add(a);const fr=new T.Mesh(new T.TorusGeometry(1.45,0.18,6,24,Math.PI),trimM);fr.position.set(0,2,0.02);g.add(fr);ch.add(g);}
[-2,4.5,11,17.5].forEach(z=>{archWin(-22.32,6,z,-Math.PI/2);archWin(22.32,6,z,Math.PI/2);});
[-15,-8,8,15].forEach(x=>archWin(x,6,23.77,0));
// ---------- path, plaza, garden ----------
const pathM=std('#f0dcb0');
if(M2){pathM.color.set('#ece8df');}
const path=new T.Mesh(new T.PlaneGeometry(6,30),pathM);path.rotation.x=-Math.PI/2;path.position.set(0,0.03,43);path.receiveShadow=true;sc.add(path);
const plaza=new T.Mesh(new T.CircleGeometry(9,48),pathM);plaza.rotation.x=-Math.PI/2;plaza.position.set(0,0.035,52);plaza.receiveShadow=true;sc.add(plaza);
// fountain
const PST=+(q.get("pst")||1.9);
if(M2){const S=3.2;const tile=(x,z,ry)=>{const m=M2.pathtile.clone();m.scale.setScalar(S);m.position.set(x,-0.12*S+0.06,z);m.rotation.y=ry;sc.add(m);};
 for(let z=24+S*0.95;z<44;z+=S*PST)tile(0,z,PTR);
 for(let x=9+S*0.95;x<(q.get('props')==='1'?32:37);x+=S*PST){tile(x,52,PTR+Math.PI/2);tile(-x,52,PTR+Math.PI/2);}
 if(q.get('plz')==='1'){const probe=M2.pathtile.clone();probe.scale.setScalar(S);probe.position.set(0,-0.12*S+0.06,0);probe.updateMatrixWorld(true);const topY=new T.Box3().setFromObject(probe).max.y;
  let img;probe.traverse(o=>{if(o.isMesh&&o.material.map&&!img)img=o.material.map.image;});
  const N=2048,cv=document.createElement('canvas');cv.width=cv.height=N;const g=cv.getContext('2d');const c=N/2,RW=9,k=c/RW;
  const crop=(sx,sy,sw,sh)=>{const t=document.createElement('canvas');t.width=sw;t.height=sh;t.getContext('2d').drawImage(img,sx,sy,sw,sh,0,0,sw,sh);return g.createPattern(t,'repeat');};
  const white=crop(10,250,390,360),beige=crop(690,500,100,130);
  g.fillStyle=white;g.fillRect(0,0,N,N);
  const rings=[[3.6,5.0],[5.0,6.3],[6.3,7.6],[7.6,9]];let seed=3;const rnd=()=>(seed=(seed*9301+49297)%233280)/233280;
  rings.forEach(([a,b],ri)=>{const n=Math.round(2*Math.PI*(a+b)/2/1.7);const off=rnd()*Math.PI;for(let i=0;i<n;i++){const t0=off+i*2*Math.PI/n,t1=t0+2*Math.PI/n;
   g.beginPath();g.arc(c,c,b*k,t0,t1);g.arc(c,c,a*k,t1,t0,true);g.closePath();g.save();g.translate(rnd()*300,rnd()*300);g.fillStyle=rnd()<0.22?beige:white;g.fill();g.restore();
   g.fillStyle=`rgba(${rnd()<.5?'255,250,240':'120,110,100'},${0.05+rnd()*0.07})`;g.fill();
   g.strokeStyle='rgba(95,88,80,0.85)';g.lineWidth=5;g.stroke();g.strokeStyle='rgba(255,255,255,0.35)';g.lineWidth=1.5;g.stroke();}});
  g.beginPath();g.arc(c,c,9*k-8,0,7);g.strokeStyle='rgba(110,100,90,0.9)';g.lineWidth=16;g.stroke();
  const tx=new T.CanvasTexture(cv);tx.colorSpace=T.SRGBColorSpace;tx.anisotropy=8;
  const pm=std('#ffffff');pm.map=tx;pm.roughness=0.85;
  const sideM=std('#d9d3c8');const disc=new T.Mesh(new T.CylinderGeometry(9,9.1,topY+0.3,64),[sideM,pm,sideM]);disc.position.set(0,(topY-0.3)/2,52);disc.receiveShadow=true;disc.userData.noSnow=true;disc.castShadow=true;sc.add(disc);plaza.visible=false;
 }
 path.visible=false;}
const fb=new T.Mesh(new T.CylinderGeometry(4,4.3,1.1,32),std('#e9e2d4'));fb.position.set(0,0.55,52);fb.castShadow=true;sc.add(fb);
const fw=new T.Mesh(new T.CylinderGeometry(3.6,3.6,0.2,32),std('#7fd0ff',{roughness:.1,emissive:'#3fa0e0',emissiveIntensity:.2}));fw.position.set(0,1.05,52);sc.add(fw);
const fc=new T.Mesh(new T.CylinderGeometry(0.5,0.7,2.4,16),std('#e9e2d4'));fc.position.set(0,2,52);sc.add(fc);
const ft=new T.Mesh(new T.SphereGeometry(0.8,16,12),std('#bfe8ff',{roughness:.1,transparent:true,opacity:.8}));ft.position.set(0,3.4,52);sc.add(ft);
// side paths
[[-1,1]].forEach(()=>{});
const p2=new T.Mesh(new T.PlaneGeometry(30,4),pathM);p2.rotation.x=-Math.PI/2;p2.position.set(-22,0.03,52);if(!M2)sc.add(p2);
const p3=new T.Mesh(new T.PlaneGeometry(30,4),pathM);p3.rotation.x=-Math.PI/2;p3.position.set(22,0.03,52);if(!M2)sc.add(p3);
if(M2){[fb,fw,fc,ft].forEach(o=>o.visible=false);const f=M2.fountain.clone();const S=4.6;f.scale.setScalar(S);f.position.set(0,0.95*S,52);sc.add(f);}
// trees
var BLEND=q.get('blend')==='1';
var aoTex=null,tuftTex=null;
function blendBase(parent,x,z,r){
 if(!aoTex){const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');const gr=g.createRadialGradient(64,64,0,64,64,64);gr.addColorStop(0,'rgba(20,40,10,.55)');gr.addColorStop(.5,'rgba(25,50,15,.3)');gr.addColorStop(1,'rgba(30,60,20,0)');g.fillStyle=gr;g.fillRect(0,0,128,128);aoTex=new T.CanvasTexture(c);
  const c2=document.createElement('canvas');c2.width=128;c2.height=128;const h=c2.getContext('2d');for(let i=0;i<34;i++){const bx=20+rnd()*88,len=50+rnd()*70,lean=(rnd()-.5)*40;const gr2=h.createLinearGradient(0,128,0,128-len);gr2.addColorStop(0,'#3f7a2a');gr2.addColorStop(1,['#8fd06a','#a6dc78','#7cc25a'][i%3]);h.strokeStyle=gr2;h.lineWidth=3+rnd()*3;h.lineCap='round';h.beginPath();h.moveTo(bx,128);h.quadraticCurveTo(bx+lean*0.3,128-len*0.5,bx+lean,128-len);h.stroke();}
  tuftTex=new T.CanvasTexture(c2);tuftTex.colorSpace=T.SRGBColorSpace;}
 const ao=new T.Mesh(new T.CircleGeometry(r*1.6,32),new T.MeshBasicMaterial({map:aoTex,transparent:true,depthWrite:false}));ao.rotation.x=-Math.PI/2;ao.position.set(x,0.05,z);ao.renderOrder=1;parent.add(ao);
 const tm=new T.MeshStandardMaterial({map:tuftTex,transparent:true,alphaTest:0.3,side:T.DoubleSide,roughness:1});
 const n=Math.round(7+r*2);for(let i=0;i<n;i++){const a=i/n*6.28+rnd()*0.5,d=r*(0.55+rnd()*0.6);const w=0.9+rnd()*0.9,hh=w*(0.8+rnd()*0.4);
  for(const ry of [0,Math.PI/2]){const p=new T.Mesh(new T.PlaneGeometry(w,hh),tm);p.position.set(x+Math.cos(a)*d,hh/2-0.05,z+Math.sin(a)*d);p.rotation.y=a+ry;parent.add(p);}}
}
function tree(parent,x,z,s=1,kind){if(TM){const k=kind!=null?kind:Math.floor(rnd()*3);const m=TM[k].clone();const S=TMS[k]*s;m.scale.setScalar(S);
 const sink=BLEND?[0.06,0.03,0.02][k]*S:0; m.position.set(x,0.95*S-sink,z);m.rotation.y=rnd()*6.28;parent.add(m);
 if(BLEND)blendBase(parent,x,z,[0.5,0.45,0.18][k]*S);
 return m;}const g=new T.Group();g.position.set(x,0,z);g.scale.setScalar(s);
 const tr=new T.Mesh(new T.CylinderGeometry(0.45,0.6,3.4,8),std('#8a5f3a'));tr.position.y=1.7;tr.castShadow=true;g.add(tr);
 const col=['#6cc35a','#7fd06a','#58b34f','#9adf7a'][Math.floor(rnd()*4)];
 [[0,4.6,0,2.4],[1.2,4,0.4,1.7],[-1.1,4.1,-0.3,1.8],[0.2,5.8,-0.2,1.7]].forEach(([a,b,c,rr])=>{const m=new T.Mesh(new T.IcosahedronGeometry(rr,1),std(col,{flatShading:true}));m.position.set(a,b,c);m.castShadow=true;g.add(m);});
 if(rnd()<0.35){[0,1,2].forEach(i=>{const f=new T.Mesh(new T.SphereGeometry(0.28,8,6),std('#ff8fb0'));f.position.set(Math.cos(i*2.1)*2,4.4+i*.5,Math.sin(i*2.1)*2);g.add(f);});}
 parent.add(g);return g;}
const trees=[[-34,40],[-40,28],[-30,62],[-44,50],[34,40],[40,28],[30,62],[44,50],[-14,66],[14,66],[-50,10],[50,10],[-48,-8],[48,-6],[-30,-14],[30,-14],[0,-20],[-18,-22],[18,-22]];
if(q.get('edge')==='1'){const keep=trees.filter(([x,z])=>Math.hypot(x,z-14)<45).map(([x,z])=>{const d=Math.hypot(x,z-14),f=Math.min(1,36/d);return [x*f,14+(z-14)*f];});keep.push([-36,12],[36,12],[-24,22],[24,22]);trees.length=0;trees.push(...keep);}
if(q.get('edge')==='2'){trees.length=0;const fixed=[[-16,26],[16,26],[-16,8],[16,8]];let sd=7;const rr=()=>(sd=(sd*16807)%2147483647)/2147483647;
 const bad=(x,z)=>{const d=Math.hypot(x,z-14);if(d>40||d<8)return true;if(Math.abs(x)<19&&z>-10&&z<30)return true;if(Math.abs(x)<9&&z>=30)return true;if(Math.hypot(x,z-52)<14)return true;if(q.get('winter')==='1'&&(Math.hypot(x+XT[0],z-XT[1])<9||Math.hypot(x-XT[0],z-XT[1])<6))return true;if(q.get('pond')==='1'){const PS_=+(q.get('ps')||9),dd=IR*0.99-0.875*PS_;if(Math.hypot(x-IC.x-Math.cos(Math.PI*0.18)*dd,z-IC.z-Math.sin(Math.PI*0.18)*dd)<PS_+5)return true;}if(Math.abs(z-52)<7&&Math.abs(x)<42)return true;return false;};
 for(let i=0;i<4000&&trees.length<+(q.get('nt')||12);i++){const a=rr()*Math.PI*2,r=Math.sqrt(rr())*40,x=Math.sin(a)*r,z=14+Math.cos(a)*r;if(bad(x,z))continue;if([...fixed,...trees].some(([u,v])=>Math.hypot(u-x,v-z)<+(q.get('md')||15)))continue;trees.push([x,z]);}}
trees.forEach(([x,z])=>tree(sc,x,z,0.9+rnd()*0.4,Math.abs(x)<22&&z<0?2:(rnd()<0.5?0:1)));
if(TM){[[-16,26],[16,26],[-16,8],[16,8]].forEach(([x,z])=>tree(sc,x,z,1,2));}
// flower beds
const fCols=['#ff7aa8','#ffd25a','#ffffff','#b48cff','#ff9a5a'];
for(let i=0;i<260;i++){const a=rnd()*Math.PI*2,rr=10+rnd()*44;const x=IC.x+Math.cos(a)*rr,z=IC.z+Math.sin(a)*rr;
 if(x>-24&&x<24&&z>-8&&z<26)continue; if(Math.abs(x)<4&&z>24&&z<60)continue; if(Math.hypot(x,z-52)<10)continue; if(Math.abs(z-52)<2.5&&Math.abs(x)<37)continue;
 if((M2&&M2.bench)){if(i%6||Math.hypot(x-IC.x-Math.cos(Math.PI*0.18)*45,z-IC.z-Math.sin(Math.PI*0.18)*45)<17)continue;const m=M2.flowers.clone();const S=1.1+rnd()*0.5;m.scale.setScalar(S);m.rotation.y=rnd()*6.28;m.position.set(x,0.71*S-0.08,z);sc.add(m);continue;}
 const f=new T.Mesh(new T.SphereGeometry(0.32,6,5),std(fCols[i%5]));f.position.set(x,0.35,z);sc.add(f);}
// bushes along path
const BUSH=q.get('bush')||'';
for(let z=28;z<44;z+=3.2){[-4.6,4.6].forEach(x=>{
 if(TM&&BUSH){const m=TM[0].clone();m.rotation.y=rnd()*6.28;
  if(BUSH==='topi'){const S=2.0;m.scale.setScalar(S);m.position.set(x,0.95*S,z);}               // mini lollipop topiary
  else {const S=2.6;m.scale.set(S*1.25,S,S*1.25);m.position.set(x,0.95*S-1.05*S,z);}            // round bush: trunk sunk into ground, crown only
  sc.add(m);return;}
 const b=new T.Mesh(new T.IcosahedronGeometry(1.1,1),std('#66be55',{flatShading:true}));b.position.set(x,0.8,z);b.castShadow=true;sc.add(b);});}
// benches
function bench(x,z,ry){if((M2&&M2.bench)){const m=M2.bench.clone();const S=2.1;m.scale.setScalar(S);m.position.set(x,0.46*S,z);m.rotation.y=ry;sc.add(m);return;}const g=new T.Group();g.position.set(x,0,z);g.rotation.y=ry;const wM=std('#c68a52');const s=new T.Mesh(new T.BoxGeometry(4,0.25,1.1),wM);s.position.y=1.1;g.add(s);const bk=new T.Mesh(new T.BoxGeometry(4,1.1,0.2),wM);bk.position.set(0,1.8,-0.5);g.add(bk);[-1.7,1.7].forEach(lx=>{const l=new T.Mesh(new T.BoxGeometry(0.2,1.1,1),std('#6b5a4a'));l.position.set(lx,0.55,0);g.add(l);});g.children.forEach(c=>c.castShadow=true);sc.add(g);}
bench(-11,52,Math.PI/2);bench(11,52,-Math.PI/2);bench(0,63,Math.PI);
// fence posts on edge with gaps
const PONDA=Math.PI*0.18;if((M2&&M2.bench)){const rr=IR*0.93,S=2.0,L=1.9*S*0.97,n=Math.floor(2*Math.PI*rr/L);for(let i=0;i<n;i++){const a0=i/n*Math.PI*2,a1=(i+1)/n*Math.PI*2,am=(a0+a1)/2;if(q.get('pond')==='1'){const da=Math.abs(((am-PONDA+Math.PI*3)%(Math.PI*2))-Math.PI);if(da<0.2)continue;}const x0=IC.x+Math.cos(a0)*rr,z0=IC.z+Math.sin(a0)*rr,x1=IC.x+Math.cos(a1)*rr,z1=IC.z+Math.sin(a1)*rr;const m=M2.fence.clone();m.scale.set(Math.hypot(x1-x0,z1-z0)/1.9,S,S);m.position.set((x0+x1)/2,0.4*S,(z0+z1)/2);m.rotation.y=-Math.atan2(z1-z0,x1-x0);sc.add(m);}}
else for(let i=0;i<90;i++){const a=i/90*Math.PI*2;if(q.get('pond')==='1'){let da=Math.abs(((a-PONDA+Math.PI*3)%(Math.PI*2))-Math.PI);let da2=Math.abs((((i+1)/90*Math.PI*2-PONDA+Math.PI*3)%(Math.PI*2))-Math.PI);if(da<0.19||da2<0.19)continue;}const k=1+0.06*Math.sin(-(-a)*5)*0+0;const rr=IR*0.93;const x=IC.x+Math.cos(a)*rr,z=IC.z+Math.sin(a)*rr;const p=new T.Mesh(new T.CylinderGeometry(0.18,0.18,1.6,6),std('#fff8ea'));p.position.set(x,0.8,z);sc.add(p);
 if(i%1===0){const a2=(i+1)/90*Math.PI*2;const x2=IC.x+Math.cos(a2)*rr,z2=IC.z+Math.sin(a2)*rr;const rl=new T.Mesh(new T.BoxGeometry(Math.hypot(x2-x,z2-z),0.18,0.18),std('#fff8ea'));rl.position.set((x+x2)/2,1.3,(z+z2)/2);rl.rotation.y=-Math.atan2(z2-z,x2-x);sc.add(rl);}}
// waterfall off the edge (side)
const wfA=Math.PI*0.18;const wx=IC.x+Math.cos(wfA)*IR*0.99,wz=IC.z+Math.sin(wfA)*IR*0.99;
const stream=new T.Mesh(new T.PlaneGeometry(4,22),std('#8fd8ff',{roughness:.1,emissive:'#4fb0f0',emissiveIntensity:.25}));stream.rotation.x=-Math.PI/2;stream.rotation.z=-(Math.PI/2-wfA);stream.position.set(IC.x+Math.cos(wfA)*(IR-10),0.04,IC.z+Math.sin(wfA)*(IR-10));sc.add(stream);
const wfC=document.createElement('canvas');wfC.width=64;wfC.height=256;const wg=wfC.getContext('2d');const wgr=wg.createLinearGradient(0,0,0,256);wgr.addColorStop(0,'rgba(200,240,255,.95)');wgr.addColorStop(.7,'rgba(200,240,255,.6)');wgr.addColorStop(1,'rgba(255,255,255,0)');wg.fillStyle=wgr;wg.fillRect(0,0,64,256);for(let i=0;i<40;i++){wg.fillStyle='rgba(255,255,255,.7)';wg.fillRect(rnd()*64,rnd()*256,2,20+rnd()*30);}
const wft=new T.CanvasTexture(wfC);
const wf=new T.Mesh(new T.PlaneGeometry(4.5,40),new T.MeshBasicMaterial({map:wft,transparent:true,side:T.DoubleSide,depthWrite:false}));wf.position.set(wx+Math.cos(wfA)*0.8,-19,wz+Math.sin(wfA)*0.8);wf.rotation.y=-wfA+Math.PI/2;sc.add(wf);
if(M2&&M2.pond){const PS=+(q.get('ps')||9);const u=new T.Vector3(Math.cos(wfA),0,Math.sin(wfA));const dist=IR*0.99-0.875*PS;const pm=M2.pond;pm.scale.setScalar(PS);const yo=+(q.get('py')||-0.52)*PS;pm.position.set(IC.x+u.x*dist,yo,IC.z+u.z*dist);pm.rotation.y=Math.atan2(u.x,u.z);sc.add(pm);
 stream.visible=false;const top=yo-0.3*PS;const fd=dist+(+(q.get('pf')||0.97))*PS;const ry=Math.atan2(u.x,u.z);const lx=Math.cos(ry)*0.073*PS,lz=-Math.sin(ry)*0.073*PS;const L=40;
 const c2=document.createElement('canvas');c2.width=128;c2.height=512;const g2=c2.getContext('2d');const gg=g2.createLinearGradient(0,0,0,512);gg.addColorStop(0,'rgba(95,150,200,0)');gg.addColorStop(.04,'rgba(95,150,200,.95)');gg.addColorStop(.25,'rgba(130,185,225,.95)');gg.addColorStop(.55,'rgba(185,225,248,.8)');gg.addColorStop(1,'rgba(235,248,255,0)');g2.fillStyle=gg;g2.fillRect(0,0,128,512);
 for(let i=0;i<70;i++){const x=rnd()*128,w=1+rnd()*3;const lg=g2.createLinearGradient(0,0,0,512);lg.addColorStop(0,'rgba(255,255,255,.55)');lg.addColorStop(1,'rgba(255,255,255,0)');g2.fillStyle=lg;g2.fillRect(x,rnd()*60,w,300+rnd()*212);}
 const sg=g2.createLinearGradient(0,0,128,0);sg.addColorStop(0,'rgba(0,0,0,1)');sg.addColorStop(.12,'rgba(0,0,0,0)');sg.addColorStop(.88,'rgba(0,0,0,0)');sg.addColorStop(1,'rgba(0,0,0,1)');g2.globalCompositeOperation='destination-out';g2.fillStyle=sg;g2.fillRect(0,0,128,512);
 const t2=new T.CanvasTexture(c2);t2.colorSpace=T.SRGBColorSpace;wf.material.map=t2;wf.material.needsUpdate=true;wf.geometry.dispose();wf.geometry=new T.PlaneGeometry(0.34*PS,L);wf.position.set(IC.x+u.x*fd+lx,top-L/2,IC.z+u.z*fd+lz);wf.renderOrder=2;
 if(q.get('wf')==='2'){wf.visible=false;const clipY=yo+0.40*PS;const cp=new T.Plane(new T.Vector3(0,1,0),-clipY);pm.traverse(o=>{if(o.isMesh){o.material=o.material.clone();o.material.clippingPlanes=[cp];}});
  const ry=Math.atan2(u.x,u.z);const side=new T.Vector3(Math.cos(ry),0,-Math.sin(ry));
  const lip=new T.Vector3(IC.x+u.x*(dist+0.86*PS),yo+0.6*PS,IC.z+u.z*(dist+0.86*PS)).addScaledVector(side,0.07*PS);
  // water ribbon texture: streaks, soft edges, fade at bottom
  const mk=(core)=>{const c=document.createElement('canvas');c.width=256;c.height=1024;const g=c.getContext('2d');
   const base=g.createLinearGradient(0,0,0,1024);if(core){base.addColorStop(0,'rgba(110,175,220,.95)');base.addColorStop(.06,'rgba(235,250,255,.98)');base.addColorStop(.14,'rgba(150,205,240,.92)');base.addColorStop(.5,'rgba(205,234,252,.7)');base.addColorStop(.8,'rgba(240,250,255,.25)');base.addColorStop(.95,'rgba(255,255,255,0)');}
   else{base.addColorStop(0,'rgba(255,255,255,0)');base.addColorStop(.15,'rgba(255,255,255,.25)');base.addColorStop(.7,'rgba(255,255,255,.3)');base.addColorStop(1,'rgba(255,255,255,0)');}
   g.fillStyle=base;g.fillRect(0,0,256,1024);
   for(let i=0;i<(core?160:60);i++){const x=rnd()*256,w=1+rnd()*(core?4:10),y0=rnd()*300,l=200+rnd()*700;const lg=g.createLinearGradient(0,y0,0,y0+l);lg.addColorStop(0,'rgba(255,255,255,0)');lg.addColorStop(.3,`rgba(255,255,255,${core?.5:.35})`);lg.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=lg;g.fillRect(x,y0,w,l);}
   if(core){for(let i=0;i<70;i++){g.fillStyle='rgba(60,120,175,.18)';g.fillRect(rnd()*256,rnd()*1024,1+rnd()*2,40+rnd()*200);}}
   g.globalCompositeOperation='destination-out';const sg=g.createLinearGradient(0,0,256,0);sg.addColorStop(0,'rgba(0,0,0,1)');sg.addColorStop(core?.1:.3,'rgba(0,0,0,0)');sg.addColorStop(core?.9:.7,'rgba(0,0,0,0)');sg.addColorStop(1,'rgba(0,0,0,1)');g.fillStyle=sg;g.fillRect(0,0,256,1024);
   const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t;};
  // path: arc over the lip then fall, slightly away from the cliff
  const N=60,H=58;const pts=[];WF_PTS_=pts;for(let i=0;i<=N;i++){const s=i/N;const drop=s*H;const out=0.9*Math.sqrt(drop)+drop*0.04;pts.push(lip.clone().addScaledVector(u,out).add(new T.Vector3(0,-drop,0)));}
  const ribbon=(w0,w1,bulge,tex,off,op)=>{const C=8;const pos=[],uv=[],idx=[];for(let i=0;i<=N;i++){const s=i/N;const w=w0+(w1-w0)*Math.pow(s,0.7);for(let j=0;j<=C;j++){const a=j/C-0.5;const p=pts[i].clone().addScaledVector(side,a*w).addScaledVector(u,off+(0.25-a*a)*bulge*w);pos.push(p.x,p.y,p.z);uv.push(j/C,1-s);}}
   for(let i=0;i<N;i++)for(let j=0;j<C;j++){const a=i*(C+1)+j,b=a+C+1;idx.push(a,b,a+1,b,b+1,a+1);}
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);
   tex.flipY=true;tex.wrapT=T.RepeatWrapping;WF_TEX_.push(tex);const m=new T.Mesh(g,new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:op===1,alphaTest:op===1?0.02:0,side:T.DoubleSide,opacity:op,fog:true}));m.renderOrder=-1;sc.add(m);return m;};
  ribbon(0.36*PS,0.55*PS,0.5,mk(true),0,1);ribbon(0.5*PS,0.95*PS,0.6,mk(false),0.25,0.9);
  // foam at lip and mist puffs along/below
  const pc=document.createElement('canvas');pc.width=pc.height=128;const pg=pc.getContext('2d');const gr=pg.createRadialGradient(64,64,0,64,64,64);gr.addColorStop(0,'rgba(255,255,255,.9)');gr.addColorStop(.5,'rgba(255,255,255,.35)');gr.addColorStop(1,'rgba(255,255,255,0)');pg.fillStyle=gr;pg.fillRect(0,0,128,128);const pt=new T.CanvasTexture(pc);
  const puff=(p,s,o)=>{const sp=new T.Sprite(new T.SpriteMaterial({map:pt,transparent:true,depthWrite:false,opacity:o}));sp.position.copy(p);sp.scale.setScalar(s);sp.renderOrder=4;sc.add(sp);};
  for(let i=0;i<6;i++)puff(pts[1+Math.floor(rnd()*3)].clone().addScaledVector(side,(rnd()-.5)*0.4*PS).addScaledVector(u,0.3),1.2+rnd()*1.2,0.45);
  if(q.get('pmist')==='1'){const pc0=new T.Vector3(IC.x+u.x*dist,0,IC.z+u.z*dist);for(let i=0;i<16;i++){const a=rnd()*Math.PI*2,d=rnd()*PS*1.15;const sz=4+rnd()*4;puff(pc0.clone().add(new T.Vector3(Math.cos(a)*d,sz*0.5+0.3,Math.sin(a)*d)),sz,0.2+rnd()*0.12);}
   for(let i=0;i<10;i++){puff(lip.clone().addScaledVector(u,1+rnd()*4).addScaledVector(side,(rnd()-.5)*PS*0.8).add(new T.Vector3(0,-1-rnd()*5,0)),5+rnd()*6,0.2+rnd()*0.15);}}
  for(let i=0;i<34;i++){const k=Math.floor(N*0.5+rnd()*N*0.45);puff(pts[k].clone().addScaledVector(side,(rnd()-.5)*(0.6+k/N)*PS).addScaledVector(u,(rnd()-.3)*3),4+rnd()*8*(k/N),0.3+rnd()*0.25);}
 }
}
// clouds
// realistic cloud: many soft billowy sprites, lit from above (white top, blue-grey belly)
let puffTex=null;
function makePuff(){const N=4;const out=[];for(let v=0;v<N;v++){const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');
 for(let i=0;i<26;i++){const a=rnd()*Math.PI*2,d=Math.pow(rnd(),0.7)*70,x=128+Math.cos(a)*d,y=128+Math.sin(a)*d*0.8,r=30+rnd()*46;
  const gr=g.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,'rgba(255,255,255,.55)');gr.addColorStop(.55,'rgba(255,255,255,.28)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.beginPath();g.arc(x,y,r,0,7);g.fill();}
 // soft vignette so edges fade
 g.globalCompositeOperation='destination-in';const m=g.createRadialGradient(128,128,40,128,128,128);m.addColorStop(0,'rgba(0,0,0,1)');m.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=m;g.fillRect(0,0,256,256);
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;out.push(t);}return out;}
function cloud2(x,y,z,s){if(!puffTex)puffTex=makePuff();const g=new T.Group();g.position.set(x,y,z);sc.add(g);
 const W=9*s,H=3.2*s,D=5*s;const n=Math.round(26+s*6);
 for(let i=0;i<n;i++){
  // flattish bottom, domed top
  const u=(rnd()*2-1),w=(rnd()*2-1);const px=u*W,pz=w*D;const dome=Math.max(0,1-(u*u+w*w));const py=(rnd()*0.9)*H*dome+(rnd()-0.5)*0.4*s;
  const h=Math.min(1,Math.max(0,(py+0.4*s)/(H+0.4*s)));
  const col=new T.Color().lerpColors(new T.Color(SUNSET?'#8a7fb4':'#a3b5cf'),new T.Color(SUNSET?'#ffd2b8':'#ffffff'),Math.pow(h,0.6));
  const sp=new T.Sprite(new T.SpriteMaterial({map:puffTex[i%puffTex.length],color:col,transparent:true,opacity:0.7+0.3*h,depthWrite:false,rotation:rnd()*6.28,fog:true}));
  const sz=(3.2+rnd()*3.2)*s*(0.7+0.5*dome);sp.scale.set(sz,sz*0.85,1);sp.position.set(px,py,pz);g.add(sp);}
 return g;}
function cloud(x,y,z,s){const g=new T.Group();g.position.set(x,y,z);g.scale.setScalar(s);const m=new T.MeshStandardMaterial({color:'#ffffff',roughness:1,emissive:'#ffffff',emissiveIntensity:.25});
 [[0,0,0,3],[2.8,-.3,.3,2.4],[-2.8,-.4,-.2,2.3],[1.2,1.4,0,2.1],[-1.3,1.1,.4,1.9]].forEach(([a,b,c,rr])=>{const sp=new T.Mesh(new T.SphereGeometry(rr,16,12),m);sp.position.set(a,b,c);g.add(sp);});sc.add(g);}
[[-70,-12,40,3],[80,-18,70,3.5],[-30,-26,110,4],[60,30,-70,3],[-90,25,-30,2.5],[110,8,-10,2.8],[0,-35,-60,4],[-120,-5,90,3],[40,-30,130,3.4],[-50,40,-90,2.6]].forEach(a=>(q.get('cl')==='2'?cloud2:cloud)(...a));
if(q.get('cl')==='2'){ // sea of clouds far below + a few near clouds framing the island
 for(let i=0;i<34;i++){const a=rnd()*Math.PI*2,d=40+rnd()*220;cloud2(Math.cos(a)*d,-70-rnd()*15,20+Math.sin(a)*d,3.2+rnd()*2.2);}
 [[70,10,95,2.4],[-80,-4,85,2.2],[-60,22,-20,2.6]].forEach(a=>cloud2(...a));
if(WF_PTS_&&q.get('wfc')==='1'){const P=WF_PTS_;const b=P[Math.floor(P.length*0.6)];const ux=Math.cos(Math.PI*0.18),uz=Math.sin(Math.PI*0.18);for(let i=0;i<22;i++){const a=rnd()*Math.PI*2,d=4+rnd()*22;const f=i<8?10:0;cloud2(b.x+Math.cos(a)*d+ux*f,b.y-8+rnd()*14,b.z+Math.sin(a)*d+uz*f,3+rnd()*2.5);}}
 skyG(true);
}
// rainbow arch
const rb=new T.Group();['#ff6b6b','#ffb35a','#ffe066','#7fd77f','#6cb8ff','#a88bff'].forEach((c,i)=>{const t=new T.Mesh(new T.TorusGeometry(70-i*1.6,0.8,8,64,Math.PI),new T.MeshBasicMaterial({color:c,transparent:true,opacity:.55,fog:false}));rb.add(t);});rb.position.set(0,0,-60);if(!SUNSET)sc.add(rb);
if(SUNSET){const gc=document.createElement('canvas');gc.width=gc.height=256;const gg=gc.getContext('2d');const gr2=gg.createRadialGradient(128,128,0,128,128,128);gr2.addColorStop(0,'rgba(255,250,230,1)');gr2.addColorStop(.12,'rgba(255,236,190,1)');gr2.addColorStop(.3,'rgba(255,190,120,.55)');gr2.addColorStop(1,'rgba(255,150,100,0)');gg.fillStyle=gr2;gg.fillRect(0,0,256,256);const sd=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(gc),transparent:true,depthWrite:false,fog:false}));sd.scale.set(150,150,1);sd.position.set(-260,25,-210);sc.add(sd);}
if(q.get('winter')==='1'){
 {const xt=M2.xtree;const S=7.3;xt.scale.setScalar(S);xt.position.set(-XT[0],0.95*S,XT[1]);xt.rotation.y=0.4;xt.traverse(o=>{if(o.isMesh){o.castShadow=true;o.userData.noSnow=true;}});sc.add(xt);
  const lc=document.createElement('canvas');lc.width=lc.height=64;const lx=lc.getContext('2d');const lgr=lx.createRadialGradient(32,32,0,32,32,32);lgr.addColorStop(0,'rgba(255,255,255,1)');lgr.addColorStop(.25,'rgba(255,255,255,.8)');lgr.addColorStop(1,'rgba(255,255,255,0)');lx.fillStyle=lgr;lx.fillRect(0,0,64,64);const lt=new T.CanvasTexture(lc);
  const cols=q.get('gold')==='1'?['#ffd76a','#ffc94a','#ffe9a0','#fff1c4','#ffb833']:['#ffb020','#ff3030','#30a0ff','#ffd040','#ff40c0','#40e060'];const H=1.85*S,base=0.08*S,R0=0.56*S;XLIGHTS_=[];const GOLD=q.get('gold')==='1';let spk=lt;if(GOLD){const kc=document.createElement('canvas');kc.width=kc.height=64;const kx=kc.getContext('2d');kx.translate(32,32);for(const [w,l,al] of [[3,30,1],[2,20,.8]]){[0,Math.PI/2].forEach((rot,j)=>{kx.save();kx.rotate(rot+(al<1?Math.PI/4:0));const g=kx.createLinearGradient(-l,0,l,0);g.addColorStop(0,'rgba(255,255,255,0)');g.addColorStop(.5,`rgba(255,255,255,${al})`);g.addColorStop(1,'rgba(255,255,255,0)');kx.fillStyle=g;kx.fillRect(-l,-w/2,l*2,w);kx.restore();});}const rg=kx.createRadialGradient(0,0,0,0,0,10);rg.addColorStop(0,'rgba(255,255,255,1)');rg.addColorStop(1,'rgba(255,255,255,0)');kx.fillStyle=rg;kx.fillRect(-10,-10,20,20);spk=new T.CanvasTexture(kc);}
  for(let i=0;i<150;i++){const h=0.14+rnd()*0.74;const rr=R0*(1-h)*0.95+0.1;const a=rnd()*Math.PI*2;const P=new T.Vector3(-XT[0]+Math.cos(a)*rr,base+h*H,XT[1]+Math.sin(a)*rr);const c=cols[i%cols.length];const ph=rnd()*6.28,on=0.5+0.5*Math.sin(ph);const core=new T.Sprite(new T.SpriteMaterial({map:lt,color:GOLD?'#e89a10':c,transparent:true,depthWrite:false}));core.position.copy(P);core.scale.setScalar(0.6);const halo=new T.Sprite(new T.SpriteMaterial({map:GOLD?spk:lt,color:c,transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:0.35+0.65*on}));halo.position.copy(P);halo.scale.setScalar(0.9+0.8*on);sc.add(core);sc.add(halo);XLIGHTS_.push({core,halo,ph});}
  
  const pl=new T.PointLight('#ffcf80',60,22,1.6);pl.position.set(-XT[0],H*0.5,XT[1]+2);sc.add(pl);
  [[XT[0],XT[1],-0.6],[-10,65,2.6],[28,60,-1.2]].forEach(([x,z,ry],i)=>{const m=i?M2.snowman.clone():M2.snowman;const S2=i?1.8:2.4;m.scale.setScalar(S2);m.position.set(x,0.95*S2,z);m.rotation.y=ry;m.traverse(o=>{if(o.isMesh){o.castShadow=true;o.userData.noSnow=true;}});sc.add(m);});}
 if(SUNSET){hemi.color.set('#eef0ff');hemi.groundColor.set('#8a8fb8');hemi.intensity=1.3;sun.color.set('#ffd4bc');sun.intensity=2.2;}else{hemi.color.set('#f2f6ff');hemi.groundColor.set('#a7b4cc');sun.color.set('#fffaf2');rb.visible=false;SCN.fog.color.set('#e6eef8');}
 const pg0=new Set();if(M2&&M2.pathtile)M2.pathtile.traverse(o=>{if(o.isMesh)pg0.add(o.geometry);});
 sc.traverse(o=>{if(o.isMesh&&(pg0.has(o.geometry)||(o.material&&o.material.map&&o.material.map===tuftTex)))o.userData.noSnow=true;if(o.isMesh&&tuftTex&&o.material&&o.material.map===tuftTex)o.visible=false;});
 if(typeof disc!=='undefined')disc.userData.noSnow=true;
 const fg=new Set();if(M2&&M2.flowers)M2.flowers.traverse(o=>{if(o.isMesh)fg.add(o.geometry);});
 const done=new Map();
 sc.traverse(o=>{if(!o.isMesh)return;if(fg.has(o.geometry)){o.visible=false;return;}const m=o.material;if(!m||Array.isArray(m)||!m.isMeshStandardMaterial)return;
  if(o.userData.noSnow)return;
  let nm=done.get(m);if(!nm){nm=m.clone();nm.onBeforeCompile=sh=>{
   sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vWN;varying vec3 vWP;').replace('#include <fog_vertex>','#include <fog_vertex>\nvWN=normalize(mat3(modelMatrix)*objectNormal);vWP=(modelMatrix*vec4(transformed,1.0)).xyz;');
   sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vWN;varying vec3 vWP;float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}')
   .replace('#include <map_fragment>','#include <map_fragment>\n{float n=vn(vWP.xz*0.35)*0.6+vn(vWP.xz*1.7)*0.4;float up=normalize(vWN).y;float blue=clamp((diffuseColor.b-diffuseColor.r-0.04)*5.0,0.,1.);float s=smoothstep(0.25,0.6,up+(n-0.5)*0.5)*(1.0-blue);vec3 snow=vec3(0.93,0.96,1.0)*(0.9+0.1*n);diffuseColor.rgb=mix(diffuseColor.rgb,snow,s);diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(0.9,0.97,1.08)+vec3(0.05,0.08,0.1),blue*0.5);}');
   sh.fragmentShader=sh.fragmentShader.replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,0.85,0.5);');};
   nm.customProgramCacheKey=()=>'snow';done.set(m,nm);}
  o.material=nm;});
 // falling snow around the camera
 const fc=document.createElement('canvas');fc.width=fc.height=32;const fx=fc.getContext('2d');const fgr=fx.createRadialGradient(16,16,0,16,16,16);fgr.addColorStop(0,'rgba(255,255,255,1)');fgr.addColorStop(.5,'rgba(255,255,255,.6)');fgr.addColorStop(1,'rgba(255,255,255,0)');fx.fillStyle=fgr;fx.fillRect(0,0,32,32);
 const ctr=new T.Vector3(0,0,0);
 const NF=+(q.get('nf')||2500),pos=new Float32Array(NF*3);for(let i=0;i<NF;i++){pos[i*3]=(rnd()-.5)*SNB;pos[i*3+1]=(rnd()-.5)*SNH;pos[i*3+2]=(rnd()-.5)*SNB;}
 const pg=new T.BufferGeometry();pg.setAttribute('position',new T.BufferAttribute(pos,3));
 const pts=new T.Points(pg,new T.PointsMaterial({map:new T.CanvasTexture(fc),size:+(q.get('fs')||0.55),transparent:true,depthWrite:false,sizeAttenuation:true,opacity:0.95,fog:false}));pts.renderOrder=10;pts.frustumCulled=false;SCN.add(pts);SNOWP_=pts;SNOWY_=Array.from({length:NF},(_,i)=>pos[i*3+1]);
}

// ---------- 걸을 수 있는 곳 ----------
const blockers = []; // [x, z, r]
trees.forEach(([x, z]) => blockers.push([x, z, 1.6]));
[[-16, 26], [16, 26], [-16, 8], [16, 8]].forEach(([x, z]) => blockers.push([x, z, 1.4]));
blockers.push([0, 52, 4.9]); // 분수대
if (q.get('winter') === '1') { blockers.push([-XT[0], XT[1], 3.6]); blockers.push([XT[0], XT[1], 1.6], [-10, 65, 1.3], [28, 60, 1.3]); }
const PSv = +q.get('ps'); const pdist = IR * 0.99 - 0.875 * PSv;
const pondC = [IC.x + Math.cos(wfA) * pdist, IC.z + Math.sin(wfA) * pdist, PSv * 0.98 + 0.8];
blockers.push(pondC);
const churchBox = new T.Box3();
sc.updateMatrixWorld(true);
sc.children.forEach((o) => { if (o.userData.isChurch) churchBox.expandByObject(o); });
function walk(x, z, px, pz) {
  // x,z: 섬 기준 좌표. 막히면 이전 위치(px,pz) 쪽으로 되돌린다
  const dx = x - IC.x, dz = z - IC.z, d = Math.hypot(dx, dz), RM = IR * 0.93 - 1.6;
  if (d > RM) { x = IC.x + dx / d * RM; z = IC.z + dz / d * RM; }
  for (const [bx, bz, br] of blockers) {
    const ex = x - bx, ez = z - bz, ed = Math.hypot(ex, ez);
    if (ed < br) { if (ed < 1e-4) { x = px; z = pz; } else { x = bx + ex / ed * br; z = bz + ez / ed * br; } }
  }
  const cb = churchBox;
  if (x > cb.min.x - 0.6 && x < cb.max.x + 0.6 && z > cb.min.z - 0.6 && z < cb.max.z + 0.6) {
    const opts = [[cb.min.x - 0.6 - x, 0], [cb.max.x + 0.6 - x, 0], [0, cb.min.z - 0.6 - z], [0, cb.max.z + 0.6 - z]];
    opts.sort((a, b) => Math.abs(a[0] + a[1]) - Math.abs(b[0] + b[1]));
    x += opts[0][0]; z += opts[0][1];
  }
  return [x, z];
}
const doorZ = churchBox.max.z;
const atDoor = (x, z) => Math.abs(x) < 3.2 && z > doorZ - 1 && z < doorZ + 1.8; // 교회 앞 문 바로 앞만 (교회 뒤쪽은 아님)
sc.position.x = ISLAND_OX;
const tmpV = new T.Vector3();
function tick(sec, dt, camera) {
  XLIGHTS_.forEach((L) => { const on = Math.pow(0.5 + 0.5 * Math.sin(L.ph + sec * 4), 3); L.halo.material.opacity = 0.25 + 0.75 * on; L.halo.scale.setScalar(0.5 + 3.5 * on); L.core.material.opacity = 0.35 + 0.65 * on; });
  WF_TEX_.forEach((t, i) => { t.offset.y = (t.offset.y + dt * (i ? 0.35 : 0.55)) % 1; });
  if (SNOWP_ && camera) {
    const a = SNOWP_.geometry.attributes.position; const arr = a.array;
    camera.getWorldDirection(tmpV); const cx = camera.position.x + tmpV.x * 30, cy = camera.position.y + tmpV.y * 30, cz = camera.position.z + tmpV.z * 30;
    const hb = SNB / 2, hh = SNH / 2;
    for (let i = 0; i < a.count; i += 1) {
      let y = arr[i * 3 + 1] - dt * (2.2 + (i % 7) * 0.25);
      arr[i * 3] += Math.sin(sec * 0.7 + i) * dt * 0.4;
      arr[i * 3 + 1] = y;
      // 카메라 주변 상자 안에서 감아 돌린다
      for (const k of [0, 1, 2]) {
        const c = k === 0 ? cx : k === 1 ? cy : cz; const h = k === 1 ? hh : hb;
        let v = arr[i * 3 + k]; while (v < c - h) v += h * 2; while (v > c + h) v -= h * 2; arr[i * 3 + k] = v;
      }
    }
    a.needsUpdate = true;
  }
}
return { scene: SCN, root: sc, walk, atDoor, door: { x: 0, z: doorZ + 3 }, tick, winter: q.get('winter') === '1' };
}
