import type { NextConfig } from "next";

// Сборка для GitHub Pages: PAGES_BASE_PATH=/bloom npm run build → статический сайт в out/.
const pages = process.env.PAGES_BASE_PATH;

const nextConfig: NextConfig = {
  // Статический экспорт пока не поддерживает cacheComponents и partialPrefetching.
  ...(pages !== undefined
    ? { output: "export", basePath: pages, trailingSlash: true, images: { unoptimized: true } }
    : { cacheComponents: true, partialPrefetching: true }),
  env: { NEXT_PUBLIC_BASE_PATH: pages ?? "" },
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
