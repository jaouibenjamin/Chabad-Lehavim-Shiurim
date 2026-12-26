# Local checks for the partner matching

These run against a throwaway local database. They never touch the hosted project.

Needs: PostgreSQL 16 with the `pgcrypto` extension, a local superuser for the current user, Node 18 or later, and `npm install jsdom` in this folder.

```
./db-reset.sh        # builds the local database `shiurim_test` from ../supabase/001, 002, 003
node pairdb.js       # server rules, as the site's own role: who may read what, and when a phone number is served
./db-reset.sh
node pair2.js        # two separate browsers and an onlooker, through a local stand-in for the hosted API (srv.js)
```

`srv.js` is only a stand-in for the hosted API: it runs `public.<function>` with named arguments as the role `anon`.
