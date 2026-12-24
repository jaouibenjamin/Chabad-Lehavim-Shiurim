/* Study-partner matching: someone wants to learn a topic and looks for a partner.
   In this demo it lives in the browser only. The open requests are built-in samples, and whatever the visitor
   adds is kept on this device. Nothing here goes to the server, and no message or alert leaves the site.
   A phone number is shown only after both sides agreed. */
'use strict';
var PAIR_KEY='shiurim-pair-demo-v1';
var PAIR_TOPICS=[['parasha','פרשת השבוע'],['tanakh','תנ״ך'],['avot','פרקי אבות'],['talmud','תלמוד למתחילים'],['hasidut','חסידות'],['halakha','הלכה יומיומית'],['holidays','חגים ומועדים'],['thought','מחשבת ישראל']];
var PAIR_WHEN=['בוקר','צהריים','ערב','גמיש'];
var PAIR_WHERE=['בית הכנסת','בית חב״ד','בית קפה בלהבים','בזום'];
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
var P=null,pairBanner=null,pairBannerTimer=null,pairFilter='all';

function pairTopic(k){var t=PAIR_TOPICS.find(function(x){return x[0]===k});return t?t[1]:k}
function pairSeed(){
  var now=Date.now();
  return {v:1,reqs:PAIR_SAMPLES.map(function(s,i){return {id:'s'+(i+1),who:s[0],topic:s[1],when:s[2],where:s[3],level:s[4],note:s[5],at:now-s[6]*36e5,phone:s[7]}}),
    out:{},incoming:[],topics:[],alerts:[],n:0};
}
function pairLoad(){
  if(P)return P;
  try{var d=JSON.parse(sget('localStorage',PAIR_KEY)||'null');if(d&&d.v===1)P=d}catch(e){}
  if(!P)P=pairSeed();
  return P;
}
function pairSave(){sset('localStorage',PAIR_KEY,JSON.stringify(P))}
function pairReset(){P=pairSeed();pairBanner=null;pairFilter='all';pairSave()}
function pairReq(id){return pairLoad().reqs.find(function(r){return r.id===id})}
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
  return P.alerts.filter(function(a){return !a.read}).length+P.incoming.filter(function(i){return i.st==='pending'}).length;
}
function pairPaintBadge(){
  var b=document.getElementById('bellN');if(!b)return;
  var n=pairBadgeCount();b.textContent=n?String(n):'';b.hidden=!n;
}
function pairShowBanner(title,text,act,id){
  pairBanner={title:title,text:text,act:act,id:id||''};
  clearTimeout(pairBannerTimer);
  pairBannerTimer=setTimeout(function(){pairBanner=null;render()},7000);
}

