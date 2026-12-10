import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  optimizeDeps: {
    exclude: ['tesseract.js'],
  },
  build: {
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('recharts')) return 'charts';
            if (id.includes('pdfjs-dist')) return 'pdfjs';
            if (id.includes('xlsx')) return 'xlsx';
            if (id.includes('mammoth')) return 'mammoth';
            if (id.includes('@supabase')) return 'supabase';
          }
          return undefined;
        },
      },
    },
  },
});
