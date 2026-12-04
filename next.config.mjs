/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingIncludes: {
    "/api/map": ["./data/mind-tree.json"],
    "/api/progress": ["./data/mind-tree.json"],
  },
};
export default nextConfig;
