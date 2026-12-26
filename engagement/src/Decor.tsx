import { useState, type CSSProperties } from 'react'

/** New York on the left, Istanbul on the right: the skyline from the party deck. */
const SKYLINE = 'M0 200H42V186H62V170H78V150H94V200M94 164H112V200M112 200V118q20-6 40 0V200M118 118V200M126 116V200M138 116V200M146 118V200M152 200V172H164V162H184V172H194V200 M210 200V120H218V92H226V64H232V50H238V38L243 30V6V30L248 38V50H254V64H260V92H268V120H276V200M226 64H260M232 50H254M218 92H268M210 120H276M226 200V96M234 200V68M243 200V54M252 200V68M260 200V96 M276 200V176H290V146H316V200M290 154H316M296 154V200M303 154V200M310 154V200M326 200V172H332V158L338 146V130V146L344 158V172H350V200M326 172H350M362 200V144H392V200M362 152H392M370 152V200M377 152V200M384 152V200M392 180H414V188H432V182H450V194H474V200 M474 200C560 204 640 207 700 207S850 204 930 200 M930 200V194H946V186L952 178L958 186V194H982V188H1004V192H1020V182H1036V200 M1036 200V176H1052a16 16 0 0 1 20-14H1080a50 48 0 0 1 100 0H1188a16 16 0 0 1 20 14H1224V200M1080 162H1180M1130 114V98M1126 102a5 5 0 1 0 8 0M1072 162V176M1188 162V176M1052 176H1208M1062 200a26 22 0 0 1 52 0M1112 200a20 18 0 0 1 40 0M1146 200a26 22 0 0 1 52 0M1092 152v-6a3 3 0 0 1 6 0v6M1108 152v-7a3 3 0 0 1 6 0v7M1127 152v-7a3 3 0 0 1 6 0v7M1146 152v-7a3 3 0 0 1 6 0v7M1162 152v-6a3 3 0 0 1 6 0v6 M1009 200V124H1019V200M1007 124H1021V118H1007zM1010 118V92H1018V118M1008 92H1020V87H1008zM1010 87L1014 66L1018 87 M1045 200V106H1055V200M1043 106H1057V100H1043zM1046 100V74H1054V100M1044 74H1056V69H1044zM1046 69L1050 48L1054 69 M1207 200V106H1217V200M1205 106H1219V100H1205zM1208 100V74H1216V100M1206 74H1218V69H1206zM1208 69L1212 48L1216 69 M1245 200V124H1255V200M1243 124H1257V118H1243zM1246 118V92H1254V118M1244 92H1256V87H1244zM1246 87L1250 66L1254 87 M1260 200V184a14 12 0 0 1 28 0V190H1304V180H1322V188a12 10 0 0 1 24 0V194H1366V188H1384V200H1400'

const rand = (seed: number) => {
  const x = Math.sin(seed * 9301 + 49297) * 233280
  return x - Math.floor(x)
}

/** Stars keep to the edges and the lower sky, so none land on the words. */
const starAt = (i: number) => {
  const x = rand(i + 1)
  if (i % 2) return { left: `${x * 100}%`, top: `${70 + rand(i + 99) * 20}%` }
  return { left: `${x < 0.5 ? x * 9 : 95.5 + (x - 0.5) * 9}%`, top: `${rand(i + 99) * 72}%` }
}

export function Sky() {
  return (
    <div className="sky" aria-hidden="true">
      {Array.from({ length: 46 }, (_, i) => (
        <i
          key={i}
          className={i % 9 === 0 ? 'star big' : 'star'}
          style={{ ...starAt(i), animationDelay: `${-rand(i + 7) * 6}s`, animationDuration: `${3 + rand(i + 31) * 4}s` }}
        />
      ))}
      <Lights />
      <svg className="skyline" viewBox="0 0 476 214"><path d={SKYLINE} /></svg>
      <svg className="skyline right" viewBox="990 0 410 214"><path d={SKYLINE} /></svg>
    </div>
  )
}

/** Swags of fairy lights across the top. */
function Lights() {
  const swag = 220
  const count = 9
  return (
    <svg className="lights" width="1980" height="66" viewBox="0 0 1980 66">
      {Array.from({ length: count }, (_, s) => (
        <g key={s} transform={`translate(${s * swag} 0)`}>
          <path d={`M0 0Q${swag / 2} 88 ${swag} 0`} />
          {Array.from({ length: 9 }, (_, i) => {
            const t = (i + 0.5) / 9
            const y = 176 * t * (1 - t)
            return (
              <g key={i} className="bulb-s" style={{ animationDelay: `${-rand(s * 20 + i) * 5}s` }}>
                {i % 2 === 0 && <circle cx={t * swag} cy={y} r="7" className="halo" />}
                <circle cx={t * swag} cy={y} r={i % 2 === 0 ? 2.8 : 1.5} />
              </g>
            )
          })}
        </g>
      ))}
    </svg>
  )
}

export function Burst() {
  return (
    <div className="burst" aria-hidden="true">
      {Array.from({ length: 44 }, (_, i) => {
        const a = (i / 44) * Math.PI * 2 + rand(i) * 0.4
        const d = 26 + rand(i + 50) * 34
        return (
          <i
            key={i}
            style={{
              '--x': `${Math.cos(a) * d}vmax`,
              '--y': `${Math.sin(a) * d}vmax`,
              '--s': 0.5 + rand(i + 90) * 1.5,
              animationDelay: `${rand(i + 12) * 0.25}s`,
            } as CSSProperties}
          />
        )
      })}
    </div>
  )
}

// The couple's photo isn't kept in this public repo. VITE_STICKER_URL says where it lives;
// without it, or if it can't load, the app simply shows no sticker.
const art = import.meta.env.VITE_STICKER_URL as string | undefined

export function Sticker({ small = false }: { small?: boolean }) {
  const [broken, setBroken] = useState(false)
  if (!art || broken) return null
  return (
    <img className={small ? 'sticker small' : 'sticker'} src={art} width="640" height="601" onError={() => setBroken(true)}
      alt={small ? '' : 'Gautam and Aarohee, smiling with drinks in hand'} />
  )
}

/** Little stars twinkling around the edge of a box, never over its words. */
export function Sparkles({ count = 22 }: { count?: number }) {
  return (
    <span className="sparkles" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => {
        const along = `${((Math.floor(i / 2) + 0.15 + rand(i + 3) * 0.7) / Math.ceil(count / 2)) * 100}%`
        const big = rand(i + 60) > 0.62
        return (
          <i
            key={i}
            className={big ? 'big' : ''}
            style={{ left: along, top: i % 2 ? '100%' : '0%', marginTop: (rand(i + 20) - 0.5) * 7, animationDelay: `${-rand(i + 41) * 2.6}s`, animationDuration: `${1.5 + rand(i + 77) * 1.5}s` }}
          />
        )
      })}
    </span>
  )
}

export type Bulb = { n: number; state: 'todo' | 'ready' | 'done'; label: string }

/** The numbers as bulbs on one string. Lit means voted on. Tapping one jumps to it. */
export function Strand({ bulbs, onPick }: { bulbs: Bulb[]; onPick: (n: number) => void }) {
  return (
    <nav className="strand" aria-label="Jump to a number">
      {bulbs.map((b) => (
        <button key={b.n} onClick={() => onPick(b.n)} aria-label={b.label}><span className={`orb ${b.state}`}>{b.n}</span></button>
      ))}
    </nav>
  )
}
