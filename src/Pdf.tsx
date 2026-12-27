import { record } from './diagnostics'
import { createPortal } from 'react-dom'
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useImperativeHandle,
  type Ref,
} from 'react'
import {
  getDocument,
  GlobalWorkerOptions,
  TextLayer,
  type PDFDocumentProxy,
  type PDFPageProxy,
} from 'pdfjs-dist'
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { ChevronLeft, ChevronRight, Minus, Plus } from 'lucide-react'
import type { Position } from './compile'
GlobalWorkerOptions.workerSrc = worker

// Discard the backing store immediately, even if a detached canvas is still referenced.
function release(canvas: HTMLCanvasElement | null) {
  if (canvas) canvas.width = canvas.height = 0
}

// Page bottoms stay ordered even for mixed paper sizes and partially rendered documents.
function readingPage(el: HTMLDivElement) {
  if (el.scrollTop <= 0) return 1
  if (el.scrollTop + el.clientHeight >= el.scrollHeight - 1) return el.children.length
  const y = el.scrollTop + el.clientHeight * 0.31
  let low = 0,
    high = el.children.length - 1
  while (low < high) {
    const mid = Math.floor((low + high) / 2)
    const item = el.children[mid] as HTMLElement
    if (item.offsetTop + item.offsetHeight > y) high = mid
    else low = mid + 1
  }
  return low + 1
}

function Page({
  doc,
  n,
  width,
  click,
}: {
  doc: PDFDocumentProxy
  n: number
  width: number
  click: (n: number, x: number, y: number) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const [visible, set] = useState(false)
  const [size, resize] = useState([612, 792])
  const [error, fail] = useState('')
  useEffect(() => {
    const observer = new IntersectionObserver(([e]) => set(e.isIntersecting), { rootMargin: '500px' })
    observer.observe(box.current!)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (!visible || width < 1) return
    let dead = false,
      cancel = () => {}
    let renderedPage: PDFPageProxy | undefined
    const el = box.current!
    const canvas = document.createElement('canvas')
    async function draw() {
      const page = await doc.getPage(n)
      if (dead) return
      renderedPage = page
      const natural = page.getViewport({ scale: 1 })
      resize([natural.width, natural.height])
      const view = page.getViewport({ scale: width / natural.width })
      const ratio = Math.min(
        2.5,
        Math.max(1.5, devicePixelRatio),
        Math.sqrt(8_000_000 / (width * view.height)),
        8192 / Math.max(width, view.height),
      )
      canvas.width = Math.max(1, Math.floor(width * ratio))
      canvas.height = Math.max(1, Math.floor(view.height * ratio))
      const render = page.render({
        canvas,
        viewport: view,
        transform: [canvas.width / width, 0, 0, canvas.height / view.height, 0, 0],
      })
      cancel = () => render.cancel()
      await render.promise
      if (dead) return
      fail('')
      const layer = document.createElement('div')
      layer.className = 'textLayer'
      layer.style.setProperty('--total-scale-factor', String(view.scale))
      layer.style.setProperty('--scale-factor', String(view.scale))
      release(el.querySelector('canvas'))
      el.replaceChildren(canvas, layer)
      const text = new TextLayer({
        container: layer,
        viewport: view,
        textContentSource: page.streamTextContent(),
      })
      cancel = () => text.cancel()
      await text.render().catch(() => {})
    }
    draw().catch((error) => {
      if (!dead) {
        record('pdf', error)
        fail('Cannot display page ' + n)
      }
    })
    return () => {
      dead = true
      cancel()
      renderedPage?.cleanup()
      // Keep the last completed frame while a new zoom level is rendering.
      if (!canvas.isConnected) release(canvas)
    }
  }, [doc, n, visible, width])
  useEffect(() => {
    const el = box.current!
    return () => {
      release(el.querySelector('canvas'))
      el.replaceChildren()
    }
  }, [visible, doc])
  return (
    <div
      className="page"
      data-n={n}
      data-error={error}
      title="Double-click to find source"
      style={{ width, aspectRatio: size.join('/') }}
      ref={box}
      onDoubleClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect()
        click(n, ((e.clientX - r.x) * size[0]) / r.width, ((e.clientY - r.y) * size[1]) / r.height)
      }}
    />
  )
}

