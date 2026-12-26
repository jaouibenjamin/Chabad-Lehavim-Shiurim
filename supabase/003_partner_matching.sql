-- Study-partner matching between two people.
-- Same rules as the rest of the pilot: the tables are private, the site can only call the public
-- functions below, and each function checks who is asking.
--
-- Who is who: a person is recognised by the device key the lesson sign-up already uses (a long random
-- value kept in that browser). It proves "the same browser as before" and nothing more: it does not
-- prove that the phone number is theirs, and it does not follow them to another device.
--
-- Phone numbers: a phone number (and a full name) leaves the server in one case only, to the two sides
-- of an ask that the owner of the request approved. Everyone else sees a first name and one initial.

create table app.pair_topics (
  id text primary key check (id ~ '^[a-z_]{2,20}$'),
  label text not null check (char_length(label) between 2 and 30),
  sort int not null default 0,
  active boolean not null default true
);
create table app.pair_places (
  id text primary key check (id ~ '^[a-z_]{2,20}$'),
  label text not null check (char_length(label) between 2 and 30),
  sort int not null default 0,
  active boolean not null default true
);
create table app.pair_people (
  id uuid primary key default gen_random_uuid(),
  device_hash text not null unique,
  name text not null check (char_length(name) between 2 and 40),
  phone text not null check (phone ~ '^05[0-9]{8}$'),
  created_at timestamptz not null default clock_timestamp()
);
create table app.pair_requests (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references app.pair_people(id) on delete cascade,
  topic text not null references app.pair_topics(id),
  part text not null check (part in ('morning','noon','evening','flex')),
  days text not null default '' check (char_length(days) <= 30),
  place text not null references app.pair_places(id),
  level text not null check (level in ('new','some','deep')),
  note text not null default '' check (char_length(note) <= 90),
  status text not null default 'open' check (status in ('open','matched','removed')),
  created_at timestamptz not null default clock_timestamp(),
  removed_at timestamptz
);
create index pair_requests_person_idx on app.pair_requests(person_id);
create index pair_requests_status_idx on app.pair_requests(status, created_at desc);
create table app.pair_asks (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references app.pair_requests(id) on delete cascade,
  asker_id uuid not null references app.pair_people(id) on delete cascade,
  -- pending: waits for the owner. approved: both sides agreed. declined: the owner said no.
  -- cancelled: the asker took it back. closed: the request was removed.
  -- passed: the owner chose someone else; nobody said no, so this person may ask again if the request reopens.
  status text not null default 'pending' check (status in ('pending','approved','declined','cancelled','closed','passed')),
  tries int not null default 1,
  created_at timestamptz not null default clock_timestamp(),
  decided_at timestamptz,
  unique (request_id, asker_id)
);
create index pair_asks_asker_idx on app.pair_asks(asker_id);
-- a request has one partner at most
create unique index pair_asks_one_partner on app.pair_asks(request_id) where status = 'approved';
-- What the limits count. It is kept apart from the people so that "delete my details" cannot be used to start
-- the count again. It holds the hash of a browser's random key and no name or phone, and it is short-lived:
-- 'person', 'post' and 'ask' rows go after 2 days, a 'no' (an owner's no that still stands) after 30.
create table app.pair_events (
  id bigint generated always as identity primary key,
  device_hash text not null,
  kind text not null check (kind in ('person','post','ask','no')),
  ref uuid,
  at timestamptz not null default clock_timestamp()
);
create index pair_events_kind_idx on app.pair_events(kind, at);
create index pair_events_device_idx on app.pair_events(device_hash, kind);

alter table app.pair_topics enable row level security;
alter table app.pair_places enable row level security;
alter table app.pair_people enable row level security;
alter table app.pair_requests enable row level security;
alter table app.pair_asks enable row level security;
alter table app.pair_events enable row level security;
revoke all on app.pair_topics, app.pair_places, app.pair_people, app.pair_requests, app.pair_asks, app.pair_events from public, anon, authenticated;

-- The lists people choose from. Changing a label, hiding a row or adding one needs no change to the site.
insert into app.pair_topics(id, label, sort) values
  ('parasha','פרשת השבוע',1), ('tanakh','תנ״ך',2), ('avot','פרקי אבות',3), ('talmud','תלמוד למתחילים',4),
  ('hasidut','חסידות',5), ('halakha','הלכה יומיומית',6), ('holidays','חגים ומועדים',7), ('thought','מחשבת ישראל',8);
insert into app.pair_places(id, label, sort) values
  ('synagogue','בית הכנסת',1), ('chabad','בית חב״ד',2), ('cafe','בית קפה בלהבים',3), ('zoom','בזום',4);

-- ---------- internal helpers (not reachable from the API) ----------
-- tidies typed text; only the start of an over-long value is looked at, and the length checks then refuse it
-- (control characters and invisible direction marks go, so a name cannot be made to read as something else)
create function app.pair_clean(t text) returns text
language sql immutable set search_path = '' as
$$ select btrim(regexp_replace(regexp_replace(left(coalesce(t,''), 400), '[[:cntrl:]\u200B-\u200F\u202A-\u202E\u2066-\u2069]', ' ', 'g'), '\s+', ' ', 'g')) $$;

-- Free text may not carry a link, an address, markup or something that reads as a phone number: the only way
-- to get a phone number here is an approved ask. Hours such as 20:00 are fine. This is a courtesy filter and
-- not a wall (a number can still be spelled out in words); it only keeps a person from exposing themselves.
create function app.pair_bad_text(t text) returns boolean
language sql immutable set search_path = '' as $$
  select x ~* '(https?:|www\.|[<>@]|[a-z0-9]\.[a-z]{2,}|[0-9]([ .-]?[0-9]){6,})'
      or char_length(regexp_replace(regexp_replace(x, '[0-9]{1,2}:[0-9]{2}', '', 'g'), '[^0-9]', '', 'g')) >= 8
  from (select translate(coalesce(t,''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹０１２３４５６７８９', '012345678901234567890123456789') as x) v
$$;

-- what everyone may see of a name: the first name and one initial
create function app.pair_who(p_name text) returns text
language sql immutable set search_path = '' as $$
  select case when array_length(a,1) > 1 then a[1] || ' ' || left(a[array_length(a,1)],1) || '׳' else a[1] end
  from (select regexp_split_to_array(btrim(coalesce(p_name,'')), '\s+') as a) x
$$;

create function app.pair_me(p_device text) returns app.pair_people
language sql stable set search_path = '' as $$
  select p.* from app.pair_people p
  where char_length(coalesce(p_device,'')) between 32 and 128 and p.device_hash = app.sha(p_device)
$$;

-- finds the person behind a device key, or adds them
create function app.pair_enter(p_device text, p_name text, p_phone text, out o_id uuid, out o_error text)
language plpgsql set search_path = '' as $$
declare
  v_name text := app.pair_clean(p_name);
  v_phone text := regexp_replace(coalesce(p_phone,''), '\D', '', 'g');
begin
  if char_length(coalesce(p_device,'')) not between 32 and 128 or char_length(v_name) not between 2 and 40
     or app.pair_bad_text(v_name) or v_phone !~ '^05[0-9]{8}$' then
    o_error := 'invalid'; return;
  end if;
  select id into o_id from app.pair_people where device_hash = app.sha(p_device);
  if found then
    update app.pair_people set name = v_name, phone = v_phone
      where id = o_id and (name, phone) is distinct from (v_name, v_phone);
    return;
  end if;
  -- nothing here proves who is behind a new device, so new people can only appear this fast
  if (select count(*) from app.pair_events where kind = 'person' and at > now() - interval '1 hour') >= 40 then
    o_error := 'limit'; return;
  end if;
  insert into app.pair_people(device_hash, name, phone) values (app.sha(p_device), v_name, v_phone)
    on conflict (device_hash) do update set name = excluded.name, phone = excluded.phone
    returning id into o_id;
  insert into app.pair_events(device_hash, kind) values (app.sha(p_device), 'person');
end $$;

-- a request as everyone may see it: no phone, no full name, no person id
create function app.pair_request_json(r app.pair_requests) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', r.id,
    'who', app.pair_who((select name from app.pair_people where id = r.person_id)),
    'topic', r.topic, 'part', r.part, 'days', r.days, 'place', r.place, 'level', r.level, 'note', r.note,
    'status', r.status, 'at', (extract(epoch from r.created_at) * 1000)::bigint)
$$;

-- takes a request down; whoever asked or was matched sees that it is gone
create function app.pair_close_request(p_request uuid) returns void
language sql set search_path = '' as $$
  update app.pair_asks set status = 'closed', decided_at = now() where request_id = p_request and status in ('pending','approved');
  update app.pair_requests set status = 'removed', removed_at = now() where id = p_request;
$$;

-- Housekeeping, run when someone posts: nothing is kept longer than it is useful.
-- An open request that found nobody in 90 days comes down. A removed request goes 30 days after it was removed.
-- A person with nothing live (no open or matched request, no waiting or approved ask) goes after 180 days,
-- with their name and phone.
create function app.pair_tidy() returns void
language sql set search_path = '' as $$
  delete from app.pair_events where at < now() - interval '30 days' or (kind <> 'no' and at < now() - interval '2 days');
  select app.pair_close_request(r.id) from app.pair_requests r where r.status = 'open' and r.created_at < now() - interval '90 days';
  delete from app.pair_requests where status = 'removed' and coalesce(removed_at, created_at) < now() - interval '30 days';
  delete from app.pair_people p
   where p.created_at < now() - interval '180 days'
     and not exists (select 1 from app.pair_requests r where r.person_id = p.id and r.status in ('open','matched'))
     and not exists (select 1 from app.pair_asks a where a.asker_id = p.id and a.status in ('pending','approved'));
$$;


-- ---------- public API: everyone ----------
-- The open requests, and for a known device also "mine": my requests with who asked, and my asks.
create function public.pair_board(p_device text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_me app.pair_people;
begin
  select * into v_me from app.pair_me(p_device);
  return jsonb_build_object('ok', true, 'known', v_me.id is not null,
    'topics', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'label', label) order by sort, id), '[]'::jsonb) from app.pair_topics where active),
    'places', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'label', label) order by sort, id), '[]'::jsonb) from app.pair_places where active),
    'requests', (select coalesce(jsonb_agg(app.pair_request_json(r) || jsonb_build_object(
                    'mine', v_me.id is not null and r.person_id = v_me.id,
                    'ask', (select jsonb_build_object('id', a.id, 'status', a.status) from app.pair_asks a
                            where a.request_id = r.id and a.asker_id = v_me.id and a.status in ('pending','declined')))
                  order by r.created_at desc), '[]'::jsonb)
                 from app.pair_requests r where r.status = 'open'),
    'mine', case when v_me.id is null then null else jsonb_build_object(
      'requests', (select coalesce(jsonb_agg(app.pair_request_json(r) || jsonb_build_object('asks',
                      (select coalesce(jsonb_agg(
                                jsonb_build_object('id', a.id, 'status', a.status, 'who', app.pair_who(p.name),
                                  'at', (extract(epoch from a.created_at) * 1000)::bigint)
                                || case when a.status = 'approved' and r.status = 'matched'
                                        then jsonb_build_object('name', p.name, 'phone', p.phone) else '{}'::jsonb end
                                order by a.created_at), '[]'::jsonb)
                       from app.pair_asks a join app.pair_people p on p.id = a.asker_id
                       where a.request_id = r.id and a.status in ('pending','approved')))
                    order by r.created_at desc), '[]'::jsonb)
                   from app.pair_requests r where r.person_id = v_me.id and r.status in ('open','matched')),
      'asks', (select coalesce(jsonb_agg(
                        jsonb_build_object('id', a.id, 'status', a.status, 'request', app.pair_request_json(r))
                        || case when a.status = 'approved' and r.status = 'matched'
                                then jsonb_build_object('name', o.name, 'phone', o.phone) else '{}'::jsonb end
                        order by a.created_at desc), '[]'::jsonb)
               from app.pair_asks a join app.pair_requests r on r.id = a.request_id join app.pair_people o on o.id = r.person_id
               where a.asker_id = v_me.id
                 and (a.status in ('pending','approved')
                      or (a.status in ('declined','closed') and coalesce(a.decided_at, a.created_at) > now() - interval '14 days')
                      or (a.status = 'passed' and r.status = 'matched' and a.decided_at > now() - interval '14 days')))
    ) end);
