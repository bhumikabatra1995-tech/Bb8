import qrcode from 'qrcode-generator'
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react'
import { api, AppError, hostCode, live, PRACTICE_CODE, sample, type Caption, type Host as HostData } from './backend'
import { Burst, Sparkles, Sticker, Strand } from './Decor'
import { Mode } from './Mode'
import Results from './Results'
import { go, usePoll } from './util'

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`

export default function Host({ route }: { route: string[] }) {
  const code = useSyncExternalStore(hostCode.listen, hostCode.get)
  const accept = hostCode.set
  const leave = useCallback(() => hostCode.set(null), [])
  return code ? <Desk code={code} route={route} accept={accept} leave={leave} /> : <Door accept={accept} />
}

function Door({ accept }: { accept: (c: string) => void }) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!code.trim()) return setProblem('Enter the host code first.')
    setBusy(true)
    try {
      await api.host(code)
      accept(code.trim())
    } catch (x) {
      setProblem((x as AppError).message)
      setBusy(false)
    }
  }
  return (
    <main className="page mid join">
      <h1>Host side</h1>
      <form onSubmit={submit} noValidate>
        <label htmlFor="code">Host code</label>
        <input id="code" className="field code" value={code} autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false} enterKeyHint="go"
          aria-describedby="code-note" onChange={(e) => setCode(e.target.value)} />
        <p id="code-note" className={problem ? 'note bad' : 'note'} role="status">{problem || (live ? '' : `For this practice version, the code is ${PRACTICE_CODE}.`)}</p>
        <button className="btn main" disabled={busy}>Open host side</button>
      </form>
      <button className="link" onClick={() => go('')}>I’m a guest</button>
    </main>
  )
}

type Act = (job: Promise<unknown>) => Promise<void>

function Desk({ code, route, accept, leave }: { code: string; route: string[]; accept: (c: string) => void; leave: () => void }) {
  const load = useCallback(() => api.host(code), [code])
  const { data, error, refresh } = usePoll(load, 3000)
  const [problem, setProblem] = useState('')
  const [settings, setSettings] = useState(false)
  const [shown, setShown] = useState<Caption | null>(null)
  const [tapped, setTapped] = useState<Record<number, string | null>>({}) // votes on their way to the server
  useEffect(() => { if (error?.code === 'bad_code') leave() }, [error, leave])

  const run: Act = async (job) => {
    try { await job; setProblem('') } catch (x) { setProblem((x as AppError).message) }
    await refresh()
  }
  if (!data) return <main className="page mid"><p className="lead" role="status">{error ? error.message : 'Opening…'}</p></main>
  if (route[0] === 'results' && data.shared) return <Shown data={data} />

  const captions = data.captions.map((c) => {
    const mine = tapped[c.n]
    if (mine === undefined) return c
    const voted = mine === c.id
    return { ...c, voted, votes: c.votes + Number(voted) - Number(c.voted) }
  })
  const vote = async (c: Caption) => {
    if (data.shared || captions.some((x) => x.n === c.n && x.picked)) return
    setTapped((t) => ({ ...t, [c.n]: c.voted ? null : c.id }))
    await run(api.vote(code, c.id, !c.voted))
    setTapped(({ [c.n]: _, ...rest }) => rest)
  }
  const rounds = data.pictures.map(({ n }) => {
    const all = captions.filter((c) => c.n === n)
    const list = all.filter((c) => !c.hidden)
    return { n, list, hidden: all.filter((c) => c.hidden), sent: all.length, voted: list.some((c) => c.picked || c.votes > 0), over: data.shared || all.some((c) => c.picked) }
  })

  return (
    <main className="page wide desk">
      <header className="top">
        <Mode on="host" />
        <p>{data.guests} joined, {data.senders} sent</p>
        <button className="btn small" onClick={() => setSettings(true)}>Settings</button>
      </header>
      <Strand onPick={jump} bulbs={rounds.map((r) => ({
        n: r.n, state: r.voted ? 'done' : r.list.length ? 'ready' : 'todo', label: `Number ${r.n}, ${r.voted ? 'voted on' : r.list.length ? 'needs a vote' : 'no captions yet'}`,
      }))} />
      {(problem || error) && <p className="offline" role="alert">{problem || error?.message}</p>}
      <p className="hint">{data.shared ? 'Voting is closed. Everyone can see the results. Take them back to vote again.' : 'Tap your favorite, then reveal who wrote it.'}</p>
      <div className="rounds">
        {rounds.map((r) => (
          <section key={r.n} id={`round${r.n}`} className="set">
            <h2><span className={`orb ${r.voted ? 'done' : r.list.length ? 'ready' : 'todo'}`}><span className="sr">Number </span>{r.n}</span>
              <small>{r.sent ? `${r.sent} of ${data.guests} sent` : 'No captions yet'}</small></h2>
            {r.list.length > 0 && <ul>{r.list.map((c) => <Row key={c.id} c={c} over={r.over} shared={data.shared} vote={() => vote(c)} reveal={() => setShown(c)} hide={() => run(api.hide(code, c.id, true))} />)}</ul>}
            {r.hidden.length > 0 && (
              <details><summary>{r.hidden.length} hidden</summary>
                <ul>{r.hidden.map((c) => <li key={c.id} className="cap"><p>{c.text}</p><button className="btn small" onClick={() => run(api.hide(code, c.id, false))}>Show again</button></li>)}</ul>
              </details>
            )}
          </section>
        ))}
      </div>
      <Dock rounds={rounds} shared={data.shared} share={(on) => run(api.share(code, on))} />
      {shown && <Reveal caption={shown} code={code} close={() => { setShown(null); void refresh() }} />}
      {settings && <Settings data={data} code={code} run={run} accept={accept} leave={leave} close={() => setSettings(false)} />}
    </main>
  )
}

const jump = (n: number) => document.getElementById(`round${n}`)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })

/** The whole caption is the vote button. Voting offers the reveal; revealing ends voting on that number. */
function Row({ c, over, shared, vote, reveal, hide }: { c: Caption; over: boolean; shared: boolean; vote: () => void; reveal: () => void; hide: () => void }) {
  const [more, setMore] = useState(false)
  return (
    <li className={`cap ${c.voted || c.won ? 'sparkly' : ''} ${c.voted ? 'mine' : ''}`}>
      {(c.voted || c.won) && <Sparkles />}
      <button className="pick" aria-pressed={c.voted} disabled={over} onClick={vote}>
        <svg className="heart" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5C5 15.6 2.5 12.3 2.5 8.7A5 5 0 0 1 12 6.7a5 5 0 0 1 9.5 2c0 3.6-2.5 6.9-9.5 11.8z" /></svg>
        <span>{c.text}{c.picked && c.by && <b>{c.by}, winner</b>}</span>
        {c.votes > 0 && <em aria-label={plural(c.votes, 'vote')}>{c.votes}</em>}
      </button>
      <button className="dots3" aria-expanded={more} aria-label={`More for “${c.text}”`} onClick={() => setMore(!more)}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg></button>
      {!over && c.voted && <div className="more"><button className="btn small" onClick={reveal}>Reveal name</button></div>}
      {more && (
        <div className="more">
          {c.picked && !shared && <button className="btn small" onClick={() => { setMore(false); reveal() }}>See the reveal again</button>}
          <button className="btn small" onClick={() => { setMore(false); hide() }}>Hide</button>
        </div>
      )}
    </li>
  )
}

/** Always one clear next step: vote on what's left, then share, then the big screen. */
function Dock({ rounds, shared, share }: { rounds: { n: number; list: Caption[]; voted: boolean }[]; shared: boolean; share: (on: boolean) => Promise<void> }) {
  const [sure, setSure] = useState(false)
  const playing = rounds.filter((r) => r.list.length)
  const next = playing.find((r) => !r.voted)
  const done = playing.filter((r) => r.voted).length
  return (
    <div className="dock split">
      {shared ? <>
        <p>Results are on everyone’s phones</p>
        <button className="btn" onClick={() => share(false)}>Take back</button>
        <button className="btn main" onClick={() => go('host-results')}>Big screen</button>
      </> : !playing.length ? <p>Captions will appear here as guests send them.</p>
        : next ? <>
          <p>Voted on {done} of {playing.length}</p>
          <button className="btn main" onClick={() => jump(next.n)}>Vote on number {next.n}</button>
        </> : sure ? <>
          <p>Show everyone the winners and who wrote what?</p>
          <button className="btn" onClick={() => setSure(false)}>Not yet</button>
          <button className="btn main" onClick={() => { setSure(false); void share(true) }}>Yes, share</button>
        </> : <>
          <p>All {playing.length} voted on</p>
          <button className="btn main" onClick={() => setSure(true)}>Share results</button>
        </>}
    </div>
  )
}

function Shown({ data }: { data: HostData }) {
  const captions = data.captions.filter((c) => !c.hidden).map((c) => ({ ...c, by: c.by ?? '' }))
    .sort((a, b) => Number(b.won) - Number(a.won) || b.votes - a.votes)
  return (
    <main className="page wide">
      <div className="once"><Burst /></div>
      <header className="top"><Sticker /><h1>The results are in</h1><button className="link" onClick={() => go('host')}>Close</button></header>
      <Results data={{ captions, scores: data.scores }} />
    </main>
  )
}

/** One tap starts it; the point counts only once the name appears. */
function Reveal({ caption, code, close }: { caption: Caption; code: string; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [name, setName] = useState(caption.by)
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { ref.current?.showModal() }, [])
  useEffect(() => {
    if (caption.picked) return
    const t = setTimeout(() => api.pick(code, caption.id, true).then(setName, (x: AppError) => setProblem(x.message)), 2400)
    return () => clearTimeout(t)
  }, [caption, code])
  const undo = async () => {
    setBusy(true)
    try { await api.pick(code, caption.id, false); close() } catch (x) { setProblem((x as AppError).message); setBusy(false) }
  }
  return (
    <dialog ref={ref} className="reveal" onClose={close} aria-label="Who wrote it">
      {name && !caption.picked && <Burst />}
      <div className="in">
        <blockquote>{caption.text}</blockquote>
        <div className="who" aria-live="polite">
          {name ? <><p>Written by</p><strong>{name}</strong><p>1 point</p></>
            : problem ? <p>{problem}</p>
            : <><p>And this was written by</p><div className="dots" aria-hidden="true"><i /><i /><i /></div></>}
        </div>
        <div className="acts">
          {name ? <><button className="btn main" onClick={close}>Done</button><button className="btn" disabled={busy} onClick={undo}>Take the point back</button></>
            : <button className="btn" onClick={close}>{problem ? 'Close' : 'Wait, not this one'}</button>}
        </div>
      </div>
    </dialog>
  )
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return <section className="block"><h3>{title}</h3><div>{children}</div></section>
}

function Settings({ data, code, run, accept, leave, close }: { data: HostData; code: string; run: Act; accept: (c: string) => void; leave: () => void; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const link = location.origin + location.pathname
  const [next, setNext] = useState('')
  const [note, setNote] = useState('')
  const [sure, setSure] = useState(false)
  useEffect(() => { ref.current?.showModal() }, [])
  const total = data.pictures.length
  const open = data.pictures.some((p) => p.open)
  const change = async (e: FormEvent) => {
    e.preventDefault()
    try { await api.newCode(code, next); accept(next.trim()); setNext(''); setNote('Host code changed.') } catch (x) { setNote((x as AppError).message) }
  }
  const openAll = async (on: boolean) => { for (const p of data.pictures) if (p.open !== on) await api.open(code, p.n, on) }
  return (
    <dialog ref={ref} className="settings" onClose={close} aria-labelledby="settings-title" onClick={(e) => { if (e.target === e.currentTarget) close() }}>
      <div className="in">
        <header><h2 id="settings-title">Settings</h2><button className="link" onClick={close}>Close</button></header>
        <Block title="Photos and videos">
          <div className="stepper">
            <button className="btn sq" aria-label="One fewer" disabled={total <= 1} onClick={() => run(api.total(code, total - 1))}>−</button>
            <output>{total}</output>
            <button className="btn sq" aria-label="One more" disabled={total >= 60} onClick={() => run(api.total(code, total + 1))}>+</button>
          </div>
        </Block>
        {!data.shared && (
          <Block title="New captions"><button className="btn small" onClick={() => run(openAll(!open))}>{open ? 'Stop new captions' : 'Allow new captions'}</button></Block>
        )}
        {data.scores.length > 0 && (
          <Block title="Scores"><ol className="scores">{data.scores.map((s) => <li key={s.name}>{s.name}<b>{plural(s.points, 'point')}</b></li>)}</ol></Block>
        )}
        <Block title="Invite guests">
          {sample ? <p>The QR code goes here once the app is online.</p> : <><Qr text={link} /><p>{link.replace(/^https?:\/\//, '').replace(/\/$/, '')}</p></>}
        </Block>
        <Block title="Change host code">
          <form className="inline" onSubmit={change}>
            <input className="field" aria-label="New host code" value={next} autoComplete="off" autoCorrect="off" spellCheck={false} onChange={(e) => setNext(e.target.value)} />
            <button className="btn small">Change</button>
          </form>
          {note && <p role="status">{note}</p>}
        </Block>
        <Block title="Start over">
          {sure ? (
            <><p>This deletes every guest, caption and vote.</p><div className="inline"><button className="btn small danger" onClick={() => { setSure(false); void run(api.clear(code)) }}>Yes, clear everything</button><button className="btn small" onClick={() => setSure(false)}>Keep it</button></div></>
          ) : <button className="btn small" onClick={() => setSure(true)}>Clear everything</button>}
        </Block>
        <button className="link" onClick={leave}>Leave host side on this phone</button>
        {!live && !sample && <p className="offline">Practice mode: nothing is shared between phones until the database is connected.</p>}
      </div>
    </dialog>
  )
}

function Qr({ text }: { text: string }) {
  const { d, size } = useMemo(() => {
    const q = qrcode(0, 'M')
    q.addData(text)
    q.make()
    const size = q.getModuleCount()
    let d = ''
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`
    return { d, size }
  }, [text])
  return <svg className="qr" viewBox={`-3 -3 ${size + 6} ${size + 6}`} role="img" aria-label="QR code that opens this app" shapeRendering="crispEdges"><path d={d} /></svg>
}
