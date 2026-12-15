import { wedding } from './wedding.ts'

export const phases = ['예약과 계약', '미리 준비할 일', '3월', '3~4월', '5월', '본식 당일'] as const
export type PrepField = {
  key: string
  label: string
  type?: 'text' | 'date' | 'time' | 'number' | 'tel'
  placeholder?: string
  extra?: boolean
}
export type PrepTask = {
  id: string
  title: string
  infoTitle?: string
  phase: 0 | 1 | 2 | 3 | 4 | 5
  optional?: boolean
  fields: PrepField[]
  steps: [key: string, text: string, when?: string][]
  due?: string
  dueStep?: string
}

const vendorExtras: PrepField[] = [
  { key: 'contact', label: '담당자 연락처', type: 'tel', extra: true },
  { key: 'contractTotal', label: '계약 금액 (원)', type: 'number', extra: true },
  { key: 'prepaid', label: '계약금·기납부액 (원)', type: 'number', extra: true },
]

// Stable keys own the saved record and its relative deadlines. Change where
// a step appears with todoLinks, never by renaming the storage key.
export type TodoLink = [owner: string, related: string]
export const todoLinks: Record<string, TodoLink> = {
  'guests.guarantee': ['venue', 'guests'],
  'tasting.reserve': ['venue', 'tasting'],
  'family.replace': ['venue', 'family'],
  'family.apply': ['venue', 'family'],
  'venue.options': ['venue', 'ceremony'],
  'venue.parking': ['venue', 'cards'],
  'studio.rush': ['studio', 'cards'],
  'studio.finish': ['studio', 'cards'],
  'dress.reserve': ['dress', 'studio'],
  'makeup.reserve': ['makeup', 'studio'],
  'hair.visit': ['hair', 'studio'],
  'guests.lists': ['guests', 'cards'],
  'flowers.choose': ['flowers', 'dress'],
}

