import assert from 'node:assert/strict'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { pack, unpack } from '../src/archive.ts'
import { goldenAngle, seeds } from './src/Sunflower.ts'

const source = String.raw`\documentclass[12pt]{article}
\input{layout}

\begin{document}
\heading{A sunflower on paper}

Start with the golden angle.
\[
  \alpha = 360^\circ / \varphi^2
\]

Turn by this angle for each seed.
Let the radius grow with $\sqrt{n}$.

\input{sunflower}
\end{document}`

const layout = String.raw`\usepackage[paperwidth=152mm,paperheight=190mm,margin=13mm]{geometry}
\usepackage{xcolor}
\definecolor{pine}{HTML}{073D30}
\definecolor{amber}{HTML}{C4840B}
\pagestyle{empty}
\setlength{\parindent}{0pt}
\newcommand{\heading}[1]{%
  \color{pine}\sffamily\small
  FIELD NOTES \hfill GEOMETRY \quad 01\par
  \vspace{1mm}\hrule\vspace{6mm}
  \rmfamily\Huge #1\par\vspace{4mm}
  \normalsize
}`

const points = seeds.map(({ x, y, r }) => {
  const px = (108 + 105 * x).toFixed(2)
  const py = (108 - 105 * y).toFixed(2)
  const tone = r > 0.85 ? 'amber' : 'pine'
  return `\\put(${px},${py}){\\color{${tone}}\\circle*{6}}`
})
const figure = String.raw`\begin{center}
  \setlength{\unitlength}{1pt}
  \begin{picture}(216,216)
    ${points.join('\n    ')}
  \end{picture}
  \par\vspace{3mm}\itshape A spiral of ${seeds.length} seeds.
\end{center}`

const dir = join(import.meta.dirname, 'public', 'sunflower')
const out = join(import.meta.dirname, 'out')
await mkdir(dir, { recursive: true })
await mkdir(out, { recursive: true })
const font = '../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'
await copyFile(join(import.meta.dirname, font), join(dir, 'Inter.woff2'))
const files = { 'main.tex': source, 'layout.tex': layout, 'sunflower.tex': figure }
const degrees = ((goldenAngle * 180) / Math.PI).toFixed(1)
assert.equal(degrees, '137.5')
assert.deepEqual(unpack(pack(files)), files)

// Keep the local application, compiler and PDF viewer available to an empty
// profile, while refusing external requests throughout the entire session.
const port = Number(process.env.LEAFSET_PORT || 4173)
const origin = 'http://127.0.0.1:' + port
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 920 },
    deviceScaleFactor: 2,
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  })
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== origin) return route.abort()
    if (url.pathname === '/api/storage/config') return route.fulfill({ json: { providers: [] } })
    if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 404 })
    return route.continue()
  })
  const page = await context.newPage()
  page.setDefaultTimeout(60000)
  const click = (name) => page.getByRole('button', { name, exact: true }).last().click()
  const compiled = async () => {
    const built = page.locator('.tools .result').filter({ hasText: /\d\.\d s/ })
    const problem = page.locator('.problem')
    await built.or(problem).first().waitFor({ timeout: 210000 })
    if (await problem.isVisible()) throw Error(await problem.innerText())
  }
  const ready = async () => {
    await compiled()
    await page.locator('.page .textLayer span').first().waitFor()
    await page.evaluate(() => document.fonts.ready)
    assert.equal(await page.locator('.page canvas').count(), 1)
  }
  const save = (name) => page.screenshot({ path: join(dir, name + '.png'), animations: 'disabled' })
  const download = async (name) => {
    const pending = page.waitForEvent('download')
    await click(name)
    return readFile(await (await pending).path())
  }
  await page.goto(origin)
  await click('Continue locally')
  await click('Import')
  const chooser = page.waitForEvent('filechooser')
  await click('Overleaf, Prism or Leafset ZIP')
  await (
    await chooser
  ).setFiles({
    name: 'Sunflower.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from(pack(files)),
  })
  await click('Open project')
  assert.equal(await page.getByRole('switch').getAttribute('aria-checked'), 'false')
  await click('Build PDF')
  console.log('Warming up the local compiler.')
  await ready()
  const line = page.locator('.cm-line').filter({ hasText: '\\alpha' })
  await line.click()
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await page.keyboard.insertText('\\approx ')
  await page.getByText('Out of date', { exact: true }).waitFor()
  await page.keyboard.press('Escape')
  await save('edit')
  const active = page.locator('.cm-line').filter({ hasText: '\\approx' })
  console.log('Editor line', await active.boundingBox())
  const keys = [...degrees, '\\circ']
  for (const [i, key] of keys.entries()) {
    await page.keyboard.insertText(key === '\\circ' ? '^\\circ' : key)
    await page.keyboard.press('Escape')
    await active.screenshot({ path: join(dir, 'angle-' + i + '.png') })
  }
  await save('typed')
  console.log('Build button', await page.locator('.build').boundingBox())
  await click('Build')
  await compiled()
  const pdf = await download('Export PDF')
  assert.equal(pdf.subarray(0, 4).toString(), '%PDF')
  await writeFile(join(out, 'Sunflower.pdf'), pdf)
  console.log('Local PDF export', pdf.length, 'bytes')
  await page.locator('.textLayer').filter({ hasText: /137/ }).waitFor()
  await page.mouse.move(0, 0)
  await save('built')
  console.log('Page', await page.locator('.page canvas').boundingBox())
  await click('Project settings')
  const zip = await download('Export source ZIP')
  const saved = unpack(zip)
  assert.equal(saved['layout.tex'], layout)
  assert.equal(saved['sunflower.tex'], figure)
  assert.ok(saved['main.tex'].includes('\\approx 137.5^\\circ'))
  await writeFile(join(out, 'Sunflower.zip'), zip)
  await click('Close')
  console.log('Checking narrow source and PDF layouts.')
  await page.setViewportSize({ width: 390, height: 820 })
  await click('Source')
  await save('mobile-source')
  await click('PDF')
  await page.waitForFunction(() => document.querySelector('.page canvas')?.clientWidth < 390)
  await ready()
  await save('mobile-pdf')
  console.log('Verified local compile and export without external requests, plus both narrow views.')
} finally {
  await browser.close()
}
