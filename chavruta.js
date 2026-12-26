/* Study-partner matching: someone wants to learn a topic and looks for a partner.
   Two modes, one screen.
   - Demo (the default): the open requests are built-in samples, and whatever the visitor adds is kept in this
     browser only. Nothing reaches the server.
   - Connected (config.js has pairing:true, and the server has supabase/003_partner_matching.sql): requests, asks and
     approvals live on the server, so two people on two phones really find each other.
   In both, a phone number is shown only after both sides agreed. No alert is sent anywhere: what the bell shows is
   worked out when the site is open. */
'use strict';
var PAIR_ON=!!(window.SHIURIM_CONFIG&&window.SHIURIM_CONFIG.pairing);
var PAIR_KEY='shiurim-pair-demo-v1',PAIR_LOCAL_KEY='shiurim-pair-mine-v1';
/* the lists people choose from; when connected, the server's lists replace these */
var PAIR_TOPICS=[['parasha','פרשת השבוע'],['tanakh','תנ״ך'],['avot','פרקי אבות'],['talmud','תלמוד למתחילים'],['hasidut','חסידות'],['halakha','הלכה יומיומית'],['holidays','חגים ומועדים'],['thought','מחשבת ישראל']];
var PAIR_PLACES=[['synagogue','בית הכנסת'],['chabad','בית חב״ד'],['cafe','בית קפה בלהבים'],['zoom','בזום']];
var PAIR_PARTS=[['morning','בוקר'],['noon','צהריים'],['evening','ערב'],['flex','גמיש']];
var PAIR_LEVEL={'new':'בלי ידע קודם',some:'עם קצת רקע',deep:'עם הרבה רקע'};
var PAIR_SAMPLES=[
  ['דנה מ׳','parasha','ערב, ימי שני או רביעי','בית קפה בלהבים','new','רוצה לקרוא את הפרשה לאט ולהבין על מה מדברים.',2,'050-555-0142'],
  ['יואב ר׳','talmud','בוקר, לפני העבודה','בית הכנסת','new','אף פעם לא פתחתי דף גמרא. מחפש מישהו שיתחיל איתי מאפס.',5,'050-555-0143'],
  ['מיכל ש׳','tanakh','ערב, יום חמישי','בזום','some','ספר שמואל, פרק בשבוע.',26,'050-555-0144'],
  ['אבי ל׳','avot','צהריים, יום שישי','בית חב״ד','deep','שמח ללמוד עם מי שרק מתחיל.',30,'050-555-0145'],
  ['נועה ק׳','thought','ערב, גמיש','בית קפה בלהבים','some','הרמב״ם, שמונה פרקים. בלי לחץ.',52,'050-555-0146'],
  ['עידו ב׳','holidays','ערב, לקראת ט״ו בשבט','בית הכנסת','new','מה בעצם חוגגים, ומאיפה זה בא.',75,'050-555-0147']
];
/* people who "answer" in the demo: an alert about a new request, and someone who turns to the visitor */
var PAIR_EXTRA=[['רוני ד׳','050-555-0148'],['נועם ב׳','050-555-0149'],['שירה ג׳','050-555-0150']];
var PAIR_ERR={
  invalid:'הפרטים לא תקינים. בודקים שם מלא ומספר נייד של 10 ספרות, ושאין בטקסט קישור או מספר טלפון.',
  limit:'הגעת למגבלה להיום. אפשר לנסות שוב מחר.',
  closed:'הבקשה הזאת כבר לא פתוחה.',
  own:'זו הבקשה שלך.',
  declined:'אי אפשר לפנות שוב לבקשה הזאת.',
  busy:'יש כרגע הרבה פניות. אפשר לנסות שוב מאוחר יותר.',
  not_found:'הפריט לא נמצא. ייתכן שכבר עודכן.'
};
var P=null,pairBanner=null,pairBannerTimer=null,pairFilter='all',pairConfirm=null,pairAdmin=null,pairSeq=0,pairDone=0;

function pairLabel(list,k){var t=list.find(function(x){return x[0]===k});return t?t[1]:k}
function pairTopic(k){return pairLabel(PAIR_TOPICS,k)}
function pairWhenText(part,days){return pairLabel(PAIR_PARTS,part)+(days?', '+days:'')}
function pairErr(r,already){return r&&r.error==='already'&&already?already:(r&&PAIR_ERR[r.error])||'משהו לא עבד. מנסים שוב.'}

/* ---------- demo store ---------- */
function pairSeed(){
  var now=Date.now();
  return {v:1,reqs:PAIR_SAMPLES.map(function(s,i){return {id:'s'+(i+1),who:s[0],topic:s[1],when:s[2],where:s[3],level:s[4],note:s[5],at:now-s[6]*36e5,phone:s[7]}}),
    out:{},askOf:{},incoming:[],topics:[],alerts:[],n:0,loaded:true};
}
/* what this browser remembers when connected: the topics that were marked, and when the bell was last opened */
function pairLocal(){
  var d=null;
  try{d=JSON.parse(sget('localStorage',PAIR_LOCAL_KEY)||'null')}catch(e){}
  return d&&Array.isArray(d.topics)?d:{topics:[],seen:Date.now()};
}
function pairLocalSave(d){sset('localStorage',PAIR_LOCAL_KEY,JSON.stringify(d))}
function pairLoad(){
  if(P)return P;
  if(PAIR_ON){P={v:1,reqs:[],out:{},askOf:{},incoming:[],topics:pairLocal().topics,alerts:[],n:0,loaded:false};return P}
  try{var d=JSON.parse(sget('localStorage',PAIR_KEY)||'null');if(d&&d.v===1)P=d}catch(e){}
  if(!P)P=pairSeed();
  if(!P.askOf)P.askOf={};
  P.loaded=true;
  return P;
}
function pairSave(){if(!PAIR_ON)sset('localStorage',PAIR_KEY,JSON.stringify(P))}
function pairReset(){if(PAIR_ON)return;P=pairSeed();pairBanner=null;pairFilter='all';pairConfirm=null;pairSave()}
function pairReq(id){return pairLoad().reqs.find(function(r){return r.id===id})}

