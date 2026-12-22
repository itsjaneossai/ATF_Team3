import { defineConfig } from 'vite';
export default defineConfig({
  root: 'client',
  build: {
    outDir: '../public',
    emptyOutDir: false,
    rollupOptions: { input: 'client/index.html' }
  }
});
