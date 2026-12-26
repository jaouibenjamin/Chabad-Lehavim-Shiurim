// Server-side checks of the partner matching, run against the local test database as the site's own role.
// The point of most of them: a phone number never leaves the server before the owner of a request approved an ask.
const {rpc,sql}=require('./srv.js');
let n=0,fails=0;const ok=(c,t)=>{n++;if(!c){fails++;console.log('FAIL',t)}};
const key=c=>c.repeat(40);
const A=key('a'),B=key('b'),C=key('c'),D=key('d');
const PA='0501110001',PB='0502220002',PD='0504440004';
const req={topic:'parasha',part:'evening',days:'שני או רביעי',place:'cafe',level:'new',note:'לאט ובנחת'};
const has=(o,s)=>JSON.stringify(o).includes(s);
const denied=q=>{try{sql(q,'anon');return false}catch(e){return /permission denied/.test(String(e.stderr))}};

// 1. the site's role reaches nothing but the public functions
for(const t of ['pair_people','pair_requests','pair_asks','pair_topics','pair_places','pair_events'])ok(denied('select * from app.'+t+' limit 1'),'anon cannot read app.'+t);
ok(denied("select app.pair_me('"+A+"')"),'anon cannot call an internal helper');
ok(denied("select app.pair_close_request(gen_random_uuid())"),'anon cannot call the close helper');
ok(denied("insert into app.pair_topics(id,label) values ('zz','בדיקה')"),'anon cannot change the topic list');

// 2. empty board
let b=rpc('pair_board',{p_device:null});
ok(b.ok&&b.topics.length===8&&b.places.length===4&&b.requests.length===0&&b.mine===null&&b.known===false,'empty board for a stranger');

// 3. posting, and what is refused
const post=(dev,name,phone,p)=>rpc('pair_post',{p_device:dev,p_name:name,p_phone:phone,p:p});
ok(post('short','דנה מזרחי',PA,req).error==='invalid','short device key refused');
ok(post(A,'ד',PA,req).error==='invalid','one-letter name refused');
ok(post(A,'דנה מזרחי','0211110001',req).error==='invalid','non-mobile phone refused');
ok(post(A,'דנה מזרחי',PA,{...req,topic:'cooking'}).error==='invalid','unknown topic refused');
ok(post(A,'דנה מזרחי',PA,{...req,place:'moon'}).error==='invalid','unknown place refused');
ok(post(A,'דנה מזרחי',PA,{...req,part:'night'}).error==='invalid','unknown time of day refused');
ok(post(A,'דנה מזרחי',PA,{...req,level:'guru'}).error==='invalid','unknown level refused');
ok(post(A,'דנה מזרחי',PA,{...req,note:'תתקשרו 050-999 8877'}).error==='invalid','phone number in the note refused');
ok(post(A,'דנה מזרחי',PA,{...req,note:'ראו https://example.com'}).error==='invalid','link in the note refused');
ok(post(A,'דנה <b>',PA,req).error==='invalid','markup in a name refused');
ok(post(A,'דנה מזרחי',PA,{...req,note:'x'.repeat(91)}).error==='invalid','over-long note refused');
ok(sql('select count(*) from app.pair_people')==='0','a refused post leaves no person behind');
for(const bad of ['0--5--0--1--2--3--4--5--6--7','050_123_4567','טל ０５０１２３４５６７','כתבו לי t.me/abc','abc.co.il','a@b.co'])ok(sql("select app.pair_bad_text('"+bad+"')")==='t','free text is refused: '+bad);
for(const fine of ['שני ורביעי 20:00-21:30','אפשר 18:00-19:00 או 20:00-21:00','לאט ובנחת, עם קפה','כיתה ה1, פרק 12'])ok(sql("select app.pair_bad_text('"+fine+"')")==='f','free text is fine: '+fine);
ok(sql("select app.pair_clean(E'  ד\\u202Eנה \\t\\n  מ\\u200Fזרחי  ')")==='ד נה מ זרחי','control characters and invisible direction marks are stripped from typed text');
let r=post(A,'  דנה   מזרחי ',PA,req);
ok(r.ok&&/^[0-9a-f-]{36}$/.test(r.id),'A posts a request');
const R1=r.id;
ok(post(A,'דנה מזרחי',PA,req).error==='already','same topic twice refused');

