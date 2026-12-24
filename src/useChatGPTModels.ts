import { useEffect, useState } from 'react'
import { api } from './changes'
import { demo } from './mode'
import { supportedEffort, type Model } from './routing'

const preferenceKey = 'leafsetChatGPTModel'
type Selection = { slug: string; effort?: string }

function savedSelection(): Selection {
  if (demo) return { slug: '' }
  try {
    const saved = JSON.parse(localStorage.getItem(preferenceKey) ?? '{}')
    if (typeof saved.slug === 'string')
      return { slug: saved.slug, effort: typeof saved.effort === 'string' ? saved.effort : undefined }
  } catch {
    // Models can still be selected with storage blocked.
  }
  return { slug: '' }
}

export function useChatGPTModels(enabled: boolean) {
  const [models, catalog] = useState<Model[]>([])
  const [choice, choose] = useState(savedSelection)
  const [reloadId, reload] = useState(0)
  const [loading, loadingModels] = useState(false)
  const [catalogError, modelError] = useState('')

  useEffect(() => {
    if (!enabled) {
      catalog([])
      modelError('')
      loadingModels(false)
      return
    }
    let active: AbortController | undefined
    async function refresh() {
      if (active) return
      const controller = new AbortController()
      active = controller
      loadingModels(true)
      modelError('')
      try {
        const { models }: { models: Model[] } = await api('models', {}, controller.signal)
        if (controller.signal.aborted) return
        if (!models?.length) {
          catalog([])
          modelError('This ChatGPT account has no available models.')
          return
        }
        catalog(models)
        // A temporary catalog omission must never change the selected model.
        choose((old) => (old.slug ? old : { slug: models[0].slug }))
      } catch (error) {
        if (!controller.signal.aborted) modelError((error as Error).message)
      } finally {
        active = undefined
        if (!controller.signal.aborted) loadingModels(false)
      }
    }
    void refresh()
    if (demo) return () => active?.abort()
    const interval = window.setInterval(() => {
      if (!document.hidden) void refresh()
    }, 180000)
    window.addEventListener('focus', refresh)
    return () => {
      active?.abort()
      window.clearInterval(interval)
      window.removeEventListener('focus', refresh)
    }
  }, [enabled, reloadId])

  const model = enabled ? models.find((m) => m.slug === choice.slug) : undefined
  const effort =
    model?.slug === choice.slug ? supportedEffort(model.reasoningEfforts, choice.effort) : undefined
  useEffect(() => {
    if (!model || demo) return
    try {
      localStorage.setItem(preferenceKey, JSON.stringify({ slug: model.slug, effort }))
    } catch {
      // Retain the choice in memory.
    }
  }, [model, effort])

  return {
    models: enabled ? models : [],
    model,
    effort,
    loading,
    catalogError:
      catalogError ||
      (enabled && models.length && !model
        ? 'Your saved model is unavailable. Refresh the list or select a model to continue.'
        : ''),
    refreshModels: () => reload((n) => n + 1),
    select: (slug: string) => {
      if (models.some((m) => m.slug === slug)) choose((old) => (old.slug === slug ? old : { slug }))
    },
    selectChatGPTEffort: (effort?: string) => {
      if (model) choose({ slug: model.slug, effort: supportedEffort(model.reasoningEfforts, effort) })
    },
  }
}
