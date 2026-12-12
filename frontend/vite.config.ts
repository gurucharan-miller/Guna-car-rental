import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const frontendRoot = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(() => {
  return {
    root: frontendRoot,
    publicDir: path.resolve(frontendRoot, 'public'),
    build: {
      outDir: path.resolve(frontendRoot, 'dist'),
      emptyOutDir: true,
    },
    plugins: [
      react(),
      tailwindcss(),
      // Copies frontend/src/assets into frontend/dist/src/assets so root-relative URLs
      // like "/src/assets/images/..." resolve cleanly in production builds.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(frontendRoot, 'dist');
          const srcAssets = path.resolve(frontendRoot, 'src', 'assets');
          const distAssets = path.resolve(distDir, 'src', 'assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(frontendRoot, 'src'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
      proxy: {
        '/api': {
          target: process.env.VITE_DEV_API_PROXY || 'http://127.0.0.1:3000',
          changeOrigin: true,
        },
        '/assets/uploads': {
          target: process.env.VITE_DEV_API_PROXY || 'http://127.0.0.1:3000',
          changeOrigin: true,
        },
      },
    },
  };
});
