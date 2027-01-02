import type { NextConfig } from "next";
import path from "node:path";

const supabaseHostname = (() => {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" ? parsed.hostname : null;
  } catch {
    return null;
  }
})();

const remotePatterns: NonNullable<NextConfig["images"]>["remotePatterns"] = [
  { protocol: "https", hostname: "images.unsplash.com" },
  { protocol: "https", hostname: "*.supabase.co" },
  { protocol: "https", hostname: "res.cloudinary.com" },
  { protocol: "https", hostname: "jivfashion.com" },
  { protocol: "https", hostname: "www.jivfashion.com" },
  ...(supabaseHostname &&
  supabaseHostname !== "images.unsplash.com" &&
  supabaseHostname !== "res.cloudinary.com" &&
  !supabaseHostname.endsWith(".supabase.co")
    ? [{ protocol: "https" as const, hostname: supabaseHostname }]
    : []),
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    remotePatterns,
  },
  turbopack: {
    root: path.resolve(__dirname),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
