// Сцена: букет парит на подиуме под прожекторами, при скролле камера «идёт» к нему,
// затем он кружится по часовой с историями, в конце финальная надпись.
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches,$=id=>document.getElementById(id);
if(!document.createElement('canvas').getContext('webgl')){$('err').textContent='Браузер не тянет 3D. Открой ссылку в Chrome или Safari.';throw new Error('no webgl');}
const rd=new T.WebGLRenderer({antialias:true,alpha:true});
const small=Math.min(innerWidth,innerHeight)<700;rd.setPixelRatio(Math.min(devicePixelRatio,small?1.75:2));rd.outputEncoding=T.sRGBEncoding;
rd.toneMapping=T.ACESFilmicToneMapping;rd.toneMappingExposure=1.05;
rd.shadowMap.enabled=true;rd.shadowMap.type=T.PCFSoftShadowMap;
document.body.appendChild(rd.domElement);
const scene=new T.Scene(),cam=new T.PerspectiveCamera(34,1,.1,200);

// свет: приглушённый общий + три цветных прожектора, которые кружат вокруг букета
scene.add(new T.HemisphereLight(0xaab8d8,0x120c10,.4));
const key=new T.DirectionalLight(0xffdcb4,1.6);key.position.set(4,10,7);key.castShadow=true;
key.shadow.mapSize.set(small?1024:2048,small?1024:2048);key.shadow.bias=-.0006;key.shadow.normalBias=.03;
Object.assign(key.shadow.camera,{left:-7,right:7,top:7,bottom:-7,near:1,far:40});scene.add(key);
const rim=new T.DirectionalLight(0x74d8cf,.9);rim.position.set(-6,3,-5);scene.add(rim);
const AIM=V(0,-.4,0),SI=[1.9,1.3,1.2];
const spots=[0xfff0d8,0xff8fb0,0x7fb6ff].map(c=>{
  const s=new T.SpotLight(c,0,0,.32,.85,1);s.position.set(0,12,12);s.target.position.copy(AIM);scene.add(s,s.target);return s;
});
spots[0].castShadow=true;spots[0].shadow.mapSize.set(1024,1024);spots[0].shadow.bias=-.0006;spots[0].shadow.normalBias=.03;
// видимые лучи прожекторов
const DN=V(0,-1,0),_d=V(0,0,0);
const beams=spots.map(s=>{
  const L=20,mt=new T.ShaderMaterial({
    uniforms:{c:{value:s.color.clone()},o:{value:0}},transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,
    vertexShader:'varying vec3 vN;varying float vT;void main(){vN=normalize(normalMatrix*normal);vT=clamp(-position.y/20.,0.,1.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'uniform vec3 c;uniform float o;varying vec3 vN;varying float vT;void main(){float a=pow(abs(vN.z),2.5)*smoothstep(0.,.12,vT)*(1.-vT*.7)*o;gl_FragColor=vec4(c*a,a);}'
  }),bm=new T.Mesh(new T.ConeGeometry(3,L,40,1,true).translate(0,-L/2,0),mt);
  scene.add(bm);return bm;
});

// подиум, светящееся кольцо и тёмный пол
const stage=new T.Mesh(new T.CylinderGeometry(3.4,3.7,.35,72),new T.MeshStandardMaterial({color:0x10151c,roughness:.28,metalness:.55}));
stage.position.y=-4.6;stage.receiveShadow=stage.castShadow=true;scene.add(stage);
const glow=new T.Mesh(new T.TorusGeometry(3.3,.035,12,120),new T.MeshBasicMaterial({color:0xffd7a0}));
glow.rotation.x=Math.PI/2;glow.position.y=-4.42;scene.add(glow);
const floor=new T.Mesh(new T.CircleGeometry(40,64),new T.MeshStandardMaterial({color:0x07090d,roughness:.7}));
floor.rotation.x=-Math.PI/2;floor.position.y=-4.8;floor.receiveShadow=true;scene.add(floor);

const {bq,heads}=buildBouquet(scene,reduce);

// объёмный снег: три слоя мягких хлопьев (мелкие далеко, крупные у камеры)
const FT=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d'),g=x.createRadialGradient(32,32,0,32,32,32);
  g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.35,'rgba(255,255,255,.7)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,64,64);return new T.CanvasTexture(c);})();
