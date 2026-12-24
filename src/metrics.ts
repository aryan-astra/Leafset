export const events = [
  'visit',
  'active',
  'project',
  'built',
  'download',
  'joined',
  'startup',
  'application',
  'asset',
  'storage',
  'library',
  'build',
  'pdf',
  'collaboration',
  'assistant',
  'report',
] as const
export const reasons = [
  'ok',
  'offline',
  'timeout',
  'network',
  'quota',
  'blocked',
  'conflict',
  'memory',
  'syntax',
  'missing-file',
  'package',
  'citation',
  'font',
  'wasm',
  'no-pdf',
  'invalid',
  'unsupported',
  'disconnected',
  'type',
  'range',
  'load',
  'unknown',
] as const
export const engines = ['pdfLaTeX', 'XeLaTeX', 'LuaLaTeX', 'none'] as const
export const browsers = ['Edge', 'Chrome', 'Firefox', 'Safari', 'Opera', 'Other'] as const
export const platforms = ['Android', 'iOS', 'Windows', 'macOS', 'Linux', 'ChromeOS', 'Other'] as const
export type Area = (typeof events)[number]
export type Reason = (typeof reasons)[number]
export type FileInfo = { name: string; bytes: number }
export type Metrics = {
  browser: (typeof browsers)[number]
  major: number
  os: (typeof platforms)[number]
  screen: 'phone' | 'tablet' | 'desktop'
  width: number
  height: number
  cores: number
  memory: number
  online: boolean
  engine: (typeof engines)[number]
  count: number
  bytes: number
  largest: number
  ms: number
  line: number
  column: number
  files?: FileInfo[]
}
