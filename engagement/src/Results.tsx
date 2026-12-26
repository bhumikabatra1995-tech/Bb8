import type { Results as Data } from './backend'
import { Sparkles } from './Decor'

const list = (names: string[]) => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
const votes = (n: number) => (n ? `, ${n} vote${n === 1 ? '' : 's'}` : '')

/** Winners first under each number, then everything else people sent. */
export default function Results({ data }: { data: Data }) {
  const numbers = [...new Set(data.captions.map((c) => c.n))].sort((a, b) => a - b)
  const best = data.scores[0]?.points ?? 0
  const top = data.scores.filter((s) => s.points === best)
  return (
    <div className="results">
      {top.length > 0 && (
        <section className="champ sparkly">
          <Sparkles count={30} />
          <p>{top.length > 1 ? 'Tonight’s winners' : 'Tonight’s winner'}</p>
          <strong>{list(top.map((s) => s.name))}</strong>
          <p>{best} point{best === 1 ? '' : 's'}{top.length > 1 ? ' each' : ''}</p>
        </section>
      )}
      <div className="rounds">
      {numbers.map((n) => {
        const all = data.captions.filter((c) => c.n === n)
        const rest = all.filter((c) => !c.won)
        return (
          <section key={n} className="round">
            <h2><span className="orb done"><span className="sr">Number </span>{n}</span></h2>
            <div>
              {all.filter((c) => c.won).map((c) => (
                <figure key={c.id} className="best sparkly"><Sparkles count={26} /><blockquote>{c.text}</blockquote><figcaption><b>{c.by}</b>{c.own ? ' (you)' : ''}{votes(c.votes)}</figcaption></figure>
              ))}
              {rest.length > 0 && (
                <ul>{rest.map((c) => <li key={c.id}>{c.text}<small><b>{c.by}</b>{c.own ? ' (you)' : ''}{votes(c.votes)}</small></li>)}</ul>
              )}
            </div>
          </section>
        )
      })}
      </div>
    </div>
  )
}