export const tasks: PrepTask[] = [
  {
    id: 'venue', title: '웨딩홀', phase: 0,
    fields: [
      { key: 'venue', label: '웨딩홀 이름', placeholder: wedding.venue },
      { key: 'hall', label: '예식 홀', placeholder: wedding.hall },
      { key: 'date', label: '예식일', type: 'date', placeholder: wedding.date },
      { key: 'time', label: '예식 시간', type: 'time', placeholder: wedding.time },
      { key: 'contact', label: '담당자 연락처', type: 'tel' },
      { key: 'arrangements', label: '홀 이용 안내', placeholder: '연회장 위치, 주차 등' },
    ],
    steps: [
      ['contract', '계약서에서 예식 일시와 홀, 예약 변경 조건 확인하기', '지금'],
      ['arrival', '{venue}에 몇 시까지 도착해야 하는지 확인하기', '지금'],
      ['options', '홀 장식과 음향 등 기본 제공 항목 확인하기'],
      ['parking', '하객 주차와 연회장 이용 방법 확인하기'],
    ],
  },
  {
    id: 'studio', title: '스튜디오', phase: 0, infoTitle: '촬영 계약과 일정',
    fields: [
      { key: 'studio', label: '스튜디오 이름' },
      { key: 'shootDate', label: '촬영일', type: 'date' },
      { key: 'shootTime', label: '촬영 시간', type: 'time' },
      { key: 'selectDate', label: '사진 셀렉일', type: 'date' },
      { key: 'originalsDate', label: '원본 수령일', type: 'date' },
      { key: 'retouchDate', label: '보정본 수령일', type: 'date' },
      ...vendorExtras,
    ],
    steps: [
      ['schedule', '{studio} 촬영일과 사진 셀렉일 확인하기', '지금'],
      ['rush', '청첩장용 보정본 3~5장을 먼저 받을 수 있는지 문의하기', '지금'],
      ['jpg', '원본 JPG 파일 받기', '5월 초까지'],
      ['finish', '청첩장용 사진 완성하기. 미리 받기 어렵다면 외부 보정 맡기기', '5월 중순 발송 전'],
    ],
  },
  {
    id: 'dress', title: '드레스', phase: 0, infoTitle: '드레스 계약과 가봉 일정',
    fields: [
      { key: 'shop', label: '드레스숍' },
      { key: 'style', label: '선택한 드레스', placeholder: '디자인이나 모델명' },
      { key: 'fittingDate', label: '피팅일', type: 'date' },
      { key: 'fittingTime', label: '피팅 시간', type: 'time' },
      { key: 'alterDate', label: '본식 가봉일', type: 'date' },
      { key: 'alterTime', label: '가봉 시간', type: 'time' },
      ...vendorExtras,
    ],
    steps: [
      ['reserve', '{studio} 제휴 드레스숍에 본식일 예약이 가능한지 확인하기', '지금'],
      ['fitting', '피팅하고 드레스숍 결정하기', '지금'],
      ['alter', '본식 드레스 가봉하기', '4월 말~5월 중순'],
      ['change', '본식 드레스를 어디에서 입을지 정하기', '4월 말~5월 중순'],
    ],
  },
  {
    id: 'makeup', title: '헤어·메이크업', phase: 0, infoTitle: '본식 헤어·메이크업 예약',
    fields: [
      { key: 'shop', label: '숍 이름' },
      { key: 'location', label: '숍 위치' },
      { key: 'start', label: '예약 시간', type: 'time' },
      { key: 'finish', label: '종료 예정 시간', type: 'time' },
      ...vendorExtras,
    ],
    steps: [
      ['reserve', '{studio} 제휴 숍에 6월 12일 오전 예약이 가능한지 확인하기', '지금'],
      ['finish', '이동 시간을 고려해 헤어·메이크업 종료 시각 정하기', '4월 말~5월 중순'],
    ],
  },
  {
    id: 'hair', title: '헤어 변형', phase: 0, optional: true, infoTitle: '출장 예약과 스타일',
    fields: [
      { key: 'shop', label: '출장 업체' },
      { key: 'looks', label: '희망 스타일' },
      { key: 'date', label: '예약일', type: 'date' },
      { key: 'time', label: '시작 시간', type: 'time' },
      { key: 'hours', label: '진행 시간', placeholder: '예상 소요 시간' },
      { key: 'second', label: '본식 2부 진행 여부' },
      ...vendorExtras,
    ],
    steps: [
      ['visit', '촬영일이 정해지면 {studio}에 외부 출장 가능 여부 문의하기'],
      ['second', '본식 2부 헤어 변형은 별도로 결정하기'],
    ],
  },
  {
    id: 'snap', title: '아이폰 스냅', phase: 0, optional: true, infoTitle: '스냅 촬영 계약과 일정',
    fields: [
      { key: 'vendor', label: '촬영 업체' },
      { key: 'package', label: '촬영 구성', placeholder: '사진·영상, 촬영 범위' },
      { key: 'time', label: '촬영 시작 시간', type: 'time' },
      { key: 'delivery', label: '파일 수령일', type: 'date' },
      ...vendorExtras,
    ],
    steps: [
      ['decide', '당일 사진과 짧은 영상이 꼭 필요한 경우에만 검토하기'],
    ],
  },
  {
    id: 'trip', title: '신혼여행', phase: 1, infoTitle: '여행 일정과 예약 정보',
    fields: [
      { key: 'destination', label: '여행지' },
      { key: 'hotel', label: '숙소' },
      { key: 'departure', label: '출발일', type: 'date' },
      { key: 'return', label: '귀국일', type: 'date' },
      { key: 'outbound', label: '가는 항공편' },
      { key: 'inbound', label: '오는 항공편' },
    ],
    steps: [
      ['place', '여행지와 날짜 정하기', '지금'], ['passport', '두 사람의 여권과 유효기간 확인하기', '지금'],
      ['flight', '항공편 확인하기'], ['stay', '숙소 확인하기'],
    ],
  },
  {
    id: 'home', title: '신혼집·혼수', phase: 1,
    // Labels for the read-only archive of earlier preparation records.
    fields: [
      { key: 'move', label: '이사 계획', placeholder: '이사 여부와 지역' },
      { key: 'date', label: '입주 예정일', type: 'date' },
      { key: 'budget', label: '혼수 예산 (원)', type: 'number' },
      { key: 'goods', label: '필요한 가전·가구' },
    ],
    steps: [
      ['move', '이사 여부 협의하기'],
    ],
  },
  {
    id: 'meeting', title: '상견례', phase: 2, infoTitle: '상견례 예약 정보',
    fields: [
      { key: 'place', label: '장소' },
      { key: 'people', label: '참석 인원 (명)', type: 'number' },
      { key: 'date', label: '상견례 날짜', type: 'date' },
      { key: 'time', label: '예약 시간', type: 'time' },
      { key: 'contact', label: '예약처 연락처', type: 'tel' },
      { key: 'menu', label: '예약 메뉴' },
    ],
    steps: [
      ['date', '양가와 날짜 조율하기', '3월까지'], ['place', '장소 정하기', '3월까지'],
    ],
  },
  {
    id: 'guests', title: '하객 명단', phase: 2, infoTitle: '예상 인원과 전달 기한',
    fields: [
      { key: 'guarantee', label: '성인 보증 인원 (명)', type: 'number' },
      { key: 'deadline', label: '최종 전달 기한', type: 'date' },
      { key: 'groomCount', label: '신랑 측 예상 (명)', type: 'number' },
      { key: 'brideCount', label: '신부 측 예상 (명)', type: 'number' },
    ],
    steps: [
      ['lists', '양가 하객 명단 정리하기', '3월부터'],
      ['guarantee', '{venue}에 성인 보증 인원{guarantee}과 최종 변경·전달 기한 확인하기', '3월부터'],
    ],
  },
  {
    id: 'cards', title: '청첩장', phase: 2, infoTitle: '주문과 발송 일정',
    fields: [
      { key: 'printer', label: '제작 업체' },
      { key: 'copies', label: '주문 수량 (부)', type: 'number' },
      { key: 'orderDate', label: '종이 청첩장 주문일', type: 'date' },
      { key: 'sendDate', label: '모바일 발송일', type: 'date' },
      ...vendorExtras,
    ],
    steps: [
      ['order', '종이 청첩장 주문하기', '3월'],
      ['meet', '청첩장 모임을 잡고 직접 전달하기', '4월부터'],
      ['send', '보정 사진을 반영해 모바일 청첩장 발송하기', '5월 중순 이후'],
    ],
  },
  {
    id: 'ceremony', title: '식순·역할', phase: 2, infoTitle: '식순과 담당자',
    fields: [
      { key: 'order', label: '본식 순서' },
      { key: 'deadline', label: '식순 전달일', type: 'date' },
      { key: 'host', label: '사회자' },
      { key: 'song', label: '축가 담당' },
      { key: 'groomDesk', label: '신랑 측 축의대' },
      { key: 'brideDesk', label: '신부 측 축의대' },
    ],
    steps: [
      ['host', '사회자 정하기', '3월부터'], ['song', '축가 담당 정하기', '3월부터'],
      ['desk', '축의대 담당 정하기', '3월부터'], ['order', '본식 식순 확정하기', '5월'],
    ],
  },
  {
    id: 'suit', title: '신랑 예복', phase: 3, infoTitle: '예복 계약과 피팅 일정',
    fields: [
      { key: 'shop', label: '예복 업체' },
      { key: 'style', label: '예복 종류', placeholder: '대여·맞춤, 색상 등' },
      { key: 'fitting', label: '피팅일', type: 'date' },
      { key: 'fittingTime', label: '피팅 시간', type: 'time' },
      { key: 'pickup', label: '수령일', type: 'date' },
      { key: 'return', label: '반납일', type: 'date' },
      ...vendorExtras,
    ],
    steps: [
      ['rental', '본식 예복 대여 예약하기', '3~4월'],
    ],
  },
  {
    id: 'hanbok', title: '혼주 한복', phase: 3, infoTitle: '한복 선택과 피팅 일정',
    fields: [
      { key: 'shop', label: '한복 업체' },
      { key: 'groom', label: '신랑 측 어머님', placeholder: '착용 여부와 색상' },
      { key: 'bride', label: '신부 측 어머님', placeholder: '착용 여부와 색상' },
      { key: 'fitting', label: '피팅일', type: 'date' },
      { key: 'pickup', label: '수령일', type: 'date' },
      { key: 'return', label: '반납일', type: 'date' },
      ...vendorExtras,
    ],
    steps: [
      ['ask', '양가 어머님께 한복 착용 여부 여쭤보기', '3~4월'],
      ['fitting', '대여가 필요하면 피팅까지 마치기'],
    ],
  },
  {
    id: 'formal', title: '혼주 정장', phase: 3, infoTitle: '정장 준비와 피팅 일정',
    fields: [
      { key: 'shop', label: '정장 업체' },
      { key: 'style', label: '착용 계획', placeholder: '기존 정장·대여·맞춤' },
      { key: 'fitting', label: '피팅일', type: 'date' },
      { key: 'fittingTime', label: '피팅 시간', type: 'time' },
      { key: 'pickup', label: '수령일', type: 'date' },
      { key: 'return', label: '반납일', type: 'date' },
      ...vendorExtras,
    ],
    steps: [
      ['tailor', '맞춤 정장이 필요한지 미리 여쭙고, 맞추신다면 일찍 예약하기', '3월'],
      ['check', '아버님이 입으실 기존 정장 확인하기', '4월쯤'],
    ],
  },
  {
    id: 'tasting', title: '시식', phase: 4, infoTitle: '시식 예약 정보', due: '05-12', dueStep: 'visit',
    fields: [
      { key: 'place', label: '시식 장소' },
      { key: 'people', label: '방문 인원 (명)', type: 'number' },
      { key: 'date', label: '시식일', type: 'date' },
      { key: 'time', label: '예약 시간', type: 'time' },
    ],
    steps: [
      ['reserve', '{venue} 시식 미리 예약하기', '시식 전'], ['visit', '시식 다녀오기'],
    ],
  },
  {
    id: 'family', title: '혼주 헤어·메이크업', phase: 4, infoTitle: '혼주별 예약 정보', due: '05-15', dueStep: 'apply',
    fields: [
      { key: 'shop', label: '예약 장소' },
      { key: 'replace', label: '인원 대체 여부' },
      { key: 'groom', label: '신랑 측 대상' },
      { key: 'groomTime', label: '신랑 측 예약 시간', type: 'time' },
      { key: 'bride', label: '신부 측 대상' },
      { key: 'brideTime', label: '신부 측 예약 시간', type: 'time' },
      ...vendorExtras,
    ],
    steps: [
      ['replace', '{venue}에 혼주 1명을 다른 분으로 대체할 수 있는지 확인하기', '신청 전'],
      ['time', '혼주 헤어·메이크업을 받을 분과 시간 정하기', '신청 전'],
      ['apply', '{venue}에 혼주 헤어·메이크업 신청하기'],
    ],
  },
  {
    id: 'flowers', title: '부케', phase: 4, infoTitle: '부케 주문과 수령 정보',
    fields: [
      { key: 'shop', label: '주문처', placeholder: '예식장 또는 꽃집' },
      { key: 'style', label: '꽃 종류·색감' },
      { key: 'delivery', label: '수령 장소' },
      { key: 'time', label: '수령 시간', type: 'time' },
      ...vendorExtras,
    ],
    steps: [
      ['choose', '본식 드레스에 맞춰 예식장 옵션과 외부 주문 중 결정하기', '5월 중순 이후'],
    ],
  },
  {
    id: 'route', title: '본식 동선', phase: 5, infoTitle: '이동 계획과 도착 시간',
    fields: [
      { key: 'changing', label: '드레스 착용 장소' },
      { key: 'transport', label: '이동 수단', placeholder: '예식장까지 타고 갈 차' },
      { key: 'departure', label: '예식장으로 출발', type: 'time' },
      { key: 'arrival', label: '예식장 도착 시간', type: 'time' },
    ],
    steps: [],
  },
]
