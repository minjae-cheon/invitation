export const phases = ['먼저 확인할 일', '3월부터 4월까지', '5월 마무리', '선택 사항'] as const
export type PrepTask = {
  id: string
  title: string
  phase: 0 | 1 | 2 | 3
  steps: [key: string, text: string, when?: string][]
  due?: string
}

// Keys identify work across edits. A reordered or renamed task keeps its checks.
export const tasks: PrepTask[] = [
  { id: 'studio', title: '스튜디오', phase: 0, steps: [
    ['schedule', '{studio} 촬영일과 사진 셀렉일 확인하기'],
    ['rush', '청첩장용 보정본 3~5장을 먼저 받을 수 있는지 문의하기'],
    ['jpg', '원본 JPG 파일 받기', '5월 초까지'],
    ['finish', '청첩장용 사진 완성하기. 미리 받기 어렵다면 외부 보정 맡기기', '5월 중순 발송 전'],
  ] },
  { id: 'dress', title: '드레스', phase: 0, steps: [
    ['reserve', '{studio} 제휴 드레스숍에 본식일 예약이 가능한지 확인하기'],
    ['fitting', '피팅하고 드레스숍 결정하기', '지금'],
    ['alter', '본식 드레스 가봉하기', '4월 말~5월 중순'],
  ] },
  { id: 'makeup', title: '헤어·메이크업', phase: 0, steps: [
    ['reserve', '{studio} 제휴 숍에 6월 12일 오전 예약이 가능한지 확인하기'],
  ] },
  { id: 'route', title: '본식 동선', phase: 0, steps: [
    ['arrival', '{venue}에 몇 시까지 도착해야 하는지 확인하기'],
    ['finish', '이동 시간을 고려해 헤어·메이크업 종료 시각 정하기'],
    ['change', '본식 드레스를 어디에서 입을지 정하기'],
  ] },
  { id: 'trip', title: '신혼여행', phase: 0, steps: [
    ['place', '여행지와 날짜 정하기'], ['passport', '두 사람의 여권과 유효기간 확인하기'],
    ['flight', '항공편 확인하기'], ['stay', '숙소 확인하기'],
  ] },
  { id: 'meeting', title: '상견례', phase: 0, steps: [
    ['date', '양가와 날짜 조율하기', '3월까지'], ['place', '장소 정하기', '3월까지'],
  ] },
  { id: 'home', title: '신혼집·혼수', phase: 0, steps: [
    ['move', '이사할지 먼저 결정하기'],
  ] },
  { id: 'guests', title: '하객 명단', phase: 1, steps: [
    ['lists', '양가 하객 명단 정리하기', '3월부터'],
    ['guarantee', '{venue}에 성인 보증 인원{guarantee}과 최종 변경·전달 기한 확인하기'],
  ] },
  { id: 'cards', title: '청첩장', phase: 1, steps: [
    ['order', '종이 청첩장 주문하기', '3월'],
    ['meet', '청첩장 모임을 잡고 직접 전달하기', '4월부터'],
    ['send', '보정 사진을 반영해 모바일 청첩장 발송하기', '5월 중순 이후'],
  ] },
  { id: 'suit', title: '신랑 예복', phase: 1, steps: [
    ['rental', '본식 예복 대여 예약하기', '3~4월'],
  ] },
  { id: 'hanbok', title: '혼주 한복', phase: 1, steps: [
    ['ask', '양가 어머님께 한복 착용 여부 여쭤보기', '3~4월'],
    ['fitting', '대여가 필요하면 피팅까지 마치기'],
  ] },
  { id: 'formal', title: '혼주 정장', phase: 1, steps: [
    ['tailor', '맞춤 정장이 필요한지 미리 여쭙고, 맞추신다면 일찍 예약하기'],
    ['check', '아버님이 입으실 기존 정장 확인하기', '4월쯤'],
  ] },
  { id: 'ceremony', title: '식순·역할', phase: 1, steps: [
    ['host', '사회자 정하기', '3월부터'], ['song', '축가 담당 정하기', '3월부터'],
    ['desk', '축의대 담당 정하기', '3월부터'], ['order', '본식 식순 확정하기', '5월'],
  ] },
  { id: 'tasting', title: '시식', phase: 2, due: '05-12', steps: [
    ['reserve', '{venue} 시식 미리 예약하기'], ['visit', '시식 다녀오기', '5월 12일까지'],
  ] },
  { id: 'family', title: '혼주 헤어·메이크업', phase: 2, due: '05-15', steps: [
    ['replace', '혼주 1명을 다른 분으로 대체할 수 있는지 확인하기'],
    ['time', '받으실 분과 시간 정하기'], ['apply', '혼주 헤어·메이크업 신청하기', '5월 15일까지'],
  ] },
  { id: 'flowers', title: '부케', phase: 2, steps: [
    ['choose', '본식 드레스에 맞춰 예식장 옵션과 외부 주문 중 결정하기', '5월 중순 이후'],
  ] },
  { id: 'hair', title: '헤어 변형', phase: 3, steps: [
    ['visit', '촬영일이 정해지면 {studio}에 외부 출장 가능 여부 문의하기'],
    ['second', '본식 2부 헤어 변형은 별도로 결정하기'],
  ] },
  { id: 'snap', title: '아이폰 스냅', phase: 3, steps: [
    ['decide', '본식 당일 사진과 짧은 영상이 꼭 필요한 경우에만 검토하기'],
  ] },
]
