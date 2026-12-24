// Regenerate the share cards and icons from the actual lettering and procedural sky.
import { writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const vite = await createServer({
  cacheDir: '.cache/brand-vite',
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
})
let browser
try {
  await vite.listen()
  const host = new URL(vite.resolvedUrls.local[0]).origin
  browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== host || url.pathname.startsWith('/api/')) return route.fulfill({ json: {} })
    return route.continue()
  })
  await page.goto(host + '/docs/favicons.html')
  const selected = process.argv.find((arg) => arg.startsWith('--mark='))?.slice(7)
  if (selected) {
    const option = page.locator('.option').filter({ has: page.getByText(selected, { exact: true }) })
    if ((await option.count()) !== 1) throw Error('Unknown icon. Choose a name from docs/favicons.html.')
    await option.click()
  }
  const icon = await page.locator('#save').evaluate((a) => decodeURIComponent(a.href.split(',')[1]))
  const iconsOnly = process.argv.includes('--icons-only')
  if (!iconsOnly) {
    await page.goto(host + '/?demo=welcome')
    await page.locator('.lettering').waitFor()
  }
  const { png, cards } = await page.evaluate(
    async ({ icon, iconsOnly }) => {
      const glyph = new Image()
      glyph.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(icon)
      await glyph.decode()
      const png = {}
      for (const size of [16, 32, 48, 180]) {
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = size
        const cx = canvas.getContext('2d')
        if (size === 180) {
          cx.fillStyle = '#0c0d11'
          cx.fillRect(0, 0, size, size)
        }
        cx.drawImage(glyph, 0, 0, size, size)
        png[size] = canvas.toDataURL().split(',')[1]
      }
      if (iconsOnly) return { png, cards: [] }
      const { clouds, generator, fade } = await import('/src/galaxy.ts')
      const svg = document.querySelector('.lettering')
      await document.fonts.load('430 36px "Inter Variable"')
      const cards = []
      for (const [width, height, line] of [
        [1200, 630, 'Your paper, in focus.'],
        [1280, 640, 'A local-first LaTeX workspace'],
      ]) {
        const random = generator(228899)
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        const sky = ctx.createImageData(width, height)
        const dots = []
        // A broad, inclined dust lane. Keep the optical center quiet for small link cards.
        for (let y = 0; y < height; y++)
          for (let x = 0; x < width; x++) {
            const u = (x - width / 2) / 600,
              v = (y - height / 2) / 315
            const s = (u + v * 0.19) * 6
            const h = (v - 0.49 * u * u + 0.23 * u - 0.52) * 5.2
            const b = h + clouds(s * 0.9, h * 0.8 + 4) * 0.44
            const plume = clouds(s * 1.65 + 7, b * 2.4)
            const ridge = b + 0.25 * plume
            const grain = random()
            const vein = clouds(s * 3.3 + 21, 9 * b + 12)
            const power = Math.max(0, 0.91 + plume * 0.96 + vein * 0.43 + grain * 0.36)
            const intensity =
              Math.exp(-0.55 * b * b) * 0.23 +
              Math.exp(-2.8 * ridge * ridge) * 0.44 +
              Math.exp(-Math.abs(ridge + 0.08 * vein) * 11) * 0.39
            const focus = fade((Math.hypot(u, v * 0.63) - 0.21) * 3)
            const dust = focus * power * intensity * (0.14 + 0.86 * fade((u + 0.02) * 2.7))
            const warm = fade((u - 0.3) * 1.6)
            const a = (v + 0.46 + u * 0.89 + 0.31 * u * u) * 3.9
            const n = a + 0.45 * clouds(7 + 5 * u, a + 2)
            const cold =
              Math.exp(-1.23 * n * n) *
              fade((-u - 0.21) * 1.88) *
              Math.max(0, 1 + clouds(7 * u, n * 3) * 1.1 + clouds(14 * u, n * 7) * 0.6)
            const mist = focus * Math.max(0, 0.7 + clouds(2 * u, 1.4 * v)) * 8
            const j = 4 * (x + width * y)
            const light = grain * 4 + random() * 2 + mist
            sky.data[j] = 6 + light + (58 + warm * 35) * dust + 24 * cold
            sky.data[j + 1] = 7 + light + (74 + warm * 5) * dust + 39 * cold
            sky.data[j + 2] = 10 + light + mist * 0.5 + (112 - warm * 38) * dust + 70 * cold
            sky.data[j + 3] = 255
            if (random() < 0.003 * focus + 0.055 * dust + 0.019 * cold)
              dots.push([x, y, 0.38 + random() ** 6 * 1.45, 0.23 + random() * 0.6])
          }
        ctx.putImageData(sky, 0, 0)
        ctx.globalCompositeOperation = 'lighter'
        for (const [x, y, diameter, alpha] of dots) {
          if (Math.abs(x - width / 2) < 244 && Math.abs(y - height / 2 - 97) < 28) continue
          ctx.fillStyle = 'rgba(255,241,220,' + alpha + ')'
          ctx.fillRect(x, y, diameter, diameter)
        }
        for (const [u, v, size] of [
          [0.168, 0.226, 15],
          [0.093, 0.457, 6],
          [0.875, 0.16, 5],
          [0.776, 0.832, 12],
          [0.937, 0.556, 8],
          [0.284, 0.894, 5],
          [0.39, 0.136, 4],
        ]) {
          const x = u * width,
            y = v * height
          const glow = ctx.createRadialGradient(x, y, 0, x, y, size * 3.8)
          glow.addColorStop(0, '#fdf5e9')
          glow.addColorStop(0.065, '#a3c9ff70')
          glow.addColorStop(0.37, '#729bff16')
          glow.addColorStop(1, '#849bff00')
          ctx.fillStyle = glow
          ctx.fillRect(x - size * 4, y - size * 4, size * 8, size * 8)
          ctx.save()
          ctx.translate(x, y)
          ctx.scale(size, size)
          ctx.fillStyle = '#fdf4dcdd'
          ctx.fill(new Path2D('M0 -1 Q.05 -.05 .8 0 Q.05 .05 0 1 Q-.05 .05 -.8 0 Q-.05 -.05 0 -1'))
          ctx.restore()
        }
        ctx.globalCompositeOperation = 'source-over'
        ctx.save()
        ctx.translate(width / 2, height / 2 - 38)
        ctx.scale(0.738, 0.738)
        ctx.translate(-1112, -427)
        ctx.fillStyle = '#faecd7'
        for (const node of svg.querySelectorAll('g')) {
          ctx.save()
          ctx.transform(
            ...['a', 'b', 'c', 'd', 'e', 'f'].map((k) => node.transform.baseVal.consolidate().matrix[k]),
          )
          ctx.fill(new Path2D(node.querySelector(':scope>path').getAttribute('d')), 'evenodd')
          ctx.restore()
        }
        ctx.restore()
        ctx.font = '430 35px "Inter Variable"'
        ctx.letterSpacing = '-1.1px'
        ctx.textAlign = 'center'
        ctx.fillStyle = '#d7d5d2'
        ctx.fillText(line, width / 2, height / 2 + 108)
        cards.push(canvas.toDataURL('image/jpeg', 0.965).split(',')[1])
      }
      return { png, cards }
    },
    { icon, iconsOnly },
  )
  const decode = (s) => Buffer.from(s, 'base64')
  await writeFile('public/favicon.svg', icon + '\n')
  await writeFile('public/apple-touch-icon.png', decode(png[180]))
  // PNG entries in an ICO directory preserve each native-size raster.
  const sizes = [16, 32, 48]
  const header = Buffer.alloc(6 + sizes.length * 16)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(sizes.length, 4)
  let offset = header.length
  const frames = sizes.map((size, i) => {
    const frame = decode(png[size]),
      at = 6 + i * 16
    header[at] = header[at + 1] = size
    header.writeUInt16LE(1, at + 4)
    header.writeUInt16LE(32, at + 6)
    header.writeUInt32LE(frame.length, at + 8)
    header.writeUInt32LE(offset, at + 12)
    offset += frame.length
    return frame
  })
  await writeFile('public/favicon.ico', Buffer.concat([header, ...frames]))
  if (!iconsOnly) {
    await writeFile('public/leafset-social.jpg', decode(cards[0]))
    await writeFile('docs/readme/github-preview.jpg', decode(cards[1]))
  }
} finally {
  await browser?.close()
  await vite.close()
}
