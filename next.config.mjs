/** @type {import('next').NextConfig} */
const nextConfig = {
    output: 'standalone',
    serverExternalPackages: ['better-sqlite3', 'net-snmp'],
};

export default nextConfig;
