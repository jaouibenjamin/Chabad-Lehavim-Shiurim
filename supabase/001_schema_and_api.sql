-- Shiurim pilot: all tables live in a private schema that the API does not expose.
-- The site holds only the publishable key and can do nothing except call the
-- public functions below; each function checks who is asking.

create extension if not exists pgcrypto with schema extensions;
create schema if not exists app;
revoke all on schema app from public, anon, authenticated;

create table app.places (
  id text primary key,
  site text not null,
  room text not null,
  sort int not null default 0
);
create table app.staff (
  id uuid primary key default gen_random_uuid(),
  role text not null check (role in ('teacher','manager')),
  name text not null check (char_length(name) between 2 and 40),
  phone text not null unique check (phone ~ '^05[0-9]{8}$'),
  code_hash text not null,
  active boolean not null default true,
  created_at timestamptz not null default clock_timestamp()
);
create table app.lessons (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references app.staff(id),
  title text not null check (char_length(title) between 2 and 60),
  descr text not null default '' check (char_length(descr) <= 140),
  level text not null check (level in ('all','begin','adv')),
  place_id text not null references app.places(id),
  weekly boolean not null,
  date date not null,
  start time not null,
  dur int not null check (dur in (45,60,90,120)),
  seats int not null check (seats between 2 and 200),
  status text not null default 'pending' check (status in ('pending','approved','rejected','cancelled')),
  created_at timestamptz not null default clock_timestamp()
);
create index lessons_teacher_idx on app.lessons(teacher_id);
create table app.signups (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references app.lessons(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 40),
  phone text not null check (phone ~ '^05[0-9]{8}$'),
  device_hash text not null,
  created_at timestamptz not null default clock_timestamp(),
  unique (lesson_id, phone)
);
create index signups_device_idx on app.signups(device_hash);
create table app.sessions (
  token_hash text primary key,
  staff_id uuid not null references app.staff(id) on delete cascade,
  expires_at timestamptz not null
);
create table app.login_attempts (
  key text primary key,
  fails int not null default 0,
  locked_until timestamptz
);

alter table app.places enable row level security;
alter table app.staff enable row level security;
alter table app.lessons enable row level security;
alter table app.signups enable row level security;
alter table app.sessions enable row level security;
alter table app.login_attempts enable row level security;
revoke all on all tables in schema app from public, anon, authenticated;

-- ---------- internal helpers (not reachable from the API) ----------
create function app.sha(t text) returns text
language sql immutable set search_path = '' as
$$ select encode(sha256(convert_to(coalesce(t,''),'UTF8')),'hex') $$;

create function app.new_code() returns text
language sql volatile set search_path = '' as
$$ select lpad(((('x'||encode(extensions.gen_random_bytes(4),'hex'))::bit(32)::bigint) % 1000000)::text, 6, '0') $$;

create view app.signup_ranked as
  select s.id, s.lesson_id, s.name, s.phone, s.device_hash, s.created_at, l.seats,
         row_number() over (partition by s.lesson_id order by s.created_at, s.id) as n
  from app.signups s join app.lessons l on l.id = s.lesson_id;

create function app.lesson_json(l app.lessons) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', l.id, 'teacherId', l.teacher_id,
    'teacherName', (select name from app.staff where id = l.teacher_id),
    'title', l.title, 'desc', l.descr, 'level', l.level, 'placeId', l.place_id,
    'weekly', l.weekly, 'date', to_char(l.date,'YYYY-MM-DD'), 'dow', extract(dow from l.date)::int,
    'start', to_char(l.start,'HH24:MI'), 'dur', l.dur, 'seats', l.seats, 'status', l.status,
    'reg', least(l.seats, (select count(*) from app.signups s where s.lesson_id = l.id))::int,
    'wait', greatest(0, (select count(*) from app.signups s where s.lesson_id = l.id) - l.seats)::int)
$$;

create function app.signup_json(r app.signup_ranked) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', r.id, 'lessonId', r.lesson_id, 'name', r.name, 'phone', r.phone, 'n', r.n,
    'st', case when r.n <= r.seats then 'reg' else 'wait' end, 'pos', greatest(0, r.n - r.seats))
$$;

create function app.places_json() returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'site', site, 'room', room) order by sort), '[]'::jsonb) from app.places
$$;

create function app.session_staff(p_token text) returns app.staff
language sql stable set search_path = '' as $$
  select s.* from app.sessions x join app.staff s on s.id = x.staff_id
  where x.token_hash = app.sha(p_token) and x.expires_at > now() and s.active and char_length(coalesce(p_token,'')) >= 32
$$;

