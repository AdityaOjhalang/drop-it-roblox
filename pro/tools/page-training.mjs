// The whole training with a real mouse or a finger, wrong clicks too, then Harbour House job 1 won by following the lit things. Pictures in out/train/<size>.
//   node tools/turn.mjs node tools/page-training.mjs pc|phone|side [page.html]
import { chromium } from 'playwright-core'; import { pathToFileURL } from 'node:url'; import { resolve } from 'node:path'; import {mkdirSync} from 'node:fs';
const file=resolve(process.argv[3]??'../release/drop-it-pro-tutorial.html');const mode=process.argv[2]??'pc',S={pc:[1600,900],phone:[390,796],side:[796,390]}[mode],touch=mode!=='pc',dir=`out/train/${mode}`;mkdirSync(dir,{recursive:true});
const b=await chromium.launch({channel:'chrome',args:['--enable-gpu','--ignore-gpu-blocklist','--mute-audio']});
const c=await b.newContext({viewport:{width:S[0],height:S[1]},hasTouch:touch,isMobile:touch});const p=await c.newPage();
p.on('console',m=>{if(m.type()==='error')console.log('ERR',m.text().slice(0,300))});p.on('pageerror',e=>console.log('PAGE',e.stack.slice(0,500)));
const t0=Date.now(),log=(...a)=>console.log(((Date.now()-t0)/1000).toFixed(1),...a);let n=0;const shot=async k=>p.screenshot({path:`${dir}/${String(++n).padStart(2,'0')}-${k}.jpg`,type:'jpeg',quality:85});
const id=()=>p.evaluate(()=>window.game?.school?.id),until=(s)=>p.waitForFunction(s=>window.game?.school?.id===s,s,{timeout:60000}).then(()=>log('step',s));
const cdp=await c.newCDPSession(p);
const drag=async(a,z,ms=500)=>{if(touch){await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:a[0],y:a[1]}]});for(let i=1;i<=12;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:a[0]+(z[0]-a[0])*i/12,y:a[1]+(z[1]-a[1])*i/12}]});await p.waitForTimeout(ms/12)}await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})}else{await p.mouse.move(...a);await p.mouse.down();await p.mouse.move(...z,{steps:12});await p.waitForTimeout(ms/3);await p.mouse.up()}};
const tap=async(x,y)=>touch?p.touchscreen.tap(x,y):p.mouse.click(x,y);
const press=async sel=>{const r=await p.locator(sel).filter({visible:true}).first().boundingBox();const top=await p.evaluate(([x,y,s])=>{const t=document.elementFromPoint(x,y);return t?.closest(s)?'':`${t?.tagName}#${t?.id}`},[r.x+r.width/2,r.y+r.height/2,sel]);if(top)log('COVERED',sel,top);await tap(r.x+r.width/2,r.y+r.height/2)};
await p.goto(pathToFileURL(file).href);
await p.waitForFunction(()=>window.menu?.scene==='start');await p.waitForTimeout(3500);await shot('start');
await press('#play');await until('look');await p.waitForTimeout(2600);await shot('look');
const W=S[0],H=S[1];
await drag([W*.45,H*.6],[W*.65,H*.62]);
if(touch){for(let i=0;i<=8;i++)await cdp.send('Input.dispatchTouchEvent',{type:i?'touchMove':'touchStart',touchPoints:[{x:W*.5-15-i*9,y:H*.6,id:1},{x:W*.5+15+i*9,y:H*.6,id:2}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})}else await p.mouse.wheel(0,-200);
await until('floor');await p.waitForTimeout(700);await shot('floor');
await press('#floors [data-act="floor 1"]');await p.waitForTimeout(900);await shot('floor-wrong');
await press('#floors [data-act="floor 0"]');
const col=async m=>{const q=await p.evaluate(m=>{const g=window.game,o=g.level.building().members.find(x=>x.id===m+'-0');return g.toScreen([o.pos[0],1.1,o.pos[2]])},m);await tap(q[0],q[1]);await p.waitForTimeout(260)};
await until('place');await p.waitForTimeout(800);await shot('place');await col('C2');await shot('place-wrong');for(const m of ['A1','A2','B1'])await col(m);await shot('placing');for(const m of ['B2','C1','C2'])await col(m);log('placed',await p.evaluate(()=>document.querySelector('#lesson').innerText.replace(/\n+/g,' | ')));await until('fire');await p.waitForTimeout(300);await shot('charged');
const fire=async(k)=>{await p.waitForFunction(()=>!document.querySelector('#plunger').hidden,null,{timeout:30000});await p.waitForTimeout(900);await shot(k+'-plunger');const r=await p.locator('#handle').boundingBox(),x=r.x+r.width/2,y=r.y+20;if(k==='a'){await drag([x,y],[x,y+45]);await p.waitForTimeout(500);await shot('early')}await drag([x,y],[x,y+170]);await p.waitForTimeout(700);await shot(k+'-bang');await p.waitForTimeout(2000);await shot(k+'-fall')};
await fire('a');await until('see');await p.waitForTimeout(600);await shot('see');await press('[data-school="stand"]');await until('order');await p.waitForTimeout(1500);await shot('order');await col('A1');await shot('order-wrong');log(await id());
for(const m of ['B1','B2','A1'])await col(m);await shot('ordering');for(const m of ['C1','A2','C2'])await col(m);await until('again');await p.waitForTimeout(700);await shot('again');
await fire('b');await until('done');await p.waitForTimeout(700);await shot('done');log(await p.evaluate(()=>document.querySelector('#lesson').innerText));
await press('[data-school="end"]');await p.waitForFunction(()=>window.menu.scene==='off'&&window.game?.level.id==='harbour',null,{timeout:60000});await p.waitForTimeout(3000);log('harbour, charges',await p.evaluate(()=>[window.game.state.plan.charges.length,window.game.tutor]));await shot('harbour');
// ---------------- the first job, as Marta says
const at=async t=>log('marta:',await p.evaluate(()=>document.querySelector('#hint').hidden?'-':document.querySelector('#hint').textContent),t??'');
await at();await press('[data-act="step charges"]');await p.waitForTimeout(900);await at();await shot('h-charges');
for(const m of ['C2','C3','K1','K2']){await at(m);await col(m)}await at();await shot('h-placed');
await press('[data-act="brush"]');await p.waitForTimeout(500);await at();await col('K1');await col('K2');await shot('h-ordering');
if(!touch){const q=await p.evaluate(()=>window.game.planView.toPage('C3-0'));await tap(...q)}else await col('C3');await col('C2');await p.waitForTimeout(600);await shot('h-order');log('order',await p.evaluate(()=>window.game.state.plan.charges.map(c=>c.id+' '+c.base).join(', ')));
log('on the clipboard:',await p.evaluate(()=>[...document.querySelectorAll('#steps button')].map(b=>b.textContent).join(', ')));
await p.locator('[data-act="firenow"]').scrollIntoViewIfNeeded();await press('[data-act="firenow"]');
await fire('h');await p.waitForFunction(()=>window.game.ui.step==='inspect',null,{timeout:90000});await p.waitForTimeout(3500);await shot('h-result');
log('job 1 stars',await p.evaluate(()=>window.game.ui.result.stars));
// what the win opens, the second job, and Restart
log('then:',await p.evaluate(()=>[...document.querySelectorAll('#steps button')].map(b=>b.textContent).join(', ')));
await p.evaluate(()=>document.querySelector('[data-act="change"]').click());await p.waitForTimeout(1500);await at();await shot('h-change');
await p.evaluate(()=>document.querySelector('[data-act="reset"]').click());await p.waitForTimeout(1200);await shot('h-restart');
await p.evaluate(()=>document.querySelector('[data-act="job harbour carpark"]').click());await p.waitForTimeout(1800);await shot('job2');await p.evaluate(()=>document.querySelector('[data-act="step charges"]').click());await p.waitForTimeout(1200);await shot('job2-charges');for(const m of ['A4','B4','C4','D4','E4','F4','A3','F3','K2','K1'])await p.evaluate(m=>{window.game.hand.start(m+'-0');window.game.hand.end()},m);await p.waitForTimeout(700);await shot('job2-placed');await press('[data-act="firenow"]');await fire('j2');await p.waitForFunction(()=>window.game.ui.step==='inspect',null,{timeout:90000});await p.waitForTimeout(3500);await shot('j2-result');log('job 2 stars',await p.evaluate(()=>window.game.ui.result.stars));for(const a of ['change','step charges','clearfloor']){await p.evaluate(a=>document.querySelector(`[data-act="${a}"]`).click(),a);await p.waitForTimeout(900)}log('job 2, picture',await p.evaluate(()=>[document.querySelector('canvas').width,window.game.view.stats.level]));
// every floor charged, far over budget, no order: it still fires
await p.evaluate(()=>{const q=a=>{const e=document.createElement('button');e.dataset.act=a;document.querySelector('#tray').append(e);e.click();e.remove()};for(const f of [0,1,2,3,4,5]){q('floor '+f);for(const m of window.game.level.building().members)if(m.storey===f&&m.charges){window.game.hand.start(m.id);window.game.hand.end()}}});await p.waitForTimeout(500);log('money',await p.evaluate(()=>document.querySelector('#money').innerText.replace(/\n/g,' ')));await press('#steps [data-act="step fire"]');
await fire('over');await p.waitForFunction(()=>window.game.ui.step==='inspect',null,{timeout:90000});await p.waitForTimeout(3500);await shot('over-result');log('over budget: stars',await p.evaluate(()=>window.game.ui.result.stars));
await b.close();
