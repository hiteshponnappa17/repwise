import type { NextConfig } from "next";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * App root, taken from this file's own location. `fileURLToPath` decodes the
 * percent-escapes a URL carries, so a checkout path with spaces still resolves
 * (the previous `createRequire(...).resolve("./package.json")` did the same job,
 * but Next's config transpiler has no `createRequire` to call, which broke builds).
 */
const projectRoot = path.dirname(fileURLToPath(import.meta.url));
const tailwindEntry = path.join(projectRoot, "node_modules/tailwindcss/index.css");

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=()",
  },
];

const nextConfig: NextConfig = {
  // Prisma Compute runs the standalone server `next build` emits; without this the
  // deploy stops before it starts. See docs/PRISMA_COMPUTE_DEPLOY.md.
  output: "standalone",
  outputFileTracingRoot: projectRoot,
  // Next traces native binaries (`sharp`, `@next/swc`) built for THIS machine into
  // the standalone. The app never uses them at runtime, and on Compute's Linux VM
  // Bun would try to install the Linux variants at boot and can fill the disk.
  outputFileTracingExcludes: {
    "*": [
      "**/node_modules/@next/swc-*/**",
      "**/node_modules/sharp/**",
      "**/node_modules/@img/**",
      // Never ship credentials with the build: local .env files must not reach a
      // deployed artifact (a traced .env once pointed a deployed service at
      // localhost). Production values come from the platform's env vars.
      ".env",
      ".env.*",
    ],
  },
  experimental: {
    // Every dashboard page is dynamic (it reads the session and the selected gym), and since
    // Next 15 the client router cache keeps those segments for 0 seconds. Re-entering a module
    // therefore re-rendered it on the server and re-ran every query. A short reuse window makes
    // switching back instant; mutations still call router.refresh() or mutate their SWR keys.
    staleTimes: {
      dynamic: 20,
      static: 300,
    },
    // Recharts and date-fns are barrel packages: import only what a route uses.
    optimizePackageImports: ["recharts", "date-fns"],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
  turbopack: {
    root: projectRoot,
    resolveAlias: {
      tailwindcss: tailwindEntry,
    },
  },
  webpack: (config) => {
    config.resolve ??= {};
    config.resolve.alias = {
      ...config.resolve.alias,
      tailwindcss: tailwindEntry,
    };
    config.resolve.modules = [
      path.join(projectRoot, "node_modules"),
      ...(Array.isArray(config.resolve.modules)
        ? config.resolve.modules
        : config.resolve.modules
          ? [config.resolve.modules]
          : ["node_modules"]),
    ];
    return config;
  },
  serverExternalPackages: ["playwright-core", "@browserbasehq/sdk"],
};

export default nextConfig;
