import { useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { api, AppError, saved, type Me } from './backend'
import { Burst, Sticker } from './Decor'
import Results from './Results'
import { go, usePoll } from './util'

const MAX = 140

export default function Guest({ route }: { route: string[] }) {
  const { data: me, error, refresh } = usePoll(api.me, 5000)

  if (!me) {
    return (
      <main className="page mid">
        {error ? <><p className="lead">{error.message}</p><button className="btn" onClick={refresh}>Try again</button></> : <p className="lead" role="status">Opening…</p>}
      </main>
    )
  }
  if (!me.name || route[0] === 'name') return <Join me={me} refresh={refresh} />
  if (me.results) {
    return (
      <main className="page wide">
        <div className="once"><Burst /></div>
        <header className="results-head"><Sticker /><h1>The results are in</h1></header>
        <Results data={me.results} />
        <p className="results-foot"><button className="link to-host" onClick={() => go('host')}>Host</button></p>
      </main>
    )
  }
  return <Sheet me={me} refresh={refresh} />
}

function Join({ me, refresh }: { me: Me; refresh: () => Promise<void> }) {
  const [name, setName] = useState(me.name ?? '')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setProblem('Add your name first.')
    setBusy(true)
    setProblem('')
    try {
      await api.join(name)
      await refresh()
      go('')
    } catch (x) {
      setProblem((x as AppError).message)
    }
    setBusy(false)
  }

  return (
    <main className="page mid join">
      <Sticker />
      <p className="names">Aarohee <i>&amp;</i> Gautam</p>
      <h1>Caption This</h1>
      <p className="lead">Look at the big screen, write something funny, and let the happy couple pick a favorite.</p>
      <form onSubmit={submit} noValidate>
        <label htmlFor="name">Your name</label>
        <input id="name" className="field" value={name} maxLength={30} autoComplete="given-name" autoCapitalize="words" enterKeyHint="go"
          aria-describedby="name-note" onChange={(e) => setName(e.target.value)} />
        <p id="name-note" className={problem ? 'note bad' : 'note'} role="status">{problem || 'Your captions stay anonymous until the results.'}</p>
        <button className="btn main" disabled={busy}>{me.name ? 'Save name' : 'Start captioning'}</button>
      </form>
      <button className="link to-host" onClick={() => go('host')}>I’m a host</button>
    </main>
  )
}

const DRAFTS = 'caption-drafts'
const readDrafts = (): Record<number, string> => { try { return JSON.parse(saved.get(DRAFTS) ?? '{}') } catch { return {} } }

/** Every number on one page. One button sends whatever is new or changed. */
function Sheet({ me, refresh }: { me: Me; refresh: () => Promise<void> }) {
  const [drafts, setDrafts] = useState(readDrafts)
  const [problems, setProblems] = useState<Record<number, string>>({})
  const [busy, setBusy] = useState(false)
  const [justSent, setJustSent] = useState(false)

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
      <header className="bar">
        <button className="link" onClick={() => go('name')} aria-label={`Change name, currently ${me.name}`}>{me.name}</button>
        <button className="link to-host" onClick={() => go('host')}>Host</button>
      </header>
      <div className="sheet-head">
        <div>
          <h1 className="tight">Your captions</h1>
          <p className="sub">Match the number on the big screen. Send one at a time or all together.</p>
        </div>
        <Sticker small />
      </div>
      <form onSubmit={send} noValidate>
        <ol className="rows">
          {rows.map(({ n, mine, text, open, unsent }) => {
            const status = mine?.picked ? 'They picked yours!'
              : !open ? (unsent ? 'Closed before this was sent' : mine ? 'Sent, now closed' : 'Closed')
              : unsent ? (mine ? 'Edited, not sent yet' : 'Not sent yet') : mine ? 'Sent' : ''
            const look = mine?.picked ? 'won' : mine && !unsent ? 'done' : open ? 'todo' : 'closed'
            return (
              <li key={n} className={look}>
                <span className="orb" aria-hidden="true">{n}</span>
                <div>
                  <Box id={`cap${n}`} label={`Caption for number ${n}`} value={text} readOnly={!open}
                    onChange={(v) => { setJustSent(false); setProblems(({ [n]: _, ...rest }) => rest); update((d) => ({ ...d, [n]: v })) }}
                    onBlur={() => { if (!text.trim()) drop(n) }} />
                  <p className={problems[n] ? 'note bad' : 'note'} id={`cap${n}-note`}>
                    <span>{problems[n] ?? status}</span>
                    {text.length > MAX - 30 && open && <span className="count">{MAX - text.length} left</span>}
                  </p>
                </div>
              </li>
            )
          })}
        </ol>
        <div className="sendbar">
          <button className="btn main" disabled={busy || count === 0}>
            {busy ? 'Sending…' : count > 0 ? `Send ${count} caption${count === 1 ? '' : 's'}` : justSent ? 'Sent!' : me.mine.length ? 'Everything is sent' : 'Write a caption to send'}
          </button>
          <span className="sr" role="status">{justSent ? 'Your captions were sent' : Object.keys(problems).length ? 'Some captions were not sent' : ''}</span>
        </div>
      </form>
    </main>
  )
}

/** A text box that grows with its caption. */
function Box({ id, label, value, readOnly, onChange, onBlur }: { id: string; label: string; value: string; readOnly: boolean; onChange: (v: string) => void; onBlur: () => void }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const el = ref.current!
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight + 2}px`
  }, [value])
  return (
    <textarea ref={ref} id={id} className="field" rows={2} maxLength={MAX} value={value} readOnly={readOnly}
      aria-label={label} aria-describedby={`${id}-note`} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} />
  )
}
