/* ============================================================
   אופתלמו־וט — מנוע האפליקציה
   ============================================================ */

/* ---------- Router ---------- */
let curView='home';
function go(v){
  curView=v;
  document.querySelectorAll('.view').forEach(el=>el.classList.remove('active'));
  document.getElementById('view-'+v).classList.add('active');
  document.querySelectorAll('.menu button').forEach(b=>b.classList.toggle('active',b.dataset.v===v));
  document.getElementById('menu').classList.remove('open');
  window.scrollTo({top:0,behavior:'smooth'});
  if(v==='learn'&&!learnInit) initLearn();
  if(v==='eye3d') init3D();
  if(v==='exam'&&!examInit) initExam();
  if(v==='cases'&&!casesInit) initCases();
  if(v==='reflex'&&!reflexInit) initReflex();
  if(v==='quiz'&&!quizInit) initQuiz();
}

/* ============================================================
   LEARN
   ============================================================ */
let learnInit=false, flatLessons=[], curLesson=0;
function initLearn(){
  learnInit=true;
  const toc=document.getElementById('toc'); let html='<h4>תוכן העניינים</h4>'; let idx=0;
  COURSE.forEach(g=>{
    html+=`<div class="grp"><h4>${g.grp}</h4>`;
    g.items.forEach(it=>{ flatLessons.push(it); html+=`<a id="toc-${idx}" onclick="openLesson(${idx})">${it.title}</a>`; idx++; });
    html+='</div>';
  });
  toc.innerHTML=html;
  openLesson(0);
}
function openLesson(i){
  curLesson=i; const it=flatLessons[i];
  document.querySelectorAll('#toc a').forEach(a=>a.classList.remove('active'));
  document.getElementById('toc-'+i).classList.add('active');
  const el=document.getElementById('lesson');
  el.innerHTML=`<span class="tag">${it.tag}</span><h2>${it.title}</h2>${it.html}
    <div class="lesson-nav">
      <button onclick="openLesson(${i-1})" ${i===0?'disabled':''}>→ הקודם</button>
      <button onclick="openLesson(${i+1})" ${i===flatLessons.length-1?'disabled':''}>הבא ←</button>
    </div>`;
  el.scrollIntoView({behavior:'smooth',block:'start'});
}

/* ============================================================
   3D EYE  (Three.js r128, custom controls)
   ============================================================ */