// 4. what a stranger sees
b=rpc('pair_board',{p_device:null});
ok(b.requests.length===1&&b.requests[0].who==='דנה מ׳'&&b.requests[0].mine===false&&b.requests[0].ask===null,'stranger sees first name and initial');
ok(!has(b,PA)&&!has(b,'מזרחי')&&!has(b,'person')&&!has(b,'device'),'no phone, family name, person id or device in the public list');
b=rpc('pair_board',{p_device:A});
ok(b.known&&b.requests[0].mine===true&&b.mine.requests.length===1&&b.mine.requests[0].asks.length===0,'A sees it as their own');

// 5. asking
const ask=(dev,name,phone,id)=>rpc('pair_ask',{p_device:dev,p_name:name,p_phone:phone,p_request:id});
ok(ask(A,'דנה מזרחי',PA,R1).error==='own','A cannot ask their own request');
ok(ask(B,'יואב רון',PB,'00000000-0000-0000-0000-000000000000').error==='closed','asking a request that does not exist');
r=ask(B,'יואב רון',PB,R1);ok(r.ok,'B asks to learn together');const K1=r.id;
ok(ask(B,'יואב רון',PB,R1).error==='already','B cannot ask twice');
r=ask(D,'עידו בר',PD,R1);ok(r.ok,'D asks too');const K2=r.id;

// 6. before the owner approved: nobody gets anybody's phone
let bA=rpc('pair_board',{p_device:A}),bB=rpc('pair_board',{p_device:B}),bC=rpc('pair_board',{p_device:C}),b0=rpc('pair_board',{p_device:null});
ok(bA.mine.requests[0].asks.length===2&&bA.mine.requests[0].asks[0].who==='יואב ר׳'&&bA.mine.requests[0].asks[0].status==='pending','A sees who asked, by first name and initial');
ok(!has(bA,PB)&&!has(bA,PD)&&!has(bA,'רון'),'A does not get the askers\' phones or family names before approving');
ok(bB.requests[0].ask&&bB.requests[0].ask.status==='pending'&&bB.mine.asks.length===1&&bB.mine.asks[0].status==='pending','B sees the ask as waiting');
ok(!has(bB,PA)&&!has(bB,'מזרחי')&&!has(bB,PD),'B does not get A\'s phone, or the other asker\'s, before approval');
ok(!has(bC,PA)&&!has(bC,PB)&&!has(b0,PA)&&!has(b0,PB),'a third device and a stranger get no phone');
ok(bC.mine===null&&bC.known===false,'an unknown device has no "mine"');

// 7. only the owner can decide
const decide=(dev,id,yes)=>rpc('pair_decide',{p_device:dev,p_ask:id,p_approve:yes});
ok(decide(B,K1,true).error==='not_found','the asker cannot approve their own ask');
ok(decide(C,K1,true).error==='not_found','a third device cannot approve');
ok(decide(D,K1,true).error==='not_found','another asker cannot approve');
ok(decide(null,K1,true).error==='not_found','no device cannot approve');
ok(decide(A,K1,null).error==='not_found','a decision with no yes or no is refused');
ok(!has(rpc('pair_board',{p_device:B}),PA),'still no phone after the failed tries');

// 8. the owner approves: now, and only now, the two see each other
ok(decide(A,K1,true).ok,'A approves B');
bA=rpc('pair_board',{p_device:A});bB=rpc('pair_board',{p_device:B});bC=rpc('pair_board',{p_device:C});b0=rpc('pair_board',{p_device:null});let bD=rpc('pair_board',{p_device:D});
ok(has(bA.mine.requests[0].asks,PB)&&has(bA.mine.requests[0].asks,'יואב רון')&&bA.mine.requests[0].status==='matched','A now sees B\'s name and phone');
ok(bB.mine.asks[0].status==='approved'&&bB.mine.asks[0].phone===PA&&bB.mine.asks[0].name==='דנה מזרחי','B now sees A\'s name and phone');
ok(!has(bA,PD)&&!has(bB,PD),'the matched pair does not get the other asker\'s phone');
ok(!has(bC,PA)&&!has(bC,PB)&&!has(b0,PA)&&!has(b0,PB)&&!has(bD,PA)&&!has(bD,PB),'nobody else gets the pair\'s phones');
ok(b0.requests.length===0,'a matched request leaves the open list');
ok(bD.mine.asks[0].status==='passed'&&!has(bD,PA),'the other asker sees that someone else was chosen, and gets no phone');
ok(decide(A,K2,true).error==='closed','a second approval on the same request is refused');
ok(ask(C,'נועה קדם','0503330003',R1).error==='closed','a matched request takes no new asks');
ok(sql("select count(*) from app.pair_asks where request_id='"+R1+"' and status='approved'")==='1','one partner per request');
let twice=false;try{sql("update app.pair_asks set status='approved' where id='"+K2+"'")}catch(e){twice=/pair_asks_one_partner/.test(String(e.stderr))}
ok(twice,'the database itself refuses a second partner');