-- first lesson that collides: same room at the same time, or same teacher in two places
create function app.find_clash(p_id uuid, p_teacher uuid, p_place text, p_weekly boolean, p_date date, p_start time, p_dur int, p_statuses text[])
returns app.lessons language sql stable set search_path = '' as $$
  select l.* from app.lessons l
  where l.id is distinct from p_id and l.status = any(p_statuses)
    and (l.place_id = p_place or l.teacher_id = p_teacher)
    and extract(epoch from l.start)/60 < extract(epoch from p_start)/60 + p_dur
    and extract(epoch from p_start)/60 < extract(epoch from l.start)/60 + l.dur
    and extract(dow from l.date) = extract(dow from p_date)
    and ( (l.weekly and p_weekly)
       or (not l.weekly and not p_weekly and l.date = p_date)
       or (l.weekly and not p_weekly and p_date >= l.date)
       or (not l.weekly and p_weekly and l.date >= p_date) )
  order by (l.place_id = p_place) desc, l.created_at
  limit 1
$$;

create function app.clash_json(c app.lessons, p_place text) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('type', case when c.place_id = p_place then 'place' else 'teacher' end,
    'title', c.title, 'placeId', c.place_id, 'weekly', c.weekly, 'dow', extract(dow from c.date)::int,
    'date', to_char(c.date,'YYYY-MM-DD'), 'start', to_char(c.start,'HH24:MI'), 'dur', c.dur)
$$;

-- ---------- public API: learners (no login) ----------
create function public.app_bootstrap(p_device text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'places', app.places_json(),
    'lessons', (select coalesce(jsonb_agg(app.lesson_json(l) order by l.date, l.start), '[]'::jsonb)
                from app.lessons l where l.status = 'approved'),
    'signups', (select coalesce(jsonb_agg(app.signup_json(r) order by r.created_at), '[]'::jsonb)
                from app.signup_ranked r join app.lessons l on l.id = r.lesson_id
                where l.status = 'approved' and char_length(coalesce(p_device,'')) >= 32 and r.device_hash = app.sha(p_device)))
$$;

create function public.learner_signup(p_device text, p_lesson uuid, p_name text, p_phone text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := btrim(coalesce(p_name,''));
  v_phone text := regexp_replace(coalesce(p_phone,''), '\D', '', 'g');
  v_l app.lessons;
  v_id uuid;
  v_n int;
begin
  if char_length(coalesce(p_device,'')) < 32 or char_length(p_device) > 128 then return jsonb_build_object('ok', false, 'error', 'invalid'); end if;
  if char_length(v_name) not between 2 and 40 or v_phone !~ '^05[0-9]{8}$' then return jsonb_build_object('ok', false, 'error', 'invalid'); end if;
  select * into v_l from app.lessons where id = p_lesson and status = 'approved' for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
  if not v_l.weekly and v_l.date < (now() at time zone 'Asia/Jerusalem')::date then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
  if (select count(*) from app.signups where device_hash = app.sha(p_device) and created_at > now() - interval '1 day') >= 15 then
    return jsonb_build_object('ok', false, 'error', 'limit');
  end if;
  if (select count(*) from app.signups where lesson_id = p_lesson) >= v_l.seats + 50 then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;
  begin
    insert into app.signups(lesson_id, name, phone, device_hash) values (p_lesson, v_name, v_phone, app.sha(p_device)) returning id into v_id;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'already');
  end;
  select n into v_n from app.signup_ranked where id = v_id;
  return jsonb_build_object('ok', true, 'st', case when v_n <= v_l.seats then 'reg' else 'wait' end, 'pos', greatest(0, v_n - v_l.seats));
end $$;

