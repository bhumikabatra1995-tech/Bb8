import { useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { api, AppError, saved, type Me } from './backend'
import { Burst, Sparkles, Sticker } from './Decor'
import Results from './Results'
import { Mode } from './Mode'
import { usePoll } from './util'

const MAX = 140

export default function Guest() {
  const { data: me, error, refresh } = usePoll(api.me, 5000)
  if (!me) {
    return (
      <main className="page mid">
        {error ? <><p className="lead">{error.message}</p><button className="btn" onClick={refresh}>Try again</button></> : <p className="lead" role="status">Opening…</p>}
      </main>
    )
  }
  if (me.results) {
    return (
      <main className="page wide">
        <div className="once"><Burst /></div>
        <header className="top"><Sticker /><h1>The results are in</h1><Mode on="guest" /></header>
        <Results data={me.results} />
      </main>
    )
  }
  return <Sheet me={me} refresh={refresh} />
}

const DRAFTS = 'caption-drafts'
const readDrafts = (): Record<number, string> => { try { return JSON.parse(saved.get(DRAFTS) ?? '{}') } catch { return {} } }

/** The whole guest side: a name, a box for every number, and one button that sends what's new. */
function Sheet({ me, refresh }: { me: Me; refresh: () => Promise<void> }) {
  const [drafts, setDrafts] = useState(readDrafts)
  const [problems, setProblems] = useState<Record<number, string>>({})
  const [busy, setBusy] = useState(false)
  const [justSent, setJustSent] = useState(false)
  const [name, setName] = useState(() => me.name ?? saved.get('caption-name') ?? '')
  const [renaming, setRenaming] = useState(false)
  const [nameProblem, setNameProblem] = useState('')
  const nameBox = useRef<HTMLInputElement>(null)
  const askName = !me.name || renaming

  // The name saves by itself when the guest moves on to the captions.
  const saveName = async () => {
    const v = name.trim().replace(/\s+/g, ' ')
    if (!v) { setNameProblem('Add your name first.'); return false }
    if (v !== me.name) {
      try { await api.join(v) } catch (x) { setNameProblem((x as AppError).message); return false }
      await refresh()
    }
    setNameProblem('')
    setRenaming(false)
    return true
  }

  const update = (f: (d: Record<number, string>) => Record<number, string>) =>
    setDrafts((d) => { const next = f(d); saved.set(DRAFTS, JSON.stringify(next)); return next })
  const drop = (n: number, only?: string) =>
    update((d) => { if (only !== undefined && d[n] !== only) return d; const { [n]: _, ...rest } = d; return rest })

  const rows = me.pictures.map((p) => {
    const mine = me.mine.find((c) => c.n === p.n)
    const text = drafts[p.n] ?? mine?.text ?? ''
    const open = p.open && !mine?.picked
    const unsent = text.trim() !== '' && text.trim() !== mine?.text
    return { n: p.n, mine, text, open, unsent }
  })
  const waiting = rows.filter((r) => r.open && r.unsent)

  const send = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    if (askName && !(await saveName())) { setBusy(false); nameBox.current?.focus(); return }
    const failed: Record<number, string> = {}
    for (const r of waiting) {
      try { await api.submit(r.n, r.text) } catch (x) { failed[r.n] = (x as AppError).message }
    }
    await refresh()
    for (const r of waiting) if (!failed[r.n]) drop(r.n, r.text)
    setProblems(failed)
    setJustSent(Object.keys(failed).length === 0)
    setBusy(false)
  }

  const count = waiting.length
  return (
    <main className="page sheet">
      <header className="top">
        <Sticker />
        <div><p className="names">Aarohee &amp; Gautam</p><h1>Caption This</h1></div>
        <Mode on="guest" />
      </header>
      <form onSubmit={send} noValidate>
        {askName ? (
          <div className="namebox">
            <label htmlFor="name">Your name</label>
            <input ref={nameBox} id="name" className="field" value={name} maxLength={30} autoComplete="given-name" autoCapitalize="words" autoFocus={renaming}
              aria-describedby="name-note" onChange={(e) => { setName(e.target.value); saved.set('caption-name', e.target.value); setNameProblem('') }}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }}
              onBlur={() => { if (name.trim()) void saveName() }} />
            {nameProblem && <p id="name-note" className="note bad" role="alert">{nameProblem}</p>}
          </div>
        ) : (
          <p className="hello">Playing as <button type="button" className="link" onClick={() => { setName(me.name ?? ''); setRenaming(true) }} aria-label={`${me.name}, change name`}>{me.name}</button></p>
        )}
        <p className="hint">Match the number on the big screen.</p>
        <ol className="rows">
          {rows.map(({ n, mine, text, open, unsent }) => {
            const won = !!mine?.picked
            const sent = !!mine && !unsent
            const status = won ? 'They picked yours!' : !open ? (unsent ? 'Closed before this was sent' : 'Closed') : ''
            const quiet = won || !open ? '' : sent ? 'Sent' : unsent ? 'Not sent yet' : ''
            return (
              <li key={n} className={won ? 'won' : open ? '' : 'closed'}>
                <span className={`orb ${won || sent ? 'done' : open ? 'ready' : 'todo'}`} aria-hidden="true">{n}{sent && <Tick />}</span>
                <div>
                  <div className={won ? 'sparkly' : ''}>
                    {won && <Sparkles />}
                  <Box id={`cap${n}`} label={`Caption for number ${n}`} value={text} readOnly={!open}
                    onChange={(v) => { setJustSent(false); setProblems(({ [n]: _, ...rest }) => rest); update((d) => ({ ...d, [n]: v })) }}
                    onBlur={() => { if (!text.trim()) drop(n) }} />
                  </div>
                  <p className={problems[n] ? 'note bad' : 'note'} id={`cap${n}-note`}>
                    {problems[n] ?? status}<span className="sr">{quiet}</span>
                    {text.length > MAX - 30 && open && <span className="count">{MAX - text.length} left</span>}
                  </p>
                </div>
              </li>
            )
          })}
        </ol>
        <div className="dock">
          <button className="btn main" disabled={busy || count === 0}>
            {busy ? 'Sending…' : count > 0 ? `Send ${count} caption${count === 1 ? '' : 's'}` : justSent ? 'Sent!' : me.mine.length ? 'All sent. You can still edit.' : 'Write a caption to send'}
          </button>
          <span className="sr" role="status">{justSent ? 'Your captions were sent' : Object.keys(problems).length ? 'Some captions were not sent' : ''}</span>
        </div>
      </form>
    </main>
  )
}

const Tick = () => <svg className="tick" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 10.5l3.5 3.5L15 6.5" /></svg>

/** A text box that grows with its caption. */
function Box({ id, label, value, readOnly, onChange, onBlur }: { id: string; label: string; value: string; readOnly: boolean; onChange: (v: string) => void; onBlur: () => void }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const el = ref.current!
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight + 2}px`
  }, [value])
  return (
    <textarea ref={ref} id={id} className="field" rows={1} maxLength={MAX} value={value} readOnly={readOnly}
      aria-label={label} aria-describedby={`${id}-note`} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} />
  )
}
