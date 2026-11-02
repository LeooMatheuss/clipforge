import { getSetting, setSetting } from '@storage/repos'
import { defaultProjectsDir, cacheDir } from '@core/paths'
import {
  DEFAULT_EXPORT_SETTINGS,
  DEFAULT_SHORTCUTS,
  type AppSettings
} from '@shared-types/types'

const SETTINGS_KEY = 'app'

export function getEffectiveSettings(): AppSettings {
  const stored = getSetting<Partial<AppSettings>>(SETTINGS_KEY) ?? {}
  return {
    language: stored.language ?? 'pt-BR',
    theme: stored.theme ?? 'dark',
    defaultExportDir: stored.defaultExportDir || defaultProjectsDir(),
    concurrency: stored.concurrency ?? 2,
    defaultExportSettings: {
      ...DEFAULT_EXPORT_SETTINGS,
      ...(stored.defaultExportSettings ?? {})
    },
    thumbnailIntervalSec: stored.thumbnailIntervalSec ?? 10,
    cacheDir: stored.cacheDir || cacheDir(),
    cacheMaxMb: stored.cacheMaxMb ?? 2048,
    snapToKeyframes: stored.snapToKeyframes ?? false,
    telemetry: false,
    shortcuts: { ...DEFAULT_SHORTCUTS, ...(stored.shortcuts ?? {}) }
  }
}

export function saveSettings(settings: AppSettings): void {
  // telemetria sempre desativada por padrão — campo travado
  setSetting(SETTINGS_KEY, { ...settings, telemetry: false })
}
