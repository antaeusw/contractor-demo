import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // White label: no framework name in responses, and no badge while developing.
  poweredByHeader: false,
  devIndicators: false,
  // Send the title, icons and app manifest at the top of the page, where phones look.
  htmlLimitedBots: /.*/,
  async redirects() {
    return [
      { source: "/", destination: "/c/reformas-demo", permanent: false },
    ];
  },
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
