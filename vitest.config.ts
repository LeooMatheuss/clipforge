import { defineConfig } from 'vitest/config'
import { resolve } from 'path'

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
  resolve: { alias: pkg },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    testTimeout: 90_000
  }
})
