import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';
import {handleNodeAiChatRequest} from './server/aiCsService.ts';

function aiCustomerServicePlugin(): Plugin {
  return {
    name: 'oerbanstore-ai-cs-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const handled = await handleNodeAiChatRequest(req, res);
        if (!handled) next();
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const handled = await handleNodeAiChatRequest(req, res);
        if (!handled) next();
      });
    },
  };
}

export default defineConfig(() => {
  return {
    envPrefix: ['VITE_', 'supabase_'],
    plugins: [react(), tailwindcss(), aiCustomerServicePlugin()],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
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
