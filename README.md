# 천민재 · 유민지 모바일 청첩장

2027년 6월 12일 토요일 오전 11시, 웨딩여율리. Astro와 TypeScript로 정적 청첩장과 하객 스냅을 빌드합니다. 하객은 로그인 없이 이용하고, 운영자는 Supabase Dashboard에서 명단과 사진을 확인합니다.

## 실행

기본 청첩장은 A안 ‘꽃물’을 간결하게 다듬은 미니멀 버전입니다. `/compare/`에서 기존 버전과 나란히 볼 수 있습니다. `/intro/`에서는 세 가지 도입부 시안을 비교할 수 있습니다.

Node.js 24와 npm을 사용합니다.

```sh
npm ci
npm run dev
```

개발 서버의 `/`는 청첩장이고 `/snap/`은 하객 스냅입니다. 서버에서 출력한 주소를 사용하세요. 환경 변수가 없으면 **데모**입니다. 연습 응답은 현재 브라우저 탭에만 남습니다. 같은 탭에서 `/admin/`을 열면 예시 명단과 함께 살펴볼 수 있습니다. 사진과 영상은 기기에서만 미리 보고 전송 과정만 재현합니다.

```sh
npm run check
npm run build
npm run test:dist
npm run preview
```

배포 빌드와 미리보기에서는 GitHub Pages 경로를 사용합니다.

