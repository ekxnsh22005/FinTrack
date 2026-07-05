import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
// https://vitejs.dev/config/
export default defineConfig({
    plugins: [
        react(),
        VitePWA({
            registerType: 'autoUpdate',
            includeAssets: ['favicon.svg', 'icon.svg', 'icon-maskable.svg'],
            manifest: {
                name: 'Fintrack',
                short_name: 'Fintrack',
                description: 'Local-first personal finance & split tracker',
                theme_color: '#0f172a',
                background_color: '#0f172a',
                display: 'standalone',
                orientation: 'portrait',
                scope: '/',
                start_url: '/',
                categories: ['finance', 'productivity'],
                // SVG icons keep the build dependency-free and are supported by
                // Android Chrome. Swap in 192/512 PNGs later if you want maximum reach.
                icons: [
                    {
                        src: 'icon.svg',
                        sizes: '192x192 512x512',
                        type: 'image/svg+xml',
                        purpose: 'any',
                    },
                    {
                        src: 'icon-maskable.svg',
                        sizes: '192x192 512x512',
                        type: 'image/svg+xml',
                        purpose: 'maskable',
                    },
                ],
            },
            workbox: {
                // Cache the app shell so it loads fully offline.
                globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
                navigateFallback: 'index.html',
                // Never cache Supabase API/auth calls — they must hit the network.
                navigateFallbackDenylist: [/^\/api/],
                runtimeCaching: [
                    {
                        urlPattern: function (_a) {
                            var url = _a.url;
                            return url.hostname.endsWith('supabase.co');
                        },
                        handler: 'NetworkOnly',
                    },
                ],
            },
            devOptions: {
                enabled: false,
            },
        }),
    ],
});
