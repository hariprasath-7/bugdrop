import { defineConfig } from 'tsup';

export default defineConfig([
  {
    entry: ['src/index.ts'],
    format: ['esm', 'cjs'],
    dts: true,
    clean: true,
    sourcemap: true,
    target: 'es2022',
  },
  {
    entry: { bugdrop: 'src/global.ts' },
    format: ['iife'],
    globalName: 'BugDrop',
    noExternal: [/.*/],
    minify: true,
    sourcemap: true,
    target: 'es2022',
    outExtension: () => ({ js: '.global.js' }),
  },
]);
