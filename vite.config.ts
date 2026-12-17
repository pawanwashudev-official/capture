import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'Capture by Neubofy',
        short_name: 'Capture',
        description: 'Private photo requests and encrypted capture sharing by Neubofy.',
        theme_color: '#08090B',
        background_color: '#08090B',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        icons: [{ src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }]
      }
    })
  ],
});