/* ---------- connected: the server's answer becomes the same shape the screen already draws ---------- */
function pairFromBoard(b){
  var v={v:1,reqs:[],out:{},askOf:{},incoming:[],topics:pairLocal().topics,alerts:[],n:0,loaded:true,error:false,known:!!b.known},byId={};
  if(b.topics&&b.topics.length)PAIR_TOPICS=b.topics.map(function(t){return [t.id,t.label]});
  if(b.places&&b.places.length)PAIR_PLACES=b.places.map(function(t){return [t.id,t.label]});
  function add(r,mine){
    var o=byId[r.id];
    if(!o){
      o=byId[r.id]={id:r.id,who:r.who,topic:r.topic,when:pairWhenText(r.part,r.days),where:pairLabel(PAIR_PLACES,r.place),level:PAIR_LEVEL[r.level]?r.level:'new',note:r.note||'',at:r.at,mine:false,hidden:r.status!=='open'};
      v.reqs.push(o);
    }
    if(mine)o.mine=true;
    return o;
  }
  (b.requests||[]).forEach(function(r){add(r,r.mine);if(r.ask){v.out[r.id]=r.ask.status;v.askOf[r.id]=r.ask.id}});
  if(b.mine){
    b.mine.requests.forEach(function(r){
      add(r,true);
      r.asks.forEach(function(a){v.incoming.push({id:a.id,reqId:r.id,who:a.who,name:a.name||'',phone:a.phone||'',st:a.status==='approved'?'matched':'pending',at:a.at})});
    });
    b.mine.asks.forEach(function(a){
      var o=add(a.request,false);
      v.out[o.id]=a.status==='approved'?'matched':a.status;v.askOf[o.id]=a.id;
      if(a.phone){o.phone=a.phone;o.name=a.name||''}
    });
  }
  return v;
}
/* something changed since the last look while the site was open: say so on the page */
function pairNotice(prev,next){
  var was={};
  prev.incoming.forEach(function(i){was[i.id]=1});
  var inc=next.incoming.find(function(i){return i.st==='pending'&&!was[i.id]});
  if(inc){var r=next.reqs.find(function(q){return q.id===inc.reqId});
    pairShowBanner(inc.who+' רוצה ללמוד איתך',(r?pairTopic(r.topic)+'. ':'')+'מאשרים, ואז שניכם רואים טלפון.','pair-mine','');return}
  var hit=Object.keys(next.out).find(function(id){return next.out[id]==='matched'&&prev.out[id]==='pending'});
  if(hit){var q=next.reqs.find(function(x){return x.id===hit});
    pairShowBanner('יש התאמה','הפנייה שלך אושרה'+(q?': '+pairTopic(q.topic)+' עם '+q.who:'')+'.','pair-match',hit)}
}
async function pairRefresh(quiet){
  if(!PAIR_ON)return;
  var b,seq=++pairSeq;
  try{b=await rpc('pair_board',{p_device:device()});if(!b||!b.ok)throw new Error('board')}
  catch(e){if(seq<pairDone)return;pairLoad();if(!P.loaded||!quiet){P.loaded=true;P.error=true}if(quiet)return;throw e}
  /* an answer that was asked for before the one already on screen is out of date */
  if(seq<pairDone)return;
  pairDone=seq;
  var prev=P&&P.loaded&&!P.error?P:null;
  P=pairFromBoard(b);
  if(prev)pairNotice(prev,P);
}
/* open requests in the topics this person marked, that are not theirs and that they have not asked about */
/* a look at the server that nobody waits for; what is being typed stays as it is */
function pairLook(){if(PAIR_ON)pairRefresh(true).then(redraw,function(){})}
function pairMatches(){
  pairLoad();
  return P.reqs.filter(function(r){return !r.hidden&&!r.mine&&!P.out[r.id]&&P.topics.indexOf(r.topic)>=0});
}

