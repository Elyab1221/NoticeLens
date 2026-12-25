import { validKeyFormat } from '@/lib/ai/key'
import type { RequestData } from './schemas'
import type { T } from '../types'
export async function gemini<R>(
  data: RequestData,
  key: string,
  t: T,
  signal?: AbortSignal,
): Promise<R> {
  const messages: Record<string, string> = {
    quota: t(
      'Gemini request limit reached. Try again later or check your quota.',
      'የGemini ጥያቄ ገደብ ተሟልቷል። ቆይተው ይሞክሩ።',
    ),
    missing: t(
      'No Gemini key configured. Add a session key in Settings to use AI.',
      'የGemini ቁልፍ የለም። በቅንብሮች ስር ቁልፍ ያስገቡ።',
    ),
    key_format: t(
      'Paste the complete key without spaces or quotes.',
      'ሙሉውን ቁልፍ ያለ ክፍተት ወይም ጥቅስ ያስገቡ።',
    ),
    permission: t(
      'Gemini denied access. Check the project’s API permissions and key restrictions in Google AI Studio.',
      'Gemini ፈቃድ አልሰጠም። በGoogle AI Studio የፕሮጀክቱን ፈቃዶች እና የቁልፉን ገደቦች ያረጋግጡ።',
    ),
    region: t(
      'Gemini is unavailable in this region. You can still read the notice locally.',
      'Gemini በዚህ አካባቢ አይገኝም። ማስታወቂያውን በመሣሪያዎ ማንበብ ይችላሉ።',
    ),
    request: t(
      'Gemini rejected the request format. Reload NoticeLens after saving your notice and try again.',
      'Gemini የጥያቄውን ቅርጸት አልተቀበለም። ማስታወቂያውን ያስቀምጡ፣ ገጹን ዳግም ይክፈቱና ይሞክሩ።',
    ),
    credentials: t(
      'Gemini rejected the API key. Check the key in Settings.',
      'Gemini ጥያቄውን አልተቀበለም። ቁልፉን ያረጋግጡ።',
    ),
    model: t(
      'This Gemini model is unavailable. Check the server configuration.',
      'የGemini ሞዴሉ አልተገኘም።',
    ),
    invalid_response: t(
      'The response could not be verified against the source. No changes made.',
      'መልሱ ከምንጩ ጋር አልተዛመደም። ለውጥ አልተደረገም።',
    ),
    network: t(
      'Could not reach Gemini. Keep reading locally and try again when connected.',
      'Gemini አልተገናኘም። በመሣሪያዎ ያንብቡና ቆይተው ይሞክሩ።',
    ),
    input: t('Check the text length and try again.', 'የጽሑፉን ርዝመት ያረጋግጡ።'),
    size: t('This request is too large. Try a shorter document.', 'ጥያቄው ረጅም ነው። አጠር ያለ ሰነድ ይሞክሩ።'),
  }
  if (!navigator.onLine) throw Error(messages.network)
  if (key && !window.isSecureContext)
    throw Error(
      t('Use HTTPS or localhost to send a personal key.', 'የግል ቁልፍ ለመላክ HTTPS ወይም localhost ይጠቀሙ።'),
    )
  if (key && !validKeyFormat(key)) throw Error(messages.key_format)
  let response: Response
  try {
    response = await fetch('/api/gemini', {
      method: 'POST',
      cache: 'no-store',
      signal,
      redirect: 'error',
      headers: {
        'Content-Type': 'application/json',
        'X-NoticeLens': 'consent',
        ...(key ? { 'X-Session-Key': key } : {}),
      },
      body: JSON.stringify(data),
    })
  } catch {
    throw Error(messages.network)
  }
  const result = await response.json().catch(() => null)
  if (!response.ok || !result) throw Error(messages[result?.error] || messages.network)
  return result
}
