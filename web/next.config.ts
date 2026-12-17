import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Eigenständiger Server für das Docker-Image
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
  // Sicherheits-Header für alle Seiten
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // nicht in fremde Seiten einbetten lassen (Schutz vor Clickjacking)
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
          // HTTPS erzwingen (Browser beachten das nur bei Aufrufen über HTTPS)
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
