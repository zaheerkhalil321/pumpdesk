import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";
// LOCAL_HTTP=1 at build time: a production build served over plain http on this network (for testing on
// a phone at http://<computer's IP>:port). Without it, phones would be told to load every file over https.
const localHttp = process.env.LOCAL_HTTP === "1";
const supabaseOrigin = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321").origin;
const supabaseSocket = supabaseOrigin.replace(/^http/, "ws");

// What the browser may load. Scripts, styles and data only from this site, Supabase and Google Maps.
// Map pictures and frames may also come from OpenStreetMap. No other site may show PumpDesk inside
// a frame. Inline scripts stay allowed because Next.js needs them.
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} https://maps.googleapis.com`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  `img-src 'self' data: blob: ${supabaseOrigin} https://*.googleapis.com https://*.gstatic.com https://tile.openstreetmap.org`,
  "font-src 'self' data: https://fonts.gstatic.com",
  `connect-src 'self' ${supabaseOrigin} ${supabaseSocket} https://*.googleapis.com https://*.gstatic.com`,
  "frame-src https://www.google.com https://www.openstreetmap.org",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev || localHttp ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
];

const nextConfig: NextConfig = {
  /* config options here */
  reactCompiler: true,
  poweredByHeader: false,
  experimental: {
    // Pages visited in the last 2 minutes show at once on return, with no loader.
    // A save revalidates its pages, which clears this cache, so new data is never hidden.
    staleTimes: { dynamic: 120 },
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // The customer's confirmation page: the link is a secret, so it is never stored, indexed or passed on.
      {
        source: "/c/:token*",
        headers: [
          { key: "Cache-Control", value: "no-store, max-age=0" },
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
    ];
  },
};

export default nextConfig;
