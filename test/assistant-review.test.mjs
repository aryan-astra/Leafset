import assert from 'node:assert/strict'
import test from 'node:test'
import { caution, checkProse } from '../src/changes.ts'

test('automatic and prose-only edits protect TeX structure and mathematical statements', () => {
  for (const [before, after] of [
    ['Keep both findings.', 'Keep %both findings.'],
    ['Cost \\% was stable.', 'Cost % was stable.'],
    ['Two lines', 'Two\\\\ lines'],
    ['First paragraph', 'First\n\nparagraph'],
    ['An example', 'An {example}'],
    ['Rows and columns', 'Rows & columns'],
    ['A -12 degree shift', 'A 12 degree shift'],
    ['\\begin{multline}x=y\\end{multline}', '\\begin{multline}x=z\\end{multline}'],
    ['\\begin{alignat*}{2}x=y\\end{alignat*}', '\\begin{alignat*}{2}x=z\\end{alignat*}'],
  ]) {
    assert.equal(caution([{ before, after }]), true, after)
    assert.throws(() => checkProse(before, after), /protected LaTeX/, after)
  }
})

test('ordinary prose remains eligible across unchanged protected content', () => {
  const before = 'We measured \\textbf{a stable} 21\\% shift. % comment\n\nThe estimate was $a+b$.'
  const after = before.replace('measured', 'observed').replace('stable', 'steady')
  assert.equal(caution([{ before, after }]), false)
  assert.doesNotThrow(() => checkProse(before, after))
})