let threeReady=false, scene,camera,renderer,eyeGroup, parts={}, autoRotate=true, cutMode=false, clipPlane;
let dragging=false, lastX=0,lastY=0, rotY=0.4,rotX=0.1, camZ=4.4, raycaster,mouse;
function init3D(){
  if(threeReady){ resize3D(); return; }
  threeReady=true;
  const canvas=document.getElementById('eyeCanvas');
  const wrap=document.getElementById('eyeCanvasWrap');
  renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  renderer.localClippingEnabled=true;
  scene=new THREE.Scene();
  camera=new THREE.PerspectiveCamera(45,wrap.clientWidth/wrap.clientHeight,0.1,100);
  clipPlane=new THREE.Plane(new THREE.Vector3(0,0,-1),0);

  // lights
  scene.add(new THREE.AmbientLight(0xffffff,0.55));
  const d1=new THREE.DirectionalLight(0xffffff,1.1); d1.position.set(4,5,6); scene.add(d1);
  const d2=new THREE.DirectionalLight(0x88ccff,0.5); d2.position.set(-5,-2,-4); scene.add(d2);
  const p1=new THREE.PointLight(0x2dd4bf,0.6,20); p1.position.set(-3,2,3); scene.add(p1);

  eyeGroup=new THREE.Group(); scene.add(eyeGroup);
  buildEye();

  raycaster=new THREE.Raycaster(); mouse=new THREE.Vector2();
  // interaction
  canvas.addEventListener('pointerdown',e=>{dragging=true;lastX=e.clientX;lastY=e.clientY;});
  window.addEventListener('pointerup',()=>dragging=false);
  window.addEventListener('pointermove',e=>{
    if(!dragging)return; autoRotate=false; document.getElementById('btnRotate').classList.remove('on');
    rotY+=(e.clientX-lastX)*0.01; rotX+=(e.clientY-lastY)*0.01;
    rotX=Math.max(-1.2,Math.min(1.2,rotX)); lastX=e.clientX;lastY=e.clientY;
  });
  canvas.addEventListener('wheel',e=>{e.preventDefault();camZ=Math.max(2.6,Math.min(8,camZ+e.deltaY*0.002));},{passive:false});
  canvas.addEventListener('click',onEyeClick);
  window.addEventListener('resize',resize3D);
  resize3D(); animate3D();
}
function mat(color,opts={}){return new THREE.MeshPhysicalMaterial(Object.assign({color,clippingPlanes:[],side:THREE.DoubleSide},opts));}
function buildEye(){
  // sclera — sphere with a circular opening at the FRONT (+z) so inner structures show
  const sclera=new THREE.Mesh(new THREE.SphereGeometry(1,64,48,0,Math.PI*2,0.66,Math.PI-0.66),
    mat(0xf3f0ea,{roughness:.5,clearcoat:.25}));
  sclera.rotation.x=Math.PI/2;  // open cap faces +z (toward viewer)
  sclera.userData.part='sclera'; parts.sclera=sclera; eyeGroup.add(sclera);
  // retina (inner lining, BackSide) — reddish
  const retina=new THREE.Mesh(new THREE.SphereGeometry(0.97,48,40,0,Math.PI*2,0.66,Math.PI-0.66),
    mat(0xff7a5a,{roughness:.8,side:THREE.BackSide,emissive:0x441510,emissiveIntensity:.35}));
  retina.rotation.x=Math.PI/2; retina.userData.part='retina'; parts.retina=retina; eyeGroup.add(retina);
  // tapetum patch (upper back, reflective green-teal)
  const tap=new THREE.Mesh(new THREE.SphereGeometry(0.95,40,32,0,Math.PI*2,2.0,0.7),
    mat(0x7fe6c0,{roughness:.25,metalness:.5,side:THREE.BackSide,emissive:0x1a6b55,emissiveIntensity:.45}));
  tap.rotation.x=Math.PI/2; eyeGroup.add(tap);
  // retinal vessels radiating from the back disc
  const vmat=new THREE.LineBasicMaterial({color:0xc0392b,transparent:true,opacity:.8});
  for(let k=0;k<8;k++){ const g=new THREE.BufferGeometry(); const pts=[]; const a=k/8*Math.PI*2;
    for(let t=0;t<=1;t+=0.1){ pts.push(new THREE.Vector3(Math.sin(a)*0.9*t, Math.cos(a)*0.9*t, -0.45-t*0.35)); }
    g.setFromPoints(pts); eyeGroup.add(new THREE.Line(g,vmat)); }
  // lens — behind the pupil
  const lens=new THREE.Mesh(new THREE.SphereGeometry(0.34,40,40),
    mat(0xd8f0ff,{transparent:true,opacity:.45,transmission:.7,roughness:.05,clearcoat:1}));
  lens.position.z=0.45; lens.scale.set(1,1,0.55);
  lens.userData.part='lens'; parts.lens=lens; eyeGroup.add(lens);
  // iris ring (sits in the front opening, ~radius 0.58)
  const iris=new THREE.Mesh(new THREE.RingGeometry(0.17,0.56,48),
    mat(0x8a5a2b,{roughness:.65,side:THREE.DoubleSide}));
  iris.position.z=0.72; iris.userData.part='iris'; parts.iris=iris; eyeGroup.add(iris);
  // pupil
  const pupil=new THREE.Mesh(new THREE.CircleGeometry(0.17,40),mat(0x050505,{roughness:.3}));
  pupil.position.z=0.722; pupil.userData.part='iris'; eyeGroup.add(pupil);
  // cornea — transparent dome over the front
  const cornea=new THREE.Mesh(new THREE.SphereGeometry(0.62,48,40,0,Math.PI*2,0,0.95),
    mat(0x9be8ff,{transparent:true,opacity:.28,transmission:.65,roughness:.04,clearcoat:1}));
  cornea.rotation.x=Math.PI/2; cornea.position.z=0.5; cornea.scale.set(1,0.62,1);
  cornea.userData.part='cornea'; parts.cornea=cornea; eyeGroup.add(cornea);
  // optic nerve at the back
  const opt=new THREE.Mesh(new THREE.CylinderGeometry(0.16,0.22,0.6,24),mat(0xf5d04b,{roughness:.6}));
  opt.position.z=-1.05; opt.rotation.x=Math.PI/2; opt.userData.part='optic'; parts.optic=opt; eyeGroup.add(opt);
}
function applyClip(){
  const arr=cutMode?[clipPlane]:[];
  eyeGroup.traverse(o=>{ if(o.material&&o.material.clippingPlanes!==undefined) o.material.clippingPlanes=arr; });
  parts.sclera.material.opacity=cutMode?1:1; parts.sclera.material.transparent=false;
}
function toggleRotate(){autoRotate=!autoRotate;document.getElementById('btnRotate').classList.toggle('on',autoRotate);}
function toggleCut(){cutMode=!cutMode;document.getElementById('btnCut').classList.toggle('on',cutMode);applyClip();}
function focusPart(key){
  const p=EYE_PARTS[key]; if(!p)return;
  autoRotate=false; document.getElementById('btnRotate').classList.remove('on');
  if(key==='optic'){ rotY=Math.PI; rotX=0.1; }                 // back view for optic nerve
  else if(key==='retina'){ rotY=0.05; rotX=0; camZ=3.4; }      // look into the front opening
  else { rotY=-0.25; rotX=0; camZ=4.0; }                       // front structures
  // highlight with a brief scale "pop" (keeps natural colors)
  const tgt=parts[key];
  if(tgt){ tgt.scale.multiplyScalar(1.12); setTimeout(()=>tgt.scale.multiplyScalar(1/1.12),420); }
  document.getElementById('eyeInfo').innerHTML=`<h4>${p.name}</h4><p>${p.info}</p><p style="color:var(--accent);margin-top:6px;font-size:.85rem"><b>🔬 איך בודקים:</b> ${p.test}</p>`;
}
function onEyeClick(e){
  const r=renderer.domElement.getBoundingClientRect();
  mouse.x=((e.clientX-r.left)/r.width)*2-1; mouse.y=-((e.clientY-r.top)/r.height)*2+1;
  raycaster.setFromCamera(mouse,camera);
  const hits=raycaster.intersectObjects(eyeGroup.children,true);
  for(const h of hits){ const pk=h.object.userData.part; if(pk&&EYE_PARTS[pk]){focusPart(pk);return;} }
}
function resize3D(){ if(!renderer)return; const w=document.getElementById('eyeCanvasWrap');
  renderer.setSize(w.clientWidth,w.clientHeight,false); camera.aspect=w.clientWidth/w.clientHeight; camera.updateProjectionMatrix(); }