const snow=[[1100,.16,.85,.45],[420,.34,.6,.7],[90,.7,.3,1]].map(([n,sz,op,v])=>{
  const pos=new Float32Array(n*3),ph=new Float32Array(n);
  for(let i=0;i<n;i++){pos[i*3]=R(-18,18);pos[i*3+1]=R(-8,12);pos[i*3+2]=R(-14,32);ph[i]=R(0,6.28);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));
  const pt=new T.Points(g,new T.PointsMaterial({size:sz,map:FT,color:0xe6eeff,transparent:true,opacity:op,depthWrite:false}));
  pt.frustumCulled=false;scene.add(pt);return{g,n,ph,v};
});
const bowL=new T.PointLight(0xffd9a0,0,7);bowL.position.set(0,-2.4,3.6);scene.add(bowL);

// подсказка «листай вниз»
const hint=document.createElement('div');hint.textContent='листай вниз ↓';
hint.style.cssText="position:fixed;left:0;right:0;bottom:calc(env(safe-area-inset-bottom,0px) + 34px);text-align:center;font:11px 'Press Start 2P',monospace;color:#dfe8f5;opacity:0;pointer-events:none;z-index:2";
document.body.appendChild(hint);

// лёгкие фейерверки (2D-слой поверх сцены), запускаются у самого конца страницы
const fx=document.createElement('canvas');fx.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:1';document.body.appendChild(fx);
const fc=fx.getContext('2d'),FP=[],FR=[],FCOL=['#ffd27a','#ff7a93','#7ae0c3','#8ab4ff','#d79bff','#fff1c9'];let dpr=1,nextF=0;
function fxSize(){dpr=Math.min(devicePixelRatio,2);fx.width=innerWidth*dpr;fx.height=innerHeight*dpr;}
function launch(){FR.push({x:R(.15,.85)*fx.width,y:fx.height,vy:-R(520,700)*dpr,ty:fx.height*R(.18,.45),c:FCOL[Math.floor(rnd()*FCOL.length)]});}
function burst(x,y,c){const n=Math.floor(R(46,70));for(let i=0;i<n;i++){const a=i/n*6.283+R(-.1,.1),s=R(50,150)*dpr;FP.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,l:1,d:R(.55,.9),c:rnd()<.25?'#ffffff':c});}}
function fxStep(dt,t){
  if(reduce)return;
  if(FIN>.55&&t>nextF&&document.body.classList.contains('on')){launch();nextF=t+R(.8,1.5);}
  if(!FP.length&&!FR.length){fc.clearRect(0,0,fx.width,fx.height);return;}
  fc.globalCompositeOperation='destination-out';fc.fillStyle='rgba(0,0,0,.2)';fc.fillRect(0,0,fx.width,fx.height);
  fc.globalCompositeOperation='lighter';
  for(let i=FR.length-1;i>=0;i--){const r=FR[i];r.y+=r.vy*dt;r.vy*=.992;fc.fillStyle=r.c;fc.fillRect(r.x,r.y,2*dpr,6*dpr);if(r.y<=r.ty){burst(r.x,r.y,r.c);FR.splice(i,1);}}
  for(let i=FP.length-1;i>=0;i--){const q=FP[i];q.vx*=.985;q.vy=q.vy*.985+90*dpr*dt;q.x+=q.vx*dt;q.y+=q.vy*dt;q.l-=dt/q.d*.55;
    if(q.l<=0){FP.splice(i,1);continue;}fc.globalAlpha=Math.min(1,q.l*1.4);fc.fillStyle=q.c;fc.fillRect(q.x,q.y,2.2*dpr,2.2*dpr);}
  fc.globalAlpha=1;
}

