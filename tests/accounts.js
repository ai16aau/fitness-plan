const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const SRV={};let fails=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fails++};
const mock=()=>{window.supabase={createClient:(u,k,o)=>{const sk='mock-sess-'+o.auth.storageKey;let cbs=[];const sess=()=>{try{return JSON.parse(localStorage.getItem(sk))}catch(e){return null}};
 return{auth:{getSession:async()=>({data:{session:sess()}}),onAuthStateChange:cb=>{cbs.push(cb);return{data:{subscription:{unsubscribe(){}}}}},signInWithOtp:async()=>({error:null}),signInWithOAuth:async({provider,options})=>{localStorage.setItem('oauth-call',JSON.stringify({provider,options}));const s={user:{id:'u-oauth-'+provider,email:provider+'user@example.com'}};localStorage.setItem(sk,JSON.stringify(s));location.assign(options.redirectTo+'#access_token=fake&token_type=bearer');return{error:null}},
  verifyOtp:async({email,token})=>{if(token!=="123456")return{error:{message:"bad"}};const s={user:{id:"u-"+email,email}};localStorage.setItem(sk,JSON.stringify(s));cbs.forEach(c=>c("SIGNED_IN",s));return{data:{user:s.user,session:s},error:null}},
  signOut:async()=>{localStorage.removeItem(sk);cbs.forEach(c=>c("SIGNED_OUT",null));return{error:null}}},
  from:t=>{const f={};const q={select(){return q},eq(c,v){f[c]=v;return q},maybeSingle:async()=>({data:await window.srvGet(f.user_id+'|'+f.app),error:null}),upsert:async row=>{await window.srvPut(row.user_id+'|'+row.app,{data:row.data});return{error:null}}};return q}}}};
 localStorage.setItem('supa-cfg',JSON.stringify({url:'https://test.supabase.co',key:'anon',providers:['google','azure','apple']}))};
async function dev(){const c=await b.newContext({viewport:{width:390,height:844}});await c.clock.install({time:new Date('2026-12-13T16:00:00Z')});
 await c.exposeFunction('srvGet',k=>SRV[k]||null);await c.exposeFunction('srvPut',(k,v)=>{SRV[k]=v});await c.addInitScript(mock);return c}
async function signIn(p,email){await p.click('[data-tab="Plan"]');await p.fill('#acc-email',email);await p.click('#acc-send');await p.waitForTimeout(200);await p.fill('#acc-code','123456');await p.click('#acc-verify');await p.waitForTimeout(500)}
const errs=[];
const A=await dev();const pa=await A.newPage();pa.on('pageerror',e=>errs.push(e.message));await pa.goto('http://localhost:8790/');await pa.waitForTimeout(800);
await pa.evaluate(()=>put('1-Sun-bike',{s:[{r:"15",done:true}]}));
await signIn(pa,'ayo@example.com');ok(/Signed in/.test(await pa.innerText('#app'))&&/ayo@example.com/.test(await pa.innerText('#app')),'device A signs in with an emailed code');
await pa.waitForTimeout(300);ok(SRV['u-ayo@example.com|ayo']&&SRV['u-ayo@example.com|ayo'].data['1-Sun-bike'],'device A progress is saved to the account');
const B=await dev();const pb=await B.newPage();pb.on('pageerror',e=>errs.push(e.message));await pb.goto('http://localhost:8790/');await pb.waitForTimeout(800);
await signIn(pb,'ayo@example.com');const got=await pb.evaluate(()=>!!DB['1-Sun-bike']);ok(got,'device B gets the same progress after signing in');
await pb.evaluate(()=>{put('1-Sun-cp',{s:[{r:"60",done:true}]})});await pb.waitForTimeout(3200);await pa.evaluate(()=>cloudSync());await pa.waitForTimeout(400);
ok(await pa.evaluate(()=>!!DB['1-Sun-cp']),'a set logged on device B reaches device A');
const pt=await A.newPage();pt.on('pageerror',e=>errs.push('TOLU '+e.message));await pt.goto('http://localhost:8790/tolu/');await pt.waitForTimeout(800);
await signIn(pt,'tolu@example.com');ok(SRV['u-tolu@example.com|tolu']&&!SRV['u-tolu@example.com|tolu'].data['1-Sun-bike'],"Tolu's account and data are separate from Ayo's");
ok(await pt.evaluate(()=>!DB['1-Sun-bike']),"Tolu's app on the same phone never sees Ayo's sets");
await pa.click('#acc-out');await pa.waitForTimeout(200);ok(/Email me a code/.test(await pa.innerText('#app')),'sign out works');
const C=await dev();const pc=await C.newPage();pc.on('pageerror',e=>errs.push('OAUTH '+e.message));await pc.goto('http://localhost:8790/');await pc.waitForTimeout(800);await pc.click('[data-tab="Plan"]');
const txt=await pc.innerText('#app');ok(/Continue with Google/.test(txt)&&/Continue with Microsoft/.test(txt)&&/Continue with Apple/.test(txt),'Google, Microsoft and Apple buttons show');
await pc.click('[data-oauth="google"]');await pc.waitForTimeout(1500);const call=await pc.evaluate(()=>JSON.parse(localStorage.getItem('oauth-call')));
ok(call.provider==='google'&&call.options.redirectTo==='http://localhost:8790/','Google sign-in returns to the app');
await pc.click('[data-tab="Plan"]');await pc.waitForTimeout(300);await pc.reload();await pc.waitForTimeout(1000);await pc.click('[data-tab="Plan"]');ok(/Signed in/.test(await pc.innerText('#app'))&&!/access_token/.test(pc.url()),'signed in after returning, token removed from address bar');
const pt2=await C.newPage();await pt2.goto('http://localhost:8790/tolu/');await pt2.waitForTimeout(800);await pt2.click('[data-tab="Plan"]');ok(/Continue with Microsoft/.test(await pt2.innerText('#app')),"Tolu's app has the same buttons");
await pt2.click('[data-oauth="azure"]');await pt2.waitForTimeout(1500);const c2=await pt2.evaluate(()=>JSON.parse(localStorage.getItem('oauth-call')));ok(c2.provider==='azure'&&c2.options.redirectTo==='http://localhost:8790/tolu/'&&c2.options.scopes==='email',"Microsoft sign-in returns to Tolu's app");
ok(!errs.length,'no page errors '+errs.join('; '));console.log(fails?fails+' failed':'All account checks passed');await b.close()})()
