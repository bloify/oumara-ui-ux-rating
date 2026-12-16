import { fileURLToPath, URL } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

// Browsers refuse ES module scripts loaded from file:// (origin null). The report must open by
// double-clicking report/index.html, so build one classic IIFE bundle and strip module/crossorigin attrs.
function classicScriptTags(): Plugin {
  return {
    name: 'oumara-classic-script-tags',
    enforce: 'post',
    transformIndexHtml(html) {
      return html
        .replace(/<script type="module" crossorigin src="([^"]+)"><\/script>/g, '<script defer src="$1"></script>')
        .replace(/<link rel="stylesheet" crossorigin href="([^"]+)">/g, '<link rel="stylesheet" href="$1">')
        .replace(/<link rel="modulepreload"[^>]*>\s*/g, '')
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [
    vue({
      template: {
        compilerOptions: {
          isCustomElement: (tag) => tag.startsWith('uiset-') || tag.startsWith('ui-'),
        },
      },
    }),
    tailwindcss(),
    classicScriptTags(),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      'shiki/core': fileURLToPath(new URL('./src/shims/shiki-core.ts', import.meta.url)),
      'shiki/engine/javascript': fileURLToPath(new URL('./src/shims/shiki-core.ts', import.meta.url)),
      'shiki/langs': fileURLToPath(new URL('./src/shims/shiki-core.ts', import.meta.url)),
    },
  },
  build: {
    outDir: 'dist',
    assetsDir: 'app',
    emptyOutDir: true,
    modulePreload: false,
    target: 'es2022',
    rollupOptions: {
      output: {
        format: 'iife',
        inlineDynamicImports: true,
      },
    },
  },
})
