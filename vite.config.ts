import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: { port: 5173 },
  // Base RELATIVE : le meme build sert en local et sous GitHub Pages (/lwscout-web/).
  // La navigation du site est en hash (#joueurs), aucun chemin absolu n'en depend.
  base: './',
})
