import { defineConfig } from 'vite';

// GitHub Pages serves the site from https://dodemdishes.github.io/xmas-list-2026/,
// so every asset URL needs this prefix. Local dev uses the same path:
// http://localhost:5173/xmas-list-2026/
export default defineConfig({
  base: '/xmas-list-2026/',
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
  build: {
    target: 'es2022',
    sourcemap: false,
  },
});
