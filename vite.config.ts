import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: { port: 5173 },
  // GitHub Pages sert le site sous /lwscout-web/ ; en local la racine reste /.
  base: process.env.GITHUB_ACTIONS ? '/lwscout-web/' : '/',
})
