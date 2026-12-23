import { SearchResult } from 'controller/chess/engine/bitboard/types'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { EngineReply, EngineRequest } from './engine.worker'
import EngineWorker from './engine.worker?worker'

/** Runs the search in a web worker, so the board stays responsive. */
export const useEngine = () => {
  const worker = useRef<Worker | null>(null)
  const nextId = useRef(0)
  const [thinking, setThinking] = useState(false)

  const cancel = useCallback(() => {
    worker.current?.terminate()
    worker.current = null
    setThinking(false)
  }, [])

  useEffect(() => cancel, [cancel])

  const search = useCallback(
    (
      request: Omit<EngineRequest, 'id'>,
      on: {
        progress?: (result: SearchResult) => void
        done: (result: SearchResult) => void
        error: () => void
      }
    ) => {
      cancel()
      const id = (nextId.current += 1)
      const engine = new EngineWorker()
      worker.current = engine
      setThinking(true)
      engine.onmessage = ({ data }: MessageEvent<EngineReply>) => {
        if (data.id !== nextId.current || worker.current !== engine) return
        if (!data.done) return on.progress?.(data.result)
        cancel()
        on.done(data.result)
      }
      engine.onerror = () => {
        if (worker.current !== engine) return
        cancel()
        on.error()
      }
      engine.postMessage({ ...request, id })
    },
    [cancel]
  )

  return { thinking, search, cancel }
}
