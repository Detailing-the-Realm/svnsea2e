const path = require('path');

const config = {
  root: 'src/',
  base: '/systems/svnsea2e/',
  publicDir:  path.resolve(__dirname, 'public'),
  server: {
    port: 30001,
    open: true,
    proxy: {
      '^(?!/systems/svnsea2e)': 'http://localhost:30000/',
      '/socket.io': {
        target: 'ws://localhost:30000',
        ws: true,
      },
    }
  },
  build: {
    outDir: path.resolve(__dirname, 'dist'),
    // Not emptied: Foundry locks dist/packs while running, and vite would delete the rest of the live
    // system before failing on them. tools/packs.mjs empties each pack it rebuilds.
    // shortcut: a file removed from public/ stays in dist/ until deleted by hand.
    emptyOutDir: false,
    sourcemap: true,
    lib: {
      name: 'svnsea2e',
      entry: path.resolve(__dirname, 'src/svnsea2e.mjs'),
      formats: ['es'],
      fileName: 'svnsea2e'
    },
    rollupOptions: {
      output: {
        assetFileNames: "svnsea2e.[ext]",
      },
    },
  },
}

export default config;
