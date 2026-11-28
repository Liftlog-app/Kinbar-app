// End week / Undo (Nheil, 2026-11-28): one button ends the current week and starts the next, and every tab agrees on the week.
// It needs two taps, and Undo reopens the week. Old data (no endW) keeps working.
const {JSDOM}=require('jsdom');
const html=require('fs').readFileSync(require('path').join(__dirname,'..','src','index.html'),'utf8');const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const ok=(c,m)=>{if(!c)throw new Error('FAILED: '+m);console.log('ok  ',m)};
const sess=(date,s,W)=>({date,W,wk:W,s,ex:{'Bench press':[{w:135,r:8}]},updated:1,start:1,end:2,dur:50});
function boot(seed,now){
  return new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://x.test/',beforeParse(w){const RD=w.Date;class FD extends RD{constructor(...a){if(a.length)super(...a);else super(FD.now())}static now(){return w.__now||new RD(now).getTime()}};w.Date=FD;w.ResizeObserver=class{observe(){}disconnect(){}};w.scrollTo=()=>{};w.localStorage.setItem('liftlog.v1',JSON.stringify(seed));w.__e=[];w.addEventListener('error',e=>w.__e.push(e.message))}}).window;
}
const store=w=>JSON.parse(w.localStorage.getItem('liftlog.v1'));
const blockCard=d=>{const c=[...d.querySelectorAll('.hcard')].find(x=>x.querySelector('.bar15'));return c?c.textContent:''};
const ringWk=d=>{const t=d.querySelector('.pring .prn tspan');return t?t.textContent:''};
(async()=>{
 // Week 1 only partly done (2 of 6), today is Fri of calendar week 1.
 const seed={profile:{start:'2026-11-23',unit:'lb',ready:{date:'2026-11-27',sl:4,so:4,en:4}},sessions:{'2026-11-23_pushA':sess('2026-11-23','pushA',1),'2026-11-24_pullA':sess('2026-11-24','pullA',1)}};
 const w=boot(seed,'2026-11-27T17:00:00'),d=w.document;w.__now=new w.Date('2026-11-27T17:00:00').getTime();await sleep(300);
 const home=async()=>{d.querySelector('[data-tab=home]').click();await sleep(30)};
 const program=async()=>{d.querySelector('[data-tab=program]').click();await sleep(30)};
 await home();
 ok(/Week 1 of 15/.test(blockCard(d)),'starts on Week 1');
 let b=d.querySelector('[data-wkend]');ok(b&&/End Week 1/.test(b.textContent)&&/start Week 2/.test(b.textContent),'Home shows "End Week 1 → start Week 2"');
 // first tap only arms
 b.click();await sleep(30);
 ok(/Week 1 of 15/.test(blockCard(d)),'one tap does not end the week');
 b=d.querySelector('[data-wkend]');ok(/Tap again/.test(b.textContent),'button asks for a second tap');
 b.click();await sleep(60);
 ok(/Week 2 of 15/.test(blockCard(d)),'after confirming, Home says Week 2 of 15');
 ok(/Week 2/.test(d.querySelector('.hero .eyebrow').textContent),'Home next-workout card is Week 2');
 ok(JSON.stringify(store(w).profile.endW)==='[1]','profile.endW saved as [1]');
 ok(/Week 1 ended/.test(d.querySelector('.ewmsg').textContent),'confirmation message shown');
 ok(d.querySelector('[data-wkundo="1"]'),'Undo button shown');
 await program();
 ok(ringWk(d)==='2','Program tab ring says Week 2');
 ok(d.querySelector('[data-ptl="2"]').classList.contains('now'),'Program timeline marks Week 2 as now');
 ok(d.querySelector('[data-ptl="1"] small').textContent==='✓','Program timeline marks Week 1 done');
 d.querySelector('[data-tab=today]').click();await sleep(30);
 ok(/Week 2/.test(d.querySelector('.head').textContent),'Workout tab is on Week 2: '+d.querySelector('.head').textContent.replace(/\s+/g,' ').slice(0,80));
 ok(d.querySelector('[data-wstart]'),'Workout tab can start a Week 2 workout');
 // a Week 2 workout gets tagged to Week 2
 d.querySelector('[data-wstart]').click();await sleep(40);
 const live=Object.values(store(w).sessions).find(x=>x.live);ok(live&&live.pw===2,'started workout is tagged Week 2');
 await home();ok(!d.querySelector('[data-wkend]')&&/Finish your workout/.test(d.querySelector('.ew').textContent),'End week is blocked while a workout is in progress');
 // remove the live session so we can test undo cleanly
 { const s=store(w);for(const k in s.sessions)if(s.sessions[k].live)delete s.sessions[k]; }
 // undo from the Program tab
 const w2=boot(Object.assign({},store(w),{sessions:seed.sessions}),'2026-11-27T17:00:00'),d2=w2.document;w2.__now=new w2.Date('2026-11-27T17:00:00').getTime();await sleep(300);
 d2.querySelector('[data-tab=program]').click();await sleep(30);
 ok(ringWk(d2)==='2','reloaded app still on Week 2 (saved)');
 d2.querySelector('[data-wkundo="1"]').click();await sleep(60);
 ok(ringWk(d2)==='1','Undo puts the Program tab back on Week 1');
 ok(JSON.stringify(store(w2).profile.endW)==='[]','endW cleared');
 d2.querySelector('[data-tab=home]').click();await sleep(30);
 ok(/Week 1 of 15/.test(blockCard(d2)),'Home back on Week 1');
 ok(!d2.querySelector('[data-wkundo]'),'no Undo left after reopening');
 // old data without endW: unchanged behaviour, Week 1 complete -> Week 2 everywhere
 const s3={};['pushA','pullA','legsA','pushB','pullB','legsB'].forEach((k,i)=>{const dt='2026-11-2'+(3+Math.floor(i/2));s3[dt+'_'+k]=sess(dt,k,1)});
 const w3=boot({profile:{start:'2026-11-23',unit:'lb',ready:{date:'2026-11-27',sl:4,so:4,en:4}},sessions:s3},'2026-11-27T17:00:00'),d3=w3.document;w3.__now=new w3.Date('2026-11-27T17:00:00').getTime();await sleep(300);
 d3.querySelector('[data-tab=program]').click();await sleep(30);
 ok(ringWk(d3)==='2','Program tab follows a finished Week 1 to Week 2 (was stuck on calendar Week 1)');
 d3.querySelector('[data-tab=home]').click();await sleep(30);
 ok(/Week 2 of 15/.test(blockCard(d3)),'Home also Week 2');
 for(const x of [w,w2,w3])if(x.__e.length)throw new Error('page errors: '+x.__e.join(' | '));
 console.log('errors',[]);process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