/* ---------- the list of open requests ---------- */
function pairRow(r){
  var st=P.out[r.id],foot;
  if(r.mine){
    var inc=P.incoming.find(function(i){return i.reqId===r.id&&i.st!=='declined'});
    foot=inc&&inc.st==='matched'
      ?'<div class="row"><span class="pill ok">יש התאמה</span><button class="go in" data-act="pair-match" data-id="'+r.id+'">לפרטי ההתאמה</button></div>'
      :'<div class="row"><span class="pill plain">הבקשה שלך</span><span class="pill plain">'+(inc?'יש פנייה שמחכה לך':'מחכים לשותף')+'</span></div>'+
        (inc?'':'<button class="linkbtn demo" data-act="pair-demo-incoming" data-id="'+r.id+'">דמו: להדגים שמישהו פונה אליך</button>');
  }else if(st==='matched'){
    foot='<div class="row"><span class="pill ok">יש התאמה</span></div><button class="go in" data-act="pair-match" data-id="'+r.id+'">לפרטי ההתאמה</button>';
  }else if(st==='pending'){
    foot='<div class="row"><span class="pill warn">הפנייה נשלחה · מחכים לאישור</span></div><button class="linkbtn demo" data-act="pair-demo-accept" data-id="'+r.id+'">דמו: להדגים אישור מהצד השני</button>';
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
  var open=P.reqs.slice().sort(function(a,b){return b.at-a.at});
  var used=PAIR_TOPICS.filter(function(t){return open.some(function(r){return r.topic===t[0]})});
  var shown=pairFilter==='all'?open:open.filter(function(r){return r.topic===pairFilter});
  return '<div class="dayhead plain"><h3>מי מחפש שותף ללימוד</h3><span>'+(open.length===1?'בקשה אחת פתוחה':open.length+' בקשות פתוחות')+'</span></div>'+
    '<div class="filters scrollx">'+[['all','כל הנושאים']].concat(used).map(function(t){
      return '<button class="fchip'+(pairFilter===t[0]?' on':'')+'" data-act="pair-filter" data-t="'+t[0]+'" aria-pressed="'+(pairFilter===t[0])+'">'+t[1]+'</button>'}).join('')+'</div>'+
    '<div class="list">'+shown.map(pairRow).join('')+'</div>'+
    '<div class="panel"><h3>לא מצאת את הנושא שלך?</h3><div class="note">פותחים בקשה משלך, ומי שסימן את הנושא מקבל התראה.</div>'+
    '<button class="btn wide" data-act="pair-new">פתיחת בקשה לשותף</button></div>'+
    '<div class="hintbox"><b>דמו.</b> הבקשות כאן הן דוגמאות, ומה שמוסיפים נשמר רק במכשיר הזה. מספר טלפון מוצג רק אחרי ששני הצדדים אישרו.</div>';
}

/* ---------- "mine": what I asked for, who turned to me, my matches ---------- */
function viewPairMine(){
  pairLoad();
  var html='',rows=[];
  P.incoming.filter(function(i){return i.st==='pending'}).forEach(function(i){
    var r=pairReq(i.reqId);if(!r)return;
    rows.push('<div class="card"><div class="row between"><h4>'+esc(i.who)+' רוצה ללמוד איתך</h4><span class="pill warn">מחכה לך</span></div>'+
      '<div class="meta">'+esc(pairTopic(r.topic))+' · '+esc(r.when)+' · '+esc(r.where)+'</div>'+
      '<div class="row"><button class="btn sm" data-act="pair-approve" data-id="'+i.id+'">מאשרים</button><button class="btn sm quiet" data-act="pair-decline" data-id="'+i.id+'">לא הפעם</button></div>'+
      '<div class="note">אחרי אישור, שניכם רואים את הטלפון אחד של השני.</div></div>');
  });
  P.reqs.forEach(function(r){
    var inc=r.mine?P.incoming.find(function(i){return i.reqId===r.id&&i.st==='matched'}):null;
    if(inc||P.out[r.id]==='matched')
      rows.push('<div class="card"><div class="row between"><h4>'+esc(pairTopic(r.topic))+'</h4><span class="pill ok">יש התאמה</span></div>'+
        '<div class="meta">עם '+esc(inc?inc.who:r.who)+' · '+esc(r.when)+' · '+esc(r.where)+'</div>'+
        '<div class="row"><button class="btn sm" data-act="pair-match" data-id="'+r.id+'">לפרטי ההתאמה</button></div></div>');
  });
  P.reqs.forEach(function(r){
    if(P.out[r.id]==='pending')
      rows.push('<div class="card"><div class="row between"><h4>'+esc(pairTopic(r.topic))+'</h4><span class="pill warn">מחכים לאישור</span></div>'+
        '<div class="meta">פנית אל '+esc(r.who)+' · '+esc(r.when)+'</div>'+
        '<button class="linkbtn demo" data-act="pair-demo-accept" data-id="'+r.id+'">דמו: להדגים אישור מהצד השני</button></div>');
    if(r.mine&&!P.incoming.some(function(i){return i.reqId===r.id&&i.st!=='declined'}))
      rows.push('<div class="card"><div class="row between"><h4>'+esc(pairTopic(r.topic))+'</h4><span class="pill plain">מחכים לשותף</span></div>'+
        '<div class="meta">הבקשה שלך · '+esc(r.when)+' · '+esc(r.where)+'</div>'+
        '<div class="row"><button class="btn sm quiet" data-act="pair-remove" data-id="'+r.id+'">הסרת הבקשה</button></div>'+
        '<button class="linkbtn demo" data-act="pair-demo-incoming" data-id="'+r.id+'">דמו: להדגים שמישהו פונה אליך</button></div>');
  });
  html+='<div class="dayhead plain"><h3>השותפים שלי ללימוד</h3><span>'+(rows.length?rows.length===1?'פריט אחד':rows.length+' פריטים':'עוד אין')+'</span></div>';
  html+=rows.length?'<div class="list">'+rows.join('')+'</div>'
    :'<div class="empty"><b>עוד לא פנית לאף אחד</b>בוחרים נושא, רואים מי מחפש, ולוחצים "נלמד יחד".</div><button class="btn wide" data-act="tab" data-t="pair">למי שמחפש שותף</button>';
  return html;
}

/* ---------- sheets ---------- */
function pairWho(){
  var m=me||{};
  return '<div class="field"><label for="pr-name">שם מלא</label><input id="pr-name" name="name" maxlength="40" autocomplete="name" value="'+fval('pair','name',m.name)+'"></div>'+
    '<div class="field"><label for="pr-phone">טלפון נייד</label><input id="pr-phone" name="phone" inputmode="tel" autocomplete="tel" dir="ltr" placeholder="050-0000000" value="'+fval('pair','phone',m.phone?fmtPhone(m.phone):'')+'"></div>';
}
function pairOpts(list,sel){return list.map(function(o){var v=Array.isArray(o)?o[0]:o,t=Array.isArray(o)?o[1]:o;return '<option value="'+esc(v)+'"'+(v===sel?' selected':'')+'>'+esc(t)+'</option>'}).join('')}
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
      '<div class="field"><label for="pr-topic">מה רוצים ללמוד</label><select id="pr-topic" name="topic">'+pairOpts(PAIR_TOPICS,d.topic||'parasha')+'</select></div>'+
      '<div class="field"><label for="pr-when">מתי נוח</label><select id="pr-when" name="when">'+pairOpts(PAIR_WHEN,d.when||'ערב')+'</select></div>'+
      '<div class="field"><label for="pr-days">ימים שנוחים לך (לא חובה)</label><input id="pr-days" name="days" maxlength="30" placeholder="למשל: שני או רביעי" value="'+fval('pair','days','')+'"></div>'+
      '<div class="field"><label for="pr-where">איפה</label><select id="pr-where" name="where">'+pairOpts(PAIR_WHERE,d.where||PAIR_WHERE[0])+'</select></div>'+
      '<div class="field"><label for="pr-level">רמה</label><select id="pr-level" name="level">'+pairOpts(Object.keys(PAIR_LEVEL).map(function(k){return [k,PAIR_LEVEL[k]]}),d.level||'new')+'</select></div>'+
      '<div class="field"><label for="pr-note">כמה מילים (לא חובה)</label><input id="pr-note" name="note" maxlength="90" value="'+fval('pair','note','')+'"></div>'+
      pairWho()+'<button class="btn wide" type="submit">פרסום הבקשה</button>'+
      '<div class="note">באתר מוצגים רק השם הפרטי והאות הראשונה של שם המשפחה. הטלפון נחשף רק אחרי אישור של שניכם.</div></form>';
  }else if(s.pair==='match'&&r){
    var inc=r.mine?P.incoming.find(function(i){return i.reqId===r.id&&i.st==='matched'}):null;
    title='יש שותף ללימוד';
    body='<div class="okmsg" role="status">שניכם אישרתם. אפשר לקבוע.</div>'+
      '<dl class="facts"><dt>מה</dt><dd>'+esc(pairTopic(r.topic))+'</dd><dt>עם מי</dt><dd>'+esc(inc?inc.who:r.who)+'</dd>'+
      '<dt>טלפון</dt><dd><b class="ltr" data-pair-phone>'+esc(inc?inc.phone:r.phone)+'</b><br><span class="note">מספר לדוגמה, כי זה דמו.</span></dd>'+
      '<dt>מתי</dt><dd>'+esc(r.when)+'</dd><dt>איפה</dt><dd>'+esc(r.where)+'</dd></dl>'+
      '<div class="hintbox">מה עכשיו: שולחים הודעה, קובעים מפגש ראשון של חצי שעה, ומתחילים.</div>'+
      '<button class="btn quiet wide" data-act="close-sheet">סגירה</button>';
  }else if(s.pair==='alerts'){
    title='התראות';
    body='<div class="note">מסמנים נושאים שמעניינים אותך, ומקבלים התראה רק כשמישהו מחפש בהם שותף.</div>'+
      '<div class="topics">'+PAIR_TOPICS.map(function(t){var on=P.topics.indexOf(t[0])>=0;
        return '<button class="topic'+(on?' on':'')+'" data-act="pair-topic" data-t="'+t[0]+'" aria-pressed="'+on+'">'+t[1]+'</button>'}).join('')+'</div>'+
      (P.alerts.length?'<div class="list">'+P.alerts.slice().sort(function(a,b){return b.at-a.at}).map(function(a){
        return '<button class="card alertrow" data-act="pair-open" data-id="'+a.reqId+'"><div class="row between"><h4>'+esc(a.text)+'</h4><span class="ago">'+pairAgo(a.at)+'</span></div><div class="meta">כי סימנת את הנושא הזה</div></button>'}).join('')+'</div>'
        :'<div class="empty">'+(P.topics.length?'עוד אין התראות בנושאים שסימנת.':'עוד לא סימנת נושאים.')+'</div>')+
      '<button class="linkbtn demo" data-act="pair-demo-alert">דמו: להדגים התראה על בקשה חדשה</button>'+
      '<div class="hintbox"><b>דמו.</b> כאן ההתראה מוצגת בתוך האתר. שליחה לטלפון תחובר אחרי שייבחר שירות לכך.</div>';
  }else return '';
  return '<div class="scrim" data-act="close-sheet"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sh-title">'+
    '<button class="iconbtn x" data-act="close-sheet" aria-label="סגירה">✕</button><h2 id="sh-title">'+esc(title)+'</h2>'+body+'</div></div>';
}
function pairBannerHtml(){
  if(!pairBanner)return '';
  return '<button class="notif" data-act="'+pairBanner.act+'" data-id="'+pairBanner.id+'" role="status"><span class="n-app">לומדים יחד בלהבים · עכשיו</span><b>'+esc(pairBanner.title)+'</b><span>'+esc(pairBanner.text)+'</span><small>כך תיראה התראה. בדמו היא מוצגת באתר בלבד.</small></button>';
}

