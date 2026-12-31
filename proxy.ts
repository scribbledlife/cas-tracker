import { NextResponse, type NextRequest } from 'next/server'

// V1 has no login, so other websites open in the same browser must not reach the app:
// the host check stops DNS rebinding, the origin check stops cross-site form posts.
export function proxy(req: NextRequest) {
  const host = req.headers.get('host') ?? ''
  if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host)) return new NextResponse('Forbidden', { status: 403 })
  const origin = req.headers.get('origin')
  if (req.method !== 'GET' && origin && origin !== `http://${host}`) {
    return new NextResponse('Forbidden', { status: 403 })
  }
  return NextResponse.next()
}

export const config = { matcher: '/((?!_next/).*)' }