// 9. the asker takes it back: the request reopens, and the phones stop being served
const cancel=(dev,id)=>rpc('pair_cancel_ask',{p_device:dev,p_ask:id});
ok(cancel(A,K1).error==='not_found'&&cancel(C,K1).error==='not_found','only the asker can take an ask back');
ok(cancel(B,K1).ok,'B takes the match back');
bA=rpc('pair_board',{p_device:A});bB=rpc('pair_board',{p_device:B});
ok(!has(bA,PB)&&!has(bB,PA)&&bA.mine.requests[0].status==='open'&&bB.mine.asks.length===0,'after that neither side is served the other\'s phone');
ok(rpc('pair_board',{p_device:null}).requests.length===1,'the request is open again');
ok(cancel(B,K1).error==='closed','taking back twice is refused');

// 10. asking again has an end, and a no stands
ok(ask(B,'יואב רון',PB,R1).ok,'B asks again');
ok(decide(A,K1,false).ok,'A says no');
ok(ask(B,'יואב רון',PB,R1).error==='declined','after a no, B cannot ask again');
ok(rpc('pair_board',{p_device:D}).mine.asks.length===0&&ask(D,'עידו בר',PD,R1).ok,'D was passed over, never told no, and may ask again now that the request is open');
ok(!has(rpc('pair_board',{p_device:B}),PA),'a declined asker has no phone');
r=ask(C,'נועה קדם','0503330003',R1);const K3=r.id;
ok(cancel(C,K3).ok&&ask(C,'נועה קדם','0503330003',R1).ok&&cancel(C,K3).ok&&ask(C,'נועה קדם','0503330003',R1).ok&&cancel(C,K3).ok,'C asks and takes back three times');
ok(ask(C,'נועה קדם','0503330003',R1).error==='declined','the fourth try is refused');

// 11. removing a request
const remove=(dev,id)=>rpc('pair_remove_request',{p_device:dev,p_request:id});
ok(remove(B,R1).error==='not_found'&&remove(null,R1).error==='not_found','only the owner can remove a request');
r=post(A,'דנה מזרחי',PA,{...req,topic:'avot'});const R2=r.id;
r=ask(B,'יואב רון',PB,R2);const K4=r.id;ok(decide(A,K4,true).ok,'second request matched');
ok(remove(A,R2).ok,'A removes the matched request');
bB=rpc('pair_board',{p_device:B});
ok(!has(bB,PA)&&bB.mine.asks.some(a=>a.id===K4&&a.status==='closed'),'B sees that it was removed, and no longer gets the phone');
ok(remove(A,R2).error==='not_found','removing twice is refused');
ok(remove(A,R1).ok&&rpc('pair_board',{p_device:null}).requests.length===0,'A removes the first one too');

