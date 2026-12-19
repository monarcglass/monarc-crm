import type { NextConfig } from "next";

// Sites allowed to show the public enquiry form (/enquire) inside their pages.
// Space-separated; set WEBSITE_ORIGINS to change it.
const websiteOrigins = process.env.WEBSITE_ORIGINS || "https://monarc.au https://www.monarc.au";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@prisma/client", "bcryptjs"],
  // Room for several phone photos in one opening save (each 15 MB at most) or a quote PDF.
  experimental: { serverActions: { bodySizeLimit: "125mb" } },
  async headers() {
    return [
      {
        // Everything except the enquiry form: never shown inside another site.
        source: "/((?!enquire$).*)",
        headers: [
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
      {
        // The enquiry form: only the MONARC website may embed it.
        source: "/enquire",
        headers: [{ key: "Content-Security-Policy", value: `frame-ancestors 'self' ${websiteOrigins}` }],
      },
      {
        // Workers' clock links carry a secret: never pass it on to other sites or search engines.
        source: "/clock/:token*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "no-store" },
        ],
      },
    ];
  },
};

export default nextConfig;
