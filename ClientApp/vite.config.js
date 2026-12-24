import {defineConfig} from 'vite';
export default defineConfig({build:{outDir:'../wwwroot',emptyOutDir:true,rollupOptions:{input:'src/main.jsx',output:{entryFileNames:'assets/app.js',assetFileNames:'assets/app.[ext]',chunkFileNames:'assets/chunk-[hash].js'}}}});