function pairAgo(ts){
  var m=Math.max(1,Math.round((Date.now()-ts)/6e4));
  if(m<60)return m===1?'לפני דקה':'לפני '+m+' דקות';
  var h=Math.round(m/60);
  if(h<24)return h===1?'לפני שעה':h===2?'לפני שעתיים':'לפני '+h+' שעות';
  var d=Math.round(h/24);
  return d===1?'אתמול':d===2?'לפני יומיים':'לפני '+d+' ימים';
}
function pairBadgeCount(){
  pairLoad();
  var n=P.incoming.filter(function(i){return i.st==='pending'}).length;
  if(!PAIR_ON)return n+P.alerts.filter(function(a){return !a.read}).length;
  var seen=pairLocal().seen||0;
  return n+pairMatches().filter(function(r){return r.at>seen}).length;
}
function pairPaintBadge(){
  var b=document.getElementById('bellN');if(!b)return;
  var n=pairBadgeCount();b.textContent=n?String(n):'';b.hidden=!n;
}
function pairShowBanner(title,text,act,id){
  pairBanner={title:title,text:text,act:act,id:id||''};
  clearTimeout(pairBannerTimer);
  pairBannerTimer=setTimeout(function(){pairBanner=null;redraw()},7000);
}
function pairSure(act,id,question,yes){
  return '<div class="sure" role="group" aria-label="'+esc(question)+'"><span class="note">'+esc(question)+'</span><div class="row"><button class="btn sm danger" data-act="'+act+'" data-id="'+id+'" data-sure="1">'+yes+'</button><button class="btn sm quiet" data-act="pair-unsure">לא</button></div></div>';
}
function pairAsking(act,id){return !!pairConfirm&&pairConfirm.act===act&&pairConfirm.id===id}
function pairDemoLink(act,id,text){return PAIR_ON?'':'<button class="linkbtn demo" data-act="'+act+'" data-id="'+id+'">'+text+'</button>'}

/* ---------- the list of open requests ---------- */
function pairRow(r){
  var st=P.out[r.id],foot;
  if(r.mine){
    var inc=P.incoming.find(function(i){return i.reqId===r.id&&i.st!=='declined'});
    foot=inc&&inc.st==='matched'
      ?'<div class="row"><span class="pill ok">יש התאמה</span><button class="go in" data-act="pair-match" data-id="'+r.id+'">לפרטי ההתאמה</button></div>'
      :'<div class="row"><span class="pill plain">הבקשה שלך</span><span class="pill plain">'+(inc?'יש פנייה שמחכה לך':'מחכים לשותף')+'</span></div>'+
        (inc?'':pairDemoLink('pair-demo-incoming',r.id,'דמו: להדגים שמישהו פונה אליך'));
  }else if(st==='matched'){
    foot='<div class="row"><span class="pill ok">יש התאמה</span></div><button class="go in" data-act="pair-match" data-id="'+r.id+'">לפרטי ההתאמה</button>';
  }else if(st==='pending'){
    foot='<div class="row"><span class="pill warn">הפנייה נשלחה · מחכים לאישור</span></div>'+pairDemoLink('pair-demo-accept',r.id,'דמו: להדגים אישור מהצד השני');
  }else if(st==='declined'){
    foot='<div class="row"><span class="pill plain">לא התאים הפעם</span></div>';
  }else{
    foot='<button class="go" data-act="pair-join" data-id="'+r.id+'">נלמד יחד</button>';
  }
  return '<div class="card pairrow"><div class="row between"><h4>'+esc(pairTopic(r.topic))+'</h4><span class="ago">'+pairAgo(r.at)+'</span></div>'+
    '<div class="meta"><b>'+esc(r.who)+'</b> · '+esc(r.when)+' · '+esc(r.where)+'</div>'+
    '<div class="row"><span class="pill plain">'+PAIR_LEVEL[r.level]+'</span></div>'+
    (r.note?'<div class="said">'+esc(r.note)+'</div>':'')+foot+'</div>';
}
function viewPair(){
  pairLoad();
  if(!P.loaded)return '<div class="empty" role="status"><b>רק רגע</b>טוענים את הבקשות.</div>';
  if(P.error)return '<div class="empty"><b>אין חיבור לשרת כרגע</b>בודקים את האינטרנט ומנסים שוב.</div><button class="btn wide" data-act="pair-retry">ניסיון נוסף</button>';
  var open=P.reqs.filter(function(r){return !r.hidden}).sort(function(a,b){return b.at-a.at});
  var used=PAIR_TOPICS.filter(function(t){return open.some(function(r){return r.topic===t[0]})});
  if(pairFilter!=='all'&&!used.some(function(t){return t[0]===pairFilter}))pairFilter='all';
  var shown=pairFilter==='all'?open:open.filter(function(r){return r.topic===pairFilter});
  return '<div class="dayhead plain"><h3>מי מחפש שותף ללימוד</h3><span>'+(open.length===0?'עוד אין בקשות':open.length===1?'בקשה אחת פתוחה':open.length+' בקשות פתוחות')+'</span></div>'+
    (open.length?'<div class="filters scrollx">'+[['all','כל הנושאים']].concat(used).map(function(t){
      return '<button class="fchip'+(pairFilter===t[0]?' on':'')+'" data-act="pair-filter" data-t="'+esc(t[0])+'" aria-pressed="'+(pairFilter===t[0])+'">'+esc(t[1])+'</button>'}).join('')+'</div>'+
      '<div class="list">'+shown.map(pairRow).join('')+'</div>'
      :'<div class="empty"><b>עוד אין בקשות פתוחות</b>אפשר לפתוח את הראשונה.</div>')+
    '<div class="panel"><h3>'+(open.length?'לא מצאת את הנושא שלך?':'מה בא לך ללמוד?')+'</h3><div class="note">'+(PAIR_ON?'פותחים בקשה משלך, ומי שסימן את הנושא רואה אותה בפעמון.':'פותחים בקשה משלך, ומי שסימן את הנושא מקבל התראה.')+'</div>'+
    '<button class="btn wide" data-act="pair-new">פתיחת בקשה לשותף</button></div>'+
    (PAIR_ON?'<div class="hintbox">באתר מוצגים רק שם פרטי ואות ראשונה של שם המשפחה. מספר טלפון מוצג רק אחרי ששני הצדדים אישרו.</div>'
            :'<div class="hintbox"><b>דמו.</b> הבקשות כאן הן דוגמאות, ומה שמוסיפים נשמר רק במכשיר הזה. מספר טלפון מוצג רק אחרי ששני הצדדים אישרו.</div>');
}

