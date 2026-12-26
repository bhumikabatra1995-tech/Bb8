# Caption This

A party caption game for Aarohee and Gautam's engagement. Photos and videos
are projected with a number each; guests send a caption for each number.

- **Guests** open the app, add a name, and write captions beside the numbers.
- **Hosts** tap "Host", enter the host code, and see each number's captions
  without names. Each host has one vote per number. Tapping a caption reveals
  who wrote it and gives them a point. Once every number has a vote, hosts can
  share the results, names included, with every guest's phone.

Guests never receive other people's captions, and hosts never receive a name
until its caption is picked or the results are shared. The database enforces both.

## Put it online

1. **Supabase**: SQL Editor > paste `supabase/schema.sql` > Run. The result is
   the host code. It can share a project with the family app.
2. **Vercel**: Add New > Project > this repo. Root Directory `engagement`,
   preset Vite, and two environment variables from Supabase's API settings:
   `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (the anon or publishable
   key, never the secret one).

Without those variables it runs in practice mode, on one device only.

## Work on it

```bash
npm install
npm run dev          # practice mode; host code PARTY
npm test             # checks the database rules in an in-memory Postgres
./build-preview.sh   # one-page mock-up with sample captions
```
