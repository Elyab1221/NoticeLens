'use client'
import { useEffect, useRef, useState } from 'react'
import { gemini } from '@/lib/ai/client'
import type { Result, RequestData } from '@/lib/ai/schemas'
import { detect } from '@/lib/analysis'
import { keyOf, type Language, type Notice, type T } from '@/lib/types'

export type Operation =
  | { action: 'analyze' }
  | { action: 'translate'; text: string; page?: number }
  | { action: 'ask'; question: string }
type Answer = { answer: string; sources: { quote: string; page: number }[] }

type Job = {
  action: Operation['action']
  question?: string
  status: 'waiting' | 'ready' | 'failed'
  answer?: Answer
  error?: string
}

// A route change only closes the reader. Requests end on completion, explicit
// cancellation, removal of the notice or closing the app.
export function useNoticeRequests(
  currentId: string | undefined,
  language: Language,
  apiKey: string,
  t: T,
  update: (notice: Notice) => Promise<boolean>,
) {
  const controllers = useRef(new Map<string, AbortController>())
  const [jobs, setJobs] = useState(new Map<string, Job>())
  function setJob(id: string, job?: Job) {
    setJobs((existing) => {
      if (!job && !existing.has(id)) return existing
      const next = new Map(existing)
      if (job) next.set(id, job)
      else next.delete(id)
      return next
    })
  }
  function stop(id: string) {
    controllers.current.get(id)?.abort()
    controllers.current.delete(id)
    setJob(id)
  }
  useEffect(() => {
    const active = controllers.current
    return () => {
      for (const controller of active.values()) controller.abort()
      active.clear()
    }
  }, [])
  useEffect(() => {
    // A long translation may require multiple calls. Clearing or replacing
    // the credential must also prevent later chunks from using it.
    return () => {
      if (apiKey) for (const id of controllers.current.keys()) stop(id)
    }
  }, [apiKey])
  useEffect(() => {
    // Discard a viewed reply on exit. Q&A never goes into persistent storage.
    return () => {
      if (currentId && !controllers.current.has(currentId)) setJob(currentId)
    }
  }, [currentId])
  async function run(n: Notice, action: Operation) {
    const id = n.id
    if (controllers.current.has(id) || id === 'example') return
    const control = new AbortController()
    controllers.current.set(id, control)
    const { signal } = control
    const detail = {
      action: action.action,
      question: action.action === 'ask' ? action.question : undefined,
    }
    setJob(id, { ...detail, status: 'waiting' })
    const call = <R>(data: RequestData) => gemini<R>(data, apiKey, t, signal)
    const pages = n.pages.map((p) => p.text)
    const apply = async (notice: Notice) => {
      if (!(await update(notice)))
        throw Error(
          t(
            'Could not save these results. Check your device storage.',
            'ውጤቱን ማስቀመጥ አልተቻለም። የመሣሪያውን ማከማቻ ያረጋግጡ።',
          ),
        )
    }
    let answer: Answer | undefined
    try {
      if (!apiKey) {
        const response = await fetch('/api/gemini', { cache: 'no-store', signal })
        if (!response.ok)
          throw Error(t('Cannot check the provider. Reconnect and try again.', 'ግንኙነቱን ያረጋግጡ።'))
        const info = await response.json()
        if (!info.configured)
          throw Error(
            t(
              'No Gemini key configured. Your text stayed on this device. Add a key to try again.',
              'የGemini ቁልፍ የለም። ጽሑፉ አልተላከም። ቁልፍ ያስገቡና እንደገና ይሞክሩ።',
            ),
          )
      }
      if (action.action === 'analyze') {
        const result = await call<Result>({ action: 'analyze', pages, language })
        const warnings = [...(n.warnings || []), ...result.missing]
        if (result.dropped)
          warnings.push(
            t(
              'Some AI findings had no exact match and were omitted.',
              'አንዳንድ የAI ውጤቶች ከምንጩ ጋር ስላልተዛመዱ ተወግደዋል።',
            ),
          )
        const facts = [...result.facts]
        for (const f of n.facts)
          if (!facts.some((a) => a.kind === f.kind && keyOf(a) === keyOf(f) && a.value === f.value))
            facts.push(f)
        if (!signal.aborted)
          await apply({
            ...n,
            summary: result.summary,
            explanation: result.explanation,
            provider: 'Gemini',
            title: result.title || n.title,
            category: result.category,
            facts,
            warnings,
            omitted: result.dropped,
          })
      } else if (action.action === 'translate') {
        const target = detect(action.text) === 'am' ? 'en' : 'am'
        const parts: string[] = []
        let rest = action.text
        while (rest.length > 12000) {
          const at = rest.lastIndexOf(' ', 11500)
          if (at < 5000)
            throw Error(t('This passage is too long to translate safely.', 'ጽሑፉ ለትርጉም በጣም ረጅም ነው።'))
          parts.push(rest.slice(0, at))
          rest = rest.slice(at + 1)
        }
        parts.push(rest)
        const output: string[] = []
        for (const text of parts)
          output.push(
            (await call<{ translated: string }>({ action: 'translate', text, target })).translated,
          )
        if (!signal.aborted)
          await apply({
            ...n,
            translations: [
              ...n.translations,
              { original: action.text, translated: output.join(' '), target, page: action.page },
            ],
          })
      } else {
        answer = await call<Answer>({
          action: 'ask',
          question: action.question,
          pages,
          language,
        })
      }
      if (!signal.aborted) setJob(id, { ...detail, status: 'ready', answer })
    } catch (e) {
      if (!signal.aborted)
        setJob(id, {
          ...detail,
          status: 'failed',
          error:
            e instanceof TypeError
              ? t('Connection failed. Try again when online.', 'ግንኙነት አልተገኘም።')
              : (e as Error).message,
        })
    } finally {
      if (controllers.current.get(id) === control) controllers.current.delete(id)
    }
  }
  return { jobs, stop, run }
}
export type NoticeRequests = ReturnType<typeof useNoticeRequests>
