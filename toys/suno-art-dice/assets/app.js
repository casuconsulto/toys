let DATA={}, slots=[], custom=JSON.parse(localStorage.getItem('dice-templates')||'[]');
let history=JSON.parse(localStorage.getItem('dice-history')||'[]');
const $=id=>document.getElementById(id);
const TEMPLATES={
 "mash two genres":["genre","genre"],
 "genre mashup (2 lanes)":["genre","genre","aesthetic","instrument","vocal","production","mood","rhythm"],
 "genre mashup (3 lanes)":["genre","genre","genre","aesthetic","instrument","instrument","vocal","production","mood"],
 "five-layer formula":["genre","era","instrument","instrument","vocal","production","mood","rhythm"],
 "circus / vaudeville":["genre","aesthetic","instrument","vocal","production","mood","wildcard"],
 "world collision":["genre","genre","instrument","instrument","vocal","rhythm","era"],
 "avant-garde / abstract":["genre","aesthetic","wildcard","instrument","production","mood","structure"],
 "minimal (clean suno)":["genre","instrument","vocal","mood","rhythm"],
 "maximal unhinged":["genre","genre","genre","aesthetic","instrument","instrument","vocal","vocal","production","mood","rhythm","era","wildcard","wildcard"],
 "instrumental":["genre","genre","instrument","instrument","production","mood","rhythm","structure"],
 "vocal showcase":["genre","vocal","vocal","instrument","production","mood","era"],
 "usesuno 8 dimensions":["genre","instrument","mood","vocal","production","rhythm","arc","harmony"],
 "clean + exclude":["genre","instrument","vocal","mood","production","exclude"]};
