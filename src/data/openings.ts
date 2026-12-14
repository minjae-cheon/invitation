// Draft treatments live under /intro/ so the shared invitation stays unchanged.
export const openings = [
  { id: 'a', name: '꽃물', note: '꽃 위로 번지는 자줏빛 손글씨' },
  { id: 'b', name: '저녁빛', note: '저녁 그늘에 빛나는 흰 손글씨' },
  { id: 'c', name: '정원의 창', note: '꽃 아치 위에 쓰는 초록빛 손글씨' },
] as const

export type Opening = typeof openings[number]['id']

export const draftStory = [
  '처음엔 둘이 해 보고 싶은 일이\n참 많았습니다.',
  '언제부턴가 특별한 일 없이\n그저 마주 앉아 있어도 좋았습니다.',
  '그래서 이 사람과 나란히\n평생을 걸어가려 합니다.',
]