create function public.learner_cancel(p_device text, p_signup uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_r app.signup_ranked;
  v_total int;
begin
  select * into v_r from app.signup_ranked where id = p_signup and device_hash = app.sha(p_device) and char_length(coalesce(p_device,'')) >= 32;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  perform 1 from app.lessons where id = v_r.lesson_id for update;
  select count(*) into v_total from app.signups where lesson_id = v_r.lesson_id;
  delete from app.signups where id = p_signup;
  return jsonb_build_object('ok', true, 'promoted', v_r.n <= v_r.seats and v_total > v_r.seats);
end $$;

-- ---------- public API: staff login ----------
create function public.staff_login(p_phone text, p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_phone text := regexp_replace(coalesce(p_phone,''), '\D', '', 'g');
  v_key text;
  v_att app.login_attempts;
  v_s app.staff;
  v_token text;
  v_fails int;
begin
  if v_phone !~ '^05[0-9]{8}$' or coalesce(p_code,'') !~ '^[0-9]{6}$' then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  v_key := 'staff:' || v_phone;
  select * into v_att from app.login_attempts where key = v_key;
  if found and v_att.locked_until is not null and v_att.locked_until > now() then
    return jsonb_build_object('ok', false, 'error', 'locked');
  end if;
  select * into v_s from app.staff where phone = v_phone;
  if found and v_s.code_hash = extensions.crypt(p_code, v_s.code_hash) then
    delete from app.login_attempts where key = v_key;
    if not v_s.active then return jsonb_build_object('ok', false, 'error', 'blocked'); end if;
    delete from app.sessions where expires_at < now();
    v_token := encode(extensions.gen_random_bytes(32), 'hex');
    insert into app.sessions(token_hash, staff_id, expires_at) values (app.sha(v_token), v_s.id, now() + interval '12 hours');
    return jsonb_build_object('ok', true, 'token', v_token, 'role', v_s.role, 'name', v_s.name);
  end if;
  insert into app.login_attempts(key, fails) values (v_key, 1)
    on conflict (key) do update set fails = app.login_attempts.fails + 1
    returning fails into v_fails;
  if v_fails >= 5 then
    update app.login_attempts set fails = 0, locked_until = now() + interval '5 minutes' where key = v_key;
  end if;
  return jsonb_build_object('ok', false, 'error', 'denied');
end $$;

create function public.staff_logout(p_token text) returns jsonb
language sql security definer set search_path = '' as $$
  with d as (delete from app.sessions where token_hash = app.sha(p_token) returning 1)
  select jsonb_build_object('ok', true, 'n', (select count(*) from d))
$$;

create function public.staff_data(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_s app.staff;
begin
  select * into v_s from app.session_staff(p_token);
  if v_s.id is null then return jsonb_build_object('ok', false, 'error', 'session'); end if;
  if v_s.role = 'teacher' then
    return jsonb_build_object('ok', true, 'role', 'teacher', 'me', jsonb_build_object('id', v_s.id, 'name', v_s.name),
      'places', app.places_json(),
      'lessons', (select coalesce(jsonb_agg(app.lesson_json(l) order by l.date, l.start), '[]'::jsonb)
                  from app.lessons l where l.teacher_id = v_s.id and l.status <> 'cancelled'),
      'signups', (select coalesce(jsonb_agg(app.signup_json(r) order by r.n), '[]'::jsonb)
                  from app.signup_ranked r join app.lessons l on l.id = r.lesson_id
                  where l.teacher_id = v_s.id and l.status = 'approved'));
  end if;
  return jsonb_build_object('ok', true, 'role', 'manager', 'me', jsonb_build_object('id', v_s.id, 'name', v_s.name),
    'places', app.places_json(),
    'lessons', (select coalesce(jsonb_agg(app.lesson_json(l) order by l.date, l.start), '[]'::jsonb)
                from app.lessons l where l.status <> 'cancelled'),
    'signups', (select coalesce(jsonb_agg(app.signup_json(r) order by r.n), '[]'::jsonb)
                from app.signup_ranked r join app.lessons l on l.id = r.lesson_id where l.status = 'approved'),
    'teachers', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'phone', t.phone, 'active', t.active,
                   'lessons', (select count(*) from app.lessons l where l.teacher_id = t.id and l.status = 'approved')) order by t.created_at), '[]'::jsonb)
                 from app.staff t where t.role = 'teacher'));
end $$;

