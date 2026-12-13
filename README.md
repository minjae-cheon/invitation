# 천민재 · 유민지 모바일 청첩장

2027년 6월 12일 토요일 오전 11시, 웨딩여율리. Astro와 TypeScript로 정적 청첩장과 하객 스냅을 빌드합니다. 하객은 로그인 없이 이용하고, 운영자는 Supabase Dashboard에서 명단과 사진을 확인합니다.

## 실행

Node.js 24와 npm을 사용합니다.

```sh
npm ci
npm run dev
```

개발 서버의 `/`는 청첩장이고 `/snap/`은 하객 스냅입니다. 서버에서 출력한 주소를 사용하세요. 환경 변수가 없으면 **데모**입니다. 참석 여부는 저장하지 않으며 방명록에 쓴 글은 페이지를 새로 열면 사라집니다. 사진과 영상은 기기에서만 미리 보고 전송 과정만 재현합니다.

```sh
npm run check
npm run build
npm run test:dist
npm run preview
```

배포 빌드와 미리보기에서는 GitHub Pages 경로를 사용합니다.

| 경로 | 용도 |
| --- | --- |
| `/invitation/` | 청첩장, 갤러리, 길 찾기, 참석 응답과 방명록 |
| `/invitation/snap/` | 사진 및 영상 선택, 전송 진행률, 남은 파일 재시도 |
| `/invitation/wedding.ics` | 한국 시간 오전 11시부터 1시간으로 잡은 캘린더 파일 |
| `/invitation/snap-qr.svg` | 행사장 인쇄용 스냅 QR. 실제 사이트 배포 후 휴대폰으로 주소와 접수 여부를 확인하고 인쇄하세요. |

## 바꿀 내용

- [예식 정보](src/data/wedding.ts)에서 이름과 시간, 초대 문구, 장소와 지도 검색어를 관리합니다. 라온제나홀과 주소는 예식장 안내문으로 최종 확인하세요. `directions`에 교통·주차 안내, `venueLink`에 공식 홈페이지를 넣을 수 있습니다.
- `contacts`와 `accounts`는 입력할 때만 보입니다. 여기에 넣는 정보는 배포한 페이지에서 누구나 볼 수 있습니다.
- [이미지](public/images)에는 가로·세로 표지, 공유용 JPG와 수채화 갤러리가 있습니다. 그림을 더하려면 이 폴더에 정사각형 WebP 파일을 넣고 [예식 정보](src/data/wedding.ts)의 `gallery`에 파일 이름과 대체 텍스트를 추가하세요. 배열 순서대로 표시됩니다. 참고용 원본 사진은 공개 폴더에 넣지 마세요. 부케와 손 그림은 초대 글과 하객 스냅 안내에도 사용합니다.
- 배경음악은 Kevin MacLeod (incompetech.com)의 [Heartwarming](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100207)입니다. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)에 따라 원곡의 음량을 3.5 dB 낮추고 [MP3](public/audio/heartwarming.mp3)로 재인코딩했습니다. 청첩장을 열면 자동 재생을 시도합니다. 브라우저에서 차단하면 ‘대기’로 표시하고 화면을 터치하거나 클릭하거나 키를 누를 때 다시 시도합니다. 오른쪽 위 음악 버튼으로 대기를 취소하거나 재생을 멈출 수 있고, 다시 누르면 재생됩니다. 음악을 바꿀 때는 표지의 오디오와 버튼 제목, 본문 하단의 출처, 빌드 검사도 함께 변경하세요.
- 예식일이 변경되면 [접수 기간](supabase/README.md)도 조정하세요. 배포 경로를 옮기면 [Astro 설정](astro.config.mjs)과 [스냅 QR](src/pages/snap-qr.svg.ts)을 함께 수정합니다.

## 실제 접수와 배포

1. [Supabase 설정 안내](supabase/README.md)에 따라 전용 프로젝트에 [SQL](supabase/setup.sql)을 적용합니다. 공개 키와 프로젝트 URL은 [.env.example](.env.example)을 참고해 설정하세요. 실운영 전 별도 브라우저에서 응답, 방명록, 사진, 대용량 영상과 관리자 내려받기를 확인합니다.
2. GitHub 저장소 **Settings → Pages**에서 **GitHub Actions**를 소스로 선택합니다. 공개용 설정은 **Settings → Secrets and variables → Actions → Variables**에 등록합니다. 설정을 생략하면 배포해도 데모 상태입니다.
3. [배포 워크플로](.github/workflows/pages.yml)는 `main` 대상 풀 리퀘스트에서 타입 검사, 빌드, 경로·이미지·음악·일정·QR 검사를 수행합니다. `main` 푸시 또는 `main`에서 수동 실행할 때는 같은 검사를 거친 후 Pages가 활성화되어 있으면 `dist/`만 게시합니다. Pages를 나중에 켜거나 환경 변수를 수정했다면 **Actions → Wedding invitation → Run workflow**에서 `main`을 선택해 다시 실행하세요.
4. 실제 예식 전 휴대폰과 카카오톡에서 공유 카드, 지도 이동, 스냅 전송을 확인합니다. 예식 종료 후 사진 원본 백업과 명단 정리는 [운영 안내](supabase/README.md#백업과-삭제)를 따릅니다.
