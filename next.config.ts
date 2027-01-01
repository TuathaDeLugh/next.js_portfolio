import { hostname, networkInterfaces } from 'node:os';
import type { NextConfig } from 'next';

const dev = process.env.NODE_ENV === 'development';

// The dev server only answers localhost unless told otherwise. Let in this computer's own addresses, so a phone on the
// same network can open the site. Restart after changing networks.
const ownAddresses = () => [
  ...Object.values(networkInterfaces()).flatMap((all) => (all ?? []).filter((one) => one.family === 'IPv4').map((one) => one.address)),
  hostname().toLowerCase(),
];

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self'${dev ? ' ws:' : ''}`,
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const config: NextConfig = {
  poweredByHeader: false,
  agentRules: false,
  // Uploads on the admin page. Many hosts refuse anything over 4.5 MB themselves.
  experimental: { agentUpgrade: false, serverActions: { bodySizeLimit: '4.4mb' } },
  turbopack: { root: import.meta.dirname },
  allowedDevOrigins: dev ? ownAddresses() : undefined,
  headers: async () => [
    {
      source: '/(.*)',
      headers: [
        { key: 'Content-Security-Policy', value: csp },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
      ],
    },
    // Uploaded pictures and PDFs. Nothing in them may run, but the browser's own PDF reader has to be let in.
    { source: '/files/(.*)', headers: [{ key: 'Content-Security-Policy', value: "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; object-src 'self'; frame-ancestors 'none'" }] },
    { source: '/admin/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex' }, { key: 'Cache-Control', value: 'no-store' }] },
  ],
};

export default config;
