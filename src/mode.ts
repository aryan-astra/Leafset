import { hosted } from './hosted'

// Vite eliminates this branch in the production bundle.
export const demo =
  !hosted && import.meta.env?.DEV && location.hostname === '127.0.0.1'
    ? new URLSearchParams(location.search).get('demo')
    : null
