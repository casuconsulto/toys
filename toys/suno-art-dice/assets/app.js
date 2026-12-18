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
fetch('assets/data.json?v=20261218-0050').then(r=>r.json()).then(d=>{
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
$("roll").onclick=()=>{if($("slotMode")&&$("slotMode").checked&&window.slotRoll){slotRoll();return;}slots.forEach(rollSlot);renderSlots();buildPrompt();saveHistory(false);};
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

// ---- slot mode: in place ----
// checkbox persists; when on, normal roll cycles each slot's
// value in its normal place on the normal page background —
// plain readable words, no stage. randomized rate/duration per
// slot per roll, finish order shuffles. locked slots hold.
if($("slotMode")){$("slotMode").checked=localStorage.getItem('dice-slot-mode')==='1';
$("slotMode").onchange=e=>localStorage.setItem('dice-slot-mode',e.target.checked?'1':'0');}
let slotBusy=false, slotSkipFn=null, audioCtx=null;
let soundOn=localStorage.getItem('dice-stage-sound')!=='0';
function renderSoundBtn(){if($("soundToggle"))$("soundToggle").textContent=soundOn?'🔊':'🔇';}
renderSoundBtn();
if($("soundToggle"))$("soundToggle").onclick=()=>{soundOn=!soundOn;localStorage.setItem('dice-stage-sound',soundOn?'1':'0');renderSoundBtn();};
function beep(freq,dur,type,vol,when){
 if(!soundOn)return;
 try{
  audioCtx=audioCtx||new (window.AudioContext||window.webkitAudioContext)();
  if(audioCtx.state==='suspended')audioCtx.resume();
  let t=audioCtx.currentTime+(when||0),o=audioCtx.createOscillator(),g=audioCtx.createGain();
  o.type=type||'sine';o.frequency.value=freq;
  g.gain.setValueAtTime(vol||0.03,t);g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
  o.connect(g).connect(audioCtx.destination);o.start(t);o.stop(t+dur+0.02);
 }catch(e){}
}
window.slotRoll=function(){
 if(slotBusy||!slots.length||!DATA.genre)return;
 let reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 let u=+$("unhinged").value;
 let finals=slots.map(s=>s.locked?s.value:pick(DATA[s.cat]));
 if(reduced){
  slots.forEach((s,i)=>s.value=finals[i]);
  renderSlots();buildPrompt();saveHistory(false);
  $("prompt").closest('.panel').scrollIntoView({behavior:'auto',block:'start'});
  return;
 }
 slotBusy=true;
 let slotEls=[...document.querySelectorAll('#slots .slot')];
 let valEls=slotEls.map(el=>el.querySelector('.val'));
 let landed=0,total=slots.length,timers=[],done=false;
 function land(i){
  if(slotEls[i].dataset.landed)return;slotEls[i].dataset.landed='1';
  slotEls[i].classList.remove('spinning');slotEls[i].classList.add('landed');
  valEls[i].textContent=finals[i];
  landed++;
  beep(slots[i].locked?220:320+landed*40,0.12,'sine',0.04);
  if(navigator.vibrate)navigator.vibrate(slots[i].locked?10:25);
  if(landed>=total)finish();
 }
 function finish(){
  if(done)return;done=true;
  timers.forEach(clearTimeout);
  document.removeEventListener('click',skip,true);
  slotSkipFn=null;slotBusy=false;
  slots.forEach((s,i)=>s.value=finals[i]);
  renderSlots();buildPrompt();saveHistory(false);
  [523,659,784].forEach((f,i)=>beep(f,0.18,'triangle',0.04,i*0.08));
  setTimeout(()=>$("prompt").closest('.panel').scrollIntoView({behavior:'smooth',block:'start'}),350);
 }
 function skip(){slots.forEach((s,i)=>land(i));}
 slotSkipFn=skip;
 // attach after the roll click that started this has settled
 setTimeout(()=>{if(slotBusy)document.addEventListener('click',skip,true);},50);
 slots.forEach((s,i)=>{
  delete slotEls[i].dataset.landed;
  slotEls[i].classList.remove('landed');
  if(s.locked){timers.push(setTimeout(()=>land(i),200+Math.random()*300));return;}
  slotEls[i].classList.add('spinning');
  let spread=[900,1600,2400,3400][u],base=[1100,1100,1000,900][u];
  let dur=base+Math.random()*spread;
  let delay=Math.random()*(100+u*90);
  let start=performance.now()+delay;
  function cycle(){
   if(done||slotEls[i].dataset.landed)return;
   let now=performance.now();
   if(now<start){timers.push(setTimeout(cycle,delay));return;}
   let t=(now-start)/dur;
   if(t>=1){land(i);return;}
   valEls[i].textContent=pick(DATA[s.cat]);
   beep(700+Math.random()*300,0.02,'sine',0.008);
   // interval eases out: fast cycling, slowing into the land
   let gap=45+Math.pow(t,2.2)*260;
   timers.push(setTimeout(cycle,gap));
  }
  cycle();
 });
};
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&slotBusy&&slotSkipFn)slotSkipFn();
});
