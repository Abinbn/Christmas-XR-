import {defineConfig} from 'vite';

// Split the heavy, rarely-changing vendor code into long-lived chunks so
// returning visitors on Vercel keep them in cache (see the immutable-cache
// headers in vercel.json) instead of re-downloading one monolithic bundle
// whenever app code changes.
export default defineConfig({
  // Accept the host the dev/preview server is proxied under (Arena preview,
  // Vercel preview deploys behind a custom host, …) instead of 403-ing it.
  server: {allowedHosts: true},
  preview: {allowedHosts: true},
  build: {
    target: 'es2022',
    sourcemap: false,
    // Modern XR browsers all support module preload natively; skip the polyfill.
    modulePreload: {polyfill: false},
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/@dimforge/rapier3d')) return 'vendor-rapier';
          if (id.includes('node_modules/xrblocks')) return 'vendor-xrblocks';
          if (id.includes('node_modules/three')) return 'vendor-three';
          return undefined;
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
