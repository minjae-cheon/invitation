// The comparison page keeps all three treatments of the same story.
export const openings = [
  { id: 'a', name: '꽃물', note: '꽃 위로 번지는 자줏빛 손글씨' },
  { id: 'b', name: '저녁빛', note: '저녁 그늘에 빛나는 흰 손글씨' },
  { id: 'c', name: '정원의 창', note: '꽃 아치 위에 쓰는 초록빛 손글씨' },
] as const

export type Opening = typeof openings[number]['id']