function animate3D(){ requestAnimationFrame(animate3D);
  if(curView!=='eye3d')return;
  if(autoRotate) rotY+=0.005;
  eyeGroup.rotation.y=rotY; eyeGroup.rotation.x=rotX;
  camera.position.set(0,0,camZ); camera.lookAt(0,0,0);
  renderer.render(scene,camera);
}

/* ============================================================
   EXAM ROOM
   ============================================================ */
let examInit=false, examP, doneTests={}, dilated=false;
function initExam(){
  examInit=true;
  const sel=document.getElementById('examPatient');
  sel.innerHTML=EXAM_PATIENTS.map((p,i)=>`<option value="${i}">${p.name}</option>`).join('');
  const inst=document.getElementById('instruments');
  inst.innerHTML=EXAM_TESTS.map(t=>`<div class="instrument" id="inst-${t.id}" onclick="runTest('${t.id}')">
     <div class="ic">${t.ic}</div><div><b>${t.name}</b><span>${t.sub}</span></div></div>`).join('');
  loadExamPatient();
}
function loadExamPatient(){
  examP=EXAM_PATIENTS[+document.getElementById('examPatient').value];
  doneTests={}; dilated=false;
  document.getElementById('examPatientDesc').textContent='— '+examP.desc;
  document.querySelectorAll('.instrument').forEach(i=>i.classList.remove('active'));
  document.getElementById('examReadout').innerHTML='<span style="color:var(--ink3)">תוצאות הבדיקה יופיעו כאן.</span>';
  document.getElementById('examToolbar').innerHTML='<span style="color:var(--ink3);font-size:.88rem">בחרו מכשיר מימין כדי להתחיל בדיקה.</span>';
  document.getElementById('exIris').style.background=`radial-gradient(circle,${examP.iris} 0%,#241608 80%)`;
  setPupil(examP.pupil); document.getElementById('exOverlay').style.background='none';
}
function setPupil(px){const el=document.getElementById('exPupil');el.style.width=px+'px';el.style.height=px+'px';}
function runTest(id){
  const t=EXAM_TESTS.find(x=>x.id===id);
  document.querySelectorAll('.instrument').forEach(i=>i.classList.remove('active'));
  document.getElementById('inst-'+id).classList.add('active');
  // order warning
  if(t.order){ const earlier=EXAM_TESTS.filter(x=>x.order&&x.order<t.order&&!doneTests[x.id]);
    if(earlier.length){ toolbarMsg(`⚠️ שימו לב לסדר! מומלץ לבצע קודם: ${earlier.map(e=>e.name).join(', ')} — אך נמשיך.`,'var(--amber)'); } }
  if(t.needsDilate&&!dilated){
    toolbarMsg('💧 לפני אופתלמוסקופיה — הרחבת אישון (טרופיקמיד). לחצו "הרחב אישון".','var(--teal)',
      `<button class="btn primary" style="padding:7px 16px" onclick="dilate('${id}')">💧 הרחב אישון</button>`);
    if(examP.findings.iop>25){ toolbarMsg('⛔ הלחץ מוגבר (>25)! אסור להרחיב אישון בגלאוקומה.','var(--red)'); return; }
    return;
  }
  doneTests[id]=true;
  // animation
  if(t.animate==='plr') animatePLR();
  if(t.animate==='fluor') showFluor();
  // readout
  const out=typeof t.read==='function'?t.read(examP):'';
  document.getElementById('examReadout').innerHTML=`<div style="font-weight:700;color:var(--ink);margin-bottom:4px">${t.ic} ${t.name}</div>${out}`;
  if(!t.needsDilate&&!t.order&&!t.animate) toolbarMsg('בדיקה הושלמה.','var(--ink3)');
}
function toolbarMsg(msg,color,extra=''){document.getElementById('examToolbar').innerHTML=`<span style="color:${color};font-size:.9rem">${msg}</span>${extra}`;}
function dilate(id){ if(examP.findings.iop>25){return;} dilated=true; setPupil(Math.min(110,examP.pupil+45));
  toolbarMsg('💧 האישון מורחב. כעת ניתן לבדוק קרקעית.','var(--teal)'); setTimeout(()=>runTest(id),600); }