// 12. limits
ok(post(A,'דנה מזרחי',PA,{...req,topic:'tanakh'}).ok&&post(A,'דנה מזרחי',PA,{...req,topic:'talmud'}).ok&&post(A,'דנה מזרחי',PA,{...req,topic:'hasidut'}).ok,'three open requests are fine');
ok(post(A,'דנה מזרחי',PA,{...req,topic:'halakha'}).error==='limit','a fourth open request is refused');
sql("insert into app.pair_events(device_hash,kind) select 'x'||g, 'person' from generate_series(1,40) g");
ok(post(key('e'),'אדם חדש','0505550005',req).error==='limit'&&sql("select count(*) from app.pair_people where phone='0505550005'")==='0','new people can only appear so fast, and a refused one is not kept');
sql("delete from app.pair_events where device_hash like 'x%'");
const ghost='00000000-0000-4000-8000-000000000000';
ok(ask(key('h'),'אדם שקוף','0505550006',ghost).error==='closed'&&ask(key('h'),'אדם שקוף','0505550006',null).error==='closed'&&sql("select count(*) from app.pair_people where phone='0505550006'")==='0','an ask for a request that is not there adds nobody');
// a request with many waiting asks says so, and that is not the asker's daily limit
r=post(key('i'),'רות כהן','0505550007',{...req,topic:'thought'});const RQ=r.id;
sql("insert into app.pair_people(device_hash,name,phone) select 'q'||g, 'ממתין '||g, '0509990000' from generate_series(1,15) g; insert into app.pair_asks(request_id,asker_id) select '"+RQ+"', id from app.pair_people where device_hash like 'q%'");
ok(ask(B,'יואב רון',PB,RQ).error==='busy','a request with 15 waiting asks answers busy');
sql("delete from app.pair_people where device_hash like 'q%'");
// "delete my details" does not start the limits again, and a no survives it
r=ask(B,'יואב רון',PB,RQ);ok(r.ok&&decide(key('i'),r.id,false).ok,'the owner says no to B');
const asksBefore=sql("select count(*) from app.pair_events where kind='ask' and device_hash=app.sha('"+B+"')");
ok(rpc('pair_forget',{p_device:B}).n===1&&ask(B,'יואב רון',PB,RQ).error==='declined','after deleting details, the no still stands');
ok(sql("select count(*) from app.pair_events where kind='ask' and device_hash=app.sha('"+B+"')")===asksBefore&&+asksBefore>0,'and the count of today\'s asks is not reset');
ok(sql("select count(*) from app.pair_events where kind='person' and device_hash=app.sha('"+B+"')")==='2','coming back after a delete counts as a new person again');
ok(rpc('pair_forget',{p_device:key('i')}).n===1,'tidy up: the owner of that request leaves');

// 13. changing my details
r=post(B,'יואב רון-לוי','0502220099',{...req,topic:'holidays'});
ok(r.ok&&sql("select name||'|'||phone from app.pair_people where device_hash=app.sha('"+B+"')")==='יואב רון-לוי|0502220099','a later post updates my name and phone');

// 14. "delete my details"
const R5=r.id;r=ask(A,'דנה מזרחי',PA,R5);ok(decide(B,r.id,true).ok,'B approves A');
ok(rpc('pair_forget',{p_device:A}).n===1,'A deletes their details');
ok(sql("select count(*) from app.pair_people where phone='"+PA+"'")==='0'&&sql("select count(*) from app.pair_requests r join app.pair_people p on p.id=r.person_id where p.phone='"+PA+"'")==='0','nothing of A is left');
bB=rpc('pair_board',{p_device:B});
ok(!has(bB,PA)&&bB.mine.requests.find(x=>x.id===R5).status==='open','B\'s request is open again and A\'s phone is gone');
ok(rpc('pair_forget',{p_device:A}).n===0&&rpc('pair_forget',{p_device:null}).n===0,'deleting again, or with no device, does nothing');

// 15. the rabbi's view
ok(rpc('manager_pairs',{p_token:null}).error==='session'&&rpc('manager_pairs',{p_token:'z'.repeat(64)}).error==='session','no session, no list');
const t=rpc('staff_login',{p_phone:'0505550101',p_code:'180101'}),m=rpc('staff_login',{p_phone:'0505550100',p_code:'578700'});
ok(t.ok&&t.role==='teacher'&&m.ok&&m.role==='manager','sample teacher and rabbi sign in');
ok(rpc('manager_pairs',{p_token:t.token}).error==='forbidden'&&rpc('manager_pair_remove',{p_token:t.token,p_request:R5}).error==='forbidden','a teacher gets neither');
let mp=rpc('manager_pairs',{p_token:m.token});
ok(mp.ok&&mp.requests.length===1&&mp.requests[0].who==='יואב ר׳'&&!has(mp,'050'),'the rabbi sees the requests, with no phone numbers');
ok(rpc('manager_pair_remove',{p_token:m.token,p_request:R5}).ok&&rpc('pair_board',{p_device:null}).requests.length===0,'the rabbi can take a request down');
ok(rpc('manager_pair_remove',{p_token:m.token,p_request:R5}).error==='not_found','taking it down twice is refused');

