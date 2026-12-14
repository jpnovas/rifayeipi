import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  // Para GitHub Pages (project site) se define BASE_PATH=/rifayeipi/ en el workflow.
  // Para Vercel/local queda en '/'.
  base: process.env.BASE_PATH || '/',
  plugins: [react()],
  server: { port: 5173, host: true },
  preview: { port: 4173, host: true },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom'],
          firebase: ['firebase/app', 'firebase/firestore'],
          spreadsheet: ['xlsx'],
          pdf: ['jspdf', 'jspdf-autotable'],
        },
      },
    },
  },
})
