const D=__DATA__;const IMG=__IMGMAP__;const SVG=__SVG__;
document.getElementById("static").style.display="none";document.getElementById("app").style.display="";
const KEY="strengthplan-v3",CFG="strengthplan-sync";
const LS=(()=>{try{localStorage.setItem("_t","1");localStorage.removeItem("_t");return localStorage}catch(e){return null}})();
const now=()=>new Date().toISOString();
let DB={};try{DB=JSON.parse((LS&&LS.getItem(KEY))||"{}")}catch(e){DB={}}
// migrate old values
for(const k in DB){if(typeof DB[k]!=="object"||DB[k]===null)DB[k]={v:DB[k]};if(!DB[k].t)DB[k].t="2026-11-01T00:00:00.000Z"}
// plan restarts: everything logged before a restart moves to week 0 so "last time" still works. The built-in restart is Sun 13 Dec 2026; the Restart button on the Plan tab adds its own (cfg-restart: start date and time), which syncs like everything else
const DOGEND=new Date(2027,0,5,23,59);const RESTART="2026-11-10T00:00:00.000Z",RESTART_BAKED="2026-12-13T05:00:00.000Z",BAKED_START=D.weeks[0].start;
const restartAt=()=>{const r=DB["cfg-restart"];return r&&r.at&&r.at>RESTART_BAKED?r.at:RESTART_BAKED};
const planStart=()=>{const r=DB["cfg-restart"];return r&&r.at&&r.at>RESTART_BAKED&&/^\d{4}-\d{2}-\d{2}$/.test(r.start||"")?r.start:BAKED_START};
function archiveOld(){const RS=restartAt();let n=0;for(const k of Object.keys(DB)){const t=DB[k].t||"";if(/^\d+-/.test(k)&&t<RESTART){const a="arch-"+k;if(!DB[a])DB[a]=DB[k];delete DB[k];n++}
 else if(/^[1-9]\d*-/.test(k)&&t<RS){const nk=k.replace(/^\d+-/,"0-");if(!DB[nk]||(DB[nk].t||"")<t){if(DB[nk]&&!DB["arch-"+nk])DB["arch-"+nk]=DB[nk];DB[nk]=DB[k]}else if(!DB["arch-"+k])DB["arch-"+k]=DB[k];delete DB[k];n++}}if(n){try{LS&&LS.setItem(KEY,JSON.stringify(DB))}catch(e){}}return n}
archiveOld();
let C={};try{C=JSON.parse((LS&&LS.getItem(CFG))||"{}")}catch(e){C={}}
const saveC=()=>{try{LS&&LS.setItem(CFG,JSON.stringify(C))}catch(e){}};
let syncMsg="";
function save(k){if(k&&DB[k])DB[k].t=now();try{LS&&LS.setItem(KEY,JSON.stringify(DB));flash("✓ Saved"+(C.token?"":" on this phone"))}catch(e){flash("Couldn't save. Use Safari or the home screen app, not private browsing.")}queueSync()}
function flash(m){const s=document.getElementById("saved");if(s){s.textContent=m;clearTimeout(flash.t);flash.t=setTimeout(()=>s.textContent="",2000)}}
try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist()}catch(e){}
if("serviceWorker" in navigator&&location.protocol.startsWith("http"))navigator.serviceWorker.register("sw.js").catch(()=>{});
// ---------- cloud sync via private GitHub gist ----------
const GH="https://api.github.com",FILE="fitness-plan-progress.json";
const gh=(path,opt={})=>fetch(GH+path,{...opt,headers:{"Authorization":"token "+C.token,"Accept":"application/vnd.github+json",...(opt.body?{"Content-Type":"application/json"}:{})}}).then(async r=>{if(!r.ok)throw new Error(r.status+" "+(await r.text()).slice(0,80));return r.json()});
let syncT=null,syncing=false;
function queueSync(){queueCloud();if(!C.token)return;clearTimeout(syncT);syncT=setTimeout(sync,2500)}
let checkedCopies=false,forcePush=false,copies=0;
async function sync(){if(!C.token||syncing)return;if(!navigator.onLine){syncMsg="Offline: saved on this phone, will sync later";updSync();return}
 syncing=true;syncMsg="Syncing…";updSync();
 try{
  // once per session (and whenever no backup is set), find every backup copy, merge them all, and settle on the oldest one so every device uses the same copy
  if(!C.gist||!checkedCopies){const list=await gh("/gists?per_page=100");const cands=list.filter(x=>x.files&&x.files[FILE]).sort((a,b)=>a.created_at<b.created_at?-1:1);
   if(cands.length){const canon=cands[0].id;let merged=false;
    for(const g of cands){if(g.id===canon&&cands.length===1)break;if(g.id===canon)continue;try{const full=await gh("/gists/"+g.id);const f=full.files[FILE];if(!f)continue;let txt=f.content;if(f.truncated)txt=await fetch(f.raw_url).then(r=>r.text());const other=JSON.parse(txt);
     for(const k in other){const r=other[k],l=DB[k];if(r&&(!l||(r.t||"")>(l.t||""))){DB[k]=r;merged=true}}}catch(e){}}
    if(merged){try{LS&&LS.setItem(KEY,JSON.stringify(DB))}catch(e){}}
    if(C.gist!==canon){C.gist=canon;saveC();merged=true}copies=cands.length;checkedCopies=true;if(merged)forcePush=true}}
  let remote={};if(C.gist){const g=await gh("/gists/"+C.gist);const f=g.files[FILE];if(f){let txt=f.content;if(f.truncated)txt=await fetch(f.raw_url).then(r=>r.text());try{remote=JSON.parse(txt)}catch(e){remote={}}}}
  let changedLocal=false,changedRemote=false;
  for(const k in remote){const r=remote[k],l=DB[k];if(!l||(r.t||"")>(l.t||"")){DB[k]=r;changedLocal=true}}
  for(const k in DB){const r=remote[k],l=DB[k];if(!r||(l.t||"")>(r.t||""))changedRemote=true}for(const k in remote){if(/^\d+-/.test(k)&&(remote[k].t||"")<RESTART)changedRemote=true;if(/^[1-9]\d*-/.test(k)&&(remote[k].t||"")<restartAt())changedRemote=true}
  archiveOld();const planMoved=syncPlan();if(changedLocal){try{LS&&LS.setItem(KEY,JSON.stringify(DB))}catch(e){}}
  if(changedRemote||forcePush||!C.gist){forcePush=false;const body=JSON.stringify({description:"Fitness plan progress (private backup)",files:{[FILE]:{content:JSON.stringify(DB)}}});
   if(C.gist)await gh("/gists/"+C.gist,{method:"PATCH",body});else{const g=await gh("/gists",{method:"POST",body:JSON.stringify({...JSON.parse(body),public:false})});C.gist=g.id;saveC()}}
  C.last=now();saveC();syncMsg="Synced "+new Date().toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"});if(changedLocal||planMoved)render();
 }catch(e){syncMsg=String(e.message).startsWith("401")?"Sync key not accepted. Check it on the Plan tab.":"Couldn't sync just now: saved on this phone"}
 syncing=false;updSync()}
function updSync(){const s=document.getElementById("sync");if(s){s.textContent=SBU?(cloudBusy?"Saving to your account…":cloudMsg||"Signed in: saving to your account"):syncMsg||(C.token?"Sync is on":supaReady()?"Saved on this device. Sign in on the Plan tab to keep it safe.":"Saved on this device. Set up sync in Plan to back up and share progress.");s.setAttribute("aria-busy",String(syncing))}const b=document.getElementById("syncnow")||document.getElementById("connect");if(b){b.disabled=syncing;b.textContent=syncing?"Syncing…":b.id==="connect"?"Turn on sync":"Sync now"}}
addEventListener("online",()=>{sync();cloudSync()});setInterval(()=>{if(SBU&&document.visibilityState==="visible")cloudSync()},30000);addEventListener("focus",()=>cloudSync());setInterval(()=>{if(C.token&&document.visibilityState==="visible")sync()},30000);addEventListener("focus",sync);document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")sync()});
// ---------- dates ----------
let DAYS=D.days,start;const pad=n=>String(n).padStart(2,"0");
const ISO=d=>d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate()),addDays=(iso,n)=>{const d=new Date(iso+"T12:00:00");d.setDate(d.getDate()+n);return ISO(d)};
const WKD=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"],MON=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
// the calendar follows the start date: the week runs from that weekday, so day 1 is the day the plan was started
function applyPlanStart(iso){start=new Date(iso+"T12:00:00");const o=start.getDay();D.days=DAYS=[...WKD.slice(o),...WKD.slice(0,o)];
 D.weeks.forEach((w,i)=>{const a=new Date(start);a.setDate(a.getDate()+i*7);const b=new Date(a);b.setDate(b.getDate()+6);w.start=ISO(a);w.end=ISO(b);w.label=`${a.getDate()} ${MON[a.getMonth()]} to ${b.getDate()} ${MON[b.getMonth()]}`})}
applyPlanStart(planStart());
function syncPlan(){const s=planStart();if(s===D.weeks[0].start)return false;applyPlanStart(s);[W,DI]=todayPos();[TW,TD]=todayPos();return true}
const dateOf=(w,di)=>{const d=new Date(start);d.setDate(d.getDate()+(w-1)*7+di);return d};
function todayPos(){const t=new Date();t.setHours(12,0,0,0);const diff=Math.round((t-start)/864e5);if(diff<0)return[1,0];if(diff>83)return[12,6];return[Math.floor(diff/7)+1,diff%7]}
let [W,DI]=todayPos();let [TW,TD]=todayPos();let TAB="Today";let RST={open:false,ask:false,date:""};
const defLoc=d=>({Mon:"PureGym",Tue:"Gym Group",Wed:"Gym Group",Thu:"Gym Group"}[d]||"Home");
const DEFDAY={"1-Sun":{loc:"Other gym",swap:"Thu"}};// 13 Dec: equipment session at the gym instead of mobility
const locOf=(w,d)=>{const x=DB[`${w}-${d}-loc`],v=(x&&x.v)||(DEFDAY[`${w}-${d}`]||{}).loc||defLoc(d);return v==="Any gym"?"Other gym":v};
const swapOf=(w,d)=>{const x=DB[`${w}-${d}-swap`];return x&&x.v!==undefined?x.v:((DEFDAY[`${w}-${d}`]||{}).swap||"")};
const esc=t=>String(t==null?"":t).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const ICONS={
 calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/><path d="M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01"/>',
 chart:'<path d="M4 19V9M10 19V5M16 19v-7M22 19V3"/><path d="M2 19h20"/>',
 list:'<path d="M9 6h12M9 12h12M9 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
 settings:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1a1.7 1.7 0 0 0 1.9.3A1.7 1.7 0 0 0 10 3V2.8h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1z"/>',
 dumbbell:'<path d="M6 8v8M3 9.5v5M18 8v8M21 9.5v5M6 12h12"/>',
 machine:'<path d="M5 4v16M19 4v16M5 7h14M5 17h14"/><path d="M9 10h6v4H9z"/>',
 cable:'<path d="M8.5 14.5 6 17a3.5 3.5 0 0 1-5-5l4-4a3.5 3.5 0 0 1 5 0"/><path d="m15.5 9.5 2.5-2.5a3.5 3.5 0 0 1 5 5l-4 4a3.5 3.5 0 0 1-5 0"/><path d="m8 16 8-8"/>',
 bench:'<path d="M4 12h14v4H4zM6 16v4M16 16v4M18 9h3v11"/>',
 mat:'<rect x="3" y="7" width="18" height="11" rx="3"/><path d="M7 7v11"/>',
 band:'<ellipse cx="12" cy="12" rx="9" ry="5"/><ellipse cx="12" cy="12" rx="5" ry="2"/>',
 person:'<circle cx="12" cy="5" r="2"/><path d="M12 8v6M8 11l4 3 4-3M9 21l3-7 3 7"/>',
 building:'<path d="M4 21V5h12v16M16 9h4v12M8 9h1M12 9h1M8 13h1M12 13h1M8 17h1M12 17h1M2 21h20"/>',
 home:'<path d="m3 11 9-8 9 8"/><path d="M5 10v11h14V10M10 21v-6h4v6"/>',
 run:'<circle cx="14" cy="4" r="2"/><path d="m12 8-3 5 4 2 2 6M12 8l4 3 3-1M9 13l-5 6"/>',
 dog:'<path d="M5 11v7M17 12v6M5 15h12v-5l3-2M7 11 5 7 2-3M18 7l2 1 1-2"/><circle cx="20" cy="8" r=".5"/>',
 bolt:'<path d="m13 2-8 12h7l-1 8 8-12h-7z"/>',
 camera:'<path d="M4 7h3l2-3h6l2 3h3v13H4z"/><circle cx="12" cy="13" r="4"/>',
 play:'<circle cx="12" cy="12" r="9"/><path d="m10 8 6 4-6 4z"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 history:'<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
 ruler:'<path d="m4 17 13-13 3 3L7 20H4z"/><path d="m13 8 3 3M10 11l2 2M7 14l3 3"/>',
 watch:'<rect x="6" y="6" width="12" height="12" rx="4"/><path d="M9 6V2h6v4M9 18v4h6v-4M12 9v3l2 1"/>',
 rings:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="3"/>',
 check:'<path d="m5 12 4 4L19 6"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 flame:'<path d="M13 22c4-1 7-4 7-9 0-4-2-7-6-11 0 4-2 6-4 8-2-2-3-3-3-5-3 3-4 6-3 10 1 4 4 6 9 7z"/>',
 activity:'<path d="M3 12h4l2-5 4 10 2-5h6"/>',
 target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
 recovery:'<path d="M20 15a8 8 0 0 1-11-11 8 8 0 1 0 11 11z"/>',
 flag:'<path d="M5 22V4M5 5h11l-2 4 2 4H5"/>',
 cloud:'<path d="M6 18h12a4 4 0 0 0 .5-8A7 7 0 0 0 5 9a4.5 4.5 0 0 0 1 9z"/>',
 rest:'<path d="M4 6h10a4 4 0 0 1 0 8H8a4 4 0 0 0 0 8h12"/><path d="M4 3v6M1 6h6"/>',
 trend:'<path d="M4 16 10 10l4 4 6-8"/><path d="M15 6h5v5"/>'
};
const icon=(name,cls="")=>`<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[name]||ICONS.activity}</svg>`;
const K=(w,d,id)=>`${w}-${d}-${id}`;
const get=k=>DB[k]||{};const put=(k,o)=>{DB[k]={...(DB[k]||{}),...o};MEMO={};save(k)};let MEMO={};
// ---------- exercises ----------
function base(d,ab){const s=D.sess[d];return s[ab]||s.list}
function customs(w,d,any){return Object.keys(DB).filter(k=>k.startsWith("cx-")).map(k=>({...DB[k],id:k})).filter(c=>any||(!c.del&&c.day===d&&(c.week==="all"||+c.week===w))).map(c=>({id:c.id,custom:true,sets:+c.sets||3,reps:c.reps||"8 to 12",unit:c.unit||"reps",
  v:[{where:D.locs,name:c.name,equip:c.equip||"other",img:c.img||"",ximg:c.ximg||null,start:c.start||"Your choice",cue:c.note||"Your own exercise.",kg:c.kg!==false,load:c.load||undefined,how:c.how||undefined}]}))}
function res(e,loc,wd){const v=(e.v||[]).find(x=>x.where.includes(loc))||e.v[0];const main=e.v[0];const r0={...v,reps:v.reps||e.reps,swap:v!==main&&v.name!==main.name?main.name:""};
 const a=altOf(e,loc,wd);if(!a||norm(a.name)===norm(r0.name))return r0;
 return{...r0,name:a.name,img:a.img||"",ximg:a.ximg||null,equip:a.equip||"other",assist:!!a.assist,load:a.load||undefined,kg:a.kg!==false,how:a.how||undefined,
  start:a.start||"Start light: find a weight you can lift for the reps with 2 to 3 to spare",cue:a.cue||`Swapped in for ${r0.name}. It works the same muscles${a.m?" ("+a.m+")":""}.`,swap:"",alt:r0.name}}
function altOf(e,loc,wd){const id=e.bid||e.id;const t=wd&&DB[`${wd}-alt-${id}`];if(t&&t.none)return null;const a=(t&&t.name)?t:DB[`alt-${loc}-${id}`];return a&&a.name?a:null}
let ALTUI={id:null,q:"",c:[]};
function altCands(e,r0){const out=[],K2=n=>String(n).toLowerCase().replace(/[^a-z0-9]/g,""),seen=new Set([K2(r0.name)]);const add=o=>{if(!o||seen.has(K2(o.name)))return;seen.add(K2(o.name));out.push(o)};
 (e.v||[]).forEach(v=>add({name:v.name,img:v.img||"",ximg:v.ximg||null,equip:v.equip,load:v.load,cue:v.cue,how:v.how,assist:!!v.assist,kg:v.kg!==false,src:"plan"}));
 if(LIB){const me=LIB.find(x=>(r0.img&&x.i[0].startsWith(r0.img+"/"))||norm(x.n)===norm(r0.name));const m=me&&me.m;
  const ord=["machine","cable","dumbbell","barbell","e-z curl bar","kettlebells","bands","body only","exercise ball","medicine ball","other"];
  if(m)LIB.filter(x=>x.c==="strength"&&x.m===m).sort((a,b)=>(ord.indexOf(a.e)+1||99)-(ord.indexOf(b.e)+1||99)||a.n.localeCompare(b.n)).forEach(x=>add({name:x.n,ximg:x.i.map(u=>LIBIMG+u),equip:x.e,kg:x.e!=="body only",m,src:"lib"}))}
 return out}