const TONIGHT=["circus deathcore","circus phonk","circus trap","clowncore","calliope grindcore","barbershop deathcore","burlesque phonk","penny dreadful folk metal","clockwork idm","gaslight jazz rap","mariachi doom metal","zydeco gabber","flamenco deathcore","bossa nova deathcore","circus power metal"];
const pick=a=>a[Math.floor(Math.random()*a.length)];
function rollSlot(s){ if(!s.locked) s.value=pick(DATA[s.cat]); }
function renderSlots(){
 $("slots").innerHTML=slots.map((s,i)=>`<div class="slot ${s.locked?'locked':''}"><div class="cat">${s.cat}</div><div class="val">${s.value}</div>
 <button data-r="${i}">🎲 reroll</button><button data-l="${i}">${s.locked?'🔓 unlock':'🔒 lock'}</button></div>`).join('');
 document.querySelectorAll('[data-r]').forEach(b=>b.onclick=()=>{slots[+b.dataset.r].locked=false;rollSlot(slots[+b.dataset.r]);renderSlots();buildPrompt();});
 document.querySelectorAll('[data-l]').forEach(b=>b.onclick=()=>{let s=slots[+b.dataset.l];s.locked=!s.locked;renderSlots();});
}
function buildPrompt(){
 let parts=slots.filter(s=>s.cat!=='structure'&&s.cat!=='exclude').map(s=>s.value);
 let u=+$("unhinged").value;
 $("unhingedLabel").textContent=["sane","spicy","unhinged","crime scene"][u];
 let p=(slots.length===2&&slots.every(s=>s.cat==='genre')&&slots[0].value&&slots[1].value)
  ?`${slots[0].value} meets ${slots[1].value}, ${slots[0].value} foundation with ${slots[1].value} instrumentation and energy`
  :parts.join(', ');
 if(p.length>980) p=p.slice(0,980).replace(/,[^,]*$/,'');
 $("prompt").value=p; $("charcount").textContent=`(${p.length}/1000)`;
 let st=slots.filter(s=>s.cat==='structure').map(s=>s.value);
 if(!st.length) st=["[Intro]","[Verse]","[Pre-Chorus]","[Chorus]","[Verse 2]","[Bridge]","[Chorus]","[Outro]"];
 let ex=slots.filter(s=>s.cat==='exclude').map(s=>s.value);
 $("lyrics").value=st.join('\n\n')+'\n'+(ex.length?'\nexclude styles: '+ex.join(', ')+'\n':'');
}
function setTemplate(cats,preset){
 slots=cats.map(c=>({cat:c,value:'',locked:false}));
 slots.forEach(rollSlot);
 if(preset){slots[0].value=pick(TONIGHT); if(slots[1]&&slots[1].cat==='genre')slots[1].value=pick(TONIGHT);}
 renderSlots();buildPrompt();
}
function saveHistory(fav){
 history.unshift({p:$("prompt").value,fav:!!fav,t:Date.now()}); history=history.slice(0,60);
 localStorage.setItem('dice-history',JSON.stringify(history)); renderHistory();
}
function renderHistory(){
 $("history").innerHTML=history.map((h,i)=>`<li>${h.fav?'★ ':''}${h.p} <button data-h="${i}">use</button></li>`).join('')||'<li>nothing yet. roll.</li>';
 document.querySelectorAll('[data-h]').forEach(b=>b.onclick=()=>{$("prompt").value=history[+b.dataset.h].p;});
}
function tplSlotRow(cat){
 let d=document.createElement('div');d.className='tplslot';
 d.innerHTML=`<select>${Object.keys(DATA).map(c=>`<option ${c===cat?'selected':''}>${c}</option>`).join('')}</select><button>✕</button>`;
 d.querySelector('button').onclick=()=>d.remove(); $("tplSlots").appendChild(d);
}
function refreshTemplates(){
 let names=[...Object.keys(TEMPLATES),...custom.map(c=>c.name+' (yours)')];
 $("template").innerHTML=names.map(n=>`<option>${n}</option>`).join('');
 $("customList").innerHTML=custom.map((c,i)=>`<li>${c.name}: ${c.cats.join(' × ')} <button data-d="${i}">delete</button></li>`).join('');
 document.querySelectorAll('[data-d]').forEach(b=>b.onclick=()=>{custom.splice(+b.dataset.d,1);localStorage.setItem('dice-templates',JSON.stringify(custom));refreshTemplates();});
}
fetch('assets/data.json?v=20261218-0045').then(r=>r.json()).then(d=>{
 DATA=d;
 $("counts").textContent=Object.entries(d).map(([k,v])=>`${k} ${v.length.toLocaleString()}`).join(' · ')+` · total ${Object.values(d).reduce((a,v)=>a+v.length,0).toLocaleString()} tags`;
 refreshTemplates(); setTemplate(TEMPLATES["mash two genres"]); renderHistory();
 ["genre","genre","aesthetic","instrument","vocal"].forEach(tplSlotRow);
 $("searchCat").innerHTML='<option value="">all categories</option>'+Object.keys(d).map(c=>`<option>${c}</option>`).join('');
});
$("template").onchange=e=>{
 let n=e.target.value;
 if(TEMPLATES[n]) setTemplate(TEMPLATES[n]);
 else {let c=custom.find(x=>x.name+' (yours)'===n); if(c) setTemplate(c.cats);}
};
$("roll").onclick=()=>{if($("slotMode")&&$("slotMode").checked&&window.theatricalRoll){theatricalRoll();return;}slots.forEach(rollSlot);renderSlots();buildPrompt();saveHistory(false);};
$("tonight").onclick=()=>setTemplate(TEMPLATES["circus / vaudeville"],true);
$("unhinged").oninput=buildPrompt;
$("copy").onclick=()=>{navigator.clipboard.writeText($("prompt").value);$("copy").textContent='copied ✓';setTimeout(()=>$("copy").textContent='copy prompt',1200);};
$("lyricsBtn").onclick=()=>navigator.clipboard.writeText($("lyrics").value);
$("fav").onclick=()=>saveHistory(true);
$("addSlot").onclick=()=>tplSlotRow('genre');
$("saveTpl").onclick=()=>{
 let name=$("tplName").value.trim()||'unnamed template';
 let cats=[...document.querySelectorAll('#tplSlots select')].map(s=>s.value);
 if(!cats.length)return;
 custom.push({name,cats});localStorage.setItem('dice-templates',JSON.stringify(custom));
 refreshTemplates();setTemplate(cats);
};
function doSearch(){
 let q=$("search").value.toLowerCase(),cat=$("searchCat").value,out=[];
 for(let [c,vals] of Object.entries(DATA)){ if(cat&&c!==cat)continue;
  for(let v of vals) if(v.toLowerCase().includes(q)) out.push([c,v]); }
 $("searchCount").textContent=q?`${out.length} matches (showing ${Math.min(out.length,300)})`:'';
 $("results").innerHTML=out.slice(0,300).map(([c,v])=>`<div title="${c}">${v} <span style="color:#666">${c}</span></div>`).join('');
}
$("search").oninput=doSearch;$("searchCat").onchange=doSearch;

