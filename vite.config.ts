// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import type { PluginOption } from "vite";

function mirrorVercelStaticToDistPublic(): PluginOption {
  return {
    name: "eb-perfil:mirror-vercel-static",
    apply: "build",
    buildApp: {
      order: "post",
      async handler() {
        const rootDir = process.cwd();
        const vercelStaticDir = resolve(rootDir, ".vercel/output/static");
        const fallbackPublicDir = resolve(rootDir, ".output/public");
        const sourceDir = existsSync(vercelStaticDir)
          ? vercelStaticDir
          : existsSync(fallbackPublicDir)
            ? fallbackPublicDir
            : null;
        if (!sourceDir) return;

        const targetDir = resolve(rootDir, "dist/public");
        rmSync(targetDir, { recursive: true, force: true });
        mkdirSync(targetDir, { recursive: true });
        cpSync(sourceDir, targetDir, { recursive: true });
      },
    },
  };
}

export default defineConfig({
  plugins: [mirrorVercelStaticToDistPublic()],
  vite: {
    server: {
      host: "0.0.0.0",
      port: 3000,
      allowedHosts: true,
    },
  },
  nitro: {
    preset: "vercel",
  },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
