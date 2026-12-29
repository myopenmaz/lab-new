/** @type {import('next').NextConfig} */
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
  { key: 'Content-Security-Policy', value: [
      "default-src 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data:",
      "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
      "worker-src 'self' blob:",
      "frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com",
      "form-action 'self'",
      "upgrade-insecure-requests"
    ].join('; ') }
];

const nextConfig = {
  poweredByHeader:false,
  reactStrictMode:true,
  async headers(){
    return [
      {source:'/:path*',headers:securityHeaders},
      {source:'/api/team/resources/:id/pdf',headers:[
        {key:'X-Frame-Options',value:'SAMEORIGIN'},
        {key:'Content-Security-Policy',value:"default-src 'self'; object-src 'none'; frame-ancestors 'self'; base-uri 'none'"}
      ]}
    ];
  }
};

export default nextConfig;
