import { StrictMode, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/cormorant-garamond/latin-600.css'
import '@fontsource/cormorant-garamond/latin-600-italic.css'
import '@fontsource/montserrat/latin-400.css'
import '@fontsource/montserrat/latin-600.css'
import './styles.css'
import { Sky } from './Decor'
import Guest from './Guest'
import Host from './Host'
import { hostCode } from './backend'
import { go, useRoute } from './util'

function App() {
  const route = useRoute()
  const hosting = useSyncExternalStore(hostCode.listen, hostCode.get) !== null
  const onHost = route[0] === 'host'
  // Only phones that have entered the host code see the toggle, and it stays off the big-screen results.
  const toggle = hosting && route[1] !== 'results'
  return (
    <div className={toggle ? 'hosting' : ''}>
      <Sky />
      {toggle && (
        <div className="mode" role="group" aria-label="View as">
          <button aria-pressed={!onHost} onClick={() => go('')}>Guest</button>
          <button aria-pressed={onHost} onClick={() => go('host')}>Host</button>
        </div>
      )}
      {route[0] === 'host' ? <Host route={route.slice(1)} /> : <Guest route={route} />}
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
