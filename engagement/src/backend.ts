/**
 * With VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY set, every phone shares one
 * database. Without them the app runs in practice mode, on this device only.
 */
export type Picture = { n: number; open: boolean }
export type Me = { name: string | null; pictures: Picture[]; mine: { n: number; text: string; picked: boolean }[] }
export type Caption = { id: string; n: number; text: string; hidden: boolean; picked: boolean; by: string | null }
export type Host = { pictures: Picture[]; captions: Caption[]; scores: { name: string; points: number }[]; guests: number; senders: number }

const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim().replace(/\/+$/, '')
const key = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim()
export const live = Boolean(url && key)
export const sample = Boolean(import.meta.env.VITE_SAMPLE)
export const PRACTICE_CODE = 'PARTY'

const memory = new Map<string, string>()
export const saved = {
  get: (k: string) => { try { return localStorage.getItem(k) ?? memory.get(k) ?? null } catch { return memory.get(k) ?? null } },
  set: (k: string, v: string) => { memory.set(k, v); try { localStorage.setItem(k, v) } catch { /* private window */ } },
  drop: (k: string) => { memory.delete(k); try { localStorage.removeItem(k) } catch { /* private window */ } },
}

const uuid = () => {
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 15) | 64
  b[8] = (b[8] & 63) | 128
  return [...b].map((x, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + x.toString(16).padStart(2, '0')).join('')
}
const device = saved.get('caption-device') ?? uuid()
saved.set('caption-device', device)

const MESSAGES: Record<string, string> = {
  bad_code: 'That code didn’t work. Check it and try again.',
  name_taken: 'Someone already has that name. Add your last initial.',
  closed: 'This one has closed, so new captions can’t go in.',
  not_joined: 'Please add your name again.',
  short_code: 'Use at least 4 characters.',
  gone: 'That caption is no longer there.',
}
export class AppError extends Error {
  code: string
  constructor(code: string) {
    super(MESSAGES[code] ?? 'That didn’t go through. Check your signal and try again.')
    this.code = code
  }
}

async function rpc<T>(fn: string, args: object): Promise<T> {
  if (!live) return practice(fn, args as Args) as T
  let res: Response
  try {
    res = await fetch(`${url}/rest/v1/rpc/caption_${fn}`, {
      method: 'POST',
      headers: {
        apikey: key!,
        'Content-Type': 'application/json',
        // Older anon keys are JWTs and go here too; newer publishable keys don't.
        ...(key!.startsWith('eyJ') ? { Authorization: `Bearer ${key}` } : {}),
      },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(12000),
    })
  } catch {
    throw new AppError('offline')
  }
  const text = await res.text()
  let body: unknown = null
  try { body = text ? JSON.parse(text) : null } catch { /* not JSON */ }
  if (!res.ok) throw new AppError((body as { message?: string } | null)?.message ?? 'offline')
  return body as T
}

export const api = {
  me: () => rpc<Me>('me', { p_device: device }),
  join: (name: string) => rpc<void>('join', { p_device: device, p_name: name }),
  submit: (n: number, text: string) => rpc<void>('submit', { p_device: device, p_n: n, p_text: text }),
  host: (code: string) => rpc<Host>('host', { p_code: code }),
  pick: (code: string, id: string, on: boolean) => rpc<string | null>('pick', { p_code: code, p_id: id, p_on: on }),
  hide: (code: string, id: string, on: boolean) => rpc<void>('hide', { p_code: code, p_id: id, p_on: on }),
  open: (code: string, n: number, on: boolean) => rpc<void>('open', { p_code: code, p_n: n, p_on: on }),
  total: (code: string, total: number) => rpc<void>('total', { p_code: code, p_total: total }),
  newCode: (code: string, next: string) => rpc<void>('new_code', { p_code: code, p_new: next }),
  clear: (code: string) => rpc<void>('clear', { p_code: code }),
}

/* ---------- practice mode: the same rules, on this device ---------- */

type Args = Partial<{ p_device: string; p_name: string; p_n: number; p_text: string; p_code: string; p_id: string; p_on: boolean; p_total: number; p_new: string }>
type Guest = { id: string; name: string }
type Entry = { id: string; guest: string; n: number; text: string; hidden: boolean; picked: boolean }
type Db = { code: string; total: number; closed: number[]; guests: Guest[]; entries: Entry[] }

