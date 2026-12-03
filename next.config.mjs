/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingIncludes: {
    "/api/map": ["./data/mind-tree.json"],
  },
};
export default nextConfig;
