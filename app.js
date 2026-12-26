/* ============================================================
   שיעורי תורה בלהבים: פיילוט קהילתי.
   שני מצבי עבודה, אותם מסכים:
   1. מצב דמו (בלי config): נתוני דוגמה שנשמרים רק בדפדפן הזה.
   2. מצב מחובר (config.js עם כתובת ומפתח ציבורי): כל הנתונים וההרשאות בשרת.
   המסכים מדברים רק עם האובייקט api, כך שהם זהים בשני המצבים.
   ============================================================ */
var CONFIG=window.SHIURIM_CONFIG||null;
var REMOTE=!!(CONFIG&&CONFIG.url&&CONFIG.key);
var KEY='shiurim-lehavim-demo-v2';
var DAYS=['ראשון','שני','שלישי','רביעי','חמישי','שישי','שבת'];
var DAYS_S=['א׳','ב׳','ג׳','ד׳','ה׳','ו׳','ש׳'];
var LEVELS={all:'מתאים לכולם',begin:'מתחילים',adv:'מתקדמים'};
var DEMO_T={phone:'0505550101',code:'180101'},DEMO_M={phone:'0505550100',code:'578700'};
var HINTS=!REMOTE||!!CONFIG.demoHints;

function pad(n){return String(n).padStart(2,'0')}
function iso(d){return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())}
function parse(s){var p=s.split('-').map(Number);return new Date(p[0],p[1]-1,p[2])}
function addDays(d,n){return new Date(d.getFullYear(),d.getMonth(),d.getDate()+n)}
function weekStart(d){return addDays(d,-d.getDay())}
function todayIso(){return iso(new Date())}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function uid(){return Math.random().toString(36).slice(2,10)}
function mins(t){var p=t.split(':').map(Number);return p[0]*60+p[1]}
function endTime(l){var m=mins(l.start)+l.dur;return pad(Math.floor(m/60)%24)+':'+pad(m%60)}
function digits(s){return String(s||'').replace(/\D/g,'')}
function validPhone(s){return /^05\d{8}$/.test(digits(s))}
function fmtPhone(s){var d=digits(s);return d.length===10?d.slice(0,3)+'-'+d.slice(3,6)+'-'+d.slice(6):d}
function store(kind){try{var s=window[kind];s.getItem('x');return s}catch(e){return null}}
function sget(kind,k){var s=store(kind);try{return s?s.getItem(k):null}catch(e){return null}}
function sset(kind,k,v){var s=store(kind);try{if(s){if(v==null)s.removeItem(k);else s.setItem(k,v)}}catch(e){}}

/* תאריך עברי באותיות: יום, חודש ושנה */
function heLetters(n){
  var s='';while(n>=400){s+='ת';n-=400}
  s+=['','ק','ר','ש'][Math.floor(n/100)];n%=100;
  if(n===15)return s+'טו';if(n===16)return s+'טז';
  return s+['','י','כ','ל','מ','נ','ס','ע','פ','צ'][Math.floor(n/10)]+['','א','ב','ג','ד','ה','ו','ז','ח','ט'][n%10];
}
function gim(n){var s=heLetters(n);return s.length>1?s.slice(0,-1)+'״'+s.slice(-1):s+'׳'}
function hebParts(d){
  try{
    var parts=new Intl.DateTimeFormat('he-u-ca-hebrew',{day:'numeric',month:'long',year:'numeric'}).formatToParts(d);
    var day=0,month='',year=0;
    parts.forEach(function(p){if(p.type==='day')day=parseInt(p.value,10);if(p.type==='month')month=p.value;if(p.type==='year')year=parseInt(p.value,10)});
    if(!day||!month||day>30||!(year>5000&&year<6000))return null;
    return {day:gim(day),month:month,year:gim(year%1000)};
  }catch(e){return null}
}
function hebDate(d){var h=hebParts(d);return h?h.day+' ב'+h.month:''}
function nLessons(n){return n===1?'שיעור אחד':n+' שיעורים'}
function civDate(d){return d.getDate()+'.'+(d.getMonth()+1)}

