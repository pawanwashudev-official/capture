import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const isSsrBuild = process.env.BUILD_SSR === '1';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      disable: isSsrBuild,
      registerType: 'autoUpdate',
      injectRegister: null,
      workbox: {
        globIgnores: ['**/*.map'],
        navigateFallbackDenylist: [/^\/api\//],
      },
      includeAssets: ['favicon.svg', 'icons/capture-192.png', 'icons/capture-512.png'],
      manifest: {
        name: 'Capture by Neubofy',
        short_name: 'Capture',
        description: 'Private photo requests and encrypted capture sharing by Neubofy.',
        theme_color: '#000000',
        background_color: '#000000',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        icons: [
          { src: '/icons/capture-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/capture-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }
        ]
      }
    })
  ],
});
