import type { NextConfig } from "next";

/**
 * The site is a static export: no API routes, no database, no server. Everything (PDF reading,
 * OCR, DOCX writing) runs in the visitor's browser, which is what makes GitHub Pages enough.
 */
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  basePath,
  assetPrefix: basePath || undefined,
  images: { unoptimized: true },
  allowedDevOrigins: ["*.vercel.run", "127.0.0.1", "localhost"],
};

export default nextConfig;
