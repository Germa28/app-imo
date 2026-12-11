/** @type {import('next').NextConfig} */
const isProd = process.env.NODE_ENV === "production";
// protections réservées au HTTPS : actives seulement si SITE_URL est en https
const isHttps = (process.env.SITE_URL ?? "").startsWith("https://");

// Politique de sécurité du contenu : le site ne charge rien depuis l'extérieur.
const csp = [
  "default-src 'self'",
  // tuiles de la carte (OpenStreetMap)
  "img-src 'self' data: blob: https://tile.openstreetmap.org",
  // Next.js injecte de petits scripts en ligne pour l'hydratation
  "script-src 'self' 'unsafe-inline'" + (isProd ? "" : " 'unsafe-eval'"),
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  // vidéos de visite (et aperçu généré dans le navigateur avant l'envoi)
  "media-src 'self' blob:",
  "connect-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  ...(isHttps ? ["upgrade-insecure-requests"] : []),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ...(isHttps ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }] : []),
];

const nextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["pg", "bcryptjs", "fedapay", "sharp"],
  experimental: { serverActions: { bodySizeLimit: "50mb" } },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }, { key: "Service-Worker-Allowed", value: "/" }] },
      { source: "/fonts/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
    ];
  },
};
export default nextConfig;