const SAMPLES: [number, string][] = [
  [1, 'When the bill arrives and everyone suddenly needs the bathroom'],
  [1, 'Day 1 of telling people we’re “very low maintenance”'],
  [1, 'Nobody move. The photographer charges by the hour.'],
  [1, 'This was the 47th take'],
  [1, 'Two people, one brain cell, zero furniture'],
  [2, 'He said five minutes. It has been a season.'],
  [2, 'Live footage of us leaving the party “right now”'],
  [2, 'Costco run, but make it romantic'],
  [3, 'The face you make when the spreadsheet agrees with you'],
]
const fresh = (): Db => ({
  code: PRACTICE_CODE, total: 5, closed: [],
  guests: sample ? [1, 2, 3, 4, 5].map((i) => ({ id: `s${i}`, name: `Sample guest ${i}` })) : [],
  entries: sample ? SAMPLES.map(([n, text], i) => ({ id: `e${i}`, guest: `s${(i % 5) + 1}`, n, text, hidden: false, picked: false })) : [],
})

function practice(fn: string, a: Args): unknown {
  const raw = saved.get('caption-practice')
  const db: Db = raw ? JSON.parse(raw) : fresh()
  const save = () => saved.set('caption-practice', JSON.stringify(db))
  const pictures = Array.from({ length: db.total }, (_, i) => ({ n: i + 1, open: !db.closed.includes(i + 1) }))
  const name = (id: string) => db.guests.find((g) => g.id === id)?.name ?? ''

  if (a.p_code !== undefined && a.p_code.trim().toUpperCase() !== db.code.toUpperCase()) throw new AppError('bad_code')
  const entry = db.entries.find((e) => e.id === a.p_id)

  switch (fn) {
    case 'me':
      return { name: name(a.p_device!) || null, pictures, mine: db.entries.filter((e) => e.guest === a.p_device) }
    case 'join': {
      const v = a.p_name!.trim().replace(/\s+/g, ' ').slice(0, 30)
      if (db.guests.some((g) => g.id !== a.p_device && g.name.toLowerCase() === v.toLowerCase())) throw new AppError('name_taken')
      db.guests = [...db.guests.filter((g) => g.id !== a.p_device), { id: a.p_device!, name: v }]
      return save()
    }
    case 'submit': {
      if (!name(a.p_device!)) throw new AppError('not_joined')
      const mine = db.entries.find((e) => e.guest === a.p_device && e.n === a.p_n)
      if (db.closed.includes(a.p_n!) || a.p_n! > db.total || mine?.picked) throw new AppError('closed')
      const text = a.p_text!.trim().slice(0, 140)
      if (mine) mine.text = text
      else db.entries.push({ id: uuid(), guest: a.p_device!, n: a.p_n!, text, hidden: false, picked: false })
      return save()
    }
    case 'host': {
      const scores = db.guests
        .map((g) => ({ name: g.name, points: db.entries.filter((e) => e.picked && e.guest === g.id).length }))
        .filter((s) => s.points)
        .sort((x, y) => y.points - x.points || x.name.localeCompare(y.name))
      const captions = db.entries.map(({ guest, ...e }) => ({ ...e, by: e.picked ? name(guest) : null }))
      return { pictures, captions, scores, guests: db.guests.length, senders: new Set(db.entries.map((e) => e.guest)).size }
    }
    case 'pick':
      if (!entry) throw new AppError('gone')
      entry.picked = a.p_on!
      save()
      return a.p_on ? name(entry.guest) : null
    case 'hide': if (entry) entry.hidden = a.p_on!; return save()
    case 'open': db.closed = db.closed.filter((n) => n !== a.p_n); if (!a.p_on) db.closed.push(a.p_n!); return save()
    case 'total': db.total = Math.max(1, Math.min(60, a.p_total!)); return save()
    case 'new_code': if (a.p_new!.trim().length < 4) throw new AppError('short_code'); db.code = a.p_new!.trim(); return save()
    case 'clear': db.guests = []; db.entries = []; db.closed = []; return save()
  }
}
