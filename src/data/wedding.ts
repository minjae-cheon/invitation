export const wedding = {
  groom: '천민재',
  bride: '유민지',
  date: '2027-06-12',
  time: '11:00',
  venue: '웨딩여율리',
  hall: '라온제나홀',
  address: '서울 영등포구 국제금융로6길 26 한국노총빌딩',
  venueLink: '',
  directions: [] as { label: string; note: string }[],
  greeting: [
    '햇살이 길어지고 잎이 짙어지는 6월,\n저희 두 사람이 부부가 됩니다.',
    '함께 웃고, 서로에게 기대며\n평범한 하루하루를 소중히 가꾸겠습니다.',
    '저희의 첫걸음에 함께해 주시면\n더없이 기쁘겠습니다.',
  ],
  contacts: [] as { label: string; phone: string }[],
  accounts: [] as { label: string; bank: string; holder: string; number: string }[],
  gallery: [
    { src: 'sunset-smile.webp', alt: '노을 아래 브이를 그리는 민지와 나란히 미소 짓는 민재' },
    { src: 'together.webp', alt: '머리를 맞대고 나란히 찍은 두 사람의 셀카' },
    { src: 'photo-booth.webp', alt: '포토부스에서 두 손으로 볼을 감싼 민지와 어깨를 감싸 안은 민재' },
    { src: 'cafe-groom.webp', alt: '따뜻한 조명 아래에서 한 손으로 볼을 괸 민재' },
    { src: 'cafe-bride.webp', alt: '맞은편에서 똑같이 볼을 괴고 미소 짓는 민지' },
    { src: 'city-lights.webp', alt: '다리 위 불빛이 내려다보이는 창 앞에서 환하게 웃는 두 사람' },
    { src: 'escalator.webp', alt: '에스컬레이터에서 고개를 들어 바라보는 민재' },
    { src: 'bubbles.webp', alt: '물방울 사이에서 브이를 그리는 민재와 볼에 손가락을 댄 민지' },
    { src: 'candle.webp', alt: '작은 디저트에 촛불을 켜고 어깨를 기댄 두 사람' },
    { src: 'seaside.webp', alt: '바위 위에 나란히 앉아 푸른 바다를 바라보는 두 사람' },
    { src: 'sunset-sun.webp', alt: '주황빛 해를 등지고 어깨를 맞댄 민지와 민재' },
    { src: 'lanterns.webp', alt: '파란 물방울 조명 아래에서 웃는 두 사람' },
    { src: 'palace.webp', alt: '고궁의 불빛 아래에서 함께한 밤' },
    { src: 'pink-lights.webp', alt: '분홍빛 전시장에서 브이를 그리며 찍은 셀카' },
    { src: 'window.webp', alt: '커피를 들고 크리스마스 장식이 놓인 쇼윈도를 구경하는 모습' },
    { src: 'tree.webp', alt: '크리스마스트리 앞에서 동그란 안경을 쓰고 웃는 민지' },
    { src: 'starlight.webp', alt: '도서관에 걸린 별 조명을 함께 올려다보는 두 사람' },
    { src: 'wedding.webp', alt: '바닷가에서 민재의 어깨에 기댄 민지와 함께 웃는 웨딩 사진' },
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