// 16. over-long input and housekeeping
ok(post(key('f'),'ש'.repeat(30000),'0506660006',req).error==='invalid','a huge name is refused');
ok(post(key('f'),'שם תקין','0506660006',{...req,note:'מ'.repeat(30000)}).error==='invalid','a huge note is refused');
sql("insert into app.pair_people(device_hash,name,phone,created_at) values ('old1','ישן אחד','0507770001',now()-interval '200 days'),('old2','ישן שניים','0507770002',now()-interval '200 days')");
sql("insert into app.pair_requests(person_id,topic,part,place,level) select id,'avot','flex','zoom','new' from app.pair_people where device_hash='old2'");
sql("insert into app.pair_requests(person_id,topic,part,place,level,status,created_at) select id,'tanakh','flex','zoom','new','removed',now()-interval '40 days' from app.pair_people where device_hash='old2'");
ok(post(key('g'),'אדם נוסף','0508880008',{...req,topic:'thought'}).ok,'a new post runs the housekeeping');
ok(sql("select count(*) from app.pair_people where device_hash='old1'")==='0','an old person with nothing live is deleted');
ok(sql("select count(*) from app.pair_people where device_hash='old2'")==='1','an old person with an open request stays');
ok(sql("select count(*) from app.pair_requests where status='removed' and created_at < now()-interval '30 days'")==='0','an old removed request is deleted');
sql("insert into app.pair_requests(person_id,topic,part,place,level,status,created_at,removed_at) select id,'talmud','flex','zoom','new','removed',now()-interval '60 days',now()-interval '2 days' from app.pair_people where device_hash='old2'");
sql("insert into app.pair_requests(person_id,topic,part,place,level,created_at) select id,'hasidut','flex','zoom','new',now()-interval '100 days' from app.pair_people where device_hash='old2'");
sql("insert into app.pair_events(device_hash,kind,at) values ('ev-old','ask',now()-interval '3 days'),('ev-no','no',now()-interval '3 days'),('ev-no-old','no',now()-interval '31 days')");
ok(post(key('g'),'אדם נוסף','0508880008',{...req,topic:'tanakh'}).ok,'another post runs the housekeeping again');
ok(sql("select count(*) from app.pair_requests where topic='talmud' and status='removed'")==='1','an old request removed two days ago is still there for whoever asked');
ok(sql("select status from app.pair_requests where topic='hasidut'")==='removed','an open request that found nobody in 90 days comes down');
ok(sql("select string_agg(device_hash,',' order by device_hash) from app.pair_events where device_hash like 'ev-%'")==='ev-no','old limit rows go, a recent no stays');

// 17. two things at the same moment: a match never ends up with nobody on the other side
{
  const {spawn,execFileSync}=require('child_process');
  const DB=process.env.PGDB||'shiurim_test',O=key('o'),S=key('s');
  const hold=q=>spawn('psql',['-X','-q','-At','-d',DB,'-c',"begin; "+q+"; select pg_sleep(1.5); commit;"],{stdio:'ignore'});
  const wait=ms=>execFileSync('sleep',[String(ms/1000)]);
  const state=id=>sql("select r.status||'|'||(select count(*) from app.pair_asks a where a.request_id=r.id and a.status='approved') from app.pair_requests r where r.id='"+id+"'");
  let rq=post(O,'אורי לב','0501010101',{...req,topic:'avot'}).id,k=ask(S,'שי גל','0502020202',rq).id;
  // the asker deletes their details first; the approval that was waiting finds nothing to approve
  let h=hold("select public.pair_forget('"+S+"')");wait(500);
  let d=decide(O,k,true);
  ok(d.error==='not_found'&&state(rq)==='open|0','an approval that lost the race to a delete changes nothing, and the request stays open');
  // the approval goes first; the delete that was waiting reopens the request
  k=ask(S,'שי גל','0502020202',rq).id;
  h=hold("select public.pair_decide('"+O+"','"+k+"',true)");wait(500);
  ok(rpc('pair_forget',{p_device:S}).n===1&&state(rq)==='open|0','a delete that waited for an approval reopens the request');
  // two matched people delete at the same moment: both go through
  const rs=post(S,'שי גל','0502020202',{...req,topic:'halakha'}).id;
  ok(decide(O,ask(S,'שי גל','0502020202',rq).id,true).ok&&decide(S,ask(O,'אורי לב','0501010101',rs).id,true).ok,'two people matched on each other\'s requests');
  h=hold("select public.pair_forget('"+O+"')");wait(500);
  ok(rpc('pair_forget',{p_device:S}).n===1,'the second delete waits and goes through');wait(1500);
  ok(sql("select count(*) from app.pair_people where phone in ('0501010101','0502020202')")==='0','both are gone');
}

// 18. the lessons side still answers
ok(rpc('app_bootstrap',{p_device:A}).lessons.length>0,'lessons still load');
console.log(fails?fails+' FAILED of '+n:'PAIRDB OK '+n);process.exit(fails?1:0);
