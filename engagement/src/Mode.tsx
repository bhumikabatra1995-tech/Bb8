import { useSyncExternalStore } from 'react'
import { hostCode } from './backend'
import { go } from './util'

/** A Guest / Host switch on phones that know the host code; a small link on all others. */
export function Mode({ on }: { on: 'guest' | 'host' }) {
  const hosting = useSyncExternalStore(hostCode.listen, hostCode.get) !== null
  if (!hosting) return <button className="link" onClick={() => go('host')}>Host</button>
  return (
    <div className="mode" role="group" aria-label="View as">
      <button aria-pressed={on === 'guest'} onClick={() => go('')}>Guest</button>
      <button aria-pressed={on === 'host'} onClick={() => go('host')}>Host</button>
    </div>
  )
}
