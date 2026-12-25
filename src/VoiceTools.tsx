import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AudioLines, Mic, Square, Volume2, Languages, RotateCcw } from 'lucide-react'
import { Modal } from './Library'
import { api } from './changes'
import { demo } from './mode'
import { connectionLabel, type Link } from './routing'
import { refreshConnectionStatus } from './Connections'
import './voice.css'

const languages = {
  en: 'English',
  hi: 'Hindi',
  ta: 'Tamil',
  te: 'Telugu',
  kn: 'Kannada',
  ml: 'Malayalam',
  gu: 'Gujarati',
  mr: 'Marathi',
  bn: 'Bengali',
  pa: 'Punjabi',
  od: 'Odia',
  as: 'Assamese',
  brx: 'Bodo',
  doi: 'Dogri',
  kok: 'Konkani',
  ks: 'Kashmiri',
  mai: 'Maithili',
  mni: 'Manipuri',
  ne: 'Nepali',
  sa: 'Sanskrit',
  sat: 'Santali',
  sd: 'Sindhi',
  ur: 'Urdu',
}
export function LanguageOptions({ speech = false }: { speech?: boolean }) {
  return (
    <>
      {Object.entries(languages)
        .filter(
          ([code]) =>
            !speech || ['en', 'hi', 'ta', 'te', 'kn', 'ml', 'gu', 'mr', 'bn', 'pa', 'od'].includes(code),
        )
        .map(([code, name]) => (
          <option key={code} value={code + '-IN'}>
            {name}
          </option>
        ))}
    </>
  )
}

type Props = {
  links: Link[]
  disabled: boolean
  connect: () => void
  selection: () => string
  draft: string
  append: (text: string) => void
}
export function VoiceTools(props: Props) {
  const [open, show] = useState(false)
  const link = props.links.find((l) => l.provider === 'Sarvam' && connectionLabel(l) === 'Connected')
  return (
    <>
      <button
        aria-label="Dictate a message"
        title="Dictate, read aloud or translate"
        disabled={props.disabled}
        onClick={() => show(true)}
      >
        <Mic />
      </button>
      {open &&
        createPortal(
          <Modal title="Voice & language" close={() => show(false)}>
            {demo || !link ? (
              <div className="connectStack">
                <p>
                  Connect a speech model to dictate messages, hear a passage or translate selected text.
                  Your writing model stays the same.
                </p>
                {demo ? (
                  <small>
                    Open local Leafset to use your own Sarvam key. Microphone access is off in this
                    preview.
                  </small>
                ) : (
                  <button className="primary" onClick={props.connect}>
                    <Mic />
                    Connect Sarvam
                  </button>
                )}
              </div>
            ) : (
              <VoiceSession
                {...props}
                key={link.credential}
                credential={link.credential}
                close={() => show(false)}
              />
            )}
          </Modal>,
          document.body,
        )}
    </>
  )
}

function Player({ clip }: { clip: Blob }) {
  const [url, set] = useState('')
  useEffect(() => {
    const url = URL.createObjectURL(clip)
    set(url)
    return () => URL.revokeObjectURL(url)
  }, [clip])
  return url ? <audio controls src={url} aria-label="Play audio" /> : null
}
function encode(clip: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1])
    reader.onerror = () => reject(Error('Could not read the recording.'))
    reader.readAsDataURL(clip)
  })
}

