export const wedding = {
  groom: '천민재',
  bride: '유민지',
  date: '2027-06-12',
  time: '11:00',
  music: { file: 'june-light.mp3', title: '유월의 빛' },
  venue: '웨딩여율리',
  hall: '라온제나홀',
  address: '서울 영등포구 국제금융로6길 26 한국노총빌딩',
  venueLink: '',
  directions: [] as { label: string; note: string }[],
  story: [
    '처음엔 함께 보고 싶은\n풍경이 참 많았습니다.',
    '어느새 그 풍경보다\n옆에서 웃는 얼굴이 더 좋았습니다.',
    '이제는 그 사람과 나란히\n한평생을 걷기로 했습니다.',
  ],
  // Watercolor artwork for the opening only.
  album: [
    { src: 'wedding-look.webp', alt: '꽃 사이에서 서로 마주 보고 웃는 민재와 민지' },
    { src: 'seaside.webp', alt: '바위 위에 나란히 앉아 바다를 바라보는 두 사람' },
    { src: 'cafe-groom.webp', alt: '카페에서 마주 본 민재' },
    { src: 'cafe-bride.webp', alt: '카페에서 마주 본 민지' },
    { src: 'road.webp', alt: '꽃이 핀 길을 손잡고 나란히 걷는 두 사람' },
  ],
  greeting: [
    '햇살이 길어지고 잎이 짙어지는 6월,\n저희 두 사람이 부부가 됩니다.',
    '함께 웃고, 서로에게 기대며\n평범한 하루하루를 소중히 가꾸겠습니다.',
    '저희의 첫걸음에 함께해 주시면\n더없이 기쁘겠습니다.',
  ],
  contacts: [] as { label: string; phone: string }[],
  accounts: [] as { label: string; bank: string; holder: string; number: string }[],
  // Replace these samples independently of the illustrated story.
  gallery: [
    { src: 'snaps/sample-01.webp', alt: '햇살이 비치는 아치형 문 앞에 나란히 선 두 사람' },
    { src: 'snaps/sample-02.webp', alt: '아이보리색 천 위에 놓인 하얀 부케' },
    { src: 'snaps/sample-03.webp', alt: '긴 베일을 날리며 정원을 걷는 신부' },
    { src: 'snaps/sample-04.webp', alt: '나무 그늘에서 서로 맞잡은 두 손과 부케' },
    { src: 'snaps/sample-05.webp', alt: '창가에서 베일을 쓴 신부의 뒷모습을 담은 흑백 사진' },
    { src: 'snaps/sample-06.webp', alt: '나뭇잎 사이로 해가 비치는 산책길을 함께 걷는 두 사람' },
  ],
}

export const [year, month, day] = wedding.date.split('-').map(Number)
const [hour, minute] = wedding.time.split(':').map(Number)
export const start = new Date(wedding.date + 'T' + wedding.time + ':00+09:00')
export const weekday = '일월화수목금토'[new Date(wedding.date).getUTCDay()]
export const koreanDate = `${year}년 ${month}월 ${day}일 ${weekday}요일`
export const koreanTime = `${hour < 12 ? '오전' : '오후'} ${hour%12 || 12}시${minute ? ' '+minute+'분' : ''}`
export const names = wedding.groom + ' · ' + wedding.bride
export const description = [koreanDate, koreanTime, '｜', wedding.venue].join(' ')
