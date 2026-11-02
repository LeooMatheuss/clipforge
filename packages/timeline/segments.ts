import type { Segment, Microseconds } from '@shared-types/types'

/** Distância mínima entre início/fim de um segmento (50 ms). */
export const MIN_SEGMENT_US = 50_000

/** Cria o segmento a partir dos marcadores In/Out. */
export function buildSegmentFromMarks(
  mediaId: string,
  projectId: string,
  startUs: Microseconds,
  endUs: Microseconds,
  name: string,
  order: number
): Segment {
  return {
    id: crypto.randomUUID(),
    projectId,
    mediaId,
    name,
    startUs,
    endUs,
    order,
    createdAt: Date.now()
  }
}

/** Divide um segmento em dois no tempo `atUs`; retorna null se o ponto for inválido. */
export function splitSegmentAt(
  segments: Segment[],
  segmentId: string,
  atUs: Microseconds
): Segment[] | null {
  const s = segments.find((x) => x.id === segmentId)
  if (!s || atUs <= s.startUs + MIN_SEGMENT_US || atUs >= s.endUs - MIN_SEGMENT_US) return null
  const a: Segment = { ...s, endUs: atUs, name: `${s.name} A` }
  const b: Segment = {
    ...s,
    id: crypto.randomUUID(),
    startUs: atUs,
    name: `${s.name} B`,
    createdAt: Date.now()
  }
  const idx = segments.findIndex((x) => x.id === segmentId)
  const next = [...segments]
  next.splice(idx, 1, a, b)
  return next.map((x, i) => ({ ...x, order: i }))
}

/** Duplica um segmento logo após o original. */
export function duplicateSegment(segments: Segment[], segmentId: string): Segment[] | null {
  const idx = segments.findIndex((x) => x.id === segmentId)
  if (idx < 0) return null
  const s = segments[idx]
  const copy: Segment = {
    ...s,
    id: crypto.randomUUID(),
    name: `${s.name} (cópia)`,
    createdAt: Date.now()
  }
  const next = [...segments]
  next.splice(idx + 1, 0, copy)
  return next.map((x, i) => ({ ...x, order: i }))
}

/** Mescla um segmento com o seguinte na lista visível (mesma mídia). */
export function mergeWithNext(allSegments: Segment[], orderedVisible: Segment[], segmentId: string): Segment[] | null {
  const idx = orderedVisible.findIndex((x) => x.id === segmentId)
  const next = orderedVisible[idx + 1]
  const s = orderedVisible[idx]
  if (!next || !s) return null
  const merged: Segment = { ...s, endUs: next.endUs }
  const all = allSegments
    .filter((x) => x.id !== next.id)
    .map((x) => (x.id === s.id ? merged : x))
  return all.map((x, i) => ({ ...x, order: i }))
}

/** Troca a ordem de um segmento com o vizinho (dir: -1 sobe, +1 desce). */
export function moveSegment(allSegments: Segment[], orderedVisible: Segment[], segmentId: string, dir: -1 | 1): Segment[] | null {
  const idx = orderedVisible.findIndex((x) => x.id === segmentId)
  const s = orderedVisible[idx]
  const swapWith = orderedVisible[idx + dir]
  if (!s || !swapWith) return null
  return allSegments.map((x) => {
    if (x.id === s.id) return { ...x, order: swapWith.order }
    if (x.id === swapWith.id) return { ...x, order: s.order }
    return x
  })
}
