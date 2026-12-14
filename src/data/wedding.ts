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
  // The opening uses the first five prints. The rest are in its photo viewer.
  album: [
    { src: 'wedding-look.webp', alt: '꽃 사이에서 서로 마주 보고 웃는 민재와 민지' },
    { src: 'seaside.webp', alt: '바위 위에 나란히 앉아 바다를 바라보는 두 사람' },
    { src: 'cafe-groom.webp', alt: '카페에서 마주 본 민재' },
    { src: 'cafe-bride.webp', alt: '카페에서 마주 본 민지' },
    { src: 'road.webp', alt: '꽃이 핀 길을 손잡고 나란히 걷는 두 사람' },
    { src: 'wedding.webp', alt: '푸른 바다 앞에서 머리를 맞댄 두 사람' },
    { src: 'starlight.webp', alt: '별빛 아래의 두 사람' },
    { src: 'together.webp', alt: '어깨를 나란히 하고 찍은 사진' },
    { src: 'city-lights.webp', alt: '야경을 보던 밤' },
    { src: 'candle.webp', alt: '둘이서 촛불을 켜고' },
  ],
  greeting: [
    '햇살이 길어지고 잎이 짙어지는 6월,\n저희 두 사람이 부부가 됩니다.',
    '함께 웃고, 서로에게 기대며\n평범한 하루하루를 소중히 가꾸겠습니다.',
    '저희의 첫걸음에 함께해 주시면\n더없이 기쁘겠습니다.',
  ],
  contacts: [] as { label: string; phone: string }[],
  accounts: [] as { label: string; bank: string; holder: string; number: string }[],
  gallery: [
    { src: 'wedding.webp', alt: '푸른 바다 앞에서 머리를 맞대고 미소 짓는 신랑 민재와 신부 민지' },
    { src: 'seaside.webp', alt: '바위 위에 나란히 앉아 푸른 바다를 바라보는 두 사람' },
    { src: 'together.webp', alt: '줄무늬 티셔츠를 입은 민지와 머리를 맞댄 민재의 셀카' },
    { src: 'cafe-bride.webp', alt: '카페에서 한 손으로 볼을 괴고 옆을 보며 미소 짓는 민지' },
    { src: 'lanterns.webp', alt: '파란 물방울 조명 아래에서 웃는 두 사람' },
    { src: 'pink-lights.webp', alt: '분홍빛 전시장에서 브이를 그리며 찍은 셀카' },
    { src: 'window.webp', alt: '커피를 들고 크리스마스 장식이 놓인 쇼윈도를 구경하는 모습' },
    { src: 'tree.webp', alt: '크리스마스트리 앞에서 동그란 안경을 쓰고 웃는 민지' },
    { src: 'starlight.webp', alt: '도서관에 걸린 별 조명을 함께 올려다보는 두 사람' },
    { src: 'wedding-look.webp', alt: '꽃 사이에서 서로를 바라보며 웃는 턱시도 차림의 민재와 드레스를 입은 민지' },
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
