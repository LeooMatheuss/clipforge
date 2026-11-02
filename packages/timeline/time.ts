import { usToSeconds, type Microseconds } from '@shared-types/types'

/** µs -> "HH:MM:SS.mmm" */
export function formatUs(us: Microseconds): string {
  const totalMs = Math.max(0, Math.round(us / 1000))
  const ms = totalMs % 1000
  const totalSec = Math.floor(totalMs / 1000)
  const s = totalSec % 60
  const m = Math.floor(totalSec / 60) % 60
  const h = Math.floor(totalSec / 3600)
  const mm = String(m).padStart(2, '0')
  const ss = String(s).padStart(2, '0')
  const mmm = String(ms).padStart(3, '0')
  return h > 0 ? `${h}:${mm}:${ss}.${mmm}` : `${mm}:${ss}.${mmm}`
}

/** µs -> "MM:SS" curto */
export function formatShort(us: Microseconds): string {
  const s = Math.round(usToSeconds(us))
  const m = Math.floor(s / 60)
  const h = Math.floor(m / 60)
  const ss = String(s % 60).padStart(2, '0')
  const mm = String(m % 60).padStart(2, '0')
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}

/** Aceita "SS", "MM:SS", "HH:MM:SS", opcional ".mmm" → µs. null se inválido. */
export function parseTimeToUs(text: string): Microseconds | null {
  const t = text.trim()
  if (!t) return null
  const parts = t.split(':')
  if (parts.length > 3) return null
  const sec = Number(parts[parts.length - 1])
  if (!Number.isFinite(sec) || sec < 0) return null
  const min = parts.length >= 2 ? Number(parts[parts.length - 2]) : 0
  const h = parts.length === 3 ? Number(parts[0]) : 0
  if (!Number.isInteger(min) || !Number.isInteger(h) || min < 0 || h < 0) return null
  // quando há minutos/horas, os campos menores devem ser < 60
  if ((parts.length >= 2 && sec >= 60) || (parts.length === 3 && min >= 60)) return null
  return Math.round((h * 3600 + min * 60 + sec) * 1e6)
}
