import { setTimeout as delay } from 'node:timers/promises'
import { check, remote } from './providers.mjs'

const audioTypes = new Map([
  ['audio/webm', 'webm'],
  ['audio/mp4', 'mp4'],
  ['audio/ogg', 'ogg'],
  ['audio/wav', 'wav'],
])
const spoken = ['en', 'hi', 'ta', 'te', 'kn', 'ml', 'gu', 'mr', 'bn', 'pa', 'od']
const languages = [
  ...spoken,
  'as',
  'brx',
  'doi',
  'kok',
  'ks',
  'mai',
  'mni',
  'ne',
  'sa',
  'sat',
  'sd',
  'ur',
]
const valid = (code, allowed = languages) =>
  typeof code === 'string' && allowed.some((tag) => tag + '-IN' === code)
function bounded(text, max) {
  check(
    typeof text === 'string' && text.trim() && text.length <= max,
    'Choose a shorter, nonempty passage.',
  )
  return text.trim()
}

export function photoBytes(jpg) {
  check(
    typeof jpg === 'string' &&
      jpg.length <= 2800000 &&
      jpg.startsWith('/9j/') &&
      !/[^A-Za-z0-9+/=]/.test(jpg),
    'Choose a smaller JPEG image.',
  )
  const decoded = Buffer.from(jpg, 'base64')
  check(
    decoded.length > 16 &&
      decoded.at(-2) === 255 &&
      decoded.at(-1) === 217 &&
      decoded.toString('base64') === jpg,
    'Invalid image data.',
  )
  return decoded
}

// Only explicit tool inputs go upstream. No filenames, URLs, workspace state or editor history.
export async function sarvamTool(key, data, signal) {
  const { tool, language } = data
  const expiry = AbortSignal.timeout(85000)
  const stop = signal ? AbortSignal.any([signal, expiry]) : expiry
  const send = async (path, body) => {
    stop.throwIfAborted()
    const json = body && !(body instanceof FormData)
    return remote(
      'https://api.sarvam.ai' + path,
      {
        method: body ? 'POST' : 'GET',
        headers: { 'api-subscription-key': key, ...(json && { 'Content-Type': 'application/json' }) },
        body: json ? JSON.stringify(body) : body,
      },
      stop,
    )
  }
  if (tool === 'dictate' || tool === 'transcript') {
    const ext = audioTypes.get(data.mime)
    check(
      ext && typeof data.audio === 'string' && data.audio.length <= 2800000,
      'Record a short WebM, MP4, Ogg or WAV clip.',
    )
    const bytes = Buffer.from(data.audio, 'base64')
    check(bytes.length > 12 && bytes.toString('base64') === data.audio, 'Invalid recording.')
    check(language === 'auto' || valid(language), 'Choose a speech language.')
    const form = new FormData()
    form.append('file', new Blob([bytes], { type: data.mime }), 'clip.' + ext)
    if (language !== 'auto')
      form.set('language_code', tool === 'dictate' && language === 'od-IN' ? 'or-IN' : language)
    if (tool === 'transcript') form.set('model', 'saaras:v4')
    form.set('mode', tool === 'dictate' ? 'codemix' : 'verbatim')
    const res = await send(tool === 'dictate' ? '/v2/dictate' : '/speech-to-text', form)
    const text = tool === 'dictate' ? res.text || res.transcript : res.transcript
    check(
      typeof text === 'string' && text.trim() && text.length <= 15000,
      'No usable speech detected. Try a shorter recording.',
    )
    return { text: text.trim() }
  }
  if (tool === 'speak') {
    check(valid(language, spoken), 'Choose a supported read-aloud language.')
    const res = await send('/text-to-speech', {
      text: bounded(data.text, 2000),
      language_code: language,
      model: 'bulbul:v4-flash',
      output_audio_codec: 'mp3',
    })
    const audio = res.audios?.[0]
    check(
      typeof audio === 'string' &&
        audio.length > 12 &&
        Buffer.from(audio, 'base64').toString('base64') === audio,
      'No playable audio returned.',
    )
    return { audio }
  }
  if (tool === 'translate') {
    check(
      valid(data.source) && valid(language) && language !== data.source,
      'Choose different source and target languages.',
    )
    const res = await send('/translate', {
      input: bounded(data.text, 2000),
      source_language_code: data.source,
      target_language_code: language,
      model: 'sarvam-translate:v1',
    })
    return { text: bounded(res.translated_text, 30000) }
  }
  check(tool === 'parse', 'Unknown Sarvam tool.')
  check(valid(language) || language === 'indic', 'Choose a document language.')
  const form = new FormData()
  form.append('file', new Blob([photoBytes(data.jpeg)], { type: 'image/jpeg' }), 'page.jpg')
  form.set('language', language)
  form.set('output_format', 'json')
  form.set('content_type', 'mixed')
  const created = await send('/doc-ai/v1/job/parse', form)
  check(
    typeof created.job_id === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(created.job_id),
    'Invalid document job.',
  )
  const job = '/doc-ai/v1/job/' + created.job_id
  let status = created.status
  for (
    let attempt = 0;
    attempt < 34 &&
    ['pending', 'queued', 'running', 'processing', 'in_progress', 'accepted'].includes(status);
    attempt++
  ) {
    await delay(Math.min(2400, 600 + attempt * 300), undefined, { signal: stop })
    status = (await send(job + '/status')).status
  }
  check(
    status === 'completed',
    'Document processing did not finish. Check Sarvam history before trying again.',
  )
  const result = await send(job + '/results')
  const doc = result.documents?.[0]
  check(
    !doc?.partial &&
      Array.isArray(doc?.pages) &&
      doc.pages.length === 1 &&
      Array.isArray(doc.pages[0].blocks),
    'Sarvam returned an incomplete page.',
  )
  const text = doc.pages[0].blocks
    .map((b) => (typeof b?.text === 'string' ? b.text.trim() : ''))
    .filter(Boolean)
    .join('\n\n')
  check(text && text.length <= 30000, 'No usable text returned. Try a clearer crop.')
  return { text }
}