// конверт: появляется в финале, по тапу развязывается лента, открывается клапан, выезжает письмо
const env=$('env'),lt=$('letter');let opened=false;
function showLetter(){lt.classList.add('show');document.body.style.overflow='hidden';}
function hideLetter(){lt.classList.remove('show');document.body.style.overflow='';}
(function(){
  const L=CONFIG.letter;$('lh').textContent=L.title;$('ls').textContent=L.sign;
  L.text.forEach((t,i)=>{
    const p=document.createElement('p');p.textContent=t;p.style.setProperty('--k',i);$('lt').appendChild(p);
    if(i===L.photoAfter){const f=document.createElement('figure'),im=new Image();im.src=L.photo;im.alt='';f.appendChild(im);f.style.setProperty('--k',i+.5);$('lt').appendChild(f);}
  });
})();
function openEnv(){
  if(!env.classList.contains('show'))return;
  if(opened){showLetter();return;}
  opened=true;const eb=env.firstElementChild,add=(c,ms)=>setTimeout(()=>eb.classList.add(c),ms);
  add('untie',0);add('open',600);add('flapback',1000);add('out',1200);
  [300,600,950,1300].forEach(d=>setTimeout(()=>{const r=eb.getBoundingClientRect();
    burst((r.left+r.width/2+R(-60,60))*dpr,(r.top+r.height/2+R(-40,40))*dpr,FCOL[Math.floor(rnd()*FCOL.length)]);},d));
  setTimeout(showLetter,2400);
}
env.addEventListener('click',openEnv);
env.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openEnv();}});
$('lx').addEventListener('click',hideLetter);lt.addEventListener('click',e=>{if(e.target===lt)hideLetter();});addEventListener('keydown',e=>{if(e.key==='Escape')hideLetter();});

// для каждой истории выбираем крупный цветок и считаем угол, при котором он смотрит на камеру
const ST=CONFIG.stories,A=[],RX=[];
let rx=.12,ry=0,tx=.12,ty=0,zoom=2,ch=4.8,cy=-1,pa=0,T0=1e9,cur=-1,FIN=0;
(function(){
  const used=new Set();
  ST.forEach((_,k)=>{
    const want=-k*6.283/ST.length;let bi=-1,bd=9,df=0;
    heads.forEach((h,i)=>{
      if(used.has(i)||!'CRAH'.includes(h.t)||h.th<.4)return;
      const d=((h.ph-Math.PI/2-want+9.4248)%6.2832)-3.1416;if(Math.abs(d)<bd){bd=Math.abs(d);bi=i;df=d;}
    });
    used.add(bi);A.push(want+df);RX.push(cl(Math.PI/2-heads[bi].th-.25,0,.8)*.7);
  });
})();

// скролл: 0–25% камера идёт к букету, 25–88% истории и вращение, 88–100% финал
function scrollStep(t){
  const m=document.documentElement.scrollHeight-innerHeight,p=m>0?cl(scrollY/m,0,1):0,S=ST.length;
  pa=cl(p/.25,0,1);const ap=pa*pa*(3-2*pa),ps=cl((p-.25)/.63,0,1),u=ps*(S-1),i=Math.min(Math.floor(u),S-2),f=u-i;
  const e=cl((f-.25)/.5,0,1),s=e*e*(3-2*e),fin=cl((p-.88)/.12,0,1);
  ty=A[i]+(A[i+1]-A[i])*s+Math.sin(t*.4)*.5*(1-ap);tx=RX[i]+(RX[i+1]-RX[i])*s;
  const fs=fin*fin*(3-2*fin);FIN=fin;ty=ty*(1-fs)+Math.floor(A[S-1]/6.2832)*6.2832*fs;tx=tx*(1-fs);
  zoom=2-1.22*ap+.32*fs;ch=4.8-3*ap+.4*fs;cy=-1+.8*ap-1*fs;
  const ri=Math.round(u);if(ri!==cur){cur=ri;$('story').textContent=ST[ri];}
  $('story').style.opacity=(Math.abs(u-ri)<.25&&fin<.05&&pa>.98&&document.body.classList.contains('on'))?1:0;
  $('end').classList.toggle('show',fin>.3);$('env').classList.toggle('show',fin>.6&&document.body.classList.contains('on'));
}