function animatePLR(){
  const base=examP.pupil; const resp=examP.findings.plr;
  toolbarMsg('🔦 מאיר אור לעין...','var(--gold)');
  if(resp==='normal'){ setPupil(base*0.45); setTimeout(()=>setPupil(base),1400); }
  else if(resp==='sluggish'||resp==='blue-only'){ setPupil(base*0.8); setTimeout(()=>setPupil(base),1400); }
  // absent: no change
}
function showFluor(){
  const f=examP.findings.fluor; const ov=document.getElementById('exOverlay');
  if(f==='clean'){ ov.style.background='radial-gradient(circle at 50% 50%,rgba(80,180,255,.15),transparent 70%)'; }
  else if(f==='ulcer'){ ov.style.background='radial-gradient(circle at 52% 46%,#39ff6a 0%,#2bd456 8%,transparent 16%),radial-gradient(circle,rgba(60,120,255,.25),transparent 75%)'; }
  else if(f==='dendritic'){ ov.style.background='radial-gradient(circle at 48% 50%,#39ff6a 0%,transparent 6%),radial-gradient(circle at 55% 45%,#39ff6a 0%,transparent 4%),radial-gradient(circle at 52% 55%,#39ff6a 0%,transparent 4%),radial-gradient(circle,rgba(60,120,255,.25),transparent 75%)'; }
  setTimeout(()=>{ov.style.background='none';},2600);
}

