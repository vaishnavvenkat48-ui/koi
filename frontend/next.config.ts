import type { NextConfig } from "next";

// Hosted: the browser calls /api on this site and Next.js forwards it, so the backend's password prompt works.
const backend = process.env.KOI_BACKEND_URL;

const nextConfig: NextConfig = {
  ...(backend && {
    env: { NEXT_PUBLIC_KOI_API: "" },
    rewrites: async () => [{ source: "/api/:path*", destination: `${backend}/api/:path*` }],
  }),
  cacheComponents: true,
  partialPrefetching: true,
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