function altPanel(e,r){const id=e.bid||e.id,loc=locOf(W,DAYS[DI]),base=r.alt||r.name;if(ALTUI.id!==id)return"";
 if(!LIB){loadLib()&&loadLib().then(()=>render());}
 const e0=exById(id)||e,r0=(e0.v||[]).find(x=>x.where.includes(loc))||e0.v[0];ALTUI.c=altCands(e0,r0);const q=(ALTUI.q||"").toLowerCase().trim(),lc=x=>String(x||"").toLowerCase();
 const list=ALTUI.c.filter(o=>!q||lc(o.name).includes(q)||lc(o.equip).includes(q)).slice(0,25);
 return`<div class="alt-panel"><b>Swap ${esc(base)} for something that works the same muscles</b>
 <div class="alt-scope" role="group" aria-label="How long to swap"><label><input type="radio" name="alt-scope-${esc(id)}" value="today" checked> Just today</label><label><input type="radio" name="alt-scope-${esc(id)}" value="gym"> Every time at ${esc(loc)}</label></div>
 <input class="alt-q" data-altq="${esc(id)}" placeholder="Filter, for example cable or machine" value="${esc(ALTUI.q||"")}" aria-label="Filter alternatives">
 <div class="alt-list">${list.length?list.map(o=>{const u=o.ximg?o.ximg[0]:(IMG[o.img]||[])[0];return`<button class="alt-item" data-altpick="${ALTUI.c.indexOf(o)}" data-altid="${esc(id)}">${u?`<img src="${esc(u)}" alt="" loading="lazy">`:`<span class="xs-ico">${icon("camera")}</span>`}<span><b>${esc(o.name)}</b><small>${esc(o.equip||"")}</small></span></button>`}).join(""):`<p class="tip">${LIB?"No matches. Try another word.":"Loading alternatives…"}</p>`}</div>
 <button class="mini-btn" data-altclose>Cancel</button></div>`}
const ACTK=(w,d)=>[`${w}-${d}-class`,`${w}-${d}-act2`,`${w}-${d}-act3`,`${w}-${d}-act4`];
const actsOf=(w,d)=>ACTK(w,d).map(k=>({k,a:get(k)})).filter(x=>DB[x.k]);
const insteadDone=(w,d)=>actsOf(w,d).some(x=>x.a.done&&x.a.mode==="instead");
const norm=n=>n.replace(/, slow$/,"");
function ownItems(w,d){const loc=locOf(w,d),sw=swapOf(w,d),src=sw&&D.sess[sw]?sw:d;return[...base(src,wkOf(w).ab).filter(e=>e.kind!=="walk"&&(!e.only||e.only.includes(loc))),...customs(w,d)].map(e=>({e,r:res(e,loc,`${w}-${d}`)}))}
// everything planned for a day, including sets left over from the day before (ignores the rest-day flag)
function planned(w,d,depth=0){const mk=`p${w}-${d}-${depth}`;if(MEMO[mk])return MEMO[mk];const loc=locOf(w,d);const items=ownItems(w,d);
 if(depth<7){const[pw,pd]=prevDay(w,DAYS.indexOf(d));if(pw>=1)leftovers(pw,pd,depth+1).forEach(x=>{
  const r=res(x.e,loc,`${w}-${d}`),same=items.find(y=>norm(y.r.name)===norm(r.name));
  if(same){same.r={...same.r,add:(same.r.add||0)+x.rem,from:[...new Set([...(same.r.from||[]),...x.from])]}}
  else items.push({e:{...x.e,id:`cu-${pw}-${DAYS[pd]}-${x.e.bid||x.e.id}`,bid:x.e.bid||x.e.id,cu:x.from[0]},r:{...r,fixed:x.rem,from:x.from}})})}
 return MEMO[mk]=items}
// sets not done on a past (or rest) day
function leftovers(w,di,depth){const d=DAYS[di];if(w<1||!(isPast(w,di)||isRest(w,d))||insteadDone(w,d))return[];
 const out=[];planned(w,d,depth).forEach(x=>{const n=setsN(x.e,w,x.r),done=doneSets(K(w,d,x.e.id)),rem=n-done;if(rem<=0)return;
  const from=x.r.from&&x.r.from.length&&!(x.r.add)?x.r.from:[...new Set([...(x.r.from||[]),`${w}|${d}`])];
  if(from.every(f=>get(`${f.replace("|","-")}-skipcu`).v))return;out.push({e:x.e,rem,from})});return out}
function listFor(w,d){if(isRest(w,d))return[];const items=planned(w,d,0);
 const order=[];items.forEach(x=>{if(!order.includes(x.r.equip))order.push(x.r.equip)});return order.map(eq=>({eq,items:items.filter(x=>x.r.equip===eq)}))}
const wkOf=w=>w>=1?D.weeks[w-1]:{ab:"A",type:"Normal",n:0};const setsN=(e,w,r)=>{if(r&&r.fixed)return r.fixed+((r&&r.add)||0);const n=+((r&&r.sets)||e.sets);return(wkOf(w).type==="Deload"&&n>2&&!e.custom?2:n)+((r&&r.add)||0)};
const doneSets=k=>((get(k).s)||[]).filter(x=>x&&x.done).length;
// ---------- missed days roll into the next training day ----------
const isPast=(w,di)=>w<TW||(w===TW&&di<TD);
const isRest=(w,d)=>!!get(`${w}-${d}-rest`).v;
const prevDay=(w,di)=>di>0?[w,di-1]:[w-1,6];
function anyDone(w,di){const d=DAYS[di];if(insteadDone(w,d))return true;const p=`${w}-${d}-`;return Object.keys(DB).some(k=>k.startsWith(p)&&doneSets(k)>0)}
function missed(w,di){return w>=1&&(isPast(w,di)||isRest(w,DAYS[di]))&&!anyDone(w,di)}
function carryInfo(w,di){if(w<1)return{items:[],origins:[]};const[pw,pd]=prevDay(w,di);if(pw<1)return{items:[],origins:[]};
 const items=planned(w,DAYS[di],0).filter(x=>x.e.cu||x.r.add);const origins=new Set();items.forEach(x=>(x.r.from||[]).forEach(f=>origins.add(f)));
 // include skipped origins from yesterday so they can be brought back
 const yk=`${pw}|${DAYS[pd]}`;if(get(`${pw}-${DAYS[pd]}-skipcu`).v)origins.add(yk);return{items,origins:[...origins]}}
const goalsFor=w=>({move:450,ex:30,stand:10});
const WKMIN=210;
function weekMin(w){let m=0;DAYS.forEach(d=>{m+=Math.max(num(get(`${w}-${d}-dayw`).exmin),dayMin(w,d))});return m}
function carryNote(w,di){const day=DAYS[di],N=D.daynames;
 if(isRest(w,day))return`<div class="note icon-note">${icon("recovery")}<span><b>Rest day.</b> Today's exercises move to your next training day and are added to that day's session. <button class="mini-btn" data-rest="${w}-${day}-rest">Undo rest day</button></span></div>`;
 let h="";if(missed(w,di))h+=`<div class="note icon-note">${icon("recovery")}<span><b>Missed.</b> These exercises have moved to your next training day. You can still log them here if you did them.</span></div>`;
 const ci=carryInfo(w,di);if(!ci.origins.length)return h;const nm=f=>N[f.split("|")[1]],on=ci.origins.filter(f=>!get(`${f.replace("|","-")}-skipcu`).v);
 const list=ci.items.map(x=>`${esc(x.r.name)} (${x.e.cu?x.r.fixed:x.r.add} set${(x.e.cu?x.r.fixed:x.r.add)>1?"s":""})`).join(", "),days=on.length?[...new Set(on.map(nm))].join(", "):"none",sets=ci.items.reduce((n,x)=>n+(x.e.cu?x.r.fixed:x.r.add),0);
 h+=`<details class="note carry"><summary><span class="summary-with-icon">${icon("history")}${sets} catch-up set${sets===1?"":"s"} added</span> <span class="sr-only">from ${days}</span></summary><div class="carry-body"><p class="carry-list">From ${days}: ${list||"No catch-up exercises are currently included."}</p><p>These sets are included in today's exercise cards. If the same exercise appears twice, its sets are combined. Use the controls below to skip or restore a missed day.</p>
 <div class="mode" style="margin-top:8px">${ci.origins.map(f=>{const sk=get(`${f.replace("|","-")}-skipcu`).v;return`<button aria-pressed="${sk}" data-skipcu="${f.replace("|","-")}-skipcu">${sk?"Restore ":"Skip "}${nm(f)}</button>`}).join("")}</div></div></details>`;return h}

function dayStat(w,di){const d=DAYS[di];let t=0,c=0;
 listFor(w,d).forEach(g=>g.items.forEach(({e,r})=>{const n=setsN(e,w,r);t+=n;c+=Math.min(n,doneSets(K(w,d,e.id)))}));if(insteadDone(w,d))c=t;return[c,t]}
function scheduledDayStat(w,di){const d=DAYS[di];let t=0,c=0;ownItems(w,d).forEach(({e,r})=>{const n=setsN(e,w,r);t+=n;c+=Math.min(n,doneSets(K(w,d,e.id)))});if(insteadDone(w,d))c=t;return[c,t]}
const dayDone=(w,di)=>{const[c,t]=dayStat(w,di);return c>=t};
const topOf=r=>{const m=String(r).match(/\d+/g);return m?+m[m.length>1?1:0]:0};
let BEST=null;
const NONSET=/^(loc|dayw|class|act\d|rest|skipcu|walk|sum)$/;
function exById(id){id=String(id).replace(/^(cu-\d+-[A-Za-z]{3}-)+/,"");if(id.startsWith("cx-")){const c=DB[id];return c?customs(0,c.day,true).find(x=>x.id===id)||null:null}
 for(const d in D.sess){const s=D.sess[d];for(const k of ["list","A","B"])for(const x of (s[k]||[]))if(x.id===id)return x}return null}
function bests(){if(BEST)return BEST;BEST={};const HAVE=homeDBs(),MAXH=Math.max(...HAVE);
 for(const k of Object.keys(DB)){const m=k.match(/^((?:arch-)*)(\d+)-([A-Z][a-z]{2})-(.+)$/);if(!m||NONSET.test(m[4]))continue;
  const sets=(DB[k].s||[]).filter(x=>x&&+x.r>0);if(!sets.length)continue;const e=exById(m[4]);if(!e)continue;
  const loc=(DB[`${m[1]}${m[2]}-${m[3]}-loc`]||{}).v||defLoc(m[3]),r=res(e,loc,`${m[1]}${m[2]}-${m[3]}`),name=norm(r.name),B=BEST[name]=BEST[name]||{name:r.name,assist:!!r.assist,kg:0,kgReps:0,reps:0,repsKg:0,t:""};
  sets.forEach(x=>{let kg=num(x.kg);const reps=+x.r;if(kg&&loc==="Home"&&r.load==="kg per dumbbell"&&kg>MAXH)kg=kg/2<=MAXH?kg/2:MAXH;
   if(kg&&(!B.kg||(B.assist?kg<B.kg:kg>B.kg)||(kg===B.kg&&reps>B.kgReps))){B.kg=kg;B.kgReps=reps}
   if(reps>B.reps||(reps===B.reps&&kg>B.repsKg)){B.reps=reps;B.repsKg=kg}});if((DB[k].t||"")>B.t)B.t=DB[k].t||""}
 return BEST}
function bestFor(name){return bests()[norm(name)]||null}
function bestTxt(B){if(!B)return"";const unit=B.assist?" kg assist":" kg";const a=B.kg?`${B.assist?"Least assist":"Heaviest"}: ${B.kg}${unit} × ${B.kgReps}`:"";const b=`Most reps: ${B.reps}${B.repsKg?` (at ${B.repsKg}${unit})`:""}`;return a&&!(B.reps===B.kgReps&&B.repsKg===B.kg)?a+" · "+b:(a||b)}
function lastTime(w,di,e,name){const one=(ww,dd)=>{const d=DAYS[dd];
  const ids=listFor(ww,d).flatMap(g=>g.items).filter(({e:x,r:rr})=>(x.custom&&x.id===e.id)||(!x.custom&&rr.name===name)).map(({e:x})=>x.id);
  for(const id of ids){const L=get(K(ww,d,id));const s=(L.s||[]).filter(x=>x&&(x.r||x.kg));if(!s.length)continue;
   const R=res(e,locOf(ww,d),`${ww}-${d}`);
   return{txt:`Last time (${ww?`week ${ww}, ${d}`:`before the restart, ${d}`}): `+s.map(x=>(x.r||"?")+(x.kg?` @ ${x.kg} kg${R.assist?" assist":""}`:"")).join(", "),s,R,plan:Math.min(e.sets,setsN(e,ww,R)),t:L.t||""}}return null};
 for(let ww=w;ww>=1;ww--)for(let dd=(ww===w?di-1:6);dd>=0;dd--){const r=one(ww,dd);if(r)return r}
 let best=null;for(let dd=6;dd>=0;dd--){const r=one(0,dd);if(r&&(!best||r.t>best.t))best=r}return best}
const botOf=r=>{const m=String(r).match(/\d+/);return m?+m[0]:0};
// sanity-check a weight as it's typed, so totals or typos don't skew future targets
function kgCheck(val,c){const v=num(val);if(!v||c.assist)return{};const max=Math.max(...c.have);
 if(c.home&&v>max){if(c.have.includes(v/2)||v/2<=max)return{fix:v/2,msg:`⚠️ Changed ${v} to ${v/2}: log the weight of one dumbbell, not both added together.`};
  return{msg:`⚠️ Your heaviest dumbbell at home is ${max} kg. Check this number, or add the new weight under Home dumbbells in the Plan tab.`}}
 if(c.prev&&c.pair&&v>=c.prev*1.8)return{msg:`⚠️ That's a lot more than last time (${c.prev} kg). This column is the weight of one dumbbell. If ${v} is both added together, change it to ${v/2}.`};
 if(c.prev&&v>=c.prev*2.5)return{msg:`⚠️ That's a big jump from last time (${c.prev} kg). Double-check the number.`};
 if(c.prev&&v<=c.prev/2.5)return{msg:`⚠️ That's much lighter than last time (${c.prev} kg). Double-check the number.`};
 return{}}
function homeDBs(){const v=String(get("cfg-homedb").v||"2.3, 4, 7").match(/\d+(\.\d+)?/g)||["7"];return[...new Set(v.map(Number))].filter(x=>x>0).sort((a,b)=>a-b)}
function plan2(lt,r){if(!lt)return null;const kg=r.kg!==false,as=!!r.assist,top=topOf(r.reps),bot=botOf(r.reps);
 const kgs=lt.s.map(x=>num(x.kg)).filter(Boolean);
 // judge on working sets: the heaviest weight used (or lightest assist); ignore warm-up sets
 const raw=kgs.length?(as?Math.min(...kgs):Math.max(...kgs)):0;
 const work=kgs.length?lt.s.filter(x=>num(x.kg)===raw):lt.s;const reps=work.map(x=>+x.r||0);
 const enough=work.length>=Math.min(2,lt.plan),best=Math.max(...reps),avg=reps.reduce((a,b)=>a+b,0)/reps.length;
 const db=r.equip.startsWith("dumbbell")||/dumbbell/i.test(r.load||"");
 const home=locOf(W,DAYS[DI])==="Home"&&!as&&db&&kg,HAVE=homeDBs(),MAX=Math.max(...HAVE);
 // at home, never suggest more than the heaviest dumbbell she owns; a logged 14 with 7 kg dumbbells is both dumbbells added together
 let ref=raw,note="";if(home&&ref>MAX){note=ref/2<=MAX?` (Last time's ${ref} kg looks like both dumbbells added together; log the weight of one dumbbell.)`:"";ref=ref/2<=MAX?ref/2:MAX}
 if(home&&ref&&!HAVE.includes(ref)){const near=HAVE.reduce((a,x)=>Math.abs(x-ref)<Math.abs(a-ref)?x:a,HAVE[0]);note+=` (${ref} kg isn't one of your home dumbbells, so this uses your ${near} kg${near>ref?"; fewer reps is fine":"; add a rep or two"}.)`;ref=near}
 const step=as?5:db?(ref<10?1:2):2.5,u=as?" kg assist":r.load==="kg per dumbbell"?" kg each hand":r.load==="kg total incl. bar"?" kg in total, bar included":r.load==="kg of plates (not the bar)"?" kg of plates":" kg";
 const way=enough&&avg>=top+4,hit=enough&&reps.every(n=>n>=top),under=reps.every(n=>n<bot-1);
 // a single set far past the range still counts: weight is clearly too light
 const jump=way||best>=top+6?2:hit?1:0;const pair=r.load==="kg per dumbbell"?"s (one in each hand)":"";
 if(home&&ref){
  if(jump){const nx=HAVE.find(x=>x>ref);if(nx)return{t:nx+u,h:`Increase: you hit the top of the range, so move up to your ${nx} kg dumbbell${pair}. Start at the bottom of the rep range (${bot}) and build up again.${note}`};
   return{t:ref+" kg, more reps",h:`Progress the reps: you've outgrown the range, and ${MAX} kg is your heaviest dumbbell at home. Add 2 to 3 reps to every set, or lower over 3 seconds. The gym is where this one can go heavier.${note}`}}
  if(under){const lower=[...HAVE].reverse().find(x=>x<ref);return{t:(lower||ref)+u,h:`Reduce: you were below the range last time. Today use ${lower?`your ${lower} kg dumbbell${pair}`:"the same dumbbells"} and own the reps.${note}`}}
  return{t:ref+u,h:`Repeat: use the same dumbbell${pair} as last time (${ref} kg). Aim for 1 more rep on at least one set.${note}`}}
 if(jump&&ref&&kg){const t=+(as?Math.max(0,ref-step*jump):ref+step*jump).toFixed(1);
  return{t:t+u,h:`${jump===2?"Increase by two steps because you were well past the range":"Increase by one step because you reached the top of the range"}: ${as?"less assist, about ":"about "}${t}${u}. Start at the bottom of the rep range (${bot}) and build up again.`}}
 if(jump)return{t:"Make it harder",h:"Increase the difficulty today: use the next push-up level, a lighter band, a weight, or a 3-second lowering phase."};
 if(under&&ref&&kg){const t=+(as?ref+step:Math.max(0,ref-step)).toFixed(1);return{t:t+u,h:`Reduce: you were below the range last time. Use ${as?"a bit more assist":"one step lighter"} today (about ${t}${u}) and own the reps.`}}
 return{t:ref?ref+u:"Beat last time",h:`Repeat the same ${as?"assist":"weight"} as last time${ref?` (${ref}${u})`:""}. Aim for 1 more rep on at least one set.`}}
