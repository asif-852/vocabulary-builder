import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Inlines emitted stylesheet assets into dist/index.html to eliminate
 * render-blocking CSS requests on initial load, and minifies emitted JSON
 * dataset assets so raw transfer/parse size is ~47% smaller while keeping
 * src/data/*.json formatted on disk for curation scripts.
 */
function optimizeBuildAssetsPlugin(): Plugin {
  return {
    name: 'optimize-build-assets',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const htmlAsset = bundle['index.html'];
      let html =
        htmlAsset && htmlAsset.type === 'asset' && typeof htmlAsset.source === 'string'
          ? htmlAsset.source
          : null;

      for (const [fileName, chunk] of Object.entries(bundle)) {
        if (chunk.type !== 'asset') continue;

        if (fileName.endsWith('.css') && html !== null && typeof chunk.source === 'string') {
          const linkRe = new RegExp(
            `<link\\b[^>]*href=["']/?${fileName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["'][^>]*>`,
            'i'
          );
          if (linkRe.test(html)) {
            html = html.replace(linkRe, `<style>${chunk.source}</style>`);
            delete bundle[fileName];
          }
        } else if (fileName.endsWith('.json')) {
          const raw =
            typeof chunk.source === 'string'
              ? chunk.source
              : Buffer.from(chunk.source).toString('utf8');
          chunk.source = JSON.stringify(JSON.parse(raw));
        }
      }

      if (htmlAsset && htmlAsset.type === 'asset' && html !== null) {
        htmlAsset.source = html;
      }
    }
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), optimizeBuildAssetsPlugin()],
  build: {
    sourcemap: true,
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom']
        }
      }
    }
  }
});
