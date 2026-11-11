import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5174,
    fs: { allow: ['..'] },
    proxy: {
      // long uploads: never time the proxy out
      '/api': { target: 'http://localhost:3002', changeOrigin: true, timeout: 0, proxyTimeout: 0 },
    },
  },
  build: { chunkSizeWarningLimit: 4000 },
});
