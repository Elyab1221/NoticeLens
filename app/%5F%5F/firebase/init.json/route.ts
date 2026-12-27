import { clientConfigHeaders, publicClientConfig } from '../../../api/account/config'

export const dynamic = 'force-dynamic'

// The Google redirect handler requests its Firebase project configuration
// on this origin. Use the same validated public fields as the client.
export function GET(request: Request) {
  const config = publicClientConfig(request)
  if (!config?.redirectDomain || config.emulator)
    return new Response(null, { status: 404, headers: clientConfigHeaders })
  const { apiKey, appId, projectId, storageBucket, redirectDomain: authDomain } = config
  return Response.json(
    { apiKey, appId, projectId, authDomain, storageBucket },
    { headers: clientConfigHeaders },
  )
}
