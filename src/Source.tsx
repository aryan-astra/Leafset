import { suggestions } from './inline'
import { useLayoutEffect, useRef, type RefObject } from 'react'
import { EditorView, basicSetup } from 'codemirror'
import { StreamLanguage, HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { tags } from '@lezer/highlight'
import { EditorSelection, Transaction, type ChangeSet } from '@codemirror/state'
import { historyField } from '@codemirror/commands'
import { stex } from '@codemirror/legacy-modes/mode/stex'
import { autocompletion, type CompletionContext } from '@codemirror/autocomplete'
import type { Citation, Files } from './project'

type SavedTab = {
  text: string
  selection: EditorSelection
  scroll: ReturnType<EditorView['scrollSnapshot']>
  history?: unknown
  removed: number
}

// Keep only editor data, never mounted views, proposal widgets or their callbacks.
export function useSourceHistory(tabs: string[], files: Files) {
  const cache = useRef(new Map<string, SavedTab>())
  useLayoutEffect(() => {
    for (const [file, saved] of cache.current)
      if (!tabs.includes(file) || files[file] !== saved.text) cache.current.delete(file)
  }, [tabs, files])
  return cache
}

// CodeMirror counts each line break once. Replay edits against the original text so
// unchanged lines retain their exact separators, including in mixed Windows files.
function editedText(source: string, changes: ChangeSet, separator: string) {
  let extra = 0,
    next = source.indexOf('\r\n')
  function offset(position: number) {
    while (next >= 0 && next < position + extra) {
      extra++
      next = source.indexOf('\r\n', next + 2)
    }
    return position + extra
  }
  let result = '',
    at = 0
  changes.iterChanges((from, to, _a, _b, insert) => {
    result += source.slice(at, offset(from)) + insert.sliceString(0, insert.length, separator)
    at = offset(to)
  })
  return result + source.slice(at)
}

export type Jump = { file: string; line: number }
export function lineAt(view: EditorView) {
  return view.state.doc.lineAt(view.state.selection.main.head).number
}
export function selectLine(view: EditorView, n: number) {
  const line = view.state.doc.line(Math.min(Math.max(n, 1), view.state.doc.lines))
  view.dispatch({
    selection: EditorSelection.cursor(line.from),
    effects: EditorView.scrollIntoView(line.from, { y: 'center' }),
  })
  view.focus()
}
const commands =
  'begin end section subsection subsubsection chapter label ref eqref pageref cite citep citet textcite parencite input include includegraphics usepackage title author documentclass maketitle tableofcontents footnote textbf textit emph texttt url href item frac sqrt sum alpha beta gamma delta theta mathbb mathrm caption centering bibliography bibliographystyle addbibresource printbibliography'.split(
    ' ',
  )
const theme = EditorView.theme(
  {
    '&': {
      height: '100%',
      fontSize: 'var(--code-size)',
      color: '#e5e3df',
      backgroundColor: 'transparent',
    },
    '.cm-content': { padding: '13px 0', caretColor: 'white' },
    '.cm-line': { padding: '0 20px 0 12px' },
    '.cm-scroller': { fontFamily: 'var(--mono)', fontVariantLigatures: 'none', lineHeight: '1.6' },
    '.cm-gutters': {
      backgroundColor: 'transparent',
      color: '#77787b',
      border: 'none',
      paddingLeft: '9px',
      fontSize: '.88em',
      lineHeight: '1.82',
    },
    '.cm-activeLineGutter,.cm-activeLine': { backgroundColor: '#ffffff05' },
    '.cm-activeLineGutter': { color: '#eeeee9' },
    '&.cm-focused': { outline: 'none' },
    '.cm-selectionBackground,&.cm-focused .cm-selectionBackground': {
      background: 'var(--selection, #45474d)',
    },
    '.cm-tooltip': {
      background: '#252527',
      border: '1px solid #414144',
      borderRadius: '8px',
      overflow: 'hidden',
      boxShadow: '0 8px 20px #0005',
      color: 'white',
    },
    '.cm-tooltip-autocomplete ul': {
      fontFamily: 'var(--mono)',
      fontSize: '12px !important',
      padding: '4px !important',
    },
    '.cm-tooltip-autocomplete li': { padding: '4px 8px !important', borderRadius: '5px' },
    '.cm-tooltip-autocomplete ul li[aria-selected]': { backgroundColor: '#424249' },
    '.cm-panels': { background: '#272729', color: 'white' },
    '.cm-textfield,.cm-button': { color: 'white', background: '#333337' },
  },
  { dark: true },
)
const style = syntaxHighlighting(
  HighlightStyle.define([
    {
      tag: [tags.keyword, tags.tagName, tags.macroName, tags.atom, tags.special(tags.variableName)],
      color: 'var(--syntax, #a6d3c9)',
    },
    { tag: [tags.string, tags.number, tags.attributeName], color: 'var(--number, #ead1a7)' },
    { tag: tags.comment, color: '#949894', fontStyle: 'italic' },
    { tag: [tags.bracket, tags.operator], color: '#d3b5cd' },
  ]),
)
type Props = {
  file: string
  history: ReturnType<typeof useSourceHistory>
  remote: boolean
  view: RefObject<EditorView | null>
  text: string
  onEdit: (v: string) => void
  citations: Citation[]
  onSelect: (n: number) => void
}
export function Source(props: Props) {
  const root = useRef<HTMLDivElement>(null)
  const raw = useRef(props.text)
  const separator = useRef('\n')
  useLayoutEffect(() => {
    separator.current = props.text.match(/\r\n?|\n/)?.[0] ?? separator.current
  }, [props.text])
  const latest = useRef(props)
  latest.current = props
  useLayoutEffect(() => {
    const cache = props.history.current
    const entry = cache.get(props.file)
    cache.delete(props.file)
    // A peer or checkpoint can change a background tab before this mount.
    const saved = entry?.text === props.text ? entry : undefined
    let removed = saved?.removed ?? 0
    const complete = (ctx: CompletionContext) => {
      const key = ctx.matchBefore(/\\(?:[a-z]*cite[a-z]*|nocite)\{[^}]*$/i)
      if (key)
        return {
          from: key.from + Math.max(key.text.lastIndexOf('{'), key.text.lastIndexOf(',')) + 1,
          options: latest.current.citations.map((c) => ({
            label: c.key,
            detail: c.title.slice(0, 80),
            info: c.source,
            type: 'reference',
          })),
        }
      const cmd = ctx.matchBefore(/\\[a-zA-Z]*/)
      return cmd
        ? { from: cmd.from + 1, options: commands.map((label) => ({ label, type: 'keyword' })) }
        : null
    }
    const view = new EditorView({
      parent: root.current!,
      doc: props.text,
      selection: saved?.selection,
      scrollTo: saved?.scroll,
      extensions: [
        basicSetup,
        saved?.history ? historyField.init(() => saved.history) : [],
        suggestions,
        EditorView.lineWrapping,
        StreamLanguage.define(stex),
        theme,
        style,
        autocompletion({ override: [complete] }),
        EditorView.contentAttributes.of({
          'aria-label': 'LaTeX source',
          spellcheck: 'false',
          autocapitalize: 'off',
          autocorrect: 'off',
        }),
        EditorView.updateListener.of((u) => {
          u.changes.iterChangedRanges((from, to) => {
            removed += to - from
          })
          if (u.docChanged && !u.transactions.some((t) => t.annotation(Transaction.remote))) {
            raw.current =
              separator.current !== '\n' || raw.current.includes('\r')
                ? editedText(raw.current, u.changes, separator.current)
                : u.state.doc.toString()
            latest.current.onEdit(raw.current)
          }
          if (u.selectionSet || u.docChanged)
            latest.current.onSelect(u.state.selection.main.to - u.state.selection.main.from)
        }),
      ],
    })
    props.view.current = view
    if (saved) {
      props.onSelect(saved.selection.main.to - saved.selection.main.from)
      if (matchMedia('(pointer: fine)').matches) view.focus()
    }
    return () => {
      const text = latest.current.text
      if (view.state.doc.toString() === text.replace(/\r\n?/g, '\n')) {
        // Bound both the number of cached stacks and the text retained by inverse edits.
        const keep = removed <= 512 * 1024 && text.length <= 1024 * 1024
        cache.set(props.file, {
          text,
          selection: view.state.selection,
          scroll: view.scrollSnapshot(),
          history: keep ? view.state.field(historyField) : undefined,
          removed: keep ? removed : 0,
        })
        if (cache.size > 12) cache.delete(cache.keys().next().value!)
      }
      view.destroy()
      props.view.current = null
    }
  }, [])
  useLayoutEffect(() => {
    const v = props.view.current
    if (!v || props.text === raw.current) return
    raw.current = props.text
    const before = v.state.doc.toString(),
      after = props.text.replace(/\r\n?/g, '\n')
    if (before === after) return
    // Map the cursor through remote changes without making them local undo steps.
    let from = 0,
      suffix = 0
    while (from < before.length && before[from] === after[from]) from++
    while (
      suffix < Math.min(before.length, after.length) - from &&
      before.at(-1 - suffix) === after.at(-1 - suffix)
    )
      suffix++
    v.dispatch({
      changes: { from, to: before.length - suffix, insert: after.slice(from, after.length - suffix) },
      annotations: [Transaction.remote.of(true), Transaction.addToHistory.of(!props.remote)],
    })
  }, [props.text, props.view])
  return <div className="source" ref={root} />
}