function VoiceSession({
  credential,
  selection,
  append,
  draft,
  close,
}: Props & { credential: string; close: () => void }) {
  const [tool, choose] = useState('dictate')
  const [lang, language] = useState('auto')
  const [source, from] = useState('en-IN')
  const [text, write] = useState(() => selection() || draft)
  const [result, review] = useState<string>()
  const [clip, saveClip] = useState<Blob>()
  const [spoken, play] = useState<Blob>()
  const [phase, setPhase] = useState<'idle' | 'requesting' | 'recording' | 'stopping' | 'sending'>(
    'idle',
  )
  const [seconds, tick] = useState(0)
  const [error, fail] = useState('')
  const running = useRef<MediaRecorder | null>(null)
  const active = useRef<AbortController | null>(null)
  const voice = tool === 'dictate' || tool === 'transcript'
  const busy = phase !== 'idle'
  function stop() {
    const recorder = running.current
    if (!recorder || recorder.state === 'inactive') return
    setPhase('stopping')
    recorder.stop()
    recorder.stream.getTracks().forEach((t) => t.stop())
  }
  useEffect(() => {
    function cancel() {
      active.current?.abort()
      const recorder = running.current
      running.current = null
      if (recorder) {
        if (recorder.state !== 'inactive') recorder.stop()
        recorder.stream.getTracks().forEach((t) => t.stop())
      }
    }
    function hide() {
      if (document.hidden) stop()
    }
    document.addEventListener('visibilitychange', hide)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      cancel()
    }
  }, [])
  useEffect(() => {
    if (phase !== 'recording') return
    const start = performance.now()
    const timer = setInterval(() => tick(Math.floor((performance.now() - start) / 1000)), 250)
    const deadline = setTimeout(stop, 28000)
    return () => {
      clearInterval(timer)
      clearTimeout(deadline)
    }
  }, [phase])
  async function record() {
    fail('')
    tick(0)
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      fail('Use a browser with microphone support on localhost or HTTPS.')
      return
    }
    const controller = (active.current = new AbortController())
    let stream: MediaStream | undefined
    try {
      setPhase('requesting')
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      controller.signal.throwIfAborted()
      if (document.hidden) throw Error('Return to Leafset to record.')
      const format = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/webm'].find(
        (v) => MediaRecorder.isTypeSupported(v),
      )
      if (!format) throw Error('This browser cannot record a supported audio format.')
      const recorder = new MediaRecorder(stream, { mimeType: format, audioBitsPerSecond: 64000 })
      running.current = recorder
      const chunks: Blob[] = []
      recorder.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data)
      }
      recorder.onerror = () => {
        fail('Recording interrupted. Try again.')
        stop()
      }
      recorder.onstop = () => {
        recorder.stream.getTracks().forEach((t) => t.stop())
        if (controller.signal.aborted) return
        running.current = null
        const blob = new Blob(chunks, { type: format.split(';')[0] })
        if (blob.size > 12 && blob.size <= 2100000) saveClip(blob)
        else fail('The clip is empty or too large. Try a shorter recording.')
        setPhase('idle')
      }
      recorder.start()
      setPhase('recording')
    } catch (e) {
      stream?.getTracks().forEach((t) => t.stop())
      if (!controller.signal.aborted) {
        setPhase('idle')
        fail(
          e instanceof DOMException
            ? 'Could not access your microphone. Check device and browser permissions.'
            : (e as Error).message,
        )
      }
    }
  }
  async function send() {
    const controller = (active.current = new AbortController())
    setPhase('sending')
    fail('')
    review(undefined)
    play(undefined)
    try {
      const payload = voice && clip ? { audio: await encode(clip), mime: clip.type } : { text, source }
      controller.signal.throwIfAborted()
      const res = await api(
        'sarvam-tool',
        { credential, tool, language: lang, confirm: true, ...payload },
        controller.signal,
      )
      controller.signal.throwIfAborted()
      if (tool === 'speak') {
        const bytes = Uint8Array.from(atob(res.audio), (c) => c.charCodeAt(0))
        play(new Blob([bytes], { type: 'audio/mpeg' }))
      } else review(res.text)
    } catch (e) {
      if (!controller.signal.aborted) fail((e as Error).message)
    } finally {
      if (!controller.signal.aborted) setPhase('idle')
      refreshConnectionStatus()
    }
  }
  const tooLong = draft.length + (result?.length ?? 0) + (draft ? 1 : 0) > 15000
  function change(next: string) {
    if (next === tool) return
    if (!['dictate', 'transcript'].includes(next)) saveClip(undefined)
    choose(next)
    fail('')
    review(undefined)
    play(undefined)
    language(
      next === 'translate'
        ? source === 'hi-IN'
          ? 'en-IN'
          : 'hi-IN'
        : next === 'speak'
          ? 'en-IN'
          : 'auto',
    )
  }
  return (
    <div className="connectStack voiceTools">
      <div className="voiceModes" role="group" aria-label="Sarvam tools">
        <button
          disabled={busy}
          aria-pressed={voice}
          onClick={() => {
            if (!voice) change('dictate')
          }}
        >
          <Mic />
          Dictate
        </button>
        <button disabled={busy} aria-pressed={tool === 'speak'} onClick={() => change('speak')}>
          <Volume2 />
          Read aloud
        </button>
        <button disabled={busy} aria-pressed={tool === 'translate'} onClick={() => change('translate')}>
          <Languages />
          Translate
        </button>
      </div>
      <div className="voiceFields">
        {voice ? (
          <label>
            Speech model
            <select value={tool} disabled={busy} onChange={(e) => change(e.target.value)}>
              <option value="dictate">Dictate · polished</option>
              <option value="transcript">Saaras v4 · verbatim</option>
            </select>
          </label>
        ) : tool === 'translate' ? (
          <label>
            From
            <select
              disabled={busy}
              value={source}
              onChange={(e) => {
                from(e.target.value)
                review(undefined)
              }}
            >
              <LanguageOptions />
            </select>
          </label>
        ) : null}
        <label>
          {tool === 'translate' ? 'To' : 'Language'}
          <select
            disabled={busy}
            value={lang}
            onChange={(e) => {
              language(e.target.value)
              review(undefined)
              play(undefined)
            }}
          >
            {voice && <option value="auto">Auto-detect</option>}
            <LanguageOptions speech={tool === 'speak'} />
          </select>
        </label>
      </div>
      {voice ? (
        <>
          {clip ? (
            <div className="row">
              <Player clip={clip} />
              <button
                disabled={busy}
                title="Discard recording"
                aria-label="Discard recording"
                onClick={() => {
                  saveClip(undefined)
                  review(undefined)
                  fail('')
                }}
              >
                <RotateCcw />
              </button>
            </div>
          ) : (
            <button
              disabled={busy && phase !== 'recording'}
              className="outline capture"
              onClick={phase === 'recording' ? stop : record}
            >
              {phase === 'recording' ? (
                <>
                  <Square />
                  Stop recording · 0:{String(seconds).padStart(2, '0')}
                </>
              ) : phase === 'requesting' ? (
                'Waiting for permission…'
              ) : phase === 'stopping' ? (
                'Finishing…'
              ) : (
                <>
                  <Mic />
                  Start recording
                </>
              )}
            </button>
          )}
          <small>
            Record up to 28 seconds. Only the clip you submit goes to Sarvam. Review the text before
            adding it to chat.
          </small>
        </>
      ) : (
        <>
          <label>
            Passage
            <textarea
              rows={4}
              disabled={busy}
              value={text}
              placeholder="Paste a passage or select text in the editor first…"
              onChange={(e) => {
                write(e.target.value)
                review(undefined)
                play(undefined)
              }}
            />
          </label>
          <small>
            {text.length.toLocaleString()} / 2,000 characters ·{' '}
            {tool === 'speak' ? 'Bulbul v4 Flash' : 'Sarvam Translate'} receives only this passage.
          </small>
        </>
      )}
      {(!voice || clip) && result === undefined && !spoken && (
        <button
          className="primary"
          disabled={
            busy ||
            (!voice && (!text.trim() || text.length > 2000)) ||
            (tool === 'translate' && source === lang)
          }
          onClick={send}
        >
          <AudioLines />
          {phase === 'sending'
            ? 'Working…'
            : voice
              ? 'Transcribe with Sarvam'
              : tool === 'speak'
                ? 'Generate audio'
                : 'Translate passage'}
        </button>
      )}
      {tool === 'translate' && source === lang && <small>Choose two different languages.</small>}
      {spoken && <Player clip={spoken} />}
      {result !== undefined && (
        <>
          <label>
            {voice ? 'Transcript' : 'Translation'}
            <textarea
              aria-label={voice ? 'Transcript' : 'Translation'}
              rows={4}
              value={result}
              onChange={(e) => review(e.target.value)}
            />
          </label>
          {tooLong && <small>Shorten the text to fit the message.</small>}
          <button
            className="primary"
            disabled={tooLong || !result.trim()}
            onClick={() => {
              append(result.trim())
              close()
            }}
          >
            Add to message
          </button>
        </>
      )}
      {error && <small role="alert">{error}</small>}
    </div>
  )
}
