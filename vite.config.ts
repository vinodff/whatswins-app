import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// Relative asset paths only for the sandboxed preview build (VITE_ROUTER=memory); real hosting uses '/'.
export default defineConfig({
  base: process.env.VITE_ROUTER === 'memory' ? './' : '/',
  plugins: [react(), tailwindcss()],
})