end $$;

-- "I want to learn this, who joins me?"
create function public.pair_post(p_device text, p_name text, p_phone text, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_topic text := p->>'topic';
  v_part text := p->>'part';
  v_place text := p->>'place';
  v_level text := p->>'level';
  v_days text := app.pair_clean(p->>'days');
  v_note text := app.pair_clean(p->>'note');
  v_id uuid; v_err text; v_new uuid;
begin
  if v_topic is null or not exists (select 1 from app.pair_topics where id = v_topic and active)
     or v_place is null or not exists (select 1 from app.pair_places where id = v_place and active)
     or v_part is null or v_part not in ('morning','noon','evening','flex')
     or v_level is null or v_level not in ('new','some','deep')
     or char_length(v_days) > 30 or char_length(v_note) > 90 or app.pair_bad_text(v_days) or app.pair_bad_text(v_note) then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  perform app.pair_tidy();
  select o_id, o_error into v_id, v_err from app.pair_enter(p_device, p_name, p_phone);
  if v_err is not null then return jsonb_build_object('ok', false, 'error', v_err); end if;
  perform 1 from app.pair_people where id = v_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;  -- deleted meanwhile
  if exists (select 1 from app.pair_requests where person_id = v_id and topic = v_topic and status = 'open') then
    return jsonb_build_object('ok', false, 'error', 'already');
  end if;
  if (select count(*) from app.pair_requests where person_id = v_id and status = 'open') >= 3
     or (select count(*) from app.pair_events where device_hash = app.sha(p_device) and kind = 'post' and at > now() - interval '1 day') >= 6 then
    return jsonb_build_object('ok', false, 'error', 'limit');
  end if;
  if (select count(*) from app.pair_requests where status = 'open') >= 200 then
    return jsonb_build_object('ok', false, 'error', 'busy');
  end if;
  insert into app.pair_requests(person_id, topic, part, days, place, level, note)
    values (v_id, v_topic, v_part, v_days, v_place, v_level, v_note) returning id into v_new;
  insert into app.pair_events(device_hash, kind, ref) values (app.sha(p_device), 'post', v_new);
  return jsonb_build_object('ok', true, 'id', v_new);
end $$;

-- "I'd like to learn this with you": the asker's half of the agreement
create function public.pair_ask(p_device text, p_name text, p_phone text, p_request uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_err text; v_r app.pair_requests; v_a app.pair_asks; v_had boolean;
begin
  -- an ask for a request that is not there adds nobody
  if p_request is null or not exists (select 1 from app.pair_requests where id = p_request and status = 'open') then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;
  select o_id, o_error into v_id, v_err from app.pair_enter(p_device, p_name, p_phone);
  if v_err is not null then return jsonb_build_object('ok', false, 'error', v_err); end if;
  perform 1 from app.pair_people where id = v_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;  -- deleted meanwhile
  select * into v_r from app.pair_requests where id = p_request for update;
  if not found or v_r.status <> 'open' then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
  if v_r.person_id = v_id then return jsonb_build_object('ok', false, 'error', 'own'); end if;
  select * into v_a from app.pair_asks where request_id = p_request and asker_id = v_id for update;
  v_had := found;
  if v_had and v_a.status = 'pending' then return jsonb_build_object('ok', false, 'error', 'already'); end if;
  -- a no from the owner stands (also across "delete my details"), and taking an ask back and sending it again
  -- has an end. Someone the owner passed over for another partner was never told no, and may ask again.
  if (v_had and (v_a.status not in ('cancelled','passed') or v_a.tries >= 3))
     or exists (select 1 from app.pair_events where device_hash = app.sha(p_device) and kind = 'no' and ref = p_request) then
    return jsonb_build_object('ok', false, 'error', 'declined');
  end if;
  if (select count(*) from app.pair_events where device_hash = app.sha(p_device) and kind = 'ask' and at > now() - interval '1 day') >= 10 then
    return jsonb_build_object('ok', false, 'error', 'limit');
  end if;
  if (select count(*) from app.pair_asks where request_id = p_request and status = 'pending') >= 15 then
    return jsonb_build_object('ok', false, 'error', 'busy');
  end if;
  if v_had then
    update app.pair_asks set status = 'pending', tries = tries + 1, created_at = clock_timestamp(), decided_at = null where id = v_a.id;
  else
    insert into app.pair_asks(request_id, asker_id) values (p_request, v_id) returning * into v_a;
  end if;
  insert into app.pair_events(device_hash, kind, ref) values (app.sha(p_device), 'ask', p_request);
  return jsonb_build_object('ok', true, 'id', v_a.id);
end $$;

-- the owner's half: yes or no to one ask. A yes is what lets the two see each other's phone.
create function public.pair_decide(p_device text, p_ask uuid, p_approve boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_me app.pair_people; v_a app.pair_asks; v_r app.pair_requests;
begin
  select * into v_me from app.pair_me(p_device);
  if v_me.id is null or p_approve is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  select * into v_a from app.pair_asks where id = p_ask;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  select * into v_r from app.pair_requests where id = v_a.request_id for update;
  if not found or v_r.person_id <> v_me.id then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  select * into v_a from app.pair_asks where id = p_ask for update;
  -- the asker may have deleted their details while this waited for its turn
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if v_a.status <> 'pending' or v_r.status <> 'open' then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
  if p_approve then
    update app.pair_asks set status = 'approved', decided_at = now() where id = p_ask;
    -- the others were not told no: the owner chose someone else, and they may ask again if this reopens
    update app.pair_asks set status = 'passed', decided_at = now() where request_id = v_r.id and status = 'pending' and id <> p_ask;
    update app.pair_requests set status = 'matched' where id = v_r.id;
  else
    update app.pair_asks set status = 'declined', decided_at = now() where id = p_ask;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- the asker takes an ask back, before or after it was approved
create function public.pair_cancel_ask(p_device text, p_ask uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_me app.pair_people; v_a app.pair_asks;
begin
  select * into v_me from app.pair_me(p_device);
  if v_me.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  select * into v_a from app.pair_asks where id = p_ask and asker_id = v_me.id;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  perform 1 from app.pair_requests where id = v_a.request_id for update;
  select * into v_a from app.pair_asks where id = p_ask for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if v_a.status = 'pending' then
    update app.pair_asks set status = 'cancelled', decided_at = now() where id = p_ask;
  elsif v_a.status = 'approved' then
    update app.pair_asks set status = 'cancelled', decided_at = now() where id = p_ask;
    update app.pair_requests set status = 'open' where id = v_a.request_id and status = 'matched';
  else
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- the owner takes a request down; whoever asked or was matched sees that it is gone
create function public.pair_remove_request(p_device text, p_request uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_me app.pair_people;
begin
  select * into v_me from app.pair_me(p_device);
  if v_me.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  perform 1 from app.pair_requests where id = p_request and person_id = v_me.id and status <> 'removed' for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  perform app.pair_close_request(p_request);
  return jsonb_build_object('ok', true);
end $$;

-- "delete my details": the person, their requests and their asks are deleted for good
create function public.pair_forget(p_device text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_me app.pair_people;
begin
  select * into v_me from app.pair_me(p_device);
  if v_me.id is null then return jsonb_build_object('ok', true, 'n', 0); end if;
  perform 1 from app.pair_people where id = v_me.id for update;
  if not found then return jsonb_build_object('ok', true, 'n', 0); end if;
  -- Every request this touches (mine, and the ones I asked about) is held first, always in the same order,
  -- so an approval or another delete running at the same moment waits its turn instead of crossing this one.
  perform 1 from (select r.id from app.pair_requests r
                  where r.person_id = v_me.id or r.id in (select a.request_id from app.pair_asks a where a.asker_id = v_me.id)
                  order by r.id for update) held;
  -- a no I was given still stands after my details are gone
  insert into app.pair_events(device_hash, kind, ref)
    select v_me.device_hash, 'no', a.request_id from app.pair_asks a join app.pair_requests r on r.id = a.request_id
    where a.asker_id = v_me.id and r.status = 'open' and (a.status = 'declined' or a.tries >= 3);
  -- a request I was matched to goes back to the open list
  update app.pair_requests set status = 'open'
    where status = 'matched' and id in (select request_id from app.pair_asks where asker_id = v_me.id and status = 'approved');
  delete from app.pair_people where id = v_me.id;
  return jsonb_build_object('ok', true, 'n', 1);
end $$;

-- ---------- public API: manager ----------
-- What the rabbi sees: the requests and how they stand, with no phone numbers.
create function public.manager_pairs(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_s app.staff;
begin
  select * into v_s from app.session_staff(p_token);
  if v_s.id is null then return jsonb_build_object('ok', false, 'error', 'session'); end if;
  if v_s.role <> 'manager' then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  return jsonb_build_object('ok', true,
    'people', (select count(*) from app.pair_people),
    'requests', (select coalesce(jsonb_agg(app.pair_request_json(r) || jsonb_build_object(
                    'waiting', (select count(*) from app.pair_asks a where a.request_id = r.id and a.status = 'pending'),
                    'partner', (select app.pair_who(p.name) from app.pair_asks a join app.pair_people p on p.id = a.asker_id
                                where a.request_id = r.id and a.status = 'approved'))
                  order by r.created_at desc), '[]'::jsonb)
                 from app.pair_requests r where r.status in ('open','matched')));
end $$;

create function public.manager_pair_remove(p_token text, p_request uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_s app.staff;
begin
  select * into v_s from app.session_staff(p_token);
  if v_s.id is null then return jsonb_build_object('ok', false, 'error', 'session'); end if;
  if v_s.role <> 'manager' then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  perform 1 from app.pair_requests where id = p_request and status <> 'removed' for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  perform app.pair_close_request(p_request);
  return jsonb_build_object('ok', true);
end $$;

-- only these are callable with the site's publishable key
revoke execute on all functions in schema app from public, anon, authenticated;
revoke execute on function public.pair_board(text), public.pair_post(text, text, text, jsonb), public.pair_ask(text, text, text, uuid),
  public.pair_decide(text, uuid, boolean), public.pair_cancel_ask(text, uuid), public.pair_remove_request(text, uuid),
  public.pair_forget(text), public.manager_pairs(text), public.manager_pair_remove(text, uuid) from public;
grant execute on function public.pair_board(text), public.pair_post(text, text, text, jsonb), public.pair_ask(text, text, text, uuid),
  public.pair_decide(text, uuid, boolean), public.pair_cancel_ask(text, uuid), public.pair_remove_request(text, uuid),
  public.pair_forget(text), public.manager_pairs(text), public.manager_pair_remove(text, uuid) to anon, authenticated;