const slug=n=>"ph-"+String(n).toLowerCase().replace(/[^a-z0-9]+/g,"-");
function ownPhoto(name,img,ximg){const ph=get(slug(name));if(!ph.data)return"";const hasStd=!!((img&&IMG[img])||(ximg&&ximg.length));if(!hasStd)return ph.data;const loc=locOf(W,DAYS[DI]);return(ph.loc?ph.loc===loc:loc!=="Other gym")?ph.data:""}
function pics(img,name,ximg){const own=ownPhoto(name,img,ximg);const yt="https://www.youtube.com/results?search_query="+encodeURIComponent(name+" how to"),gi="https://www.google.com/search?tbm=isch&q="+encodeURIComponent(name+" exercise");
 if(!own&&ximg&&ximg.length)return`<div class="pics${ximg.length>1?"":" one"}">${ximg.map((u,i)=>`<div class="lb"><img src="${esc(u)}" alt="${i?"Finishing":"Starting"} position for ${esc(name)}" loading="lazy"><span>${ximg.length>1?(i?"Finish":"Start"):"Photo"}</span></div>`).join("")}</div>`;
 if(own)return`<div class="pics one"><div class="lb"><img src="${own}" alt="Your photo for ${esc(name)}"><span>Your photo${get(slug(name)).loc?" ("+esc(get(slug(name)).loc)+")":""}</span></div></div><div class="phbar"><label class="mini-btn">${icon("camera")}Change photo<input type="file" accept="image/*" data-photo="${esc(name)}" hidden></label> <button class="mini-btn" data-unphoto="${esc(name)}">Use default</button></div>`;
 if(!img||!IMG[img])return`<div class="nophoto"><div>${icon("camera")}</div><b>No free photo of this one yet</b><span>Take a photo of the machine at your gym and it will show here every time.</span><div class="phbar"><label class="mini-btn">${icon("camera")}Add a photo<input type="file" accept="image/*" data-photo="${esc(name)}" hidden></label> <a class="mini-btn" href="${gi}" target="_blank" rel="noopener">${icon("camera")}Search images</a> <a class="mini-btn" href="${yt}" target="_blank" rel="noopener">${icon("play")}Watch how</a></div></div>`;
 if(!IMG[img][1])return`<div class="pics one"><div class="lb"><img src="${IMG[img][0]}" alt="${esc(name)} equipment at the gym" loading="lazy"><span>Equipment</span></div></div>`;
 return`<div class="pics"><div class="lb"><img src="${IMG[img][0]}" alt="Starting position for ${esc(name)}" loading="lazy"><span>Start</span></div><div class="lb"><img src="${IMG[img][1]}" alt="Finishing position for ${esc(name)}" loading="lazy"><span>Finish</span></div></div>`}
const EQI={"machine":"machine","cable":"cable","barbell":"dumbbell","Smith machine":"machine","dumbbells":"dumbbell","bench":"bench","mat":"mat","loop band":"band","pull-up band":"band","bodyweight":"person","other":"plus"};
const eqIcon=eq=>{for(const k in EQI)if(eq.startsWith(k))return icon(EQI[k],"equipment-svg");return icon("dumbbell","equipment-svg")};
const fmt=d=>d.toLocaleDateString("en-GB",{weekday:"long",day:"numeric",month:"short"});
const num=v=>+(String(v||"").replace(/[^\d.]/g,""))||0;
function dayKcal(w,d){return num(get(K(w,d,"walk")).kcal)+actsOf(w,d).reduce((s,x)=>s+num(x.a.kcal),0)+num(get(`${w}-${d}-sum`).akcal)}
function dayMin(w,d){return num(get(K(w,d,"walk")).min)+actsOf(w,d).reduce((s,x)=>s+num(x.a.min),0)+num(get(`${w}-${d}-sum`).min)}
// ---------- render ----------
function render(){MEMO={};BEST=null;const wk=D.weeks[W-1],day=DAYS[DI];
 const screenTitle=TAB==="Today"?fmt(dateOf(W,DI)):TAB==="Progress"?pvTitle():TAB==="Week"?"Week "+W:"Plan and settings";
 let h=`<div class="wrap"><header class="top"><div class="brandbar"><div class="brandmark">A</div><div class="brandcopy"><b>Strength plan</b><span>12-week programme</span></div><span class="weekcount">Week ${W}<small> / 12</small></span></div><div class="nav"><button class="arrow" id="prev" aria-label="Previous ${TAB==="Today"?"day":"week"}">‹</button><div class="title"><div class="d">${screenTitle}</div><div class="w">${wk.label}</div></div><button class="arrow" id="next" aria-label="Next ${TAB==="Today"?"day":"week"}">›</button></div>`;
 if(TAB==="Today"||TAB==="Week"){h+=`<div class="strip">${DAYS.map((d,i)=>`<button class="chip ${i===DI&&TAB==="Today"?"on":""} ${dayDone(W,i)?"done":""} ${W===TW&&i===TD?"today":""}" data-di="${i}">${d}<b>${dateOf(W,i).getDate()}</b></button>`).join("")}</div>`}
 const content=TAB==="Today"?today2(wk,day):TAB==="Progress"?progressView(wk):TAB==="Week"?week(wk):planView();
 h+=`<div class="sync" id="sync" aria-live="polite"></div></header><main class="screen screen-${TAB.toLowerCase()}">${content}</main></div><nav class="tabbar" aria-label="Main">${[["Today","calendar"],["Progress","chart"],["Week","list"],["Plan","settings"]].map(([t,i])=>`<button class="${TAB===t?"on":""}" data-tab="${t}" ${TAB===t?'aria-current="page"':""}><div aria-hidden="true">${icon(i)}</div>${t}</button>`).join("")}</nav>`;
 document.getElementById("app").innerHTML=h;bind();bindAccount();document.querySelectorAll("[data-unit]").forEach(b=>b.onclick=()=>{put("cfg-unit",{v:b.dataset.unit});render()});unitPass(document.getElementById("app"));enhanceA11y();updSync()}
function card(e,r,key,lt){const P=plan2(lt,r);const _home=locOf(W,DAYS[DI])==="Home"&&!r.assist&&(r.equip.startsWith("dumbbell")||/dumbbell/i.test(r.load||""));
 const chk=esc(JSON.stringify({home:_home,have:homeDBs(),pair:r.load==="kg per dumbbell",assist:!!r.assist,prev:lt?Math.max(0,...lt.s.map(x=>num(x.kg)).filter(Boolean)):0}));const plan=setsN(e,W,r),ns=plan+(get(key).extra||0);const S=get(key).s||[];const kg=r.kg!==false;const all=S.filter(x=>x&&x.done).length>=plan;const def=String(r.reps).split(" ")[0];
 return`<div class="ex ${all?"all":""}">${pics(r.img,r.name)}<div class="body"><span class="eq">${eqIcon(r.equip)} ${esc(r.equip)}</span>${e.custom?'<span class="eq" style="background:var(--amber2)">Your exercise</span>':""}
 ${r.swap?`<div class="swap">${esc(locOf(W,DAYS[DI]))} version of: ${esc(r.swap)}</div>`:""}<div class="name">${esc(r.name)}</div>
 <div class="big"><div class="box"><b>${ns}</b><span>sets</span></div><div class="box"><b>${esc(r.reps)}</b><span>${e.unit==="secs"?"time":"reps"}</span></div><div class="box w"><b>${esc(P?P.t:r.start)}</b><span>${P?"today":"start"}</span></div></div>${/per (side|leg|arm)/.test(r.reps)?`<div class="note" style="margin:8px 0 0;padding:8px 10px;font-size:13px">🔁 <b>1 set = ${esc(r.reps.replace(/ per (side|leg|arm).*/,""))} on one ${(r.reps.match(/per (side|leg|arm)/)||[])[1]}, then the same on the other.</b> Do both sides before you tick the set, and type the number for one side.</div>`:""}
 ${e.cu?`<div class="tag del" style="display:inline-block;margin:6px 0">↩️ Missed on ${[...new Set(r.from.map(f=>D.daynames[f.split("|")[1]]))].join(" and ")}${r.add?` (${setsN(e,W,r)} sets in total)`:""}</div>`:r.add?`<div class="tag del" style="display:inline-block;margin:6px 0">↩️ + ${r.add} set${r.add>1?"s":""} from ${[...new Set(r.from.map(f=>D.daynames[f.split("|")[1]]))].join(" and ")}</div>`:""}${r.how?`<div class="tip" style="margin-bottom:4px"><b>Setup:</b> ${esc(r.how)}</div>`:""}<div class="tip">${r.how?"<b>How:</b> ":""}${esc(r.cue)}</div>${IMG[r.img]&&!ownPhoto(r.name,r.img,r.ximg)?`<label class="mini-btn" style="margin-top:6px">📷 Use my own photo<input type="file" accept="image/*" data-photo="${esc(r.name)}" hidden></label>`:""}${lt?`<div class="last">${esc(lt.txt)}</div><div class="hint">${esc(P.h)}</div>`:""}
 <div class="hdr ${kg?"":"nokg"}"><span>Set</span><span>${e.unit==="secs"?"Seconds":"Reps done"}</span>${kg?`<span>${esc(r.load||(r.assist?"kg assist":"kg used"))}</span>`:""}<span></span></div>
 ${Array.from({length:ns},(_,j)=>{const x=S[j]||{};return`<div class="setrow ${kg?"":"nokg"}"><span class="sn">${j+1}</span><input aria-label="${esc(r.name)}, set ${j+1}, ${e.unit==="secs"?"seconds":"reps done"}" inputmode="numeric" placeholder="${esc(def)}" data-k="${key}" data-j="${j}" data-f="r" value="${esc(x.r||"")}">${kg?`<input aria-label="${esc(r.name)}, set ${j+1}, ${esc(r.load||(r.assist?"kg assist":"kg used"))}" inputmode="decimal" placeholder="${P&&/^[\d.]+ kg/.test(P.t)?esc(P.t.split(" ")[0]):"kg"}" data-k="${key}" data-j="${j}" data-f="kg" data-chk="${chk}" value="${esc(x.kg||"")}">`:""}<button aria-label="${x.done?"Mark":"Mark"} ${esc(r.name)} set ${j+1} ${x.done?"not done":"done"}" aria-pressed="${!!x.done}" class="tick ${x.done?"on":""}" data-k="${key}" data-j="${j}" data-n="${plan}" data-def="${esc(def)}">${x.done?"✓":"○"}</button></div>`}).join("")}
 <div class="note" data-warn="${key}" style="display:none;margin:8px 0;padding:8px 10px;font-size:13px"></div><button class="mini-btn" data-addset="${key}">＋ Add a set</button>${e.custom?` <button class="mini-btn" data-del="${e.id}">Remove this exercise</button>`:""}</div></div>`}
const MF=[["waist","Waist"],["hips","Hips"],["arm","Arm"]];
function measCard(w){const k=`m-${w}`,M=get(k);let ch="";
 MF.forEach(([f,lab])=>{let first=null,fw=0;for(let i=1;i<=w;i++){const v=num(get(`m-${i}`)[f]);if(v){first=v;fw=i;break}}const now=num(M[f]);
  if(first!=null&&now&&fw<w){const d=+(now-first).toFixed(2);ch+=`<span>${lab}: ${d>0?"+":""}${d} in since week ${fw}</span>`}});
 return`<div class="cls"><b>📏 Measurements, week ${w}</b><div class="tip">Measure on ${D.daynames[DAYS[0]]}, or on the first day you can. Use the same tape and measure before eating if possible. Waist: at your belly button. Hips: at the widest point. Arm: the middle of the same relaxed upper arm. This card stays on Today until waist, hips and arm are filled in.</div><div class="sum">
 <div><label>Waist (in)</label><input inputmode="decimal" data-o="${k}" data-f="waist" value="${esc(M.waist||"")}"></div><div><label>Hips (in)</label><input inputmode="decimal" data-o="${k}" data-f="hips" value="${esc(M.hips||"")}"></div>
 <div><label>Arm (in)</label><input inputmode="decimal" data-o="${k}" data-f="arm" value="${esc(M.arm||"")}"></div><div><label>Weight (kg, optional)</label><input inputmode="decimal" data-o="${k}" data-f="kg" value="${esc(M.kg||"")}"></div></div>${ch?`<div class="tot">${ch}</div>`:""}</div>`}
function measTable(){const rows=[];for(let w=1;w<=12;w++){const M=get(`m-${w}`);if(M.waist||M.hips||M.arm||M.kg)rows.push(`<tr><td>${w}</td><td>${esc(M.waist||"")}</td><td>${esc(M.hips||"")}</td><td>${esc(M.arm||"")}</td><td>${esc(M.kg||"")}</td></tr>`)}
 return`<h3>Measurements</h3>`+(rows.length?`<table class="cal"><tr><th>Week</th><th>Waist</th><th>Hips</th><th>Arm</th><th>kg</th></tr>${rows.join("")}</table>`:`<p style="font-size:14px">Add them on ${D.daynames[DAYS[0]]}s (or in the Week tab). Your changes since week 1 will show here.</p>`)}
function today(wk,day){const s=D.sess[day];const ck=`${W}-${day}-class`,CL=get(ck),wkey=K(W,day,"walk"),WL=get(wkey),sk=`${W}-${day}-sum`,SM=get(sk);
 let tags=`<span class="tag">Week ${wk.ab}</span>`+(wk.type==="Deload"?`<span class="tag del">Easy week: 2 sets</span>`:"")+(wk.n===1?`<span class="tag del">Finding your weights</span>`:"")+(wk.test&&day==="Tue"?`<span class="tag test">Pull-up test today</span>`:"");
 let h=`<div class="hero"><h2>${esc(s.title)}</h2><div class="tags">${tags}</div><div class="prog"><i id="pbar"></i></div><div class="saved" id="saved"></div></div>`;
 if(W===1&&DI===0)h+=`<div class="note"><b>Day 1.</b> Your plan starts today. Go easy: stop every set with about 3 reps spare while you find your weights.</div>`;
 if(s.note)h+=`<div class="note">${esc(s.note)}</div>`;
 if(wk.test&&day==="Tue")h+=`<div class="note"><b>Pull-up test:</b> after warming up, try one unassisted pull-up. Then do your assisted sets.</div>`;
 const dogOn=dateOf(W,DI)<=DOGEND;
 h+=`<details class="cls ${WL.done?"all":""}" ${WL.done||WL.min?"open":""}><summary>${dogOn?"🐕 Dog walk":"🚶‍♀️ Walk"} (optional)</summary><div class="tip">${dogOn?"Any length counts; 40 minutes when you can.":"Log a walk whenever you get the chance."} It doesn't affect today's progress.</div>
 <div class="walkrow"><input inputmode="numeric" placeholder="minutes" data-o="${wkey}" data-f="min" value="${esc(WL.min||"")}"><input inputmode="numeric" placeholder="kcal (watch)" data-o="${wkey}" data-f="kcal" value="${esc(WL.kcal||"")}"><button class="tick ${WL.done?"on":""}" data-flag="${wkey}">${WL.done?"✓":"○"}</button></div></details>`;
 {const keys=ACTK(W,day),present=keys.filter(k=>DB[k]);const shown=present.length?present:[keys[0]];const anyOn=present.some(k=>get(k).done||get(k).type);
 const opts=sel=>(sel&&!D.acttypes.some(g=>g[1].includes(sel))?`<option selected>${esc(sel)}</option>`:"")+D.acttypes.map(g=>`<optgroup label="${esc(g[0])}">${g[1].map(c=>`<option ${sel===c?"selected":""}>${esc(c)}</option>`).join("")}</optgroup>`).join("");
 h+=`<details class="cls ${present.some(k=>get(k).done)?"all":""}" ${anyOn?"open":""}><summary>🏃‍♀️ Cardio, class or other activity</summary><div class="tip">Treadmill walks, runs, bike, classes, Fitness+ and anything else. ${esc(s.cls)}.</div>`+
 shown.map((k,i)=>{const A=get(k);return`<div style="border-top:${i?"1px solid var(--line)":"0"};padding-top:${i?"10px":"0"};margin-top:${i?"10px":"0"}">
 <div class="row"><select data-o="${k}" data-f="type"><option value="">Choose activity…</option>${opts(A.type)}</select><input placeholder="Name or details (optional)" data-o="${k}" data-f="name" value="${esc(A.name||"")}"></div>
 <div class="mode"><button class="${A.mode!=="instead"?"on":""}" data-mode="${k}|extra">As an extra</button><button class="${A.mode==="instead"?"on":""}" data-mode="${k}|instead">Instead of today's session</button></div>
 <div class="row2"><input inputmode="numeric" placeholder="minutes" data-o="${k}" data-f="min" value="${esc(A.min||"")}"><input inputmode="numeric" placeholder="kcal (watch)" data-o="${k}" data-f="kcal" value="${esc(A.kcal||"")}"><button class="tick ${A.done?"on":""}" data-flag="${k}">${A.done?"✓":"○"}</button></div></div>`}).join("")+
 (shown.length<keys.length?`<button class="mini-btn" style="margin-top:10px" data-addact="${keys[shown.length]}">＋ Add another activity</button>`:"")+`</details>`;}
 h+=carryNote(W,DI);
 {const M=get(`m-${W}`);if(DI===0||!(M.waist&&M.hips&&M.arm))h+=measCard(W);}
 const groups=listFor(W,day);
 if(!isRest(W,day)&&!anyDone(W,DI)&&!(W<TW||(W===TW&&DI<TD)))h+=`<div style="text-align:right;margin:4px 0 8px"><button class="mini-btn" data-rest="${W}-${day}-rest">😴 Can't train ${W===TW&&DI===TD?"today":"this day"}? Make it a rest day</button></div>`;
 groups.forEach(g=>{h+=`<div class="grp">${eqIcon(g.eq)} ${esc(g.eq)}${g.items.length>1?` · ${g.items.length} exercises together`:""}</div>`;g.items.forEach(({e,r})=>{h+=card(e,r,K(W,day,e.id),lastTime(W,DI,e,r.name))})});
 h+=`<details class="cls"><summary>＋ Add an exercise</summary><div class="frm"><div class="full"><label>Exercise</label><input id="cx-name" placeholder="e.g. Cable triceps pushdown"></div>
 <div><label>Equipment</label><select id="cx-eq">${D.equip.map(q=>`<option>${q}</option>`).join("")}</select></div><div><label>Start weight</label><input id="cx-start" placeholder="e.g. 10 kg"></div>
 <div><label>Sets</label><input id="cx-sets" inputmode="numeric" value="3"></div><div><label>Reps</label><input id="cx-reps" placeholder="e.g. 10 to 12"></div>
 <div class="full"><label>Notes (optional)</label><input id="cx-note" placeholder="How to do it"></div>
 <div class="full"><label><input type="checkbox" id="cx-all" style="width:auto;height:auto"> Add to every ${D.daynames[day]} (all 12 weeks)</label></div></div><button class="btn" id="cx-add" style="margin-top:10px">Add exercise</button></details>`;
 h+=`<div class="cls"><b>⌚ Apple Watch workout totals</b><div class="tip">Enter these when you finish the session.</div><div class="sum">
 <div><label>Workout minutes</label><input inputmode="numeric" data-o="${sk}" data-f="min" value="${esc(SM.min||"")}"></div><div><label>Active kcal</label><input inputmode="numeric" data-o="${sk}" data-f="akcal" value="${esc(SM.akcal||"")}"></div>
 <div><label>Total kcal</label><input inputmode="numeric" data-o="${sk}" data-f="tkcal" value="${esc(SM.tkcal||"")}"></div><div><label>Average heart rate</label><input inputmode="numeric" data-o="${sk}" data-f="hr" value="${esc(SM.hr||"")}"></div></div>
 <div class="tot"><span>Today: ${dayMin(W,day)} min</span><span>${dayKcal(W,day)} active kcal (walk + class + workout)</span></div></div>`;
 const dk=`${W}-${day}-dayw`,DW=get(dk);
 const G=goalsFor(W),ring=(v,g,u,lab,f,col)=>{const n=num(v),pc=Math.min(100,g?100*n/g:0);return`<div><label>${lab} <span style="opacity:.7">(goal ${g}${u})</span></label><input inputmode="numeric" data-o="${dk}" data-f="${f}" value="${esc(v||"")}"><div class="prog" style="margin-top:6px;height:6px"><i style="width:${pc}%;background:${col}"></i></div>${n>=g?`<div style="font-size:12px;color:${col};font-weight:700">✓ Ring closed</div>`:""}</div>`};
 h+=`<div class="cls"><b>⭕ Apple Watch rings for the whole day</b><div class="tip">Enter these at the end of the day from the Fitness app, or tap your "Log my rings" shortcut. Daily goals: Move ${G.move} kcal, Exercise ${G.ex} min, Stand ${G.stand} hours.</div><div class="sum">
 ${ring(DW.akcal,G.move," kcal","🔴 Move (active kcal)","akcal","#d9534f")}${ring(DW.exmin,G.ex," min","🟢 Exercise (minutes)","exmin","#4c9a5b")}
 ${ring(DW.stand,G.stand," h","🔵 Stand (hours)","stand","#3d7eb5")}<div><label>Steps (optional)</label><input inputmode="numeric" data-o="${dk}" data-f="steps" value="${esc(DW.steps||"")}"></div></div></div>`;
 return h+`<button class="btn" id="goNext">${W===12&&DI===6?"Plan complete 🎉":"Go to next day"}</button>`}
