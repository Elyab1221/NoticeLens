// Legacy installations may still call this URL. Reject those requests before
// reading the body or a credential. The student build never contacts a model.
function unavailable() {
  return Response.json(
    { error: 'Cloud AI is unavailable in the student edition. Use the on-device reader.' },
    {
      status: 410,
      headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
    },
  )
}

export const GET = unavailable
export const POST = unavailable
