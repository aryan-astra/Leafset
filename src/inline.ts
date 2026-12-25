import { StateEffect, StateField } from '@codemirror/state'
import { Decoration, EditorView, WidgetType, type DecorationSet } from '@codemirror/view'
import type { Edit } from './changes'
export type Decision = 'keep' | 'undo' | undefined
type ReviewControls = {
  cursor: number
  decisions: Decision[]
  decide: (index: number, value: Decision) => void
  locked: boolean
}
class Replacement extends WidgetType {
  constructor(readonly after: string) {
    super()
  }
  toDOM() {
    const mark = document.createElement('ins')
    mark.textContent = this.after
    mark.className = 'replacement'
    return mark
  }
}
class Choices extends WidgetType {
  constructor(
    readonly index: number,
    readonly controls: ReviewControls,
  ) {
    super()
  }
  toDOM() {
    const { decisions, decide, locked, cursor } = this.controls
    const choice = decisions[this.index]
    const actions = document.createElement('span')
    actions.className = 'inlineChoices'
    if (this.index === cursor) actions.setAttribute('aria-current', 'true')
    actions.contentEditable = 'false'
    actions.setAttribute('role', 'group')
    actions.setAttribute('aria-label', 'Change ' + (this.index + 1))
    function action(label: string, index: number, value: Decision) {
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = label
      button.setAttribute('aria-label', label + ' change ' + (index + 1))
      button.disabled = locked
      button.onmousedown = (e) => e.preventDefault()
      button.onclick = () => decide(index, value)
      actions.append(button)
    }
    if (choice === 'undo') action('Restore', this.index, undefined)
    else {
      if (choice !== 'keep') action('Keep', this.index, 'keep')
      action('Undo', this.index, 'undo')
    }
    return actions
  }
}
const display = StateEffect.define<DecorationSet>()
export const suggestions = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, tr) {
    if (tr.docChanged) return Decoration.none
    return tr.effects.find((e) => e.is(display))?.value ?? value
  },
  provide: (field) => EditorView.decorations.from(field),
})
export function present(
  view: EditorView,
  job: { source: string; from: number; target: string },
  edits: Edit[],
  controls?: ReviewControls,
  scrollTo?: number,
) {
  const normalize = (s: string) => s.replace(/\r\n?/g, '\n')
  if (view.state.doc.toString() !== normalize(job.source)) return
  const offsets = edits.map(
    (e) => normalize(job.source.slice(0, job.from + job.target.indexOf(e.before))).length,
  )
  const marks = !controls
    ? []
    : edits.flatMap((edit, i) => {
        const from = offsets[i],
          to = from + normalize(edit.before).length
        // Put actions after closing braces and punctuation, without splitting a TeX command.
        const end = view.state.doc.lineAt(to).to
        const actionAt =
          end - to <= 16 &&
          /^[\s.,;:!?)\]}]*$/.test(view.state.sliceDoc(to, end)) &&
          !offsets.some((pos) => pos >= to && pos < end)
            ? end
            : to
        return [
          ...(from < to && controls.decisions[i] !== 'undo'
            ? [Decoration.mark({ class: 'replaced' }).range(from, to)]
            : []),
          ...(controls.decisions[i] !== 'undo' && edit.after
            ? [Decoration.widget({ widget: new Replacement(edit.after), side: 1 }).range(to)]
            : []),
          Decoration.widget({ widget: new Choices(i, controls), side: 2 }).range(actionAt),
        ]
      })
  view.dispatch({
    effects: [
      display.of(Decoration.set(marks, true)),
      ...(scrollTo !== undefined && offsets[scrollTo] !== undefined
        ? [EditorView.scrollIntoView(offsets[scrollTo], { y: 'center' })]
        : []),
    ],
  })
}
