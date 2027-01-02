import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': { target: `http://127.0.0.1:${process.env.SERVER_PORT || 8080}`, changeOrigin: true },
    },
  },
  build: { outDir: 'dist', sourcemap: false, chunkSizeWarningLimit: 1200 },
  test: { environment: 'jsdom', globals: true, setupFiles: './tests/setup.ts', include: ['tests/**/*.test.{ts,tsx}'], exclude: ['e2e/**', 'node_modules/**'] },
});
