let DATA={}, slots=[], custom=JSON.parse(localStorage.getItem('dice-templates')||'[]');
let history=JSON.parse(localStorage.getItem('dice-history')||'[]');
const $=id=>document.getElementById(id);
const TEMPLATES={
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
 let p=parts.join(', ');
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
fetch('/assets/data.json').then(r=>r.json()).then(d=>{
 DATA=d;
 $("counts").textContent=Object.entries(d).map(([k,v])=>`${k} ${v.length.toLocaleString()}`).join(' · ')+` · total ${Object.values(d).reduce((a,v)=>a+v.length,0).toLocaleString()} tags`;
 refreshTemplates(); setTemplate(TEMPLATES["genre mashup (2 lanes)"]); renderHistory();
 ["genre","genre","aesthetic","instrument","vocal"].forEach(tplSlotRow);
 $("searchCat").innerHTML='<option value="">all categories</option>'+Object.keys(d).map(c=>`<option>${c}</option>`).join('');
});
$("template").onchange=e=>{
 let n=e.target.value;
 if(TEMPLATES[n]) setTemplate(TEMPLATES[n]);
 else {let c=custom.find(x=>x.name+' (yours)'===n); if(c) setTemplate(c.cats);}
};
$("roll").onclick=()=>{slots.forEach(rollSlot);renderSlots();buildPrompt();saveHistory(false);};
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
