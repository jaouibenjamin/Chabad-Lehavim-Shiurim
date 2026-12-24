-- Sample data for the demo only. Every name and phone here is invented.
-- Before real use: delete these rows and create the real manager with a new code.
insert into app.places(id, site, room, sort) values
  ('p1','בית חב״ד','האולם המרכזי',1),('p2','בית חב״ד','חדר הלימוד',2),
  ('p3','בית הכנסת','ההיכל',3),('p4','בית הכנסת','חדר השיעורים',4);

insert into app.staff(role, name, phone, code_hash) values
  ('manager','הרב','0505550100', extensions.crypt('578700', extensions.gen_salt('bf', 8))),
  ('teacher','יוסף מזרחי','0505550101', extensions.crypt('180101', extensions.gen_salt('bf', 8))),
  ('teacher','שמואל ברק','0505550102', extensions.crypt('270202', extensions.gen_salt('bf', 8))),
  ('teacher','דוד פרץ','0505550103', extensions.crypt('360303', extensions.gen_salt('bf', 8))),
  ('teacher','אלון שגיא','0505550104', extensions.crypt('450404', extensions.gen_salt('bf', 8)));

insert into app.lessons(teacher_id, title, descr, level, place_id, weekly, date, start, dur, seats, status)
select s.id, v.title, v.descr, v.level, v.place, v.weekly, v.d::date, v.st::time, v.dur, v.seats, v.status
from (values
  ('0505550104','טעמי המקרא: קריאה בתורה','לומדים לקרוא בתורה צעד אחר צעד, מההתחלה.','begin','p4',true,'2026-12-13','19:00',60,8,'approved'),
  ('0505550101','פרשת השבוע','מבט על הפרשה עם רעיון אחד לקחת הביתה.','all','p1',true,'2026-12-13','20:15',60,30,'approved'),
  ('0505550102','תניא למתחילים','פרק אחר פרק, בלי ידע מוקדם.','begin','p2',true,'2026-12-14','20:30',60,15,'approved'),
  ('0505550101','הלכה למעשה: הלכות שבת','הלכות שבת מעשיות לבית ולמשפחה.','all','p3',true,'2026-12-15','19:30',45,25,'approved'),
  ('0505550103','גמרא בעיון: מסכת ברכות','לימוד בעיון בחבורה קטנה.','adv','p4',true,'2026-12-16','20:00',90,12,'approved'),
  ('0505550102','חסידות: מאמר השבוע','מאמר חסידות אחד, לאט ולעומק.','all','p1',true,'2026-12-17','21:00',60,30,'approved'),
  ('0505550103','ערב עיון: הרמב״ם על התשובה','ערב לימוד חד-פעמי, פתוח לכל הקהילה.','all','p1',false,'2027-01-05','20:00',90,40,'approved'),
  ('0505550104','פרקי אבות לצעירים','משנה אחת בכל שבוע, עם שיחה פתוחה.','begin','p1',true,'2026-12-28','19:00',60,20,'pending'),
  ('0505550102','הכנה לט״ו בשבט: שבעת המינים','שיעור חד-פעמי לקראת החג.','all','p2',false,'2027-01-07','20:00',60,18,'pending')
) as v(phone, title, descr, level, place, weekly, d, st, dur, seats, status)
join app.staff s on s.phone = v.phone;

with names as (select array['אורי בן דוד','מיכל שחר','איתן רוזן','תמר גבאי','נדב אוחיון','שירה לביא','יונתן קדם','הדס מור','עידו שלום','רונית אשכנזי','אסף דהן','ליאת גולן','גיל נחום','אביטל צור','משה חדד','יעל שמש','רועי בכר','סיגל עמר','עמית טל','דנה אלקיים','צחי מלכה','נטע ברוך','אלעד סויסה','מורן יעקב','שי ביטון','חן אדרי','עומר זכאי','ענת פולק','ברק ששון','לימור וקנין','אריאל חזן','קרן דיין','יובל נגר','טליה סבג','אופיר ממן','רחלי אזולאי','דורון שטרן','מיה כרמי','ניר אבוטבול','הילה גרוס'] as a),
plan(title, cnt, j) as (values
  ('טעמי המקרא: קריאה בתורה',11,0),('פרשת השבוע',14,1),('תניא למתחילים',9,2),('הלכה למעשה: הלכות שבת',11,3),
  ('גמרא בעיון: מסכת ברכות',13,4),('חסידות: מאמר השבוע',6,5),('ערב עיון: הרמב״ם על התשובה',17,6))
insert into app.signups(lesson_id, name, phone, device_hash, created_at)
select l.id, (select a from names)[1 + ((p.j*11 + i*7) % 40)],
       '05255501' || lpad(((p.j*11 + i*7) % 40)::text, 2, '0'), 'sample',
       now() - interval '6 days' + (p.j*100 + i) * interval '1 minute'
from plan p join app.lessons l on l.title = p.title cross join lateral generate_series(0, p.cnt - 1) as i;
