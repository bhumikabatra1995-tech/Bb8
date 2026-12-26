import qrcode from 'qrcode-generator'
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { api, AppError, live, PRACTICE_CODE, sample, saved, type Caption, type Host as HostData } from './backend'
import { Burst, Strand } from './Decor'
import Results from './Results'
import { go, usePoll } from './util'

const KEY = 'caption-host-code'
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`

export default function Host({ route }: { route: string[] }) {
  const [code, setCode] = useState(() => saved.get(KEY))
  const accept = (c: string) => { saved.set(KEY, c); setCode(c) }
  const leave = useCallback(() => { saved.drop(KEY); setCode(null) }, [])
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
      <h1>Hosts only</h1>
      <p className="lead">See every caption, vote for your favorites, and share the results.</p>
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

function Desk({ code, route, accept, leave }: { code: string; route: string[]; accept: (c: string) => void; leave: () => void }) {
  const load = useCallback(() => api.host(code), [code])
  const { data, error, refresh } = usePoll(load, 3000)
  const [problem, setProblem] = useState('')
  useEffect(() => { if (error?.code === 'bad_code') leave() }, [error, leave])

  const run = async (job: Promise<unknown>) => {
    try { await job; setProblem('') } catch (x) { setProblem((x as AppError).message) }
    await refresh()
  }
  if (!data) return <main className="page mid"><p className="lead" role="status">{error ? error.message : 'Opening…'}</p></main>

  const n = Number(route[0])
  const picture = data.pictures.find((p) => p.n === n)
  const results = route[0] === 'results' && data.shared
  const tab = route[0] === 'scores' ? 'scores' : route[0] === 'setup' ? 'setup' : ''
  return (
    <main className="page wide">
      {(problem || error) && <p className="offline" role="alert">{problem || error?.message}</p>}
      {picture ? <Captions key={n} n={n} data={data} code={code} run={run} refresh={refresh} />
        : results ? <Shown data={data} />
        : tab === 'scores' ? <Scores data={data} />
        : tab === 'setup' ? <Setup data={data} code={code} run={run} accept={accept} leave={leave} />
        : <Pictures data={data} code={code} run={run} />}
      {!picture && !results && (
        <nav className="tabs" aria-label="Host">
          {[['', 'Captions'], ['scores', 'Scores'], ['setup', 'Set up']].map(([to, label]) => (
            <button key={label} aria-current={tab === to ? 'page' : undefined} onClick={() => go(to ? `host-${to}` : 'host')}>{label}</button>
          ))}
        </nav>
      )}
    </main>
  )
}

function Shown({ data }: { data: HostData }) {
  const captions = data.captions.filter((c) => !c.hidden).map((c) => ({ ...c, by: c.by ?? '' }))
    .sort((a, b) => Number(b.won) - Number(a.won) || b.votes - a.votes)
  return (
    <>
      <div className="once"><Burst /></div>
      <header className="bar"><button className="link" onClick={() => go('host')}>‹ Back to host side</button></header>
      <header className="results-head"><h1>The results are in</h1></header>
      <Results data={{ captions, scores: data.scores }} />
    </>
  )
}

const votedOn = (data: HostData, n: number) => data.captions.some((c) => c.n === n && !c.hidden && (c.picked || c.votes > 0))

/** Appears under the numbers: progress, then the button that sends results to every phone. */
function Share({ data, code, run }: { data: HostData; code: string; run: Act }) {
  const [sure, setSure] = useState(false)
  const rounds = data.pictures.map((p) => p.n).filter((n) => data.captions.some((c) => c.n === n && !c.hidden))
  const left = rounds.filter((n) => !votedOn(data, n))
  if (data.shared) {
    return (
      <section className="share">
        <h2>The results are on everyone’s phones</h2>
        <div className="tools"><button className="btn main" onClick={() => go('host-results')}>Show them on this screen</button>
          <button className="btn" onClick={() => run(api.share(code, false))}>Take the results back</button></div>
      </section>
    )
  }
  if (!rounds.length) return null
  return (
    <section className="share">
      <h2>{left.length ? `Voted on ${rounds.length - left.length} of ${rounds.length}` : 'Every number has a vote'}</h2>
      <p>{sure ? 'Everyone will see the winners, all the captions and who wrote them. New captions will stop.'
        : left.length ? `Still to vote on: ${left.join(', ')}. Then you can share the results.` : 'You’re ready to send the results to everyone’s phone.'}</p>
      <div className="tools">
        {sure ? <><button className="btn main" onClick={() => { setSure(false); void run(api.share(code, true)) }}>Yes, share with everyone</button><button className="btn" onClick={() => setSure(false)}>Not yet</button></>
          : <button className="btn main" disabled={left.length > 0} onClick={() => setSure(true)}>Share the results</button>}
      </div>
    </section>
  )
}

function Pictures({ data, code, run }: { data: HostData; code: string; run: Act }) {
  return (
    <>
      <h1 className="tight">Pick a number to see its captions</h1>
      <p className="sub">{plural(data.guests, 'guest')} joined, {data.senders} sent at least one caption</p>
      <Strand
        onPick={(n) => go(`host-${n}`)}
        bulbs={data.pictures.map(({ n, open }) => {
          const all = data.captions.filter((c) => c.n === n)
          const won = votedOn(data, n)
          const note = `${all.length} of ${data.guests} sent${open ? '' : ', closed'}`
          return { n, state: won ? 'won' : all.length ? 'done' : open ? 'todo' : 'closed', note, label: `Number ${n}, ${note}${won ? ', voted on' : ''}` }
        })}
      />
      <Share data={data} code={code} run={run} />
    </>
  )
}

/** Numbers whose captions this screen has uncovered. */
const uncovered = new Set<number>()

type Act = (job: Promise<unknown>) => Promise<void>

function Captions({ n, data, code, run, refresh }: { n: number; data: HostData; code: string; run: Act; refresh: () => Promise<void> }) {
  const [shown, setShown] = useState<Caption | null>(null)
  const [tidy, setTidy] = useState(false)
  const open = data.pictures.find((p) => p.n === n)!.open
  const all = data.captions.filter((c) => c.n === n)
  const visible = tidy ? all : all.filter((c) => !c.hidden)
  const last = data.pictures.length
  const [covered, setCovered] = useState(() => !uncovered.has(n) && !all.some((c) => c.picked))
  return (
    <>
      <header className="bar">
        <button className="link" onClick={() => go('host')}>‹ All numbers</button>
        <span className="steps">
          <button className="btn sq" disabled={n === 1} onClick={() => go(`host-${n - 1}`)} aria-label="Previous number">‹</button>
          <button className="btn sq" disabled={n === last} onClick={() => go(`host-${n + 1}`)} aria-label="Next number">›</button>
        </span>
      </header>
      <div className="head">
        <div className="orb lit" aria-hidden="true">{n}</div>
        <div><h1 className="tight">Captions for number {n}</h1><p className="sub">{covered ? (open ? 'Still taking captions' : 'Closed to new captions') : tidy ? 'Hide anything you don’t want on the big screen' : data.shared ? 'The results are shared, so names are showing' : 'Vote for your favorite. Tap a caption to reveal who wrote it.'}</p></div>
      </div>
      {covered ? (
        <section className="cover">
          <p className="tally" role="status"><strong>{all.length}</strong> of {plural(data.guests, 'guest')} sent a caption</p>
          <div className="meter" aria-hidden="true"><i style={{ width: `${data.guests ? (all.length / data.guests) * 100 : 0}%` }} /></div>
          <button className="btn main" disabled={all.length === 0} onClick={() => { uncovered.add(n); setCovered(false) }}>{all.length ? 'Reveal the captions' : 'Waiting for captions'}</button>
        </section>
      ) : visible.length === 0 ? (
        <p className="empty">No captions yet. They’ll appear here as guests send them.</p>
      ) : (
        <ul className="caps">
          {visible.map((c) => (
            <li key={c.id} className={`${c.won ? 'won' : ''} ${c.hidden ? 'off' : ''}`}>
              {tidy ? (
                <div className="cap"><span>{c.text}</span>
                  <button className="btn small" onClick={() => run(api.hide(code, c.id, !c.hidden))}>{c.hidden ? 'Show' : 'Hide'}</button></div>
              ) : (
                <div className="cap">
                  {data.shared ? <span>{c.text}</span> : <button className="text" onClick={() => setShown(c)}>{c.text}</button>}
                  {c.by && <b>{c.by}{c.won ? ', 1 point' : ''}</b>}
                  <div className="vote">
                    <button className="btn small heart" aria-pressed={c.voted} onClick={() => run(api.vote(code, c.id, !c.voted))}>
                      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 20.5C5 15.6 2.5 12.3 2.5 8.7A5 5 0 0 1 12 6.7a5 5 0 0 1 9.5 2c0 3.600-2.5 6.900-9.5 11.800z" /></svg>
                      {c.voted ? 'Your vote' : 'Vote'}
                    </button>
                    {c.votes > 0 && <span>{plural(c.votes, 'vote')}</span>}
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="tools">
        {!data.shared && <button className="btn small" onClick={() => run(api.open(code, n, !open))}>{open ? 'Stop new captions' : 'Allow new captions'}</button>}
        {!covered && all.length > 0 && <button className="btn small" onClick={() => setTidy(!tidy)}>{tidy ? 'Done hiding' : 'Hide a caption'}</button>}
      </div>
      {shown && <Reveal caption={shown} code={code} close={() => { setShown(null); void refresh() }} />}
    </>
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

function Scores({ data }: { data: HostData }) {
  const top = data.scores[0]?.points ?? 0
  return (
    <>
      <h1 className="tight">Scores</h1>
      {data.scores.length === 0 ? <p className="empty">No points yet. Each caption that gets picked earns one.</p> : (
        <ol className="scores">
          {data.scores.map((s) => (
            <li key={s.name} className={s.points === top ? 'top' : ''}><span>{s.name}</span><b>{plural(s.points, 'point')}</b></li>
          ))}
        </ol>
      )}
    </>
  )
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return <section className="block"><h2>{title}</h2>{children}</section>
}

function Setup({ data, code, run, accept, leave }: { data: HostData; code: string; run: Act; accept: (c: string) => void; leave: () => void }) {
  const link = location.origin + location.pathname
  const [next, setNext] = useState('')
  const [note, setNote] = useState('')
  const [sure, setSure] = useState(false)
  const total = data.pictures.length
  const change = async (e: FormEvent) => {
    e.preventDefault()
    try { await api.newCode(code, next); accept(next.trim()); setNext(''); setNote('Host code changed.') } catch (x) { setNote((x as AppError).message) }
  }
  return (
    <>
      <h1 className="tight">Set up</h1>
      <div className="blocks">
        <Block title="Invite guests">
          {sample ? <p>The QR code for your slide will go here once the app is online.</p> : <><Qr text={link} /><p>Guests scan this, or open <b>{link.replace(/^https?:\/\//, '').replace(/\/$/, '')}</b></p></>}
        </Block>
        <Block title="How many photos and videos?">
          <div className="stepper">
            <button className="btn sq" aria-label="One fewer" disabled={total <= 1} onClick={() => run(api.total(code, total - 1))}>−</button>
            <output>{total}</output>
            <button className="btn sq" aria-label="One more" disabled={total >= 60} onClick={() => run(api.total(code, total + 1))}>+</button>
          </div>
        </Block>
        <Block title="Host code">
          <form onSubmit={change}>
            <label htmlFor="new">New code</label>
            <input id="new" className="field" value={next} autoComplete="off" autoCorrect="off" spellCheck={false} onChange={(e) => setNext(e.target.value)} />
            <p className="note" role="status">{note}</p>
            <button className="btn small">Change code</button>
          </form>
          <button className="link" onClick={leave}>Leave host side on this device</button>
        </Block>
        <Block title="Start over">
          <p>Clears every guest, caption and point. Use it after a practice run.</p>
          {sure ? (
            <div className="tools"><button className="btn small danger" onClick={() => { setSure(false); void run(api.clear(code)) }}>Yes, clear everything</button><button className="btn small" onClick={() => setSure(false)}>Keep it</button></div>
          ) : <button className="btn small" onClick={() => setSure(true)}>Clear everything</button>}
        </Block>
      </div>
      {!live && !sample && <p className="offline">Practice mode: nothing is shared between phones until the database is connected.</p>}
    </>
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