/* ---------- "mine": who turned to me, my matches, what I asked for ---------- */
function viewPairMine(){
  pairLoad();
  var rows=[];
  if(!P.loaded)return '<div class="dayhead plain"><h3>השותפים שלי ללימוד</h3><span>טוענים</span></div>';
  if(P.error)return '<div class="dayhead plain"><h3>השותפים שלי ללימוד</h3><span>אין חיבור</span></div><div class="note">לא הצלחנו לטעון את ההתאמות שלך כרגע.</div><div class="row"><button class="btn sm quiet" data-act="pair-retry">ניסיון נוסף</button></div>';
  P.incoming.filter(function(i){return i.st==='pending'}).forEach(function(i){
    var r=pairReq(i.reqId);if(!r)return;
    rows.push('<div class="card"><div class="row between"><h4>'+esc(i.who)+' רוצה ללמוד איתך</h4><span class="pill warn">מחכה לך</span></div>'+
      '<div class="meta">'+esc(pairTopic(r.topic))+' · '+esc(r.when)+' · '+esc(r.where)+'</div>'+
      '<div class="row"><button class="btn sm" data-act="pair-approve" data-id="'+i.id+'">מאשרים</button><button class="btn sm quiet" data-act="pair-decline" data-id="'+i.id+'">לא הפעם</button></div>'+
      '<div class="note">אחרי אישור, שניכם רואים את הטלפון אחד של השני.</div></div>');
  });
  P.reqs.forEach(function(r){
    var inc=r.mine?P.incoming.find(function(i){return i.reqId===r.id&&i.st==='matched'}):null;
    if(!inc&&P.out[r.id]!=='matched')return;
    var end=inc?['pair-remove','להסיר את הבקשה ולסיים את ההתאמה?','הסרת הבקשה']:['pair-cancel','לבטל את ההתאמה?','ביטול ההתאמה'];
    rows.push('<div class="card"><div class="row between"><h4>'+esc(pairTopic(r.topic))+'</h4><span class="pill ok">יש התאמה</span></div>'+
      '<div class="meta">עם '+esc(inc?inc.who:r.who)+' · '+esc(r.when)+' · '+esc(r.where)+'</div>'+
      (pairAsking(end[0],r.id)?pairSure(end[0],r.id,end[1],'כן'):
        '<div class="row"><button class="btn sm" data-act="pair-match" data-id="'+r.id+'">לפרטי ההתאמה</button>'+(PAIR_ON?'<button class="btn sm quiet" data-act="'+end[0]+'" data-id="'+r.id+'">'+end[2]+'</button>':'')+'</div>')+'</div>');
  });
  P.reqs.forEach(function(r){
    var st=P.out[r.id];
    if(st==='pending')
      rows.push('<div class="card"><div class="row between"><h4>'+esc(pairTopic(r.topic))+'</h4><span class="pill warn">מחכים לאישור</span></div>'+
        '<div class="meta">פנית אל '+esc(r.who)+' · '+esc(r.when)+'</div>'+
        '<div class="row"><button class="btn sm quiet" data-act="pair-cancel" data-id="'+r.id+'">ביטול הפנייה</button></div>'+
        pairDemoLink('pair-demo-accept',r.id,'דמו: להדגים אישור מהצד השני')+'</div>');
    else if(st==='declined'||st==='closed'||st==='passed')
      rows.push('<div class="card"><div class="row between"><h4>'+esc(pairTopic(r.topic))+'</h4><span class="pill plain">'+(st==='closed'?'הבקשה הוסרה':st==='passed'?'נמצא שותף אחר':'לא התאים הפעם')+'</span></div>'+
        '<div class="meta">פנית אל '+esc(r.who)+' · '+esc(r.when)+'</div></div>');
    /* connected: an open request of mine can always be taken down, also while someone waits for an answer */
    if(r.mine&&(PAIR_ON?!r.hidden:!P.incoming.some(function(i){return i.reqId===r.id&&i.st!=='declined'})))
      rows.push('<div class="card"><div class="row between"><h4>'+esc(pairTopic(r.topic))+'</h4><span class="pill plain">'+(P.incoming.some(function(i){return i.reqId===r.id&&i.st==='pending'})?'יש פנייה שמחכה לך':'מחכים לשותף')+'</span></div>'+
        '<div class="meta">הבקשה שלך · '+esc(r.when)+' · '+esc(r.where)+'</div>'+
        (pairAsking('pair-remove',r.id)?pairSure('pair-remove',r.id,'להסיר את הבקשה?','כן, להסיר'):
          '<div class="row"><button class="btn sm quiet" data-act="pair-remove" data-id="'+r.id+'">הסרת הבקשה</button></div>')+
        pairDemoLink('pair-demo-incoming',r.id,'דמו: להדגים שמישהו פונה אליך')+'</div>');
  });
  var html='<div class="dayhead plain"><h3>השותפים שלי ללימוד</h3><span>'+(rows.length?rows.length===1?'פריט אחד':rows.length+' פריטים':'עוד אין')+'</span></div>';
  html+=rows.length?'<div class="list">'+rows.join('')+'</div>'
    :'<div class="empty"><b>עוד לא פנית לאף אחד</b>בוחרים נושא, רואים מי מחפש, ולוחצים "נלמד יחד".</div><button class="btn wide" data-act="tab" data-t="pair">למי שמחפש שותף</button>';
  if(PAIR_ON&&P.known)html+=pairAsking('pair-forget','me')
    ?pairSure('pair-forget','me','למחוק את השם והטלפון שלך, את הבקשות ואת הפניות?','כן, למחוק')
    :'<button class="linkbtn demo" data-act="pair-forget" data-id="me">מחיקת הפרטים שלי מההתאמות</button>';
  return html;
}

