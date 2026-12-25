import type { Link } from '../src/routing.ts'
import type { TokenCounts } from '../src/usage.ts'

export const cloudProviders: Readonly<Record<string, string>>
type Account = { provider: string; key: string; browser: true }
export type Discovery = Pick<Link, 'models' | 'modelMetadata'>
export function catalog(link: Account, signal?: AbortSignal, verify?: boolean): Promise<Discovery>
export function complete(
  link: Account & { discovery: Discovery },
  model: string,
  system: string,
  input: string,
  signal?: AbortSignal,
  effort?: string,
  workspace?: boolean,
  jpeg?: string,
): Promise<{ text: string; model: string; usage?: TokenCounts }>
export function rejectedCredential(error: unknown): boolean
export function failure(error: unknown): { error: string }
export function check(condition: unknown, message: string): asserts condition
