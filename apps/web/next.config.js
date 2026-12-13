/** @type {import('next').NextConfig} */
const nextConfig = {
  // The repository has its own AGENTS.md; do not generate per-app copies.
  agentRules: false,
};

export default nextConfig;
