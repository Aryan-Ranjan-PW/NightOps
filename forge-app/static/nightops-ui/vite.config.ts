import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Forge serves Custom UI from a relative path inside the iframe.
  base: './',
  build: { outDir: 'build', emptyOutDir: true, chunkSizeWarningLimit: 1500 },
  // tunnel.port in manifest.yml
  server: { port: 3000, strictPort: true },
});
