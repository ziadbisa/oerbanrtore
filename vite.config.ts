import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';
import {handleNodeAiChatRequest} from './server/aiCsService.ts';
import {handleNodeContentAgentRequest} from './server/contentAgentService.ts';
import {handleNodeMidtransRequest} from './server/midtransService.ts';

function apiMiddlewaresPlugin(): Plugin {
  return {
    name: 'oerbanstore-server-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (await handleNodeMidtransRequest(req, res)) return;
        if (await handleNodeContentAgentRequest(req, res)) return;
        const handled = await handleNodeAiChatRequest(req, res);
        if (!handled) next();
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (await handleNodeMidtransRequest(req, res)) return;
        if (await handleNodeContentAgentRequest(req, res)) return;
        const handled = await handleNodeAiChatRequest(req, res);
        if (!handled) next();
      });
    },
  };
}

export default defineConfig(() => {
  return {
    envPrefix: ['VITE_', 'supabase_'],
    plugins: [react(), tailwindcss(), apiMiddlewaresPlugin()],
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
