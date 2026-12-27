import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';
import {handleNodeAiChatRequest} from './server/aiCsService.ts';
import {handleNodeMidtransRequest} from './server/midtransService.ts';
import {handleNodeOpsRequest} from './server/opsService.ts';
import {handleOgMetaRequest} from './server/ogMetaService.ts';
import {handleSitemapRequest} from './server/sitemapService.ts';

function apiMiddlewaresPlugin(): Plugin {
  const middleware = async (
    req: Parameters<typeof handleNodeMidtransRequest>[0],
    res: Parameters<typeof handleNodeMidtransRequest>[1],
    next: () => void
  ) => {
    const url = req.url || '';
    if (url.startsWith('/api/og-meta')) {
      await handleOgMetaRequest(req, res);
      return;
    }
    if (url === '/sitemap.xml' || url.startsWith('/api/sitemap')) {
      await handleSitemapRequest(req, res);
      return;
    }
    if (await handleNodeMidtransRequest(req, res)) return;
    if (await handleNodeOpsRequest(req, res)) return;
    const handled = await handleNodeAiChatRequest(req, res);
    if (!handled) next();
  };

  return {
    name: 'oerbanstore-server-api',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}

function heroLcpPreloadPlugin(): Plugin {
  return {
    name: 'oerbanstore-hero-lcp-preload',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!ctx.bundle) return html;
        const heroAsset = Object.keys(ctx.bundle).find((key) =>
          /hero_lookbook_streetwear_.*\.webp$/i.test(key)
        );
        if (!heroAsset) return html;
        const href = heroAsset.startsWith('/') ? heroAsset : `/${heroAsset}`;
        return {
          html,
          tags: [
            {
              tag: 'link',
              attrs: {
                rel: 'preload',
                as: 'image',
                href,
                fetchpriority: 'high',
                type: 'image/webp',
              },
              injectTo: 'head-prepend',
            },
          ],
        };
      },
    },
  };
}

export default defineConfig(() => {
  return {
    envPrefix: ['VITE_', 'supabase_project_url', 'supabase_publishable_key'],
    plugins: [react(), tailwindcss(), apiMiddlewaresPlugin(), heroLcpPreloadPlugin()],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'vendor-react',
                test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/,
                priority: 30,
              },
              {
                name: 'vendor-supabase',
                test: /node_modules[\\/]@supabase[\\/]/,
                priority: 20,
              },
              {
                name: 'vendor-icons',
                test: /node_modules[\\/]lucide-react[\\/]/,
                priority: 10,
              },
            ],
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
