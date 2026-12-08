/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  ...(process.env.SELF_HOST_STANDALONE === "true" ? { output: "standalone" } : {}),
  // Never allow the shared image optimizer to fetch admin, draft or consent-sensitive image APIs.
  images: {localPatterns:['heroImage','storyImage','logoImage','footerLogoImage','faviconImage','step1Image','step2Image','step3Image'].map(key=>({pathname:`/media/${key}`})), minimumCacheTTL:300, formats:['image/webp']},
  serverExternalPackages: ["firebase-admin", "pdfkit"],
  outputFileTracingIncludes: { "/api/cv": ["./node_modules/@fontsource/poppins/files/poppins-latin-*-normal.woff"] },
  // Only provider verification filenames are rewritten; existing pages and assets remain unchanged.
  async rewrites() {
    return [
      { source: '/:filename(google[A-Za-z0-9_-]{1,100}\\.html)', destination: '/api/integration-verification/:filename' },
      { source: '/BingSiteAuth.xml', destination: '/api/integration-verification/BingSiteAuth.xml' },
    ];
  },
  // Opt-in REPORT-ONLY policy for browser compatibility auditing. Never enforce an
  // untested policy or block the site's existing external integrations.
  async headers() {
    const reportOnly = process.env.CSP_REPORT_ONLY === 'true' ? [{
      key:'Content-Security-Policy-Report-Only',
      value:[
        "default-src 'self'", "base-uri 'self'", "object-src 'none'", "frame-ancestors 'self'",
        "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://www.google-analytics.com https://connect.facebook.net https://www.clarity.ms https://*.clarity.ms https://apis.google.com https://accounts.google.com",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com", "font-src 'self' data: https://fonts.gstatic.com",
        "img-src 'self' data: blob: https:", "media-src 'self' blob: https:", "connect-src 'self' https: wss:",
        "frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com https://www.google.com https://maps.google.com https://accounts.google.com https://*.firebaseapp.com",
        "form-action 'self'", "worker-src 'self' blob:"
      ].join('; ')
    }] : [];
    return [
      { source: '/:path*', headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Permitted-Cross-Domain-Policies', value: 'none' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        // Baseline CSP restricts embedding and base tags, without restricting existing scripts or integrations.
        ...(process.env.CSP_BASELINE_DISABLED === 'true' ? [] : [{ key: 'Content-Security-Policy', value: "base-uri 'self'; object-src 'none'; frame-ancestors 'self'" }]),
        ...reportOnly,
      ] },
      ...['chat','contact','appointments','newsletter','testimonials','automation'].map(segment=>({source:`/api/${segment}/:path*`,headers:[{key:'Cache-Control',value:'private, no-store'},{key:'X-Robots-Tag',value:'noindex, nofollow'}]})),
      { source: '/api/cron/:path*', headers: [{ key: 'Cache-Control', value: 'private, no-store' }, { key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
      { source: '/api/admin/:path*', headers: [
        { key: 'Cache-Control', value: 'private, no-store' },
        { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
      ] },
      { source: '/admin/:path*', headers: [
        { key: 'Cache-Control', value: 'private, no-store' },
        { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
      ] },
    ];
  },
  experimental: { serverActions: { bodySizeLimit: "3mb" } },
};
export default nextConfig;
