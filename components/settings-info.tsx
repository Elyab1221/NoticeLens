'use client'
import { ArrowLeft, BookOpen, Info, ShieldCheck } from 'lucide-react'
import { useLanguage } from './common'
import type { T } from '@/lib/types'

const titles = (t: T) => ({
  help: t('Help / FAQ', 'እገዛ / ተደጋጋሚ ጥያቄዎች'),
  about: t('About NoticeLens', 'ስለ NoticeLens'),
  privacy: t('Privacy Policy', 'የግላዊነት ፖሊሲ'),
})
export function SettingsFooter() {
  const { t } = useLanguage()
  const names = titles(t)
  return (
    <footer className="settings-footer">
      <a href="#settings/help">
        <BookOpen />
        {names.help}
      </a>
      <a href="#settings/about">
        <Info />
        {names.about}
      </a>
      <a href="#settings/privacy">
        <ShieldCheck />
        {names.privacy}
      </a>
    </footer>
  )
}
export function SettingsInfo({ section }: { section: 'help' | 'about' | 'privacy' }) {
  const { t } = useLanguage()
  const copy = {
    help: [
      [
        t('How do I read a notice?', 'ማስታወቂያ እንዴት ላንብብ?'),
        t(
          'Open New Analysis. Choose a PDF, photo or screenshot, or paste the full text. Select a finding to check the original passage.',
          'አዲስ ትንታኔን ይክፈቱ። PDF፣ ፎቶ ወይም የማያ ገጽ ምስል ይምረጡ ወይም ሙሉውን ጽሑፍ ይለጥፉ። ዋናውን ጥቅስ ለማየት ውጤቱን ይምረጡ።',
        ),
      ],
      [
        t('Why is a date missing?', 'ቀኑ ለምን አልታየም?'),
        t(
          'Check the year, calendar and scan quality. Paired Gregorian and Ethiopian dates must agree. Confirm unclear dates with the issuer before adding a task in Planner.',
          'ዓመቱን፣ የቀን አቆጣጠሩንና የምስሉን ጥራት ያረጋግጡ። የጎርጎርዮስና የኢትዮጵያ ቀኖች መዛመድ አለባቸው። ወደ ዕቅድ ከመጨመርዎ በፊት ግልጽ ያልሆኑ ቀኖችን ከአውጪው ጋር ያረጋግጡ።',
        ),
      ],
      [
        t('How do I get reminders?', 'ማስታወሻ እንዴት ላግኝ?'),
        t(
          'Save the notice, then open Dates to adjust its alerts. Settings controls the default schedule. Reopen the app offline to catch up. Import a calendar file for alerts from your calendar app.',
          'ማስታወቂያውን ያስቀምጡና ቀናትን በመክፈት ማስታወሻዎቹን ያስተካክሉ። ነባሪውን መርሐ ግብር ከቅንብሮች ይቀይሩ። ያመለጡዎትን ለማየት ያለ በይነመረብ መተግበሪያውን ይክፈቱ። የቀን መቁጠሪያ ፋይሉንም ወደ መቁጠሪያዎ ያስገቡ።',
        ),
      ],
      [
        t('Can I work offline?', 'ያለ በይነመረብ መሥራት እችላለሁ?'),
        t(
          'Save before closing the app. Find saved notices in Saved Offline. New scans may need a first online download. Web research and account sync need a connection.',
          'ከመዝጋትዎ በፊት ያስቀምጡ። ሰነዶቹን በተቀመጡ ማስታወቂያዎች ውስጥ ያገኛሉ። ለመጀመሪያ ጊዜ ምስል ለማንበብ፣ ለድረ ገጽ ምርምርና ለማመሳሰል በይነመረብ ሊያስፈልግ ይችላል።',
        ),
      ],
    ],
    about: [
      [
        t('Made for students', 'ለተማሪዎች የተዘጋጀ'),
        t(
          'NoticeLens helps students in Ethiopia read scholarship and admission notices in English and Amharic, verify requirements and plan applications.',
          'NoticeLens በኢትዮጵያ የሚገኙ ተማሪዎች የትምህርት ዕድልና የቅበላ ማስታወቂያዎችን በአማርኛና በእንግሊዝኛ እንዲያነቡ፣ መስፈርቶችን እንዲያረጋግጡና ለማመልከት እንዲያቅዱ ይረዳል።',
        ),
      ],
      [
        t('Check the source', 'ምንጩን ያረጋግጡ'),
        t(
          'The reader uses local text recognition, matching rules and a limited set of translation phrases. Check important details against the original. Only the issuer decides eligibility.',
          'አንባቢው በመሣሪያዎ ላይ ጽሑፍን ይለያል፤ ደንቦችንና ውስን የትርጉም ሐረጎችን ይጠቀማል። ጠቃሚ መረጃዎችን ከዋናው ሰነድ ያረጋግጡ። ብቁነትን የሚወስነው ተቋሙ ብቻ ነው።',
        ),
      ],
    ],
    privacy: [
      [
        t('On this device', 'በዚህ መሣሪያ'),
        t(
          'Your browser reads files and pasted text locally. Saving a notice stores its original when available, text, findings, translations and progress in this browser. People with access to this profile may see them. Clearing site data can erase them.',
          'ፋይሎችና የተለጠፉ ጽሑፎች በመሣሪያዎ ይነበባሉ። ሲያስቀምጡ ዋናው ፋይል ካለ፣ ጽሑፉ፣ ውጤቶች፣ ትርጉሞችና ሂደት በዚህ አሳሽ ይቀመጣሉ። የአሳሹን መገለጫ የሚጠቀሙ ሰዎች ሊያዩዋቸው ይችላሉ። የጣቢያ ውሂብን ማጽዳት ሰነዶቹን ሊያጠፋ ይችላል።',
        ),
      ],
      [
        t('AI and web research', 'AI እና የድረ ገጽ ምርምር'),
        t(
          'The student edition sends no notices to Gemini or other external AI services. Checking a provider page sends its page identifier to NoticeLens. Opening a search sends your chosen query to Google. Review it for personal details first.',
          'የተማሪዎች ስሪት ማስታወቂያዎችን ወደ Gemini ወይም ሌላ የውጭ AI አገልግሎት አይልክም። የተቋም ገጽን ሲፈትሹ የገጹ መለያ ወደ NoticeLens ይላካል። ፍለጋ ሲከፍቱ የመረጡት ጥያቄ ወደ Google ይላካል። በቅድሚያ የግል መረጃ እንደሌለው ያረጋግጡ።',
        ),
      ],
      [
        t('Optional accounts', 'አማራጭ መለያ'),
        t(
          'Where enabled, Google sign-in uses Firebase. Only notices and preferences you link are synced. This can include text, answers and research. Original file backup is a separate choice. Pending edits sync after reconnection.',
          'አገልግሎቱ ሲኖር በGoogle መግባት Firebase ይጠቀማል። የሚመሳሰሉት ያገናኟቸው ሰነዶችና ምርጫዎች ብቻ ናቸው። ጽሑፍ፣ መልሶችና ምርምር ሊካተቱ ይችላሉ። ዋናውን ፋይል ማስቀመጥ የተለየ ምርጫ ነው። በይነመረብ ሲገኝ ለውጦች ይመሳሰላሉ።',
        ),
      ],
      [
        t('Reminders and exports', 'ማስታወሻዎችና የወረዱ ፋይሎች'),
        t(
          'Optional background alerts share your browser push address and alert times with the scheduler on Vercel. Calendar files can sync through your calendar provider. Titles are optional for notices. Personal task exports contain their titles.',
          'የዳራ ማሳወቂያዎችን ሲመርጡ የአሳሹ ማሳወቂያ አድራሻና ሰዓቶች ወደ Vercel ይላካሉ። የቀን መቁጠሪያ ፋይሎች በአቅራቢዎ ሊመሳሰሉ ይችላሉ። የሰነድ ርዕስ ማካተት አማራጭ ነው። የግል ተግባራት ከርዕሳቸው ጋር ይወርዳሉ።',
        ),
      ],
      [
        t('Deleting your data', 'ውሂብዎን ማጥፋት'),
        t(
          'Delete a saved notice in My Notices. Deleting a linked notice also requests deletion on your other synced devices when online. Remove personal tasks in Planner. Delete downloaded files and imported calendar events separately.',
          'የተቀመጠ ሰነድን ከማስታወቂያዎቼ ያጥፉ። የተገናኘ ሰነድ ሲያጠፉ በይነመረብ ሲገኝ ከሌሎች መሣሪያዎችዎም ይወገዳል። የግል ተግባራትን ከዕቅድ ያስወግዱ። የወረዱ ፋይሎችንና ወደ ቀን መቁጠሪያ ያስገቧቸውን ክስተቶች ለብቻ ያጥፉ።',
        ),
      ],
    ],
  }
  return (
    <article className="container-page settings settings-info">
      <a href="#settings" className="btn link-btn inline-flex items-center gap-2">
        <ArrowLeft />
        {t('Back to Settings', 'ወደ ቅንብሮች ተመለስ')}
      </a>
      <h1>{titles(t)[section]}</h1>
      {copy[section].map(([title, body]) => (
        <section key={title}>
          <h2>{title}</h2>
          <p>{body}</p>
        </section>
      ))}
    </article>
  )
}