| 경로 | 용도 |
| --- | --- |
| `/invitation/` | 수채화 도입부, 초대 글, 예식 일시, 오시는 길, 갤러리, 참석 여부와 축하 인사, 마음 전하실 곳, 하객 스냅 |
| [`/invitation/admin/`](https://minjae-cheon.github.io/invitation/admin/) | 두 사람이 관리하는 기준 명단, 하객 응답 대조, 비용·정산과 결혼 준비. 하객용 청첩장에는 링크가 없으므로 이 주소를 즐겨찾기에 추가하세요. |
| `/invitation/intro/a/` | 기존 책장 전환 버전 |
| `/invitation/minimal/` | 기존에 공유한 미니멀 주소로도 기본 청첩장 열기 |
| `/invitation/compare/` | 첫 화면, 바다, 카페, 꽃길을 두 버전으로 나란히 비교하고 전체 재생 |
| `/invitation/minimal/snap/` | 기존에 공유한 하객 스냅 주소 |
| `/invitation/snap/` | 사진 및 영상 선택, 전송 진행률, 남은 파일 재시도 |
| `/invitation/wedding.ics` | 한국 시간 오전 11시부터 1시간으로 잡은 캘린더 파일 |
| `/invitation/snap-qr.svg` | 행사장 인쇄용 스냅 QR. 실제 사이트 배포 후 휴대폰으로 주소와 접수 여부를 확인하고 인쇄하세요. |

## 앨범과 예식 안내

청첩장을 열거나 새로고침하면 [결혼 수채화](public/images/wedding-look.webp) 위에 [우리, 결혼합니다](src/components/WeddingLettering.astro)가 손글씨로 쓰입니다. [흰 꽃잎](src/scripts/album/petals.js) 다섯 장이 흩날리며 바다가 펼쳐집니다. 바다와 카페, 꽃길은 종이색으로 천천히 흐려졌다가 이어집니다. 마지막 꽃길이 금빛 입자로 흩어지면서 라온제나홀에 두 사람의 이름과 예식 일시가 나타납니다. 전체 재생 시간은 약 27초입니다.

[기본 청첩장](src/pages/index.astro)의 본문 스타일은 [minimal.css](src/styles/minimal.css)에서 조정합니다. 어느 시안에서든 링크 복사와 공유는 기본 주소를 사용합니다. 하객 스냅에서 돌아오면 기본 청첩장의 라온제나홀이 열립니다.

- 왼쪽 위 **건너뛰기**를 누르면 홀로 바로 이동합니다. 탭을 벗어나면 스토리 재생도 잠시 멈춥니다.
- 화면을 왼쪽이나 위로 쓸어 넘기면 다음 장면으로 이동합니다. 마우스 휠을 아래로 내리거나 오른쪽·아래 방향키, Page Down, 스페이스바를 눌러도 됩니다.
- 라온제나홀에 도착하면 재생을 종료하고 홀 그림을 청첩장 맨 위에 표시합니다. **예식 안내**를 누르거나 아래로 스크롤하면 초대 글과 상세 안내가 이어집니다. 스토리를 다시 보려면 청첩장을 새로고침하세요.
- **오시는 길** 다음에 **웨딩 스냅**, **참석 여부와 축하 인사**가 이어집니다. 각 항목의 바로 가기 링크로 접속하면 스토리를 건너뜁니다. **하객 스냅**에서 청첩장으로 돌아올 때도 홀부터 열립니다.
- 오른쪽 위에는 배경음악 버튼 하나만 남습니다. 처음에는 소리가 나지 않으며 음표를 누르면 재생되고 파형을 누르면 멈춥니다. 기존 시안(`/intro/a/`, `/intro/b/`, `/intro/c/`)에서는 갤러리 바로가기와 메뉴도 볼 수 있습니다.
- 기기에서 ‘동작 줄이기’를 켜면 스토리를 생략하고 예식 안내로 바로 이동합니다. [앨범 효과](src/scripts/album/)는 WebGL을 사용하며 이를 지원하지 않는 기기에서는 Canvas 2D로 전환합니다. 스크립트를 불러오지 못하면 [사진과 글](src/components/Story.astro)을 순서대로 표시합니다.

## 바꿀 내용

- [예식 정보](src/data/wedding.ts)에서 이름과 시간, 초대 문구, 장소와 지도 검색어를 관리합니다. 라온제나홀과 주소는 예식장 안내문으로 최종 확인하세요. `directions`에 교통·주차 안내, `venueLink`에 공식 홈페이지를 넣을 수 있습니다.
- [도입부](src/components/Cover.astro)의 수채화 네 장은 `wedding.album`에서 바다, 카페 신랑, 카페 신부, 꽃길 순으로 지정합니다. 카페에서 신부 사진의 상대 크기는 `wedding.cafeBrideScale`로 조절합니다. 세 장면의 문구는 `wedding.story`에서, 마지막 예식장 그림은 [laonzena.webp](public/images/laonzena.webp)에서 바꿉니다.
- [본문 갤러리](src/components/Gallery.astro)는 `wedding.gallery` 순서대로 표시됩니다. 현재 [스냅 폴더](public/images/snaps)의 `sample-01.webp`부터 `sample-06.webp`까지 여섯 장은 AI로 만든 예시입니다. 실제 촬영본이 준비되면 공개할 사진만 이 폴더에 넣고 `src`에 `snaps/wedding-01.webp` 같은 경로를, `alt`에 사진 설명을 입력하세요. `snaps/sample-`로 시작하는 경로는 예시용입니다. 참고용 원본이나 비공개 사진은 공개 폴더에 넣지 마세요.
- `contacts`는 입력할 때만 보입니다. ‘마음 전하실 곳’은 메뉴와 본문에 항상 표시됩니다. `wedding.accounts`가 비어 있으면 신랑·신부 측의 예시 계좌가 표시되고 복사 버튼이 비활성화됩니다. 실제 계좌마다 `label`(신랑 측 또는 신부 측), `bank`(은행), `holder`(예금주), `number`(계좌번호)를 문자열로 입력하면 예시가 사라지고 같은 이름의 그룹에 모여 계좌별로 복사할 수 있습니다. 계좌와 연락처는 배포한 페이지에서 누구나 볼 수 있습니다.
- 배경음악 [〈유월의 빛〉](public/audio/june-light.mp3)은 이 청첩장을 위해 만든 피아노 독주곡입니다. Simon Dalzell(Ivy Audio)이 녹음한 Versilian Studios의 [VSCO 2 CE Upright Piano](https://github.com/sgossner/VSCO-2-CE/tree/master/Keys/Upright%20Piano) 음원 샘플을 사용했습니다. 샘플의 라이선스는 [CC0 1.0](https://github.com/sgossner/VSCO-2-CE/blob/master/LICENSE)입니다.
- 곡을 바꿀 때는 `public/audio/`에 MP3를 넣고 [예식 정보](src/data/wedding.ts)의 `music`에서 파일명과 제목을 수정하세요. 새 곡의 출처 표기 조건도 확인하세요.
- 하객은 불참해도 축하 인사를 300자까지 덧붙일 수 있습니다. 같은 브라우저에서 응답을 수정하거나 다른 분의 응답을 추가할 수 있습니다. [참석 응답 관리 설정](supabase/README.md#참석-응답-관리-설정)을 확인하세요.
- 예식일이 변경되면 [접수 기간](supabase/README.md)도 조정하세요. 배포 경로를 옮기면 [Astro 설정](astro.config.mjs)과 [스냅 QR](src/pages/snap-qr.svg.ts)을 함께 수정합니다.

## 관리자 명단과 정산

[결혼식 관리](https://minjae-cheon.github.io/invitation/admin/)에서 **기준 명단 → 시트 불러오기**로 두 사람이 작성한 명단을 불러옵니다. 구글 시트가 원본입니다. 시트 변경 후에는 다시 불러오세요. 비공개 명단은 공유 범위를 넓히지 말고 엑셀 파일로 가져오세요.

- 미리보기에서는 적용한 명단을 현재 화면에서만 사용합니다. 브라우저 페이지를 다시 열면 가상 예시로 돌아갑니다. 실운영 DB 연결 및 등록된 관리자 로그인 후에는 두 사람이 저장본을 공유합니다.
- **하객 응답**은 별도로 확인합니다. 명단과 같은 측·같은 이름을 대조하며, 동명이인과 인원 차이를 표시합니다. 응답으로 명단, 실제 식사 인원, 축의금이나 비용을 변경하지 않습니다.
- **비용·정산**은 시트에 기록된 예상과 실제를 비교합니다. [양식, 계산과 저장 방법](supabase/README.md#기준-명단과-정산)을 확인하세요.

## 결혼 준비

[관리자 화면의 결혼 준비 탭](https://minjae-cheon.github.io/invitation/admin/#prep)에서 각 항목을 펼치면 단계별 체크와 메모를 사용할 수 있습니다. 필수 16개 항목과 선택 2개 항목을 구분합니다. 시식과 혼주 헤어·메이크업 마감일을 누르면 해당 항목으로 이동합니다.

- **준비 설정**에서 스튜디오와 성인 보증 인원을 기록합니다. 가져온 명단의 계약 정보와 다르면 확인 안내를 표시합니다. 정산에는 계약 시트 인원만 사용합니다.
- 체크와 생략은 바로 저장됩니다. 메모를 입력하거나 지운 뒤 **메모 저장**을 누릅니다. 미리보기의 준비 기록은 같은 브라우저의 로컬 저장소에 유지됩니다. 공용 기기에 개인 정보를 입력하지 마세요. 명단 초기화는 준비 기록에 영향을 주지 않습니다.
- 두 사람이 기록을 공유하려면 [관리자 설정](supabase/README.md#참석-응답-관리-설정)을 완료하고 로그인합니다. 미리보기 기록은 서버로 자동 전송되지 않습니다. 결혼 준비 탭에서 **새로고침**을 누르면 저장한 최신 준비 기록을 불러옵니다.
- 공통 항목은 [준비 목록](src/data/preparation.ts)에서 관리합니다. 저장된 체크와 메모는 항목 및 단계 식별자를 사용하므로 순서나 문구가 달라져도 식별자는 유지하세요. 배포 파일에 실제 업체 정보, 보증 인원이나 개인 메모를 넣지 마세요.

## 실제 접수와 배포

1. [Supabase 설정 안내](supabase/README.md)에 따라 전용 프로젝트에 [SQL](supabase/setup.sql)을 적용합니다. 공개 키와 프로젝트 URL은 [.env.example](.env.example)을 참고해 설정하세요. 실운영 전 별도 브라우저에서 참석 응답, 사진, 대용량 영상과 관리자 내려받기를 확인합니다.
2. GitHub 저장소 **Settings → Pages**에서 **GitHub Actions**를 소스로 선택합니다. `minjae-cheon/invitation`의 `main` 배포에는 [Astro 설정](astro.config.mjs)의 공개 프로젝트 주소와 Publishable key를 사용합니다. 두 값을 **Settings → Secrets and variables → Actions → Variables**에 등록하면 그 설정이 우선합니다. 별도로 연결값을 제공하지 않은 로컬 빌드, 포크와 PR은 데모로 동작합니다.
3. [배포 워크플로](.github/workflows/pages.yml)는 `main` 대상 풀 리퀘스트에서 타입 검사, 빌드, 경로·이미지·음악·일정·QR 검사를 수행합니다. `main` 푸시 또는 `main`에서 수동 실행할 때는 같은 검사를 거친 후 Pages가 활성화되어 있으면 `dist/`만 게시합니다. Pages를 나중에 켜거나 환경 변수를 수정했다면 **Actions → Wedding invitation → Run workflow**에서 `main`을 선택해 다시 실행하세요.
4. 실제 예식 전 휴대폰과 카카오톡에서 공유 카드, 지도 이동, 스냅 전송을 확인합니다. 예식 종료 후 사진 원본 백업과 명단 정리는 [운영 안내](supabase/README.md#백업과-삭제)를 따릅니다.