function week(wk){let tk=0,tm=0,da=0,dt=0,st=0,sn=0,mv=0,nm=0;const G=goalsFor(W);let cm=0,ce=0,cs=0;DAYS.forEach(d=>{const x=get(`${W}-${d}-dayw`);da+=num(x.akcal);if(num(x.akcal)){mv+=num(x.akcal);nm++}if(num(x.akcal)>=G.move)cm++;if(num(x.exmin)>=G.ex)ce++;if(num(x.stand)>=G.stand)cs++;if(num(x.steps)){st+=num(x.steps);sn++}});const missedDays=DAYS.filter((d,i)=>missed(W,i)).length;
 const rows=DAYS.map((d,i)=>{const s=D.sess[d];const[c,t]=dayStat(W,i);tk+=dayKcal(W,d);tm+=dayMin(W,d);const AC=actsOf(W,d).filter(x=>x.a.done);
  const body=`<div style="font-weight:700;margin-bottom:4px">${esc(s.title)} <span style="font-weight:400;color:var(--mute);font-size:13px">${c}/${t} · ${dayKcal(W,d)} kcal${num(get(`${W}-${d}-dayw`).akcal)?` · day ${num(get(`${W}-${d}-dayw`).akcal)}`:""}</span>${AC.map(x=>`<div class="week-activity">${icon("activity")} ${esc(x.a.type||"Activity")} ${x.a.min?x.a.min+" min":""} ${icon("check")}</div>`).join("")}</div>`+
   listFor(W,d).map(g=>g.items.map(({e,r})=>`<div class="mini">${get(slug(r.name)).data?`<img src="${get(slug(r.name)).data}" alt="">`:r.img&&IMG[r.img]?`<img src="${IMG[r.img][1]||IMG[r.img][0]}" alt="" loading="lazy">`:`<div class="ph">${eqIcon(r.equip)}</div>`}<div class="ms"><b>${esc(r.name)}</b>${setsN(e,W,r)} × ${esc(r.reps)}${doneSets(K(W,d,e.id))>=setsN(e,W,r)?" ✓":""}</div></div>`).join("")).join("");
  return`<tr data-di="${i}"><td>${d}<div style="font-weight:400;font-size:12px;color:var(--mute)">${dateOf(W,i).getDate()}</div>${dayDone(W,i)?'<div style="color:var(--teal)">✓</div>':""}</td><td>${body}</td></tr>`}).join("");
 return`<div class="hero"><h2>Week ${wk.n}</h2><div style="font-size:14px">${esc(wk.focus)}</div><div class="tot"><span>⏱️ ${weekMin(W)} of ${WKMIN} exercise minutes</span><span>${missedDays} missed or rest ${missedDays===1?"day":"days"}</span></div><div class="tot"><span>${tm} min logged</span><span>${tk} active kcal (workouts)</span></div>${nm||sn||cs||ce?`<div class="tot"><span>Rings closed: 🔴 ${cm}/7 · 🟢 ${ce}/7 · 🔵 ${cs}/7</span>${nm>=5&&mv/nm>G.move*1.15?`<span>Your Move average is ${Math.round(mv/nm)} kcal, well above the goal. Try ${Math.round(mv/nm/10)*10} on your watch.</span>`:nm>=5&&mv/nm<G.move*0.8?`<span>Your Move average is ${Math.round(mv/nm)} kcal. Set your watch to ${Math.round(mv/nm*1.05/10)*10} for now and build up.</span>`:""}<span>${sn?Math.round(st/sn).toLocaleString("en-GB")+" steps a day":""}</span></div>`:""}</div><table class="wk">${rows}</table>`+measCard(W)}
function plan(){const n=Object.keys(DB).length;
 return`<h3>Back up and sync your progress</h3><div class="cls"><div class="tip" style="margin-top:0">Your progress is already saved on this device. Sync stores a second copy in a secret GitHub gist and keeps your phone, home-screen app and laptop up to date. Anyone with your token or pairing link could access the backup, so keep both private.</div>
 ${C.token?`<p>☁️ Sync is on. ${C.last?"Last synced "+new Date(C.last).toLocaleString("en-GB",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}):""}${syncMsg&&!/Synced/.test(syncMsg)?` · <b>${esc(syncMsg)}</b>`:""}</p><p style="font-size:13px">Backup code: <b>${esc((C.gist||"none yet").slice(-6))}</b>${copies>1?` (merged ${copies} copies into one)`:""}. Your phone and laptop should show the same code. This copy is ${navigator.standalone||matchMedia("(display-mode: standalone)").matches?"the home-screen app":"a browser tab"}; each one is linked separately.</p><button class="btn" id="syncnow">Sync now</button><button class="btn alt" id="pairlink">📱 Copy a link for my other devices</button><div class="tip" id="pairmsg"></div><button class="btn alt" id="unsync">Turn off sync on this device</button>`
 :`<ol style="font-size:14px;padding-left:18px"><li>In GitHub, open <b>Settings → Developer settings → Personal access tokens → Tokens (classic)</b>.</li><li>Create a classic token called <b>Fitness plan</b>. Choose an expiry date and select only the <b>gist</b> permission.</li><li>Copy the token and paste it below. If sync is already set up elsewhere, copy the pairing link from that device instead.</li><li>Select <b>Turn on sync</b>. Updates usually reach your other linked devices within about 30 seconds.</li></ol>
 <div class="frm"><div class="full"><label for="tok">GitHub token or pairing link</label><input id="tok" placeholder="Paste token or pairing link" autocomplete="off" type="password"></div></div><button class="btn" id="connect" style="margin-top:10px">Turn on sync</button>`}
 <div class="tip">${n} items saved on this device.</div></div>
 <h3>12 weeks</h3><table class="cal"><tr><th>Week</th><th>Dates</th><th>Focus</th></tr>${D.weeks.map(w=>`<tr class="${w.n===TW?"cur":""}" data-w="${w.n}"><td>${w.n}${w.type==="Deload"?" 🟡":""}${w.test?" 🎯":""}</td><td>${w.label}</td><td>${esc(w.focus)}</td></tr>`).join("")}</table>
 <p style="font-size:13px;color:var(--mute)">🟡 easy week (2 sets) · 🎯 pull-up test week · tap a week to open it</p>
 <button class="btn alt" id="exp">⬇️ Download backup</button><label class="btn alt" style="text-align:center">⬆️ Restore from backup<input type="file" id="imp" accept=".json,application/json" style="display:none"></label><button class="btn alt" id="csv">📊 Download log as spreadsheet (CSV)</button>
 <h3>Home dumbbells</h3><p class="keepkg" style="font-size:14px">Enter the dumbbell weights available at home, separated by commas. The app will not suggest a heavier home weight than the ones listed here. 2.3 kg is 5 lb.</p><div class="row keepkg"><input aria-label="Home dumbbell weights in kilograms" data-o="cfg-homedb" data-f="v" value="${esc(get("cfg-homedb").v||"2.3, 4, 7")}" placeholder="For example, 2.3, 4, 7"></div>
 ${measTable()}
 <h3>Apple Watch ring goals</h3><table class="cal"><tr><th>🔴 Move</th><th>🟢 Exercise</th><th>🔵 Stand</th></tr><tr><td>450 kcal a day</td><td>30 min a day</td><td>10 hours a day</td></tr></table><p style="font-size:14px">The same every day for all 12 weeks.</p>
 <p style="font-size:14px">Set these on your watch (Fitness app on iPhone, your profile, Change Goals). Move counts active calories only, not the calories your body burns at rest. If the Week tab says you're well above or below the Move goal, use its suggestion.</p>
 <details><summary><b>Log my rings with one tap (Shortcuts)</b></summary><ol style="font-size:14px;padding-left:20px">
 <li>Use the "Log my rings" shortcut (signed on your Mac and AirDropped to your iPhone), or build it: Find Health Samples, Type <b>Active Calories</b>, Start Date <b>is today</b>, then Calculate Statistics <b>Sum</b>. Do the same for <b>Exercise Minutes</b> and <b>Steps</b>.</li>
 <li>Add a URL: <code>https://ai16aau.github.io/fitness-plan/#watch&amp;move=[Move]&amp;ex=[Exercise]&amp;steps=[Steps]</code>, then Open URLs.</li>
 <li>Run it at the end of the day, or set a personal Automation for 9:30pm. It fills in Move, Exercise and Steps. Type Stand in yourself. Your numbers travel after the # sign, which never leaves your phone.</li>
 <li>The shortcut opens the page in Safari. If you use the app from your home screen, turn on sync below so both copies share the numbers.</li></ol></details>
 <h3>Getting stronger</h3><ul>${D.progress.map(r=>`<li>${esc(r)}</li>`).join("")}</ul><h3>Missed a day?</h3><ul>${D.rules.map(r=>`<li>${esc(r)}</li>`).join("")}</ul>`}
function locationPicker(day){const cur=locOf(W,day),icons={"Other gym":"dumbbell","Third Space":"dumbbell","Office gym":"building","PureGym":"dumbbell","Gym Group":"run","Home":"home"};return `<section class="location-card" aria-labelledby="location-title"><div><span class="eyebrow">Training location</span><b id="location-title">Where are you working out?</b></div><div class="gyms" role="group" aria-label="Training location">${D.locs.map(n=>`<button class="${cur===n?"on":""}" data-loc="${n}" aria-pressed="${cur===n}"><span aria-hidden="true">${icon(icons[n]||"building")}</span>${n}</button>`).join("")}</div></section>`}

function card2(e,r,key,lt){const P=plan2(lt,r);const home=locOf(W,DAYS[DI])==="Home"&&!r.assist&&(r.equip.startsWith("dumbbell")||/dumbbell/i.test(r.load||""));
 const chk=esc(JSON.stringify({home,have:homeDBs(),pair:r.load==="kg per dumbbell",assist:!!r.assist,prev:lt?Math.max(0,...lt.s.map(x=>num(x.kg)).filter(Boolean)):0}));
 const target=setsN(e,W,r),count=target+(get(key).extra||0),S=get(key).s||[],kg=r.kg!==false,done=S.filter(x=>x&&x.done).length,all=done>=target,def=String(r.reps).split(" ")[0];
 const carry=e.cu?`<span class="status-pill carry">Moved from ${[...new Set(r.from.map(f=>D.daynames[f.split("|")[1]]))].join(" & ")}</span>`:r.add?`<span class="status-pill carry">+${r.add} catch-up set${r.add>1?"s":""}</span>`:"";
 const side=/per (side|leg|arm)/.test(r.reps)?`<div class="side-rule"><span>↔</span><div><b>Both sides count as one set</b><small>Complete ${esc(r.reps.replace(/ per (side|leg|arm).*/,""))} on each side, then tick it off. Type the number for one side.</small></div></div>`:"";
 return `<article class="ex exercise-card ${all?"all":""}">${pics(r.img,r.name,r.ximg)}<div class="body">
 <div class="exercise-top"><div><span class="eyebrow">${eqIcon(r.equip)} ${esc(r.equip)}</span><h3 class="name">${esc(r.name)}</h3></div><span class="completion-badge">${done}/${target}</span></div>
 <div class="prescription"><div><b>${count}</b><span>sets</span></div><div><b>${esc(r.reps)}</b><span>${e.unit==="secs"?"seconds":"reps"}</span></div><div class="accent"><b>${esc(P?P.t:r.start)}</b><span>${P?"today":"start"}</span></div></div>
 ${carry}${r.swap?`<div class="swap">Adapted for ${esc(locOf(W,DAYS[DI]))}: ${esc(r.swap)}</div>`:""}${r.alt?`<div class="swap">Swapped in for ${esc(r.alt)} <button class="link-btn" data-altback="${esc(e.bid||e.id)}">Back to ${esc(r.alt)}</button></div>`:""}${e.custom?"":`<button class="mini-btn alt-btn" data-alt="${esc(e.bid||e.id)}" aria-expanded="${ALTUI.id===(e.bid||e.id)}">⇄ ${r.alt?"Swap again":"Equipment busy or missing? Swap exercise"}</button>`}${altPanel(e,r)}${side}
 <details class="technique"><summary><span>Technique & setup</span><span aria-hidden="true">＋</span></summary><div class="technique-copy">${r.how?`<p><b>Setup</b> ${esc(r.how)}</p>`:""}<p><b>Focus</b> ${esc(r.cue)}</p>
 ${IMG[r.img]&&!ownPhoto(r.name,r.img,r.ximg)?`<label class="mini-btn">${icon("camera")}Use my own photo<input type="file" accept="image/*" data-photo="${esc(r.name)}" hidden></label>`:""}</div></details>
 ${lt?`<div class="progression"><span>Last time</span><b>${esc(lt.txt)}</b><small>${esc(P.h)}</small></div>`:""}${(B=>B?`<div class="progression best"><span>Your best so far</span><b>${esc(bestTxt(B))}</b></div>`:"")(bestFor(r.name))}
 <div class="set-grid"><div class="hdr ${kg?"":"nokg"}"><span>Set</span><span>${e.unit==="secs"?"Seconds":"Reps"}</span>${kg?`<span>${esc(r.load||(r.assist?"kg assist":"kg"))}</span>`:""}<span>Done</span></div>
 ${Array.from({length:count},(_,j)=>{const x=S[j]||{};return`<div class="setrow ${kg?"":"nokg"}"><span class="sn">${j+1}</span><input aria-label="${esc(r.name)}, set ${j+1}, ${e.unit==="secs"?"seconds":"reps done"}" inputmode="numeric" placeholder="${esc(def)}" data-k="${key}" data-j="${j}" data-f="r" value="${esc(x.r||"")}">${kg?`<input aria-label="${esc(r.name)}, set ${j+1}, ${esc(r.load||(r.assist?"kg assist":"kg used"))}" inputmode="decimal" placeholder="${P&&/^[\d.]+ kg/.test(P.t)?esc(P.t.split(" ")[0]):"kg"}" data-k="${key}" data-j="${j}" data-f="kg" data-chk="${chk}" value="${esc(x.kg||"")}">`:""}<button aria-label="${x.done?"Mark":"Mark"} ${esc(r.name)} set ${j+1} ${x.done?"not done":"done"}" aria-pressed="${!!x.done}" class="tick ${x.done?"on":""}" data-k="${key}" data-j="${j}" data-n="${target}" data-def="${esc(def)}">${x.done?"✓":"○"}</button></div>`}).join("")}
 </div><div class="note" data-warn="${key}" style="display:none"></div><div class="card-actions"><button class="mini-btn" data-addset="${key}">＋ Add set</button>${e.custom?`<button class="mini-btn danger" data-del="${e.id}">Remove</button>`:""}</div></div></article>`}

function measCard2(w){const k=`m-${w}`,M=get(k),filled=MF.filter(([f])=>M[f]).length;let changes="";
 MF.forEach(([f,lab])=>{let first=null,fw=0;for(let i=1;i<=w;i++){const v=num(get(`m-${i}`)[f]);if(v){first=v;fw=i;break}}const now=num(M[f]);if(first!=null&&now&&fw<w){const d=+(now-first).toFixed(2);changes+=`<span><b>${d>0?"+":""}${d} in</b> ${lab.toLowerCase()}</span>`}});
 return `<details class="cls checkin-card" ${filled&&filled<3?"open":""}><summary><span><span class="summary-icon">${icon("ruler")}</span><span><b>Weekly check-in</b><small>Measurements · week ${w}</small></span></span><span class="summary-state">${filled}/3 added</span></summary><div class="checkin-body"><p class="microcopy">Use the same tape and conditions each week. Waist at your belly button, hips at the widest point, arm at the middle.</p><div class="sum compact">
 <div><label>Waist (in)</label><input inputmode="decimal" data-o="${k}" data-f="waist" value="${esc(M.waist||"")}"></div><div><label>Hips (in)</label><input inputmode="decimal" data-o="${k}" data-f="hips" value="${esc(M.hips||"")}"></div><div><label>Arm (in)</label><input inputmode="decimal" data-o="${k}" data-f="arm" value="${esc(M.arm||"")}"></div><div><label>Weight (kg)</label><input inputmode="decimal" data-o="${k}" data-f="kg" value="${esc(M.kg||"")}"></div></div>${changes?`<div class="change-row">${changes}</div>`:""}</div></details>`}

