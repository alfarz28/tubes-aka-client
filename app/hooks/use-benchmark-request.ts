import * as React from "react"

import { ApiError, isRequestCanceled } from "~/lib/api-handler"

// One request at a time: a new run (or cancel) aborts the previous one.
export function useBenchmarkRequest<T>() {
  const [data, setData] = React.useState<T | null>(null)
  const [isLoading, setIsLoading] = React.useState(false)
  const [elapsedSec, setElapsedSec] = React.useState(0)
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null)
  const abortRef = React.useRef<AbortController | null>(null)

  const cancel = React.useCallback(() => {
    abortRef.current?.abort()
    abortRef.current = null
    setIsLoading(false)
  }, [])

  const reset = React.useCallback(() => {
    cancel()
    setData(null)
    setErrorMsg(null)
  }, [cancel])

  const fail = React.useCallback(
    (message: string) => {
      cancel()
      setErrorMsg(message)
    },
    [cancel]
  )

  React.useEffect(() => {
    if (!isLoading) {
      setElapsedSec(0)
      return
    }
    const started = Date.now()
    const timer = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - started) / 1000))
    }, 500)
    return () => window.clearInterval(timer)
  }, [isLoading])

  const run = React.useCallback(
    async (request: (signal: AbortSignal) => Promise<T>, fallbackError: string) => {
      cancel()
      setErrorMsg(null)
      const controller = new AbortController()
      abortRef.current = controller
      setIsLoading(true)
      try {
        setData(await request(controller.signal))
      } catch (err) {
        if (!isRequestCanceled(err)) {
          setErrorMsg(err instanceof ApiError ? err.message : fallbackError)
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null
          setIsLoading(false)
        }
      }
    },
    [cancel]
  )

  return { data, isLoading, elapsedSec, errorMsg, setErrorMsg, run, cancel, reset, fail }
}
