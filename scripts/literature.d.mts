export function literature(
  terms: { query: string; provider: string },
  signal?: AbortSignal,
): Promise<
  | { error: string; status: number }
  | { articles: { title: string; id: string; year: string; authors: string[] }[] }
  | { xml: string }
>
export function readLimitedText(message: Request | Response, limit: number): Promise<string>
