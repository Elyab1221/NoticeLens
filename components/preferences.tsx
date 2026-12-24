'use client'
import { useEffect, useState } from 'react'
import { HardDrive, Download } from 'lucide-react'
import { useLanguage, LanguageSwitcher } from './common'
import { Button } from './ui/button'
import { setSetting, bytesOf, readableBytes } from '@/lib/database'
import { ReminderSettings } from './reminder-settings'
import { GeminiKeyForm } from './gemini-key'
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
  const [edit, change] = useState(name)
  const [info, show] = useState<{ model: string; configured: boolean }>()
  const [local, message] = useState('')
  const [install, setInstall] = useState('')
  useEffect(() => {
    if (online)
      fetch('/api/gemini', { cache: 'no-store' })
        .then((r) => r.json())
        .then(show)
        .catch(() => show(undefined))
  }, [online])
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
      <ReminderSettings />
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
        <GeminiKeyForm {...{ apiKey, setKey, online }} serverConfigured={info?.configured} />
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
