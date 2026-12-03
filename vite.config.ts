import { defineConfig, loadEnv, type Plugin } from 'vite';

/**
 * Adds a Content-Security-Policy to the built page: scripts and styles only
 * from this site, network calls only to our Supabase project. A second line
 * of defence if user text ever slipped into the page as markup. Build only,
 * because the dev server injects inline styles for hot reload.
 */
function contentSecurityPolicy(supabaseUrl: string | undefined): Plugin {
  return {
    name: 'wishlist-csp',
    apply: 'build',
    transformIndexHtml() {
      if (!supabaseUrl) throw new Error('VITE_SUPABASE_URL must be set to build the site');
      const api = new URL(supabaseUrl);
      const socket = `${api.protocol === 'https:' ? 'wss:' : 'ws:'}//${api.host}`;
      const policy = [
        "default-src 'none'",
        "script-src 'self'",
        "style-src 'self'",
        "img-src 'self' data:",
        `connect-src ${api.origin} ${socket}`,
        "base-uri 'none'",
        "form-action 'none'",
        "object-src 'none'",
      ].join('; ');
      return [
        {
          tag: 'meta',
          attrs: { 'http-equiv': 'Content-Security-Policy', content: policy },
          injectTo: 'head-prepend',
        },
      ];
    },
  };
}

// GitHub Pages serves the site from https://dodemdishes.github.io/xmas-list-2026/,
// so every asset URL needs this prefix. Local dev uses the same path:
// http://localhost:5173/xmas-list-2026/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', 'VITE_');
  return {
    base: '/xmas-list-2026/',
    plugins: [contentSecurityPolicy(env.VITE_SUPABASE_URL)],
    server: { port: 5173, strictPort: true },
    preview: { port: 4173, strictPort: true },
    build: {
      target: 'es2022',
      sourcemap: false,
      // three.js is one ~560 kB chunk, loaded lazily after the page is idle (see startDecor in main.ts).
      chunkSizeWarningLimit: 600,
    },
  };
});