// музыка: плавное включение, кнопка паузы, пауза при сворачивании вкладки
const bgm=$('bgm'),snd=$('snd');let want=false,vt=0;
if(!CONFIG.audio)snd.style.display='none';
function ramp(){clearInterval(vt);vt=setInterval(()=>{bgm.volume=Math.min(.7,bgm.volume+.03);if(bgm.volume>=.7)clearInterval(vt);},120);}
function musicOn(){want=true;snd.classList.remove('off');try{bgm.volume=0;}catch(e){}bgm.play().then(ramp).catch(()=>{want=false;snd.classList.add('off');});}
function musicOff(){want=false;clearInterval(vt);bgm.pause();snd.classList.add('off');}
snd.addEventListener('click',()=>want?musicOff():musicOn());
document.addEventListener('visibilitychange',()=>{if(!CONFIG.audio||!document.body.classList.contains('on'))return;if(document.hidden)bgm.pause();else if(want)bgm.play().catch(()=>{});});

// вход: логин + пароль, затем музыка, зажигаются прожекторы и раскрываются цветы
function enter(){
  if($('u').value.trim().toLowerCase()===CONFIG.login&&$('pw').value.trim()===CONFIG.password){
    $('gate').classList.add('off');document.body.classList.add('on');T0=clk.elapsedTime;scrollTo(0,0);
    if(CONFIG.audio){bgm.src=CONFIG.audio;musicOn();}
  }else{$('err').textContent='не то. подумай ещё';document.querySelectorAll('.login label').forEach(e=>{e.classList.remove('shake');void e.offsetWidth;e.classList.add('shake');});}
}
$('go').onclick=enter;['u','pw'].forEach(id=>$(id).addEventListener('keydown',e=>{if(e.key==='Enter')enter();}));

function size(){rd.setSize(innerWidth,innerHeight);fxSize();cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();}
addEventListener('resize',size);size();

const ease=x=>1+2.7*Math.pow(x-1,3)+1.7*Math.pow(x-1,2),clk=new T.Clock();
(function loop(){
  const dt=Math.min(clk.getDelta(),.05),t=clk.elapsedTime,since=t-T0,rise=reduce?1:cl(since/2.5,0,1);
  scrollStep(t);rx+=(tx-rx)*.08;ry+=(ty-ry)*.08;
  // камера
  const a=cam.aspect,dist=(a<.8?15/(a*1.1):15)*zoom;
  cam.position.set(Math.sin(pa*Math.PI)*2.2,ch,dist);cam.lookAt(0,cy,0);
  // букет парит, поднимается при входе
  bq.rotation.set(rx+Math.sin(t*.7)*.01,ry,Math.sin(t*.5)*.012);
  bq.position.y=Math.sin(t*1.1)*.15-1.3*(1-ease(rise));
  // прожекторы кружат с разных сторон, включаются по очереди
  spots.forEach((s,i)=>{
    const an=t*.35+i*2.09,r=11+i*1.5;
    s.position.set(Math.cos(an)*r,11+Math.sin(t*.5+i)*1.5,Math.sin(an)*r);
    s.intensity=SI[i]*cl((since-.4-.6*i)/1.2,0,1)*(.85+.15*Math.sin(t*1.3+i*2));
    const b=beams[i];b.position.copy(s.position);_d.copy(AIM).sub(s.position).normalize();b.quaternion.setFromUnitVectors(DN,_d);
    b.material.uniforms.o.value=.4*cl(since/2,0,1)*cl((cam.position.distanceTo(s.position)-9)/8,0,1)*(1-pa*.9);
  });
  hint.style.opacity=(document.body.classList.contains('on')&&since>3.5&&pa<.05)?.45+.45*Math.sin(t*3):0;
  if(!reduce)heads.forEach(h=>h.g.scale.setScalar(h.s*Math.max(.001,ease(cl((t-T0-.5-h.d)/1.5,0,1)))));
  if(!reduce)snow.forEach(L=>{const p=L.g.attributes.position;for(let i=0;i<L.n;i++){let y=p.getY(i)-dt*L.v;if(y<-8)y=12;p.setY(i,y);p.setX(i,p.getX(i)+Math.sin(t*.6+L.ph[i])*dt*.35);}p.needsUpdate=true;});
  bowL.intensity=2*FIN*FIN*(3-2*FIN);fxStep(dt,t);
  rd.render(scene,cam);requestAnimationFrame(loop);
})();
