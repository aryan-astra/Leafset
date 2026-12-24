import { execFileSync } from 'node:child_process'

export function repository() {
  let url = process.env.VITE_LEAFSET_REPOSITORY
  if (!url) {
    try {
      url = execFileSync('git', ['remote', 'get-url', 'origin'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
        windowsHide: true,
      }).trim()
    } catch {
      // Source archives use the upstream project.
    }
  }
  const path = url?.match(
    /^(?:git@github\.com:|https:\/\/github\.com\/)([\w-]+\/[\w-][\w.-]*?)(?:\.git)?\/?$/i,
  )
  return path?.[1] ?? 'aryan-astra/Leafset'
}

// Only request public repository metadata. Never forward client headers or credentials.
export function starCounter(slug) {
  let stars = null
  let next = 0
  let request
  return async () => {
    if (Date.now() >= next && !request) {
      request = fetch('https://api.github.com/repos/' + slug, {
        redirect: 'error',
        signal: AbortSignal.timeout(4500),
        headers: { 'User-Agent': 'Leafset', Accept: 'application/vnd.github+json' },
      })
        .then(async (response) => {
          if (!response.ok) return
          const { stargazers_count: count } = await response.json()
          if (Number.isSafeInteger(count) && count >= 0) stars = count
        })
        .catch(() => {})
        .finally(() => {
          next = Date.now() + (stars === null ? 60000 : 600000)
          request = undefined
        })
    }
    await request
    return { slug, stars }
  }
}
export const slug = repository()
export const repositoryStats = starCounter(slug)