/* ============ מצב דמו: "שרת" מקומי בדפדפן ============ */
var local=null;
function seed(){
  var ws=weekStart(new Date());
  var places=[
    {id:'p1',site:'בית חב״ד',room:'האולם המרכזי'},
    {id:'p2',site:'בית חב״ד',room:'חדר הלימוד'},
    {id:'p3',site:'בית הכנסת',room:'ההיכל'},
    {id:'p4',site:'בית הכנסת',room:'חדר השיעורים'}
  ];
  var staff=[
    {id:'m1',role:'manager',name:'הרב',phone:DEMO_M.phone,code:DEMO_M.code,active:true},
    {id:'t1',role:'teacher',name:'יוסף מזרחי',phone:DEMO_T.phone,code:DEMO_T.code,active:true},
    {id:'t2',role:'teacher',name:'שמואל ברק',phone:'0505550102',code:'270202',active:true},
    {id:'t3',role:'teacher',name:'דוד פרץ',phone:'0505550103',code:'360303',active:true},
    {id:'t4',role:'teacher',name:'אלון שגיא',phone:'0505550104',code:'450404',active:true}
  ];
  function L(id,t,title,desc,level,place,weekly,dayOffset,start,dur,seats,status){
    return {id:id,teacherId:t,title:title,desc:desc,level:level,placeId:place,weekly:weekly,date:iso(addDays(ws,dayOffset)),start:start,dur:dur,seats:seats,status:status};
  }
  var lessons=[
    L('l1','t4','טעמי המקרא: קריאה בתורה','לומדים לקרוא בתורה צעד אחר צעד, מההתחלה.','begin','p4',true,-7,'19:00',60,8,'approved'),
    L('l2','t1','פרשת השבוע','מבט על הפרשה עם רעיון אחד לקחת הביתה.','all','p1',true,-7,'20:15',60,30,'approved'),
    L('l3','t2','תניא למתחילים','פרק אחר פרק, בלי ידע מוקדם.','begin','p2',true,-6,'20:30',60,15,'approved'),
    L('l4','t1','הלכה למעשה: הלכות שבת','הלכות שבת מעשיות לבית ולמשפחה.','all','p3',true,-5,'19:30',45,25,'approved'),
    L('l5','t3','גמרא בעיון: מסכת ברכות','לימוד בעיון בחבורה קטנה.','adv','p4',true,-4,'20:00',90,12,'approved'),
    L('l6','t2','חסידות: מאמר השבוע','מאמר חסידות אחד, לאט ולעומק.','all','p1',true,-3,'21:00',60,30,'approved'),
    L('l7','t3','ערב עיון: הרמב״ם על התשובה','ערב לימוד חד-פעמי, פתוח לכל הקהילה.','all','p1',false,9,'20:00',90,40,'approved'),
    L('l8','t4','פרקי אבות לצעירים','משנה אחת בכל שבוע, עם שיחה פתוחה.','begin','p1',true,8,'19:00',60,20,'pending'),
    L('l9','t2','הכנה לט״ו בשבט: שבעת המינים','שיעור חד-פעמי לקראת החג.','all','p2',false,11,'20:00',60,18,'pending')
  ];
  var names=SAMPLE_NAMES,counts={l1:11,l2:14,l3:9,l4:11,l5:13,l6:6,l7:17};
  var signups=[],ts=Date.now()-1000*60*60*24*6;
  Object.keys(counts).forEach(function(id,j){
    for(var i=0;i<counts[id];i++){
      var n=(j*11+i*7)%names.length;
      signups.push({id:uid(),lessonId:id,name:names[n],phone:'05255501'+pad(n),ts:ts+=60000,mine:false});
    }
  });
  return {v:2,seedWeek:iso(ws),places:places,staff:staff,lessons:lessons,signups:signups,session:null,fails:{}};
}
var SAMPLE_NAMES=['אורי בן דוד','מיכל שחר','איתן רוזן','תמר גבאי','נדב אוחיון','שירה לביא','יונתן קדם','הדס מור','עידו שלום','רונית אשכנזי','אסף דהן','ליאת גולן','גיל נחום','אביטל צור','משה חדד','יעל שמש','רועי בכר','סיגל עמר','עמית טל','דנה אלקיים','צחי מלכה','נטע ברוך','אלעד סויסה','מורן יעקב','שי ביטון','חן אדרי','עומר זכאי','ענת פולק','ברק ששון','לימור וקנין','אריאל חזן','קרן דיין','יובל נגר','טליה סבג','אופיר ממן','רחלי אזולאי','דורון שטרן','מיה כרמי','ניר אבוטבול','הילה גרוס'];
function localLoad(){
  var s=null;
  try{s=JSON.parse(sget('localStorage',KEY)||'null')}catch(e){s=null}
  if(s&&s.v===2&&s.seedWeek){if((weekStart(new Date())-parse(s.seedWeek))/864e5>21)s=null}else s=null;
  local=s||seed();
}
function localSave(){sset('localStorage',KEY,JSON.stringify(local))}
function lView(l){
  var all=local.signups.filter(function(s){return s.lessonId===l.id}).length,t=local.staff.find(function(s){return s.id===l.teacherId})||{};
  return {id:l.id,teacherId:l.teacherId,teacherName:t.name||'',title:l.title,desc:l.desc,level:l.level,placeId:l.placeId,weekly:l.weekly,date:l.date,dow:parse(l.date).getDay(),start:l.start,dur:l.dur,seats:l.seats,status:l.status,reg:Math.min(l.seats,all),wait:Math.max(0,all-l.seats)};
}
function ranked(lessonId){
  var l=local.lessons.find(function(x){return x.id===lessonId});
  return local.signups.filter(function(s){return s.lessonId===lessonId}).sort(function(a,b){return a.ts-b.ts}).map(function(s,i){
    return {id:s.id,lessonId:s.lessonId,name:s.name,phone:s.phone,n:i+1,st:i<l.seats?'reg':'wait',pos:Math.max(0,i+1-l.seats),mine:s.mine};
  });
}
function localStaff(){return local.session?local.staff.find(function(s){return s.id===local.session.staffId&&s.active})||null:null}
function timeOverlap(a,b){var as=mins(a.start),ae=as+a.dur,bs=mins(b.start),be=bs+b.dur;return as<be&&bs<ae}
function dayOverlap(a,b){
  var ad=parse(a.date).getDay(),bd=parse(b.date).getDay();
  if(ad!==bd)return false;
  if(a.weekly&&b.weekly)return true;
  if(!a.weekly&&!b.weekly)return a.date===b.date;
  var w=a.weekly?a:b,o=a.weekly?b:a;
  return o.date>=w.date;
}
/* מונע התנגשות: אותו חדר באותה שעה, או אותו מלמד בשני מקומות */
function localClash(c,exceptId,statuses){
  var hit=null;
  local.lessons.forEach(function(l){
    if(l.id===exceptId||statuses.indexOf(l.status)<0)return;
    if(l.placeId!==c.placeId&&l.teacherId!==c.teacherId)return;
    if(!dayOverlap(c,l)||!timeOverlap(c,l))return;
    if(!hit||(l.placeId===c.placeId&&hit.placeId!==c.placeId))hit=l;
  });
  return hit?{type:hit.placeId===c.placeId?'place':'teacher',title:hit.title,placeId:hit.placeId,weekly:hit.weekly,dow:parse(hit.date).getDay(),date:hit.date,start:hit.start,dur:hit.dur}:null;
}
var localApi={
  load:async function(){
    if(!local)localLoad();
    var me=localStaff(),v={places:local.places,role:'learner',me:null,teachers:[]};
    if(me&&me.role==='teacher'){
      var own=local.lessons.filter(function(l){return l.teacherId===me.id&&l.status!=='cancelled'});
      v.role='teacher';v.me={id:me.id,name:me.name};v.lessons=own.map(lView);
      v.signups=[].concat.apply([],own.filter(function(l){return l.status==='approved'}).map(function(l){return ranked(l.id)}));
    }else if(me&&me.role==='manager'){
      var all=local.lessons.filter(function(l){return l.status!=='cancelled'});
      v.role='manager';v.me={id:me.id,name:me.name};v.lessons=all.map(lView);
      v.signups=[].concat.apply([],all.filter(function(l){return l.status==='approved'}).map(function(l){return ranked(l.id)}));
      v.teachers=local.staff.filter(function(s){return s.role==='teacher'}).map(function(t){
        return {id:t.id,name:t.name,phone:t.phone,active:t.active,lessons:local.lessons.filter(function(l){return l.teacherId===t.id&&l.status==='approved'}).length};
      });
    }else{
      var appr=local.lessons.filter(function(l){return l.status==='approved'});
      v.lessons=appr.map(lView);
      v.signups=[].concat.apply([],appr.map(function(l){return ranked(l.id).filter(function(s){return s.mine})}));
    }
    return v;
  },
  signup:async function(lessonId,name,phone){
    var l=local.lessons.find(function(x){return x.id===lessonId&&x.status==='approved'});
    if(!l)return {ok:false,error:'closed'};
    if(name.length<2||!validPhone(phone))return {ok:false,error:'invalid'};
    if(local.signups.some(function(s){return s.lessonId===lessonId&&s.phone===digits(phone)}))return {ok:false,error:'already'};
    var id=uid();
    local.signups.push({id:id,lessonId:lessonId,name:name,phone:digits(phone),ts:Date.now(),mine:true});
    localSave();
    var r=ranked(lessonId).find(function(s){return s.id===id});
    return {ok:true,st:r.st,pos:r.pos};
  },
  cancel:async function(id){
    var s=local.signups.find(function(x){return x.id===id&&x.mine});
    if(!s)return {ok:false,error:'not_found'};
    var r=ranked(s.lessonId),mineRow=r.find(function(x){return x.id===id}),hadWait=r.some(function(x){return x.st==='wait'});
    local.signups=local.signups.filter(function(x){return x.id!==id});localSave();
    return {ok:true,promoted:mineRow.st==='reg'&&hadWait};
  },
  login:async function(phone,code){
    var p=digits(phone),f=local.fails[p]||{n:0,until:0};
    if(f.until>Date.now())return {ok:false,error:'locked'};
    var s=local.staff.find(function(x){return x.phone===p});
    if(s&&s.code===String(code).trim()){
      delete local.fails[p];
      if(!s.active){localSave();return {ok:false,error:'blocked'}}
      local.session={staffId:s.id};localSave();
      return {ok:true,role:s.role,name:s.name};
    }
    f.n++;if(f.n>=5){f.n=0;f.until=Date.now()+5*60000}
    local.fails[p]=f;localSave();
    return {ok:false,error:'denied'};
  },
  logout:async function(){local.session=null;localSave();return {ok:true}},
  createLesson:async function(d){
    var me=localStaff();
    if(!me)return {ok:false,error:'session'};
    if(me.role!=='teacher')return {ok:false,error:'forbidden'};
    var c={id:uid(),teacherId:me.id,title:d.title,desc:d.desc,level:d.level,placeId:d.place,weekly:d.kind!=='once',date:d.date,start:d.start,dur:parseInt(d.dur,10),seats:parseInt(d.seats,10),status:'pending'};
    var clash=localClash(c,null,['approved','pending']);
    if(clash)return {ok:false,error:'clash',clash:clash};
    local.lessons.push(c);localSave();
    return {ok:true};
  },
  setStatus:async function(id,status){
    var me=localStaff();
    if(!me)return {ok:false,error:'session'};
    if(me.role!=='manager')return {ok:false,error:'forbidden'};
    var l=local.lessons.find(function(x){return x.id===id});
    if(!l)return {ok:false,error:'not_found'};
    if(status==='approved'&&l.status==='pending'){
      var clash=localClash(l,l.id,['approved']);
      if(clash)return {ok:false,error:'clash',clash:clash};
    }else if(!((status==='rejected'&&l.status==='pending')||(status==='cancelled'&&l.status==='approved')))return {ok:false,error:'invalid'};
    l.status=status;localSave();
    return {ok:true};
  },
  addTeacher:async function(name,phone){
    var me=localStaff();
    if(!me)return {ok:false,error:'session'};
    if(me.role!=='manager')return {ok:false,error:'forbidden'};
    if(name.length<2||!validPhone(phone))return {ok:false,error:'invalid'};
    if(local.staff.some(function(s){return s.phone===digits(phone)}))return {ok:false,error:'exists'};
    var code=String(100000+Math.floor(Math.random()*900000));
    local.staff.push({id:uid(),role:'teacher',name:name,phone:digits(phone),code:code,active:true});localSave();
    return {ok:true,code:code};
  },
  updateTeacher:async function(id,action){
    var me=localStaff();
    if(!me)return {ok:false,error:'session'};
    if(me.role!=='manager')return {ok:false,error:'forbidden'};
    var t=local.staff.find(function(s){return s.id===id&&s.role==='teacher'});
    if(!t)return {ok:false,error:'not_found'};
    if(action==='toggle'){t.active=!t.active;localSave();return {ok:true,active:t.active}}
    if(action==='reset_code'){t.code=String(100000+Math.floor(Math.random()*900000));delete local.fails[t.phone];localSave();return {ok:true,code:t.code}}
    return {ok:false,error:'invalid'};
  },
  reset:async function(){local=seed();localSave();return {ok:true}}
};

