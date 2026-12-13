const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();let fails=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)fails++};const errs=[];
const c=await b.newContext({viewport:{width:390,height:844}});await c.clock.install({time:new Date('2026-12-13T16:00:00Z')});const p=await c.newPage();p.on('pageerror',e=>errs.push(e.message));
await p.goto('http://localhost:8790/');await p.waitForTimeout(900);
const card=n=>p.locator('.exercise-card',{hasText:n}).first();
const pullName=await p.evaluate(()=>{const c=[...document.querySelectorAll('.exercise-card')].find(x=>/pull-up/i.test(x.querySelector('.name').innerText));return c&&c.querySelector('.name').innerText});
ok(!!pullName,'today has a pull-up exercise: '+pullName);
await card(pullName).locator('[data-alt]').click();await p.waitForTimeout(1500);
const names=await p.locator('.alt-item b').allInnerTexts();ok(names.some(n=>/pulldown/i.test(n)),'alternatives include a lat pulldown ('+names.length+' options): '+names.slice(0,6).join(', '));
const imgs=await p.locator('.alt-item img').count();ok(imgs>3,'alternatives show photos: '+imgs);
await p.fill('[data-altq]','pulldown');await p.waitForTimeout(300);const f=await p.locator('.alt-item b').allInnerTexts();ok(f.length&&f.every(n=>/pulldown/i.test(n)),'filter narrows the list: '+f.join(', '));
const pick=f.find(n=>/wide-grip lat pulldown/i.test(n))||f[0];
await p.locator('.alt-item',{hasText:pick}).first().click();await p.waitForTimeout(400);
ok(await card(pick).count()>0,'card now shows '+pick);
const ctext=await card(pick).innerText();ok(new RegExp('Swapped in for').test(ctext),'card says what it replaced');
const ph=await card(pick).locator('.pics img').count();ok(ph>0,'swapped exercise has a photo');
const kgIn=card(pick).locator('input[data-f="kg"]').first();await kgIn.fill('30');const rIn=card(pick).locator('input[data-f="r"]').first();if(await rIn.count())await rIn.fill('10');await p.waitForTimeout(300);
await p.click('[data-tab="Progress"]');await p.waitForTimeout(300);const pr=await p.innerText('#app');ok(new RegExp(pick.split(' ')[0],'i').test(pr),'personal bests record the swapped exercise under its own name');
await p.click('[data-tab="Today"]');await p.waitForTimeout(300);
// tomorrow-style check: a different day stays on the original (just today)
await p.evaluate(()=>{DI=(DI+4)%7;render()});await p.waitForTimeout(300);const thu=await p.innerText('#app');ok(!/Swapped in for/.test(thu),'"just today" does not affect other days');
await p.evaluate(()=>{DI=0;render()});await p.waitForTimeout(300);
await card(pick).locator('[data-altback]').click();await p.waitForTimeout(300);ok(await card(pullName).count()>0,'back button restores '+pullName);
// always at this gym
await card(pullName).locator('[data-alt]').click();await p.waitForTimeout(500);await p.check('input[value="gym"]');await p.locator('.alt-item',{hasText:/pulldown/i}).first().click();await p.waitForTimeout(300);
await p.evaluate(()=>{DI=4;put(`${W}-Thu-loc`,{v:"Other gym"});render()});await p.waitForTimeout(300);const t2=await p.innerText('#app');ok(/Swapped in for/.test(t2),'"every time at this gym" applies on other days at the same gym');
const sw=await p.evaluate(()=>document.documentElement.scrollWidth);ok(sw<=390,'no sideways scrolling: '+sw);
// Tolu
const q=await c.newPage();q.on('pageerror',e=>errs.push('TOLU '+e.message));await q.goto('http://localhost:8790/tolu/');await q.waitForTimeout(800);
await q.locator('.exercise-card [data-alt]').first().click();await q.waitForTimeout(1500);ok(await q.locator('.alt-item').count()>2,"Tolu's app offers swaps too");
ok(!errs.length,'no page errors '+errs.join('; '));console.log(fails?fails+' failed':'All swap checks passed');await b.close()})()