-- ---------- public API: teacher ----------
create function public.teacher_create_lesson(p_token text, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_s app.staff;
  v_title text := btrim(coalesce(p->>'title',''));
  v_desc text := btrim(coalesce(p->>'desc',''));
  v_level text := p->>'level';
  v_place text := p->>'place';
  v_weekly boolean := coalesce(p->>'kind','weekly') <> 'once';
  v_date date; v_start time; v_dur int; v_seats int;
  v_c app.lessons;
begin
  select * into v_s from app.session_staff(p_token);
  if v_s.id is null then return jsonb_build_object('ok', false, 'error', 'session'); end if;
  if v_s.role <> 'teacher' then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  begin
    v_date := (p->>'date')::date; v_start := (p->>'start')::time; v_dur := (p->>'dur')::int; v_seats := (p->>'seats')::int;
  exception when others then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end;
  if char_length(v_title) not between 2 and 60 or char_length(v_desc) > 140 or v_level is null or v_level not in ('all','begin','adv')
     or not exists (select 1 from app.places where id = v_place)
     or v_date is null or v_start is null or v_dur is null or v_dur not in (45,60,90,120) or v_seats is null or v_seats not between 2 and 200
     or v_date < (now() at time zone 'Asia/Jerusalem')::date or v_date > (now() at time zone 'Asia/Jerusalem')::date + 365 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  if (select count(*) from app.lessons where teacher_id = v_s.id and status = 'pending') >= 10 then
    return jsonb_build_object('ok', false, 'error', 'limit');
  end if;
  perform pg_advisory_xact_lock(hashtext('shiurim-lessons'));
  select * into v_c from app.find_clash(null, v_s.id, v_place, v_weekly, v_date, v_start, v_dur, array['approved','pending']);
  if v_c.id is not null then return jsonb_build_object('ok', false, 'error', 'clash', 'clash', app.clash_json(v_c, v_place)); end if;
  insert into app.lessons(teacher_id, title, descr, level, place_id, weekly, date, start, dur, seats, status)
    values (v_s.id, v_title, v_desc, v_level, v_place, v_weekly, v_date, v_start, v_dur, v_seats, 'pending');
  return jsonb_build_object('ok', true);
end $$;

-- ---------- public API: manager ----------
create function public.manager_set_lesson_status(p_token text, p_lesson uuid, p_status text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_s app.staff; v_l app.lessons; v_c app.lessons;
begin
  select * into v_s from app.session_staff(p_token);
  if v_s.id is null then return jsonb_build_object('ok', false, 'error', 'session'); end if;
  if v_s.role <> 'manager' then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  perform pg_advisory_xact_lock(hashtext('shiurim-lessons'));
  select * into v_l from app.lessons where id = p_lesson for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if p_status = 'approved' and v_l.status = 'pending' then
    select * into v_c from app.find_clash(v_l.id, v_l.teacher_id, v_l.place_id, v_l.weekly, v_l.date, v_l.start, v_l.dur, array['approved']);
    if v_c.id is not null then return jsonb_build_object('ok', false, 'error', 'clash', 'clash', app.clash_json(v_c, v_l.place_id)); end if;
  elsif p_status = 'rejected' and v_l.status = 'pending' then null;
  elsif p_status = 'cancelled' and v_l.status = 'approved' then null;
  else return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  update app.lessons set status = p_status where id = p_lesson;
  return jsonb_build_object('ok', true);
end $$;

create function public.manager_add_teacher(p_token text, p_name text, p_phone text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_s app.staff;
  v_name text := btrim(coalesce(p_name,''));
  v_phone text := regexp_replace(coalesce(p_phone,''), '\D', '', 'g');
  v_code text;
begin
  select * into v_s from app.session_staff(p_token);
  if v_s.id is null then return jsonb_build_object('ok', false, 'error', 'session'); end if;
  if v_s.role <> 'manager' then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  if char_length(v_name) not between 2 and 40 or v_phone !~ '^05[0-9]{8}$' then return jsonb_build_object('ok', false, 'error', 'invalid'); end if;
  if exists (select 1 from app.staff where phone = v_phone) then return jsonb_build_object('ok', false, 'error', 'exists'); end if;
  if (select count(*) from app.staff) >= 200 then return jsonb_build_object('ok', false, 'error', 'limit'); end if;
  v_code := app.new_code();
  insert into app.staff(role, name, phone, code_hash) values ('teacher', v_name, v_phone, extensions.crypt(v_code, extensions.gen_salt('bf', 8)));
  return jsonb_build_object('ok', true, 'code', v_code);
end $$;

create function public.manager_update_teacher(p_token text, p_teacher uuid, p_action text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_s app.staff; v_t app.staff; v_code text;
begin
  select * into v_s from app.session_staff(p_token);
  if v_s.id is null then return jsonb_build_object('ok', false, 'error', 'session'); end if;
  if v_s.role <> 'manager' then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  select * into v_t from app.staff where id = p_teacher and role = 'teacher' for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if p_action = 'toggle' then
    update app.staff set active = not active where id = p_teacher;
    delete from app.sessions where staff_id = p_teacher;
    return jsonb_build_object('ok', true, 'active', not v_t.active);
  elsif p_action = 'reset_code' then
    v_code := app.new_code();
    update app.staff set code_hash = extensions.crypt(v_code, extensions.gen_salt('bf', 8)) where id = p_teacher;
    delete from app.sessions where staff_id = p_teacher;
    delete from app.login_attempts where key = 'staff:' || v_t.phone;
    return jsonb_build_object('ok', true, 'code', v_code);
  end if;
  return jsonb_build_object('ok', false, 'error', 'invalid');
end $$;

-- only these functions are callable with the site's publishable key
revoke execute on all functions in schema app from public, anon, authenticated;
revoke execute on all functions in schema public from public;
grant execute on function public.app_bootstrap(text), public.learner_signup(text, uuid, text, text), public.learner_cancel(text, uuid),
  public.staff_login(text, text), public.staff_logout(text), public.staff_data(text), public.teacher_create_lesson(text, jsonb),
  public.manager_set_lesson_status(text, uuid, text), public.manager_add_teacher(text, text, text),
  public.manager_update_teacher(text, uuid, text) to anon, authenticated;
