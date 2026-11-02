import { describe, it, expect } from 'vitest'
import {
  parseSilenceLog,
  parseSceneLog,
  parseKeyframesCsv,
  invertSilences,
  scenesToRanges,
  snapToNearestKeyframe
} from '../../packages/timeline/analysis'

describe('analysis parsers', () => {
  it('parseSilenceLog extrai ranges de silêncio', () => {
    const log = `
[silencedetect @ 0x1] silence_start: 1.5
[silencedetect @ 0x1] silence_end: 3.25 | silence_duration: 1.75
[silencedetect @ 0x1] silence_start: 10
[silencedetect @ 0x1] silence_end: 11 | silence_duration: 1
`
    const r = parseSilenceLog(log)
    expect(r).toHaveLength(2)
    expect(r[0].startUs).toBe(1_500_000)
    expect(r[0].endUs).toBe(3_250_000)
  })

  it('parseSilenceLog trata silêncio aberto no fim', () => {
    const r = parseSilenceLog('[silencedetect] silence_start: 5.0')
    expect(r).toHaveLength(1)
    expect(r[0].startUs).toBe(5_000_000)
    expect(r[0].endUs).toBe(Number.MAX_SAFE_INTEGER)
  })

  it('parseSceneLog extrai pts_time das linhas showinfo', () => {
    const log = `[Parsed_showinfo_1 @ 0x1] n: 12 pts: 384 pts_time:1.6 pos: 99
[Parsed_showinfo_1 @ 0x1] n: 30 pts: 960 pts_time:4.0 pos: 200`
    const scenes = parseSceneLog(log)
    expect(scenes.map((s) => s.atUs)).toEqual([1_600_000, 4_000_000])
  })

  it('parseKeyframesCsv lê segundos de csv do ffprobe', () => {
    expect(parseKeyframesCsv('0.000000\n0.500000\n1.000000\n')).toEqual([0, 500_000, 1_000_000])
  })

  it('invertSilences produz trechos com som', () => {
    const r = invertSilences(
      [
        { startUs: 2_000_000, endUs: 4_000_000 },
        { startUs: 8_000_000, endUs: 10_000_000 }
      ],
      12_000_000,
      500_000
    )
    expect(r).toEqual([
      { startUs: 0, endUs: 2_000_000 },
      { startUs: 4_000_000, endUs: 8_000_000 },
      { startUs: 10_000_000, endUs: 12_000_000 }
    ])
  })

  it('scenesToRanges cria segmentos entre cortes respeitando mínimo', () => {
    const r = scenesToRanges(
      [{ atUs: 5_000_000, score: 0 }, { atUs: 5_100_000, score: 0 }, { atUs: 9_000_000, score: 0 }],
      12_000_000,
      1_000_000
    )
    expect(r).toEqual([
      { startUs: 0, endUs: 5_000_000 },
      { startUs: 5_100_000, endUs: 9_000_000 },
      { startUs: 9_000_000, endUs: 12_000_000 }
    ])
  })

  it('snapToNearestKeyframe faz snap dentro do raio', () => {
    expect(snapToNearestKeyframe(1_100_000, [0, 1_000_000, 2_000_000], 200_000)).toBe(1_000_000)
    expect(snapToNearestKeyframe(1_500_000, [0, 1_000_000, 2_000_000], 200_000)).toBe(1_500_000)
  })
})