/* ---------- the rabbi's view (connected only): requests and how they stand, with no phone numbers ---------- */
function viewPairAdmin(){
  if(!pairAdmin)return '<div class="empty" role="status"><b>רק רגע</b>טוענים את הבקשות.</div>';
  if(pairAdmin.error)return '<div class="empty"><b>לא הצלחנו לטעון את הבקשות</b>בודקים את האינטרנט ומנסים שוב.</div><button class="btn wide" data-act="mtab" data-t="pairs">ניסיון נוסף</button>';
  var open=pairAdmin.requests.filter(function(r){return r.status==='open'}).length,matched=pairAdmin.requests.length-open;
  return '<div class="note">'+(pairAdmin.requests.length?'פתוחות: '+open+' · התאמות: '+matched+'. ':'')+'מספרי טלפון לא מוצגים כאן.</div>'+
    (pairAdmin.requests.length?'<div class="list">'+pairAdmin.requests.map(function(r){
      return '<div class="card"><div class="row between"><h4>'+esc(pairTopic(r.topic))+'</h4>'+(r.status==='matched'?'<span class="pill ok">התאמה עם '+esc(r.partner||'')+'</span>':'<span class="pill plain">'+(r.waiting?r.waiting===1?'פנייה אחת מחכה':r.waiting+' פניות מחכות':'מחכים לשותף')+'</span>')+'</div>'+
        '<div class="meta"><b>'+esc(r.who)+'</b> · '+esc(pairWhenText(r.part,r.days))+' · '+esc(pairLabel(PAIR_PLACES,r.place))+' · '+pairAgo(r.at)+'</div>'+
        (r.note?'<div class="said">'+esc(r.note)+'</div>':'')+
        (pairAsking('pair-admin-remove',r.id)?pairSure('pair-admin-remove',r.id,'להסיר את הבקשה מהאתר?','כן, להסיר'):
          '<div class="row"><button class="btn sm quiet" data-act="pair-admin-remove" data-id="'+r.id+'">הסרה מהאתר</button></div>')+'</div>';
    }).join('')+'</div>':'<div class="empty"><b>עוד אין בקשות לשותף</b>כשמישהו יפתח בקשה, היא תופיע כאן.</div>');
}
async function pairAdminLoad(){
  var r;
  try{r=await rpc('manager_pairs',{p_token:token()})}catch(e){pairAdmin={requests:[],error:true};throw e}
  pairAdmin=r&&r.ok?r:{requests:[],error:true};
  return r;
}