export type PdfNavigation = { page: number; pages: number; go: (page: number) => void }
export default function Pdf({
  navigation,
  zoom,
  scale,
  toolbar,
  bytes,
  map,
  jump,
  locate,
  stats,
}: {
  navigation: Ref<PdfNavigation>
  zoom: number
  scale: (zoom: number) => void
  toolbar: HTMLDivElement | null
  bytes: Uint8Array
  map: Position[]
  jump?: Position
  locate: (p: Position) => void
  stats?: (n: number, img: string) => void
}) {
  const [doc, set] = useState<PDFDocumentProxy>()
  const [width, resize] = useState(0)
  const [pageNumber, typePage] = useState<string>()
  const [current, go] = useState(1)
  const [error, fail] = useState('')
  const root = useRef<HTMLDivElement>(null)
  const anchor = useRef({ page: 1, y: 0, x: 0.5, scrollTop: 0 })
  const lastJump = useRef<Position>(undefined)
  useEffect(() => {
    const el = root.current!
    const observer = new ResizeObserver(() => {
      // Keep the last layout while the mobile Source or Chat panel hides the PDF.
      if (el.clientWidth > 4) resize(el.clientWidth - 4)
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    let live = true
    const task = getDocument({ data: bytes.slice(), enableXfa: false, maxImageSize: 30000000 })
    fail('')
    task.promise
      .then(async (pdf) => {
        if (!live) return
        set(pdf)
        if (!stats) return
        try {
          const first = await pdf.getPage(1)
          if (!live) return
          const viewport = first.getViewport({ scale: 240 / first.getViewport({ scale: 1 }).width })
          if (viewport.height > 1400) return
          const c = document.createElement('canvas')
          c.width = 240
          c.height = viewport.height
          await first.render({ canvas: c, viewport }).promise
          if (live) stats(pdf.numPages, c.toDataURL('image/webp', 0.8))
        } catch (error) {
          // A missing library thumbnail must never hide a successfully opened PDF.
          if (live) record('pdf', error)
        }
      })
      .catch((error) => {
        if (live) {
          record('pdf', error)
          fail('Unable to open this PDF. Check that it is valid and unlocked.')
        }
      })
    return () => {
      live = false
      void task.destroy()
    }
  }, [bytes])
  function remember(el: HTMLDivElement, page: number) {
    const target = el.children[page - 1] as HTMLElement
    if (!el.clientWidth || !target?.offsetHeight) return
    anchor.current = {
      page,
      y: (el.scrollTop - target.offsetTop) / target.offsetHeight,
      x: (el.scrollLeft + el.clientWidth / 2 - target.offsetLeft) / target.offsetWidth,
      scrollTop: el.scrollTop,
    }
    go(page)
  }
  function jumpPage(n: number) {
    const el = root.current
    if (!el || !Number.isInteger(n) || n < 1 || n > (doc?.numPages || 0)) return
    const target = el.children[n - 1] as HTMLElement
    if (!target) return
    el.scrollTop = target.offsetTop
    remember(el, n)
  }
  useImperativeHandle(navigation, () => ({ page: current, pages: doc?.numPages ?? 0, go: jumpPage }))
  // Keep source navigation current without rebuilding every page on editor changes.
  const locatePage = useRef<(page: number, x: number, y: number) => void>(() => {})
  useLayoutEffect(() => {
    locatePage.current = (page, x, y) => {
      let near: Position | undefined
      let best = Infinity
      for (const p of map) {
        if (p.page !== page) continue
        const distance = Math.abs(y - p.y) * 4 + Math.abs(x - p.x)
        if (distance < best) {
          best = distance
          near = p
        }
      }
      if (near) locate(near)
    }
  }, [map, locate])
  const pageWidth = Math.round(width * zoom)
  const pages = useMemo(
    () =>
      doc &&
      Array.from({ length: doc.numPages }, (_, i) => (
        <Page
          key={i}
          doc={doc}
          n={i + 1}
          width={pageWidth}
          click={(n, x, y) => locatePage.current(n, x, y)}
        />
      )),
    [doc, pageWidth],
  )
  useLayoutEffect(() => {
    const el = root.current
    if (!doc || error || !pageWidth || !el?.clientWidth) return
    const { page, x, y } = anchor.current
    const n = Math.min(page, doc.numPages)
    const target = el.children[n - 1] as HTMLElement
    el.scrollTo({
      top: target.offsetTop + (n === page ? y * target.offsetHeight : 0),
      left: target.offsetLeft + x * target.offsetWidth - el.clientWidth / 2,
    })
    remember(el, n)
  }, [doc, pageWidth, error])
  useEffect(() => {
    if (!jump || jump === lastJump.current || !doc || !pageWidth || !map.length || error) return
    let live = true
    // The destination may still be an unrendered placeholder of a different paper size.
    doc
      .getPage(jump.page)
      .then((page) => {
        const el = root.current
        const target = el?.children[jump.page - 1] as HTMLElement
        if (!live || !el?.clientWidth || !target) return
        const scale = pageWidth / page.getViewport({ scale: 1 }).width
        el.scrollTo({
          top: target.offsetTop + jump.y * scale - el.clientHeight * 0.35,
          left: target.offsetLeft + jump.x * scale - el.clientWidth / 2,
        })
        lastJump.current = jump
        remember(el, jump.page)
      })
      .catch((error) => {
        if (live) record('pdf', error)
      })
    return () => {
      live = false
    }
  }, [jump, doc, pageWidth, map.length, error])
  return (
    <>
      <div
        className="pdfscroll"
        ref={root}
        onScroll={(e) => {
          const el = e.currentTarget
          const n = readingPage(el)
          // Several short pages can fit at one scroll position. Keep an explicit selection.
          remember(el, el.scrollTop === anchor.current.scrollTop ? anchor.current.page : n)
        }}
      >
        {error ? <p className="notice">{error}</p> : pages}
      </div>
      {doc &&
        !error &&
        toolbar &&
        createPortal(
          <div className="zoom row">
            <button
              aria-label="Previous page"
              disabled={current <= 1}
              onClick={() => jumpPage(current - 1)}
            >
              <ChevronLeft />
            </button>
            <input
              type="text"
              aria-label="Page number"
              inputMode="numeric"
              value={pageNumber ?? String(current)}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => typePage(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
              onBlur={() => {
                if (pageNumber) jumpPage(Number(pageNumber))
                typePage(undefined)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
                if (e.key === 'Escape') typePage(undefined)
              }}
            />{' '}
            <span>of {doc.numPages}</span>
            <button
              aria-label="Next page"
              disabled={current >= doc.numPages}
              onClick={() => jumpPage(current + 1)}
            >
              <ChevronRight />
            </button>
            <i />
            <button aria-label="Zoom out" onClick={() => scale(Math.max(0.5, zoom - 0.15))}>
              <Minus />
            </button>
            <button title="Fit width" onClick={() => scale(1)}>
              {Math.round(zoom * 100)}%
            </button>
            <button aria-label="Zoom in" onClick={() => scale(Math.min(3, zoom + 0.15))}>
              <Plus />
            </button>
          </div>,
          toolbar,
        )}
    </>
  )
}
/** Material for a read-only question. No page pixels or PDF bytes leave the browser. */
// Render just the requested page locally. No source bytes or PDF metadata cross the API boundary.
export async function pagePhoto(bytes: Uint8Array, n: number, signal: AbortSignal) {
  const task = getDocument({ data: bytes.slice(), enableXfa: false, maxImageSize: 30000000 })
  const cancel = () => void task.destroy()
  signal.addEventListener('abort', cancel, { once: true })
  try {
    const doc = await task.promise
    if (!Number.isInteger(n) || n < 1 || n > doc.numPages)
      throw Error('Choose a page from 1 to ' + doc.numPages + '.')
    const page = await doc.getPage(n)
    const size = page.getViewport({ scale: 1 })
    const viewport = page.getViewport({ scale: 1600 / Math.max(size.width, size.height) })
    const canvas = document.createElement('canvas')
    canvas.width = Math.ceil(viewport.width)
    canvas.height = Math.ceil(viewport.height)
    await page.render({ canvas, viewport }).promise
    signal.throwIfAborted()
    return await new Promise<File>((resolve, reject) =>
      canvas.toBlob(
        (blob) =>
          blob
            ? resolve(new File([blob], 'page.png', { type: 'image/png' }))
            : reject(Error('Cannot render this page.')),
        'image/png',
      ),
    )
  } finally {
    signal.removeEventListener('abort', cancel)
    if (!signal.aborted) await task.destroy()
  }
}
export async function readPdf(bytes: Uint8Array) {
  const task = getDocument({ data: bytes.slice(), enableXfa: false, maxImageSize: 30000000 })
  try {
    const doc = await task.promise
    let text = '',
      read = 0
    const limit = 48000
    for (let n = 1; n <= Math.min(doc.numPages, 32) && text.length < limit; n++) {
      const page = await doc.getPage(n)
      const content = await page.getTextContent()
      const line = content.items
        .map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : ''))
        .join('')
        .trim()
      page.cleanup()
      if (line) text += '\n[Page ' + n + ']\n' + line + '\n'
      read = n
    }
    if (!text.trim())
      throw Error('No selectable text found in this PDF. Choose Source or General instead.')
    return { text: text.slice(0, limit), partial: read < doc.numPages || text.length > limit }
  } finally {
    await task.destroy()
  }
}