/* ============ מצב מחובר: קריאות לשרת ============ */
function deviceId(){
  var d=sget('localStorage','shiurim-device');
  if(!d||d.length<32){
    var a=new Uint8Array(24);(window.crypto||window.msCrypto).getRandomValues(a);
    d=Array.prototype.map.call(a,function(b){return pad(b.toString(16))}).join('');
    sset('localStorage','shiurim-device',d);
  }
  return d;
}
var memDevice=null;
function device(){if(!memDevice)memDevice=deviceId();return memDevice}
function token(){return sget('sessionStorage','shiurim-staff')}
async function rpc(fn,args){
  var res=await fetch(CONFIG.url.replace(/\/$/,'')+'/rest/v1/rpc/'+fn,{method:'POST',headers:{'Content-Type':'application/json','apikey':CONFIG.key,'Authorization':'Bearer '+CONFIG.key},body:JSON.stringify(args||{})});
  if(!res.ok)throw new Error('server '+res.status);
  return res.json();
}
var remoteApi={
  load:async function(){
    var t=token();
    if(t){
      var r=await rpc('staff_data',{p_token:t});
      if(r&&r.ok)return {places:r.places,lessons:r.lessons,signups:r.signups,teachers:r.teachers||[],role:r.role,me:r.me};
      sset('sessionStorage','shiurim-staff',null);
    }
    var b=await rpc('app_bootstrap',{p_device:device()});
    return {places:b.places,lessons:b.lessons,signups:b.signups,teachers:[],role:'learner',me:null};
  },
  signup:function(lessonId,name,phone){return rpc('learner_signup',{p_device:device(),p_lesson:lessonId,p_name:name,p_phone:digits(phone)})},
  cancel:function(id){return rpc('learner_cancel',{p_device:device(),p_signup:id})},
  login:async function(phone,code){
    var r=await rpc('staff_login',{p_phone:digits(phone),p_code:String(code).trim()});
    if(r.ok)sset('sessionStorage','shiurim-staff',r.token);
    return r;
  },
  logout:async function(){var t=token();sset('sessionStorage','shiurim-staff',null);if(t){try{await rpc('staff_logout',{p_token:t})}catch(e){}}return {ok:true}},
  createLesson:function(d){return rpc('teacher_create_lesson',{p_token:token(),p:d})},
  setStatus:function(id,status){return rpc('manager_set_lesson_status',{p_token:token(),p_lesson:id,p_status:status})},
  addTeacher:function(name,phone){return rpc('manager_add_teacher',{p_token:token(),p_name:name,p_phone:digits(phone)})},
  updateTeacher:function(id,action){return rpc('manager_update_teacher',{p_token:token(),p_teacher:id,p_action:action})},
  reset:async function(){return {ok:false}}
};
var api=REMOTE?remoteApi:localApi;

/* ============ מצב תצוגה ============ */
var state={places:[],lessons:[],signups:[],teachers:[],role:'learner',me:null};
var me=null;try{me=JSON.parse(sget('localStorage','shiurim-me')||'null')}catch(e){me=null}
var ui={tab:'pair',sel:null,weekOff:0,site:'all',sheet:null,tTab:'mine',mTab:'pending',open:{},confirm:null,err:{},draft:{},msg:{},toast:null,loading:true,fatal:false};
var toastTimer=null,busy=false;
function toast(t){ui.toast=t;clearTimeout(toastTimer);toastTimer=setTimeout(function(){ui.toast=null;redraw()},3600)}
function place(id){return state.places.find(function(p){return p.id===id})||{site:'',room:''}}
function placeName(id){var p=place(id);return p.site+' · '+p.room}
function lesson(id){return state.lessons.find(function(l){return l.id===id})}
function occursOn(l,d){return l.weekly?(parse(d).getDay()===l.dow&&d>=l.date):l.date===d}
function nextDate(l){
  if(!l.weekly)return l.date;
  var from=todayIso()>l.date?parse(todayIso()):parse(l.date);
  for(var i=0;i<7;i++){var d=addDays(from,i);if(d.getDay()===l.dow)return iso(d)}
  return l.date;
}
function whenOf(o){return (o.weekly?'כל יום '+DAYS[o.dow]:'ב-'+civDate(parse(o.date)))+', '+o.start+' עד '+endTime(o)}
function clashText(c){
  return c.type==='place'
    ? 'המקום תפוס: "'+c.title+'" מתקיים ב'+placeName(c.placeId)+' '+whenOf(c)+'. אפשר לבחור שעה אחרת או מקום אחר.'
    : 'כבר יש למלמד שיעור באותה שעה: "'+c.title+'", '+whenOf(c)+'.';
}
function whenText(l){
  var d=parse(nextDate(l));
  return (l.weekly?'כל יום '+DAYS[l.dow]:'יום '+DAYS[d.getDay()]+', '+civDate(d))+' · '+l.start+' עד '+endTime(l);
}
function pickDefaultDay(){
  var t=new Date();
  for(var i=0;i<7;i++){
    var d=iso(addDays(t,i));
    if(state.lessons.some(function(l){return l.status==='approved'&&occursOn(l,d)})){
      ui.sel=d;ui.weekOff=Math.round((weekStart(parse(d))-weekStart(t))/6048e5);return;
    }
  }
  ui.sel=iso(t);ui.weekOff=0;
}
function mySignup(l){return state.role==='learner'?state.signups.find(function(s){return s.lessonId===l.id})||null:null}

/* ============ רכיבים ============ */
function seatsRow(l){
  var n=l.reg,full=n>=l.seats,pct=Math.min(100,Math.round(n/l.seats*100));
  return '<div class="seats"><div class="bar'+(full?' full':'')+'"><i style="width:'+pct+'%"></i></div><span class="num">'+n+' מתוך '+l.seats+'</span>'+
    (full?'<span class="pill warn">מלא'+(l.wait?' · '+l.wait+' בהמתנה':'')+'</span>':'<span class="pill ok">'+(l.seats-n)+' מקומות פנויים</span>')+'</div>';
}
function statusPill(s){
  if(!s)return '';
  return s.st==='reg'?'<span class="pill ok">נרשמת</span>':'<span class="pill warn">רשימת המתנה · מקום '+s.pos+'</span>';
}
function lessonCard(l){
  return '<button class="card" data-act="open-lesson" data-id="'+l.id+'">'+
    '<div class="top"><div class="time"><b class="num">'+l.start+'</b><small class="num">עד '+endTime(l)+'</small></div>'+
    '<div class="body"><h4>'+esc(l.title)+'</h4><div class="meta">מפי '+esc(l.teacherName)+' · '+esc(placeName(l.placeId))+'</div>'+
    '<div class="row" style="margin-top:6px"><span class="pill plain">'+LEVELS[l.level]+'</span><span class="pill plain">'+(l.weekly?'שבועי':'חד-פעמי')+'</span>'+statusPill(mySignup(l))+'</div></div></div>'+
    seatsRow(l)+rowGo(l)+'</button>';
}
/* The whole row opens the lesson. This is the part that says so. */
function rowGo(l){
  if(state.role!=='learner')return '';
  var s=mySignup(l),full=l.reg>=l.seats;
  if(s)return '<span class="go in">לפרטי ההרשמה</span>';
  return full?'<span class="go wait">לרשימת ההמתנה</span>':'<span class="go">להרשמה</span>';
}

/* ============ הוספה ליומן ============ */
/* Two ways in, because phones differ: a calendar file (iPhone, Mac, Outlook) and a Google Calendar link (most Android phones).
   The button leads with the one that fits the device and offers the other beside it. Times are Israel time; a weekly lesson repeats weekly. */
