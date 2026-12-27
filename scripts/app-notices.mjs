import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')
const read = async (path) => (await readFile(join(root, path), 'utf8')).replaceAll('\r\n', '\n')

// Keep this explicit so a stray file in the checkout cannot enter a release.
const compilerLicenses = [
  'Biber-2.22',
  'Perl-5.38.2-Artistic',
  'Emscripten-5.0.4',
  'Expat-2.5.0',
  'Fontconfig-2.13.96',
  'libxml2-2.9.14',
  'LPPL-1.3c',
  'GPL-1.0',
  'GPL-2.0',
  'GPL-3.0',
  'LGPL-2.1',
  'LGPL-3.0',
]

async function packageNotices() {
  const { packages } = JSON.parse(await read('package-lock.json'))
  const notices = []
  for (const path of Object.keys(packages).sort()) {
    const entry = packages[path]
    // The web build excludes development tools and platform-specific optional binaries.
    if (!path || entry.dev || entry.optional) continue
    const pkg = JSON.parse(await read(`${path}/package.json`))
    if (pkg.version !== entry.version) throw Error(`Run npm ci to install ${path}@${entry.version}`)
    const files = (await readdir(join(root, path)))
      .filter((file) => /^(licen[cs]e|copying|notice)(\.(txt|md))?$/i.test(file))
      .sort()
    if (!files.length) throw Error(`Missing license for ${path}`)
    const texts = await Promise.all(files.map((file) => read(`${path}/${file}`)))
    notices.push(`${pkg.name}@${pkg.version} — ${entry.license}\n\n${texts.join('\n')}`)
  }
  return notices
}

export async function writeAppNotices(output = join(root, '.cache/app-web')) {
  const pkg = JSON.parse(await read('package.json'))
  const version = process.env.LEAFSET_VERSION || pkg.version
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw Error('Invalid Leafset release version')
  const repo = 'https://github.com/aryan-astra/Leafset'
  const guide = (await read('docs/app-notices.md')).split('## Preparing a release')[0]
  const upstream = (await read('docs/busytex-source.txt')).split('Upstream NOTICE\n')[1]
  if (!upstream || !guide.includes(`TeXlyre-BusyTeX ${pkg.dependencies['texlyre-busytex']}`))
    throw Error('Update the app compiler source guide and upstream NOTICE')
  const sources = [
    `Leafset ${version} — AGPL-3.0-only\nSource and build instructions: ${repo}/tree/v${version}`,
    guide.replace('(../LICENSE)', `(${repo}/blob/v${version}/LICENSE)`).trimEnd(),
    'Upstream NOTICE\n' + upstream,
  ].join('\n\n')
  const agpl = await read('LICENSE')
  const texlive = await read('docs/texlive-licenses.txt')
  const notices = [
    sources,
    texlive,
    ...(await Promise.all(
      compilerLicenses.map(async (name) => `${name}\n\n${await read(`docs/licenses/${name}.txt`)}`),
    )),
    'Web dependencies and fonts',
    'PDF.js — Copyright 2024 Mozilla Foundation. See the Apache License under pdfjs-dist.',
    'KaTeX fonts — Copyright (c) 2009-2010 Design Science, Inc.\n' +
      'Copyright (c) 2014-2018 Khan Academy. SIL Open Font License 1.1 (see below).\n' +
      'Reserved Font Names: KaTeX_AMS, KaTeX_Caligraphic, KaTeX_Fraktur, KaTeX_Main,\n' +
      'KaTeX_Math, KaTeX_SansSerif, KaTeX_Script, KaTeX_Size1, KaTeX_Size2,\n' +
      'KaTeX_Size3, KaTeX_Size4, KaTeX_Typewriter.',
    ...(await packageNotices()),
  ]
  const core = join(output, 'core/busytex')
  await mkdir(core, { recursive: true })
  await writeFile(join(core, 'SOURCES.txt'), sources)
  await writeFile(join(core, 'LICENSE-AGPL.txt'), agpl)
  await writeFile(join(core, 'LICENSE-TeXLive.txt'), texlive)
  await writeFile(join(output, 'THIRD-PARTY-NOTICES.txt'), notices.join('\n\n'))
}

if (import.meta.main) await writeAppNotices()