function today2(wk,day){const s=D.sess[swapOf(W,day)]||D.sess[day],ck=`${W}-${day}-class`,wkey=K(W,day,"walk"),WL=get(wkey),sk=`${W}-${day}-sum`,SM=get(sk),allGroups=listFor(W,day),groups=allGroups,stats=groups.reduce((a,g)=>{g.items.forEach(({e,r})=>{const n=setsN(e,W,r);a[1]+=n;a[0]+=Math.min(n,doneSets(K(W,day,e.id)))});return a},[0,0]),pc=stats[1]?Math.round(100*stats[0]/stats[1]):0;
 let tags=`<span class="tag">Week ${wk.ab}</span>`+(wk.type==="Deload"?`<span class="tag del">Easy week</span>`:"")+(wk.n===1?`<span class="tag del">Find your weights</span>`:"")+(wk.test&&day==="Tue"?`<span class="tag test">Pull-up test</span>`:"");
 let h=`<section class="today-hero"><div class="hero-copy"><span class="eyebrow">${D.daynames[day]} session</span><h1>${esc(s.title)}</h1><div class="tags">${tags}</div><p>${esc(s.note||wk.focus)}</p></div><div class="progress-dial" style="--progress:${pc*3.6}deg"><div><b>${pc}%</b><span>${stats[0]} of ${stats[1]} sets</span></div></div><div class="prog sr-progress" role="progressbar" aria-label="Workout progress" aria-valuemin="0" aria-valuemax="100"><i id="pbar"></i></div><div class="saved" id="saved"></div></section>`;
 h+=locationPicker(day);
 {const sw=swapOf(W,day);h+=`<section class="location-card"><div><span class="eyebrow">Today's session</span><b>Want to do a different workout today?</b></div><select data-swap aria-label="Choose today's session"><option value="">${esc(D.daynames[day])}'s session: ${esc(D.sess[day].title)}</option>${DAYS.filter(x=>x!==day).map(x=>`<option value="${x}" ${sw===x?"selected":""}>${esc(D.daynames[x])}'s: ${esc(D.sess[x].title)}</option>`).join("")}</select></section>`}
 if(W===1&&DI===0)h+=`<div class="note onboarding"><b>Start light.</b> Finish every set with roughly three reps still in the tank while you learn the movements.</div>`;
 if(wk.test&&day==="Tue")h+=`<div class="note"><b>Test first:</b> after warming up, try one unassisted pull-up before your assisted sets.</div>`;
 const dogOn=dateOf(W,DI)<=DOGEND;
 h+=`<section class="quick-log"><div class="section-heading"><div><span class="eyebrow">Optional activity</span><h2>Movement beyond the workout</h2></div></div><div class="quick-grid">`+(WL.min||WL.done||WL.kcal?`<details class="cls quick-card ${WL.done?"all":""}" ${WL.done||WL.min?"open":""}><summary><span><span class="quick-icon">${icon(dogOn?"dog":"run")}</span><span><b>${dogOn?"Dog walk":"Walk"}</b><small>${WL.min?WL.min+" min logged":"Add if you went out"}</small></span></span><span class="disclosure-status">${WL.done?icon("check"):icon("plus")}</span></summary><div class="walkrow"><input inputmode="numeric" placeholder="minutes" data-o="${wkey}" data-f="min" value="${esc(WL.min||"")}"><input inputmode="numeric" placeholder="active kcal" data-o="${wkey}" data-f="kcal" value="${esc(WL.kcal||"")}"><button class="tick ${WL.done?"on":""}" data-flag="${wkey}" aria-label="Mark walk complete">${WL.done?"✓":"○"}</button></div></details>`:"");
 {const keys=ACTK(W,day),present=keys.filter(k=>DB[k]),shown=present.length?present:[keys[0]],anyOn=present.some(k=>get(k).done||get(k).type),opts=sel=>(sel&&!D.acttypes.some(g=>g[1].includes(sel))?`<option selected>${esc(sel)}</option>`:"")+D.acttypes.map(g=>`<optgroup label="${esc(g[0])}">${g[1].map(c=>`<option ${sel===c?"selected":""}>${esc(c)}</option>`).join("")}</optgroup>`).join("");
 h+=`<details class="cls quick-card ${present.some(k=>get(k).done)?"all":""}" ${anyOn?"open":""}><summary><span><span class="quick-icon">${icon("activity")}</span><span><b>Walk, cardio, sport or class</b><small>${present.length?present.length+" logged":"Dog walk, swim, archery, Fitness+…"}</small></span></span><span class="disclosure-status">${present.some(k=>get(k).done)?icon("check"):icon("plus")}</span></summary>`+shown.map((k,i)=>{const A=get(k);return`<div class="activity-entry ${i?"divided":""}"><select aria-label="Activity type" data-o="${k}" data-f="type"><option value="">Choose activity…</option>${opts(A.type)}</select><input aria-label="Activity details" placeholder="Name or details" data-o="${k}" data-f="name" value="${esc(A.name||"")}"><div class="mode"><button class="${A.mode!=="instead"?"on":""}" data-mode="${k}|extra">Extra</button><button class="${A.mode==="instead"?"on":""}" data-mode="${k}|instead">Instead</button></div><div class="row2"><input inputmode="numeric" placeholder="minutes" data-o="${k}" data-f="min" value="${esc(A.min||"")}"><input inputmode="numeric" placeholder="kcal" data-o="${k}" data-f="kcal" value="${esc(A.kcal||"")}"><button class="tick ${A.done?"on":""}" data-flag="${k}" aria-label="Mark activity complete">${A.done?"✓":"○"}</button></div></div>`}).join("")+(shown.length<keys.length?`<button class="mini-btn" data-addact="${keys[shown.length]}">${icon("plus")}Add activity</button>`:"")+`</details></div></section>`;}
 h+=carryNote(W,DI);
 {const M=get(`m-${W}`);if(DI===0||!(M.waist&&M.hips&&M.arm))h+=measCard2(W);}
 h+=`<section class="workout-section"><div class="section-heading"><div><span class="eyebrow">Main workout</span><h2>${groups.reduce((n,g)=>n+g.items.length,0)} exercises</h2></div><span class="section-count">${stats[0]}/${stats[1]} sets</span></div><div class="unit-mini keepkg" role="group" aria-label="Weight unit"><span>Weights in</span><button data-unit="kg" aria-pressed="${!isLb()}" class="${isLb()?"":"on"}">kg</button><button data-unit="lb" aria-pressed="${isLb()}" class="${isLb()?"on":""}">lb</button></div>`;
 if(!isRest(W,day)&&!anyDone(W,DI)&&!(W<TW||(W===TW&&DI<TD)))h+=`<button class="rest-link mini-btn" data-rest="${W}-${day}-rest">Make today a rest day</button>`;
 groups.forEach(g=>{h+=`<div class="group-label"><span>${eqIcon(g.eq)}</span><b>${esc(g.eq)}</b>${g.items.length>1?`<small>${g.items.length} exercises · complete together</small>`:""}</div>`;g.items.forEach(({e,r})=>{h+=card2(e,r,K(W,day,e.id),lastTime(W,DI,e,r.name))})});h+=`</section>`;
 
 h+=`<details class="cls add-exercise" id="addx" ${XS.open?"open":""}><summary>＋ Add an exercise or sport</summary><div class="xs">
 <input id="xs-q" type="search" autocomplete="off" placeholder="Search, e.g. lunge, cable curl, archery, swimming" aria-label="Search exercises and sports" value="${esc(XS.q||"")}">
 <div id="xs-res" class="xs-res" role="list"></div><div id="xs-pick"></div>
 <button class="mini-btn" id="xs-own">Can't find it? Add your own</button>
 <div id="xs-ownform" class="frm" hidden><div class="full"><label>Name</label><input id="cx-name" placeholder="e.g. Cable triceps pushdown, Archery"></div>
 <div class="full"><label>Type</label><select id="cx-kind"><option value="sets">Exercise with sets and reps</option><option value="time">Sport or activity (timed)</option></select></div>
 <div class="cxs"><label>Equipment</label><select id="cx-eq">${D.equip.map(q=>`<option>${q}</option>`).join("")}</select></div><div class="cxs"><label>Start weight</label><input id="cx-start" placeholder="e.g. 10 kg"></div>
 <div class="cxs"><label>Sets</label><input id="cx-sets" inputmode="numeric" value="3"></div><div class="cxs"><label>Reps</label><input id="cx-reps" placeholder="e.g. 10 to 12"></div>
 <div class="full cxt" hidden><label>Minutes</label><input id="cx-min" inputmode="numeric" placeholder="e.g. 45"></div>
 <div class="full cxs"><label>Notes</label><input id="cx-note" placeholder="Optional technique cue"></div>
 <div class="full cxs"><label><input type="checkbox" id="cx-all"> Add every ${D.daynames[day]}</label></div>
 <p class="full tip">After adding, tap <b>Add a photo</b> on the card to use your own picture, or <b>Search images</b> to find one online and save it to your phone first.</p>
 <button class="btn full" id="cx-add">Add</button></div></div></details>`;
 h+=`<details class="cls log-panel"><summary><span class="summary-with-icon">${icon("watch")}Workout totals</span><span>${SM.min?SM.min+" min":"Add"}</span></summary><div class="sum compact"><div><label>Minutes</label><input inputmode="numeric" data-o="${sk}" data-f="min" value="${esc(SM.min||"")}"></div><div><label>Active kcal</label><input inputmode="numeric" data-o="${sk}" data-f="akcal" value="${esc(SM.akcal||"")}"></div><div><label>Total kcal</label><input inputmode="numeric" data-o="${sk}" data-f="tkcal" value="${esc(SM.tkcal||"")}"></div><div><label>Avg heart rate</label><input inputmode="numeric" data-o="${sk}" data-f="hr" value="${esc(SM.hr||"")}"></div></div></details>`;
 const dk=`${W}-${day}-dayw`,DW=get(dk),G=goalsFor(W),ring=(v,g,u,lab,f,col)=>{const n=num(v),p=Math.min(100,g?100*n/g:0);return`<div class="ring-input"><label>${lab} <span>${g}${u}</span></label><input inputmode="numeric" data-o="${dk}" data-f="${f}" value="${esc(v||"")}"><i style="--ring:${p*3.6}deg;--ring-color:${col}"></i></div>`};
 h+=`<details class="cls log-panel"><summary><span class="summary-with-icon">${icon("rings")}Daily rings</span><span>${DW.akcal||DW.exmin||DW.stand?"Updated":"Add"}</span></summary><div class="ring-inputs">${ring(DW.akcal,G.move," kcal","Move","akcal","#ff496d")}${ring(DW.exmin,G.ex," min","Exercise","exmin","#35c98f")}${ring(DW.stand,G.stand," h","Stand","stand","#4e7cff")}<div class="ring-input"><label>Steps <span>optional</span></label><input inputmode="numeric" data-o="${dk}" data-f="steps" value="${esc(DW.steps||"")}"></div></div></details>`;
 return h+`<button class="btn next-day" id="goNext">${W===12&&DI===6?"Plan complete":"Finish and view next day"}</button>`}

// ---------- exercise and sport search ----------
let XS={},LIB=null,LIBP=null;const LIBIMG="https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@583f22e9361376e76762d4bb95129254717a6cb5/exercises/";
function loadLib(){if(LIB||LIBP)return LIBP;LIBP=fetch("lib/exercises.json").then(r=>r.json()).then(x=>{LIB=x;if(XS.open&&document.getElementById("xs-res"))xsShow(DAYS[DI])}).catch(()=>{LIBP=null});return LIBP}
function planCatalogue(){const seen={},out=[];for(const d in D.sess){const s=D.sess[d];for(const k of ["list","A","B"])for(const x of (s[k]||[]))for(const v of (x.v||[])){if(x.kind==="walk"||seen[v.name])continue;seen[v.name]=1;out.push({kind:"plan",name:v.name,equip:v.equip,img:v.img,x,v})}}return out}
function xsSearch(q){const words=q.toLowerCase().split(/\s+/).filter(Boolean);if(!words.length)return[];const hit=s=>words.every(w=>s.includes(w));const out=[];
 D.acttypes.forEach(g=>g[1].forEach(a=>{if(hit((a+" "+g[0]).toLowerCase()))out.push({kind:"sport",name:a,group:g[0]})}));
 planCatalogue().forEach(p=>{if(hit((p.name+" "+p.equip).toLowerCase()))out.push(p)});
 (LIB||[]).forEach(l=>{if(hit((l.n+" "+l.e+" "+l.m+" "+l.c).toLowerCase())&&!out.some(o=>o.name.toLowerCase()===l.n.toLowerCase()))out.push({kind:"lib",name:l.n,equip:l.e,muscle:l.m,img:l.i})});
 const st=o=>o.name.toLowerCase().startsWith(words[0])?0:1;return out.sort((a,b)=>st(a)-st(b)).slice(0,40)}
function xsThumb(o){if(o.kind==="sport")return`<span class="xs-ico">${icon("activity")}</span>`;const u=o.kind==="plan"?(IMG[o.img]||[])[0]:LIBIMG+o.img[0];return u?`<img src="${esc(u)}" alt="" loading="lazy">`:`<span class="xs-ico">${icon("camera")}</span>`}
function xsShow(day){const box=document.getElementById("xs-res");if(!box)return;const q=(XS.q||"").trim();
 if(!q){box.innerHTML=`<p class="tip">Type to search ${LIB?LIB.length+" exercises with photos":"exercises"}, every exercise in your plan, and sports and activities.</p>`;return}
 const res=xsSearch(q);XS.res=res;
 box.innerHTML=res.length?res.map((o,i)=>`<button class="xs-item" data-xs="${i}" role="listitem">${xsThumb(o)}<span><b>${esc(o.name)}</b><small>${o.kind==="sport"?esc(o.group)+" · log time":o.kind==="plan"?"In your plan · "+esc(o.equip):esc(o.equip)+(o.muscle?" · "+esc(o.muscle):"")}</small></span></button>`).join(""):`<p class="tip">Nothing found for "${esc(q)}". Try another word, or add your own below.</p>`;
 box.querySelectorAll("[data-xs]").forEach(b=>b.onclick=()=>xsPick(day,XS.res[+b.dataset.xs]))}
function xsPick(day,o){const p=document.getElementById("xs-pick");
 if(o.kind==="sport"){p.innerHTML=`<div class="xs-form"><b>${esc(o.name)}</b><label>Minutes</label><input id="xp-min" inputmode="numeric" placeholder="e.g. 45"><button class="btn" id="xp-add">Add ${esc(o.name)} to today</button></div>`;
  document.getElementById("xp-add").onclick=()=>addActivity(day,o.name,document.getElementById("xp-min").value);p.scrollIntoView({block:"nearest"});return}
 const v=o.kind==="plan"?o.v:null,ph=o.kind==="plan"?((IMG[o.img]||[])[0]||""):LIBIMG+o.img[0];const bw=/body only|bodyweight|mat|band/.test((o.equip||"").toLowerCase());
 p.innerHTML=`<div class="xs-form">${ph?`<img class="xs-big" src="${esc(ph)}" alt="${esc(o.name)}">`:""}<b>${esc(o.name)}</b>
 <div class="frm"><div><label>Sets</label><input id="xp-sets" inputmode="numeric" value="${v?(o.x.sets||3):3}"></div><div><label>Reps</label><input id="xp-reps" value="${esc(v?(v.reps||o.x.reps):"8 to 12")}"></div>
 <div class="full"><label>Start weight</label><input id="xp-start" value="${esc(v?v.start:"")}" placeholder="${bw?"Bodyweight":"e.g. 10 kg"}"></div>
 <div class="full"><label><input type="checkbox" id="xp-all"> Add every ${D.daynames[day]}</label></div></div><button class="btn" id="xp-add">Add to today</button></div>`;
 p.scrollIntoView({block:"nearest"});
 document.getElementById("xp-add").onclick=()=>{const id="cx-"+Date.now().toString(36),g=x=>document.getElementById(x);
  DB[id]={day,week:g("xp-all").checked?"all":W,name:o.name,equip:v?v.equip:(o.equip||"other"),sets:g("xp-sets").value||3,reps:g("xp-reps").value||"8 to 12",start:g("xp-start").value,
   note:v?v.cue:"",how:v?v.how:undefined,load:v?v.load:undefined,img:o.kind==="plan"?o.img:"",ximg:o.kind==="lib"?o.img.map(x=>LIBIMG+x):null,kg:v?v.kg!==false:!bw,t:now()};
  save(id);XS={};render()}}
function addActivity(day,type,min){const k=ACTK(W,day).find(x=>!DB[x]||!(get(x).type||get(x).done));if(!k){alert("You've already logged four activities today.");return}put(k,{type,mode:"extra",min:min||"",done:!!min});XS={};render();flash("Added "+type)}
// ---------- progress at day, week, month and all-time level ----------
let PV={mode:"week",m:null};
const ymKey=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0");
function posOf(d){const t=new Date(d);t.setHours(12,0,0,0);const s=new Date(start);s.setHours(12,0,0,0);const diff=Math.round((t-s)/864e5);return diff<0||diff>83?null:[Math.floor(diff/7)+1,diff%7]}
function dayInfo(w,di){const d=DAYS[di],st=scheduledDayStat(w,di);return{done:st[0],total:st[1],min:dayMin(w,d),kcal:dayKcal(w,d),acts:actsOf(w,d).filter(x=>x.a.done||x.a.min).map(x=>x.a.type||"Activity"),rest:isRest(w,d),rings:get(`${w}-${d}-dayw`)}}
function pvTabs(){return`<div class="pv-tabs" role="tablist" aria-label="Progress view">${[["day","Day"],["week","Week"],["month","Month"],["all","All time"]].map(([k,l])=>`<button role="tab" aria-selected="${PV.mode===k}" class="${PV.mode===k?"on":""}" data-pv="${k}">${l}</button>`).join("")}</div>`}
function pvTitle(){if(PV.mode==="day")return fmt(dateOf(W,DI));if(PV.mode==="month"){const[y,m]=(PV.m||ymKey(dateOf(W,DI))).split("-");return new Date(+y,+m-1,1).toLocaleDateString("en-GB",{month:"long",year:"numeric"})}if(PV.mode==="all")return"All time";return"Progress"}
function progressView(wk){return pvTabs()+(PV.mode==="day"?dayView():PV.mode==="month"?monthView():PV.mode==="all"?allView():dashboard(wk))}
function dayView(){const d=DAYS[DI],I=dayInfo(W,DI),pc=I.total?Math.round(100*I.done/I.total):0;
 const rows=listFor(W,d).flatMap(g=>g.items).map(({e,r})=>{const S=(get(K(W,d,e.id)).s||[]).filter(x=>x&&x.done);return`<div><b>${esc(r.name)}</b><small>${S.length?S.map(x=>(x.r||"?")+(x.kg?` @ ${x.kg} kg`:"")).join(", "):"Not done"}</small></div>`}).join("");
 return`<section class="dash-hero"><div><span class="eyebrow">Week ${W} · ${esc(D.sess[d].title)}</span><h1>${fmt(dateOf(W,DI))}</h1><p>${I.rest?"Rest day":I.done?`${I.done} of ${I.total} sets done`:I.total?"Nothing logged yet":"No strength session planned"}</p></div><div class="dash-score" style="--progress:${pc*3.6}deg"><div><b>${pc}%</b><span>sets</span></div></div></section>
 <section class="metric-grid">${[["clock",I.min,"minutes"],["flame",I.kcal,"active kcal"],["rings",num(I.rings.akcal)||"—","Move kcal"],["activity",I.acts.length,"activities"]].map(([ic,v,l])=>`<article class="metric-card"><span class="metric-icon">${icon(ic)}</span><div><b>${v}</b><span>${l}</span></div></article>`).join("")}</section>
 <section class="dash-panel"><div class="panel-head"><div><span class="eyebrow">What you did</span><h2>Exercises</h2></div><button class="mini-btn" data-di="${DI}">Open day</button></div><div class="bests">${rows||"<p>No exercises planned.</p>"}${I.acts.map(a=>`<div><b>${esc(a)}</b><small>Activity</small></div>`).join("")}</div></section>`}
function monthView(){const key=PV.m||ymKey(dateOf(W,DI)),[y,m]=key.split("-").map(Number),first=new Date(y,m-1,1),days=new Date(y,m,0).getDate(),lead=(first.getDay()+6)%7,T=new Date();
 let cells="",sum={days:0,sets:0,total:0,min:0,kcal:0},wks={};
 for(let i=0;i<lead;i++)cells+=`<span class="mcell empty"></span>`;
 for(let n=1;n<=days;n++){const dt=new Date(y,m-1,n),p=posOf(dt);if(!p){cells+=`<span class="mcell out"><b>${n}</b></span>`;continue}
  const I=dayInfo(p[0],p[1]),pc=I.total?I.done/I.total:(I.acts.length||I.min?1:0),future=dt>T;sum.sets+=I.done;sum.total+=I.total;sum.min+=I.min;sum.kcal+=I.kcal;if(I.done||I.acts.length||I.min)sum.days++;
  const w=wks[p[0]]=wks[p[0]]||{done:0,total:0,min:0};w.done+=I.done;w.total+=I.total;w.min+=I.min;
  cells+=`<button class="mcell ${future?"future":""} ${dt.toDateString()===T.toDateString()?"today":""}" style="--fill:${Math.round(pc*100)}%" data-pday="${p[0]}|${p[1]}" aria-label="${fmt(dt)}: ${I.done} of ${I.total} sets${I.acts.length?", "+I.acts.join(", "):""}"><b>${n}</b>${I.acts.length||I.min?"<i></i>":""}</button>`}
 const pcT=sum.total?Math.round(100*sum.sets/sum.total):0;
 return`<section class="dash-hero"><div><span class="eyebrow">Month</span><h1>${pvTitle()}</h1><p>${sum.days} active day${sum.days===1?"":"s"} so far</p></div><div class="dash-score" style="--progress:${pcT*3.6}deg"><div><b>${pcT}%</b><span>sets</span></div></div></section>
 <section class="metric-grid">${[["check",sum.sets,"sets done"],["clock",sum.min,"minutes"],["flame",sum.kcal.toLocaleString("en-GB"),"active kcal"],["activity",sum.days,"active days"]].map(([ic,v,l])=>`<article class="metric-card"><span class="metric-icon">${icon(ic)}</span><div><b>${v}</b><span>${l}</span></div></article>`).join("")}</section>
 <section class="dash-panel"><div class="panel-head"><div><span class="eyebrow">Tap a day to see it</span><h2>Calendar</h2></div></div><div class="mgrid">${["M","T","W","T","F","S","S"].map(x=>`<span class="mhead">${x}</span>`).join("")}${cells}</div><p class="panel-foot">Darker = more of that day's sets done · dot = walk, cardio or activity logged</p></section>
 <section class="dash-panel"><div class="panel-head"><div><span class="eyebrow">Tap a week to dig in</span><h2>Weeks this month</h2></div></div><div class="bests">${Object.keys(wks).map(n=>{const w=wks[n];return`<button class="wrow" data-pweek="${n}"><b>Week ${n}</b><small>${w.done} of ${w.total} sets · ${w.min} min</small><i style="--w:${w.total?Math.round(100*w.done/w.total):0}%"></i></button>`}).join("")||"<p>No plan weeks in this month.</p>"}</div></section>`}
function allView(){let tot={sets:0,total:0,min:0,days:0};const rows=D.weeks.map(wk=>{let done=0,total=0,min=0,act=0;for(let i=0;i<7;i++){const I=dayInfo(wk.n,i);done+=I.done;total+=I.total;min+=I.min;if(I.done||I.acts.length||I.min)act++}tot.sets+=done;tot.total+=total;tot.min+=min;tot.days+=act;return{n:wk.n,label:wk.label,done,total,min,act,future:dateOf(wk.n,0)>new Date()}});
 let first=null,latest=null;for(let i=1;i<=12;i++){const m=get(`m-${i}`);if(m.waist||m.hips||m.arm||m.kg){if(!first)first={...m,w:i};latest={...m,w:i}}}
 const ch=(f,u)=>first&&latest&&num(first[f])&&num(latest[f])?`${(num(latest[f])-num(first[f])>0?"+":"")+(num(latest[f])-num(first[f])).toFixed(1)}${u}`:"—";
 const maxMin=Math.max(30,...rows.map(r=>r.min));const B=Object.values(bests()).filter(b=>b.reps).sort((a,b)=>b.t<a.t?-1:1);
 return`<section class="dash-hero"><div><span class="eyebrow">The whole plan</span><h1>All time</h1><p>${tot.days} active days · ${tot.sets} sets · ${tot.min} minutes</p></div><div class="dash-score" style="--progress:${(tot.total?Math.round(100*tot.sets/tot.total):0)*3.6}deg"><div><b>${tot.total?Math.round(100*tot.sets/tot.total):0}%</b><span>of all sets</span></div></div></section>
 <section class="dash-panel chart-panel"><div class="panel-head"><div><span class="eyebrow">Week by week</span><h2>Sets completed</h2></div></div><div class="bar-chart weeks12" role="img" aria-label="Sets completed each week">${rows.map(r=>{const p=r.total?Math.round(100*r.done/r.total):0;return`<button data-pweek="${r.n}" aria-label="Week ${r.n}: ${r.done} of ${r.total} sets"><span class="bar-value">${r.future?"":p+"%"}</span><i><b style="height:${Math.max(p,p?6:0)}%"></b></i><small>${r.n}</small></button>`}).join("")}</div></section>
 <section class="dash-panel chart-panel"><div class="panel-head"><div><span class="eyebrow">Week by week</span><h2>Exercise minutes</h2></div></div><div class="line-bars weeks12">${rows.map(r=>`<button data-pweek="${r.n}" aria-label="Week ${r.n}: ${r.min} minutes"><i style="height:${Math.max(4,Math.round(100*r.min/maxMin))}%"></i><span>${r.min||""}</span><small>${r.n}</small></button>`).join("")}</div></section>
 <section class="dash-panel"><div class="panel-head"><div><span class="eyebrow">Body</span><h2>Change since week ${first?first.w:1}</h2></div></div>${latest?`<div class="body-metrics"><div><span>Waist</span><b>${latest.waist||"—"}<small> in</small></b><em>${ch("waist"," in")}</em></div><div><span>Hips</span><b>${latest.hips||"—"}<small> in</small></b><em>${ch("hips"," in")}</em></div><div><span>Arm</span><b>${latest.arm||"—"}<small> in</small></b><em>${ch("arm"," in")}</em></div></div>`:"<p>No measurements yet.</p>"}</section>
 ${B.length?`<section class="dash-panel"><div class="panel-head"><div><span class="eyebrow">All your training so far</span><h2>Personal bests</h2></div></div><div class="bests">${B.map(b=>`<div><b>${esc(b.name)}</b><small>${esc(bestTxt(b))}</small></div>`).join("")}</div></section>`:""}`}
function dashboard(wk){const goals=goalsFor(W),days=DAYS.map((d,i)=>{const sets=scheduledDayStat(W,i),rings=get(`${W}-${d}-dayw`);return{d,i,done:sets[0],total:sets[1],min:dayMin(W,d),kcal:dayKcal(W,d),rings}}),done=days.reduce((n,x)=>n+x.done,0),total=days.reduce((n,x)=>n+x.total,0),minutes=weekMin(W),kcal=days.reduce((n,x)=>n+x.kcal,0),trainingDays=days.filter(x=>x.done||x.min).length,completion=total?Math.round(100*done/total):0,maxMin=Math.max(30,...days.map(x=>x.min));
 const closed={move:days.filter(x=>num(x.rings.akcal)>=goals.move).length,ex:days.filter(x=>num(x.rings.exmin)>=goals.ex).length,stand:days.filter(x=>num(x.rings.stand)>=goals.stand).length};
 let latest=null,first=null;for(let i=1;i<=W;i++){const m=get(`m-${i}`);if(m.waist||m.hips||m.arm||m.kg){if(!first)first={...m,w:i};latest={...m,w:i}}}
 const delta=(f,u)=>latest&&first&&num(latest[f])&&num(first[f])?`${(num(latest[f])-num(first[f])>0?"+":"")+(num(latest[f])-num(first[f])).toFixed(1)}${u}`:"—";
 const nextTest=D.weeks.find(x=>x.n>=W&&x.test),nextEasy=D.weeks.find(x=>x.n>=W&&x.type==="Deload"),finish=dateOf(12,6).toLocaleDateString("en-GB",{day:"numeric",month:"short"});
 const metric=(iconName,value,label,note,color)=>`<article class="metric-card ${color}"><span class="metric-icon">${icon(iconName)}</span><div><b>${value}</b><span>${label}</span><small>${note}</small></div></article>`;
 return `<section class="dash-hero"><div><span class="eyebrow">Week ${W} · ${wk.label}</span><h1>Progress</h1><p>${esc(wk.focus)}</p></div><div class="dash-score" style="--progress:${completion*3.6}deg"><div><b>${completion}%</b><span>complete</span></div></div></section>
 <section class="metric-grid" aria-label="Progress metrics">${metric("check",done+`<small>/${total}</small>`,"sets complete",total-done+" remaining","indigo")}${metric("clock",minutes,"exercise minutes",WKMIN+" min weekly goal","mint")}${metric("flame",kcal.toLocaleString("en-GB"),"active kcal","workouts + logged activity","coral")}${metric("activity",trainingDays+`<small>/7</small>`,"active days","any workout or movement","lavender")}</section>
 <section class="dashboard-grid"><article class="dash-panel chart-panel"><div class="panel-head"><div><span class="eyebrow">Consistency</span><h2>Workout completion</h2></div><span class="legend-dot">Sets</span></div><div class="bar-chart" role="img" aria-label="Sets completed by day">${days.map(x=>{const p=x.total?Math.round(100*x.done/x.total):0;return`<button data-di="${x.i}" aria-label="${D.daynames[x.d]}: ${x.done} of ${x.total} sets"><span class="bar-value">${x.done}/${x.total}</span><i><b style="height:${Math.max(p,p?8:0)}%"></b></i><small>${x.d}</small></button>`}).join("")}</div></article>
 <article class="dash-panel chart-panel"><div class="panel-head"><div><span class="eyebrow">Movement</span><h2>Exercise minutes</h2></div><b>${minutes} min</b></div><div class="line-bars" role="img" aria-label="Exercise minutes by day">${days.map(x=>`<button data-di="${x.i}" aria-label="${D.daynames[x.d]}: ${x.min} minutes"><i style="height:${Math.max(5,Math.round(100*x.min/maxMin))}%"></i><span>${x.min||""}</span><small>${x.d}</small></button>`).join("")}</div><div class="goal-line"><span style="width:${Math.min(100,100*minutes/WKMIN)}%"></span></div><p class="panel-foot">${Math.max(0,WKMIN-minutes)} minutes to the weekly target</p></article>
 <article class="dash-panel rings-panel"><div class="panel-head"><div><span class="eyebrow">Apple Watch</span><h2>Ring streaks</h2></div><span>this week</span></div><div class="ring-viz">${[["Move",closed.move,"#ff496d"],["Exercise",closed.ex,"#35c98f"],["Stand",closed.stand,"#4e7cff"]].map(([n,v,c])=>`<div><i style="--ring:${v/7*360}deg;--ring-color:${c}"><b>${v}</b></i><span>${n}</span><small>of 7 days</small></div>`).join("")}</div></article>
 <article class="dash-panel body-panel"><div class="panel-head"><div><span class="eyebrow">Body metrics</span><h2>Change since week ${first?first.w:1}</h2></div><button data-tab="Today">Update</button></div>${latest?`<div class="body-metrics"><div><span>Waist</span><b>${latest.waist||"—"}<small> in</small></b><em>${delta("waist"," in")}</em></div><div><span>Hips</span><b>${latest.hips||"—"}<small> in</small></b><em>${delta("hips"," in")}</em></div><div><span>Weight</span><b>${latest.kg||"—"}<small> kg</small></b><em>${delta("kg"," kg")}</em></div></div>`:`<div class="empty-state"><span>${icon("ruler")}</span><b>No measurements yet</b><p>Add your first check-in to see changes here.</p><button class="mini-btn" data-tab="Today">Add measurements</button></div>`}</article>
 ${(()=>{const L=Object.values(bests()).filter(b=>b.reps).sort((a,b)=>b.t<a.t?-1:1).slice(0,12);return L.length?`<article class="dash-panel bests-panel"><div class="panel-head"><div><span class="eyebrow">All your training so far</span><h2>Personal bests</h2></div></div><div class="bests">${L.map(b=>`<div><b>${esc(b.name)}</b><small>${esc(bestTxt(b))}</small></div>`).join("")}</div></article>`:""})()}
 <article class="dash-panel milestones"><div class="panel-head"><div><span class="eyebrow">Coming up</span><h2>Programme milestones</h2></div></div><div class="timeline">${nextTest?`<div><i>${icon("target")}</i><span><b>Pull-up test</b><small>Week ${nextTest.n} · ${nextTest.label}</small></span></div>`:""}${nextEasy?`<div><i>${icon("recovery")}</i><span><b>Recovery week</b><small>Week ${nextEasy.n} · lower volume</small></span></div>`:""}<div><i>${icon("flag")}</i><span><b>Plan finish</b><small>${finish} · week 12</small></span></div></div></article></section>`}

// ---------- account: sign in with an emailed code; progress is saved to the account (Supabase) ----------
const SUPA_CFG={url:"",key:"",providers:[],app:"ayo"};// filled in once the Supabase project exists
let SB=null,SBU=null,cloudBusy=false,cloudMsg="",cloudT,ACC={step:"email",email:"",err:""};
function supaCfg(){let o={};try{o=JSON.parse((LS&&LS.getItem("supa-cfg"))||"{}")}catch(e){}return{url:o.url||SUPA_CFG.url,key:o.key||SUPA_CFG.key,providers:o.providers||SUPA_CFG.providers,app:SUPA_CFG.app}}
const supaReady=()=>{const c=supaCfg();return!!(c.url&&c.key)};
function loadSupa(){if(SB)return Promise.resolve(SB);if(!supaReady())return Promise.resolve(null);
 const make=()=>{const c=supaCfg();SB=window.supabase.createClient(c.url,c.key,{auth:{persistSession:true,storageKey:KEY+"-auth"}});
  SB.auth.onAuthStateChange((ev,s)=>{if(/access_token=|error_description=/.test(location.hash)){try{history.replaceState(null,"",location.pathname+location.search)}catch(e){}}const was=SBU&&SBU.id;SBU=s&&s.user||null;if(SBU&&SBU.id!==was){cloudSync()}if(TAB==="Plan")render();updSync()});
  return SB.auth.getSession().then(r=>{SBU=r&&r.data&&r.data.session&&r.data.session.user||null;if(/access_token=/.test(location.hash)){try{history.replaceState(null,"",location.pathname+location.search)}catch(e){}}return SB})};
 if(window.supabase)return make();
 return new Promise((res,rej)=>{const s=document.createElement("script");s.src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js";s.onload=()=>make().then(res,rej);s.onerror=rej;document.head.appendChild(s)})}
function queueCloud(){if(!SBU)return;clearTimeout(cloudT);cloudT=setTimeout(cloudSync,2500)}
async function cloudSync(){if(!SB||!SBU||cloudBusy||!navigator.onLine)return;cloudBusy=true;updSync();try{
 const app=supaCfg().app,{data,error}=await SB.from("fitness_progress").select("data").eq("user_id",SBU.id).eq("app",app).maybeSingle();if(error)throw error;
 const remote=(data&&data.data)||{};let chL=false,chR=!data;
 for(const k in remote){const r=remote[k],l=DB[k];if(r&&(!l||(r.t||"")>(l.t||""))){DB[k]=r;chL=true}}
 for(const k in DB){const r=remote[k];if(!r||(DB[k].t||"")>(r.t||""))chR=true}
 archiveOld();const moved=syncPlan();if(chL){try{LS&&LS.setItem(KEY,JSON.stringify(DB))}catch(e){}}
 if(chR){const r2=await SB.from("fitness_progress").upsert({user_id:SBU.id,app,data:DB,updated_at:new Date().toISOString()});if(r2&&r2.error)throw r2.error}
 cloudMsg="Saved to your account "+new Date().toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"});if(chL||moved)render()}
 catch(e){cloudMsg="Couldn't reach your account just now: saved on this phone"}cloudBusy=false;updSync()}
function accountPanel(){const head=`<span class="eyebrow">Account</span><h2>Sign in</h2>`;
 if(!supaReady())return`<section class="dash-panel account-panel">${head}<p>Accounts are being set up. Until then, your progress is saved on this device.</p></section>`;
 if(SBU)return`<section class="dash-panel account-panel"><span class="eyebrow">Account</span><h2>Signed in</h2><p>${esc(SBU.email||"")}</p><p class="tip">Your progress saves to your account, so it appears on any phone or computer where you sign in. ${esc(cloudMsg)}</p><div class="card-actions"><button class="mini-btn" id="acc-sync">Save now</button><button class="mini-btn danger" id="acc-out">Sign out</button></div></section>`;
 if(ACC.step==="code")return`<section class="dash-panel account-panel">${head}<p>We've emailed a 6-digit code to <b>${esc(ACC.email)}</b>. Type it here.</p><input id="acc-code" inputmode="numeric" autocomplete="one-time-code" maxlength="10" placeholder="6-digit code"><div class="card-actions"><button class="btn" id="acc-verify">Sign in</button><button class="mini-btn" id="acc-back">Use a different email</button></div>${ACC.err?`<p class="note">${esc(ACC.err)}</p>`:""}</section>`;
 return`<section class="dash-panel account-panel">${head}<p>Sign in to keep your progress safe and see it on every device.</p>${oauthBtns()}<p class="tip">${supaCfg().providers.length?"Or use any email address. No password: we email you a code.":"No password: we email you a code."}</p><input id="acc-email" type="email" autocomplete="email" placeholder="Your email address" value="${esc(ACC.email)}"><button class="btn" id="acc-send">Email me a code</button>${ACC.err?`<p class="note">${esc(ACC.err)}</p>`:""}<p class="tip">Your progress is stored in a private database that only you can read. You can sign out or ask for it to be deleted at any time.</p></section>`}
const PROV={google:["Continue with Google","Gmail or any Google account"],azure:["Continue with Microsoft","Outlook, Hotmail or Live"],apple:["Continue with Apple","Your Apple ID"]};
function oauthBtns(){const ps=supaCfg().providers.filter(p=>PROV[p]);if(!ps.length)return"";return`<div class="oauth-btns">${ps.map(p=>`<button class="oauth-btn oauth-${p}" data-oauth="${p}"><b>${PROV[p][0]}</b><small>${PROV[p][1]}</small></button>`).join("")}</div>`}
function oauthErr(){const m=/error_description=([^&]+)/.exec(location.hash+"&"+location.search);if(m){ACC.err="Sign-in didn't finish. Please try again.";try{history.replaceState(null,"",location.pathname)}catch(e){}}}
function bindAccount(){const g=x=>document.getElementById(x);
 document.querySelectorAll("[data-oauth]").forEach(b=>b.onclick=async()=>{const prov=b.dataset.oauth;ACC.err="";b.disabled=true;
  try{await loadSupa();const r=await SB.auth.signInWithOAuth({provider:prov,options:{redirectTo:location.origin+location.pathname,scopes:prov==="azure"?"email":undefined}});if(r&&r.error)throw r.error}catch(e){ACC.err="Couldn't open the sign-in page. Check your connection and try again.";b.disabled=false;render()}});
 if(g("acc-send"))g("acc-send").onclick=async()=>{const em=g("acc-email").value.trim();if(!/^\S+@\S+\.\S+$/.test(em)){ACC.err="Enter a valid email address.";render();return}ACC.email=em;ACC.err="";g("acc-send").disabled=true;
  try{await loadSupa();const r=await SB.auth.signInWithOtp({email:em,options:{shouldCreateUser:true}});if(r&&r.error)throw r.error;ACC.step="code"}catch(e){ACC.err="Couldn't send the code. Check your connection and try again."}render()};
 if(g("acc-verify"))g("acc-verify").onclick=async()=>{const code=g("acc-code").value.trim();try{const r=await SB.auth.verifyOtp({email:ACC.email,token:code,type:"email"});if(r&&r.error)throw r.error;SBU=r.data&&r.data.user||SBU;ACC={step:"email",email:"",err:""};await cloudSync()}catch(e){ACC.err="That code didn't work. Check it, or ask for a new one."}render()};
 if(g("acc-back"))g("acc-back").onclick=()=>{ACC.step="email";ACC.err="";render()};
 if(g("acc-sync"))g("acc-sync").onclick=()=>cloudSync().then(render);
 if(g("acc-out"))g("acc-out").onclick=async()=>{try{await SB.auth.signOut()}catch(e){}SBU=null;cloudMsg="";render()}}
function planView(){return unitPanel()+accountPanel()+planView0()}
function planView0(){const n=Object.keys(DB).length,syncState=C.token?`<div class="sync-state on"><span>${icon("cloud")}</span><div><b>Sync is on</b><small>${C.last?"Last synced "+new Date(C.last).toLocaleString("en-GB",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}):"Ready to sync"} · code ${esc((C.gist||"pending").slice(-6))}</small></div></div><div class="button-row"><button class="btn" id="syncnow">Sync now</button><button class="btn alt" id="pairlink">Copy pairing link</button><button class="btn alt" id="unsync">Turn off</button></div><div class="tip" id="pairmsg"></div>`:`<div class="sync-state"><span>${icon("cloud")}</span><div><b>Back up your progress</b><small>Keep your phone and laptop in sync with a private GitHub gist.</small></div></div><details class="inline-help"><summary>How to create a sync token</summary><ol><li>In GitHub, open Settings → Developer settings → Personal access tokens.</li><li>Create a classic token with only the <b>gist</b> permission.</li><li>Paste it below. You can also paste a pairing link from another device.</li></ol></details><label class="field-label" for="tok">GitHub token or pairing link</label><input class="wide-input" id="tok" placeholder="Paste token or pairing link" autocomplete="off" type="password"><button class="btn" id="connect">Turn on sync</button>`;
 return `<section class="plan-hero"><div><span class="eyebrow">Your programme</span><h1>Plan, tracking and settings</h1><p>Everything beyond the daily workout, organised in one place.</p></div><div class="plan-week"><b>${W}</b><span>current week</span></div></section>
 <section class="plan-overview"><div><span>Programme</span><b>12 weeks</b><small>${D.weeks[0].label.split(" to ")[0]} → ${D.weeks[11].label.split(" to ")[1]}</small></div><div><span>Current focus</span><b>${esc(D.weeks[W-1].type)}</b><small>${esc(D.weeks[W-1].focus)}</small></div><div><span>Saved locally</span><b>${n} entries</b><small>on this device</small></div></section>
 <section class="settings-stack"><details class="settings-panel" open><summary><span><i>${icon("cloud")}</i><span><b>Sync & backup</b><small>${C.token?"Connected":"Set up cloud backup"}</small></span></span><span>⌄</span></summary><div class="settings-body">${syncState}<div class="backup-row"><button class="mini-btn" id="exp">${icon("cloud")}Download backup</button><label class="mini-btn">${icon("history")}Restore backup<input type="file" id="imp" accept=".json,application/json" hidden></label><button class="mini-btn" id="csv">${icon("chart")}Export CSV</button></div></div></details>
 <details class="settings-panel"><summary><span><i>${icon("calendar")}</i><span><b>12-week schedule</b><small>Easy weeks, tests and focus</small></span></span><span>⌄</span></summary><div class="settings-body"><table class="cal"><tr><th>Week</th><th>Dates</th><th>Focus</th></tr>${D.weeks.map(w=>`<tr class="${w.n===TW?"cur":""}" data-w="${w.n}"><td>${w.n}${w.type==="Deload"?'<span class="week-marker">Easy</span>':""}${w.test?'<span class="week-marker">Test</span>':""}</td><td>${w.label}</td><td>${esc(w.focus)}</td></tr>`).join("")}</table></div></details>
 ${restartPanel()}
 <details class="settings-panel"><summary><span><i>${icon("ruler")}</i><span><b>Tracking & equipment</b><small>Measurements, dumbbells and rings</small></span></span><span>⌄</span></summary><div class="settings-body"><div class="setting-block"><div><b>Home dumbbells</b><small>Weights available, in kg</small></div><input aria-label="Home dumbbell weights in kilograms" data-o="cfg-homedb" data-f="v" value="${esc(get("cfg-homedb").v||"2.3, 4, 7")}" placeholder="2.3, 4, 7"></div>${measTable()}<div class="goal-cards"><div><i></i><b>450</b><span>Move kcal</span></div><div><i></i><b>30</b><span>Exercise min</span></div><div><i></i><b>10</b><span>Stand hours</span></div></div><details class="inline-help"><summary>Set up one-tap ring logging</summary><p>Use an iPhone Shortcut to read Active Calories, Exercise Minutes and Steps, then open the app’s watch link. Stand hours can be added manually.</p></details></div></details>
 <details class="settings-panel"><summary><span><i>${icon("trend")}</i><span><b>How progression works</b><small>Strength rules and missed days</small></span></span><span>⌄</span></summary><div class="settings-body"><div class="guidance-grid"><div><span class="eyebrow">Getting stronger</span><ul>${D.progress.map(r=>`<li>${esc(r)}</li>`).join("")}</ul></div><div><span class="eyebrow">Missed a day</span><ul>${D.rules.map(r=>`<li>${esc(r)}</li>`).join("")}</ul></div></div></div></details></section>`}

// ---------- restart the plan whenever you choose ----------
const longDate=d=>d.toLocaleDateString("en-GB",{weekday:"long",day:"numeric",month:"short",year:"numeric"}),todayISO=()=>ISO(new Date());
const startMin=()=>addDays(todayISO(),-6),startMax=()=>addDays(todayISO(),28);
function restartPreview(iso){const a=new Date(iso+"T12:00:00"),b=new Date(a),c=new Date(a);b.setDate(b.getDate()+6);c.setDate(c.getDate()+83);return`Week 1 runs ${longDate(a)} to ${longDate(b)}. The plan finishes on ${longDate(c)}.`}
function restartPanel(){const d=RST.date||todayISO(),a=new Date(d+"T12:00:00");
 return`<details class="settings-panel" id="restart-panel"${RST.open?" open":""}><summary><span><i>${icon("history")}</i><span><b>Restart the plan</b><small>Begin week 1 again, keeping your history</small></span></span><span>⌄</span></summary><div class="settings-body">
 <p style="font-size:14px">Need a fresh start? Choose the day week 1 begins. Everything you have logged so far becomes your "last time", so your weights and targets carry on, and weeks 1 to 12 start empty. Measurements and settings stay as they are.</p>
 <div class="tip">The plan currently started on ${longDate(start)}.</div>
 <label class="field-label" for="rs-date">Week 1 starts on</label><input class="wide-input" type="date" id="rs-date" value="${esc(d)}" min="${startMin()}" max="${startMax()}">
 <div class="tip" id="rs-prev">${restartPreview(d)}</div>
 ${RST.ask?`<div class="restart-confirm" role="group" aria-labelledby="rs-q"><b id="rs-q">Restart from ${longDate(a)}?</b><p>Your history is kept as "last time". ${C.token?"Your other devices restart too once they sync.":"Sync is off, so this only restarts this device."} Download a backup first if you want a full copy.</p><div class="button-row"><button class="btn" id="rs-yes">Yes, restart the plan</button><button class="btn alt" id="rs-no">Cancel</button></div></div>`:`<button class="btn alt" id="rs-go">Restart the plan…</button>`}
 </div></details>`}
function restartPlan(iso){if(!/^\d{4}-\d{2}-\d{2}$/.test(iso)||iso<startMin()||iso>startMax()){RST.ask=false;RST.open=true;render();alert("Choose a start date from a week ago to four weeks ahead.");return}
 DB["cfg-restart"]={start:iso,at:now()};MEMO={};archiveOld();applyPlanStart(iso);[W,DI]=todayPos();[TW,TD]=todayPos();TAB="Today";RST={open:false,ask:false,date:""};
 save("cfg-restart");render();scrollTo(0,0);flash("Plan restarted. Week 1 starts "+fmt(start))}

function go(dx){DI+=dx;if(DI>6){if(W<12){W++;DI=0}else DI=6}if(DI<0){if(W>1){W--;DI=6}else DI=0}render();scrollTo(0,0)}
function bar(){const b=document.getElementById("pbar");if(!b)return;let[c,t]=dayStat(W,DI);const visible=[...document.querySelectorAll(".workout-section .completion-badge")];if(visible.length){c=0;t=0;visible.forEach(x=>{const p=x.textContent.split("/").map(Number);c+=p[0]||0;t+=p[1]||0})}const pc=t?100*c/t:0;b.style.width=pc+"%";const p=b.closest(".prog");if(p)p.setAttribute("aria-valuenow",String(Math.round(pc)));const dial=document.querySelector(".progress-dial");if(dial){dial.style.setProperty("--progress",pc*3.6+"deg");const n=dial.querySelector("b"),s=dial.querySelector("span");if(n)n.textContent=Math.round(pc)+"%";if(s)s.textContent=c+" of "+t+" sets"}const count=document.querySelector(".section-count");if(count)count.textContent=c+"/"+t+" sets";const ch=document.querySelector(`.chip[data-di="${DI}"]`);if(ch)ch.classList.toggle("done",dayDone(W,DI))}
function setv(k,j,f,v){DB[k]=DB[k]||{};DB[k].s=DB[k].s||[];DB[k].s[j]=DB[k].s[j]||{};const x=DB[k].s[j];if(f==="kg"&&isLb()){x.kg=toKg(v);x.lb=v}else{x[f]=v;if(f==="kg")delete x.lb}save(k)}
const LBK=2.20462,DEFUNIT="kg";
const isLb=()=>((DB["cfg-unit"]&&DB["cfg-unit"].v)||DEFUNIT)==="lb";
function toKg(v){const n=num(v);return n?String(+(n/LBK).toFixed(3)):v}
function lbNum(k){const x=k*LBK;return x>=10?Math.round(x):Math.round(x*2)/2}
function lbOf(kg,raw){return raw!=null&&raw!==""?raw:(num(kg)?String(lbNum(num(kg))):kg||"")}
function lbText(t){if(!/kg|kilo/i.test(t)||/\blb\b|\bpounds?\b/.test(t))return t;
 return t.replace(/(\d+(?:\.\d+)?)(\s*(?:to|-|–|or)\s*)(\d+(?:\.\d+)?)\s*kg\b/g,(m,a,b,c)=>lbNum(+a)+b+lbNum(+c)+" lb").replace(/(\d+(?:\.\d+)?)\s*kg\b/g,(m,a)=>lbNum(+a)+" lb").replace(/\bkg\b/g,"lb").replace(/kilograms/g,"pounds").replace(/Kilograms/g,"Pounds")}
function unitPass(root){if(!root)return;if(!isLb()){root.querySelectorAll('input[data-f="kg"][data-k]').forEach(i=>{const x=((get(i.dataset.k).s||[])[+i.dataset.j])||{};if(x.lb!=null&&num(x.kg))i.value=String(+num(x.kg).toFixed(1))});root.querySelectorAll('input[data-f="kg"][data-o]').forEach(i=>{const x=get(i.dataset.o);if(x.lb!=null&&num(x.kg))i.value=String(+num(x.kg).toFixed(1))});
 const tw=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let n;while(n=tw.nextNode()){if(/\d\.\d\d+\s*kg/.test(n.nodeValue))n.nodeValue=n.nodeValue.replace(/(\d+\.\d\d+)(\s*kg)/g,(m,a,b)=>+(+a).toFixed(1)+b)}return}
 root.querySelectorAll('input[data-f="kg"]').forEach(i=>{let raw=null,kg=i.value;if(i.dataset.k){const x=((get(i.dataset.k).s||[])[+i.dataset.j])||{};raw=x.lb;kg=x.kg}else if(i.dataset.o){const x=get(i.dataset.o);raw=x.lb;kg=x.kg}i.value=lbOf(kg,raw)});
 const tw=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let n;while(n=tw.nextNode()){if(n.parentElement&&n.parentElement.closest(".keepkg,script,style"))continue;const v=lbText(n.nodeValue);if(v!==n.nodeValue)n.nodeValue=v}
 root.querySelectorAll("[aria-label],[placeholder],[title]").forEach(el=>{if(el.closest(".keepkg"))return;["aria-label","placeholder","title"].forEach(a=>{const v=el.getAttribute(a);if(v){const w=lbText(v);if(w!==v)el.setAttribute(a,w)}})})}
function unitMigrate(){if(DEFUNIT!=="lb"||DB["cfg-unitmig"])return;const t=now();
 for(const k of Object.keys(DB)){const r=DB[k];let ch=false;if(r&&Array.isArray(r.s))r.s.forEach(x=>{if(x&&x.kg!=null&&x.kg!==""&&x.lb==null&&num(x.kg)){x.lb=String(x.kg);x.kg=toKg(x.kg);ch=true}});
  if(/^m-/.test(k)&&r&&r.kg&&r.lb==null&&num(r.kg)){r.lb=String(r.kg);r.kg=toKg(r.kg);ch=true}if(ch)r.t=t}
 DB["cfg-unitmig"]={v:1,t};try{LS&&LS.setItem(KEY,JSON.stringify(DB))}catch(e){}}
unitMigrate();
function unitPanel(){const lb=isLb();return`<section class="dash-panel unit-panel keepkg"><span class="eyebrow">Weights</span><h2>Show weights in</h2><div class="unit-toggle" role="group" aria-label="Weight unit"><button data-unit="kg" aria-pressed="${!lb}" class="${lb?"":"on"}">Kilograms (kg)</button><button data-unit="lb" aria-pressed="${lb}" class="${lb?"on":""}">Pounds (lb)</button></div><p class="tip">Type weights in the unit you pick. Everything you've already logged converts automatically.</p></section>`}
function bind(){const $=id=>document.getElementById(id),Q=s=>document.querySelectorAll(s),day=DAYS[DI];
 const pvMonth=dx=>{const[y,m]=(PV.m||ymKey(dateOf(W,DI))).split("-").map(Number);const d=new Date(y,m-1+dx,1);PV.m=ymKey(d);render()};
 $("prev").onclick=()=>TAB==="Progress"&&PV.mode==="month"?pvMonth(-1):TAB==="Progress"&&PV.mode==="all"?null:(TAB==="Today"||(TAB==="Progress"&&PV.mode==="day"))?go(-1):(W>1&&(W--,render()));
 $("next").onclick=()=>TAB==="Progress"&&PV.mode==="month"?pvMonth(1):TAB==="Progress"&&PV.mode==="all"?null:(TAB==="Today"||(TAB==="Progress"&&PV.mode==="day"))?go(1):(W<12&&(W++,render()));
 Q("[data-swap]").forEach(s=>s.onchange=()=>{put(`${W}-${DAYS[DI]}-swap`,{v:s.value});render()});
 Q("[data-pv]").forEach(b=>b.onclick=()=>{PV.mode=b.dataset.pv;if(PV.mode==="month")PV.m=ymKey(dateOf(W,DI));render()});
 Q("[data-pday]").forEach(b=>b.onclick=()=>{const[w,d]=b.dataset.pday.split("|").map(Number);W=w;DI=d;PV.mode="day";render();scrollTo(0,0)});
 Q("[data-pweek]").forEach(b=>b.onclick=()=>{W=+b.dataset.pweek;PV.mode="week";render();scrollTo(0,0)});
 Q("[data-di]").forEach(b=>b.onclick=()=>{DI=+b.dataset.di;TAB="Today";render();scrollTo(0,0)});
 Q("[data-loc]").forEach(b=>b.onclick=()=>{put(`${W}-${day}-loc`,{v:b.dataset.loc});render()});
 Q("[data-tab]").forEach(b=>b.onclick=()=>{TAB=b.dataset.tab;RST.open=false;RST.ask=false;render();scrollTo(0,0)});
 Q("[data-w]").forEach(b=>b.onclick=()=>{W=+b.dataset.w;TAB="Week";render();scrollTo(0,0)});
 Q("input[data-f][data-k]").forEach(i=>i.oninput=()=>setv(i.dataset.k,+i.dataset.j,i.dataset.f,i.value));
 Q("input[data-chk]").forEach(i=>i.onchange=()=>{const w=document.querySelector(`[data-warn="${i.dataset.k}"]`),m=kgCheck(isLb()?toKg(i.value):i.value,JSON.parse(i.dataset.chk));if(isLb()&&m.fix!=null)m.fix=lbNum(m.fix);if(m.msg&&isLb())m.msg=lbText(m.msg);
  if(m.fix!=null){i.value=m.fix;setv(i.dataset.k,+i.dataset.j,"kg",String(m.fix))}if(w){w.style.display=m.msg?"block":"none";w.textContent=m.msg||""}});
 Q("[data-o]").forEach(i=>{const f=()=>{if(i.dataset.f==="kg"&&isLb())put(i.dataset.o,{kg:toKg(i.value),lb:i.value});else put(i.dataset.o,i.dataset.f==="kg"?{kg:i.value,lb:null}:{[i.dataset.f]:i.value});const tt=document.querySelector(".tot");};i.oninput=f;i.onchange=f});
 Q("[data-alt]").forEach(b=>b.onclick=()=>{ALTUI={id:ALTUI.id===b.dataset.alt?null:b.dataset.alt,q:"",c:[]};render()});
 Q("[data-altclose]").forEach(b=>b.onclick=()=>{ALTUI={id:null,q:"",c:[]};render()});
 Q("[data-altq]").forEach(i=>i.oninput=()=>{ALTUI.q=i.value;const pos=i.selectionStart;render();const n=document.querySelector("[data-altq]");if(n){n.focus();try{n.setSelectionRange(pos,pos)}catch(e){}}});
 Q("[data-altpick]").forEach(b=>b.onclick=()=>{const o=ALTUI.c[+b.dataset.altpick],id=b.dataset.altid;if(!o)return;const sc=(document.querySelector(`input[name="alt-scope-${id}"]:checked`)||{}).value||"today";
  const rec={name:o.name,img:o.img||"",ximg:o.ximg||null,equip:o.equip||"other",load:o.load||"",cue:o.cue||"",how:o.how||"",assist:!!o.assist,kg:o.kg!==false,m:o.m||"",none:false};
  if(sc==="gym"){put(`alt-${locOf(W,DAYS[DI])}-${id}`,rec);put(`${W}-${DAYS[DI]}-alt-${id}`,{name:"",none:false})}else put(`${W}-${DAYS[DI]}-alt-${id}`,rec);ALTUI={id:null,q:"",c:[]};render()});
 Q("[data-altback]").forEach(b=>b.onclick=()=>{const id=b.dataset.altback,gk=`alt-${locOf(W,DAYS[DI])}-${id}`;if(get(gk).name)put(gk,{name:""});put(`${W}-${DAYS[DI]}-alt-${id}`,{name:"",none:true});render()});
 Q("[data-flag]").forEach(b=>b.onclick=()=>{const k=b.dataset.flag;put(k,{done:!get(k).done});render()});
 Q("[data-rest]").forEach(b=>b.onclick=()=>{const k=b.dataset.rest;put(k,{v:!get(k).v});render()});
 Q("[data-skipcu]").forEach(b=>b.onclick=()=>{const k=b.dataset.skipcu;put(k,{v:!get(k).v});render()});
 Q("[data-mode]").forEach(b=>b.onclick=()=>{const[k,m]=b.dataset.mode.split("|");put(k,{mode:m});render()});
 Q("[data-addact]").forEach(b=>b.onclick=()=>{put(b.dataset.addact,{mode:"extra"});render()});
 Q(".tick[data-j]").forEach(b=>b.onclick=()=>{const k=b.dataset.k,j=+b.dataset.j;const cur=(get(k).s||[])[j]||{};const v=!cur.done;
  if(v&&!cur.r){const inp=document.querySelector(`input[data-k="${k}"][data-j="${j}"][data-f="r"]`);if(inp){inp.value=b.dataset.def;setv(k,j,"r",b.dataset.def)}}
  if(v&&!cur.kg&&j>0){const prev=(get(k).s||[])[j-1]||{};const ik=document.querySelector(`input[data-k="${k}"][data-j="${j}"][data-f="kg"]`);if(ik&&prev.kg){ik.value=prev.kg;setv(k,j,"kg",prev.kg)}}
  setv(k,j,"done",v);b.classList.toggle("on",v);b.textContent=v?"✓":"○";b.setAttribute("aria-pressed",String(v));const ex=b.closest(".ex");const nm=(ex&&ex.querySelector(".name")||{}).textContent||"exercise";b.setAttribute("aria-label",`Mark ${nm} set ${j+1} ${v?"not done":"done"}`);const finished=doneSets(k),all=finished>=+b.dataset.n;ex.classList.toggle("all",all);const badge=ex&&ex.querySelector(".completion-badge");if(badge)badge.textContent=finished+"/"+b.dataset.n;bar();
  if(v&&all){let nx=ex.nextElementSibling;while(nx&&!nx.classList.contains("ex"))nx=nx.nextElementSibling;if(nx)setTimeout(()=>nx.scrollIntoView({behavior:"smooth",block:"start"}),300)}});
 Q("[data-addset]").forEach(b=>b.onclick=()=>{const k=b.dataset.addset;const s=get(k).s||[];const id=k.split("-").slice(2).join("-");/* extra set beyond plan */DB[k]=DB[k]||{};DB[k].extra=(DB[k].extra||0)+1;save(k);render()});
 Q("[data-del]").forEach(b=>b.onclick=()=>{if(confirm("Remove this exercise?")){put(b.dataset.del,{del:true});render()}});
 if($("cx-add"))$("cx-add").onclick=()=>{const name=$("cx-name").value.trim();if(!name){alert("Give it a name first.");return}
  if($("cx-kind").value==="time"){addActivity(day,name,$("cx-min").value);return}
  const id="cx-"+Date.now().toString(36);DB[id]={day,week:$("cx-all").checked?"all":W,name,equip:$("cx-eq").value,sets:$("cx-sets").value||3,reps:$("cx-reps").value||"8 to 12",start:$("cx-start").value,note:$("cx-note").value,kg:!["mat","bodyweight"].includes($("cx-eq").value),t:now()};save(id);XS={};render()};
 if($("cx-kind"))$("cx-kind").onchange=()=>{const t=$("cx-kind").value==="time";Q(".cxs").forEach(x=>x.hidden=t);Q(".cxt").forEach(x=>x.hidden=!t)};
 if($("xs-own"))$("xs-own").onclick=()=>{const f=$("xs-ownform");f.hidden=!f.hidden;if(!f.hidden&&$("xs-q").value)$("cx-name").value=$("xs-q").value};
 if($("addx"))$("addx").ontoggle=()=>{XS.open=$("addx").open;if(XS.open)loadLib()};
 if($("xs-q")){const q=$("xs-q");let tm;q.oninput=()=>{clearTimeout(tm);tm=setTimeout(()=>{XS.q=q.value;xsShow(day)},150)};if(XS.open){loadLib();xsShow(day)}}
 Q("[data-photo]").forEach(i=>i.onchange=()=>{const f=i.files[0];if(!f)return;const img=new Image();img.onload=()=>{const c=document.createElement("canvas");const s=Math.min(1,480/Math.max(img.width,img.height));c.width=img.width*s;c.height=img.height*s;c.getContext("2d").drawImage(img,0,0,c.width,c.height);put(slug(i.dataset.photo),{data:c.toDataURL("image/jpeg",0.6),del:false,loc:locOf(W,DAYS[DI])});render()};img.src=URL.createObjectURL(f)});
 Q("[data-unphoto]").forEach(b=>b.onclick=()=>{put(slug(b.dataset.unphoto),{data:""});render()});
 if($("goNext"))$("goNext").onclick=()=>go(1);
 if($("connect"))$("connect").onclick=()=>{const t=$("tok").value.trim();if(!t){alert("Paste your token first.");return}const pr=parsePair(t);if(pr){C.token=pr.token;C.gist=pr.gist}else{C.token=t;delete C.gist}saveC();sync().then(render)};
 if($("pairlink"))$("pairlink").onclick=()=>{const link=`${location.origin}${location.pathname}#pair=${encodeURIComponent(C.token)}~${encodeURIComponent(C.gist||"")}`;const m=$("pairmsg");
  const done=()=>{m.textContent="Copied. On your phone (with the same Apple ID, Bluetooth and Wi-Fi on), paste it into the sync box in the Plan tab, or into Safari's address bar. Treat it like a password: don't post or send it to anyone."};
  (navigator.clipboard?navigator.clipboard.writeText(link).then(done):Promise.reject()).catch(()=>{m.innerHTML=`Copy this link: <input readonly value="${esc(link)}" style="width:100%" onclick="this.select()">`})};
 if($("rs-date"))$("rs-date").onchange=e=>{RST.date=e.target.value||"";RST.ask=false;RST.open=true;render()};
 if($("rs-go"))$("rs-go").onclick=()=>{RST.date=$("rs-date").value||todayISO();RST.ask=true;RST.open=true;render();const q=$("rs-q");if(q)q.scrollIntoView({block:"center"})};
 if($("rs-no"))$("rs-no").onclick=()=>{RST.ask=false;RST.open=true;render()};
 if($("rs-yes"))$("rs-yes").onclick=()=>restartPlan(RST.date||todayISO());
 if($("syncnow"))$("syncnow").onclick=()=>sync().then(render);
 if($("unsync"))$("unsync").onclick=()=>{if(confirm("Turn off sync on this device? Your progress stays on the phone and in your GitHub backup.")){C={};saveC();render()}};
 const dl=(name,txt,type)=>{const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([txt],{type}));a.download=name;document.body.appendChild(a);a.click();a.remove()};
 if($("exp"))$("exp").onclick=()=>dl(`fitness-plan-backup-${new Date().toISOString().slice(0,10)}.json`,JSON.stringify(DB),"application/json");
 if($("imp"))$("imp").onchange=e=>{const f=e.target.files[0];if(!f)return;const r=new FileReader();r.onload=()=>{try{const o=JSON.parse(r.result);if(confirm("Add this backup to the progress on this device? Newer entries win.")){for(const k in o){const v=typeof o[k]==="object"&&o[k]?o[k]:{v:o[k]};if(!v.t)v.t="2026-11-01T00:00:00.000Z";if(!DB[k]||(v.t>(DB[k].t||"")))DB[k]=v}save();render();alert("Backup restored.")}}catch(x){alert("That file isn't a backup from this app.")}};r.readAsText(f)};
 if($("csv"))$("csv").onclick=()=>{const rows=[["Week","Day","Date","Location","Exercise","Equipment","Set","Reps or seconds","kg","Done","Minutes","kcal"]];
  for(let w=1;w<=12;w++)DAYS.forEach((d,di)=>{const dt=dateOf(w,di).toISOString().slice(0,10),loc=locOf(w,d);const Wk=get(K(w,d,"walk"));if(Wk.done||Wk.min)rows.push([w,d,dt,"",dateOf(w,di)<=DOGEND?"Dog walk":"Walk","","","","",Wk.done?"Yes":"",Wk.min||"",Wk.kcal||""]);
   actsOf(w,d).forEach(({a:CL})=>{if(CL.type||CL.done)rows.push([w,d,dt,"",(CL.type||"Activity")+(CL.name?" ("+CL.name+")":"")+(CL.mode==="instead"?" [instead of session]":""),"","","","",CL.done?"Yes":"",CL.min||"",CL.kcal||""])});
   listFor(w,d).forEach(g=>g.items.forEach(({e,r})=>(get(K(w,d,e.id)).s||[]).forEach((x,j)=>{if(x)rows.push([w,d,dt,loc,r.name,r.equip,j+1,x.r||"",x.kg||"",x.done?"Yes":"","",""])})));
   const SM=get(`${w}-${d}-sum`);if(SM.min||SM.akcal)rows.push([w,d,dt,loc,"Apple Watch workout total","","","","","",SM.min||"",SM.akcal||""]);if(di===0){const M=get(`m-${w}`);if(M.waist||M.hips||M.arm)rows.push([w,d,dt,"","Measurements (in): waist "+(M.waist||"?")+", hips "+(M.hips||"?")+", arm "+(M.arm||"?")+(M.kg?", weight "+M.kg+" kg":""),"","","","","","",""])}const DW=get(`${w}-${d}-dayw`);if(DW.akcal||DW.tkcal||DW.steps)rows.push([w,d,dt,"","Apple Watch rings (Move kcal; stand "+(DW.stand||"?")+" h; steps "+(DW.steps||"?")+")","","","","","",DW.exmin||"",DW.akcal||""])});
  dl("workout-log.csv",rows.map(r=>r.map(v=>`"${String(v).replace(/"/g,'""')}"`).join(",")).join("\n"),"text/csv")};
 bar()}
function enhanceA11y(){
 document.querySelectorAll("[data-loc],[data-mode]").forEach(b=>b.setAttribute("aria-pressed",String(b.classList.contains("on"))));
 document.querySelectorAll(".chip").forEach(b=>{if(b.classList.contains("on"))b.setAttribute("aria-current","date")});
 document.querySelectorAll("[data-warn]").forEach(x=>{x.setAttribute("role","alert");x.setAttribute("aria-live","assertive")});
 document.querySelectorAll(".prog").forEach(p=>{p.setAttribute("role","progressbar");const i=p.querySelector("i"),v=i?parseFloat(i.style.width)||0:0;p.setAttribute("aria-valuemin","0");p.setAttribute("aria-valuemax","100");p.setAttribute("aria-valuenow",String(Math.round(v))) });
 document.querySelectorAll(".sum>div,.frm>div").forEach(g=>{const l=g.querySelector("label"),i=g.querySelector("input,select");if(l&&i&&!i.getAttribute("aria-label")){if(!i.id)i.id="field-"+Math.random().toString(36).slice(2);l.htmlFor=i.id}});
 document.querySelectorAll("[data-flag]").forEach(b=>{const box=b.closest("details,.cls"),summary=box&&box.querySelector("summary,b"),name=summary?summary.textContent.trim():"item";b.setAttribute("aria-pressed",String(b.classList.contains("on")));b.setAttribute("aria-label",`${b.classList.contains("on")?"Mark":"Mark"} ${name} ${b.classList.contains("on")?"not done":"done"}`)});
 document.querySelectorAll("tr[data-di],tr[data-w]").forEach(r=>{r.tabIndex=0;r.setAttribute("role","button");r.setAttribute("aria-label",r.hasAttribute("data-di")?`Open ${D.daynames[DAYS[+r.dataset.di]]}`:`Open week ${r.dataset.w}`);r.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();r.click()}}});
}
function parsePair(s){const m=String(s).match(/#pair=([^~]+)~?(.*)$/);return m?{token:decodeURIComponent(m[1]),gist:decodeURIComponent(m[2]||"")||undefined}:null}
function importPair(){const pr=parsePair(location.hash||"");if(!pr)return;C.token=pr.token;if(pr.gist)C.gist=pr.gist;else delete C.gist;saveC();TAB="Plan";history.replaceState(null,"",location.pathname+location.search);sync().then(render)}
importPair();
function importWatch(){const hsh=location.hash||"";if(!hsh.startsWith("#watch"))return;const q=new URLSearchParams(hsh.slice(6).replace(/^[?&]/,""));const[tw,td]=todayPos();const k=`${tw}-${DAYS[td]}-dayw`,o={};
 const f=(n,key)=>{const v=q.get(n);if(v!=null&&v!==""&&!isNaN(parseFloat(String(v).replace(",","."))))o[key]=String(Math.round(parseFloat(String(v).replace(",","."))))};f("move","akcal");f("ex","exmin");f("stand","stand");f("steps","steps");
 if(Object.keys(o).length){put(k,o);W=tw;DI=td;TAB="Today"}history.replaceState(null,"",location.pathname+location.search);}
addEventListener("hashchange",()=>{importPair();importWatch();render()});importWatch();
oauthErr();render();sync();loadSupa().then(()=>{if(SBU)cloudSync();updSync();if(TAB==="Plan")render()}).catch(()=>{});
