const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();let fails=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fails++};const errs=[];
const ctx=async()=>{const c=await b.newContext({viewport:{width:390,height:844}});await c.clock.install({time:new Date('2026-12-13T16:00:00Z')});return c};
// Tolu: a set she typed as pounds before this release
let c=await ctx();let p=await c.newPage();p.on('pageerror',e=>errs.push(e.message));
await p.goto('http://localhost:8790/tolu/');await p.waitForTimeout(700);
const k=await p.evaluate(()=>document.querySelector('input[data-f="kg"][data-k]').dataset.k);
await p.evaluate(k=>{const d=JSON.parse(localStorage.getItem('mumplan-v1')||'{}');d[k]={s:[{r:"10",kg:"20",done:true}],t:"2026-12-13T15:30:00.000Z"};delete d['cfg-unitmig'];localStorage.setItem('mumplan-v1',JSON.stringify(d))},k);
await p.reload();await p.waitForTimeout(800);
const v0=await p.evaluate(k=>document.querySelector(`input[data-f="kg"][data-k="${k}"][data-j="0"]`).value,k);ok(v0==="20","Tolu's earlier entry still reads 20 (lb): "+v0);
const st=await p.evaluate(k=>JSON.parse(localStorage.getItem('mumplan-v1'))[k].s[0],k);ok(Math.abs(+st.kg-9.072)<0.01&&st.lb==="20","stored as 9.07 kg underneath: "+JSON.stringify(st));
const txt=await p.evaluate(()=>{const a=document.getElementById('app').cloneNode(true);a.querySelectorAll('.unit-mini,.keepkg').forEach(x=>x.remove());return a.innerText});ok(/\blb\b/.test(txt)&&!/\bkg\b/.test(txt),"Tolu's Today screen shows lb, no kg");
const inp=p.locator(`input[data-f="kg"][data-k="${k}"][data-j="1"]`);await inp.fill('15');await p.waitForTimeout(200);
const s1=await p.evaluate(k=>JSON.parse(localStorage.getItem('mumplan-v1'))[k].s[1],k);ok(Math.abs(+s1.kg-6.804)<0.01&&s1.lb==="15",'typing 15 saves 15 lb: '+JSON.stringify(s1));
await p.click('[data-tab="Plan"]');await p.click('[data-unit="kg"]');await p.click('[data-tab="Today"]');await p.waitForTimeout(300);
const v2=await p.evaluate(k=>document.querySelector(`input[data-f="kg"][data-k="${k}"][data-j="0"]`).value,k);ok(v2==="9.1",'switching to kg shows 9.1: '+v2);
await p.click('[data-tab="Plan"]');await p.click('[data-unit="lb"]');await p.click('[data-tab="Today"]');await p.waitForTimeout(300);
ok(await p.evaluate(k=>document.querySelector(`input[data-f="kg"][data-k="${k}"][data-j="0"]`).value,k)==="20",'and back to lb shows 20 again');
await p.reload();await p.waitForTimeout(700);ok(await p.evaluate(k=>JSON.parse(localStorage.getItem('mumplan-v1'))[k].s[0].lb,k)==="20",'no double conversion after reload');
await p.click('[data-tab="Progress"]');await p.waitForTimeout(300);const pt=await p.evaluate(()=>{const a=document.getElementById('app').cloneNode(true);a.querySelectorAll('.unit-mini,.keepkg').forEach(x=>x.remove());return a.innerText});ok(!/\bkg\b/.test(pt),"Tolu's Progress shows no kg");
await c.close();
// Ayo stays in kg
c=await ctx();p=await c.newPage();p.on('pageerror',e=>errs.push('AYO '+e.message));await p.goto('http://localhost:8790/');await p.waitForTimeout(700);
ok(/\bkg\b/.test(await p.innerText('#app')),'your app still shows kg by default');
await p.click('[data-tab="Plan"]');ok(/Show weights in/.test(await p.innerText('#app')),'your app has the switch too');
await p.click('[data-unit="lb"]');await p.click('[data-tab="Today"]');await p.waitForTimeout(300);const at=await p.innerText('#app');ok(/\blb\b/.test(at)&&!/\d\s*kg\b/.test(at),'switching your app to lb converts the plan weights');
const sw=await p.evaluate(()=>document.documentElement.scrollWidth);ok(sw<=390,'no sideways scrolling: '+sw);
await p.click('.unit-mini [data-unit="kg"]');await p.waitForTimeout(300);const kt=await p.innerText('#app');ok(/\d\s*kg\b/.test(kt),'kg/lb toggle on the Today screen switches back to kg');
const mini=await p.innerText('.unit-mini');ok(/kg/.test(mini)&&/lb/.test(mini),'toggle labels stay kg and lb: '+mini.replace(/\s+/g,' '));
await p.click('.unit-mini [data-unit="lb"]');await p.click('[data-tab="Plan"]');const pl=await p.innerText('.unit-panel');ok(/Kilograms \(kg\)/.test(pl)&&/Pounds \(lb\)/.test(pl),'Plan switch labels stay correct in lb mode');
ok(!errs.length,'no page errors '+errs.join('; '));console.log(fails?fails+' failed':'All unit checks passed');await b.close()})()
