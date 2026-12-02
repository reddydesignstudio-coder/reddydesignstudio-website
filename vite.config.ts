import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The site is served from the root of reddydesignstudio.com, so the base path is "/".
// If you ever preview it at https://<user>.github.io/<repo>/ instead, set VITE_BASE=/<repo>/.
export default defineConfig({
  base: process.env.VITE_BASE || '/',
  plugins: [react()],
  build: {
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          firebase: ['firebase/app', 'firebase/firestore/lite'],
          react: ['react', 'react-dom', 'react-router-dom'],
        },
      },
    },
  },
})
