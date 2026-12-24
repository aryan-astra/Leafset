export type TokenCounts = {
  input?: number
  output?: number
  total?: number
  cached?: number
  cacheWrite?: number
  reasoning?: number
  contextWindow?: number
  inputLimit?: number
  contextUsed?: number
}
export type Usage = {
  model: string
  last?: TokenCounts
  calls: number
  reported: number
  total: number
}

export function addUsage(previous: Usage | undefined, model: string, last?: TokenCounts): Usage {
  return {
    model,
    last,
    calls: (previous?.calls ?? 0) + 1,
    reported: (previous?.reported ?? 0) + (last?.total !== undefined ? 1 : 0),
    total: (previous?.total ?? 0) + (last?.total ?? 0),
  }
}
