export function reviewPrompt(
  readOnly: boolean,
  data: Record<string, unknown>,
): { instructions: string; input: string }
export function photoPrompt(question: string): [string, string]
