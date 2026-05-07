import type { NextConfig } from "next";
import { loadEnvConfig } from "@next/env";

// Ensure `.env.local` / `.env` are loaded from the app directory (same as `next dev`).
loadEnvConfig(process.cwd());

const nextConfig: NextConfig = {
  reactStrictMode: true
};

export default nextConfig;
