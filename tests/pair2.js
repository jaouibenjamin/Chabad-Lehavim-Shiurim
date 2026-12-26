// Two people on two separate browsers, against the local stand-in for the server.
// Dana posts a request on one device; Yoav finds it on another, asks, Dana approves, and only then each sees the
// other's phone. A third visitor watches throughout and must never see a phone. Then cancelling and removing.
const {JSDOM}=require('jsdom');const fs=require('fs'),path=require('path');
const {serve,sql,rpc}=require('./srv.js');
const dir=process.argv[2]||path.join(__dirname,'..'),PORT=54329;
let n=0,fails=0;const ok=(c,t)=>{n++;if(!c){fails++;console.log('FAIL',t)}};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function open(noBoard){
  let html=fs.readFileSync(path.join(dir,'index.html'),'utf8').replace(/<link[^>]*>/g,'');
  html=html.replace(/<script (defer )?src="([^"?]+)[^"]*"><\/script>/g,(m,d,f)=>'<script>'+(f==='config.js'
    ?"window.SHIURIM_CONFIG={url:'http://127.0.0.1:"+PORT+"',key:'local-test',demoHints:true,pairing:true};"
    :fs.readFileSync(path.join(dir,f),'utf8'))+'</script>');
  const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://example.test/',
    beforeParse(w){w.fetch=(u,o)=>noBoard&&/pair_board/.test(String(u))?Promise.reject(new Error('offline')):fetch(u,o);if(!w.crypto||!w.crypto.getRandomValues)Object.defineProperty(w,'crypto',{value:require('crypto').webcrypto});w.scrollTo=()=>{}}});
  const w=dom.window,d=w.document;
  const u={w,d,$:s=>d.querySelector(s),$$:s=>[...d.querySelectorAll(s)],
    text:()=>d.getElementById('app').textContent,
    click:async el=>{if(!el)throw new Error('missing element');el.dispatchEvent(new w.MouseEvent('click',{bubbles:true}));await sleep(450)},
    submit:async name=>{u.$(`[data-form="${name}"]`).dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));await sleep(650)},
    tab:async t=>u.click(u.$(`.nav [data-act="tab"][data-t="${t}"]`)),
    phones:()=>(u.text().match(/05\d-?\d{3}-?\d{4}/g)||[])};
  return u;
}
(async()=>{
  sql("delete from app.pair_people");
  const server=await serve(PORT);
  const dana=open(),yoav=open(),guest=open();
  await sleep(1500);
  ok(/עוד אין בקשות פתוחות/.test(dana.text())&&dana.$$('.pairrow').length===0,'connected, and the list starts empty');
  ok(!/דמו: להדגים/.test(dana.text()),'no demo-only controls when connected');
  ok(dana.w.localStorage.getItem('shiurim-device')!==yoav.w.localStorage.getItem('shiurim-device'),'the two browsers are two separate devices');

  // Dana posts
  await dana.click(dana.$('[data-act="pair-new"]'));
  dana.$('#pr-topic').value='avot';dana.$('#pr-days').value='שלישי';dana.$('#pr-note').value='משנה אחת בשבוע';
  dana.$('#pr-name').value='דנה מזרחי';dana.$('#pr-phone').value='050-111-0001';
  await dana.submit('pair-new');
  ok(!dana.$('.sheet')&&dana.$$('.pairrow').length===1&&/הבקשה שלך/.test(dana.text()),'Dana posted a request');
  ok(dana.phones().length===0,'Dana\'s own phone is not shown on her list');

  // Yoav, on another device, finds it
  await yoav.tab('cal');await yoav.tab('pair');
  ok(yoav.$$('.pairrow').length===1&&/פרקי אבות/.test(yoav.text())&&/דנה מ׳/.test(yoav.text())&&!/מזרחי/.test(yoav.text()),'Yoav sees it on his device, with first name and initial');
  ok(yoav.phones().length===0,'Yoav sees no phone');
  await yoav.click(yoav.$('.pairrow [data-act="pair-join"]'));
  ok(yoav.$('.sheet h2').textContent==='נלמד יחד: פרקי אבות'&&yoav.phones().length===0,'join sheet, still no phone');
  yoav.$('#pr-name').value='יואב רון';yoav.$('#pr-phone').value='0502220002';
  await yoav.submit('pair-join');
  ok(!yoav.$('.sheet')&&/מחכים לאישור/.test(yoav.text()),'Yoav asked; it waits for Dana');
  ok(yoav.phones().length===0,'while waiting, Yoav has no phone on screen');
  // Yoav tries to get the phone before approval, straight from the server with his own key
  const yKey=yoav.w.localStorage.getItem('shiurim-device'),dKey=dana.w.localStorage.getItem('shiurim-device');
  let raw=JSON.stringify(rpc('pair_board',{p_device:yKey}));
  ok(!raw.includes('0501110001')&&!raw.includes('מזרחי'),'asking the server directly before approval gives Yoav no phone and no family name');
  const askId=JSON.parse(raw).mine.asks[0].id;
  ok(rpc('pair_decide',{p_device:yKey,p_ask:askId,p_approve:true}).error==='not_found','Yoav cannot approve his own ask');
  await yoav.tab('mine');
  ok(/פנית אל דנה מ׳/.test(yoav.text())&&yoav.phones().length===0,'Yoav\'s own page shows the ask, no phone');

  // the guest sees the request and no phone
  await guest.tab('cal');await guest.tab('pair');
  ok(guest.$$('.pairrow').length===1&&guest.phones().length===0&&!!guest.$('.pairrow [data-act="pair-join"]'),'a third visitor sees the request and can ask, no phone');

  // Dana sees who asked, approves
  await dana.tab('mine');
  ok(/יואב ר׳ רוצה ללמוד איתך/.test(dana.text())&&!/יואב רון/.test(dana.text())&&dana.phones().length===0,'Dana sees who asked, by first name, and no phone yet');
  ok(dana.$('#bellN').textContent==='1','Dana\'s bell counts the ask');
  await dana.click(dana.$('[data-act="pair-approve"]'));
  ok(dana.$('.sheet h2')&&dana.$('.sheet h2').textContent==='יש שותף ללימוד','Dana approved');
  ok(/יואב רון/.test(dana.$('.sheet').textContent)&&dana.$('[data-pair-phone]').textContent==='050-222-0002'&&dana.$('[data-pair-phone]').getAttribute('href')==='tel:0502220002','Dana now sees Yoav\'s full name and phone');
  await dana.click(dana.$('.sheet [data-act="close-sheet"].btn'));

  // Yoav's side
  await yoav.tab('pair');await yoav.tab('mine');
  ok(/יש התאמה/.test(yoav.text()),'Yoav sees the match');
  await yoav.click(yoav.$('[data-act="pair-match"]'));
  ok(/דנה מזרחי/.test(yoav.$('.sheet').textContent)&&yoav.$('[data-pair-phone]').textContent==='050-111-0001','Yoav now sees Dana\'s full name and phone');
  await yoav.click(yoav.$('.sheet [data-act="close-sheet"].btn'));
  await guest.tab('cal');await guest.tab('pair');
  ok(guest.$$('.pairrow').length===0&&guest.phones().length===0,'for the guest the request left the list, and still no phone');
  ok(!JSON.stringify(rpc('pair_board',{p_device:guest.w.localStorage.getItem('shiurim-device')})).includes('050'),'the server gives the guest no phone either');

  // Yoav cancels the match: asks once, then does it
  await yoav.click(yoav.$('[data-act="pair-cancel"]'));
  ok(/לבטל את ההתאמה\?/.test(yoav.text())&&/יש התאמה/.test(yoav.text()),'cancelling a match asks first');
  await yoav.click(yoav.$('[data-act="pair-cancel"][data-sure]'));
  ok(!/יש התאמה/.test(yoav.text())&&yoav.phones().length===0,'Yoav cancelled, the phone is gone from his page');
  await dana.tab('pair');await dana.tab('mine');
  ok(/מחכים לשותף/.test(dana.text())&&dana.phones().length===0,'Dana\'s request is open again, and Yoav\'s phone is gone from her page');

  // Dana removes her request: asks once, then does it
  await dana.click(dana.$('[data-act="pair-remove"]'));
  ok(/להסיר את הבקשה\?/.test(dana.text()),'removing asks first');
  await dana.click(dana.$('[data-act="pair-unsure"]'));
  ok(/מחכים לשותף/.test(dana.text())&&!/להסיר את הבקשה\?/.test(dana.text()),'"no" leaves it in place');
  await dana.click(dana.$('[data-act="pair-remove"]'));await dana.click(dana.$('[data-act="pair-remove"][data-sure]'));
  ok(/עוד לא פנית לאף אחד/.test(dana.text()),'Dana removed her request');
  await guest.tab('cal');await guest.tab('pair');
  ok(/עוד אין בקשות פתוחות/.test(guest.text()),'the list is empty again for everyone');

  // the bell: Yoav marks a topic, Dana posts in it, Yoav sees it without any message being sent
  await yoav.click(yoav.$('.bell'));await yoav.click(yoav.$('.topic[data-t="tanakh"]'));await yoav.click(yoav.$('.sheet .iconbtn.x'));
  await dana.tab('pair');await dana.click(dana.$('[data-act="pair-new"]'));
  dana.$('#pr-topic').value='tanakh';await dana.submit('pair-new');
  await sleep(30);
  await yoav.tab('pair');
  ok(yoav.$('#bellN').textContent==='1','Yoav\'s bell shows the new request in the topic he marked');
  await yoav.click(yoav.$('.bell'));
  ok(yoav.$$('.alertrow').length===1&&/חדש/.test(yoav.$('.alertrow').textContent)&&/שליחה לטלפון עוד לא מחוברת/.test(yoav.$('.sheet').textContent),'and the alerts sheet lists it, and says nothing is sent to the phone');
  await yoav.click(yoav.$('.sheet .iconbtn.x'));

  // bad input comes back as a message, not a crash
  await guest.tab('cal');await guest.tab('pair');
  await guest.click(guest.$('.pairrow [data-act="pair-join"]'));
  guest.$('#pr-name').value='אורח <b>';guest.$('#pr-phone').value='0503330003';await guest.submit('pair-join');
  ok(/הפרטים לא תקינים/.test((guest.$('.err')||{}).textContent||''),'the server\'s refusal is shown as a plain message');
  guest.$('#pr-name').value='נועה קדם';guest.$('#pr-phone').value='0503330003';await guest.submit('pair-join');
  ok(!guest.$('.sheet')&&/מחכים לאישור/.test(guest.text()),'the guest asks properly');
  // Dana says no
  await dana.tab('cal');await dana.tab('mine');
  await dana.click(dana.$('[data-act="pair-decline"]'));
  await guest.tab('cal');await guest.tab('pair');
  ok(/לא התאים הפעם/.test(guest.text())&&!guest.$('.pairrow [data-act="pair-join"]')&&guest.phones().length===0,'the guest sees a gentle no, cannot ask again, no phone');

  // "delete my details"
  await dana.tab('cal');await dana.tab('mine');
  await dana.click(dana.$('[data-act="pair-forget"]'));
  ok(/למחוק את השם והטלפון שלך/.test(dana.text()),'deleting my details asks first');
  await dana.click(dana.$('[data-act="pair-forget"][data-sure]'));
  ok(sql("select count(*) from app.pair_people where phone='0501110001'")==='0','Dana\'s details are gone from the server');
  ok(dana.w.localStorage.getItem('shiurim-me')===null&&dana.w.localStorage.getItem('shiurim-pair-mine-v1')===null,'and the name, phone and marked topics kept in her browser are gone too');

  // the rabbi's tab
  await dana.tab('staff');
  await dana.click(dana.$$('[data-act="quick"]').pop());await sleep(900);
  ok(!!dana.$('[data-act="mtab"][data-t="pairs"]'),'the rabbi has a partners tab when connected');
  await yoav.tab('pair');await yoav.click(yoav.$('[data-act="pair-new"]'));yoav.$('#pr-topic').value='talmud';await yoav.submit('pair-new');
  await dana.click(dana.$('[data-act="mtab"][data-t="pairs"]'));await sleep(300);
  ok(/תלמוד למתחילים/.test(dana.text())&&/יואב ר׳/.test(dana.text())&&dana.phones().length===0,'the rabbi sees the request, with no phone');
  await dana.click(dana.$('[data-act="pair-admin-remove"]'));await dana.click(dana.$('[data-act="pair-admin-remove"][data-sure]'));
  ok(/עוד אין בקשות לשותף/.test(dana.text()),'the rabbi removed it');
  await dana.click(dana.$('[data-act="logout"]'));await sleep(600);

  // what is being typed survives a redraw that nobody asked for
  await yoav.tab('pair');await yoav.click(yoav.$('[data-act="pair-new"]'));
  yoav.$('#pr-topic').value='hasidut';yoav.$('#pr-note').value='פעם בשבוע, בנחת';yoav.$('#pr-note').focus();
  yoav.w.toast('בדיקה');await sleep(3900);
  ok(!!yoav.$('.sheet')&&yoav.$('#pr-note').value==='פעם בשבוע, בנחת'&&yoav.$('#pr-topic').value==='hasidut'&&yoav.d.activeElement===yoav.$('#pr-note'),'a notice that times out leaves the open form as it was, with the cursor in place');
  yoav.w.pairLook();await sleep(500);
  ok(yoav.$('#pr-note').value==='פעם בשבוע, בנחת'&&yoav.$('#pr-topic').value==='hasidut','a look at the server while typing leaves the form as it was');
  await yoav.submit('pair-new');
  const yk=yoav.w.localStorage.getItem('shiurim-device'),RH=sql("select r.id from app.pair_requests r where r.topic='hasidut' and r.status='open'");
  ok(!yoav.$('.sheet')&&RH.length===36,'Yoav posted a second request');

  // an older answer that arrives late does not replace a newer one
  const real=yoav.w.rpc;let boards=0;
  yoav.w.rpc=async(fn,a)=>{const r=await real(fn,a);if(fn==='pair_board'&&++boards===1)await sleep(700);return r};
  const late=yoav.w.pairRefresh(true);await sleep(250);
  const zk='z'.repeat(40),zAsk=rpc('pair_ask',{p_device:zk,p_name:'זיו אלון',p_phone:'0506060606',p_request:RH}).id;
  await yoav.w.pairRefresh(true);
  ok(yoav.w.P.incoming.some(i=>i.id===zAsk),'the newer answer shows the new ask');
  await late;await sleep(100);
  ok(yoav.w.P.incoming.some(i=>i.id===zAsk),'the older answer, landing late, is ignored');
  yoav.w.rpc=real;

  // the owner picks one of two askers: the other was not told no, and may ask again if the request reopens
  const row=u=>u.$$('.pairrow').find(x=>/חסידות/.test(x.textContent));
  await guest.tab('cal');await guest.tab('pair');
  await guest.click(row(guest).querySelector('[data-act="pair-join"]'));await guest.submit('pair-join');
  await yoav.tab('cal');await yoav.tab('mine');
  ok(/יש פנייה שמחכה לך/.test(yoav.text())&&!!yoav.$('[data-act="pair-remove"]'),'an open request can be taken down also while asks wait');
  ok(rpc('pair_decide',{p_device:yk,p_ask:zAsk,p_approve:true}).ok,'Yoav approves the other asker');
  await guest.tab('cal');await guest.tab('mine');
  ok(/נמצא שותף אחר/.test(guest.text())&&guest.phones().length===0,'the guest sees that someone else was chosen, and no phone');
  ok(rpc('pair_cancel_ask',{p_device:zk,p_ask:zAsk}).ok,'the chosen partner backs out');
  await guest.tab('cal');await guest.tab('pair');
  ok(!!row(guest)&&!!row(guest).querySelector('[data-act="pair-join"]'),'the request is open again and the guest can ask again');
  await guest.click(row(guest).querySelector('[data-act="pair-join"]'));await guest.submit('pair-join');
  ok(!guest.$('.sheet')&&sql("select a.status from app.pair_asks a join app.pair_people p on p.id=a.asker_id where a.request_id='"+RH+"' and p.phone='0503330003'")==='pending','and the second ask goes through');

  // the rabbi's sign-in ran out: the site says so, and does not pretend the list is empty
  await dana.tab('staff');await dana.click(dana.$$('[data-act="quick"]').pop());await sleep(900);
  await dana.click(dana.$('[data-act="mtab"][data-t="pairs"]'));await sleep(300);
  sql("update app.sessions set expires_at = now() - interval '1 minute'");
  await dana.click(dana.$('[data-act="pair-admin-remove"]'));await dana.click(dana.$('[data-act="pair-admin-remove"][data-sure]'));await sleep(500);
  ok(/פג תוקף הכניסה/.test(dana.text())&&!/עוד אין בקשות לשותף/.test(dana.text())&&sql("select status from app.pair_requests where id='"+RH+"'")==='open','after the sign-in ran out the rabbi is asked to sign in again, and nothing was removed');

  // no connection: "mine" says so and does not claim there is nothing
  const off=open(true);
  await sleep(1200);await off.tab('mine');
  ok(/לא הצלחנו לטעון את ההתאמות/.test(off.text())&&!/עוד לא פנית לאף אחד/.test(off.text()),'with no connection, "mine" says so');

  server.close();
  console.log(fails?fails+' FAILED of '+n:'PAIR2 OK '+n);process.exit(fails?1:0);
})().catch(e=>{console.log('ERROR',e.stack||e.message);process.exit(1)});
