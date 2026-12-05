import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: { remotePatterns: [{ protocol: "https", hostname: "*.supabase.co" }] },
  // Fotos de la galería subidas desde el panel
  experimental: { serverActions: { bodySizeLimit: "12mb" } },
};

export default nextConfig;
