/** @type {import('next').NextConfig} */
module.exports = {
  async rewrites() {
    const upstream = new URL(process.env.ADMIN_API_ORIGIN || process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000').origin;
    return [
      { source: '/api/v1/admin/:path*', destination: `${upstream}/api/v1/admin/:path*` },
      { source: '/api/products/:path*', destination: `${upstream}/api/products/:path*` },
    ];
  },
};
