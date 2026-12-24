'use client'
import { useEffect, useRef, useState } from 'react'
import { KeyRound, Plug, ShieldCheck } from 'lucide-react'
import { gemini } from '@/lib/ai/client'
import { ErrorState, useLanguage } from './common'
import { Button } from './ui/button'
import { Dialog } from './ui/dialog'

export type GeminiAccess = {
  online: boolean
  apiKey: string
  setKey: (value: string) => void
}

export function GeminiKeyButton(props: GeminiAccess) {
  const { t } = useLanguage()
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  function close() {
    setOpen(false)
    requestAnimationFrame(() => trigger.current?.focus())
  }
  return (
    <>
      <Button
        ref={trigger}
        type="button"
        variant="link"
        size="sm"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <KeyRound />
        {props.apiKey
          ? t('Personal key active · Manage', 'የግል ቁልፍ ገቢር ነው · ያስተዳድሩ')
          : t('Use my Gemini API key', 'የግል Gemini API ቁልፍ ይጠቀሙ')}
      </Button>
      <Dialog
        open={open}
        onClose={close}
        title={t('Personal Gemini API key', 'የግል Gemini API ቁልፍ')}
        description={t(
          'Use your own Gemini quota for analysis, translation and questions. You still choose when to send text.',
          'ለትንታኔ፣ ለትርጉም እና ለጥያቄዎች የራስዎን የGemini ኮታ ይጠቀሙ። ጽሑፍ መቼ እንደሚልኩ እርስዎ ይወስናሉ።',
        )}
        close={t('Close', 'ዝጋ')}
      >
        <GeminiKeyForm {...props} onDone={close} />
      </Dialog>
    </>
  )
}

export function GeminiKeyForm({
  apiKey,
  online,
  setKey,
  onDone,
  serverConfigured,
}: GeminiAccess & { onDone?: () => void; serverConfigured?: boolean }) {
  const { t } = useLanguage()
  // Never copy an activated credential back into an input.
  const [candidate, input] = useState('')
  const [error, failed] = useState('')
  const [testing, start] = useState(false)
  const [result, status] = useState('')
  const operation = useRef<AbortController | null>(null)
  useEffect(() => () => operation.current?.abort(), [])
  const secure = typeof window !== 'undefined' && window.isSecureContext
  const key = candidate.trim()
  const canTest = online && !testing && !!(key || apiKey || serverConfigured)
  async function test() {
    if (!canTest || operation.current) return
    const controller = new AbortController()
    operation.current = controller
    failed('')
    start(true)
    status('')
    try {
      const response = await gemini<{ ok: boolean; model: string }>(
        { action: 'test' },
        key || apiKey,
        t,
        controller.signal,
      )
      if (controller.signal.aborted) return
      if (response.ok !== true || !response.model)
        throw Error(t('Gemini could not verify this model.', 'ሞዴሉ አልተረጋገጠም።'))
      if (key) setKey(key)
      input('')
      status(t('Connected to ', 'ተገናኝቷል ') + response.model)
    } catch (e) {
      if (!controller.signal.aborted) failed((e as Error).message)
    } finally {
      operation.current = null
      if (!controller.signal.aborted) start(false)
    }
  }
  return (
    <div className="key-form">
      {apiKey && (
        <p className="note active-key">
          <ShieldCheck />
          {t('Using a personal key in this tab.', 'በዚህ ትር የግል ቁልፍ እየተጠቀሙ ነው።')}
        </p>
      )}
      <label className="field">
        {apiKey
          ? t('Replace key (optional)', 'ቁልፍ ይቀይሩ (በፍላጎት)')
          : t('Gemini API key for this tab', 'ለዚህ ትር የGemini API ቁልፍ')}
        <input
          type="password"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={256}
          disabled={testing || !secure}
          value={candidate}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault()
              void test()
            }
          }}
          onChange={(e) => {
            input(e.target.value)
            status('')
            failed('')
          }}
        />
        {!secure && (
          <small>
            {t(
              'Open NoticeLens on HTTPS or localhost before entering a personal key.',
              'የግል ቁልፍ ከማስገባትዎ በፊት NoticeLensን በHTTPS ወይም በlocalhost ይክፈቱ።',
            )}
          </small>
        )}
        <small>
          {t(
            'Testing sends the key through NoticeLens to Google without a document. The verified key stays in memory until you clear it, reload or close this tab.',
            'ፍተሻው ቁልፉን ብቻ በNoticeLens አገልጋይ በኩል ወደ Google ይልካል። ከተረጋገጠ በኋላ እስኪሰርዙት፣ ገጹን ዳግም እስኪከፍቱ ወይም ትሩን እስኪዘጉ ድረስ ይሠራል።',
          )}
        </small>
        <small>
          {t(
            'Gemini limits apply per project. Using your own project can help with shared limits. It won’t speed up local scanning or guarantee a faster response.',
            'የግል ቁልፍ የጋራ ኮታ ገደብ ሲደረስ ሊረዳ ይችላል። በመሣሪያዎ ላይ ማንበብን አያፋጥንም፤ ፈጣን የAI መልስም ዋስትና የለውም።',
          )}
        </small>
      </label>
      {!online && (
        <p className="note">
          {t('Connect to the internet to test a key.', 'ቁልፍ ለመፈተሽ በይነመረብ ያገናኙ።')}
        </p>
      )}
      {error && <ErrorState>{error}</ErrorState>}
      <p className="key-result" role="status">
        {result}
      </p>
      <div className="buttons">
        <Button type="button" disabled={!canTest} onClick={test}>
          <Plug />
          {testing
            ? t('Testing…', 'በመፈተሽ ላይ…')
            : !key && !apiKey && serverConfigured
              ? t('Test server connection', 'የአገልጋዩን ግንኙነት ፈትሽ')
              : t('Test connection', 'ግንኙነት ፈትሽ')}
        </Button>
        {(apiKey || candidate) && (
          <Button
            type="button"
            variant="outline"
            disabled={testing}
            onClick={() => {
              setKey('')
              input('')
              status(t('Session key cleared.', 'ቁልፉ ተወግዷል።'))
              failed('')
            }}
          >
            {t('Clear key', 'ቁልፉን አስወግድ')}
          </Button>
        )}
        {onDone && (
          <Button type="button" variant="ghost" onClick={onDone}>
            {testing || key ? t('Cancel', 'ተው') : t('Done', 'ጨርስ')}
          </Button>
        )}
      </div>
    </div>
  )
}
