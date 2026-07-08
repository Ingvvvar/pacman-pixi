import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  // GitHub Pages serves the app from https://<user>.github.io/pacman-pixi/
  base: '/pacman-pixi/',
  plugins: [react()],
})
