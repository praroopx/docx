import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@docx/editor"],
  poweredByHeader: false,
  // The browser only talks to this site, so the login cookie stays first-party.
  rewrites: async () => [{ source: "/api/:path*", destination: `${process.env.API_URL ?? "http://localhost:4000"}/api/:path*` }],
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "same-origin" },
      ],
    },
  ],
};
export default config;
