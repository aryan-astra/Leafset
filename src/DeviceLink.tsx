import { useState, useEffect, useSyncExternalStore } from 'react'
import { Laptop, LoaderCircle } from 'lucide-react'
import { pair, paired, subscribeDevice, type Purpose } from './device'
import { android, localSetup } from './hosted'

export function useDevice(kind: Purpose) {
  return useSyncExternalStore(subscribeDevice, () => paired(kind))
}
export function DeviceLink({
  kind,
  label = 'Connect this device',
  connected,
}: {
  kind: Purpose
  label?: string
  connected?: () => void
}) {
  const [job, setJob] = useState<AbortController>()
  const [error, warn] = useState('')
  useEffect(() => () => job?.abort(), [job])
  if (android)
    return <small>Pairing with a desktop companion requires a browser on that computer.</small>
  async function start() {
    const controller = new AbortController()
    setJob(controller)
    warn('')
    try {
      await pair(kind, controller.signal)
      connected?.()
    } catch (e) {
      if (!controller.signal.aborted) warn((e as Error).message)
    } finally {
      setJob(undefined)
    }
  }
  return (
    <div className="connectStack">
      <button className="outline" onClick={job ? () => job.abort() : start}>
        {job ? (
          <>
            <LoaderCircle className="spin" />
            Cancel connection
          </>
        ) : (
          <>
            <Laptop />
            {label}
          </>
        )}
      </button>
      <small>
        {job ? (
          'Approve the connection in the local Leafset window.'
        ) : (
          <>
            Requires{' '}
            <a href={localSetup} rel="noreferrer" target="_blank">
              Leafset running on this computer
            </a>
            .
          </>
        )}
      </small>
      {error && <small role="alert">{error}</small>}
    </div>
  )
}
