import { describe, it, expect } from 'vitest'
import {
  splitSegmentAt,
  duplicateSegment,
  mergeWithNext,
  moveSegment,
  buildSegmentFromMarks,
  MIN_SEGMENT_US
} from '../../packages/timeline/segments'
import type { Segment } from '../../packages/shared-types/types'

const seg = (id: string, startUs: number, endUs: number, order = 0): Segment => ({
  id,
  projectId: 'p1',
  mediaId: 'm1',
  name: `seg-${id}`,
  startUs: startUs as Segment['startUs'],
  endUs: endUs as Segment['endUs'],
  order,
  createdAt: 1
})

describe('timeline/segments', () => {
  it('buildSegmentFromMarks cria segmento dos marcadores', () => {
    const s = buildSegmentFromMarks('m1', 'p1', 1_000_000 as Segment['startUs'], 5_000_000 as Segment['endUs'], 'c1', 0)
    expect(s.startUs).toBe(1_000_000)
    expect(s.endUs).toBe(5_000_000)
    expect(s.name).toBe('c1')
  })

  it('splitSegmentAt divide em A/B no ponto', () => {
    const next = splitSegmentAt([seg('a', 0, 10_000_000)], 'a', 4_000_000 as Segment['startUs'])
    expect(next).toHaveLength(2)
    expect(next![0].endUs).toBe(4_000_000)
    expect(next![1].startUs).toBe(4_000_000)
  })

  it('splitSegmentAt rejeita ponto muito perto das bordas', () => {
    expect(splitSegmentAt([seg('a', 0, 10_000_000)], 'a', MIN_SEGMENT_US as Segment['startUs'])).toBeNull()
    expect(splitSegmentAt([seg('a', 0, 10_000_000)], 'a', 10_000_000 - MIN_SEGMENT_US + 1 as Segment['startUs'])).toBeNull()
  })

  it('duplicateSegment insere cópia logo após', () => {
    const next = duplicateSegment([seg('a', 0, 5_000_000)], 'a')!
    expect(next).toHaveLength(2)
    expect(next[1].name).toContain('(cópia)')
    expect(next[1].id).not.toBe(next[0].id)
  })

  it('mergeWithNext une com o seguinte da mesma mídia', () => {
    const list = [seg('a', 0, 5_000_000, 0), seg('b', 5_000_000, 10_000_000, 1)]
    const next = mergeWithNext(list, list, 'a')!
    expect(next).toHaveLength(1)
    expect(next[0].endUs).toBe(10_000_000)
  })

  it('moveSegment troca ordem com vizinho', () => {
    const list = [seg('a', 0, 5_000_000, 0), seg('b', 5_000_000, 10_000_000, 1)]
    const next = moveSegment(list, list, 'b', -1)!
    expect(next.find((x) => x.id === 'b')!.order).toBe(0)
    expect(next.find((x) => x.id === 'a')!.order).toBe(1)
  })
})
