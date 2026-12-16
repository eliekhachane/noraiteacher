/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  experimental: {
    // Keep the OpenAI SDK out of the client bundle; it is only used in route handlers.
    serverActions: { bodySizeLimit: "2mb" },
  },
};

export default nextConfig;