// ---- expansion: suno-output prose form ----
function byCat(list){let m={};list.forEach(s=>{(m[s.cat]=m[s.cat]||[]).push(s.value);});return m;}
function expandLocal(list){
 list=list||slots; let m=byCat(list.filter(s=>s.value));
 let g=m.genre||[], parts=[];
 if(g.length>1)parts.push(`A ${g[0]} track fused with ${g.slice(1).join(' and ')}, where ${g[0]} forms the foundation and ${g[1]} supplies the instrumentation, energy, and attitude.`);
 else if(g.length)parts.push(`A ${g[0]} track${m.era?' with a '+m.era[0]+' character':''}.`);
 if(m.aesthetic)parts.push(`The aesthetic is ${m.aesthetic.join(', ')}.`);
 if(m.instrument)parts.push(`Instrumentation centers on ${m.instrument.join(' and ')}, each given a distinct role rather than competing for the same space.`);
 if(m.harmony)parts.push(`Harmonically it leans on ${m.harmony.join(', ')}.`);
 if(m.rhythm)parts.push(`The rhythm is ${m.rhythm.join(', ')}, driving the track's momentum.`);
 if(m.vocal)parts.push(`Vocals are ${m.vocal.join(', ')}, sitting clearly on top of the arrangement.`);
 if(m.production)parts.push(`Production is ${m.production.join(', ')}, with the mix emphasizing texture and contrast between sections.`);
 if(m.mood)parts.push(`The overall mood is ${m.mood.join(', ')}.`);
 if(m.arc)parts.push(`The song arc: ${m.arc.join('; ')}.`);
 else parts.push(`The arrangement builds from a restrained opening into a fuller, wider chorus, strips back for the bridge, and returns bigger for the final chorus.`);
 if(m.wildcard)parts.push(`Wildcard element: ${m.wildcard.join(', ')}.`);
 let t=parts.join(' ');
 if(t.length>980)t=t.slice(0,980).replace(/\s[^ ]*$/,'');
 $("expanded").value=t; $("expandedCount").textContent=`(${t.length}/1000) local expansion`;
 $("expandStatus").textContent='';
 return t;
}
$("expandLocal").onclick=()=>expandLocal();
$("expandCopy").onclick=()=>{navigator.clipboard.writeText($("expanded").value);$("expandCopy").textContent='copied ✓';setTimeout(()=>$("expandCopy").textContent='copy expanded',1200);};
// ---- harness login: passcode -> session token (24h) ----
// no paste-token needed: POST /harness/auth on the api host mints
// the same session the hardchats cookie carries, returned in the
// body because that cookie (host-only, Path=/api/bouncer) can
// never reach /harness from this origin. paste-token stays as an
// advanced fallback in the collapsed details.
const HARNESS='https://api.casuconsulto.click/harness';
function harnessToken(){
 let exp=+localStorage.getItem('dice-harness-exp')||0;
 if(exp&&exp<Date.now()){localStorage.removeItem('dice-harness-token');localStorage.removeItem('dice-harness-exp');}
 return localStorage.getItem('dice-harness-token')||'';
}
function renderLogin(){
 let t=harnessToken(),exp=+localStorage.getItem('dice-harness-exp')||0;
 $("loginStatus").textContent=t
  ?'logged in'+(exp?' until '+new Date(exp).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}):'')+' — harness expansion ready.'
  :'not logged in — harness expansion needs your passcode once (24h session).';
 $("loginPasscode").hidden=!!t;$("loginBtn").hidden=!!t;$("logoutBtn").hidden=!t;
}
async function harnessLogin(){
 let pc=$("loginPasscode").value;
 if(!pc){$("loginStatus").textContent='type your passcode first.';$("loginPasscode").focus();return false;}
 $("loginBtn").disabled=true;$("loginStatus").textContent='logging in…';
 try{
  let r=await fetch(HARNESS+'/auth',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({passcode:pc})});
  let j=await r.json().catch(()=>({}));
  if(!r.ok||!j.token)throw new Error(r.status===401?'wrong passcode':(j.error&&j.error.message||r.status));
  localStorage.setItem('dice-harness-token',j.token);
  localStorage.setItem('dice-harness-exp',String(j.exp||''));
  $("loginPasscode").value='';renderLogin();
  return true;
 }catch(e){
  $("loginStatus").textContent='login failed: '+e.message+'. local expansion still works.';
  return false;
 }finally{$("loginBtn").disabled=false;}
}
$("loginBtn").onclick=harnessLogin;
$("loginPasscode").onkeydown=e=>{if(e.key==='Enter')harnessLogin();};
$("logoutBtn").onclick=()=>{localStorage.removeItem('dice-harness-token');localStorage.removeItem('dice-harness-exp');$("harnessToken").value='';renderLogin();};
$("harnessToken").value=harnessToken();
$("harnessToken").onchange=e=>{localStorage.setItem('dice-harness-token',e.target.value.trim());localStorage.removeItem('dice-harness-exp');renderLogin();};
renderLogin();
const EXPAND_SYS=`You expand music style tags into the structured prose style description that Suno itself outputs after generation (the old magic-wand enhance form). Rules: one paragraph, under 950 characters. Open with the genre fusion and which genre is the foundation vs which supplies instrumentation/energy. Then, in order: aesthetic, instrumentation with distinct roles, harmony, rhythm/tempo, vocal character and delivery, production/mix texture, mood, and song arc (restrained opening, wider chorus, stripped bridge, bigger final chorus unless tags say otherwise). Describe constituent parts and hearable sound, never artist names. Dense and technical, not singable, no quotes, no preamble — output only the description.`;
$("expandHarness").onclick=async()=>{
 let token=harnessToken();
 if(!token){$("expandStatus").textContent='log in with your passcode in this panel first — or use local expansion.';$("loginPasscode").focus();return;}
 $("expandStatus").textContent='asking 343 harness…';
 try{
  let r=await fetch(HARNESS+'/v1/chat/completions',{method:'POST',
   headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},
   body:JSON.stringify({model:'auto',max_tokens:600,messages:[{role:'system',content:EXPAND_SYS},{role:'user',content:'tags: '+$("prompt").value}]})});
  let j=await r.json().catch(()=>({}));
  if(r.status===401){localStorage.removeItem('dice-harness-token');localStorage.removeItem('dice-harness-exp');renderLogin();$("expandStatus").textContent='session expired — log in again above. local expansion below instead.';$("loginPasscode").focus();expandLocal();return;}
  if(!r.ok)throw new Error(r.status+' '+(j.error&&j.error.message||'harness error'));
  let t=j.choices[0].message.content.trim();
  if(t.length>980)t=t.slice(0,980).replace(/\s[^ ]*$/,'');
  $("expanded").value=t;$("expandedCount").textContent=`(${t.length}/1000) via 343 harness`;
  $("expandStatus").textContent='';
 }catch(e){
  $("expandStatus").textContent='harness unreachable from browser ('+e.message+'). local expansion below instead.';
  expandLocal();
 }
};

