import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'path'

// packages/* são módulos lógicos do monorepo (estrutura §19 do spec),
// resolvidos por alias — cada um tem responsabilidade definida, sem workspace npm.
const pkg = {
  '@shared-types': resolve(__dirname, 'packages/shared-types'),
  '@media-engine': resolve(__dirname, 'packages/media-engine'),
  '@export-engine': resolve(__dirname, 'packages/export-engine'),
  '@job-manager': resolve(__dirname, 'packages/job-manager'),
  '@storage': resolve(__dirname, 'packages/storage'),
  '@timeline': resolve(__dirname, 'packages/timeline'),
  '@hardware-manager': resolve(__dirname, 'packages/hardware-manager'),
  '@core': resolve(__dirname, 'packages/core'),
  '@preload': resolve(__dirname, 'apps/desktop/preload')
}

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    resolve: { alias: pkg },
    build: {
      rollupOptions: {
        input: { index: resolve(__dirname, 'apps/desktop/electron/index.ts') }
      }
    }
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    resolve: { alias: pkg },
    build: {
      rollupOptions: {
        input: { index: resolve(__dirname, 'apps/desktop/preload/index.ts') }
      }
    }
  },
  renderer: {
    root: 'apps/desktop/renderer',
    resolve: { alias: pkg },
    plugins: [react()],
    build: {
      rollupOptions: {
        input: { index: resolve(__dirname, 'apps/desktop/renderer/index.html') }
      }
    }
  }
})
