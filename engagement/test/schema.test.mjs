// Runs the real schema.sql in an in-memory Postgres, as Supabase's anon role.
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const db = new PGlite()
await db.exec('create role anon; create role authenticated; alter default privileges grant all on functions to anon, authenticated; alter default privileges grant all on tables to anon, authenticated;')
const sql = readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8')
const code = (await db.exec(sql)).at(-1).rows[0]['YOUR HOST CODE']
assert.match(code, /^[A-Z2-9]{6}$/)
assert.equal((await db.exec(sql)).at(-1).rows[0]['YOUR HOST CODE'], code, 're-running keeps the code')
await db.exec('set role anon')

const call = async (fn, ...a) => (await db.query(`select public.caption_${fn}(${a.map((_, i) => `$${i + 1}`)}) as r`, a)).rows[0].r
const fails = (p, m) => assert.rejects(p, new RegExp(m))
const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222'

await fails(db.query('select * from caption_entries'), 'permission denied')
await fails(db.query('select * from caption_settings'), 'permission denied')
await fails(call('check', code), 'permission denied')
await fails(db.query('select * from caption_board()'), 'permission denied')
await fails(db.query('select * from caption_votes'), 'permission denied')
await fails(call('submit', A, 1, 'hi'), 'not_joined')
await call('join', A, '  Asha   K ')
await fails(call('join', B, 'asha k'), 'name_taken')
await call('join', B, 'Dev')
await call('submit', A, 1, 'first'); await call('submit', A, 1, 'edited'); await call('submit', B, 1, 'second')
await fails(call('submit', A, 6, 'x'), 'closed')
await fails(call('host', 'WRONG1'), 'bad_code')
let h = await call('host', code.toLowerCase())
assert.deepEqual(h.captions.map((c) => [c.text, c.by]), [['edited', null], ['second', null]])
assert.deepEqual([h.guests, h.senders], [2, 2])
assert.ok(!JSON.stringify(h).includes('Asha'), 'no names before a pick')
assert.equal(await call('pick', code, h.captions[0].id, true), 'Asha K')
await fails(call('submit', A, 1, 'too late'), 'closed')
h = await call('host', code)
assert.deepEqual(h.scores, [{ name: 'Asha K', points: 1 }])
assert.equal((await call('me', A)).mine[0].picked, true)
await call('pick', code, h.captions[0].id, false)
await call('hide', code, h.captions[1].id, true)

// voting and results
const V = '33333333-3333-4333-8333-333333333333', W = '44444444-4444-4444-8444-444444444444'
await call('hide', code, h.captions[1].id, false)
await call('submit', B, 2, 'solo')
const [a1, b1] = h.captions.map((c) => c.id)
await call('vote', code, V, a1, true); await call('vote', code, V, b1, true); await call('vote', code, W, b1, true)
h = await call('host', code, V)
assert.deepEqual(h.captions.map((c) => [c.votes, c.voted, c.won, c.by]), [[0, false, false, null], [2, true, false, null], [0, false, false, null]])
await fails(call('share', code, true), 'not_voted')
assert.equal((await call('me', A)).results, null)
await call('vote', code, V, h.captions[2].id, true); await call('share', code, true)
let r = (await call('me', A)).results
assert.deepEqual(r.captions.map((c) => [c.n, c.by, c.votes, c.won, c.own]), [[1, 'Dev', 2, true, false], [1, 'Asha K', 0, false, true], [2, 'Dev', 1, true, false]])
assert.deepEqual(r.scores, [{ name: 'Dev', points: 2 }])
await fails(call('submit', A, 3, 'late'), 'closed')
await fails(call('vote', code, V, a1, true), 'decided')
await call('pick', code, a1, true); r = (await call('me', A)).results
assert.deepEqual(r.captions.filter((c) => c.won).map((c) => c.by), ['Asha K', 'Dev'], 'a host pick beats the vote')
await call('pick', code, a1, false); await call('share', code, false)
assert.equal((await call('me', A)).results, null); assert.deepEqual((await call('host', code)).scores, [])
await call('pick', code, b1, true); await fails(call('vote', code, V, a1, true), 'decided'); await call('pick', code, b1, false); await call('vote', code, V, a1, true)
await call('hide', code, b1, true); assert.equal((await call('host', code)).captions[1].votes, 0)

await call('open', code, 2, false); await fails(call('submit', A, 2, 'x'), 'closed')
await call('open', code, 2, true); await call('submit', A, 2, 'x')
await call('total', code, 8); await call('submit', A, 8, 'x')
await fails(call('new_code', code, 'abc'), 'short_code')
await call('new_code', code, 'GGAV2026'); await fails(call('clear', code), 'bad_code'); await call('clear', 'GGAV2026')
h = await call('host', 'GGAV2026')
assert.deepEqual([h.guests, h.captions, h.scores, h.pictures.length], [0, [], [], 8])
assert.equal((await call('me', A)).name, null)
console.log('schema: all checks passed')
