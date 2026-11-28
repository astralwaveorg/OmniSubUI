import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

const revision = process.env.CF_PAGES_COMMIT_SHA || process.env.GITHUB_SHA || process.env.APP_REVISION || 'local';

function versionAsset() {
  return {
    name: 'version-asset',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: `${JSON.stringify({ revision })}\n`,
      });
    },
  };
}

function hostedAssetRevision() {
  return {
    name: 'hosted-asset-revision',
    transformIndexHtml: {
      order: 'post',
      handler: (html) => html.replace(
        /(["'])\/assets\/(app\.js|style\.css)\1/g,
        (_, quote, file) => `${quote}/assets/${file}?v=${encodeURIComponent(revision)}${quote}`,
      ),
    },
  };
}

export default defineConfig(({ mode }) => {
  const hosted = mode === 'hosted';
  return {
    plugins: [vue(), versionAsset(), ...(hosted ? [hostedAssetRevision()] : [])],
    define: {
      'import.meta.env.APP_REVISION': JSON.stringify(revision),
      'import.meta.env.OMNISUB_HOSTED': JSON.stringify(hosted),
    },
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    build: {
      sourcemap: false,
      ...(hosted ? {
        cssCodeSplit: false,
        modulePreload: false,
        rolldownOptions: {
          output: {
            codeSplitting: false,
            entryFileNames: 'assets/app.js',
            assetFileNames: ({ names }) => names.some((name) => name.endsWith('.css'))
              ? 'assets/style.css'
              : 'assets/[name]-[hash][extname]',
          },
        },
      } : {}),
    },
  };
});
