// Sent with every page. Nobody else's page may hold this one, a file is only
// ever read as what it says it is, no other site is told where somebody came
// from, and a search engine is asked to leave it all alone.
const HEADERS = [
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
]

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  headers: async () => [{ source: '/:path*', headers: HEADERS }],
  images: {
    domains: ['images.unsplash.com', 'via.placeholder.com'],
  },
  experimental: {
    // Every screen imports a handful of icons from a package that exports
    // thousands, and the bundler was pulling in the barrel file to find them.
    // This rewrites each import to the one file it actually needs.
    optimizePackageImports: ['@heroicons/react/24/outline', '@heroicons/react/24/solid', 'date-fns'],
  },
}

module.exports = nextConfig
