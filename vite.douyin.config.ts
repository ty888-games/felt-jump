import path from 'node:path';
import { defineConfig } from 'vite';

const DOUYIN_EXTERNALS = ['./cloud-progress.js', './pointer-coordinates.js', './safe-layout.js'];

export default defineConfig({
  define: {
    'import.meta.env.VITE_PLATFORM': JSON.stringify('douyin'),
  },
  resolve: {
    alias: [
      {
        find: /.*\/audio\/SoundEngine(\.ts)?$/,
        replacement: path.resolve(__dirname, 'src/audio/DouyinSoundEngine.ts'),
      },
    ],
  },
  build: {
    outDir: 'douyin-app',
    emptyOutDir: false,
    target: 'es2020',
    minify: false,
    modulePreload: false,
    sourcemap: false,
    rollupOptions: {
      external: DOUYIN_EXTERNALS,
      preserveEntrySignatures: 'allow-extension',
      input: {
        main: path.resolve(__dirname, 'src/douyin/main.ts'),
        'scenes/feed': path.resolve(__dirname, 'src/douyin/scenes/feed.ts'),
        'scenes/detail': path.resolve(__dirname, 'src/douyin/scenes/detail.ts'),
      },
      output: {
        format: 'es',
        entryFileNames: '[name].js',
        chunkFileNames: 'chunks/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]',
      },
    },
  },
});