/* ---------- sheets ---------- */
function pairWho(){
  var m=me||{};
  return '<div class="field"><label for="pr-name">שם מלא</label><input id="pr-name" name="name" maxlength="40" autocomplete="name" value="'+fval('pair','name',m.name)+'"></div>'+
    '<div class="field"><label for="pr-phone">טלפון נייד</label><input id="pr-phone" name="phone" inputmode="tel" autocomplete="tel" dir="ltr" placeholder="050-0000000" value="'+fval('pair','phone',m.phone?fmtPhone(m.phone):'')+'"></div>';
}
function pairOpts(list,sel){return list.map(function(o){return '<option value="'+esc(o[0])+'"'+(o[0]===sel?' selected':'')+'>'+esc(o[1])+'</option>'}).join('')}
function pairSheet(){
  pairLoad();
  var s=ui.sheet,r=s.id?pairReq(s.id):null,body='',title='',d=ui.draft.pair||{};
  var err=ui.err.pair?'<div class="err" role="alert">'+esc(ui.err.pair)+'</div>':'';
  if(s.pair==='join'&&r){
    title='נלמד יחד: '+pairTopic(r.topic);
    body='<dl class="facts"><dt>עם מי</dt><dd>'+esc(r.who)+'</dd><dt>מתי</dt><dd>'+esc(r.when)+'</dd><dt>איפה</dt><dd>'+esc(r.where)+'</dd><dt>רמה</dt><dd>'+PAIR_LEVEL[r.level]+'</dd></dl>'+
      (r.note?'<div class="said">'+esc(r.note)+'</div>':'')+err+
      '<form data-form="pair-join" novalidate style="display:flex;flex-direction:column;gap:10px">'+pairWho()+
      '<button class="btn wide" type="submit">שליחת פנייה</button>'+
      '<div class="note">הטלפון שלך לא מוצג באתר. הוא עובר לצד השני רק אחרי ששניכם אישרתם.</div></form>';
  }else if(s.pair==='new'){
    title='פתיחת בקשה לשותף';
    body=err+'<form data-form="pair-new" novalidate style="display:flex;flex-direction:column;gap:10px">'+
      '<div class="field"><label for="pr-topic">מה רוצים ללמוד</label><select id="pr-topic" name="topic">'+pairOpts(PAIR_TOPICS,d.topic||PAIR_TOPICS[0][0])+'</select></div>'+
      '<div class="field"><label for="pr-when">מתי נוח</label><select id="pr-when" name="part">'+pairOpts(PAIR_PARTS,d.part||'evening')+'</select></div>'+
      '<div class="field"><label for="pr-days">ימים שנוחים לך (לא חובה)</label><input id="pr-days" name="days" maxlength="30" placeholder="למשל: שני או רביעי" value="'+fval('pair','days','')+'"></div>'+
      '<div class="field"><label for="pr-where">איפה</label><select id="pr-where" name="place">'+pairOpts(PAIR_PLACES,d.place||PAIR_PLACES[0][0])+'</select></div>'+
      '<div class="field"><label for="pr-level">רמה</label><select id="pr-level" name="level">'+pairOpts(Object.keys(PAIR_LEVEL).map(function(k){return [k,PAIR_LEVEL[k]]}),d.level||'new')+'</select></div>'+
      '<div class="field"><label for="pr-note">כמה מילים (לא חובה)</label><input id="pr-note" name="note" maxlength="90" value="'+fval('pair','note','')+'"></div>'+
      pairWho()+'<button class="btn wide" type="submit">פרסום הבקשה</button>'+
      '<div class="note">באתר מוצגים רק השם הפרטי והאות הראשונה של שם המשפחה. הטלפון נחשף רק אחרי אישור של שניכם.</div></form>';
  }else if(s.pair==='match'&&r){
    var inc=r.mine?P.incoming.find(function(i){return i.reqId===r.id&&i.st==='matched'}):null;
    var who=inc?(inc.name||inc.who):(r.name||r.who),phone=(inc?inc.phone:r.phone)||'',real=/^05\d{8}$/.test(phone);
    title='יש שותף ללימוד';
    body='<div class="okmsg" role="status">שניכם אישרתם. אפשר לקבוע.</div>'+
      '<dl class="facts"><dt>מה</dt><dd>'+esc(pairTopic(r.topic))+'</dd><dt>עם מי</dt><dd>'+esc(who)+'</dd>'+
      '<dt>טלפון</dt><dd>'+(PAIR_ON&&real
        ?'<a class="ltr" data-pair-phone href="tel:'+phone+'"><b>'+fmtPhone(phone)+'</b></a>'
        :'<b class="ltr" data-pair-phone>'+esc(real?fmtPhone(phone):phone)+'</b>'+(PAIR_ON?'':'<br><span class="note">מספר לדוגמה, כי זה דמו.</span>'))+'</dd>'+
      '<dt>מתי</dt><dd>'+esc(r.when)+'</dd><dt>איפה</dt><dd>'+esc(r.where)+'</dd></dl>'+
      '<div class="hintbox">מה עכשיו: שולחים הודעה, קובעים מפגש ראשון של חצי שעה, ומתחילים.</div>'+
      '<button class="btn quiet wide" data-act="close-sheet">סגירה</button>';
  }else if(s.pair==='alerts'){
    title='התראות';
    var list=PAIR_ON
      ?pairMatches().sort(function(a,b){return b.at-a.at}).map(function(q){return {id:q.id,text:pairTopic(q.topic)+' · '+q.who,at:q.at,fresh:q.at>(s.since||0)}})
      :P.alerts.slice().sort(function(a,b){return b.at-a.at}).map(function(a){return {id:a.reqId,text:a.text,at:a.at,fresh:false}});
    body='<div class="note">'+(PAIR_ON?'מסמנים נושאים שמעניינים אותך, ורואים כאן כשמישהו מחפש בהם שותף.':'מסמנים נושאים שמעניינים אותך, ומקבלים התראה רק כשמישהו מחפש בהם שותף.')+'</div>'+
      '<div class="topics">'+PAIR_TOPICS.map(function(t){var on=P.topics.indexOf(t[0])>=0;
        return '<button class="topic'+(on?' on':'')+'" data-act="pair-topic" data-t="'+esc(t[0])+'" aria-pressed="'+on+'">'+esc(t[1])+'</button>'}).join('')+'</div>'+
      (list.length?'<div class="list">'+list.map(function(a){
        return '<button class="card alertrow" data-act="pair-open" data-id="'+a.id+'"><div class="row between"><h4>'+esc(a.text)+'</h4><span class="ago">'+(a.fresh?'חדש · ':'')+pairAgo(a.at)+'</span></div><div class="meta">כי סימנת את הנושא הזה</div></button>'}).join('')+'</div>'
        :'<div class="empty">'+(P.topics.length?(PAIR_ON?'עוד אין בקשות בנושאים שסימנת.':'עוד אין התראות בנושאים שסימנת.'):'עוד לא סימנת נושאים.')+'</div>')+
      (PAIR_ON?'<div class="hintbox">ההתראות מוצגות כאן, כשהאתר פתוח. שליחה לטלפון עוד לא מחוברת.</div>'
        :'<button class="linkbtn demo" data-act="pair-demo-alert">דמו: להדגים התראה על בקשה חדשה</button>'+
         '<div class="hintbox"><b>דמו.</b> כאן ההתראה מוצגת בתוך האתר. שליחה לטלפון תחובר אחרי שייבחר שירות לכך.</div>');
  }else return '';
  return '<div class="scrim" data-act="close-sheet"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sh-title">'+
    '<button class="iconbtn x" data-act="close-sheet" aria-label="סגירה">✕</button><h2 id="sh-title">'+esc(title)+'</h2>'+body+'</div></div>';
}
function pairBannerHtml(){
  if(!pairBanner)return '';
  return '<button class="notif" data-act="'+pairBanner.act+'" data-id="'+esc(pairBanner.id)+'" role="status"><span class="n-app">לומדים יחד בלהבים · עכשיו</span><b>'+esc(pairBanner.title)+'</b><span>'+esc(pairBanner.text)+'</span><small>'+(PAIR_ON?'ההתראה מוצגת באתר בלבד.':'כך תיראה התראה. בדמו היא מוצגת באתר בלבד.')+'</small></button>';
}

