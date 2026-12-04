import type { NextConfig } from 'next';
const config: NextConfig = {
  async rewrites() {
    if (process.env.VERCEL && !process.env.API_ORIGIN) return [];
    return [{ source: '/api/:path*', destination: (process.env.API_ORIGIN || 'http://127.0.0.1:4000') + '/api/:path*' }];
  },
};
export default config;