var APPLE=/iPhone|iPad|iPod|Macintosh/.test((window.navigator&&window.navigator.userAgent)||'');
function calStamp(dateIso,m){var d=addDays(parse(dateIso),Math.floor(m/1440));m=m%1440;return iso(d).replace(/-/g,'')+'T'+pad(Math.floor(m/60))+pad(m%60)+'00'}
function calInfo(l){
  var d=nextDate(l),st=mins(l.start);
  return {start:calStamp(d,st),end:calStamp(d,st+l.dur),title:l.title,where:placeName(l.placeId)+', להבים',about:'מפי '+l.teacherName+'. שיעורי תורה בלהבים.'};
}
function icsEsc(t){return String(t).replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/\r?\n/g,'\\n')}
function icsFold(line){
  var out='',n=0;
  for(var i=0;i<line.length;i++){
    var c=line.charCodeAt(i),ch=line[i],b=c<0x80?1:c<0x800?2:3;
    if(c>=0xD800&&c<=0xDBFF&&i+1<line.length){ch+=line[++i];b=4}
    if(n+b>73){out+='\r\n ';n=1}
    out+=ch;n+=b;
  }
  return out;
}
function icsText(l){
  var c=calInfo(l),now=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+/,'');
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Shiurim Lehavim//HE','CALSCALE:GREGORIAN','METHOD:PUBLISH',
    'BEGIN:VTIMEZONE','TZID:Asia/Jerusalem',
    'BEGIN:DAYLIGHT','TZOFFSETFROM:+0200','TZOFFSETTO:+0300','TZNAME:IDT','DTSTART:19700327T020000','RRULE:FREQ=YEARLY;BYMONTH=3;BYMONTHDAY=23,24,25,26,27,28,29;BYDAY=FR','END:DAYLIGHT',
    'BEGIN:STANDARD','TZOFFSETFROM:+0300','TZOFFSETTO:+0200','TZNAME:IST','DTSTART:19701025T020000','RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU','END:STANDARD',
    'END:VTIMEZONE',
    'BEGIN:VEVENT','UID:'+l.id+'@shiurim-lehavim','DTSTAMP:'+now,
    'DTSTART;TZID=Asia/Jerusalem:'+c.start,'DTEND;TZID=Asia/Jerusalem:'+c.end]
    .concat(l.weekly?['RRULE:FREQ=WEEKLY']:[])
    .concat(['SUMMARY:'+icsEsc(c.title),'LOCATION:'+icsEsc(c.where),'DESCRIPTION:'+icsEsc(c.about),'END:VEVENT','END:VCALENDAR'])
    .map(icsFold).join('\r\n')+'\r\n';
}
function googleCalUrl(l){
  var c=calInfo(l);
  return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text='+encodeURIComponent(c.title)+'&dates='+c.start+'%2F'+c.end+'&ctz=Asia%2FJerusalem&location='+encodeURIComponent(c.where)+'&details='+encodeURIComponent(c.about)+(l.weekly?'&recur='+encodeURIComponent('RRULE:FREQ=WEEKLY'):'');
}
function calButtons(l,small){
  function ics(cls,t){return '<a class="'+cls+'" data-cal="ics" download="shiur.ics" href="data:text/calendar;charset=utf-8,'+encodeURIComponent(icsText(l))+'">'+t+'</a>'}
  function goo(cls,t){return '<a class="'+cls+'" data-cal="google" target="_blank" rel="noopener" href="'+esc(googleCalUrl(l))+'">'+t+'</a>'}
  var main=small?'btn sm':'btn wide';
  return '<div class="calrow'+(small?'':' col')+'">'+(APPLE?ics(main,'הוספה ליומן')+goo('linkbtn','או ל-Google Calendar'):goo(main,'הוספה ליומן')+ics('linkbtn','או קובץ ליומן אחר'))+'</div>';
}
function viewHeader(){
  var who='';
  if(state.role==='teacher')who='<div class="rolebar"><div class="who"><b class="chip-role">מלמד</b><span>'+esc(state.me.name)+'</span></div><button class="btn-ghost-light" data-act="logout">יציאה</button></div>';
  if(state.role==='manager')who='<div class="rolebar"><div class="who"><b class="chip-role">מנהל</b><span>'+esc(state.me.name)+' · ניהול השיעורים</span></div><button class="btn-ghost-light" data-act="logout">יציאה</button></div>';
  return who;
}
function dayLessons(d){
  return state.lessons.filter(function(l){return l.status==='approved'&&occursOn(l,d)&&(ui.site==='all'||place(l.placeId).site===ui.site)})
    .sort(function(a,b){return mins(a.start)-mins(b.start)});
}
function viewCalendar(){
  var t=new Date(),ws=addDays(weekStart(t),ui.weekOff*7),tIso=iso(t),html='';
  var label=ui.weekOff===0?'השבוע':ui.weekOff===1?'שבוע הבא':civDate(ws)+' עד '+civDate(addDays(ws,6));
  html+='<div class="weeknav"><h2>'+label+'</h2><div class="arrows"><button class="iconbtn" data-act="week" data-d="-1" aria-label="שבוע קודם"'+(ui.weekOff<=0?' disabled':'')+'>›</button><button class="iconbtn" data-act="week" data-d="1" aria-label="שבוע הבא"'+(ui.weekOff>=4?' disabled':'')+'>‹</button></div></div>';
  html+='<div class="week">';
  for(var i=0;i<7;i++){
    var d=iso(addDays(ws,i)),n=dayLessons(d).length,dots='',hp=hebParts(parse(d));
    for(var j=0;j<Math.min(n,3);j++)dots+='<i></i>';
    html+='<button class="day'+(d===ui.sel?' sel':'')+(d===tIso?' today':'')+'" data-act="day" data-d="'+d+'" aria-label="יום '+DAYS[i]+' '+civDate(parse(d))+', '+nLessons(n)+'"'+(d===ui.sel?' aria-current="date"':'')+'><span class="dn">'+DAYS_S[i]+'</span><span class="dd">'+(hp?hp.day:parse(d).getDate())+'</span><span class="dc num">'+civDate(parse(d))+'</span><span class="dots">'+dots+'</span></button>';
  }
  html+='</div>';
  html+='<div class="filters">'+[['all','כל המקומות'],['בית חב״ד','בית חב״ד'],['בית הכנסת','בית הכנסת']].map(function(f){return '<button class="fchip'+(ui.site===f[0]?' on':'')+'" data-act="site" data-s="'+f[0]+'">'+f[1]+'</button>'}).join('')+'</div>';
  var sd=parse(ui.sel),list=dayLessons(ui.sel),hd=hebDate(sd);
  html+='<div class="dayhead"><div class="initial" aria-hidden="true">'+DAYS_S[sd.getDay()].charAt(0)+'</div><div class="dh"><h3>יום '+DAYS[sd.getDay()]+(hd?', '+hd:'')+'</h3><span class="num">'+civDate(sd)+(list.length?' · '+nLessons(list.length):'')+'</span></div></div>';
  html+=list.length?'<div class="list">'+list.map(lessonCard).join('')+'</div>'
    :'<div class="empty"><b>אין שיעורים ביום הזה</b>אפשר לבחור יום אחר בשבוע, או לעבור לשבוע הבא.</div>';
  html+='<div class="pilot"><b>פיילוט קהילתי.</b> בודקים יחד אם יש בלהבים ביקוש לשיעורי תורה קבוצתיים. אם תהיה היענות, נרחיב את זה לאפליקציה מלאה.</div>';
  return html;
}
function viewMine(){
  var mine=state.signups.filter(function(s){return lesson(s.lessonId)});
  if(!mine.length)return '<div class="dayhead plain"><h3>השיעורים שלי</h3><span>עוד אין</span></div><div class="empty"><b>עדיין אין לך הרשמות</b>בוחרים שיעור בלוח, ממלאים שם וטלפון, וזהו.</div><button class="btn quiet wide" data-act="tab" data-t="cal">ללוח השיעורים</button>';
  return '<div class="dayhead plain"><h3>השיעורים שלי</h3><span>'+nLessons(mine.length)+'</span></div><div class="list">'+mine.map(function(s){
    var l=lesson(s.lessonId),ck='cancel-'+s.id;
    return '<div class="card"><div class="row between"><h4>'+esc(l.title)+'</h4>'+statusPill(s)+'</div>'+
      '<div class="meta">'+whenText(l)+'<br>'+esc(placeName(l.placeId))+' · '+esc(l.teacherName)+'</div>'+
      (s.st==='reg'?calButtons(l,true):'')+
      (ui.confirm===ck
        ?'<div class="row"><button class="btn sm danger" data-act="cancel-signup" data-id="'+s.id+'">כן, לבטל את ההרשמה</button><button class="btn sm quiet" data-act="unconfirm">להשאיר</button></div>'
        :'<div class="row"><button class="btn sm quiet" data-act="confirm" data-k="'+ck+'">ביטול הרשמה</button><button class="btn sm quiet" data-act="open-lesson" data-id="'+l.id+'">פרטי השיעור</button></div>')+
      '</div>';
  }).join('')+'</div>';
}
function fval(form,name,def){var d=ui.draft[form];return esc(d&&d[name]!=null?d[name]:(def==null?'':def))}
function viewStaff(){
  return '<div class="panel"><h3>כניסת צוות</h3><div class="note">הכניסה הזאת היא רק למלמדים שהרב הגדיר מראש, ולרב עצמו. מי שלא ברשימה לא נכנס.</div>'+
    (ui.err.login?'<div class="err" role="alert">'+esc(ui.err.login)+'</div>':'')+
    '<form data-form="login" novalidate style="display:flex;flex-direction:column;gap:10px">'+
    '<div class="field"><label for="lg-phone">טלפון נייד</label><input id="lg-phone" name="phone" inputmode="tel" autocomplete="off" dir="ltr" placeholder="050-0000000" value="'+fval('login','phone')+'"></div>'+
    '<div class="field"><label for="lg-code">קוד אישי</label><input id="lg-code" name="code" inputmode="numeric" autocomplete="off" dir="ltr" maxlength="6" placeholder="6 ספרות" value=""><span class="hint">את הקוד מקבלים מהרב.</span></div>'+
    '<button class="btn wide" type="submit">כניסה</button></form></div>'+
    (HINTS?'<div class="panel"><h3>להצגת הדמו</h3><div class="note">שתי כניסות מוכנות עם נתוני דוגמה, כדי לראות מה כל תפקיד רואה.</div>'+
      '<div class="hintbox">מלמד לדוגמה: <b class="ltr">'+fmtPhone(DEMO_T.phone)+'</b>, קוד <b>'+DEMO_T.code+'</b></div><button class="btn flame wide" data-act="quick" data-r="t">כניסה כמלמד</button>'+
      '<div class="hintbox">הרב: <b class="ltr">'+fmtPhone(DEMO_M.phone)+'</b>, קוד <b>'+DEMO_M.code+'</b></div><button class="btn flame wide" data-act="quick" data-r="m">כניסה כרב</button></div>':'');
}
function statusOf(l){
  return {approved:'<span class="pill ok">מאושר</span>',pending:'<span class="pill warn">ממתין לאישור הרב</span>',rejected:'<span class="pill bad">לא אושר</span>',cancelled:'<span class="pill bad">בוטל</span>'}[l.status]||'';
}
function peopleList(l){
  var all=state.signups.filter(function(s){return s.lessonId===l.id}).sort(function(a,b){return a.n-b.n});
  var reg=all.filter(function(s){return s.st==='reg'}),wait=all.filter(function(s){return s.st==='wait'});
  function row(s){return '<div class="person"><div class="n">'+esc(s.name)+(s.st==='wait'?'<small>המתנה · מקום '+s.pos+'</small>':'')+'</div><a href="tel:'+esc(s.phone)+'">'+fmtPhone(s.phone)+'</a></div>'}
  if(!all.length)return '<div class="note">עדיין אין נרשמים.</div>';
  return '<div class="subhead">נרשמים ('+reg.length+')</div><div class="people">'+reg.map(row).join('')+'</div>'+
    (wait.length?'<div class="subhead">רשימת המתנה ('+wait.length+')</div><div class="people">'+wait.map(row).join('')+'</div>':'');
}
function staffLessonCard(l,manager){
  var open=!!ui.open[l.id],ck='del-'+l.id,html='<div class="card"><div class="row between"><h4>'+esc(l.title)+'</h4>'+statusOf(l)+'</div>'+
    '<div class="meta">'+whenText(l)+'<br>'+esc(placeName(l.placeId))+(manager?' · '+esc(l.teacherName):'')+' · '+LEVELS[l.level]+'</div>';
  if(l.status==='approved'){
    html+=seatsRow(l)+'<div class="row"><button class="btn sm quiet" data-act="toggle" data-id="'+l.id+'" aria-expanded="'+open+'">'+(open?'הסתרת הנרשמים':'הצגת הנרשמים')+'</button>'+
      (manager?(ui.confirm===ck?'<button class="btn sm danger" data-act="set-status" data-s="cancelled" data-id="'+l.id+'">כן, לבטל את השיעור</button><button class="btn sm quiet" data-act="unconfirm">להשאיר</button>':'<button class="btn sm quiet" data-act="confirm" data-k="'+ck+'">ביטול השיעור</button>'):'')+'</div>';
    if(open)html+=peopleList(l);
  }
  return html+'</div>';
}
function viewTeacher(){
  var html='<div class="tabs"><button class="tab'+(ui.tTab==='mine'?' on':'')+'" data-act="ttab" data-t="mine">השיעורים שלי</button><button class="tab'+(ui.tTab==='new'?' on':'')+'" data-act="ttab" data-t="new">פתיחת שיעור חדש</button></div>';
  if(ui.tTab==='mine'){
    if(ui.msg.t)html+='<div class="okmsg" role="status">'+esc(ui.msg.t)+'</div>';
    return html+(state.lessons.length?'<div class="list">'+state.lessons.map(function(l){return staffLessonCard(l,false)}).join('')+'</div>'
      :'<div class="empty"><b>עדיין אין לך שיעורים</b>פותחים שיעור חדש, והוא עובר לאישור הרב.</div>');
  }
  return html+lessonForm();
}
function lessonForm(){
  var f='lesson',d=ui.draft[f]||{},weekly=d.kind!=='once';
  return '<form class="panel" data-form="lesson" novalidate><h3>שיעור חדש</h3>'+
    (ui.err.lesson?'<div class="err" role="alert">'+esc(ui.err.lesson)+'</div>':'')+
    '<div class="field"><label for="lf-title">נושא השיעור</label><input id="lf-title" name="title" maxlength="60" placeholder="למשל: פרשת השבוע" value="'+fval(f,'title')+'"></div>'+
    '<div class="field"><label for="lf-desc">תיאור קצר</label><textarea id="lf-desc" name="desc" maxlength="140" placeholder="משפט אחד על השיעור">'+fval(f,'desc')+'</textarea></div>'+
    '<div class="field"><label for="lf-level">רמה</label><select id="lf-level" name="level">'+Object.keys(LEVELS).map(function(k){return '<option value="'+k+'"'+(d.level===k?' selected':'')+'>'+LEVELS[k]+'</option>'}).join('')+'</select></div>'+
    '<div class="field"><label for="lf-place">מקום</label><select id="lf-place" name="place">'+state.places.map(function(p){return '<option value="'+esc(p.id)+'"'+(d.place===p.id?' selected':'')+'>'+esc(p.site+' · '+p.room)+'</option>'}).join('')+'</select></div>'+
    '<div class="field"><span class="legend" id="lf-kind-l">סוג</span><div class="seg" role="radiogroup" aria-labelledby="lf-kind-l"><label><input type="radio" id="lf-kind-w" name="kind" value="weekly"'+(weekly?' checked':'')+'><span>שבועי קבוע</span></label><label><input type="radio" id="lf-kind-o" name="kind" value="once"'+(!weekly?' checked':'')+'><span>חד-פעמי</span></label></div></div>'+
    '<div class="grid2"><div class="field"><label for="lf-date">תאריך (או שיעור ראשון)</label><input id="lf-date" name="date" type="date" min="'+todayIso()+'" value="'+fval(f,'date',iso(addDays(new Date(),1)))+'"></div>'+
    '<div class="field"><label for="lf-start">שעת התחלה</label><input id="lf-start" name="start" type="time" value="'+fval(f,'start','20:00')+'"></div></div>'+
    '<div class="grid2"><div class="field"><label for="lf-dur">משך</label><select id="lf-dur" name="dur">'+[45,60,90,120].map(function(m){return '<option value="'+m+'"'+(String(d.dur||60)===String(m)?' selected':'')+'>'+(m===60?'שעה':m===90?'שעה וחצי':m===120?'שעתיים':'45 דקות')+'</option>'}).join('')+'</select></div>'+
    '<div class="field"><label for="lf-seats">מספר מקומות</label><input id="lf-seats" name="seats" type="number" inputmode="numeric" min="2" max="200" value="'+fval(f,'seats',20)+'"></div></div>'+
    '<button class="btn wide" type="submit">שליחה לאישור הרב</button><div class="note">המערכת בודקת שהמקום פנוי באותה שעה לפני השליחה.</div></form>';
}
function viewManager(){
  var appr=state.lessons.filter(function(l){return l.status==='approved'}),pend=state.lessons.filter(function(l){return l.status==='pending'});
  var reg=0,wait=0,seats=0;
  appr.forEach(function(l){reg+=l.reg;wait+=l.wait;seats+=l.seats});
  var html='<div class="tiles"><div class="tile"><b class="num">'+appr.length+'</b><span>שיעורים פעילים</span></div><div class="tile"><b class="num">'+reg+'</b><span>נרשמים</span></div><div class="tile"><b class="num">'+wait+'</b><span>ברשימות המתנה</span></div><div class="tile"><b class="num">'+(seats?Math.round(reg/seats*100):0)+'%</b><span>תפוסה</span></div></div>';
  html+='<div class="tabs">'+[['pending','לאישור',pend.length],['lessons','שיעורים',0],['teachers','מלמדים',0]].concat(PAIR_ON?[['pairs','שותפים',0]]:[]).map(function(t){return '<button class="tab'+(ui.mTab===t[0]?' on':'')+'" data-act="mtab" data-t="'+t[0]+'">'+t[1]+(t[2]?'<span class="badge num">'+t[2]+'</span>':'')+'</button>'}).join('')+'</div>';
  if(ui.msg.m)html+='<div class="okmsg" role="status">'+esc(ui.msg.m)+'</div>';
  if(ui.err.m)html+='<div class="err" role="alert">'+esc(ui.err.m)+'</div>';
  if(ui.mTab==='pending'){
    html+=pend.length?'<div class="list">'+pend.map(function(l){
      return '<div class="card"><div class="row between"><h4>'+esc(l.title)+'</h4><span class="pill warn">ממתין לאישור</span></div>'+
        '<div class="meta">'+esc(l.teacherName)+' · '+LEVELS[l.level]+' · '+l.seats+' מקומות<br>'+whenText(l)+'<br>'+esc(placeName(l.placeId))+'</div>'+
        (l.desc?'<div class="note">'+esc(l.desc)+'</div>':'')+
        '<div class="row"><button class="btn sm" data-act="set-status" data-s="approved" data-id="'+l.id+'">אישור ופרסום בלוח</button><button class="btn sm quiet" data-act="set-status" data-s="rejected" data-id="'+l.id+'">לא לאשר</button></div></div>';
    }).join('')+'</div>':'<div class="empty"><b>אין שיעורים שמחכים לאישור</b>כשמלמד יפתח שיעור חדש, הוא יופיע כאן.</div>';
  }else if(ui.mTab==='pairs'){
    html+=viewPairAdmin();
  }else if(ui.mTab==='lessons'){
    var all=appr.slice().sort(function(a,b){return a.dow-b.dow||mins(a.start)-mins(b.start)});
    html+=all.length?'<div class="list">'+all.map(function(l){return staffLessonCard(l,true)}).join('')+'</div>':'<div class="empty"><b>עדיין אין שיעורים פעילים</b>שיעור שמאושר מופיע כאן ובלוח.</div>';
  }else{
    html+='<div class="list">'+state.teachers.map(function(t){
      return '<div class="card"><div class="row between"><h4>'+esc(t.name)+'</h4>'+(t.active?'<span class="pill ok">יכול להיכנס</span>':'<span class="pill bad">כניסה חסומה</span>')+'</div>'+
        '<div class="meta"><span class="ltr">'+fmtPhone(t.phone)+'</span> · '+(t.lessons===1?'שיעור פעיל אחד':t.lessons+' שיעורים פעילים')+'</div>'+
        '<div class="row"><button class="btn sm quiet" data-act="teacher" data-a="toggle" data-id="'+t.id+'">'+(t.active?'חסימת כניסה':'החזרת כניסה')+'</button><button class="btn sm quiet" data-act="teacher" data-a="reset_code" data-id="'+t.id+'">קוד חדש</button></div></div>';
    }).join('')+'</div>';
    html+='<form class="panel" data-form="teacher" novalidate><h3>הוספת מלמד</h3>'+
      (ui.err.teacher?'<div class="err" role="alert">'+esc(ui.err.teacher)+'</div>':'')+
      '<div class="field"><label for="nt-name">שם מלא</label><input id="nt-name" name="name" maxlength="40" value="'+fval('teacher','name')+'"></div>'+
      '<div class="field"><label for="nt-phone">טלפון נייד</label><input id="nt-phone" name="phone" inputmode="tel" dir="ltr" placeholder="050-0000000" value="'+fval('teacher','phone')+'"><span class="hint">המלמד ייכנס עם המספר הזה ועם קוד אישי. הקוד מוצג פעם אחת, ואותו מוסרים למלמד.</span></div>'+
      '<button class="btn wide" type="submit">הוספה לרשימת המלמדים</button></form>';
  }
  return html;
}
function viewSheet(){
  if(!ui.sheet)return '';
  if(ui.sheet.pair)return pairSheet();
  var l=lesson(ui.sheet.id);if(!l)return '';
  var s=mySignup(l),full=l.reg>=l.seats,d=parse(nextDate(l)),hd=hebDate(d),body='';
  if(state.role!=='learner')body='';
  else if(s){
    var ck='cancel-'+s.id;
    body=(s.st==='reg'?'<div class="okmsg" role="status">נרשמת לשיעור. נתראה שם!</div>'+calButtons(l,false):'<div class="hintbox" role="status">השיעור מלא. המקום שלך ברשימת ההמתנה: '+s.pos+'. כשיתפנה מקום, הוא עובר אליך אוטומטית.</div>')+
      (ui.confirm===ck?'<div class="row"><button class="btn danger" data-act="cancel-signup" data-id="'+s.id+'">כן, לבטל את ההרשמה</button><button class="btn quiet" data-act="unconfirm">להשאיר</button></div>'
        :'<button class="btn quiet wide" data-act="confirm" data-k="'+ck+'">ביטול הרשמה</button>');
  }else{
    var m=me||{};
    body=(ui.err.signup?'<div class="err" role="alert">'+esc(ui.err.signup)+'</div>':'')+
      '<form data-form="signup" novalidate style="display:flex;flex-direction:column;gap:10px">'+
      '<div class="field"><label for="su-name">שם מלא</label><input id="su-name" name="name" maxlength="40" autocomplete="name" value="'+fval('signup','name',m.name)+'"></div>'+
      '<div class="field"><label for="su-phone">טלפון נייד</label><input id="su-phone" name="phone" inputmode="tel" autocomplete="tel" dir="ltr" placeholder="050-0000000" value="'+fval('signup','phone',m.phone?fmtPhone(m.phone):'')+'"></div>'+
      '<button class="btn wide'+(full?' flame':'')+'" type="submit">'+(full?'הצטרפות לרשימת ההמתנה':'הרשמה לשיעור')+'</button>'+
      '<div class="note">'+(l.weekly?'ההרשמה היא לשיעור השבועי הקבוע. ':'')+'ההרשמה מגיל 18, בלי תשלום. שומרים רק שם וטלפון.</div></form>';
  }
  return '<div class="scrim" data-act="close-sheet"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sh-title">'+
    '<button class="iconbtn x" data-act="close-sheet" aria-label="סגירה">✕</button>'+
    '<h2 id="sh-title">'+esc(l.title)+'</h2>'+(l.desc?'<div class="meta">'+esc(l.desc)+'</div>':'')+
    '<dl class="facts"><dt>מתי</dt><dd>'+whenText(l)+(l.weekly?'<br><span class="note">השיעור הקרוב: '+civDate(d)+(hd?' · '+hd:'')+'</span>':(hd?'<br><span class="note">'+hd+'</span>':''))+'</dd>'+
    '<dt>איפה</dt><dd>'+esc(placeName(l.placeId))+'</dd><dt>מלמד</dt><dd>'+esc(l.teacherName)+'</dd><dt>רמה</dt><dd>'+LEVELS[l.level]+'</dd></dl>'+
    seatsRow(l)+body+'</div></div>';
}
var ICONS={
  pair:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="3.2"/><circle cx="16.5" cy="9" r="2.6"/><path d="M2.5 20c.6-3.6 2.7-5.4 5.5-5.4s4.9 1.8 5.5 5.4M15 14.7c3.3-.5 5.7 1.3 6.5 4.8"/></svg>',
  cal:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  mine:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h14v17l-7-4-7 4z"/><path d="M9 10l2 2 4-4"/></svg>',
  staff:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/></svg>'
};
function paintMast(){
  var now=new Date(),h=hebParts(now),el=document.getElementById('hdate'),strip=document.getElementById('demoStrip');
  if(el){el.textContent=h?h.day+' ב'+h.month+' '+h.year:civDate(now);el.setAttribute('aria-label','יום '+DAYS[now.getDay()]+', '+el.textContent+', '+civDate(now))}
  if(strip)strip.hidden=!HINTS;
}
function render(){
  document.body.setAttribute('data-role',state.role||'learner');
  var appEl=document.getElementById('app'),vk=[state.role,ui.tab,ui.sel,ui.weekOff,ui.site,ui.mTab,ui.tTab,ui.loading].join('|');
  appEl.classList.toggle('enter',vk!==render.vk);render.vk=vk;
  /* the opening picture belongs to the first screen only; inner screens get a short header */
  var view=(state.role||'learner')==='learner'&&ui.tab==='pair'?'home':'inner';
  var place=(state.role||'learner')+'|'+ui.tab;
  if(render.place&&place!==render.place){try{window.scrollTo(0,0)}catch(e){}}
  document.body.setAttribute('data-view',view);render.place=place;
  /* a sheet or a banner that is already on screen should not slide in again on every redraw */
  var sk=ui.sheet?JSON.stringify(ui.sheet):'',bk=pairBanner?pairBanner.title+pairBanner.text:'';
  appEl.classList.toggle('still',!!sk&&sk===render.sk);appEl.classList.toggle('still-n',!!bk&&bk===render.bk);render.sk=sk;render.bk=bk;
  var html=viewHeader()+'<main>';
  if(ui.fatal)html+='<div class="empty"><b>אין חיבור לשרת כרגע</b>בודקים את האינטרנט ומנסים שוב.</div><button class="btn wide" data-act="retry">ניסיון נוסף</button>';
  else if(ui.loading)html+='<div class="empty" role="status"><b>רק רגע</b>טוענים את הנתונים.</div>';
  else if(state.role==='teacher')html+=viewTeacher();
  else if(state.role==='manager')html+=viewManager();
  else html+=ui.tab==='pair'?viewPair():ui.tab==='cal'?viewCalendar():ui.tab==='mine'?viewPairMine()+viewMine():viewStaff();
  html+='</main>';
  if(!REMOTE)html+='<div class="foot"><span>זה דמו: הנתונים נשמרים רק במכשיר הזה.</span><button class="linkbtn" data-act="reset">איפוס נתוני הדמו</button></div>';
  if(state.role==='learner'&&!ui.loading&&!ui.fatal){
    html+='<nav class="nav" aria-label="ניווט ראשי">'+[['pair','שותף ללימוד'],['cal','שיעורים'],['mine','שלי'],['staff','צוות']].map(function(t){
      return '<button class="'+(ui.tab===t[0]?'on':'')+'" data-act="tab" data-t="'+t[0]+'"'+(ui.tab===t[0]?' aria-current="page"':'')+'>'+ICONS[t[0]]+t[1]+'</button>'}).join('')+'</nav>';
  }
  html+=viewSheet()+pairBannerHtml();
  if(ui.toast)html+='<div class="toast" role="status">'+esc(ui.toast)+'</div>';
  document.getElementById('app').innerHTML=html;
  pairPaintBadge();
}
/* A redraw that nobody asked for (a notice that times out, a look at the server) must not wipe what is being
   typed: the fields of an open form keep their values, the cursor and the scroll position. */
