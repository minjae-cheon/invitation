# 천민재 · 유민지 모바일 청첩장

2027년 6월 12일 토요일 오전 11시, 웨딩여율리. Astro와 TypeScript로 정적 청첩장과 하객 스냅을 빌드합니다. 하객은 로그인 없이 이용하고, 운영자는 Supabase Dashboard에서 명단과 사진을 확인합니다.

## 실행

Node.js 24와 npm을 사용합니다.

```sh
npm ci
npm run dev
```

개발 서버의 `/`는 청첩장이고 `/snap/`은 하객 스냅입니다. 서버에서 출력한 주소를 사용하세요. 환경 변수가 없으면 **데모**입니다. 참석 여부와 축하 인사는 저장하지 않습니다. 사진과 영상은 기기에서만 미리 보고 전송 과정만 재현합니다.

```sh
npm run check
npm run build
npm run test:dist
npm run preview
```

배포 빌드와 미리보기에서는 GitHub Pages 경로를 사용합니다.

| 경로 | 용도 |
| --- | --- |
| `/invitation/` | 우리 이야기, 초대 글, 갤러리, 예식 안내, 참석 여부와 축하 인사, 마음 전하실 곳 |
| `/invitation/snap/` | 사진 및 영상 선택, 전송 진행률, 남은 파일 재시도 |
| `/invitation/wedding.ics` | 한국 시간 오전 11시부터 1시간으로 잡은 캘린더 파일 |
| `/invitation/snap-qr.svg` | 행사장 인쇄용 스냅 QR. 실제 사이트 배포 후 휴대폰으로 주소와 접수 여부를 확인하고 인쇄하세요. |

## 바꿀 내용

- [예식 정보](src/data/wedding.ts)에서 이름과 시간, 초대 문구, 장소와 지도 검색어를 관리합니다. 라온제나홀과 주소는 예식장 안내문으로 최종 확인하세요. `directions`에 교통·주차 안내, `venueLink`에 공식 홈페이지를 넣을 수 있습니다.
- 표지의 [우리, 결혼합니다](src/components/WeddingLettering.astro)는 펜의 움직임을 SVG로 그립니다. [우리 이야기](src/components/Story.astro)의 그림과 문구는 `wedding.story`에서 순서대로 수정합니다. 기기의 동작 줄이기가 켜져 있으면 도입 애니메이션을 건너뛰고 표지와 홀을 차례로 보여 줍니다.
- `contacts`는 입력할 때만 보입니다. ‘마음 전하실 곳’은 메뉴와 본문에 항상 표시됩니다. `accounts`가 비어 있으면 신랑·신부에게 문의하라는 안내가 나옵니다. 계좌마다 `label`(신랑 측 또는 신부 측), `bank`(은행), `holder`(예금주), `number`(계좌번호)를 문자열로 입력하면 같은 이름의 그룹에 모이고 계좌별 복사 버튼이 표시됩니다. 계좌와 연락처는 배포한 페이지에서 누구나 볼 수 있습니다.
- [이미지](public/images)에는 꽃 장식, 가로·세로 홀 그림, 공유용 JPG와 수채화 갤러리가 있습니다. 그림을 더하려면 이 폴더에 정사각형 WebP 파일을 넣고 [예식 정보](src/data/wedding.ts)의 `gallery`에 파일 이름과 대체 텍스트를 추가하세요. 배열 순서대로 표시됩니다. 참고용 원본 사진은 공개 폴더에 넣지 마세요. 초대 글에는 부케를 쓰고, 하객 스냅 안내와 업로드 페이지에는 카메라와 즉석사진 그림을 함께 씁니다.
- 배경음악 [〈유월의 빛〉](public/audio/june-light.mp3)은 이 청첩장을 위해 만든 피아노 독주곡입니다. Simon Dalzell(Ivy Audio)이 녹음한 Versilian Studios의 [VSCO 2 CE Upright Piano](https://github.com/sgossner/VSCO-2-CE/tree/master/Keys/Upright%20Piano) 음원 샘플을 사용했습니다. 샘플의 라이선스는 [CC0 1.0](https://github.com/sgossner/VSCO-2-CE/blob/master/LICENSE)입니다.
- 흰 화면에 손글씨가 쓰이면 꽃과 아치형 초상화, 두 사람의 이름과 예식 정보가 나타납니다. 표지를 한 번 누르면 연출을 건너뜁니다. 기기에서 ‘동작 줄이기’를 켜거나 본문 링크로 들어오면 처음부터 완성된 표지를 보여 줍니다.
- 표지의 화살표를 누르거나 스크롤하면 라온제나홀 그림이 펼쳐집니다. 조명 효과는 WebGL이 지원되는 기기에서 홀이 보일 때만 최대 12초간 재생됩니다. [조명 위치](src/scripts/chandelier.ts)는 두 홀 그림의 원근에 맞춰 설정했습니다.
- 새로 열면 소리가 나지 않습니다. 오른쪽 위 음표 버튼으로만 배경음악을 켜고 끌 수 있습니다.
- 곡을 바꿀 때는 `public/audio/`에 MP3를 넣고 [예식 정보](src/data/wedding.ts)의 `music`에서 파일명과 제목을 수정하세요. 새 곡의 출처 표기 조건도 확인하세요.
- 하객은 참석 여부를 알릴 때 축하 인사를 300자까지 덧붙일 수 있습니다. 불참해도 작성할 수 있고, 다른 하객에게 공개되지 않습니다. 이전 버전을 설치했다면 [축하 인사 추가 안내](supabase/README.md#기존-프로젝트에-축하-인사-추가하기)를 확인하세요.
- 예식일이 변경되면 [접수 기간](supabase/README.md)도 조정하세요. 배포 경로를 옮기면 [Astro 설정](astro.config.mjs)과 [스냅 QR](src/pages/snap-qr.svg.ts)을 함께 수정합니다.

## 실제 접수와 배포

1. [Supabase 설정 안내](supabase/README.md)에 따라 전용 프로젝트에 [SQL](supabase/setup.sql)을 적용합니다. 공개 키와 프로젝트 URL은 [.env.example](.env.example)을 참고해 설정하세요. 실운영 전 별도 브라우저에서 참석 응답, 사진, 대용량 영상과 관리자 내려받기를 확인합니다.
2. GitHub 저장소 **Settings → Pages**에서 **GitHub Actions**를 소스로 선택합니다. 공개용 설정은 **Settings → Secrets and variables → Actions → Variables**에 등록합니다. 설정을 생략하면 배포해도 데모 상태입니다.
3. [배포 워크플로](.github/workflows/pages.yml)는 `main` 대상 풀 리퀘스트에서 타입 검사, 빌드, 경로·이미지·음악·일정·QR 검사를 수행합니다. `main` 푸시 또는 `main`에서 수동 실행할 때는 같은 검사를 거친 후 Pages가 활성화되어 있으면 `dist/`만 게시합니다. Pages를 나중에 켜거나 환경 변수를 수정했다면 **Actions → Wedding invitation → Run workflow**에서 `main`을 선택해 다시 실행하세요.
4. 실제 예식 전 휴대폰과 카카오톡에서 공유 카드, 지도 이동, 스냅 전송을 확인합니다. 예식 종료 후 사진 원본 백업과 명단 정리는 [운영 안내](supabase/README.md#백업과-삭제)를 따릅니다.