/* ---------- actions ---------- */
function pairAct(name,el){
  pairLoad();
  var id=el.getAttribute('data-id'),r=id?pairReq(id):null,x;
  switch(name){
    case 'pair-filter':pairFilter=el.getAttribute('data-t');break;
    case 'pair-join':if(r){ui.sheet={pair:'join',id:id};ui.err={};delete ui.draft.pair}break;
    case 'pair-new':ui.sheet={pair:'new'};ui.err={};delete ui.draft.pair;break;
    case 'pair-alerts':
      ui.sheet={pair:'alerts'};P.alerts.forEach(function(a){a.read=true});pairBanner=null;break;
    case 'pair-open':
      pairBanner=null;
      if(r&&!r.mine&&!P.out[id]){ui.tab='pair';ui.sheet={pair:'join',id:id};ui.err={};delete ui.draft.pair}
      else{ui.sheet=null;ui.tab=r&&!r.mine?'pair':'mine'}
      break;
    case 'pair-mine':pairBanner=null;ui.sheet=null;ui.tab='mine';break;
    case 'pair-match':if(r)ui.sheet={pair:'match',id:id};break;
    case 'pair-demo-accept':
      if(r&&P.out[id]==='pending'){P.out[id]='matched';ui.sheet={pair:'match',id:id};
        pairShowBanner('יש התאמה','הפנייה שלך אושרה: '+pairTopic(r.topic)+' עם '+r.who+'.','pair-match',id)}
      break;
    case 'pair-demo-incoming':
      if(r&&r.mine&&!P.incoming.some(function(i){return i.reqId===id&&i.st!=='declined'})){
        x=PAIR_EXTRA[1+(P.n++%2)];
        P.incoming.push({id:'i'+uid(),reqId:id,who:x[0],phone:x[1],st:'pending',at:Date.now()});
        pairShowBanner(x[0]+' רוצה ללמוד איתך',pairTopic(r.topic)+'. מאשרים, ואז שניכם רואים טלפון.','pair-mine','');
      }
      break;
    case 'pair-approve':
      x=P.incoming.find(function(i){return i.id===id});
      if(x){x.st='matched';ui.sheet={pair:'match',id:x.reqId};toast('אישרת. יש התאמה')}
      break;
    case 'pair-decline':
      x=P.incoming.find(function(i){return i.id===id});
      if(x){x.st='declined';toast('הפנייה נדחתה. הבקשה שלך נשארת פתוחה')}
      break;
    case 'pair-remove':
      if(r&&r.mine){P.reqs=P.reqs.filter(function(q){return q.id!==id});P.incoming=P.incoming.filter(function(i){return i.reqId!==id});toast('הבקשה הוסרה')}
      break;
    case 'pair-topic':
      x=el.getAttribute('data-t');
      if(P.topics.indexOf(x)>=0)P.topics=P.topics.filter(function(t){return t!==x});else P.topics.push(x);
      break;
    case 'pair-demo-alert':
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
function pairSubmit(name,d){
  pairLoad();
  ui.draft.pair=d;ui.err={};
  if(String(d.name||'').length<2){ui.err.pair='צריך למלא שם מלא.';return}
  if(!validPhone(d.phone)){ui.err.pair='מספר הטלפון לא תקין. צריך מספר נייד של 10 ספרות שמתחיל ב-05.';return}
  me={name:d.name,phone:digits(d.phone)};sset('localStorage','shiurim-me',JSON.stringify(me));
  if(name==='pair-join'){
    var r=pairReq(ui.sheet.id);
    if(r&&!P.out[r.id]){P.out[r.id]='pending';toast('הפנייה נשלחה. נעדכן כשיגיע אישור')}
  }else if(name==='pair-new'){
    var parts=d.name.trim().split(/\s+/),who=parts[0]+(parts.length>1?' '+parts[parts.length-1].charAt(0)+'׳':'');
    P.reqs.push({id:'m'+uid(),who:who,topic:PAIR_TOPICS.some(function(t){return t[0]===d.topic})?d.topic:'parasha',when:d.when+(d.days?', '+d.days:''),where:d.where,level:PAIR_LEVEL[d.level]?d.level:'new',note:d.note||'',at:Date.now(),mine:true});
    pairFilter='all';toast('הבקשה פורסמה. מי שסימן את הנושא יקבל התראה');
  }
  delete ui.draft.pair;ui.sheet=null;pairSave();
}