function redraw(){
  if(busy)return;
  var app=document.getElementById('app'),act=document.activeElement,keep=[],focus=null,sheet=app.querySelector('.sheet'),top=sheet?sheet.scrollTop:0;
  Array.prototype.forEach.call(app.querySelectorAll('form[data-form]'),function(f){
    var fn=f.getAttribute('data-form');
    Array.prototype.forEach.call(f.querySelectorAll('input,select,textarea'),function(el){
      if(!el.name)return;
      var pick=el.type==='radio'||el.type==='checkbox',k=[fn,el.name,pick?el.value:null,pick?el.checked:el.value];
      keep.push(k);
      if(el===act){focus=k.slice(0,3);try{focus.push(el.selectionStart,el.selectionEnd)}catch(e){}}
    });
  });
  render();
  function find(k){
    var f=app.querySelector('form[data-form="'+k[0]+'"]');
    return f?Array.prototype.filter.call(f.querySelectorAll('input,select,textarea'),function(el){return el.name===k[1]&&(k[2]===null||el.value===k[2])})[0]:null;
  }
  keep.forEach(function(k){var el=find(k);if(!el)return;if(k[2]===null)el.value=k[3];else el.checked=k[3]});
  sheet=app.querySelector('.sheet');if(sheet&&top)sheet.scrollTop=top;
  var el=focus&&find(focus);
  if(el){try{el.focus({preventScroll:true});if(typeof focus[3]==='number')el.setSelectionRange(focus[3],focus[4])}catch(e){}}
}

