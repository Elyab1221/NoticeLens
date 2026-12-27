import { clientConfigHeaders, publicClientConfig } from './config'

export const dynamic = 'force-dynamic'
export function GET(request: Request) {
  return Response.json(publicClientConfig(request), { headers: clientConfigHeaders })
}
