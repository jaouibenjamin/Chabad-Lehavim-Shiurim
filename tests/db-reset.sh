#!/bin/bash
# Rebuilds a throwaway local database that looks like the hosted one: roles anon/authenticated, the extensions schema,
# then the three setup files in order. Nothing here touches the hosted project.
set -e
S=${1:-$(cd "$(dirname "$0")/../supabase" && pwd)}; DB=shiurim_test
psql -X -q -d postgres -c "drop database if exists $DB" -c "create database $DB"
psql -X -q -d postgres <<'SQL'
do $$ begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
end $$;
SQL
psql -X -q -v ON_ERROR_STOP=1 -d $DB <<'SQL'
create schema extensions;
grant usage on schema extensions to anon, authenticated;
-- the hosted project gives the site's roles the right to call new public functions by default
alter default privileges in schema public grant execute on functions to anon, authenticated;
grant usage on schema public to anon, authenticated;
SQL
for f in 001_schema_and_api.sql 002_sample_data.sql 003_partner_matching.sql; do
  psql -X -q -v ON_ERROR_STOP=1 -d $DB -f "$S/$f" >/dev/null
done
echo "db ready"
