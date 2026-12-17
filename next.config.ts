import type { NextConfig } from "next";

// Сборка для GitHub Pages: PAGES_BASE_PATH=/bloom npm run build → статический сайт в out/.
const pages = process.env.PAGES_BASE_PATH;

const nextConfig: NextConfig = {
  devIndicators: false,
  // Новое занятие при каждом входе. Камера живёт в общем layout.
  ...(pages !== undefined
    ? { output: "export", basePath: pages, trailingSlash: true, images: { unoptimized: true } }
    : { cacheComponents: false }),
  env: { NEXT_PUBLIC_BASE_PATH: pages ?? "" },
  turbopack: {
    root: process.cwd(),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
