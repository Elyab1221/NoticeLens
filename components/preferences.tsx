'use client'
import { useEffect, useState } from 'react'
import { HardDrive, ShieldCheck, Plug, Download } from 'lucide-react'
import { useLanguage, LanguageSwitcher, ErrorState } from './common'
import { Button } from './ui/button'
import { setSetting, bytesOf, readableBytes } from '@/lib/database'
import { gemini } from '@/lib/ai/client'
import type { Notice } from '@/lib/types'
type SettingsProps = {
  name: string
  setName: (s: string) => void
  online: boolean
  apiKey: string
  setKey: (s: string) => void
  items: Notice[]
  ready: boolean
}
export function Settings({ name, setName, online, apiKey, setKey, items, ready }: SettingsProps) {
  const { t } = useLanguage()
  const [key, input] = useState(apiKey)
  const [edit, change] = useState(name)
  const [info, show] = useState<{ model: string; configured: boolean }>()
  const [error, failed] = useState('')
  const [testing, start] = useState(false)
  const [result, status] = useState('')
  const [local, message] = useState('')
  const [install, setInstall] = useState('')
  useEffect(() => {
    if (online)
      fetch('/api/gemini', { cache: 'no-store' })
        .then((r) => r.json())
        .then(show)
        .catch(() => show(undefined))
  }, [online])
  async function test() {
    failed('')
    start(true)
    status('')
    try {
      const response = await gemini<{ ok: boolean; model: string }>(
        { action: 'test' },
        key.trim(),
        t,
      )
      if (!response.ok) throw Error(t('Gemini could not verify this model.', 'ሞዴሉ አልተረጋገጠም።'))
      setKey(key.trim())
      status(t('Connected to ', 'ተገናኝቷል ') + response.model)
    } catch (e) {
      failed((e as Error).message)
    } finally {
      start(false)
    }
  }
  return (
    <div className="container-page settings">
      <header className="page-title">
        <h1>{t('Settings', 'ቅንብሮች')}</h1>
        <p>{t('Preferences apply to this browser only.', 'ቅንብሮች ለዚህ አሳሽ ብቻ ናቸው።')}</p>
      </header>
      <section>
        <h2>{t('Your workspace', 'የሥራ ቦታዎ')}</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const ok = setSetting('name', edit.trim())
            setName(edit.trim())
            message(
              ok
                ? t('Preference saved.', 'ተቀምጧል።')
                : t('Available for this session only.', 'ለዚህ ጊዜ ብቻ።'),
            )
          }}
        >
          <label className="field">
            {t('First name (optional)', 'ስም (በፍላጎት)')}
            <input
              autoComplete="off"
              maxLength={48}
              value={edit}
              onChange={(e) => {
                change(e.target.value)
                message('')
              }}
            />
          </label>
          <div className="buttons">
            <LanguageSwitcher />
            <Button variant="outline" type="submit">
              {t('Save preferences', 'ምርጫዎችን ያስቀምጡ')}
            </Button>
          </div>
          <p role="status">{local}</p>
        </form>
      </section>
      <section>
        <h2>Google Gemini</h2>
        <p>
          {t(
            'Reading and finding passages runs locally. Only the text you choose to analyze, translate or ask about is sent through the NoticeLens server to Google. Google’s terms and data policies apply. Avoid sending confidential information.',
            'ጽሑፍ በመሣሪያዎ ላይ ይነበባል። ለትንታኔ፣ ለትርጉም ወይም ለጥያቄ የመረጡት ጽሑፍ ብቻ በNoticeLens አገልጋይ በኩል ወደ Google ይላካል። የGoogle የውሂብ ፖሊሲ ተፈጻሚ ነው። ሚስጥራዊ መረጃ አይላኩ።',
          )}
        </p>
        {online && info && (
          <p>
            {info.model} ·{' '}
            {info.configured
              ? t('Server key configured', 'የአገልጋይ ቁልፍ አለ')
              : t('Personal key required', 'የግል ቁልፍ ያስፈልጋል')}
          </p>
        )}
        <label className="field">
          {t('Gemini API key for this tab', 'ለዚህ ትር የGemini API ቁልፍ')}
          <input
            type="password"
            spellCheck={false}
            autoComplete="off"
            maxLength={256}
            value={key}
            onChange={(e) => {
              input(e.target.value)
              status('')
              failed('')
            }}
          />
          <small>
            {t(
              'Testing sends the key to the server to check model access, without any document. A successful test activates it until you clear it, reload or close this tab.',
              'ፍተሻው ቁልፉን ያለ ሰነድ ወደ አገልጋዩ ይልካል። እስኪሰርዙት፣ ዳግም እስኪከፍቱ ወይም ትሩን እስኪዘጉ ድረስ ይሠራል።',
            )}
          </small>
        </label>
        <div className="buttons">
          <Button disabled={testing || !online} onClick={test}>
            <Plug />
            {testing ? t('Testing…', 'በመፈተሽ ላይ…') : t('Test connection', 'ግንኙነት ፈትሽ')}
          </Button>
          {(apiKey || key) && (
            <Button
              disabled={testing}
              variant="outline"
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
        </div>
        {!!apiKey && (
          <p className="note">
            <ShieldCheck />
            {t('Using a personal key in this tab.', 'በዚህ ትር የግል ቁልፍ እየተጠቀሙ ነው።')}
          </p>
        )}
        {error && <ErrorState>{error}</ErrorState>}
        <p role="status">{result}</p>
      </section>
      <section>
        <h2>{t('Offline reading', 'ያለ በይነመረብ ማንበብ')}</h2>
        <p className="note">
          <HardDrive />
          {readableBytes(items.reduce((a, n) => a + bytesOf(n), 0))} ·{' '}
          {t('Approximate document storage', 'ግምታዊ የሰነድ ማከማቻ')}
        </p>
        <p>
          {t(
            'Saved copies include the original file, text, analysis, translations and checklist. Anyone using this browser profile may see them. Clearing site data, using private mode or running low on space can remove copies. Keep your originals.',
            'የተቀመጡ ቅጂዎች ዋናውን ፋይል፣ ጽሑፍ፣ ትንታኔና ትርጉም ይይዛሉ። የዚህ አሳሽ ተጠቃሚዎች ሊያዩዋቸው ይችላሉ። የአሳሽ ውሂብ ሲሰረዝ ወይም ቦታ ሲያንስ ቅጂዎቹ ሊጠፉ ይችላሉ። ዋናውን ያስቀምጡ።',
          )}
        </p>
        <Button asChild variant="link">
          <a href="#offline">{t('Manage saved copies', 'የተቀመጡ ቅጂዎችን ያስተዳድሩ')}</a>
        </Button>
        <p className="note">
          <Download />
          {ready
            ? t(
                'Offline app ready. To install, open the browser menu and choose Install app or Add to Home Screen.',
                'ትግበራው ዝግጁ ነው። ከአሳሹ ዝርዝር ወደ መነሻ ገጽ አክል ይምረጡ።',
              )
            : t(
                'The offline app is not ready. Connect and reload in a supported browser.',
                'ትግበራው ዝግጁ አይደለም። በይነመረብ ያገናኙና ዳግም ይክፈቱ።',
              )}
        </p>
        {ready && (
          <Button
            variant="link"
            onClick={async () => {
              const ok = await navigator.storage?.persist?.().catch(() => false)
              setInstall(
                ok
                  ? t('Persistent storage granted.', 'ቋሚ ማከማቻ ተፈቅዷል።')
                  : t(
                      'Persistent storage unavailable. Your browser may clear saved files.',
                      'ቋሚ ማከማቻ አልተፈቀደም።',
                    ),
              )
            }}
          >
            {t('Request persistent storage', 'ቋሚ ማከማቻ ይጠይቁ')}
          </Button>
        )}
        <p role="status">{install}</p>
      </section>
    </div>
  )
}
