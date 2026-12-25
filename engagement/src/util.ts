import { useCallback, useEffect, useRef, useState } from 'react'
import { AppError } from './backend'

const read = () => location.hash.replace(/^#/, '')
export const go = (to: string) => { location.hash = to; scrollTo(0, 0) }
export function useRoute() {
  const [r, set] = useState(read)
  useEffect(() => {
    const f = () => set(read())
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [])
  return r.split('-')
}

/** Loads now, then again every few seconds while the screen is on. */
export function usePoll<T>(load: () => Promise<T>, ms: number) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<AppError | null>(null)
  const latest = useRef(0)
  const refresh = useCallback(async () => {
    const id = ++latest.current
    try {
      const d = await load()
      if (id === latest.current) { setData(d); setError(null) }
    } catch (e) {
      if (id === latest.current) setError(e as AppError)
    }
  }, [load])
  useEffect(() => {
    void refresh()
    const tick = () => { if (!document.hidden) void refresh() }
    const t = setInterval(tick, ms)
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', tick); latest.current++ }
  }, [refresh, ms])
  return { data, error, refresh }
}
