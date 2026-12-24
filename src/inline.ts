import { StateEffect, StateField } from '@codemirror/state'
import { Decoration, EditorView, WidgetType, type DecorationSet } from '@codemirror/view'
import type { Edit } from './changes'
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
) {
  const normalize = (s: string) => s.replace(/\r\n?/g, '\n')
  if (view.state.doc.toString() !== normalize(job.source)) return
  const offsets = edits.map(
    (e) => normalize(job.source.slice(0, job.from + job.target.indexOf(e.before))).length,
  )
  const marks = edits.flatMap((edit, i) => {
    const from = offsets[i],
      to = from + normalize(edit.before).length
    return [
      ...(from < to ? [Decoration.mark({ class: 'replaced' }).range(from, to)] : []),
      Decoration.widget({ widget: new Replacement(edit.after), side: 1 }).range(to),
    ]
  })
  view.dispatch({
    effects: [
      display.of(Decoration.set(marks, true)),
      ...(offsets.length ? [EditorView.scrollIntoView(offsets[0], { y: 'center' })] : []),
    ],
  })
}