// ---- theatrical roll: slot-machine stage ----
// slot mode checkbox persists; when on, the normal roll button
// goes theatrical. locked slots hold. every wheel gets its own
// randomized duration/rate each roll, so finish order shuffles.
if($("slotMode")){$("slotMode").checked=localStorage.getItem('dice-slot-mode')==='1';
$("slotMode").onchange=e=>localStorage.setItem('dice-slot-mode',e.target.checked?'1':'0');}
let stageBusy=false, stageSkipFn=null, audioCtx=null;
let soundOn=localStorage.getItem('dice-stage-sound')!=='0';
function renderSoundBtn(){if($("stageSound"))$("stageSound").textContent=soundOn?'🔊':'🔇';}
renderSoundBtn();
if($("stageSound"))$("stageSound").onclick=e=>{e.stopPropagation();soundOn=!soundOn;localStorage.setItem('dice-stage-sound',soundOn?'1':'0');renderSoundBtn();};
function beep(freq,dur,type,vol,when){
 if(!soundOn)return;
 try{
  audioCtx=audioCtx||new (window.AudioContext||window.webkitAudioContext)();
  if(audioCtx.state==='suspended')audioCtx.resume();
  let t=audioCtx.currentTime+(when||0),o=audioCtx.createOscillator(),g=audioCtx.createGain();
  o.type=type||'square';o.frequency.value=freq;
  g.gain.setValueAtTime(vol||0.04,t);g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
  o.connect(g).connect(audioCtx.destination);o.start(t);o.stop(t+dur+0.02);
 }catch(e){}
}
const NEON=['#39ff88','#ff2e88','#00e5ff','#ffe600','#b388ff'];
function burst(x,y,n,spread){
 let fx=$("stageFx");
 for(let i=0;i<n;i++){
  let p=document.createElement('div');p.className='particle';
  p.style.background=pick(NEON);p.style.left=x+'px';p.style.top=y+'px';
  if(Math.random()<0.4)p.style.borderRadius='50%';
  fx.appendChild(p);
  let a=Math.random()*Math.PI*2,d=(spread||90)*(0.3+Math.random());
  p.animate([
   {transform:'translate(0,0) rotate(0deg)',opacity:1},
   {transform:`translate(${Math.cos(a)*d}px,${Math.sin(a)*d+70}px) rotate(${Math.random()*540-270}deg)`,opacity:0}
  ],{duration:650+Math.random()*650,easing:'cubic-bezier(.17,.84,.44,1)'}).onfinish=()=>p.remove();
 }
}
function confettiRain(){
 for(let i=0;i<70;i++){
  let p=document.createElement('div');p.className='particle';
  p.style.background=pick(NEON);p.style.left=(Math.random()*100)+'vw';p.style.top='-12px';
  p.style.width=(4+Math.random()*7)+'px';p.style.height=(8+Math.random()*10)+'px';
  $("stageFx").appendChild(p);
  p.animate([
   {transform:'translate(0,0) rotate(0deg)',opacity:1},
   {transform:`translate(${Math.random()*160-80}px,${innerHeight+40}px) rotate(${Math.random()*900-450}deg)`,opacity:0.9}
  ],{duration:1400+Math.random()*1600,delay:Math.random()*350,easing:'cubic-bezier(.3,.6,.6,1)'}).onfinish=()=>p.remove();
 }
}
window.theatricalRoll=function(){
 if(stageBusy||!slots.length||!DATA.genre)return;
 stageBusy=true;
 let reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 let u=+$("unhinged").value;
 // decide finals first; page slots update on exit so the flip
 // lands on fresh values
 let finals=slots.map(s=>s.locked?s.value:pick(DATA[s.cat]));
 let stage=$("stage"),wheelsEl=$("wheels");
 wheelsEl.innerHTML='';wheelsEl.className=slots.length>6?'many':'';
 $("stageTitle").textContent='🎰 '+($("template").value||'rolling')+'…';
 stage.hidden=false;stage.classList.remove('leaving','shake');
 document.body.style.overflow='hidden';
 requestAnimationFrame(()=>stage.classList.add('on'));
 let itemH=slots.length>6?44:56;
 let landed=0,total=slots.length,skipped=false,anims=[],timers=[];
 let wheelEls=[];
 function land(i,wheel,finalItem){
  if(wheel.dataset.landed)return;wheel.dataset.landed='1';
  wheel.classList.remove('spinning');wheel.classList.add('landed');
  landed++;
  let r=finalItem.getBoundingClientRect();
  burst(r.left+r.width/2,r.top+r.height/2,slots[i].locked?6:16,110);
  beep(slots[i].locked?220:180+landed*60,0.14,'square',0.05);
  beep(90,0.18,'sine',0.09);
  if(navigator.vibrate)navigator.vibrate(slots[i].locked?15:35);
  if(u>=2&&!reduced){stage.classList.remove('shake');void stage.offsetWidth;stage.classList.add('shake');}
  if(landed>=total)allLanded();
 }
 function allLanded(){
  $("stageTitle").textContent='🎰 landed.';
  if(!reduced)confettiRain();
  [523,659,784,1047].forEach((f,i)=>beep(f,0.22,'triangle',0.06,i*0.09));
  if(navigator.vibrate)navigator.vibrate([40,60,40]);
  timers.push(setTimeout(exitStage,reduced?500:1100));
 }
 function exitStage(){
  timers.forEach(clearTimeout);
  // capture wheel finals before page re-renders
  let starts=wheelEls.map(w=>{
   let f=w.querySelector('.item.final'),r=f.getBoundingClientRect();
   return {x:r.left,y:r.top,w:r.width,h:r.height,text:f.textContent};
  });
  slots.forEach((s,i)=>s.value=finals[i]);
  renderSlots();buildPrompt();saveHistory(false);
  // page fades back; clones fly to their slot homes (FLIP)
  stage.classList.add('leaving');
  document.body.style.overflow='';
  $("slots").scrollIntoView({behavior:'auto',block:'center'});
  let targets=[...document.querySelectorAll('#slots .slot .val')];
  let flyMs=reduced?0:750;
  starts.forEach((st,i)=>{
   if(!targets[i])return;
   let tr=targets[i].getBoundingClientRect();
   let c=document.createElement('div');c.className='flyclone';c.textContent=st.text;
   c.style.left=st.x+'px';c.style.top=st.y+'px';c.style.width=st.w+'px';c.style.height=st.h+'px';
   c.style.fontSize=getComputedStyle(targets[i]).fontSize;
   document.body.appendChild(c);
   targets[i].style.visibility='hidden';
   let dx=(tr.left+tr.width/2)-(st.x+st.w/2),dy=(tr.top+tr.height/2)-(st.y+st.h/2);
   let sx=Math.max(0.35,tr.width/st.w);
   let a=c.animate([
    {transform:'translate(0,0) scale(1)',opacity:1},
    {transform:`translate(${dx}px,${dy}px) scale(${sx})`,opacity:0.95}
   ],{duration:flyMs,easing:'cubic-bezier(.22,.9,.3,1)',fill:'forwards'});
   a.onfinish=()=>{c.remove();targets[i].style.visibility='';};
   if(reduced){c.remove();targets[i].style.visibility='';}
  });
  setTimeout(()=>{
   stage.classList.remove('on','leaving');stage.hidden=true;stageBusy=false;stageSkipFn=null;
   // glide down to the style prompt box
   $("prompt").closest('.panel').scrollIntoView({behavior:reduced?'auto':'smooth',block:'start'});
  },flyMs+120);
 }
 stageSkipFn=function(){
  if(skipped||landed>=total)return;skipped=true;
  anims.forEach(a=>{try{a.finish();}catch(e){}});
  wheelEls.forEach((w,i)=>land(i,w,w.querySelector('.item.final')));
 };
 slots.forEach((s,i)=>{
  let wheel=document.createElement('div');
  wheel.className='wheel'+(s.locked?' locked':' spinning');
  let cat=document.createElement('div');cat.className='cat';cat.textContent=s.cat;
  let win=document.createElement('div');win.className='win';
  let strip=document.createElement('div');strip.className='strip';
  win.appendChild(strip);wheel.appendChild(cat);wheel.appendChild(win);
  if(s.locked){
   let tag=document.createElement('div');tag.className='locktag';tag.textContent='🔒 locked';
   wheel.appendChild(tag);
  }
  wheelsEl.appendChild(wheel);wheelEls.push(wheel);
  // randomized duration/rate per wheel per roll: finish order
  // shuffles; unhinged widens the spread and the chaos
  let spread=[1200,2000,2900,3900][u],base=[1500,1500,1400,1200][u];
  let dur=s.locked?350:base+Math.random()*spread;
  let delay=s.locked?0:Math.random()*(120+u*110);
  let count=s.locked?3:Math.max(14,Math.min(44,Math.round(dur/85)));
  let items=[];
  for(let k=0;k<count-1;k++){
   let v=pick(DATA[s.cat]);
   if(k===count-2&&v===finals[i])v=pick(DATA[s.cat]); // near-miss, not a repeat
   items.push(v);
  }
  items.push(finals[i]);
  items.forEach((v,k)=>{
   let d=document.createElement('div');
   d.className='item'+(k===items.length-1?' final':'');
   d.textContent=v;strip.appendChild(d);
  });
  let finalY=-(count-1)*itemH+itemH; // final centered in window
  let startY=itemH;
  if(reduced){
   strip.style.transform=`translateY(${finalY}px)`;
   timers.push(setTimeout(()=>land(i,wheel,strip.lastChild),250+i*90));
   return;
  }
  // ticks that slow as the wheel slows
  if(!s.locked){
   let tickAt=delay+60,gap=55;
   while(tickAt<delay+dur-180){
    timers.push(setTimeout(()=>beep(900+Math.random()*500,0.03,'square',0.018),tickAt));
    tickAt+=gap;gap*=1.14;
   }
  }
  let anim=strip.animate([
   {transform:`translateY(${startY}px)`,offset:0},
   {transform:`translateY(${finalY+itemH*2.2}px)`,offset:0.72,easing:'cubic-bezier(.25,.7,.35,1)'},
   {transform:`translateY(${finalY-itemH*0.32}px)`,offset:0.9,easing:'cubic-bezier(.3,1.4,.5,1)'}, // overshoot
   {transform:`translateY(${finalY+itemH*0.09}px)`,offset:0.96},
   {transform:`translateY(${finalY}px)`,offset:1}
  ],{duration:dur,delay:delay,easing:'cubic-bezier(.15,.75,.25,1)',fill:'forwards'});
  anims.push(anim);
  anim.onfinish=()=>land(i,wheel,strip.lastChild);
 });
};
if($("theatrical"))$("theatrical").onclick=()=>theatricalRoll();
if($("stageSkip"))$("stageSkip").onclick=e=>{e.stopPropagation();if(stageSkipFn)stageSkipFn();};
if($("stage"))$("stage").addEventListener('click',()=>{if(stageSkipFn)stageSkipFn();});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&stageBusy&&stageSkipFn)stageSkipFn();
});