/* ============================================================
   CASES
   ============================================================ */
let casesInit=false;
function initCases(){
  casesInit=true;
  document.getElementById('caseList').innerHTML=CASES.map(c=>`
   <div class="case-card" onclick="startCase('${c.id}')">
     <div class="ph"><img src="${c.img}" onerror="this.parentNode.innerHTML='<div class=imgfallback>🐾</div>'"></div>
     <div class="bd"><h3>${c.title}</h3><p>${c.animal}</p>
       <div class="meta"><span class="pill b">מקרה אינטראקטיבי</span><span class="pill a">${c.steps.length} שלבים</span></div></div>
   </div>`).join('');
}
let curCase,caseStep,caseScore;
function startCase(id){
  curCase=CASES.find(c=>c.id===id); caseStep=0; caseScore=0;
  document.getElementById('caseList').style.display='none';
  const r=document.getElementById('caseRunner'); r.style.display='block';
  r.innerHTML=`<div class="case-runner">
    <button class="btn ghost" style="padding:7px 14px;margin-bottom:14px" onclick="closeCase()">← חזרה למטופלים</button>
    <h2 style="color:#fff">${curCase.title} <span style="color:var(--ink3);font-size:1rem">· ${curCase.animal}</span></h2>
    <div class="figure" style="margin:14px 0;max-height:200px"><img src="${curCase.img}" style="max-height:200px;object-fit:cover" onerror="this.style.display='none'"></div>
    <p style="color:var(--ink2);background:var(--panel2);padding:14px;border-radius:12px;border-inline-start:3px solid var(--teal)"><b>תלונה עיקרית:</b> ${curCase.present}</p>
    <div class="progress-dots" style="margin-top:18px">${curCase.steps.map((s,i)=>`<span id="cd-${i}"></span>`).join('')}</div>
    <div id="caseBody"></div></div>`;
  renderCaseStep();
}
function renderCaseStep(){
  const s=curCase.steps[caseStep];
  curCase.steps.forEach((_,i)=>{const d=document.getElementById('cd-'+i);d.className=i<caseStep?'done':i===caseStep?'cur':'';});
  document.getElementById('caseBody').innerHTML=`<div class="cr-step"><h3 style="color:var(--gold);margin:18px 0 12px">שלב ${caseStep+1}: ${s.q}</h3>
    ${s.a.map((o,i)=>`<button class="choice" id="ch-${i}" onclick="answerCase(${i})">${o.t}</button>`).join('')}
    <div id="caseFb"></div></div>`;
}
function answerCase(i){
  const s=curCase.steps[caseStep]; const o=s.a[i];
  document.querySelectorAll('#caseBody .choice').forEach((b,j)=>{b.onclick=null;
    if(s.a[j].ok)b.classList.add('correct'); else if(j===i)b.classList.add('wrong'); else b.classList.add('dim');});
  if(o.ok)caseScore++;
  document.getElementById('caseFb').innerHTML=`<div class="fb ${o.ok?'ok':'no'}">${o.ok?'✅ ':'❌ '}${o.fb}</div>
    <button class="btn primary" onclick="nextCaseStep()">${caseStep<curCase.steps.length-1?'לשלב הבא ←':'לסיכום ←'}</button>`;
}
function nextCaseStep(){ caseStep++; if(caseStep<curCase.steps.length)renderCaseStep(); else caseSummary(); }
function caseSummary(){
  curCase.steps.forEach((_,i)=>document.getElementById('cd-'+i).className='done');
  const pct=Math.round(caseScore/curCase.steps.length*100);
  document.getElementById('caseBody').innerHTML=`<div class="cr-step" style="text-align:center;padding:20px 0">
    <h3 style="color:var(--accent);font-size:1.4rem">🎯 האבחנה: ${curCase.dx}</h3>
    <p style="color:var(--ink2);margin:14px 0">צברת <b style="color:var(--gold)">${caseScore}/${curCase.steps.length}</b> תשובות נכונות (${pct}%)</p>
    <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:18px">
      <button class="btn primary" onclick="startCase('${curCase.id}')">🔁 שוב</button>
      <button class="btn ghost" onclick="closeCase()">← מטופלים נוספים</button></div></div>`;
}
function closeCase(){ document.getElementById('caseRunner').style.display='none'; document.getElementById('caseList').style.display='grid'; }

