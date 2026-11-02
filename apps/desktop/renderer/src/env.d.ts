import type { ClipForgeApi } from '@preload/index'

declare global {
  interface Window {
    clipforge: ClipForgeApi
  }
}

export {}
