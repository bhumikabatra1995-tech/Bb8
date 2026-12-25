import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/cormorant-garamond/latin-600.css'
import '@fontsource/cormorant-garamond/latin-600-italic.css'
import '@fontsource/montserrat/latin-400.css'
import '@fontsource/montserrat/latin-600.css'
import './styles.css'
import { Sky } from './Decor'
import Guest from './Guest'
import Host from './Host'
import { useRoute } from './util'

function App() {
  const route = useRoute()
  return (
    <>
      <Sky />
      {route[0] === 'host' ? <Host route={route.slice(1)} /> : <Guest route={route} />}
    </>
  )
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
