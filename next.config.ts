import type { NextConfig } from 'next'

const config: NextConfig = {
  outputFileTracingRoot: import.meta.dirname,
  serverExternalPackages: ['@electric-sql/pglite'],
  // proxy.ts buffers request bodies and cuts them at 10MB by default, which would corrupt uploads
  experimental: { proxyClientMaxBodySize: '110mb' },
}
export default config