/* ============================================================
   REFLEX TRAINER
   ============================================================ */
let reflexInit=false, roomDark=false, curScenario='normal';
function initReflex(){
  reflexInit=true;
  const sel=document.getElementById('reflexScenario');
  sel.innerHTML=Object.entries(REFLEX_SCENARIOS).map(([k,v])=>`<option value="${k}">${v.name}</option>`).join('');
  document.getElementById('blindTable').innerHTML=BLIND_CATEGORIES.map(c=>
    `<tr><td>${c.exam}</td><td>${c.plr}</td><td><b>${c.loc}</b></td><td style="color:var(--ink2)">${c.ex}</td></tr>`).join('');
  setReflexScenario();
}
function setReflexScenario(){ curScenario=document.getElementById('reflexScenario').value;
  resetPupils(); document.getElementById('reflexResult').innerHTML=`<b style="color:var(--accent)">תרחיש:</b> ${REFLEX_SCENARIOS[curScenario].note}`; }
function resetPupils(){ setRPupil('R',34); setRPupil('L',34); }
function setRPupil(side,px){const e=document.getElementById('pup'+side);e.style.width=px+'px';e.style.height=px+'px';}
function toggleRoomLight(){ roomDark=!roomDark;
  document.getElementById('reflexEyes').classList.toggle('dark',roomDark);
  document.getElementById('lightLbl').textContent=roomDark?'הדלק חדר':'החשך חדר';
  // in dark, pupils dilate
  const px=roomDark?52:34; setRPupil('R',px); setRPupil('L',px);
}
function flashBeam(side){const b=document.getElementById('beam'+side);b.style.opacity='1';setTimeout(()=>b.style.opacity='0',900);}
function constrict(side,resp,base){
  const map={true:base*0.4, 'sluggish':base*0.75, 'blue':base*0.78, false:base};
  const target=map[resp]!==undefined?map[resp]:base;
  setRPupil(side,target); setTimeout(()=>setRPupil(side,base),1600);
}
function doReflex(action){
  const sc=REFLEX_SCENARIOS[curScenario]; const base=roomDark?52:34;
  let msg='';
  if(action==='menaceR'){
    const lid=document.getElementById('lidR');
    if(sc.R.menace){ lid.style.height='70%'; setTimeout(()=>lid.style.height='0',300); msg='✋ <b>מנאס OD:</b> מצמוץ — ראייה תפקודית בעין ימין.'; }
    else msg='✋ <b>מנאס OD:</b> אין מצמוץ — היעדר ראייה (או נגע CN VII / טרם נלמד מתחת ל־12 שב\').';
  }
  else if(action==='lightR'||action==='lightL'){
    const stim=action==='lightR'?'R':'L'; flashBeam(stim);
    const direct=sc[stim].plrDirect; const consen=sc[stim].plrConsensual;
    constrict(stim,direct,base);            // ipsilateral (direct)
    constrict(stim==='R'?'L':'R',consen,base); // contralateral (consensual)
    const dz=sc[stim].dazzle;
    const dword=direct===true?'מתכווץ':direct==='sluggish'?'מתכווץ באיטיות':direct==='blue'?'מתכווץ לאור כחול בלבד':'לא מגיב';
    const cword=consen===true?'מתכווץ':consen==='sluggish'?'איטי':consen===false?'לא מגיב':'חלקי';
    msg=`🔦 <b>אור ל־${stim==='R'?'OD':'OS'}:</b> אישון מואר (ישיר) ${dword}; אישון נגדי (עקיף) ${cword}. dazzle: ${dz===true?'תקין':dz==='blue'?'רק לאור כחול':'נעדר'}.`;
  }
  document.getElementById('reflexResult').innerHTML=msg+`<div style="margin-top:8px;color:var(--ink3);font-size:.85rem">${sc.note}</div>`;
}