/* ============ פעולות ============ */
var ERR={
  invalid:'הפרטים לא תקינים. בודקים שם מלא ומספר נייד של 10 ספרות שמתחיל ב-05.',
  already:'המספר הזה כבר רשום לשיעור.',
  limit:'הגעת למגבלה להיום. אפשר לנסות שוב מחר.',
  closed:'ההרשמה לשיעור הזה סגורה.',
  denied:'הכניסה נדחתה. רק מי שהרב הגדיר מראש יכול להיכנס, עם הטלפון והקוד שקיבל.',
  locked:'יותר מדי ניסיונות. אפשר לנסות שוב בעוד 5 דקות.',
  blocked:'הכניסה שלך חסומה כרגע. אפשר לפנות לרב.',
  exists:'המספר הזה כבר מוגדר ברשימת הצוות.',
  forbidden:'הפעולה הזאת לא פתוחה לתפקיד שלך.',
  not_found:'הפריט לא נמצא. ייתכן שכבר עודכן.',
  session:'פג תוקף הכניסה. נכנסים שוב עם הטלפון והקוד.',
  network:'אין חיבור לשרת כרגע. בודקים את האינטרנט ומנסים שוב.'
};
function errText(r){return r.error==='clash'&&r.clash?clashText(r.clash):(ERR[r.error]||'משהו לא עבד. מנסים שוב.')}
async function refresh(){
  var v=await api.load();
  state=v;
  if(ui.sheet&&!lesson(ui.sheet.id))ui.sheet=null;
}
async function afterSession(r){
  if(r&&r.error==='session'){await refresh();ui.tab='staff';ui.err={login:ERR.session};return true}
  return false;
}
function formData(form){
  var o={};
  Array.prototype.forEach.call(form.querySelectorAll('input,select,textarea'),function(el){
    if(el.type==='radio'){if(el.checked)o[el.name]=el.value}else o[el.name]=el.value.trim();
  });
  return o;
}
async function doLogin(phone,code){
  var r=await api.login(phone,code);
  if(!r.ok){ui.err.login=errText(r);return}
  ui.draft={};ui.err={};ui.msg={};ui.tTab='mine';ui.mTab='pending';ui.open={};
  await refresh();
}
async function submit(name,d){
  if(name.indexOf('pair-')===0){await pairSubmit(name,d);return}
  ui.draft[name]=name==='login'?{phone:d.phone}:d;ui.err={};ui.msg={};
  var r;
  if(name==='signup'){
    if(d.name.length<2)ui.err.signup='צריך למלא שם מלא.';
    else if(!validPhone(d.phone))ui.err.signup='מספר הטלפון לא תקין. צריך מספר נייד של 10 ספרות שמתחיל ב-05.';
    else{
      r=await api.signup(ui.sheet.id,d.name,d.phone);
      if(!r.ok)ui.err.signup=errText(r);
      else{
        me={name:d.name,phone:digits(d.phone)};sset('localStorage','shiurim-me',JSON.stringify(me));
        delete ui.draft.signup;await refresh();
        toast(r.st==='reg'?'נרשמת לשיעור':'נכנסת לרשימת ההמתנה, מקום '+r.pos);
      }
    }
  }else if(name==='login'){
    if(!validPhone(d.phone)||!/^\d{6}$/.test(d.code||''))ui.err.login='ממלאים מספר נייד וקוד של 6 ספרות.';
    else await doLogin(d.phone,d.code);
  }else if(name==='lesson'){
    var seats=parseInt(d.seats,10);
    if(d.title.length<2)ui.err.lesson='צריך למלא את נושא השיעור.';
    else if(!/^\d{4}-\d{2}-\d{2}$/.test(d.date))ui.err.lesson='צריך לבחור תאריך.';
    else if(d.date<todayIso())ui.err.lesson='התאריך כבר עבר. בוחרים תאריך מהיום והלאה.';
    else if(!/^\d{2}:\d{2}$/.test(d.start))ui.err.lesson='צריך לבחור שעת התחלה.';
    else if(!(seats>=2&&seats<=200))ui.err.lesson='מספר המקומות צריך להיות בין 2 ל-200.';
    else{
      r=await api.createLesson(d);
      if(await afterSession(r)){}
      else if(!r.ok)ui.err.lesson=errText(r);
      else{delete ui.draft.lesson;ui.tTab='mine';await refresh();ui.msg.t='השיעור "'+d.title+'" נשלח לאישור הרב. אחרי האישור הוא יופיע בלוח.'}
    }
  }else if(name==='teacher'){
    if(d.name.length<2)ui.err.teacher='צריך למלא שם מלא.';
    else if(!validPhone(d.phone))ui.err.teacher='מספר הטלפון לא תקין. צריך מספר נייד של 10 ספרות שמתחיל ב-05.';
    else{
      r=await api.addTeacher(d.name,d.phone);
      if(await afterSession(r)){}
      else if(!r.ok)ui.err.teacher=errText(r);
      else{delete ui.draft.teacher;await refresh();ui.msg.m=d.name+' נוסף לרשימת המלמדים. קוד הכניסה שלו: '+r.code+'. הקוד מוצג רק עכשיו.'}
    }
  }
}
async function act(a,el){
  var id=el.getAttribute('data-id'),r;
  if(a!=='confirm'&&a!=='cancel-signup'&&a!=='set-status')ui.confirm=null;
  if(a.indexOf('pair-')===0){await pairAct(a,el);return}
  pairConfirm=null;
  switch(a){
    case 'tab':ui.tab=el.getAttribute('data-t');ui.err={};if(ui.tab==='pair'||ui.tab==='mine')pairLook();break;
    case 'day':ui.sel=el.getAttribute('data-d');break;
    case 'week':
      ui.weekOff=Math.max(0,Math.min(4,ui.weekOff+parseInt(el.getAttribute('data-d'),10)));
      ui.sel=ui.weekOff===0?todayIso():iso(addDays(weekStart(new Date()),ui.weekOff*7));break;
    case 'site':ui.site=el.getAttribute('data-s');break;
    case 'open-lesson':ui.sheet={id:id};ui.err={};delete ui.draft.signup;break;
    case 'close-sheet':ui.sheet=null;ui.err={};break;
    case 'confirm':ui.confirm=el.getAttribute('data-k');break;
    case 'unconfirm':break;
    case 'cancel-signup':
      r=await api.cancel(id);ui.confirm=null;await refresh();
      toast(r.ok?(r.promoted?'ההרשמה בוטלה. המקום עבר לראשון ברשימת ההמתנה':'ההרשמה בוטלה'):errText(r));break;
    case 'quick':ui.err={};await doLogin((el.getAttribute('data-r')==='m'?DEMO_M:DEMO_T).phone,(el.getAttribute('data-r')==='m'?DEMO_M:DEMO_T).code);break;
    case 'logout':await api.logout();ui.tab='pair';ui.err={};ui.msg={};ui.draft={};ui.open={};ui.sheet=null;pairAdmin=null;await refresh();await pairRefresh(true);break;
    case 'ttab':ui.tTab=el.getAttribute('data-t');ui.err={};ui.msg={};break;
    case 'mtab':ui.mTab=el.getAttribute('data-t');ui.err={};ui.msg={};
      if(ui.mTab==='pairs'){pairAdmin=null;if(await afterSession(await pairAdminLoad()))break}
      break;
    case 'toggle':ui.open[id]=!ui.open[id];break;
    case 'set-status':
      var st=el.getAttribute('data-s'),l=lesson(id),title=l?l.title:'';
      ui.err={};ui.msg={};ui.confirm=null;
      r=await api.setStatus(id,st);
      if(await afterSession(r))break;
      if(!r.ok)ui.err.m=(r.error==='clash'?'אי אפשר לאשר: ':'')+errText(r);
      else{await refresh();ui.msg.m=st==='approved'?'"'+title+'" אושר ופורסם בלוח השיעורים.':st==='rejected'?'"'+title+'" לא אושר. המלמד רואה את זה אצלו.':'השיעור "'+title+'" בוטל והוסר מהלוח.'}
      break;
    case 'teacher':
      var action=el.getAttribute('data-a'),t=state.teachers.find(function(x){return x.id===id})||{name:''};
      ui.err={};ui.msg={};
      r=await api.updateTeacher(id,action);
      if(await afterSession(r))break;
      if(!r.ok)ui.err.m=errText(r);
      else{await refresh();ui.msg.m=action==='reset_code'?'קוד חדש ל'+t.name+': '+r.code+'. הקוד הקודם כבר לא עובד, והחדש מוצג רק עכשיו.':(r.active?t.name+' יכול להיכנס שוב.':'הכניסה של '+t.name+' נחסמה.')}
      break;
    case 'reset':
      await api.reset();me=null;sset('localStorage','shiurim-me',null);
      pairReset();ui={tab:'pair',sel:null,weekOff:0,site:'all',sheet:null,tTab:'mine',mTab:'pending',open:{},confirm:null,err:{},draft:{},msg:{},toast:null,loading:false,fatal:false};
      await refresh();pickDefaultDay();toast('נתוני הדמו אופסו');break;
    case 'retry':ui.fatal=false;ui.loading=true;render();await boot();return;
  }
}
async function guarded(fn){
  if(busy)return;
  busy=true;
  try{await fn()}
  catch(e){toast(ERR.network)}
  finally{busy=false;render()}
}
document.addEventListener('click',function(e){
  var el=e.target.closest('[data-act]');
  if(!el)return;
  if(el.classList.contains('scrim')&&e.target!==el)return;
  if(el.disabled)return;
  guarded(function(){return act(el.getAttribute('data-act'),el)});
});
document.addEventListener('submit',function(e){
  var f=e.target.closest('[data-form]');
  if(!f)return;
  e.preventDefault();
  var name=f.getAttribute('data-form'),d=formData(f);
  guarded(function(){return submit(name,d)});
});
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&ui.sheet){ui.sheet=null;render()}});

/* ============ הפעלה ============ */
async function boot(){
  try{await refresh();ui.loading=false;ui.fatal=false;if(!ui.sel)pickDefaultDay()}
  catch(e){ui.loading=false;ui.fatal=true}
  render();
}
function start(d){
  if(!REMOTE&&d&&d.local&&d.local.v===2)local=d.local;
  if(d&&d.ui)Object.keys(d.ui).forEach(function(k){ui[k]=d.ui[k]});
  ui.toast=null;ui.loading=true;ui.fatal=false;
  paintMast();render();pairStart();
  return boot();
}
var hot=window.claude&&window.claude.hot;
if(hot&&hot.snapshot)hot.snapshot(function(){var u=JSON.parse(JSON.stringify(ui));u.toast=null;if(u.draft&&u.draft.login)delete u.draft.login;return REMOTE?{ui:u}:{ui:u,local:local}});
var ready=hot&&hot.ready?new Promise(function(res){hot.ready(function(d){res(start(d||{}))})}):start({});