/* ---------- actions ---------- */
/* a step that cannot be taken back asks once before it runs */
function pairAsk(name,el,id){
  if(el.getAttribute('data-sure')){pairConfirm=null;return true}
  pairConfirm={act:name,id:id};return false;
}
async function pairSend(fn,args){
  var r=await rpc(fn,args);
  if(!r||!r.ok){toast(pairErr(r));await pairRefresh(true);return false}
  await pairRefresh(true);
  return true;
}
async function pairAct(name,el){
  pairLoad();
  var id=el.getAttribute('data-id'),r=id?pairReq(id):null,x;
  if(name!=='pair-remove'&&name!=='pair-cancel'&&name!=='pair-forget'&&name!=='pair-admin-remove')pairConfirm=null;
  switch(name){
    case 'pair-filter':pairFilter=el.getAttribute('data-t');break;
    case 'pair-unsure':break;
    case 'pair-retry':await pairRefresh(false);break;
    case 'pair-join':if(r){ui.sheet={pair:'join',id:id};ui.err={};delete ui.draft.pair}break;
    case 'pair-new':ui.sheet={pair:'new'};ui.err={};delete ui.draft.pair;break;
    case 'pair-alerts':
      pairBanner=null;
      if(PAIR_ON){x=pairLocal();ui.sheet={pair:'alerts',since:x.seen||0};x.seen=Date.now();pairLocalSave(x)}
      else{ui.sheet={pair:'alerts'};P.alerts.forEach(function(a){a.read=true})}
      break;
    case 'pair-open':
      pairBanner=null;
      if(r&&!r.mine&&!r.hidden&&!P.out[id]){ui.tab='pair';ui.sheet={pair:'join',id:id};ui.err={};delete ui.draft.pair}
      else{ui.sheet=null;ui.tab=r&&!r.mine&&!r.hidden?'pair':'mine'}
      break;
    case 'pair-mine':pairBanner=null;ui.sheet=null;ui.tab='mine';break;
    case 'pair-match':pairBanner=null;if(r)ui.sheet={pair:'match',id:id};break;
    case 'pair-approve':
      x=P.incoming.find(function(i){return i.id===id});if(!x)break;
      if(PAIR_ON){if(!await pairSend('pair_decide',{p_device:device(),p_ask:id,p_approve:true}))break}
      else x.st='matched';
      ui.sheet={pair:'match',id:x.reqId};toast('אישרת. יש התאמה');
      break;
    case 'pair-decline':
      x=P.incoming.find(function(i){return i.id===id});if(!x)break;
      if(PAIR_ON){if(!await pairSend('pair_decide',{p_device:device(),p_ask:id,p_approve:false}))break}
      else x.st='declined';
      toast('הפנייה נדחתה. הבקשה שלך נשארת פתוחה');
      break;
    case 'pair-cancel':
      if(!r||!P.out[id])break;
      if(P.out[id]==='matched'&&!pairAsk(name,el,id))break;
      pairConfirm=null;
      if(PAIR_ON){if(!await pairSend('pair_cancel_ask',{p_device:device(),p_ask:P.askOf[id]}))break}
      else delete P.out[id];
      ui.sheet=null;toast('הפנייה בוטלה');
      break;
    case 'pair-remove':
      if(!r||!r.mine||!pairAsk(name,el,id))break;
      if(PAIR_ON){if(!await pairSend('pair_remove_request',{p_device:device(),p_request:id}))break}
      else{P.reqs=P.reqs.filter(function(q){return q.id!==id});P.incoming=P.incoming.filter(function(i){return i.reqId!==id})}
      ui.sheet=null;toast('הבקשה הוסרה');
      break;
    case 'pair-forget':
      if(!PAIR_ON||!pairAsk(name,el,'me'))break;
      if(await pairSend('pair_forget',{p_device:device()})){
        /* the name and phone kept in this browser for filling forms go too, and so do the marked topics */
        me=null;sset('localStorage','shiurim-me',null);sset('localStorage',PAIR_LOCAL_KEY,null);P.topics=[];
        toast('הפרטים שלך נמחקו');
      }
      break;
    case 'pair-admin-remove':
      if(!PAIR_ON||!pairAsk(name,el,id))break;
      x=await rpc('manager_pair_remove',{p_token:token(),p_request:id});
      if(await afterSession(x)){pairAdmin=null;break}
      toast(x&&x.ok?'הבקשה הוסרה מהאתר':pairErr(x));
      if(await afterSession(await pairAdminLoad()))pairAdmin=null;
      break;
    case 'pair-topic':
      x=el.getAttribute('data-t');
      if(P.topics.indexOf(x)>=0)P.topics=P.topics.filter(function(t){return t!==x});else P.topics.push(x);
      if(PAIR_ON){var L=pairLocal();L.topics=P.topics;pairLocalSave(L)}
      break;
    /* the three below exist in the demo only: they play the other person */
    case 'pair-demo-accept':
      if(!PAIR_ON&&r&&P.out[id]==='pending'){P.out[id]='matched';ui.sheet={pair:'match',id:id};
        pairShowBanner('יש התאמה','הפנייה שלך אושרה: '+pairTopic(r.topic)+' עם '+r.who+'.','pair-match',id)}
      break;
    case 'pair-demo-incoming':
      if(!PAIR_ON&&r&&r.mine&&!P.incoming.some(function(i){return i.reqId===id&&i.st!=='declined'})){
        x=PAIR_EXTRA[1+(P.n++%2)];
        P.incoming.push({id:'i'+uid(),reqId:id,who:x[0],phone:x[1],st:'pending',at:Date.now()});
        pairShowBanner(x[0]+' רוצה ללמוד איתך',pairTopic(r.topic)+'. מאשרים, ואז שניכם רואים טלפון.','pair-mine','');
      }
      break;
    case 'pair-demo-alert':
      if(PAIR_ON)break;
      if(!P.topics.length){toast('קודם מסמנים נושא אחד לפחות');break}
      x=P.topics[P.n++%P.topics.length];
      var nr={id:'d'+uid(),who:PAIR_EXTRA[0][0],phone:PAIR_EXTRA[0][1],topic:x,when:'ערב, גמיש',where:'בית הכנסת',level:'new',note:'',at:Date.now()};
      P.reqs.push(nr);
      P.alerts.push({id:'a'+uid(),text:'בקשה חדשה: '+pairTopic(x)+' · '+nr.who,reqId:nr.id,at:Date.now(),read:false});
      ui.sheet=null;
      pairShowBanner('בקשה חדשה לשותף: '+pairTopic(x),nr.who+' · ערב, גמיש · בית הכנסת','pair-open',nr.id);
      break;
  }
  pairSave();
}
async function pairSubmit(name,d){
  pairLoad();
  ui.draft.pair=d;ui.err={};
  if(String(d.name||'').length<2){ui.err.pair='צריך למלא שם מלא.';return}
  if(!validPhone(d.phone)){ui.err.pair='מספר הטלפון לא תקין. צריך מספר נייד של 10 ספרות שמתחיל ב-05.';return}
  me={name:d.name,phone:digits(d.phone)};sset('localStorage','shiurim-me',JSON.stringify(me));
  var r;
  if(name==='pair-join'){
    var q=pairReq(ui.sheet.id);
    if(!q)return;
    if(PAIR_ON){
      r=await rpc('pair_ask',{p_device:device(),p_name:d.name,p_phone:digits(d.phone),p_request:q.id});
      if(!r||!r.ok){
        ui.err.pair=pairErr(r,'כבר פנית לבקשה הזאת.');
        await pairRefresh(true);
        q=pairReq(q.id);
        if(!q||q.hidden){ui.sheet=null;toast(ui.err.pair)}
        return;
      }
      await pairRefresh(true);
    }else if(!P.out[q.id])P.out[q.id]='pending';
    toast('הפנייה נשלחה. נעדכן כשיגיע אישור');
  }else if(name==='pair-new'){
    /* the list of topics comes from the server and may have changed since the form was drawn */
    if(PAIR_ON&&!PAIR_TOPICS.some(function(t){return t[0]===d.topic})){ui.err.pair='הנושא הזה כבר לא ברשימה. בוחרים נושא אחר.';return}
    var topic=PAIR_TOPICS.some(function(t){return t[0]===d.topic})?d.topic:PAIR_TOPICS[0][0],
        part=PAIR_PARTS.some(function(t){return t[0]===d.part})?d.part:'evening',
        place=PAIR_PLACES.some(function(t){return t[0]===d.place})?d.place:PAIR_PLACES[0][0],
        level=PAIR_LEVEL[d.level]?d.level:'new';
    if(PAIR_ON){
      r=await rpc('pair_post',{p_device:device(),p_name:d.name,p_phone:digits(d.phone),p:{topic:topic,part:part,days:d.days||'',place:place,level:level,note:d.note||''}});
      if(!r||!r.ok){ui.err.pair=pairErr(r,'כבר יש לך בקשה פתוחה בנושא הזה.');return}
      await pairRefresh(true);
    }else{
      var parts=d.name.trim().split(/\s+/),shown=parts[0]+(parts.length>1?' '+parts[parts.length-1].charAt(0)+'׳':'');
      P.reqs.push({id:'m'+uid(),who:shown,topic:topic,when:pairWhenText(part,d.days),where:pairLabel(PAIR_PLACES,place),level:level,note:d.note||'',at:Date.now(),mine:true});
    }
    pairFilter='all';toast(PAIR_ON?'הבקשה פורסמה. מי שסימן את הנושא יראה אותה בפעמון':'הבקשה פורסמה. מי שסימן את הנושא יקבל התראה');
  }
  delete ui.draft.pair;ui.sheet=null;pairSave();
}
/* connected only: load once, then look again while the site is open and nothing is being typed */
function pairStart(){
  if(!PAIR_ON)return;
  function look(){
    if(document.visibilityState==='hidden'||busy||ui.sheet||pairConfirm||state.role!=='learner'||(ui.tab!=='pair'&&ui.tab!=='mine'))return;
    pairLook();
  }
  pairLook();
  setInterval(look,20000);
  document.addEventListener('visibilitychange',look);
}