/* ============================================================
   QUIZ
   ============================================================ */
let quizInit=false, qIdx=0, qScore=0, qAnswered=false;
function initQuiz(){ quizInit=true; qIdx=0; qScore=0; renderQuiz(); }
function renderQuiz(){
  qAnswered=false; const q=QUIZ[qIdx];
  document.getElementById('quizCard').innerHTML=`
    <div class="quiz-bar"><i style="width:${(qIdx)/QUIZ.length*100}%"></i></div>
    <div style="color:var(--ink3);font-size:.85rem;margin-bottom:8px">שאלה ${qIdx+1} מתוך ${QUIZ.length}</div>
    <div class="quiz-q">${q.q}</div>
    ${q.a.map((o,i)=>`<button class="choice" id="q-${i}" onclick="answerQuiz(${i})">${o}</button>`).join('')}
    <div id="quizFb"></div>`;
}
function answerQuiz(i){
  if(qAnswered)return; qAnswered=true; const q=QUIZ[qIdx];
  document.querySelectorAll('#quizCard .choice').forEach((b,j)=>{b.onclick=null;
    if(j===q.c)b.classList.add('correct'); else if(j===i)b.classList.add('wrong'); else b.classList.add('dim');});
  if(i===q.c)qScore++;
  document.getElementById('quizFb').innerHTML=`<div class="fb ${i===q.c?'ok':'no'}">${i===q.c?'✅ נכון! ':'❌ '}${q.ex}</div>
    <button class="btn primary" onclick="nextQuiz()">${qIdx<QUIZ.length-1?'הבא ←':'לתוצאה ←'}</button>`;
}
function nextQuiz(){ qIdx++; if(qIdx<QUIZ.length)renderQuiz(); else quizResult(); }
function quizResult(){
  const pct=Math.round(qScore/QUIZ.length*100);
  const r=2*Math.PI*64; const off=r*(1-pct/100);
  const msg=pct>=85?'מצוין! מוכן/ה למרפאה 🩺':pct>=60?'יפה — חזרה על הפרקים החלשים תשלים':'כדאי לחזור על תוכנית הלימוד 📚';
  document.getElementById('quizCard').innerHTML=`<div style="text-align:center">
    <h2 style="color:#fff">סיימת את המבחן!</h2>
    <div class="score-ring"><svg width="160" height="160"><circle cx="80" cy="80" r="64" stroke="#243345" stroke-width="12" fill="none"/>
      <circle cx="80" cy="80" r="64" stroke="url(#g)" stroke-width="12" fill="none" stroke-linecap="round" stroke-dasharray="${r}" stroke-dashoffset="${off}"/>
      <defs><linearGradient id="g"><stop offset="0" stop-color="#2dd4bf"/><stop offset="1" stop-color="#f5c451"/></linearGradient></defs></svg>
      <div class="num">${pct}%</div></div>
    <p style="color:var(--ink2);margin:10px 0"><b style="color:var(--gold)">${qScore}/${QUIZ.length}</b> תשובות נכונות</p>
    <p style="color:var(--accent);font-weight:700;margin-bottom:18px">${msg}</p>
    <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
      <button class="btn primary" onclick="initQuiz()">🔁 מבחן חוזר</button>
      <button class="btn ghost" onclick="go('learn')">📚 לתוכנית הלימוד</button></div></div>`;
}

/* ---------- boot ---------- */
document.addEventListener('DOMContentLoaded',()=>{ /* home is default */ });
